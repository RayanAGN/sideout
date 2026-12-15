/* Sideout · js/sched/report.js
   Layer 11: what the organizer is told about the schedule he has.

   For:      the warnings shown on the schedule page, worked out on the real schedule (after manual moves too), and the one piece of
             advice the app looks for by itself: a category that would do better starting later.
   Offers:   the warnings: fairness (teams that play too many in a row, referee too much or too little, wait too long), netShort
             (« Never change nets » asked with more net heights than courts), prefOut (matches off the courts their category asked
             for). The advice of a later start: findDelays (the search, in the background of the page), delayTries (the starts it
             will try), probeStart (one try, which leaves no trace), delayRun (the search running now).
   Uses:     contract.js (maxPlay, netMode, prefOf, refCap, slotMin), pools-model.js (poolMatches), calendar.js, objective.js
             (breakRuns, courtChanges, delayGain), build.js (simulate, buildEvent0), utils.js (midnight), model.js.
   Does not: change a schedule, and writes no text: the pages (js/tournament.js, js/organizer.js) turn these lists into sentences. A
             later start is only tried and measured here; the organizer applies it from the page (js/actions.js), which builds again.
   Kept between calls: delayRun (so that a page shows « searching » only while a search really runs, and a newer build cancels an
   older search). */

/* Rule check on the actual schedule (after manual moves too). A break = a time slot where the team neither plays nor referees. */
function fairness(ev) {
  const out = [];
  const cap = refCap(ev);
  const all = S.matches.filter(m => m.ev === ev.id);
  ev.divs.forEach(d =>
    d.teams.forEach(t => {
      /* "max in a row" is a pool rule: playoff rounds may follow each other */
      const mine = all.filter(m => m.stage === 'pool' && (m.home === t || m.away === t));
      const refs = all.filter(m => m.ref === t);
      const days = [...new Set(mine.map(m => midnight(m.start)))];
      days.forEach(dd => {
        const times = [...new Set(all.filter(m => midnight(m.start) === dd).map(m => m.start))].sort((a, b) => a - b);
        const idx = mine
          .filter(m => midnight(m.start) === dd)
          .map(m => times.indexOf(m.start))
          .sort((a, b) => a - b);
        let run = 1;
        let maxRun = 1;
        for (let i = 1; i < idx.length; i++) {
          if (idx[i] - idx[i - 1] === 1) {
            run++;
            maxRun = Math.max(maxRun, run);
          } else run = 1;
        }
        if (maxRun > maxPlay(ev)) out.push({ t, kind: 'play', n: maxRun });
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
  /* one definition of a break everywhere (Chris): refereeing counts as a break; 3 in a row is flagged */
  breakRuns(ev).forEach(r => out.push({ t: r.t, kind: 'break', n: r.run, at: r.from }));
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

/* A later start is only suggested when it is worth this much (delayGain, objective.js, in the points of the score: about a
   quarter of a category change on a court). The best DELAY_FULL categories of the quick search are tried again with the full
   search, and at most DELAY_SHOWN suggestions are shown. The reasons for 50, 3 and 2 were not recorded. */
const DELAY_MIN_GAIN = 50;

const DELAY_FULL = 3;

const DELAY_SHOWN = 2;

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
        buildEvent0(ev, base, null, null, lite);
        return ev.report.me;
      } catch (e) {
        return null;
      }
    }
  );
}

function delayTries(ev) {
  const r = ev.report;
  if (!r || !r.me || r.picked || ev.started || ev.finished || S.matches.some(m => m.ev === ev.id && played(m))) return [];
  const me = r.me;
  /* 18.25 meant the search to run also when the day ends after closing time. It does not: report.over is written false by every
     build and true by nothing, so a schedule whose only fault is to end late gets no later-start search. Left as found (making it
     fire changes what the organizer is offered); the pass on the objective settles it. */
  if (!me.teams3 && !me.changes && !me.noRef && !me.prefOver && !r.over) return [];
  const open = hmMin(dayCfg(ev, 0).start);
  const len = slotMin(ev);
  const inv = new Set();
  const lim = open < DELAY_NOON ? DELAY_NOON : open + DELAY_MAX;
  breakRuns(ev).forEach(b => {
    const d = ev.divs.find(x => x.teams.includes(b.t));
    if (d) inv.add(d.id);
  });
  courtChanges(ev).forEach(c => {
    inv.add(c.from);
    inv.add(c.to);
  });
  prefOut(ev).forEach(x => inv.add(x.d.id));
  const load = d => d.pools.reduce((a, p) => a + poolMatches(d, p).length, 0);
  const divs = ev.divs.filter(d => d.teams.length >= 2).sort((a, b) => inv.has(b.id) - inv.has(a.id) || load(a) - load(b));
  const out = [];
  divs.forEach(d => {
    const from = Math.max(open, d.startAt ? hmMin(d.startAt) : open);
    for (let t = from + len; t <= lim; t += len) out.push({ div: d.id, from: minHm(from), to: minHm(t), k: (t - from) / len });
  });
  return out.slice(0, DELAY_TRIES);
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
  const me = r.me;
  const len = slotMin(ev) * MIN;
  const res = [];
  delayRun = { id: ev.id, stamp };
  const gain = (m, k) => delayGain(me, m, k, len);
  const ok = m =>
    m &&
    m.end <= me.end &&
    m.noRef <= me.noRef &&
    m.prefOver <= me.prefOver &&
    (m.teams3 < me.teams3 || m.changes < me.changes || m.end < me.end);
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
      const m = d && probeStart(ev, d, t.to, true);
      if (ok(m) && gain(m, t.k) >= DELAY_MIN_GAIN) res.push(Object.assign({}, t, { g: gain(m, t.k) }));
      if (i >= tries.length) {
        phase = 'full';
        i = 0;
        const seen = new Set();
        top = res
          .sort((a, b) => b.g - a.g)
          .filter(x => !seen.has(x.div) && seen.add(x.div))
          .slice(0, DELAY_FULL);
      }
    } else {
      const t = top[i++];
      const d = t && ev.divs.find(x => x.id === t.div);
      const m = d && probeStart(ev, d, t.to, false);
      if (ok(m) && gain(m, t.k) >= DELAY_MIN_GAIN) r.delays.push({ div: t.div, from: t.from, to: t.to, m, g: gain(m, t.k) });
    }
    if (phase === 'full' && i >= top.length) {
      r.delays = r.delays.sort((a, b) => b.g - a.g).slice(0, DELAY_SHOWN);
      r.delayState = 'done';
      delayRun = null;
      if (onDone) onDone();
      return;
    }
    setTimeout(step, 0);
  };
  setTimeout(step, 0);
}
