/* Sideout · js/sched/report.js
   Layer 11: what the organizer is told about the schedule he has.

   For:      the warnings shown on the schedule page, worked out on the real schedule (after manual moves too), and the one piece of
             advice the app looks for by itself: a category that would do better starting later.
   Offers:   the warnings: fairness (teams that play too many in a row, referee too much or too little, wait too long), netShort
             (« Never change nets » asked with more net heights than courts), netOff (how many matches are on a court of another
             net height all the same), prefOut (matches off the courts their category asked for); thirdRuns (the teams that play
             3 matches in a row because the organizer allowed it: said, not warned). The advice of a later start:
             findDelays (the search, in the background of the page, only when the organizer asks for it since 18.126), delayTries
             (the starts it will try), probeStart (one try, which leaves no trace), delayRun (the search running now).
   Inside:   longestRuns (each team's longest run of a day), keptVector (what a later start is compared with).
   Uses:     contract.js (allStart, idealInRow, maxPlay, netMode, prefOf, refCap, slotMin, startAtOf), pools-model.js (poolMatches),
             calendar.js (courtNo, evCourts, hmMin, minHm, netOf, overlap), ledger.js (netOut, poolRuns), objective.js (courtChanges,
             OBJ_KEYS, OBJ_MAIN, objCmp, objective), build.js (buildEvent0, simulate), utils.js (midnight), model.js (dayCfg, evById,
             played, S).
   Does not: change a schedule, and writes no text: the pages (js/tournament.js, js/organizer.js) turn these lists into sentences. A
             later start is only tried and measured here; the organizer applies it from the page (js/actions.js), which builds again.
   Kept between calls: delayRun (so that a page shows « searching » only while a search really runs, and a newer build cancels an
   older search). */

/* Each team's longest run of pool matches in a row on each day, the hard rule's own count (poolRuns, ledger.js: the next pool
   match starts before the team has rested after the previous one ends): [{ t, day (its midnight), n }], runs of 2 or more. */
function longestRuns(ev, all) {
  const by = {};
  poolRuns(ev, all).forEach(r => {
    const k = r.t + '|' + midnight(r.ms[0].start);
    by[k] = Math.max(by[k] || 0, r.ms.length);
  });
  return Object.entries(by).map(([k, n]) => ({ t: k.split('|')[0], day: +k.split('|')[1], n }));
}

/* 18.153 (Rayan, 26 Dec. 2026: « Ajoute une option d'autoriser 3 matchs de suite, mais ça ne devrait JAMAIS ARRIVER. Si ça
   arrive… l'option doit être cochée »). The teams that play more pool matches in a row than the ideal on a day, within what the
   organizer allowed: [{ t, day, n }]. No rule is broken, so they are not in fairness: the page says it in one plain sentence. */
const thirdRuns = ev =>
  longestRuns(
    ev,
    S.matches.filter(m => m.ev === ev.id)
  ).filter(x => x.n > idealInRow(ev) && x.n <= maxPlay(ev));

/* Rule check on the actual schedule (after manual moves too). A break = a time slot where the team neither plays nor referees.
   « Too many in a row » is the hard rule's own count (longestRuns), so the warning and the hard rule never disagree: two matches
   on each side of a pause, or with an empty time slot between them, are not in a row. One warning per team and day, with its
   longest run. */
function fairness(ev) {
  const out = [];
  const cap = refCap(ev);
  const all = S.matches.filter(m => m.ev === ev.id);
  const longest = Object.fromEntries(longestRuns(ev, all).map(x => [x.t + '|' + x.day, x.n]));
  ev.divs.forEach(d =>
    d.teams.forEach(t => {
      const refs = all.filter(m => m.ref === t);
      const days = [...new Set(all.filter(m => m.stage === 'pool' && (m.home === t || m.away === t)).map(m => midnight(m.start)))];
      days.forEach(dd => {
        const n = longest[t + '|' + dd] || 1;
        if (n > maxPlay(ev)) out.push({ t, kind: 'play', n });
      });
      const byTime = {};
      refs.forEach(m => (byTime[m.start] = (byTime[m.start] || 0) + 1));
      Object.entries(byTime).forEach(([ts, n]) => {
        if (n > cap) out.push({ t, kind: 'refcap', n, at: +ts });
      });
      refs.forEach(m => {
        if (all.some(x => x !== m && overlap(x, m) && (x.home === t || x.away === t))) out.push({ t, kind: 'refplay', at: m.start });
      });
    })
  );
  /* 18.150 (Rayan, 21 Dec. 2026: « 3 pauses de suite n'est pas un problème »): breaks in a row are not flagged any more */
  /* the referee waits for the winner of the match it referees */
  all.filter(m => m.refCoi && !played(m)).forEach(m => out.push({ t: m.ref || null, kind: 'refcoi', m: m.id, at: m.start }));
  return out;
}

/* 'never' asked but more net heights than courts: nothing can keep them apart (said on the page instead of failing quietly) */
const netShort = ev => {
  if (netMode(ev) !== 'never') return null;
  const n = new Set(ev.divs.filter(d => d.teams.length >= 2 || !S.matches.some(m => m.ev === ev.id)).map(netOf)).size;
  const c = evCourts(ev, true);
  return n > c ? { n, c } : null;
};

/* « Never change nets » asked: how many matches of the real schedule (after manual moves too) are on a court of another net height.
   The builder counts each one as a broken hard rule and keeps none when it can; the pages say how many are left. */
const netOff = ev =>
  netOut(
    ev,
    S.matches.filter(m => m.ev === ev.id && m.court),
    m => courtNo(m.court) - 1
  );

/* The matches a category plays off the courts it asked for (said on the schedule page; a later start is also tried for these
   categories). Preferred courts are read as everywhere else (prefOf): only the ones that exist. */
function prefOut(ev) {
  return ev.divs
    .map(d => {
      const pc = prefOf(d, evCourts(ev));
      if (!pc.length) return null;
      const off = S.matches.filter(m => m.ev === ev.id && m.div === d.id && !pc.includes(courtNo(m.court) - 1));
      return off.length ? { d, n: off.length, courts: [...new Set(off.map(m => courtNo(m.court) - 1))] } : null;
    })
    .filter(Boolean);
}

/* ---------------------------------------------------------------- the advice of a later start */

/* Chris: suggest starting a category later (at most 2 h 30 after the gym opens) when that removes a compromise without ending
   later. Searched in the background after the schedule is built: each try rebuilds with the same draw, then puts everything back,
   so the numbers shown are exactly what the organizer gets by tapping "Apply". */
const DELAY_MAX = 150;

/* 18.24 (Chris, 4 Dec.: "noon at most"): on a day that opens in the morning, no later start is suggested past noon (minutes of the day) */
const DELAY_NOON = 12 * 60;

/* later starts tried by one search (each is a whole quick build): the reason for 12 was not recorded */
const DELAY_TRIES = 12;

/* The best DELAY_FULL categories of the quick search are tried again with the full search, and at most DELAY_SHOWN suggestions are
   shown. The reasons for 3 and 2 were not recorded. */
const DELAY_FULL = 3;

const DELAY_SHOWN = 2;

/* One later start tried, which leaves no trace: the report of the schedule it gives (me: its measures; v: how the judge sees it). */
function probeStart(ev, d, to, lite) {
  const base = ev.report.base;
  return simulate(
    {
      ev,
      mutate: () => {
        const old = d.startAt;
        d.startAt = to;
        return () => {
          d.startAt = old;
        };
      }
    },
    () => {
      try {
        buildEvent0(ev, base, null, lite);
        return { me: ev.report.me, v: ev.report.v };
      } catch (e) {
        return null;
      }
    }
  );
}

function delayTries(ev) {
  const r = ev.report;
  /* « Toutes les catégories commencent dès l'ouverture » (allStart): no later start is ever suggested */
  if (!r || !r.me || r.picked || allStart(ev) || ev.started || ev.finished || S.matches.some(m => m.ev === ev.id && played(m))) return [];
  const me = r.me;
  /* nothing to gain: the schedule kept has no compromise (18.25: ending after closing time is one) */
  if (!me.changes && !me.noRef && !me.prefOver && !me.late) return [];
  const open = hmMin(dayCfg(ev, 0).start);
  const len = slotMin(ev);
  const inv = new Set();
  const lim = open < DELAY_NOON ? DELAY_NOON : open + DELAY_MAX;
  courtChanges(ev).forEach(c => {
    inv.add(c.from);
    inv.add(c.to);
  });
  prefOut(ev).forEach(x => inv.add(x.d.id));
  const load = d => d.pools.reduce((a, p) => a + poolMatches(d, p).length, 0);
  const divs = ev.divs.filter(d => d.teams.length >= 2).sort((a, b) => inv.has(b.id) - inv.has(a.id) || load(a) - load(b));
  const out = [];
  divs.forEach(d => {
    const from = Math.max(open, startAtOf(d) ? hmMin(startAtOf(d)) : open);
    for (let t = from + len; t <= lim; t += len) out.push({ div: d.id, from: minHm(from), to: minHm(t), k: (t - from) / len });
  });
  return out.slice(0, DELAY_TRIES);
}

/* The vector of the schedule kept, which a later start is compared with. 18.153 added a term to the judge's vector (thirds): a
   schedule built by an earlier version holds a vector in the older order, which cannot be compared term by term with a new one.
   Such a schedule is measured again as it stands. */
function keptVector(ev) {
  const v = ev.report.v;
  if (v && v.length === OBJ_KEYS.length) return v;
  return objective(
    ev,
    S.matches.filter(m => m.ev === ev.id)
  ).v;
}

let delayRun = null; /* the search running now (a 'busy' state saved in a report is only shown while it really runs) */

function findDelays(ev, doneFor) {
  const onDone = doneFor ? doneFor(ev) : null;
  const r = ev.report;
  if (!r || !r.me) return;
  const tries = delayTries(ev);
  r.delays = [];
  if (!tries.length) {
    r.delayState = 'done';
    return;
  }
  r.delayState = 'busy';
  const stamp = ev.builtAt;
  const res = [];
  delayRun = { id: ev.id, stamp };
  /* a later start is suggested when the judge ranks its schedule before the one kept, for one of the priorities (never for a
     tie-breaker); among several, the best schedule first, then the shortest delay */
  const kept = keptVector(ev);
  const ok = x => !!x && objCmp(x.v, kept, OBJ_MAIN) < 0;
  const byGain = (a, b) => objCmp(a.v, b.v, OBJ_MAIN) || a.k - b.k;
  const alive = () => evById(ev.id) === ev && ev.builtAt === stamp && ev.report === r;
  let i = 0;
  let phase = 'lite';
  let top = [];
  const step = () => {
    if (!alive()) {
      if (delayRun && delayRun.id === ev.id && delayRun.stamp === stamp) delayRun = null;
      /* the same schedule came back from the server as a new object (live sync): search again on it */
      const cur = evById(ev.id);
      if (cur && cur !== ev && cur.builtAt === stamp && cur.report && cur.report.me && cur.report.delayState === 'busy')
        findDelays(cur, doneFor);
      return;
    }
    if (phase === 'lite') {
      const t = tries[i++];
      const d = ev.divs.find(x => x.id === t.div);
      const x = d && probeStart(ev, d, t.to, true);
      if (ok(x)) res.push(Object.assign({}, t, { v: x.v }));
      if (i >= tries.length) {
        phase = 'full';
        i = 0;
        const seen = new Set();
        top = res
          .sort(byGain)
          .filter(x => !seen.has(x.div) && seen.add(x.div))
          .slice(0, DELAY_FULL);
      }
    } else {
      const t = top[i++];
      const d = t && ev.divs.find(x => x.id === t.div);
      const x = d && probeStart(ev, d, t.to, false);
      if (ok(x)) r.delays.push({ div: t.div, from: t.from, to: t.to, k: t.k, m: x.me, v: x.v });
    }
    if (phase === 'full' && i >= top.length) {
      r.delays = r.delays.sort(byGain).slice(0, DELAY_SHOWN);
      r.delayState = 'done';
      delayRun = null;
      if (onDone) onDone();
      return;
    }
    setTimeout(step, 0);
  };
  setTimeout(step, 0);
}
