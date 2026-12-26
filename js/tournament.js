/* Sideout · js/tournament.js
   Registration deadline, waiting list, copies and templates of a tournament, and the saved state (load, save).
   Plain scripts loaded in order by index.html: everything declared at the top level is shared by all the files. */
/* ============ Registration deadline ============ */
/* Muse, 18.32: « inscriptions jusqu'au mar 15 déc », yet a team registered on the 17th. regOpen alone said open; the date
   was only shown. Once the deadline (23:59 of the chosen day) is past, registration closes by itself. regShut remembers it
   closed by date, not by the organizer: a later deadline chosen in the tournament's settings reopens it (actions.js). */
function regExpire(ev) {
  if (!ev.regOpen || ev.started || !ev.regEnd || Date.now() <= ev.regEnd) return;
  ev.regOpen = false;
  ev.regShut = true;
}
/* ============ Waiting list ============ */
/* Rayan, 10 Dec.: "automatically accept the next team on the waiting list ... send an email. No one needs to text anyone."
   A spot that opens (a team withdraws or is removed, the organizer adds spots, registration reopens) goes at once to the first
   waiting team; its captain is told in the app and by email (the notify function emails this one message). */
function promoteNext(ev, div) {
  if (!ev.regOpen || ev.started) return false;
  let moved = false;
  while (div.teams.length < div.max && div.wait.length) {
    const t = div.wait.shift();
    if (!team(t)) continue;
    div.teams.push(t);
    moved = true;
    note(team(t).captain, '{0} is in {1} · {2}.', [tName(t), ev.name, div.name], '#ev-' + ev.id);
  }
  return moved;
}
/* On an organizer's device, any open spot with a waiting team is filled (a spot reserved by an invitation before 18.79, a change
   that came from another device). Only an organizer's device can save it. */
function promoteAll() {
  S.events.forEach(ev => {
    if (runsEv(ev) && ev.divs.map(d => promoteNext(ev, d)).some(Boolean)) save();
  });
}

/* ============ Duplicate & templates: copy a tournament's settings (never its teams or schedule) ============ */
function defaultRfmt(d) {
  const f = F(d.fmt),
    pts = (f.to && f.to[0]) || 21,
    b = 'b3-' + pts + '-15';
  d.rfmt = { early: 'f1-25', qf: b, sf: b, f: b, cons: b };
  d.rfmtAuto = true;
}
const DIV_KEYS = [
  'poV2',
  'prefCourts',
  'net',
  'minMode',
  'minOwn',
  'planAuto',
  'third',
  'rfmtAuto',
  'name',
  'level',
  'gender',
  'type',
  'fmt',
  'rfmt',
  'max',
  'price',
  'min',
  'minReq',
  'poolCount',
  'poolSize',
  'plan',
  'adv',
  'cons',
  'consAdv',
  'tb',
  'split',
  'srules',
  'drawMode',
  'gamesPer',
  'poMode',
  'advAll',
  'consAll',
  'advWant',
  'advPut',
  'consWant',
  /* the capacity trial, its cache and fitSig read the tournament through settingsOf: without these three it announced a schedule that ends
     hours before the real one for a category with its own match length, start time or round lengths (audit of Dec. 2026) */
  'mlen',
  'rdur',
  'startAt'
];
function settingsOf(ev) {
  return JSON.parse(
    JSON.stringify({
      name: ev.name,
      venue: ev.venue,
      city: ev.city,
      days: ev.days,
      dayCfg: ev.dayCfg,
      slot: ev.slot,
      b3Min: b3Of(ev),
      minGames: ev.minGames || 0,
      minWay: minWayOf(ev),
      netMode: ev.netMode || '',
      online: ev.online,
      pay: ev.pay,
      etTo: ev.etTo,
      poDay: ev.poDay,
      rules: ev.rules,
      teamNames: ev.teamNames || 'name',
      surface: ev.surface,
      divs: ev.divs.map(d => Object.fromEntries(DIV_KEYS.map(k => [k, d[k]])))
    })
  );
}
function eventFrom(st, over) {
  const eid = 't' + uid(),
    day = over.date;
  const ev = Object.assign(
    {
      id: eid,
      kind: 'tournament',
      org: over.org,
      season: '2026–27',
      published: false,
      listed: true,
      autoListed: true,
      started: false,
      finished: false,
      regOpen: false,
      online: true,
      poDay: 0,
      slot: 30,
      b3Min: 60,
      minGames: 4,
      rules: { ...DEF_RULES }
    },
    JSON.parse(JSON.stringify(st)),
    over
  );
  ev.date = day;
  ev.regEnd = day - 3 * DAY;
  ev.dayCfg = ev.dayCfg || [{ start: '09:00', end: '18:00', courts: 4 }];
  ev.divs = (st.divs || []).map(dv =>
    normDiv(Object.assign({ id: eid + 'd' + uid(), teams: [], wait: [], pools: [] }, JSON.parse(JSON.stringify(dv)), { poV2: true }))
  ); /* 18.4 (Muse): without it, the next load turned the playoff sizes of a copy into 16/16 */
  syncDays(ev);
  return ev;
}

/* ============ « Whichever ends first », for real (18.153) ============ */
/* With « Whichever ends first » the app chooses how each category keeps the promised matches (4 pool matches, or 3 and every team
   in a bracket): before the first schedule, on a quick trial of the two ways (capStatusNow and takeWay, js/organizer.js). */

/* The other way for each category whose way the app chooses (pools nobody chose, a promise to keep), by category rank; null when
   the organizer chose one way for all, when no category is free, or once the tournament has started. */
function otherWay(ev) {
  if (minWayOf(ev) || ev.started) return null;
  const way = ev.divs.map(d => (!ownPools(d) && (minOf(ev, d) || 0) > 2 ? (d.minMode === 'po' ? 'pool' : 'po') : undefined));
  return way.some(Boolean) ? way : null;
}
/* The categories take the way given (by rank; none for a category that keeps its own): their pools are made again that way */
function setWay(ev, way) {
  ev.divs.forEach((d, i) => {
    if (!way[i]) return;
    d.minMode = way[i];
    if (d.teams.length >= 2) makePools(d);
  });
}
const waySay = names =>
  T('« Whichever ends first »: the pools and brackets of {0} now follow the way that ends earliest.', names.join(', '));

/* 18.153, review of the box « Allow 3 matches in a row » (Rayan, 26 Dec. 2026: « Oublie pas de rajouter l'option des 3 matchs de
   suite pour faire marcher l'horaire pour les modifications »; a third match in a row « ne devrait JAMAIS ARRIVER »). The way
   chosen before the first schedule stayed for good, and the box changes which way ends first: 8 teams on 3 courts ended at 19:00
   whatever the box once their pools were made, and at 18:00 with the box checked before the first « Generate ». The quick trial
   was wrong too with the box checked (8 + 4 + 5 teams on 5 courts: announced 19:00, built 20:00). So, as a last resort like the
   second search of a build: when the schedule just built ends after closing time (Rayan: « Jamais après fermeture ») or plays a
   third match in a row, the other way is built for real (build) and kept when the judge ranks it first, up to the end of the day.
   Never once a match is played. Returns the names of the categories whose pools changed. */
function wayAgain(ev, build) {
  const way = otherWay(ev);
  const v = ev.report && ev.report.v;
  if (!way || !v || S.matches.some(m => m.ev === ev.id && played(m))) return [];
  if (!objTerm(v, 'lateMin') && !objTerm(v, 'thirds')) return [];
  const back = evSnap(ev);
  const names = ev.divs.filter((d, i) => way[i]).map(d => d.name);
  let better = false;
  try {
    better = simulate({ ev, keep: x => x }, () => {
      setWay(ev, way);
      build();
      return objCmp(ev.report.v, v, OBJ_KEYS.indexOf('end') + 1) < 0;
    });
  } finally {
    if (!better) back();
  }
  return better ? names : [];
}
/* « Generate », as every button of the organizer runs it: the build, then the other way as a last resort (wayAgain). Returns the
   names of the categories whose pools changed with it. */
function generate(ev) {
  buildEvent(ev);
  return wayAgain(ev, () => buildEvent(ev));
}

/* 18.25 (Chris, 2 Dec.: "no schedule may end after closing time"; Muse, 18.24: "a warning only, nothing helps").
   18.61 (Rayan: « l'app dit juste de mettre les matchs de poule à 30 minutes, MAIS C'EST PAS ÇA QUI SE PASSE EN VRAI VIE »; Test 5 ended late
   because of an 8-team consolation, and the only offer was shorter pool matches). Every setting an organizer really changes to make a
   day fit is a lever, ranked by how much it bothers the teams (Rayan: « c'est moins grave qu'on enlève des équipes de la consolation que
   on raccourcisse les matchs »). Each lever alone is tried on the real tournament (or, before the schedule, on the capacity trial), then
   the useful ones are combined, cheapest first, until the day ends before closing. The search runs in the background (fitStep). */
function probeWith(ev, mutate, lite) {
  const base = ev.report ? ev.report.base : undefined;
  return simulate({ ev, mutate }, () => {
    try {
      const build = () => buildEvent0(ev, base, null, lite);
      build();
      wayAgain(ev, build);
      const ms = S.matches.filter(m => m.ev === ev.id),
        o = overHours(ev);
      return {
        end: Math.max(...ms.map(mEnd)),
        over: o ? o.n : 0,
        kept: ev.divs.every(d => !minOf(ev, d) || d.teams.length < 2 || ((guarantee(d) || {}).low || 0) >= minOf(ev, d))
      };
    } catch (e) {
      return null;
    }
  });
}
/* ============ Fewer sets (18.129) ============ */
/* Rayan, 19 Dec. 2026 (« pas de trucs custom avec des points custom, mais juste vraiment le nombre de sets qui correspond à un
   temps »): to end earlier, a format moves one step down in sets and takes the usual length of its new format, instead of keeping
   its format cut by a few minutes. The levers of « Make the day fit » (fitLevers) and of « Why this schedule » (js/justify.js) both
   use these. Lengths: 2 sets to 21 in 45 minutes (Chris's grids, Rayan: « 2 sets, 45 mins ish »), 1 set to 25 in 25 minutes
   (Chris: « 25 points = 25 min »). */
const SETS_MIN = { 'f2-21': 45, 'f1-25': 25 };
/* one step down in sets: 2 out of 3 → 2 sets to 21, 2 sets to 21 → 1 set to 25; null when there is none */
const fewerSets = fk => (isB3(fk) ? 'f2-21' : fk === 'f2-21' ? 'f1-25' : null);
/* the playoff rounds of a category played in 2 out of 3 */
const B3_KEYS = ['early', 'qf', 'sf', 'f', 'cons'];
const b3Rounds = d => B3_KEYS.filter(k => isB3(rFmt(d, k)));
/* The pools of every category one step down in sets: { from, fmt, min }, or null when the categories do not share one pool format,
   when there is no step down or when it is not shorter than the pool matches today. */
function fewerPoolSets(ev) {
  const from = (ev.divs[0] || {}).fmt,
    fmt = from && ev.divs.every(d => d.fmt === from) && fewerSets(from);
  return fmt && SETS_MIN[fmt] < slotMin(ev) ? { from, fmt, min: SETS_MIN[fmt] } : null;
}
const fewerPoolSay = o => (isB3(o.from) ? T('Pools in 2 sets instead of 2 out of 3') : T('Pools in 1 set instead of 2'));
/* On a copy of the tournament: the pools in o.fmt, every pool match o.min long. The playoff rounds keep the format they have today
   (a round without its own format follows the pools'). */
function applyFewerPoolSets(e, o) {
  e.divs.forEach(d => {
    d.rfmt = Object.fromEntries(B3_KEYS.map(k => [k, rFmt(d, k)]));
    d.rfmtAuto = false;
    d.fmt = o.fmt;
  });
  e.slot = o.min;
}
/* On a copy of the tournament: every playoff round played in 2 out of 3 is played in 2 sets to 21, at the length of 2 sets. */
function applyPlayoffsTwoSets(e) {
  e.divs.forEach(d => {
    const ks = b3Rounds(d);
    if (!ks.length) return;
    d.rfmt = Object.assign({}, d.rfmt);
    d.rfmtAuto = false;
    ks.forEach(k => {
      d.rfmt[k] = 'f2-21';
      d.rdur = Object.assign({}, d.rdur, { [k]: SETS_MIN['f2-21'] });
    });
  });
}
/* ============ A smaller main bracket (18.154) ============ */
/* Rayan, 26 Dec. 2026: the size of the brackets is decided at the capacity step, with its real end time, not in a window after
   « Generate » (« J'ai suivi les réglages de l'application, d'où vient ce problème »). The main bracket goes down to the next full
   size (8 → 4, 6 → 4): one round less; one team less would only move the wait. Used by the levers of « Make the day fit »
   (fitLevers) and of « Why this schedule » (js/justify.js).
   { from, to, cons }: the teams of the main bracket today and then, and the size of the consolation when the others must play one:
   the promised matches count a playoff match for every team, whether the app chose so (coverAll, pools-model.js: advPut) or the
   organizer did with his own pools. Nobody loses a promised match (review of 18.154: 8 teams, pools chosen by hand, 3 matches
   instead of 4). Null when the bracket is already as small as it gets. n: the teams of the category (its maximum before they
   register). */
function smallerMain(ev, d, n = d.teams.length) {
  const from = Math.min(mainSeats(d), n);
  const to = from > 4 ? Math.pow(2, Math.floor(Math.log2(from - 1))) : from > 2 ? 2 : 0;
  if (!to) return null;
  const low = x => (guarantee(x) || {}).low || 0;
  const min = minOf(ev, d);
  const broken = low(d) >= min && low(Object.assign({}, d, { advAll: to })) < min;
  const cons = d.advPut != null || broken ? n - to : 0;
  /* a team alone in the consolation would have nobody to play */
  return cons === 1 ? null : { from, to, cons };
}
const smallerMainSay = (d, sm) =>
  T('Main bracket of {0}: {1} teams instead of {2}', esc(d.name), sm.to, sm.from) + (sm.cons ? T(', {0} in the consolation', sm.cons) : '');
function applySmallerMain(d, sm) {
  d.advAll = sm.to;
  if (sm.cons) d.consAll = sm.cons;
  /* the size asked for from now on, when the brackets follow the promise (coverAll reads it at the next draw) */
  if (d.advPut != null) d.advPut = d.advWant = sm.to;
}
/* what the tournament's setting shows while it was never typed: the length its best-of-3 rounds have today */
const b3Shown = ev =>
  b3Of(ev) ||
  (() => {
    const l = [];
    ev.divs.forEach(d =>
      ['early', 'qf', 'sf', 'f'].forEach(k => {
        const fk = (d.rfmt || {})[k];
        if (fk && isB3(fk)) l.push(fmtMinutes(fk));
      })
    );
    return l.length ? Math.max(...l) : 60;
  })();
/* One lever: what it changes (apply, on any copy of the tournament, by category rank), how much it bothers the teams (cost) and what
   it says. Levers that touch the same thing share a group: a combination takes at most one of each. */
function fitLevers(ev) {
  const L = [],
    built = S.matches.some(m => m.ev === ev.id),
    divs = ev.divs.map((d, i) => ({ d, i })).filter(x => !built || x.d.teams.length >= 2),
    nm = d => esc(d.name),
    R = ev.rules || {},
    n = d => d.teams.length || d.max;
  divs.forEach(({ d, i }) => {
    const c = consSeats(d);
    if (c > 4)
      L.push({
        g: 'cons:' + i,
        cost: 1,
        say: () => T('Consolation of {0}: {1} teams instead of {2}', nm(d), 4, c),
        apply: e => {
          const x = e.divs[i];
          x.consAll = 4;
          if (x.advPut != null) x.consWant = 4;
        }
      });
    if (c > 0)
      L.push({
        g: 'cons:' + i,
        cost: 2,
        say: () => T('No consolation in {0}', nm(d)),
        apply: e => {
          const x = e.divs[i];
          x.consAll = 0;
          x.cons = false;
          if (x.advPut != null) x.consWant = 0;
        }
      });
    if (thirdPlace(d))
      L.push({
        g: 'third:' + i,
        cost: 1,
        say: () => T('No 3rd-place match in {0}', nm(d)),
        apply: e => {
          e.divs[i].third = false;
        }
      });
    const rf = d.rfmt || {},
      early = ['early', 'qf'].filter(k => isB3(rf[k] || rf.f || d.fmt));
    if (early.length) {
      const pts = (F(rf.qf || rf.f || d.fmt) || {}).pts || 21;
      L.push({
        g: 'fmt:' + i,
        cost: 3,
        say: () => T('Rounds before the semifinals of {0} in 1 set to {1} instead of 2 out of 3', nm(d), pts),
        apply: e => {
          const x = e.divs[i],
            r0 = x.rfmt || {};
          x.rfmtAuto = false;
          x.rfmt = Object.assign({}, r0);
          ['f', 'sf', 'cons'].forEach(k => {
            x.rfmt[k] = x.rfmt[k] || r0.f || x.fmt;
          });
          early.forEach(k => {
            x.rfmt[k] = 'f1-' + pts;
          });
        }
      });
    }
    const sm = smallerMain(ev, d, n(d));
    if (sm) L.push({ g: 'adv:' + i, cost: 4, say: () => smallerMainSay(d, sm), apply: e => applySmallerMain(e.divs[i], sm) });
  });
  /* the categories play side by side, so the day ends with the last one: the same change in every category is tried too
     (Test 5: removing the consolation of one category alone gained nothing) */
  const per = L.slice();
  ['cons', 'third', 'fmt', 'adv'].forEach(fam => {
    const ls = per.filter(l => l.g.startsWith(fam + ':'));
    const byDiv = {};
    ls.forEach(l => {
      const i = l.g.split(':')[1];
      (byDiv[i] = byDiv[i] || []).push(l);
    });
    const ix = Object.keys(byDiv);
    if (ix.length < 2) return;
    [0, 1].forEach(v => {
      const pick = ix.map(i => byDiv[i][Math.min(v, byDiv[i].length - 1)]);
      if (v && pick.every((l, k) => l === byDiv[ix[k]][0])) return;
      L.push({
        g: fam + ':*',
        cost: Math.max(...pick.map(l => l.cost)) + 0.5,
        say: () => pick.map(l => l.say()).join(' · '),
        apply: e => pick.forEach(l => l.apply(e))
      });
    });
  });
  if (!refWide(ev))
    L.push({
      g: 'refOther',
      cost: 1.5,
      say: () => T('Referees from another pool'),
      apply: e => {
        e.rules.refOther = true;
      }
    }); /* 18.67: costs the teams nothing, before shorter matches */
  /* 18.153: one more match in a row IS the box « Allow 3 matches in a row » of the Schedule rules (row3Tog), offered while it
     is unchecked; the generator then plays a third match in a row only where the day would end after closing time */
  if (!thirdsAllowed(ev))
    L.push({
      g: 'maxPlay',
      cost: 3,
      say: () => T('Allow 3 matches in a row'),
      apply: e => {
        e.rules.maxPlay = ALLOWED_IN_ROW;
      }
    });
  if ((R.refCourts || 1) < 2)
    L.push({
      g: 'ref',
      cost: 3,
      say: () => T('One referee team for 2 courts when needed'),
      apply: e => {
        e.rules.refCourts = 2;
        e.rules.refSet = true;
      }
    });
  /* 18.129: fewer sets, not fewer minutes (see Fewer sets) */
  if (ev.divs.some(d => b3Rounds(d).length))
    L.push({ g: 'b3', cost: 5, say: () => T('Playoffs in 2 sets instead of 2 out of 3'), apply: applyPlayoffsTwoSets });
  const fp = fewerPoolSets(ev);
  if (fp) L.push({ g: 'slot', cost: 6, say: () => fewerPoolSay(fp), apply: e => applyFewerPoolSets(e, fp) });
  const mg = minOf(ev);
  if (mg > 3)
    L.push({
      g: 'promise',
      cost: 9,
      promise: true,
      say: () => T('{0} guaranteed matches instead of {1}', mg - 1, mg),
      apply: e => {
        e.minGames = mg - 1;
        promiseChanged(e);
      }
    });
  return L;
}
/* Put a tournament back exactly as it was (a lever may touch pools, plans or brackets through promiseChanged). Review of 18.61: the
   categories stay the same objects (what holds one keeps reading the real one), and structuredClone keeps what JSON would lose. */
const evSnap = ev => {
  const D = ev.divs.slice(),
    dc = D.map(d => structuredClone(d)),
    rest = structuredClone(Object.assign({}, ev, { divs: null }));
  const put = (o, from) => {
    Object.keys(o).forEach(k => {
      if (!(k in from)) delete o[k];
    });
    Object.assign(o, structuredClone(from));
  };
  return () => {
    put(ev, rest);
    D.forEach((d, i) => put(d, dc[i]));
    ev.divs = D;
  };
};
/* What the levers were worked out on: if a category is added, removed or reordered, or the tournament starts while the window is open,
   the levers no longer point at the right category (review of 18.61) and Apply refuses. */
const fitSig = ev => JSON.stringify([ev.started || false, ev.divs.map(d => d.id), settingsOf(ev)]);
/* The search, one schedule per tick so the page stays alive (Nielsen: past 10 s, say how far along it is). ui.fit holds it. */
function fitStart(src) {
  const ev = src.ev || evById(src.key);
  if (!ev) return;
  const L = fitLevers(ev);
  ui.fit = {
    src,
    key: ev.id,
    L,
    sig: fitSig(ev),
    base: null,
    single: [],
    combos: [],
    todo: [{ set: [] }].concat(L.map((l, i) => ({ set: [i] }))),
    done: 0,
    total: L.length + 1 + 6,
    run: true,
    at: Date.now()
  };
  fitModal();
  clearTimeout(fitStart.t);
  fitStart.t = setTimeout(fitStep, 30);
}
/* Review of 18.61: a lever that throws must leave neither the tournament half-changed nor the search stuck, so each probe is undone
   and any error counts as « this change does not work ». */
function fitProbe(f, idx) {
  const ev = evById(f.key),
    ls = idx.map(i => f.L[i]);
  if (!ev) return null;
  try {
    return fitProbe0(ev, f, ls);
  } catch (e) {
    return null;
  }
}
function fitProbe0(ev, f, ls) {
  if (f.src.counts) {
    const s = capSrc(ev.id);
    if (!s) return null;
    const r = capProbe(() => {
      const e = s.mk();
      ls.forEach(l => l.apply(e));
      return e;
    }, f.src.counts);
    return r ? { end: r.end, over: r.over > 0 ? 1 : 0, kept: r.gu.every((g, i) => !r.mins[i] || g[0] >= r.mins[i]) } : null;
  }
  const undo = evSnap(ev);
  try {
    ls.forEach(l => l.apply(ev));
  } catch (e) {
    undo();
    return null;
  }
  return probeWith(ev, () => undo, true);
}
function fitStep() {
  const f = ui.fit;
  if (!f || !f.run) return;
  const job = f.todo.shift();
  if (job) {
    const r = fitProbe(f, job.set);
    f.done++;
    if (!job.set.length) f.base = r;
    else if (r)
      (job.set.length === 1 ? f.single : f.combos).push(
        Object.assign({ set: job.set, cost: job.set.reduce((a, i) => a + f.L[i].cost, 0) }, r)
      );
    if (!f.todo.length && !f.planned) fitPlan(f);
  }
  if (!f.todo.length) {
    f.run = false;
  }
  if ($('#fitbox')) fitDraw();
  else if (f.run) {
    f.run = false;
    return;
  } /* the window was closed: stop */
  if (f.run) fitStart.t = setTimeout(fitStep, 0);
}
/* After the levers alone: combine the ones that helped, cheapest first, adding the next most useful lever until the day fits. */
/* One change of each kind in a combination. The two sizes of the brackets are one kind: a smaller main bracket may send its teams to
   the consolation, which « No consolation » removes (review of 18.154: the window listed both). */
const fam = l => l.g.split(':')[0].replace(/^adv$/, 'cons');
function fitPlan(f) {
  f.planned = true;
  const base = f.base;
  if (!base) return;
  const ok = r => r && !r.over && (r.kept || f.L[r.set[r.set.length - 1]].promise);
  if (f.single.filter(ok).length >= 3) return;
  const gain = f.single
    .filter(r => r.end < base.end && (r.kept || f.L[r.set[0]].promise))
    .sort((a, b) => (base.end - b.end) / b.cost - (base.end - a.end) / a.cost);
  const seen = new Set(f.single.map(r => r.set.join())),
    add = set => {
      const k = set
        .slice()
        .sort((a, b) => a - b)
        .join();
      if (seen.has(k)) return;
      seen.add(k);
      f.todo.push({ set: set.slice().sort((a, b) => a - b) });
    };
  gain.slice(0, 3).forEach(first => {
    let set = [first.set[0]];
    for (const r of gain) {
      if (set.length >= 4) break;
      const l = r.set[0];
      if (set.includes(l) || set.some(i => fam(f.L[i]) === fam(f.L[l]))) continue;
      set = set.concat(l);
      add(set);
    }
  });
  f.total = f.done + f.todo.length;
}
/* The three best answers: those that end before closing (and keep the promise unless that is the change), least bothersome first. */
function fitResults(f) {
  const all = f.single.concat(f.combos).filter(r => !r.over && (r.kept || r.set.some(i => f.L[i].promise)));
  const out = [],
    key = r =>
      r.set
        .map(i => f.L[i].g)
        .sort()
        .join(); /* same changes reached twice: one */
  all
    .sort((a, b) => a.cost - b.cost || a.set.length - b.set.length || a.end - b.end)
    .forEach(r => {
      if (
        out.length < 3 &&
        !out.some(o => r.set.every(i => o.set.includes(i)) || (o.set.every(i => r.set.includes(i)) && o.cost <= r.cost)) &&
        !out.some(o => key(o) === key(r))
      )
        out.push(r);
    });
  return out;
}
/* "13 h 00" or "dimanche 13 h 00" when the end falls on another day than closing time */
const overEnd = o => (o.nextDay ? T('{0} at {1}', fDate(o.lastEnd - 1), fTime(o.lastEnd)) : fTime(o.lastEnd));

/* ============ State ============ */
const LIVE =
  window.LIVE_SITE ||
  (() => {
    try {
      return localStorage.getItem('sideout-mode') === 'live';
    } catch (e) {
      return false;
    }
  })(); /* issue #10 (Rayan, 10 Dec.): the real site has no demo mode, so a shared tournament link always shows the real tournament */
const KEY = LIVE ? 'sideout-live-v1' : 'sideout-claude-v7';
function load() {
  const get = k => {
    try {
      return JSON.parse(store.get(k) || 'null');
    } catch (e) {
      return null;
    }
  };
  const s7 = get(KEY);
  if (s7 && s7.v === 7) {
    S = s7;
    return;
  }
  if (LIVE) {
    S = emptyLive();
    return;
  }
  seed();
}
/* Several tabs share one save. Each save is stamped with the app version; a tab never overwrites a save made by a newer
   version (it asks to reload instead), and every tab picks up the other tabs' changes right away. */
const verNum = v =>
  String(v || '0')
    .split('.')
    .map(Number)
    .reduce((a, x, i) => a + x / Math.pow(1000, i), 0);
let staleTab = false,
  simRunning = false,
  applyingRemote = false;
/* A tab running an older version must not let anyone change anything (its changes could not be saved): it is locked behind a "Reload" screen. */
function checkStale() {
  if (staleTab) return true;
  try {
    const cur = JSON.parse(store.get(KEY) || 'null');
    if (cur && cur.appV && verNum(cur.appV) > verNum(APP_VERSION)) {
      staleTab = true;
      staleBanner();
    }
  } catch (e) {}
  return staleTab;
}
function save() {
  if (simRunning || applyingRemote || checkStale())
    return; /* showing another tab's data must not write it back (two tabs would bounce saves forever) */
  S.appV = APP_VERSION;
  S.savedAt = Date.now();
  store.set(KEY, JSON.stringify(S));
  if (LIVE) cloudQueue();
}
function staleBanner() {
  if ($('#stalebar')) return;
  const el = document.createElement('div');
  el.id = 'stalebar';
  el.setAttribute('role', 'alertdialog');
  el.innerHTML =
    `<div class="stalecard"><b>${T('Sideout was updated in another tab')}</b><span>` +
    `${T('Reload this page to continue. Changes made here could not be saved.')}</span>` +
    `<button class="btn primary" onclick="location.reload()">${T('Reload')}</button></div>`;
  document.body.appendChild(el);
}
['focus', 'visibilitychange'].forEach(t =>
  window.addEventListener(t, () => {
    if (!document.hidden) checkStale();
  })
);
window.addEventListener('storage', e => {
  if (e.key !== KEY || !e.newValue) return;
  try {
    const n = JSON.parse(e.newValue);
    if (!n || n.v !== 7) return;
    if (n.appV && verNum(n.appV) > verNum(APP_VERSION)) {
      staleTab = true;
      staleBanner();
      return;
    }
    // a tab still running an older version wrote its old data: ignore it and put ours back
    if (!n.appV || verNum(n.appV) < verNum(APP_VERSION)) {
      if (!staleTab) {
        S.appV = APP_VERSION;
        store.set(KEY, JSON.stringify(S));
      }
      return;
    }
    S = n;
    LANG = okLang(S.lang);
    applyingRemote = true;
    try {
      const box = $('#modal');
      if (!box.innerHTML) render();
      else {
        const kids = [...box.childNodes];
        render();
        box.replaceChildren(...kids);
      }
    } /* keep the open form itself (typed values, focus), not a copy of its HTML */ finally {
      applyingRemote = false;
    }
  } catch (err) {
    applyingRemote = false;
  }
});
const ui = {
  route: 'home',
  id: null,
  tab: {},
  disc: { org: '', q: '', city: '', days: 'any', level: '', type: '', gender: '', from: 'Montréal', radius: 'any', spots: false },
  orgEv: null,
  orgTab: 'setup',
  bracket: 'main',
  schedDiv: '',
  onlyNoRef: false,
  shut: {},
  omenu: false /* the organizer's side menu is open as a drawer on a phone (orgMenu, js/organizer.js) */
};
const isOrgUser = () => myOrgs().length > 0;

/* ---- solo players ----
   18.51 (Rayan: "a player can register alone as a 'solo player' and get recruited by teams to complete them"; "he has to enter his
   phone number... the team captain will use it to contact him"). The list lives on the server in its own table (free_agents), never
   in the tournament data that every visitor can read: a player sees his own line, the organizers and the captains of the category
   see the others. Demo mode keeps the same rules on this phone (S.free).
   18.62 (Rayan: « quand un capitaine accepte la demande, c'est là qu'il voit le # de téléphone »): a captain sees the name and the note,
   and the number only of the players he recruited. The line stays after recruiting, with the team (team_id), so he finds it again.
   Live: the phone column is not readable; free_agent_phones() gives what this account may see (supabase/007). */
const FA = { at: {} }; /* event id -> the lines the server lets this account see; at: when they were last loaded */
const faCaptainOf = (ev, divId) => (ev.divs.find(d => d.id === divId)?.teams || []).find(t => S.teams[t]?.captain === S.me) || null;
function faList(ev) {
  if (LIVE) return FA.me === S.me ? FA[ev.id] || [] : [];
  const sees = f =>
    f.user_id === S.me ||
    isAdmin(ev.org) ||
    (f.team_id && S.teams[f.team_id]?.captain === S.me && S.teams[f.team_id].players.includes(f.user_id));
  return (S.free || [])
    .filter(f => f.event_id === ev.id && (f.user_id === S.me || isAdmin(ev.org) || faCaptainOf(ev, f.div_id)))
    .map(f => (sees(f) ? f : Object.assign({}, f, { phone: '' })));
}
const faFree = ev => faList(ev).filter(f => !f.team_id); /* still looking for a team */
const faMine = ev => faFree(ev).find(f => f.user_id === S.me) || null; /* once recruited, no longer « on the list » */
/* issue #17 (Muse, 18.71; Rayan: « of course »): a solo registration also shows under « My tournaments ». The tournaments this account
   is a solo player in, not yet recruited (once recruited, the team brings it there). Live: one small read of this account's own lines. */
const faMineIds = () =>
  isGuest()
    ? []
    : LIVE
      ? FA.me === S.me
        ? FA.mineIds || []
        : []
      : (S.free || []).filter(f => f.user_id === S.me && !f.team_id).map(f => f.event_id);
function faKickMine() {
  if (!LIVE || isGuest() || !sbc)
    return; /* 18.76 (own QA): the first drawing runs before the server client exists; it threw there and left the page blank. cloudStart draws again once connected */
  faOwner();
  if (Date.now() - (FA.mineAt || 0) < 30000) return;
  FA.mineAt = Date.now();
  const who = S.me;
  sbc
    .from('free_agents')
    .select('event_id,team_id')
    .eq('user_id', who)
    .then(({ data, error }) => {
      if (error || !data || S.me !== who) return;
      const ids = data
        .filter(x => !x.team_id)
        .map(x => x.event_id)
        .sort();
      if (ids.join() !== (FA.mineIds || []).join()) {
        FA.mineIds = ids;
        render();
      }
    });
}
const inMine = e => e.divs.some(d => d.teams.concat(d.wait).some(onTeam)) || faMineIds().includes(e.id);
const phoneOk = p => /^[0-9 +().-]+$/.test(p || '') && p.replace(/\D/g, '').length >= 10;
/* 18.62 (Rayan: « le format (514) - xxx - xxxx, et que les personnes voient ce format en écrivant leur numéro »; 18.64: « 514 était un
   exemple », any area code). A leading 1 is dropped; more than 10 digits are kept after the last group. A number that starts with
   « + » (outside North America) is kept as typed: 18.62 showed a saved +33 number squeezed into (336) - 123 - 45678. */
const fmtPhone = v => {
  const t = String(v || '').trim();
  if (t.startsWith('+')) return t;
  let d = t.replace(/\D/g, '');
  if (d.length === 11 && d[0] === '1') d = d.slice(1);
  if (!d) return '';
  return '(' + d.slice(0, 3) + (d.length > 3 ? ') - ' + d.slice(3, 6) : '') + (d.length > 6 ? ' - ' + d.slice(6) : '');
};
const faOpen = ev => ev.regOpen && !ev.started;
/* review of 18.74: every line loaded belongs to one account; another account (sign-out, sign-in on a shared phone) starts from nothing */
function faOwner() {
  if (FA.me === S.me) return;
  Object.keys(FA).forEach(k => {
    if (!['at', 'me'].includes(k)) delete FA[k];
  });
  FA.at = {};
  FA.me = S.me;
}
function faKick(ev) {
  if (!LIVE || isGuest() || !sbc) return;
  faOwner();
  if (Date.now() - (FA.at[ev.id] || 0) < 30000) return;
  FA.at[ev.id] = Date.now();
  faLoad(ev);
}
async function faLoad(ev) {
  faOwner();
  const who = S.me;
  const { data, error } = await sbc
    .from('free_agents')
    .select('event_id,div_id,user_id,name,note,created_at,team_id')
    .eq('event_id', ev.id)
    .order('created_at');
  if (error || S.me !== who) return;
  const ph = await sbc.rpc('free_agent_phones', { p_event: ev.id });
  if (S.me !== who) return;
  const by = new Map(((ph && ph.data) || []).map(r => [r.user_id, r.phone]));
  (data || []).forEach(f => {
    f.phone = by.get(f.user_id) || '';
  });
  const was = JSON.stringify(FA[ev.id] || []);
  FA[ev.id] = data || [];
  if (JSON.stringify(FA[ev.id]) !== was) render();
}
/* 18.78 (Rayan, 10 Dec.: a captain may cancel his team's registration before registration closes). Live: the notify
   function (op "withdraw") does it with srv_withdraw_team (supabase/008), since only organizers write the tournament, then sends
   the notifications with push, and the email to the captain whose team takes the spot (promoteNext). The team leaves its
   category and its card is deleted, as an organizer's next save would do (packEvent keeps only the categories' teams). Not once
   a schedule names it: the organizer removes it and makes the schedule again. The organizers are told when it had paid (refund). */
const WD_ERR = {
  closed: 'Registration is closed for this tournament.',
  schedule: 'The schedule is already made: ask the organizer to remove your team.',
  'not your team': 'Only the captain can withdraw the team.'
};
const wdErr = e =>
  T(
    WD_ERR[Object.keys(WD_ERR).find(k => String((e && e.message) || '').includes(k))] ||
      'Could not save. Check your connection and try again.'
  );
async function withdrawTeam(ev, t) {
  const tm = team(t),
    div = tm && ev.divs.find(d => d.id === tm.div),
    gone = () => {
      div.teams = div.teams.filter(x => x !== t);
      div.wait = div.wait.filter(x => x !== t);
      delete S.teams[t];
    };
  if (!tm || tm.captain !== S.me) throw new Error('not your team');
  if (!ev.regOpen || ev.started) throw new Error('closed');
  if (S.matches.some(m => m.ev === ev.id && [m.home, m.away, m.ref].includes(t))) throw new Error('schedule');
  if (LIVE) {
    const { data, error } = await sbc.functions.invoke('notify', { body: { op: 'withdraw', event: ev.id, team: t } });
    if (error || !data || data.error) throw new Error((data && data.error) || 'net');
    gone();
    save0();
    pullNow();
    return;
  } /* the team that took the spot arrives with the pull */
  const paid = tm.paid && div.price > 0;
  gone();
  (S.orgs.find(o => o.id === ev.org)?.admins || [])
    .filter(u => u !== S.me)
    .forEach(u =>
      paid
        ? note(u, '{0} withdrew from {1}. It had paid {2} $: refund it.', [tm.name, ev.name, div.price], '#ev-' + ev.id)
        : note(u, '{0} withdrew from {1}.', [tm.name, ev.name], '#ev-' + ev.id)
    );
  promoteNext(ev, div);
  save();
}
const FA_ERR = {
  closed: 'Registration is closed for this tournament.',
  already: 'You are already on a team in this tournament.',
  phone: 'Enter a phone number with at least 10 digits.',
  gone: 'This player is no longer on the list.'
};
const faErr = e =>
  T(
    FA_ERR[Object.keys(FA_ERR).find(k => String((e && e.message) || '').includes(k))] ||
      'Could not save. Check your connection and try again.'
  );
async function faJoin(ev, divId, phone, note) {
  if (LIVE) faOwner();
  if (LIVE) {
    const { error } = await sbc.rpc('free_agent_join', { p_event: ev.id, p_div: divId, p_phone: phone, p_note: note });
    if (error) throw error;
    FA.at[ev.id] = Date.now();
    FA.mineAt = 0;
    await faLoad(ev);
    return;
  }
  if (ev.divs.some(d => d.teams.concat(d.wait || []).some(onTeam))) throw new Error('already');
  S.free = (S.free || []).filter(f => !(f.event_id === ev.id && f.user_id === S.me));
  S.free.push({ event_id: ev.id, div_id: divId, user_id: S.me, name: me().name || '', phone, note, created_at: new Date().toISOString() });
  save();
}
async function faLeave(ev) {
  if (LIVE) faOwner();
  if (LIVE) {
    const { error } = await sbc.rpc('free_agent_leave', { p_event: ev.id });
    if (error) throw error;
    FA.mineAt = 0;
    await faLoad(ev);
    return;
  }
  S.free = (S.free || []).filter(f => !(f.event_id === ev.id && f.user_id === S.me));
  save();
}
async function faRecruit(ev, userId, teamId) {
  const f = faList(ev).find(x => x.user_id === userId),
    t = S.teams[teamId];
  let phone = f && f.phone;
  if (LIVE) {
    const { data, error } = await sbc.rpc('free_agent_recruit', { p_event: ev.id, p_user: userId, p_team: teamId });
    if (error) throw error;
    phone = (data && data.phone) || phone;
    await cloudPull();
    applyRemote();
    await faLoad(ev);
  } else {
    if (!f) throw new Error('gone');
    if (t.players.includes(userId) || ev.divs.some(d => d.teams.some(x => S.teams[x]?.players.includes(userId))))
      throw new Error('already');
    const row = S.free.find(x => x.event_id === ev.id && x.user_id === userId);
    if (!row || row.team_id) throw new Error('gone');
    phone = row.phone;
    t.players.push(userId);
    S.users[userId] = S.users[userId] || { id: userId, name: f.name, first: f.name, last: '' };
    row.team_id = teamId;
    row.recruited_at = new Date().toISOString();
    save();
  }
  note(userId, '{0} recruited you for {1}. Your captain will contact you.', [t.name, ev.name], '#ev-' + ev.id);
  return Object.assign({}, f, { phone });
}
