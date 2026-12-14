/* Sideout · js/schedule.js
   The schedule generator: pools on courts, referees, playoffs, scoring of candidate schedules, and the changes made after
   generation (absent team, one pool in 3 sets, one category redone while the others stay frozen).
   Plain scripts loaded in order by index.html: everything declared at the top level is shared by all the files. */
/* ============ Schedule generator ============
   1. Pools: snake seeding into the requested number of pools (or by target size).
   2. Pool play: many candidate layouts over a shared slot timeline (all days, per-day courts): a court per pool (packPools) and
      the column, block and round-by-round layouts (packTape), each keeping max matches in a row, then a referee team for every
      match (same pool first, never while playing). buildEvent ranks them quickly, builds the best ones in full and keeps the best.
   3. Playoffs: main + consolation brackets (byes when not a power of 2), placed slot by slot after pools;
      each bracket match gets a referee "seat" (an eliminated team or a team waiting for its next match). */
function mkMatch(o) {
  return Object.assign({ id: 'm' + uid(), sets: [], status: 'scheduled', log: [], live: null, ref: null, refSpec: null }, o);
}
/* Pool combinations that add up to n teams, where every team plays exactly G pool games:
   a pool of G+1 (everyone plays everyone), a cross pool of 2G (each half plays the other), or a bigger pool with G games. */
function specFor(s, G) {
  if (s - 1 < G) return null;
  if (s - 1 === G || (s % 2 && G % 2 && s - 1 === G + 1)) return { size: s, cross: false, games: 0 };
  if (s % 2 && G % 2) return null;
  /* odd pool × odd games: one team would play fewer */ if (s === 2 * G) return { size: s, cross: true, games: 0 };
  return { size: s, cross: false, games: G };
}
function planIdeas(n, G) {
  const out = [];
  const ok = s => !!specFor(s, G);
  /* 18.27 (Chris, 8 Dec.: "never propose 1 pool of 10, it is 2 pools of 5"): no pool larger than 9 */
  for (let s = 4; s <= 9; s++) if (ok(s) && n % s === 0 && n / s <= 8) out.push([[n / s, s]]);
  for (let s1 = 4; s1 <= 8; s1++)
    for (let s2 = s1 + 1; s2 <= Math.min(9, s1 + 2); s2++) {
      if (!ok(s1) || !ok(s2)) continue;
      for (let a = 1; a * s1 < n; a++) {
        const r = n - a * s1;
        if (r % s2 === 0 && r / s2 >= 1 && a + r / s2 <= 8)
          out.push([
            [a, s1],
            [r / s2, s2]
          ]);
      }
    }
  const exact = s => (specFor(s, G) && specFor(s, G).games === 0 ? 0 : 1);
  const score = c =>
    c.length * 10 +
    c.reduce((x, [, s]) => x + exact(s) * 3, 0) +
    Math.abs(c.reduce((x, [k, s]) => x + k * s, 0) / c.reduce((x, [k]) => x + k, 0) - (G + 1));
  return out.sort((a, b) => score(a) - score(b)).slice(0, 6);
}
/* 18.42 (Rayan: "2 matches per team in a pool is not acceptable... for 4 teams: 3 pool matches + 1 playoff match; or 4 pool
   matches"). A tournament promises a number of matches to every team (ev.minGames: 4 on a new tournament, absent on the older ones,
   where nothing changes). A category whose pools nobody chose gets the pool format that keeps the promise, one of two ways
   (d.minMode): 'pool' = that many pool matches; 'po' = one pool match less and every team in a bracket, main or consolation.
   The capacity card and the real schedule both go through here, so what was announced is what gets played. */
/* 18.46 (Rayan: "an advanced option to change the minimum for one category"): d.minOwn replaces the tournament's number for that category.
 */
const minOf = (ev, d) => {
  const g = +(d && d.minOwn) || +(ev && ev.minGames) || 0;
  return g >= 3 ? g : 0;
};
/* Every team in a bracket: the main one keeps the size the organizer wants (8 unless changed by hand), the others go to the consolation;
   a team that would be alone there joins the main bracket. Called again each time the number of teams changes, so the wish is kept
   apart (advWant, consWant) from what was last written (advPut): 6 teams then 12 gives 8 + 4, not 6 + 6. */
function coverAll(d) {
  const n = d.teams.length;
  if (!n) return;
  if (d.advPut == null || d.advAll !== d.advPut) {
    d.advWant = d.advAll || 8;
    d.consWant = d.consAll || 0;
  }
  let A = clamp(d.advWant || 8, 2, n);
  if (n - A === 1) A = n;
  d.advAll = d.advPut = A;
  d.consAll = n - A;
}
/* 18.49 (independent review of 18.41–18.48): when the promise is kept in the pools, or turned off, the brackets go back to what the
   organizer had (the main bracket AND the consolation), unless he changed them by hand in the meantime. */
function uncoverAll(d) {
  if (d.advPut == null) return;
  if (d.advAll === d.advPut) {
    d.advAll = d.advWant || 8;
    d.consAll = d.consWant || 0;
  }
  delete d.advPut;
  delete d.advWant;
  delete d.consWant;
}
function autoPlan(ev, d, n) {
  const M = minOf(ev, d);
  if (!M || d.poolCount > 0) return null;
  for (const mode of d.minMode === 'po' ? ['po', 'pool'] : ['pool', 'po']) {
    const G = mode === 'po' ? M - 1 : M;
    const c = planIdeas(n, G)[0];
    if (c) return { mode, plan: c.flatMap(([k, sz]) => Array.from({ length: k }, () => Object.assign({}, specFor(sz, G)))) };
  }
  return null;
}
function makePools(div) {
  const teams = div.teams.slice();
  const n = teams.length;
  if (n < 2) {
    div.pools = [];
    return;
  }
  /* 18.48 (Muse, audit 18.47: "1 pool of 6, 4 matches" chosen, a 7th team added: pools of 3 and 4 with 2 matches, and "1 without a
     pool" in red). Pools chosen for another number of teams cannot be kept; with a promise they are worked out again the way that
     was chosen (the chip clicked set d.minMode), instead of falling back to the plain pools of 4. */
  if (!div.plan || !div.plan.length || div.planAuto || (!planOk(div) && minOf(evOfDiv(div), div))) {
    const ev = evOfDiv(div);
    /* issue #14 (Duo, 18.73): pools picked on the category page for 8 teams, a 9th team joins: the category goes back to the way chosen
       on Capacity (it was still playing the way of the old pick, while Capacity no longer named it as having its own pools). Also runs on
       the scratch copies of capProbe, which are thrown away. */
    if (ev && ev.minWay && div.plan && div.plan.length && !div.planAuto) div.minMode = ev.minWay;
    const au = ev ? autoPlan(ev, div, n) : null;
    if (au) {
      div.plan = au.plan;
      div.planAuto = true;
      if (au.mode === 'po') coverAll(div);
      else uncoverAll(div);
    } else {
      uncoverAll(div);
      if (div.planAuto) {
        delete div.plan;
        delete div.planAuto;
      }
    }
  }
  const plan = planOk(div) ? div.plan : null;
  /* pools come from the plan, else the pool size */
  let P = plan ? plan.length : div.poolCount > 0 ? div.poolCount : Math.max(1, Math.round(n / (div.poolSize || 4)));
  if (!plan) P = clamp(P, 1, Math.floor(n / 2));
  div.pools = Array.from({ length: P }, (_, i) => ({ id: LET[i], teams: [] }));
  if (div.drawMode === 'random') {
    const R = rng(Date.now() % 1e9);
    for (let i = teams.length - 1; i > 0; i--) {
      const j = Math.floor(R() * (i + 1));
      [teams[i], teams[j]] = [teams[j], teams[i]];
    }
  }
  div.manual = false;
  if (plan) {
    const capOf = k => +plan[k].size;
    let i = 0;
    let r = 0; // snake order, skipping full pools
    while (i < teams.length) {
      const order = Array.from({ length: P }, (_, k) => (r % 2 ? P - 1 - k : k));
      let put = false;
      for (const k of order) {
        if (i >= teams.length) break;
        if (div.pools[k].teams.length < capOf(k)) {
          div.pools[k].teams.push(teams[i++]);
          put = true;
        }
      }
      r++;
      if (!put) break;
    }
    return;
  }
  teams.forEach((t, i) => {
    const r = Math.floor(i / P);
    const k = r % 2 ? P - 1 - (i % P) : i % P;
    div.pools[k].teams.push(t);
  });
}
/* Pools are kept as drawn (or as moved by hand) while they still hold exactly the division's teams. */
const poolsMatch = d =>
  d.pools.length > 0 &&
  d.pools.every(p => p.teams.length) &&
  d.pools
    .flatMap(p => p.teams)
    .sort()
    .join() === d.teams.slice().sort().join() &&
  (!planOk(d) || (d.pools.length === d.plan.length && d.pools.every((p, i) => p.teams.length === +d.plan[i].size)));
/* All pairs (round robin), or only the first k rounds so each team plays k games. */
/* Pool plan: d.plan = [{ size, cross, games, seq }] one entry per pool (A, B, C…). cross: the two halves of the pool play each other
   (seeds 1·4·5·8 against 2·3·6·7). games: 0 = everyone (or the whole other half). seq: a custom order of matches, by seed number in the
   pool. */
const planOk = d => !!(d.plan && d.plan.length && d.plan.reduce((a, x) => a + (+x.size || 0), 0) === d.teams.length);
/* Pools the organizer chose himself (moved by hand, or picked on the category page for its number of teams): the tournament-wide way of
   guaranteeing matches does not change them. One test for promiseChanged, the capacity trial and its hint (review of 18.73). */
const ownPools = d =>
  !!d.manual ||
  (!d.planAuto && !!(d.plan && d.plan.length) && d.plan.reduce((a, x) => a + (+x.size || 0), 0) === (d.teams.length || d.max));
/* 18.36: how long the matches of a pool last. In order: the length typed for the pool; the category's length ("Length of a match",
   else the tournament's), in proportion to the points of the pool's own format when it has one (2 sets to 21 at 45 min -> 3 sets
   21-21-15 at 60 min, 1 set at 25 min). */
const fmtW = fk => F(fk).to.reduce((a, x) => a + x, 0) || 1;
const scaleLen = (base, from, to) => (from === to ? base : clamp(Math.round((base * fmtW(to)) / fmtW(from) / 5) * 5, 5, 240));
const catLen = (ev, d) => +d.mlen || ev.slot || 30;
const poolLen = (ev, d, p) => {
  const x = planOf(d, p);
  return +x.len ? clamp(+x.len, 5, 240) : scaleLen(catLen(ev, d), d.fmt, x.fmt || d.fmt);
};
/* Pool matches are packed on one grid (the tournament's length). When a pool's matches are longer, every match keeps its court and its
   place in the order, and starts as soon as its court and its three teams (the referee too) are free: later matches move down, nothing
   overlaps, pauses are respected. Shorter matches keep their grid time and simply end sooner. */
function retimePools(ev, divs, ms) {
  const slot = ev.slot || 30;
  const dOf = {};
  divs.forEach(d => {
    dOf[d.id] = d;
  });
  let any = false;
  ms.forEach(m => {
    if (m.stage !== 'pool') return;
    const d = dOf[m.div];
    const p = d && d.pools.find(q => q.id === m.pool);
    const L = p ? poolLen(ev, d, p) : slot;
    if (L !== slot) {
      m.dur = L;
      if (L > slot) any = true;
    } else delete m.dur;
  });
  if (!any) return;
  const order = ms.filter(m => m.stage === 'pool').sort((a, b) => a.start - b.start || courtNo(a.court) - courtNo(b.court));
  const cFree = {};
  const tFree = {};
  const swEnd = {};
  order.forEach(m => {
    const who = [m.home, m.away, m.ref].filter(Boolean);
    const L = mLen(m);
    let t = Math.max(m.start, cFree[m.court] || 0, ...who.map(x => tFree[x] || 0));
    if (m.swiss > 1) t = Math.max(t, swEnd[m.div + m.pool + (m.swiss - 1)] || 0);
    for (let g = 0; g < 6; g++) {
      const pz = pausesOn(ev, schedDay(ev, t)).find(q => t < q.e && t + L > q.s);
      if (!pz) break;
      t = pz.e;
    }
    m.start = t;
    const e = t + L;
    cFree[m.court] = e;
    who.forEach(x => {
      tFree[x] = e;
    });
    if (m.swiss) {
      const k = m.div + m.pool + m.swiss;
      swEnd[k] = Math.max(swEnd[k] || 0, e);
    }
  });
}
const poolFmt = (d, p) => planOf(d, p).fmt || d.fmt;
/* Swiss pool: everyone plays the same number of rounds; round 1 by seeds, then each round pairs teams with the same record
   (never twice the same opponent). Rounds are reserved in the schedule and paired once the previous round is played. */
/* Chris (13 Dec., « Test 1 VRS22 »): a plan of 4+5+9 kept after a 19th team joined. The pools were drawn again (3-4-4-4-4) but each one
   still took the settings of the plan row with its letter, so pool C (4 teams) played the best of 5 meant for the pool of 9 and kept its
   court until 21:00, pushing the finals past midnight. A plan row only describes its pool while the plan holds exactly the teams. */
const planOf = (d, p) => poolMemo('plan', d, p, () => (planOk(d) && d.plan.length === d.pools.length && d.plan[d.pools.indexOf(p)]) || {});
/* While a schedule is built the pools do not change, and their plan row and match list are asked thousands of times (13 000 match lists
   per build, map §7): kept per pool for that build only (buildEvent0 sets PM_MEMO). */
let PM_MEMO = null;
const poolMemo = (k, d, p, f) => {
  if (!PM_MEMO || !p) return f();
  let m = PM_MEMO.get(p);
  if (!m || m.d !== d) PM_MEMO.set(p, (m = { d }));
  return k in m ? m[k] : (m[k] = f());
};
const isSwiss = (d, p) => !!planOf(d, p).swiss;
const swissRounds = (d, p) => Math.max(1, Math.min(Math.max(1, p.teams.length - 1), +planOf(d, p).rounds || 4));
function swissFirst(teams) {
  const h = Math.floor(teams.length / 2);
  return Array.from({ length: h }, (_, i) => [teams[i], teams[i + h]]);
}
function swissStand(d, p, ms) {
  const st = {};
  p.teams.forEach((t, i) => (st[t] = { t, seed: i, w: 0, mp: 0, opp: [], byes: 0 }));
  ms.filter(played).forEach(m => {
    const r = res(m);
    [m.home, m.away].forEach(t => {
      if (st[t]) {
        st[t].mp++;
        st[t].opp.push(t === m.home ? m.away : m.home);
      }
    });
    if (st[r.winner]) st[r.winner].w++;
  });
  const pct = t => (st[t] && st[t].mp ? st[t].w / st[t].mp : 0);
  Object.values(st).forEach(x => {
    x.owp = x.opp.length ? x.opp.reduce((a, o) => a + pct(o), 0) / x.opp.length : 0;
  });
  return Object.values(st).sort((a, b) => b.w - a.w || b.owp - a.owp || a.seed - b.seed);
}
function swissPair(d, p, ms, roundsDone) {
  const met = (a, b) => ms.some(m => (m.home === a && m.away === b) || (m.home === b && m.away === a));
  let list = swissStand(d, p, ms.filter(played));
  if (list.length % 2) {
    const played1 = t => ms.filter(m => m.home === t || m.away === t).length;
    const bye =
      list
        .slice()
        .reverse()
        .find(x => played1(x.t) >= roundsDone) || list[list.length - 1];
    list = list.filter(x => x !== bye);
  }
  const go = rest => {
    if (!rest.length) return [];
    const [a, ...others] = rest;
    const cands = others.map((b, i) => [b, i]).sort((x, y) => Math.abs(a.w - x[0].w) - Math.abs(a.w - y[0].w) || x[1] - y[1]);
    for (const [b] of cands) {
      if (met(a.t, b.t)) continue;
      const r = go(others.filter(x => x !== b));
      if (r) return [[a.t, b.t], ...r];
    }
    return null;
  };
  const out = go(list) || list.reduce((acc, x, i) => (i % 2 ? acc : acc.concat([[x.t, list[i + 1]?.t]])), []).filter(x => x[1]);
  return out;
}
let swissBusy = false;
function syncSwiss() {
  if (swissBusy) return;
  swissBusy = true;
  const refill = new Set();
  try {
    S.events.forEach(ev =>
      ev.divs.forEach(d =>
        d.pools.forEach(p => {
          const ms = S.matches.filter(m => m.ev === ev.id && m.div === d.id && m.pool === p.id && m.swiss);
          if (!ms.length) return;
          const R = Math.max(...ms.map(m => m.swiss));
          for (let r = 2; r <= R; r++) {
            const cur = ms.filter(m => m.swiss === r);
            if (!cur.length || cur.every(m => m.home && m.away)) continue;
            const before = ms.filter(m => m.swiss < r);
            if (!before.every(m => m.home && m.away && played(m))) return;
            const pairs = swissPair(d, p, before, r - 1);
            const slotsOrd = cur.slice().sort((a, b) => a.start - b.start || courtNo(a.court) - courtNo(b.court));
            slotsOrd.forEach((m, i) => {
              const pr = pairs[i];
              if (!pr) {
                S.matches = S.matches.filter(x => x !== m);
                return;
              }
              m.home = pr[0];
              m.away = pr[1];
              m.hs = m.as = null;
              m.ref = null;
              m.refSpec = null;
              m.log.push({ at: Date.now(), who: null, k: 'Swiss round {0}: paired by record', a: [r] });
              S.matches
                .filter(x => x.ev === ev.id && x.start === m.start && x !== m && !played(x) && (x.ref === pr[0] || x.ref === pr[1]))
                .forEach(x => {
                  x.ref = null;
                  x.refSpec = null;
                });
            });
            if (ev.started)
              slotsOrd
                .filter(m => m.home)
                .forEach(m =>
                  notifyTeams(
                    [m.home, m.away],
                    '{0}: round {1} is set. {2} vs {3} at {4}, {5}.',
                    [ev.name, r, tName(m.home), tName(m.away), fTime(m.start), cName(m.court)],
                    '#ev-' + ev.id
                  )
                );
            refill.add(ev);
            return;
          }
        })
      )
    );
  } finally {
    swissBusy = false;
  }
  refill.forEach(ev => fillMissingRefs(ev));
}
function poolSpec(d, p) {
  const sp = planOf(d, p);
  return { swiss: !!sp.swiss, cross: !!sp.cross, games: sp.games ?? d.gamesPer ?? 0, seq: sp.seq || null };
}
function halves(teams) {
  const A = [];
  const B = [];
  teams.forEach((t, i) => (i % 4 === 0 || i % 4 === 3 ? A : B).push(t));
  return [A, B];
}
function crossPairs(teams, k) {
  const [A, B] = halves(teams);
  const b = B.length;
  const out = [];
  if (!A.length || !b) return out;
  const R = !k || k >= b ? b : k;
  for (let r = 0; r < R; r++) for (let i = 0; i < A.length; i++) out.push([A[i], B[(i + r) % b]]);
  return out.filter((x, i, l) => l.findIndex(y => y[0] === x[0] && y[1] === x[1]) === i);
}
/* Default order of a full round robin: the match that decides who qualifies is played last.
   Qualifiers q of the pool (from the main bracket share): q = 1 (or overall ranking) -> 1 vs 2 last, like USA Volleyball / MyTeamClick;
   q >= 2 -> 1 vs 2 second to last and the bubble match q vs q+1 last (Chris: 2 vs 3 last in a pool of 4).
   Pools of 4 and 5 (one court) use fixed orders; bigger pools keep the scheduler free and only lock the last two matches. */
const SEQ_DEF = {
  4: {
    1: [
      [1, 3],
      [2, 4],
      [1, 4],
      [2, 3],
      [3, 4],
      [1, 2]
    ],
    2: [
      [1, 4],
      [1, 3],
      [2, 4],
      [1, 2],
      [3, 4],
      [2, 3]
    ]
  },
  /* pool of 5 on one court: no team waits 3 slots in a row, 1 vs 2 last (as in Chris's own grid, whatever the number of qualifiers) */
  5: {
    1: [
      [2, 5],
      [1, 4],
      [3, 5],
      [2, 4],
      [1, 3],
      [4, 5],
      [2, 3],
      [1, 5],
      [3, 4],
      [1, 2]
    ],
    2: [
      [2, 5],
      [1, 4],
      [3, 5],
      [2, 4],
      [1, 3],
      [4, 5],
      [2, 3],
      [1, 5],
      [3, 4],
      [1, 2]
    ]
  }
};
/* Chris (Volley Rive-Sud) standard orders when every team plays 4 matches: pools of 6, 7 and 9, and the crossed pool of 8. */
const SEQ_4G = {
  6: [
    [1, 2],
    [3, 4],
    [6, 5],
    [2, 3],
    [1, 4],
    [2, 5],
    [6, 3],
    [4, 5],
    [1, 3],
    [6, 2],
    [1, 5],
    [4, 6]
  ],
  7: [
    [1, 7],
    [3, 5],
    [4, 7],
    [1, 6],
    [2, 5],
    [4, 6],
    [2, 7],
    [3, 6],
    [5, 7],
    [2, 4],
    [1, 3],
    [5, 6],
    [1, 2],
    [3, 4]
  ],
  '8x': [
    [1, 7],
    [4, 6],
    [8, 2],
    [5, 3],
    [1, 6],
    [8, 3],
    [4, 7],
    [5, 2],
    [8, 6],
    [1, 3],
    [5, 7],
    [4, 2],
    [5, 6],
    [8, 7],
    [4, 3],
    [1, 2]
  ],
  9: [
    [1, 5],
    [6, 8],
    [2, 4],
    [3, 6],
    [4, 9],
    [5, 8],
    [1, 7],
    [2, 8],
    [3, 4],
    [1, 9],
    [3, 9],
    [4, 7],
    [5, 9],
    [2, 5],
    [6, 7],
    [1, 6],
    [3, 8],
    [2, 7]
  ]
};
function poolQ(d, p) {
  if (d.poMode === 'overall' || !d.pools.length) return 1;
  const q = (poQuotas(d).qm || [])[d.pools.indexOf(p)] || 1;
  return Math.max(1, Math.min(q, p.teams.length - 1));
}
function autoPairs(d, p) {
  const s = poolSpec(d, p);
  const n = p.teams.length;
  /* crossed pools of 7 and 9 split unevenly (3–4 or 4–5 games): they use Chris's 4-game sequence, like the crossed 8; a crossed 6 can ask
     for it (4 games) */
  const c4 = n === 8 || n === 7 || n === 9 ? !s.games || s.games === 4 : n === 6 && s.games === 4;
  const std = s.cross ? (c4 ? SEQ_4G[n === 8 ? '8x' : n] : null) : s.games === 4 && n > 5 ? SEQ_4G[n] : null;
  if (std) {
    const l = std.map(([a, b]) => [p.teams[a - 1], p.teams[b - 1]]);
    l.ord = true;
    return l;
  }
  if (s.cross) return crossPairs(p.teams, s.games);
  const full = !s.games || s.games >= n - 1;
  const q = poolQ(d, p);
  if (full && SEQ_DEF[n]) {
    const l = SEQ_DEF[n][q >= 2 ? 2 : 1].map(([a, b]) => [p.teams[a - 1], p.teams[b - 1]]);
    l.ord = true;
    return l;
  }
  const l = poolPairs(p.teams, s.games);
  const find = (x, y) =>
    l.findIndex(([a, b]) => (a === p.teams[x - 1] && b === p.teams[y - 1]) || (a === p.teams[y - 1] && b === p.teams[x - 1]));
  const tail =
    q >= 2 && n > q
      ? [
          [1, 2],
          [q, q + 1]
        ]
      : [[1, 2]];
  const moved = [];
  tail.forEach(([x, y]) => {
    const k = find(x, y);
    if (k >= 0) moved.push(l.splice(k, 1)[0]);
  });
  /* pulling the big matches out for the end can leave a team with two in a row: rebuild the order greedily (earliest match that does not
     touch the previous one) */
  const share = (x, y) => !!x && !!y && (x.includes(y[0]) || x.includes(y[1]));
  const rest = l.slice();
  const seq = [];
  while (rest.length) {
    const prev = seq[seq.length - 1];
    const left = rest.length;
    let i = rest.findIndex(x => !share(prev, x) && (left > 1 || !share(x, moved[0])));
    if (i < 0) i = rest.findIndex(x => !share(prev, x));
    if (i < 0) i = 0;
    seq.push(rest.splice(i, 1)[0]);
  }
  const out = seq.concat(moved);
  out.tail = moved.length;
  return out;
}
function poolMatches(d, p) {
  return poolMemo('ms', d, p, () => {
    if (isSwiss(d, p)) {
      const l = swissFirst(p.teams);
      l.swiss = true;
      return l;
    }
    const s = poolSpec(d, p);
    if (s.seq && s.seq.length) {
      const l = s.seq.map(([x, y]) => [p.teams[x - 1], p.teams[y - 1]]).filter(([a, b]) => a && b && a !== b);
      if (l.length) return l;
    }
    return autoPairs(d, p);
  });
}
const poolOrd = (d, p, l) => !!poolSpec(d, p).seq || !!l.ord;
function poolPairs(teams, k) {
  const n = teams.length;
  if (!k || k >= n - 1) {
    /* full round robin in rounds (circle method): everyone plays once per round, not team 1 first */
    const t = teams.concat(n % 2 ? [null] : []);
    const m = t.length;
    const out = [];
    for (let r = 0; r < m - 1; r++) {
      const rd = [];
      for (let i = 0; i < m / 2; i++) {
        const a = t[i];
        const b = t[m - 1 - i];
        if (a && b) rd.push([a, b]);
      }
      t.splice(1, 0, t.pop());
      /* inside a round, order the matches so no team plays two in a row across rounds when it can be avoided */
      const prev = out[out.length - 1];
      const hit = x => prev && (prev.includes(x[0]) || prev.includes(x[1]));
      const first = rd.findIndex(x => !hit(x));
      if (first > 0) rd.unshift(rd.splice(first, 1)[0]);
      out.push(...rd);
    }
    return out;
  }
  const out = [];
  if (n % 2 === 0) {
    const m = n;
    const t = teams.slice();
    /* make sure 1 vs 2 is one of the k games (it is the match played last): team 2 takes the place of team 1's last opponent */
    const lastOpp = m - k; /* index of team 1's opponent in the last round */
    if (k < m - 1 && lastOpp !== 1) {
      const x = t[1];
      t[1] = t[lastOpp];
      t[lastOpp] = x;
    }
    /* k rounds of the circle method, everyone plays exactly k */
    for (let r = 0; r < k; r++) {
      for (let i = 0; i < m / 2; i++) out.push([t[i], t[m - 1 - i]]);
      t.splice(1, 0, t.pop());
    }
    return out.map(([a, b]) => (teams.indexOf(a) < teams.indexOf(b) ? [a, b] : [b, a]));
  }
  // odd pool (e.g. 7 teams, 4 games each): team i plays i±1 … i±k/2 around a circle, so everyone plays exactly k
  for (let d = 1; d <= Math.floor(k / 2); d++) for (let i = 0; i < n; i++) out.push([teams[i], teams[(i + d) % n]]);
  /* odd × odd is impossible: one team plays k − 1 */
  if (k % 2) {
    const s = (n - 1) / 2;
    for (let j = 0; j < s; j++) out.push([teams[j], teams[j + s]]);
  }
  return out;
}
/* 'Court 7' gives 7. none: what a match that has no court yet counts as (placeFree and adjustPlan have always counted it as 0). */
const courtNo = (name, none = 1) => +(/\d+/.exec(name || '') || [none])[0];
/* How many courts: on the busiest day, or on the smallest (low: a block of courts must exist every day). From the days' settings, or
   from a slot grid (slotCourts, kept per grid: every layout tried asks again). */
const evCourts = (ev, low) => {
  const n = Array.from({ length: Math.max(1, ev.days || 1) }, (_, i) => Math.max(1, dayCfg(ev, i).courts || 1));
  return low ? Math.min(...n) : Math.max(...n);
};
const SLOT_C = new WeakMap();
function slotCourts(slots, low) {
  let v = SLOT_C.get(slots);
  if (!v) {
    const top = l => Math.max(1, ...l.map(x => Math.max(...x.avail) + 1));
    v = { hi: top(slots), lo: Math.min(...[...new Set(slots.map(x => x.day))].map(dy => top(slots.filter(x => x.day === dy)))) };
    SLOT_C.set(slots, v);
  }
  return low ? v.lo : v.hi;
}
/* The first slot of the grid a category (or one of its pools, p) may play in: its start time on day 1. Kept per grid and per time:
   the packers ask it for every cell they look at (map §7). */
const SLOT_AT = new WeakMap();
function startSlot(slots, d, p) {
  const st = p ? poolStartHM(d, p) : divStartHM(d);
  if (!st) return 0;
  let m = SLOT_AT.get(slots);
  if (!m) SLOT_AT.set(slots, (m = new Map()));
  let i = m.get(st);
  if (i === undefined) {
    i = Math.max(
      0,
      slots.findIndex(x => x.day > 0 || hm(x.t) >= st)
    );
    m.set(st, i);
  }
  return i;
}
/* Advanced: each court can have its own hours on a given day (gyms often open courts at different times). */
function courtWin(ev, d, i) {
  const c = dayCfg(ev, d);
  const w = c.byCourt && c.byCourt[i];
  return { start: (w && w.start) || c.start, end: (w && w.end) || c.end };
}
function courtOpen(ev, t, courtName) {
  let d = dayIndex(ev, t);
  if (d < 0) return true;
  const late = d >= ev.days;
  if (late) d = ev.days - 1;
  const c = dayCfg(ev, d);
  if (!c.byCourt) return true;
  const i = courtNo(courtName) - 1;
  if (i >= c.courts) return false;
  /* after hours: only the courts that close last */
  if (late || t >= at(dayTs(ev, d), c.end)) {
    const ends = c.byCourt
      .slice(0, c.courts)
      .map(w => w.end)
      .sort();
    return courtWin(ev, d, i).end === ends[ends.length - 1];
  }
  const w = courtWin(ev, d, i);
  const day = dayTs(ev, d);
  return at(day, w.start) <= t && t + (ev.slot || 30) * MIN <= at(day, w.end);
}
function fitDayToCourts(c) {
  if (!c.byCourt) return;
  c.byCourt.length = Math.max(1, c.courts);
  for (let i = 0; i < c.byCourt.length; i++) c.byCourt[i] = c.byCourt[i] || { start: c.start, end: c.end };
  c.start = c.byCourt.map(w => w.start).sort()[0];
  c.end = c.byCourt
    .map(w => w.end)
    .sort()
    .slice(-1)[0];
}
/* Pauses: times of a day when no match is played on any court (lunch, a ceremony). Kept per day in dayCfg as
   { start:'12:00', end:'13:00', label }. The slot list skips them and play resumes exactly when the pause ends. */
function pausesOn(ev, d) {
  const c = (ev.dayCfg || [])[d];
  const day = dayTs(ev, d);
  return ((c && c.pauses) || [])
    .filter(p => p && p.start < p.end)
    .map(p => ({ s: at(day, p.start), e: at(day, p.end), label: p.label || '' }))
    .sort((a, b) => a.s - b.s);
}
/* The pause that a match of `len` ms starting at t would run into, if any. */
function pauseHit(ev, t, len) {
  const d = dayIndex(ev, t);
  if (d < 0 || d >= ev.days) return null;
  return pausesOn(ev, d).find(p => t < p.e && t + len > p.s) || null;
}
const pauseText = p => `${p.label || T('Pause')} · ${fTime(p.s)} – ${fTime(p.e)}`;
function slotsOf(ev) {
  const out = [];
  const len = (ev.slot || 30) * MIN;
  for (let d = 0; d < ev.days; d++) {
    const c = dayCfg(ev, d);
    const day = dayTs(ev, d);
    const n = Math.max(1, c.courts);
    const all = Array.from({ length: n }, (_, i) => i);
    const W = all.map(i => {
      const w = courtWin(ev, d, i);
      return [at(day, w.start), at(day, w.end)];
    });
    let t = Math.min(...W.map(w => w[0]));
    const end = Math.max(...W.map(w => w[1]));
    const PZ = pausesOn(ev, d);
    while (t + len <= end) {
      const pz = PZ.find(p => t < p.e && t + len > p.s);
      if (pz) {
        t = pz.e;
        continue;
      }
      const av = c.byCourt ? all.filter(i => W[i][0] <= t && t + len <= W[i][1]) : all;
      if (av.length) out.push({ day: d, t, courts: av.length, avail: av, over: false });
      t += len;
    }
  }
  const d = ev.days - 1;
  const c = dayCfg(ev, d);
  let t = out.length ? out[out.length - 1].t + len : at(dayTs(ev, d), c.start);
  // after hours (schedule does not fit): only the courts that stay open the latest keep going, never a court that already closed
  const nC = Math.max(1, c.courts);
  const endOf = i => courtWin(ev, d, i).end;
  const lastEnd = Array.from({ length: nC }, (_, i) => endOf(i))
    .sort()
    .slice(-1)[0];
  const allC = Array.from({ length: nC }, (_, i) => i).filter(i => !c.byCourt || endOf(i) === lastEnd);
  while (out.length < 400) {
    out.push({ day: d, t, courts: allC.length, avail: allC, over: true });
    t += len;
  }
  return out;
}
/* A team can ask to start later: no match before team.notBefore ('HH:MM'), and no refereeing either if team.lateRefs. */
let TE_MEMO = null; /* while a schedule is being built (buildEvent0), the same questions come back thousands of times */
const tooEarly = (t, ts, ref) => {
  if (!TE_MEMO) return tooEarly0(t, ts, ref);
  let m = TE_MEMO.get(t);
  if (!m) TE_MEMO.set(t, (m = new Map()));
  const k = ref ? -ts : ts;
  let v = m.get(k);
  if (v === undefined) {
    v = tooEarly0(t, ts, ref);
    m.set(k, v);
  }
  return v;
};
const tooEarly0 = (t, ts, ref) => {
  const T0 = S.teams[t];
  if (!T0) return false;
  if (T0.notBefore && (!ref || T0.lateRefs) && hm(ts) < T0.notBefore) return true;
  const st = divStartOf(T0);
  return !!(st && hm(ts) < st && dayIndex(evById(T0.ev), ts) === 0);
};
/* A division can start later on day 1 (Chris: a small category of 6 that plays only 3 games): no match and no refereeing before. */
const divStartOf = T0 => {
  const ev = evById(T0.ev);
  const d = ev && ev.divs.find(x => x.id === T0.div);
  return d
    ? poolStartHM(
        d,
        d.pools.find(p => p.teams.includes(T0.id))
      )
    : '';
};
/* 18.24 (Chris, 1 Dec.: "in the pools you can set a time for each one"): a pool can start later than its category; the later of the two
   times applies */
const poolStartHM = (d, p) => {
  const a = d.startAt || '';
  const b = (p && planOf(d, p).startAt) || '';
  return a > b ? a : b;
};
/* when its first pool starts */
const divStartHM = d => {
  const l = d.pools.length ? d.pools.map(p => poolStartHM(d, p)) : [d.startAt || ''];
  return l.reduce((m, x) => (x < m ? x : m), l[0]);
};
/* 18.23 (Chris, 7 Dec.: "avoid teams that referee 3 games while others referee 1"). After the first draw, duties move from the teams
   that referee the most to the teams that referee the least: inside each pool first, then inside the category, one duty at a time or
   along a chain (A hands a match to B, B hands one to C). Never to a team that plays or referees at that time; among the teams that
   can take a duty, the one that plays just before or after (it stays at its court) and has no other duty beside it. */
function evenRefs(placed, slots, divs) {
  const playAt = {};
  const refAt = {};
  const by = {};
  placed.forEach(x => {
    [x.h, x.a].forEach(t => (playAt[t] = playAt[t] || new Set()).add(x.s));
    if (x.ref) {
      (refAt[x.ref] = refAt[x.ref] || new Set()).add(x.s);
      (by[x.ref] = by[x.ref] || []).push(x);
    }
  });
  const n = t => (by[t] || []).length;
  const has = (o, t, s) => !!(o[t] && o[t].has(s));
  const can = (t, x) => !has(playAt, t, x.s) && !has(refAt, t, x.s) && !tooEarly(t, slots[x.s].t, true);
  const suits = (t, x) =>
    (has(playAt, t, x.s - 1) ? 4 : 0) + (has(playAt, t, x.s + 1) ? 3 : 0) - (has(refAt, t, x.s - 1) || has(refAt, t, x.s + 1) ? 5 : 0);
  const move = (x, to) => {
    const from = x.ref;
    by[from].splice(by[from].indexOf(x), 1);
    refAt[from].delete(x.s);
    x.ref = to;
    (by[to] = by[to] || []).push(x);
    (refAt[to] = refAt[to] || new Set()).add(x.s);
  };
  const level = (teams, mine) => {
    if (teams.length < 2) return;
    for (let guard = 0; guard < 300; guard++) {
      const cnt = teams.map(n);
      if (Math.max(...cnt) - Math.min(...cnt) < 2) return;
      let moved = false;
      for (const src of teams.slice().sort((a, b) => n(b) - n(a))) {
        if (n(src) - Math.min(...cnt) < 2) break;
        /* shortest chain from this team to a team with at least 2 duties fewer */
        const prev = new Map([[src, null]]);
        const q = [src];
        let end = null;
        while (q.length && !end) {
          const a = q.shift();
          const opts = [];
          for (const x of by[a] || []) {
            if (!mine(x)) continue;
            for (const b of teams) if (!prev.has(b) && can(b, x)) opts.push({ b, x, f: suits(b, x) });
          }
          opts.sort((u, v) => v.f - u.f);
          for (const o of opts) {
            if (prev.has(o.b)) continue;
            prev.set(o.b, { a, x: o.x });
            if (n(o.b) <= n(src) - 2) {
              end = o.b;
              break;
            }
            q.push(o.b);
          }
        }
        if (!end) continue;
        const steps = [];
        for (let b = end; prev.get(b); b = prev.get(b).a) steps.push([prev.get(b).x, b]);
        steps.forEach(([x, to]) => move(x, to));
        moved = true;
        break;
      }
      if (!moved) return;
    }
  };
  divs.forEach(d => {
    const ps = d.pools.filter(p => !isSwiss(d, p) && p.teams.length >= 2);
    ps.forEach(p => {
      const pk = d.id + '/' + p.id;
      level(p.teams, x => x.pk === pk);
    });
    if (ps.length > 1)
      level(
        ps.flatMap(p => p.teams),
        x => x.div === d.id
      );
  });
}
/* Net height of a division. Beach / grass (4x4, 2x2): women and mixed share the low net. Indoor 6x6: mixed plays on the men's net.
   18.59 (Rayan: « have the user input a net height just for scheduling »): d.net, in metres, overrides it. netOf keeps 'H' and 'L' for the
   two usual heights so every schedule made before stays the same; another height is its own class. */
const NETS = ['2.43', '2.35', '2.24', '2.15', '2.10', '2.05', '2.00'];
/* Rayan (18.89): mixed 6x6 plays at 2.35 m, mixed 2x2 at 2.24 m */
const netAuto = d => (d.gender === 'Men' || d.gender === 'Open' ? '2.43' : d.gender !== 'Women' && d.type === '6x6' ? '2.35' : '2.24');
const netH = d => (NETS.includes(d.net) ? d.net : netAuto(d));
const netOf = d => {
  const h = netH(d);
  return h === '2.43' ? 'H' : h === '2.24' ? 'L' : h;
};
/* ev.netMode (18.59, Rayan's two choices): 'few' = a court changes net height as rarely as possible; 'never' = each court keeps one net
   height all day. netAllow gives each net height its own block of courts side by side (sized by its matches, on the smallest day) and
   returns, per category, the courts it may use; null when there is nothing to separate or not enough courts. */
const netMode = ev => (ev.netMode === 'few' || ev.netMode === 'never' ? ev.netMode : '');
const NA_MEMO = new WeakMap(); /* review 18.59: computed for every layout tried, so kept until something it depends on changes */
function netAllow(ev) {
  if (netMode(ev) !== 'never') return null;
  const key = [
    ev.days,
    (ev.dayCfg || []).map(c => c.courts).join(),
    ev.divs.map(d => d.id + d.teams.length + '.' + d.pools.map(p => p.teams.length).join('-') + netOf(d)).join()
  ].join('|');
  const hit = NA_MEMO.get(ev);
  if (hit && hit.key === key) return hit.v;
  const v = netAllow0(ev);
  NA_MEMO.set(ev, { key, v });
  return v;
}
function netAllow0(ev) {
  const divs = ev.divs.filter(d => d.teams.length >= 2);
  const G = {};
  divs.forEach(d => {
    const n = d.teams.length;
    const l = d.pools.length ? d.pools.reduce((a, p) => a + (p.teams.length < 2 ? 0 : poolMatches(d, p).length), 0) : (n * (n - 1)) / 2;
    (G[netOf(d)] = G[netOf(d)] || { divs: [], load: 0 }).divs.push(d);
    G[netOf(d)].load += Math.max(1, l);
  });
  /* highest net first */
  const keys = Object.keys(G).sort((a, b) => ((a === 'H' ? 9 : a === 'L' ? 2.24 : +a) < (b === 'H' ? 9 : b === 'L' ? 2.24 : +b) ? 1 : -1));
  const nC = evCourts(ev, true);
  if (keys.length < 2 || keys.length > nC) return null;
  const n = shareCourts(
    keys.map(k => G[k].load),
    nC
  );
  const out = {};
  let c = 0;
  keys.forEach((k, i) => {
    const set = new Set(Array.from({ length: n[i] }, (_, j) => c + j));
    c += n[i];
    G[k].divs.forEach(d => {
      out[d.id] = set;
    });
  });
  return out;
}
/* Courts shared by load, at least one each: the court left over goes to the share with the most load per court, a court too many is
   taken back from the one with the least (net heights in netAllow0, categories in autoSplit). null when there are more shares than courts.
   */
function shareCourts(load, nC) {
  const sum = l => l.reduce((a, x) => a + x, 0);
  const tot = sum(load);
  const n = load.map(x => Math.max(1, Math.floor((x / tot) * nC)));
  while (sum(n) < nC) {
    let k = 0;
    load.forEach((x, i) => {
      if (x / n[i] > load[k] / n[k]) k = i;
    });
    n[k]++;
  }
  while (sum(n) > nC) {
    let k = -1;
    n.forEach((x, i) => {
      if (x > 1 && (k < 0 || load[i] / x < load[k] / n[k])) k = i;
    });
    if (k < 0) return null;
    n[k]--;
  }
  return n;
}
/* 'never' asked but more net heights than courts: nothing can keep them apart (said on the page instead of failing quietly) */
const netShort = ev => {
  if (netMode(ev) !== 'never') return null;
  const n = new Set(ev.divs.filter(d => d.teams.length >= 2 || !S.matches.some(m => m.ev === ev.id)).map(netOf)).size;
  const c = evCourts(ev, true);
  return n > c ? { n, c } : null;
};
/* matches placed on a court of another net height ('never' mode): counted, and weighed like a disaster, so a clean schedule always wins */
const netOut = (ev, list, courtOf) => {
  const A = netAllow(ev);
  return A ? list.filter(x => A[x.div] && !A[x.div].has(courtOf(x))).length : 0;
};
/* Max matches in a row (a hard rule): how many matches a team plays back to back with the one at s. back(x) / fwd(x) step to the match
   right before / after x, null when there is none. On the slot grid both ways (inRowSlots: A = the slots where the team plays, same day);
   in real time (placeFree, adjustPlan) back only, from the start of the match being placed. */
function inRow(s, back, fwd) {
  let n = 0;
  for (let x = back(s); x !== null; x = back(x)) n++;
  if (fwd) for (let x = fwd(s); x !== null; x = fwd(x)) n++;
  return n;
}
const inRowSlots = (A, s, slots) =>
  1 +
  inRow(
    s,
    k => (k > 0 && A.has(k - 1) && slots[k - 1].day === slots[s].day ? k - 1 : null),
    k => (k + 1 < slots.length && A.has(k + 1) && slots[k + 1].day === slots[s].day ? k + 1 : null)
  );
/* Chris's layout: each pool gets its own court(s) for the whole pool phase (teams play, rest and referee on the same court),
   the pools of a division sit on courts side by side, and a court changes net height as rarely as possible.
   A pool of n teams uses floor(n/3) courts (2 teams play and a team of the pool referees each match). */
function packPools(ev, divs, slots, R, early) {
  const nC = slotCourts(slots);
  const free = Array.from({ length: nC }, (_, c) =>
    Math.max(
      0,
      slots.findIndex(x => x.avail.includes(c))
    )
  );
  const /* a court that opens later is free later */ lastNet = Array(nC).fill(null);
  const lastDiv = Array(nC).fill(null);
  const busyAt = slots.map(() => new Set());
  const refN = {};
  const placed = [];
  const divCourts = {};
  /* the net class with the most pools first, then the divisions in their order */
  const NA = netAllow(ev);
  /* 18.59: 'never' keeps each pool in its net's courts; 'few' makes a net change cost much more */
  const NETW = netMode(ev) === 'few' ? 25 : 2.5;
  const nets = {};
  divs.forEach(d => (nets[netOf(d)] = (nets[netOf(d)] || 0) + d.pools.length));
  const order = divs
    .slice()
    .sort((a, b) => nets[netOf(b)] - nets[netOf(a)] || netOf(a).localeCompare(netOf(b)) || divs.indexOf(a) - divs.indexOf(b));
  /* longest pools first inside each net group (they decide when the pool phase ends), divisions kept together */
  const jobs = [];
  order.forEach(d =>
    d.pools.forEach(p => {
      if (!isSwiss(d, p) && p.teams.length >= 2) jobs.push({ d, p, M: poolMatches(d, p).length, st: startSlot(slots, d, p) });
    })
  );
  const k0Of = p => Math.max(1, Math.min(nC, Math.floor(p.teams.length / 3)));
  const lenOf = j => Math.ceil(j.M / k0Of(j.p));
  jobs.sort(
    (x, y) =>
      (early ? x.st - y.st : y.st - x.st) ||
      /* early: the division that starts first picks first (used when the other order makes it wait) */ lenOf(y) - lenOf(x) ||
      /* a division that starts later picks first: it takes the courts that open later */ nets[netOf(y.d)] - nets[netOf(x.d)] ||
      netOf(x.d).localeCompare(netOf(y.d)) ||
      order.indexOf(x.d) - order.indexOf(y.d)
  );
  /* target length of the pool phase: all the court time needed shared by all the courts */
  const target = Math.ceil(jobs.reduce((a, j) => a + lenOf(j) * k0Of(j.p), 0) / nC);
  jobs.forEach(({ d, p, M, st }) => {
    let ok = NA && NA[d.id];
    /* review 18.59: a court that never opens a whole slot is not in this layout: no block then (netOut counts it) */
    if (ok && ![...ok].every(c => c < nC)) ok = null;
    const room = ok ? ok.size : nC;
    const net = netOf(d);
    const k0 = Math.max(1, Math.min(room, Math.floor(p.teams.length / 3)));
    const gp = poolMatches(d, p);
    const ord = poolOrd(d, p, gp);
    /* choose courts side by side that finish the pool earliest; no net change; next to the division's other courts.
       One extra court is allowed when it finishes sooner (referees then come from the division). */
    let best = null;
    const inOk = (c, k) => !ok || Array.from({ length: k }, (_, i) => c + i).every(x => ok.has(x));
    const k0End =
      Math.min(
        ...Array.from({ length: nC - k0 + 1 }, (_, c) => c)
          .filter(c => inOk(c, k0))
          .map(c => Math.max(st, ...Array.from({ length: k0 }, (_, i) => free[c + i])))
      ) + Math.ceil(M / k0);
    /* never every team of the pool on court at once: one must stay free to referee */
    /* an extra court only when the pool would end after the target */
    const kMax = k0End > target ? Math.min(room, Math.max(k0, poolCap(p.teams.length, ev.rules.maxPlay || 2, refWide(ev)))) : k0;
    for (let k = k0; k <= kMax; k++)
      for (let c = 0; c + k <= nC; c++) {
        if (!inOk(c, k)) continue;
        const W = Array.from({ length: k }, (_, i) => c + i);
        const s0 = Math.max(st, ...W.map(x => free[x]));
        const netCh = W.filter(x => lastNet[x] && lastNet[x] !== net).length;
        const divCh = W.filter(x => lastDiv[x] && lastDiv[x] !== d.id).length;
        const near = divCourts[d.id] ? Math.min(...W.map(x => Math.min(...[...divCourts[d.id]].map(y => Math.abs(x - y))))) : 0;
        const idle = W.reduce((a, x) => a + Math.max(0, s0 - free[x]), 0); /* do not leave a court empty before the pool starts */
        const cost =
          idle * 0.1 + s0 + Math.ceil(M / k) * (ord && k > k0 ? 1.34 : 1) + (k - k0) * 1.5 + netCh * NETW + divCh * 0.2 + near * 0.05;
        if (!best || cost < best.cost) best = { W, s0, cost };
      }
    if (!best) best = { W: [ok ? Math.min(...ok) : 0], s0: st, cost: 0 }; /* safety (review 18.59): never stop the build */
    const W = best.W;
    const pend = gp.map(([h, a], si) => ({ h, a, si }));
    const at = {};
    const fill = spill => {
      let s = best.s0;
      let guard = 0;
      while (pend.length && s < slots.length && guard++ < 600) {
        /* its own courts; if they close before the pool is over, any court still free at that time (never a match left out) */
        const open = spill
          ? slots[s].avail.filter(c => (spill === 'any' || !ok || ok.has(c)) && !placed.some(y => y.s === s && y.c === c))
          : W.filter(c => slots[s].avail.includes(c) && !placed.some(y => y.s === s && y.c === c));
        const here = new Set();
        const got = [];
        for (const x of pend.slice()) {
          if (got.length >= open.length) break;
          if (ord && pend.some(y => y.si < x.si && !got.includes(y))) break; /* fixed sequence: strictly in order */
          if (
            here.has(x.h) ||
            here.has(x.a) ||
            busyAt[s].has(x.h) ||
            busyAt[s].has(x.a) ||
            tooEarly(x.h, slots[s].t) ||
            tooEarly(x.a, slots[s].t)
          )
            continue;
          if ([x.h, x.a].some(t => at[t] && inRowSlots(at[t], s, slots) > (ev.rules.maxPlay || 2))) continue;
          got.push(x);
          here.add(x.h);
          here.add(x.a);
        }
        got.forEach((x, i) => {
          pend.splice(pend.indexOf(x), 1);
          [x.h, x.a].forEach(t => {
            (at[t] = at[t] || new Set()).add(s);
            busyAt[s].add(t);
          });
          placed.push({ h: x.h, a: x.a, pool: p.id, div: d.id, pk: d.id + '/' + p.id, s, c: open[i], ref: null });
        });
        s++;
      }
    };
    fill(false);
    if (pend.length) fill(true);
    if (pend.length && ok) fill('any'); /* never a match left out: on another net's court if its own are closed (counted by netOut) */
    const used = placed.filter(x => x.pk === d.id + '/' + p.id);
    const end = used.reduce((m, x) => Math.max(m, x.s), best.s0 - 1) + 1;
    /* courts borrowed when its own closed */
    used.forEach(x => {
      free[x.c] = Math.max(free[x.c], x.s + 1);
    });
    W.forEach(c => {
      free[c] = Math.max(free[c], end);
      lastNet[c] = net;
      lastDiv[c] = d.id;
      (divCourts[d.id] = divCourts[d.id] || new Set()).add(c);
    });
    /* referees: a team of the pool that is free, preferably one that just played or plays next (it stays at its court) */
    const plays = t => new Set(used.filter(x => x.h === t || x.a === t).map(x => x.s));
    const P = {};
    p.teams.forEach(t => (P[t] = plays(t)));
    const refAt = {};
    used
      .slice()
      .sort((x, y) => x.s - y.s)
      .forEach(x => {
        let pick = null;
        let bs = -Infinity;
        const consider = (t, base) => {
          if (busyAt[x.s].has(t) || tooEarly(t, slots[x.s].t, true)) return;
          const pa = P[t] || new Set();
          let sc = base + R() * 2 - (refN[t] || 0) * 6;
          if (pa.has(x.s - 1)) sc += 4;
          if (pa.has(x.s + 1)) sc += 3;
          if (refAt[t] && refAt[t].has(x.s - 1)) sc -= 5;
          const l = [...pa];
          if (l.length && (x.s > Math.max(...l) || x.s < Math.min(...l))) sc -= 8;
          if (sc > bs) {
            bs = sc;
            pick = t;
          }
        };
        p.teams.forEach(t => consider(t, 50));
        if (!pick) d.teams.forEach(t => consider(t, 0));
        if (!pick) divs.flatMap(v => v.teams).forEach(t => consider(t, -40));
        if (pick) {
          x.ref = pick;
          busyAt[x.s].add(pick);
          refN[pick] = (refN[pick] || 0) + 1;
          (refAt[pick] = refAt[pick] || new Set()).add(x.s);
        }
      });
  });
  evenRefs(placed, slots, divs);
  /* how long a division waits after its start time before its first match (in slots) */
  const wait = Math.max(
    0,
    ...divs.map(d => {
      const l = placed.filter(x => x.div === d.id).map(x => x.s);
      return l.length ? Math.min(...l) - startSlot(slots, d) : 0;
    })
  );
  return { placed, divCourts, lastNet, wait };
}
/* 18.0 "Column" layout (Chris's own way of drawing a schedule, feedback 4 Dec.):
   the pool phase gets a target number of rounds T (all the matches shared by all the open courts). Courts are filled one after the other,
   category after category, like columns of height T, in a snake (down court 1, up court 2…) so a pool that straddles two courts never has a
   hole.
   Every court is busy from the first round, all pools end about together, and a court changes category only where a column is split.
   Several orders, heights and directions are tried; buildEvent keeps the one that ends first (playoffs included), then the fewest category
   changes. */
/* Matches of one pool at the same time. With max 2 in a row a team plays at most 2 rounds out of 3, so a pool keeps up
   about a third of its teams' worth of matches per round (pool of 5 → 1.7, of 8 → 2.7); never all its teams at once. */
/* average matches per round a pool can sustain */
const poolPace = (n, mp, wide) => Math.max(1, Math.min(poolCap(n, mp, wide), (n * mp) / (2 * (mp + 1))));
/* at most per round: the rest rule (hard) keeps the average at the pace above; wide (refWide): every team of the pool may play, the
   referees come from elsewhere */
const poolCap = (n, mp, wide) => Math.max(1, Math.floor((wide ? n : n - 1) / 2));
/* Preferred courts of a division (Chris: "courts 1 to 5 for the men"), typed as "1-5", "1, 3, 7" or "1 à 4"; kept 0-based. */
function parseCourts(txt) {
  const out = new Set();
  String(txt || '')
    .replace(/[–—]/g, '-')
    .replace(/\s*-\s*/g, '-')
    .replace(/\s+(à|a|to)\s+/gi, '-')
    .split(/[,;\s]+/)
    .forEach(part => {
      const m = /^(\d{1,2})(?:-(\d{1,2}))?$/.exec(part.trim());
      if (!m) return;
      let a = +m[1];
      let b = m[2] ? +m[2] : a;
      if (a > b) [a, b] = [b, a];
      for (let k = Math.max(1, a); k <= b; k++) out.add(k - 1);
    });
  return [...out].sort((x, y) => x - y);
}
function fmtCourts(l) {
  const a = [...new Set(l || [])].sort((x, y) => x - y);
  const out = [];
  for (let i = 0; i < a.length; ) {
    let j = i;
    while (j + 1 < a.length && a[j + 1] === a[j] + 1) j++;
    out.push(j > i ? a[i] + 1 + '-' + (a[j] + 1) : String(a[i] + 1));
    i = j + 1;
  }
  return out.join(', ');
}
/* two divisions that want the same courts */
function prefClash(ev) {
  const out = [];
  const ds = ev.divs.filter(d => (d.prefCourts || []).length);
  ds.forEach((a, i) =>
    ds.slice(i + 1).forEach(b => {
      const both = a.prefCourts.filter(c => b.prefCourts.includes(c) && c < evCourts(ev));
      if (both.length) out.push({ a, b, courts: both });
    })
  );
  return out;
}
/* matches a division plays outside its preferred courts (signalled on the schedule) */
function prefOut(ev) {
  return ev.divs
    .map(d => {
      const pc = (d.prefCourts || []).filter(c => c < evCourts(ev));
      if (!pc.length) return null;
      const off = S.matches.filter(m => m.ev === ev.id && m.div === d.id && !pc.includes(courtNo(m.court) - 1));
      return off.length ? { d, n: off.length, courts: [...new Set(off.map(m => courtNo(m.court) - 1))] } : null;
    })
    .filter(Boolean);
}
const prefOf = (d, nC) => [...new Set((d.prefCourts || []).filter(c => c >= 0 && c < nC))].sort((a, b) => a - b);
function packTape(ev, divs, slots, R, o) {
  const nC = slotCourts(slots);
  const maxPlay = ev.rules.maxPlay || 2;
  const wide = refWide(ev);
  const NA = netAllow(ev);
  /* o.pref: the automatic split of 18.58, kept in the layout so a re-draw keeps it */
  const pcOf = d =>
    o.pref
      ? o.pref[d.id] || []
      : NA && NA[d.id]
        ? prefOf(d, nC).filter(c => NA[d.id].has(c)).length
          ? prefOf(d, nC).filter(c => NA[d.id].has(c))
          : [...NA[d.id]]
        : prefOf(d, nC);
  const busyAt = slots.map(() => new Set());
  const taken = slots.map(() => new Set());
  const owner = slots.map(() => Array(nC).fill(null));
  const refN = {};
  const placed = [];
  let T = Math.min(slots.length, o.rect ? slots.length : o.T);
  /* the tape: courts taken by groups of w side by side (w = 1: one column after the other), each group read round by round, snaking down
     and up */
  const W = Math.max(1, o.w || 1);
  const tape = (courts, dir) => {
    const out = [];
    for (let g = 0; g * W < courts.length; g++) {
      const grp = courts.slice(g * W, g * W + W);
      const rows = [];
      for (let s = 0; s < T; s++) rows.push(s);
      if ((g + dir) % 2) rows.reverse();
      rows.forEach(s =>
        grp.forEach(c => {
          if (slots[s].avail.includes(c)) out.push([s, c]);
        })
      );
    }
    return out;
  };
  const allCourts = Array.from({ length: nC }, (_, c) => c);
  const G = { cells: tape(allCourts, o.dir), i: 0 };
  /* jobs: divisions in the order tried, their pools (largest first when asked) */
  const jobs = [];
  o.order.forEach(di => {
    const d = divs[di];
    if (!d) return;
    const ps = d.pools
      .filter(p => !isSwiss(d, p) && p.teams.length >= 2)
      .map(p => {
        const gp = poolMatches(d, p);
        return {
          d,
          p,
          gp,
          ord: poolOrd(d, p, gp),
          M: gp.length,
          st: startSlot(slots, d, p),
          pace: poolPace(p.teams.length, maxPlay, wide)
        };
      });
    if (o.big) ps.sort((a, b) => b.M - a.M);
    jobs.push(...ps);
  });
  /* Chris's fixed orders are kept strictly for pools of 3 and 4 and for a custom order.
     18.24 (Chris, 1 and 2 Dec.: "fix the sequences", "you keep the big match for the end"): with o.soft, in every pool the matches kept
     for the end (the last round of his sequence, else 1 vs 2 and the match that decides who qualifies) are never played while another
     match of the pool is still to come, and a bigger pool that has one of his sequences follows it as he does on his own grids: never
     more than a few matches ahead of the first one still to play. The best layouts are built both ways; the ranking keeps the
     sequence unless it costs a later end, a category change or teams with 3 breaks in a row. */
  jobs.forEach(j => {
    j.sq = !!j.gp.ord && j.p.teams.length > 4 && !poolSpec(j.d, j.p).seq;
    if (j.p.teams.length > 4 && !poolSpec(j.d, j.p).seq) {
      j.soft = j.sq && !!o.soft;
      j.ord = false;
    }
    let tl = j.gp.tail || 0;
    if (j.gp.ord && !poolSpec(j.d, j.p).seq) {
      const seen = new Set();
      tl = 0;
      for (let i = j.gp.length - 1; i >= 0; i--) {
        const [a, b] = j.gp[i];
        if (seen.has(a) || seen.has(b)) break;
        seen.add(a);
        seen.add(b);
        tl++;
      }
    }
    j.tailAt = j.gp.length - Math.min(tl, Math.max(0, j.gp.length - 1));
    j.tailFrom = o.soft ? j.tailAt : j.gp.length;
  });
  /* pools of 7 and more need two courts at once most rounds (with one court, some teams would sit out 3 rounds):
     with o.pair they take the cell beside each one they take (the next column of the tape, same round) */
  /* 18.23 (Chris, 7 Dec.): a category with more quarter-finals than courts ends its pools earlier (o.pri: rounds less for each category):
     its columns are lower, so it takes more courts in the morning, and the bottom of its last columns is kept for its playoffs */
  const hOf = d => Math.max(1, T - ((o.pri && o.pri[divs.indexOf(d)]) || 0));
  const resv = slots.map(() => ({}));
  const take = (j, list, from, need, courts) => {
    const got = [];
    const st = j.st;
    const pair = o.pair && j.p.teams.length >= 7;
    const h = hOf(j.d);
    let i = from;
    for (; i < list.length && got.length < need; i++) {
      const [s, c] = list[i];
      if (owner[s][c] || s < st || s >= h) continue;
      owner[s][c] = j.key;
      got.push([s, c]);
      if (pair && got.length < need && courts) {
        const k = courts.indexOf(c);
        const c2 = courts[k + 1] ?? courts[k - 1];
        if (c2 !== undefined && !owner[s][c2] && slots[s].avail.includes(c2)) {
          owner[s][c2] = j.key;
          got.push([s, c2]);
        }
      }
    }
    return { got, i };
  };
  /* 1. reserve cells: preferred courts first (their own snake), then the shared tape */
  const PT = {};
  jobs.forEach(j => {
    j.key = j.d.id + '/' + j.p.id;
    const pc = pcOf(j.d);
    if (pc.length && !PT[j.d.id]) PT[j.d.id] = { cells: tape(pc, o.dir), i: 0, courts: pc };
  });
  /* 18.27 (Chris, 8 Dec.: "I put Masculin on 1-4 and it goes to other courts"): when the courts asked for a category are enough for its
     pool matches, the category plays its pools on them and nowhere else; and whatever the order tried, they are set aside for it first */
  {
    const need = {};
    jobs.forEach(j => (need[j.d.id] = (need[j.d.id] || 0) + j.M));
    jobs.forEach(j => {
      const P = PT[j.d.id];
      j.fits = !!P && need[j.d.id] <= P.cells.filter(([s2]) => s2 >= j.st).length;
    });
  }
  if (!o.rect) {
    /* 18.23, priority variants: the courts a category asked for are set aside first, whatever the order tried */
    jobs.forEach(j => {
      j.need = j.M;
      j.cells = [];
      const P = PT[j.d.id];
      if (P) {
        const r = take(j, P.cells, P.i, j.need, P.courts);
        P.i = r.i;
        j.cells.push(...r.got);
        j.need -= r.got.length;
      }
    });
    jobs.forEach(j => {
      if (j.need > 0) {
        const r = take(j, G.cells, G.i, j.need, allCourts);
        G.i = r.i;
        j.cells.push(...r.got);
      }
    });
  } else {
    /* blocks (Chris's grid): each pool on its own courts side by side, as many as a third of its teams (5 → 1 court, 6 to 8 → 2),
              placed where the courts free up first, next to the other pools of its category, on its preferred courts when it has some */
    const sky = Array(nC).fill(0);
    const lastC = {};
    jobs.forEach(j => {
      const n = j.p.teams.length;
      const w = Math.min(nC, Math.max(1, Math.floor(n / 3)) + (o.wide && n >= 5 && j.d.pools.length > 1 ? 1 : 0));
      const st = j.st;
      const pc = pcOf(j.d);
      let best = null;
      for (const strict of pc.length >= w ? [true, false] : [false]) {
        if (best) break;
        for (let c0 = 0; c0 + w <= nC; c0++) {
          const win = Array.from({ length: w }, (_, i) => c0 + i);
          if (strict && !win.every(c => pc.includes(c))) continue;
          const r0 = Math.max(st, ...win.map(c => sky[c]));
          const near = lastC[j.d.id] === undefined ? 0 : Math.abs(c0 - lastC[j.d.id]);
          const key = r0 * 1000 + near * 10 + (o.dir ? nC - c0 : c0);
          if (!best || key < best.key) best = { key, win, r0 };
        }
      }
      let need = j.M;
      let s = best.r0;
      j.cells = [];
      for (; need > 0 && s < slots.length; s++)
        for (const c of best.win)
          if (need > 0 && slots[s].avail.includes(c) && !owner[s][c]) {
            owner[s][c] = j.key;
            j.cells.push([s, c]);
            need--;
          }
      best.win.forEach(c => (sky[c] = s));
      lastC[j.d.id] = best.win[0];
    });
    T = Math.max(1, ...sky);
  }
  const byKey = {};
  jobs.forEach(j => (byKey[j.key] = j));
  if (o.pri && !o.rect)
    jobs.forEach(j => {
      const h = hOf(j.d);
      if (h >= T) return;
      new Set(j.cells.map(x => x[1])).forEach(c => {
        for (let s = h; s < T; s++) if (!owner[s][c] && slots[s].avail.includes(c)) resv[s][c] = j.d.id;
      });
    });
  /* 2. all pools play together, round by round. Each pool first uses its own cells; a cell its owner cannot use right now
     (rest rule, late start, pool finished) goes at once to another pool: same category first, then the closest courts.
     After the planned height every court is free; a pool keeps to its category's courts when it can. */
  const lastDiv = Array(nC).fill(null);
  jobs.forEach(j => {
    j.pend = j.gp.map(([h, a], si) => ({ h, a, si }));
    j.last = {};
    j.at = {};
    j.courts = new Set();
    /* beyond a third, a referee must come from another pool of the category */
    j.cap = j.d.pools.length > 1 || wide ? poolCap(j.p.teams.length, maxPlay, wide) : Math.max(1, Math.floor(j.p.teams.length / 3));
    j.win = Math.max(4, j.cap + 1); /* how many matches ahead of its sequence a pool may go */
    j.cols = new Set(j.cells.map(x => x[1]));
    j.first = j.cells.length ? Math.min(...j.cells.map(x => x[0])) : Infinity;
    j.pc = pcOf(j.d);
  });
  const tired = (j, t, s) => !!j.at[t] && inRowSlots(j.at[t], s, slots) > maxPlay;
  /* the next matches a pool can play at round s (fixed order for Chris's pools of 3 and 4; otherwise the teams that waited longest) */
  const choose = (j, s, k) => {
    const got = [];
    const here = new Set();
    const { pend, last } = j;
    const ok = x =>
      !(
        here.has(x.h) ||
        here.has(x.a) ||
        busyAt[s].has(x.h) ||
        busyAt[s].has(x.a) ||
        tired(j, x.h, s) ||
        tired(j, x.a, s) ||
        tooEarly(x.h, slots[s].t) ||
        tooEarly(x.a, slots[s].t)
      );
    /* the big matches wait for the rest of the pool, and keep their own order */
    const endOk = x => x.si < j.tailFrom || !pend.some(y => (y.si < j.tailFrom || (j.soft && y.si < x.si)) && !got.includes(y));
    if (j.ord) {
      for (const x of pend) {
        if (got.length >= k) break;
        if (pend.some(y => y.si < x.si && !got.includes(y))) break;
        if (!ok(x)) continue;
        got.push(x);
        here.add(x.h);
        here.add(x.a);
      }
      return got;
    }
    const LN = {};
    pend.forEach(y => {
      LN[y.h] = (LN[y.h] || 0) + 1;
      LN[y.a] = (LN[y.a] || 0) + 1;
    });
    const left = t => LN[t] || 0;
    const waited = t => (last[t] === undefined || slots[last[t]].day !== slots[s].day ? 3 : s - last[t]);
    const win = j.soft ? j.win : Infinity; /* soft: only among the next matches of the sequence */
    const lim = pend.length ? pend[0].si + win : 0; /* the first match still to play sets how far ahead the pool may go */
    while (got.length < k) {
      let bx = null;
      let bs = -Infinity;
      for (const x of pend) {
        if (got.includes(x)) continue;
        if (x.si > lim) break;
        if (!ok(x) || !endOk(x)) continue;
        let sc = waited(x.h) + waited(x.a) + (left(x.h) + left(x.a)) * 0.6 - x.si * 0.01;
        /* a team about to sit out a 3rd round plays first */
        [x.h, x.a].forEach(t => {
          if (waited(t) >= 3) sc += 20;
        });
        if (sc > bs) {
          bs = sc;
          bx = x;
        }
      }
      if (!bx) break;
      got.push(bx);
      here.add(bx.h);
      here.add(bx.a);
    }
    return got;
  };
  const put = (j, x, s, c) => {
    j.pend.splice(j.pend.indexOf(x), 1);
    [x.h, x.a].forEach(t => {
      (j.at[t] = j.at[t] || new Set()).add(s);
      j.last[t] = Math.max(s, j.last[t] ?? -1);
      busyAt[s].add(t);
    });
    taken[s].add(c);
    j.courts.add(c);
    lastDiv[c] = j.d.id;
    placed.push({
      h: x.h,
      a: x.a,
      pool: j.p.id,
      div: j.d.id,
      pk: j.key,
      s,
      c,
      ref: null,
      tl: x.si >= j.tailFrom,
      big: x.si >= j.tailAt,
      si: x.si,
      sw: j.soft ? j.win : 0,
      sq: j.sq
    });
  };
  const remRows = (j, s) => Math.max(0, j.st - s) + Math.ceil(j.pend.length / j.pace);
  const dist = (j, c) => {
    const ref = j.courts.size ? j.courts : j.cols;
    return ref.size ? Math.min(...[...ref].map(y => Math.abs(y - c))) : 0;
  };
  /* share: each round, the courts open are shared by the categories playing, by the matches each has left (a category that starts later
     gets more) */
  const shareOf = {};
  const setShare = (live, n) => {
    Object.keys(shareOf).forEach(k => delete shareOf[k]);
    const ld = {};
    live.forEach(j => (ld[j.d.id] = (ld[j.d.id] || 0) + j.pend.length));
    const ks = Object.keys(ld);
    const q = largestRem(
      ks.map(k => ld[k]),
      n,
      1
    );
    ks.forEach((k, i) => {
      shareOf[k] = q[i];
    });
  };
  for (let s = 0; s < slots.length && jobs.some(j => j.pend.length); s++) {
    const live = jobs.filter(j => j.pend.length && s >= j.st);
    if (!live.length) continue;
    if (o.share) setShare(live, slots[s].avail.length);
    const rowN = new Map(live.map(j => [j, 0]));
    /* own cells first, the pools with the most rounds left choosing first */
    live
      .sort((a, b) => remRows(b, s) - remRows(a, s))
      .forEach(j => {
        const mine = slots[s].avail.filter(c => owner[s][c] === j.key && !taken[s].has(c));
        if (!mine.length) return;
        mine.sort((a, b) => (j.courts.has(b) ? 1 : 0) - (j.courts.has(a) ? 1 : 0) || a - b);
        choose(j, s, Math.min(mine.length, j.cap)).forEach((x, i) => {
          put(j, x, s, mine[i]);
          rowN.set(j, rowN.get(j) + 1);
        });
      });
    /* cells still free this round */
    const late = s >= T;
    /* share: how many teams of the pool would sit out 3 rounds in a row (refereeing included) if the pool rested this round,
       counting the rounds until each team's next match when the pool then plays on (fixed order) */
    const urg = j => {
      if (!o.share) return 0;
      let n = 0;
      const mb = ev.rules.maxBreak || MAX_BREAK;
      const seen = new Set();
      j.pend.forEach((x, k) =>
        [x.h, x.a].forEach(t => {
          if (seen.has(t)) return;
          seen.add(t);
          const l = j.last[t];
          if (l === undefined || slots[l].day !== slots[s].day) return;
          const g = s - l - 1 + (j.ord ? k : 0);
          if (g + 1 > mb && g <= mb) n++;
        })
      );
      return n;
    };
    const nxt = new Map();
    /* each pool's next playable match, recomputed only when it plays */
    const next = j => {
      if (!nxt.has(j)) nxt.set(j, choose(j, s, 1)[0] || null);
      return nxt.get(j);
    };
    /* o.share: each category first takes at most its share of the courts (by its matches), so its pools take turns on them;
       the courts still free then go to anyone (3 pools of 4 on 2 courts: 2 pools play, 1 rests, in turn) */
    const divN = {};
    placed.forEach(x => {
      if (x.s === s) divN[x.div] = (divN[x.div] || 0) + 1;
    });
    for (const lim of o.share ? [true, false] : [false])
      for (let guard = 0; guard < nC; guard++) {
        const free = slots[s].avail.filter(c => !taken[s].has(c));
        if (!free.length) break;
        let best = null;
        const cand = live.filter(j => rowN.get(j) < j.cap && j.pend.length && next(j) && (!lim || (divN[j.d.id] || 0) < shareOf[j.d.id]));
        const rr = new Map(cand.map(j => [j, -remRows(j, s)]));
        /* a tie-break draw that no longer weighs anything: still drawn so that every seeded schedule (tests/golden.json) stays the same */
        if (o.share) cand.forEach(() => R());
        if (!cand.length) break;
        for (const c of free) {
          const ow = owner[s][c] && byKey[owner[s][c]];
          const owDiv = ow ? ow.d.id : late ? lastDiv[c] : null;
          for (const j of cand) {
            /* a pool does not start early only to wait for its own courts (long breaks) */
            if (!late && !j.courts.size && !(j.first <= s + 2)) continue;
            if (resv[s][c] && resv[s][c] !== j.d.id) continue; /* kept for the playoffs of the category that ends early */
            const inPref = !j.pc.length || j.pc.includes(c);
            if (!inPref && j.fits && !late) continue;
            const same = owDiv === j.d.id;
            const cls = same ? 0 : !owDiv ? 1 : 2;
            if (cls === 2 && o.fill === 'div' && !late) continue;
            /* share: a pool whose next match has a team about to sit out a 3rd round plays first */
            /* no columns, dir 1: categories in order, side by side */
            const key = [
              cls + (inPref ? 0 : 1.5),
              o.share ? (o.share === 2 ? -rr.get(j) : rr.get(j)) - urg(j) * 100 : !T && o.dir ? jobs.indexOf(j) : rr.get(j),
              dist(j, c)
            ];
            if (
              !best ||
              key[0] < best.key[0] ||
              (key[0] === best.key[0] && (key[1] < best.key[1] || (key[1] === best.key[1] && key[2] < best.key[2])))
            )
              best = { key, j, c, x: next(j) };
          }
        }
        if (!best) break;
        put(best.j, best.x, s, best.c);
        rowN.set(best.j, rowN.get(best.j) + 1);
        divN[best.j.d.id] = (divN[best.j.d.id] || 0) + 1;
        nxt.delete(best.j);
      }
  }
  /* 3. referees: a free team of the pool (preferably one that just played or plays next, so it stays at its court), else the division */
  /* done only for the layouts that are built for real (it does not move any match) */
  let refsDone = false;
  const refs = () => {
    if (refsDone) return;
    refsDone = true;
    busyAt.forEach(b => b.clear());
    /* the polish may have moved matches */
    placed.forEach(x => {
      busyAt[x.s].add(x.h);
      busyAt[x.s].add(x.a);
    });
    jobs.forEach(j => {
      const { d, p } = j;
      const used = placed.filter(x => x.pk === j.key);
      const P = {};
      p.teams.forEach(t => (P[t] = new Set(used.filter(x => x.h === t || x.a === t).map(x => x.s))));
      const refAt = {};
      used
        .sort((x, y) => x.s - y.s)
        .forEach(x => {
          let pick = null;
          let bs = -Infinity;
          const consider = (t, base) => {
            if (busyAt[x.s].has(t) || tooEarly(t, slots[x.s].t, true)) return;
            const pa = P[t] || new Set();
            let sc = base + R() * 2 - (refN[t] || 0) * 6;
            if (pa.has(x.s - 1)) sc += 4;
            if (pa.has(x.s + 1)) sc += 3;
            if (refAt[t] && refAt[t].has(x.s - 1)) sc -= 5;
            const l = [...pa];
            if (l.length && (x.s > Math.max(...l) || x.s < Math.min(...l))) sc -= 8;
            if (sc > bs) {
              bs = sc;
              pick = t;
            }
          };
          p.teams.forEach(t => consider(t, 50));
          if (!pick) d.teams.forEach(t => consider(t, 0));
          if (!pick) divs.flatMap(v => v.teams).forEach(t => consider(t, -40));
          if (pick) {
            x.ref = pick;
            busyAt[x.s].add(pick);
            refN[pick] = (refN[pick] || 0) + 1;
            (refAt[pick] = refAt[pick] || new Set()).add(x.s);
          }
        });
    });
    evenRefs(placed, slots, divs);
  };
  const divCourts = {};
  const lastNet = Array(nC).fill(null);
  const lastAt = Array(nC).fill(-1);
  placed.forEach(x => {
    const d = divs.find(v => v.id === x.div);
    (divCourts[x.div] = divCourts[x.div] || new Set()).add(x.c);
    if (x.s >= lastAt[x.c]) {
      lastAt[x.c] = x.s;
      lastNet[x.c] = netOf(d);
    }
  });
  const wait = Math.max(
    0,
    ...divs.map(d => {
      const l = placed.filter(x => x.div === d.id).map(x => x.s);
      return l.length ? Math.min(...l) - startSlot(slots, d) : 0;
    })
  );
  return { placed, divCourts, lastNet, wait, tape: o, refs, ordKeys: new Set(jobs.filter(j => j.ord).map(j => j.key)) };
}
/* Each category its own block of courts side by side, sized by its pool matches (categories with the same net next to each other).
   Only when no category asked for courts and every category can have at least one. */
function autoSplit(ev, divs, slots) {
  const nC = slotCourts(slots, true);
  const load = divs.map(d => d.pools.reduce((a, p) => a + (isSwiss(d, p) || p.teams.length < 2 ? 0 : poolMatches(d, p).length), 0));
  const tot = load.reduce((a, x) => a + x, 0);
  const NA = netAllow(ev);
  /* a category outside every block (no teams yet): no split */
  if (NA) {
    /* 'never': each category gets its share of its net's courts (or shares them when there are more categories than courts) */
    const out = divs.map(() => []);
    const by = {};
    divs.forEach((d, i) => {
      const k = [...(NA[d.id] || [])].join();
      (by[k] = by[k] || []).push(i);
    });
    Object.entries(by).forEach(([k, ix]) => {
      if (!k) return;
      const C = k
        .split(',')
        .map(Number)
        .filter(x => !isNaN(x));
      if (!C.length) return;
      const own = i => (divs[i].prefCourts || []).filter(c => C.includes(c));
      if (ix.length > C.length || ix.some(i => own(i).length)) {
        ix.forEach(i => {
          out[i] = own(i).length ? own(i) : C;
        });
        return;
      }
      const n = shareCourts(
        ix.map(i => Math.max(1, load[i])),
        C.length
      );
      let c = 0;
      ix.forEach((i, j) => {
        out[i] = C.slice(c, c + n[j]);
        c += n[j];
      });
    });
    return divs.length >= 2 && out.every(x => x.length) ? out : null;
  }
  /* a category with nothing to place would hold a court for nothing */
  if (divs.length < 2 || divs.length > nC || !tot || load.some(x => !x) || divs.some(d => (d.prefCourts || []).length)) return null;
  const n = shareCourts(load, nC);
  if (!n) return null;
  const order = divs.map((d, i) => i).sort((a, b) => netOf(divs[b]).localeCompare(netOf(divs[a])) || a - b);
  const out = [];
  let c = 0;
  order.forEach(i => {
    out[i] = Array.from({ length: n[i] }, (_, k) => c + k);
    c += n[i];
  });
  return out;
}
/* The layouts tried: pool-phase heights from the minimum up, both snake directions, several category orders
   (same net height together, the original order, early divisions first, largest first, a few shuffles). */
function tapeOptions(ev, divs, slots, pickOrders) {
  const nC = slotCourts(slots);
  const M = divs.reduce(
    (a, d) => a + d.pools.filter(p => !isSwiss(d, p) && p.teams.length >= 2).reduce((b, p) => b + poolMatches(d, p).length, 0),
    0
  );
  let T0 = 1;
  let cells = 0;
  for (let s = 0; s < slots.length; s++) {
    cells += slots[s].avail.length;
    if (cells >= M) {
      T0 = s + 1;
      break;
    }
    T0 = s + 1;
  }
  /* no pool can end before its start + its matches at its own pace (a third of its teams on court at once) */
  const mp = ev.rules.maxPlay || 2;
  let T1 = T0;
  /* T1: Chris's layout, each pool at a third of its teams (its own referees) */
  divs.forEach(d =>
    d.pools.forEach(p => {
      if (isSwiss(d, p) || p.teams.length < 2) return;
      const M = poolMatches(d, p).length;
      T0 = Math.max(T0, Math.min(slots.length, startSlot(slots, d, p) + Math.ceil(M / poolPace(p.teams.length, mp, refWide(ev)))));
      T1 = Math.max(T1, Math.min(slots.length, startSlot(slots, d, p) + Math.ceil(M / Math.max(1, Math.floor(p.teams.length / 3)))));
    })
  );
  const Ts = [...new Set([T0, T0 + 1, T0 + 2, T0 + 3, T1, T1 + 1].filter(t => t >= T0 && t <= slots.length))];
  const idx = divs.map((d, i) => i);
  const st = d => d.startAt || '';
  const load = d => d.pools.reduce((a, p) => a + poolMatches(d, p).length, 0);
  const nets = {};
  divs.forEach(d => (nets[netOf(d)] = (nets[netOf(d)] || 0) + load(d)));
  const orders = [
    idx,
    idx.slice().sort((a, b) => nets[netOf(divs[b])] - nets[netOf(divs[a])] || netOf(divs[a]).localeCompare(netOf(divs[b])) || a - b),
    idx.slice().sort((a, b) => st(divs[a]).localeCompare(st(divs[b])) || a - b),
    idx
      .slice()
      .sort(
        (a, b) =>
          nets[netOf(divs[b])] - nets[netOf(divs[a])] ||
          netOf(divs[a]).localeCompare(netOf(divs[b])) ||
          st(divs[a]).localeCompare(st(divs[b])) ||
          load(divs[b]) - load(divs[a])
      ),
    idx.slice().sort((a, b) => load(divs[b]) - load(divs[a]) || a - b),
    idx.slice().reverse()
  ];
  /* more category orders: every order when there are few categories (otherwise a fixed sample), each tried quickly, the 4 best kept.
     No random draw here, so the same tournament always gets the same schedule. */
  if (divs.length > 2) {
    const keys = new Set(orders.map(o => o.join(',')));
    const pool = [];
    if (divs.length <= 4) {
      const perm = (l, a = []) => {
        if (!l.length) {
          pool.push(a);
          return;
        }
        l.forEach((x, i) =>
          perm(
            l.filter((_, j) => j !== i),
            a.concat(x)
          )
        );
      };
      perm(idx);
    } else {
      const R2 = rng(4242 + divs.length);
      for (let k = 0; k < 30; k++) pool.push(idx.slice().sort(() => R2() - 0.5));
    }
    orders.push(
      ...pickOrders(
        pool.filter(o => !keys.has(o.join(',')) && keys.add(o.join(','))),
        Ts[0],
        4
      )
    );
  }
  const bigs = divs.some(d => new Set(d.pools.map(p => poolMatches(d, p).length)).size > 1) ? [false, true] : [false];
  const fills = divs.length > 1 ? ['div', 'all'] : ['div'];
  const ws = nC >= 4 ? [1, 2] : [1]; /* only the options that can change something */
  const pairs = divs.some(d => d.pools.some(p => p.teams.length >= 7)) && nC >= 2;
  const seen = new Set();
  const out = [];
  orders.forEach((order, oi) => {
    const key = order.join(',');
    if (seen.has(key)) return;
    seen.add(key);
    for (const T of Ts)
      for (const dir of [0, 1])
        for (const big of bigs)
          for (const fill of fills)
            for (const w of ws)
              for (const pair of w === 1 && pairs ? [false, true] : [false])
                out.push({ order, T, dir, big, fill, w, pair, oi, dT: Ts.indexOf(T) });
  });
  /* blocks of courts per pool (Chris's grid) */
  orders.forEach((order, oi) => {
    if (oi > 5) return;
    for (const dir of [0, 1])
      for (const fill of fills) for (const wide of [false, true]) out.push({ order, T: 0, rect: true, dir, big: false, fill, wide, oi });
  });
  /* no columns at all: round by round, the pools with the most rounds left take the free courts and keep them */
  [orders[0], orders[2]].forEach(order => [0, 1].forEach(dir => out.push({ order, T: 0, dir, big: false, fill: 'all', w: 1 })));
  /* 18.4: the same, each category on its share of the courts (its pools take turns: no court left empty while a pool waits) */
  /* share 2: the pool nearest its end plays first (the others start a little later) */
  if (divs.length > 1 || divs.some(d => d.pools.length > 1))
    [orders[0], orders[2]].forEach(order =>
      [1, 2].forEach(share => out.push({ order, T: 0, dir: 0, big: false, fill: 'all', w: 1, share }))
    );
  /* 18.23 (Chris, 7 Dec.: "if there are more quarter-finals than courts, make a category end earlier and play 2 rounds of quarter-finals
     on 2 courts"): the same columns with a lower one for such a category, by the length of the extra wave of its first playoff round.
     Tried for each such category alone and for all of them together; the usual ranking then says if the day really ends better. */
  {
    const slot = ev.slot || 30;
    const pri = poPriority(ev, divs, Ts[0], slot);
    /* the place of that category in the order decides which courts it keeps: every order when there are few categories */
    const po = orders.slice();
    const seenO = new Set(po.map(o => o.join(',')));
    if (divs.length > 2 && divs.length <= 4) {
      const perm = (l, a = []) => {
        if (!l.length) {
          if (!seenO.has(a.join(','))) {
            seenO.add(a.join(','));
            po.push(a);
          }
          return;
        }
        l.forEach((x, i) =>
          perm(
            l.filter((_, j) => j !== i),
            a.concat(x)
          )
        );
      };
      perm(idx);
    }
    if (pri.length)
      po.forEach((order, oi) => {
        for (const T of Ts.slice(0, 2))
          for (const dir of [0, 1])
            for (const fill of fills)
              pri.forEach((p, pi) => {
                const pr = p.map((e, i) => {
                  const d = divs[i];
                  const lo = Math.max(
                    1,
                    ...d.pools
                      .filter(q => !isSwiss(d, q) && q.teams.length >= 2)
                      .map(q => startSlot(slots, d, q) + Math.ceil(poolMatches(d, q).length / poolPace(q.teams.length, mp, refWide(ev))))
                  );
                  return Math.max(0, Math.min(e, T - lo));
                });
                if (pr.some(x => x > 0))
                  out.push({ order, T, dir, big: false, fill, w: 1, pair: false, oi, dT: Ts.indexOf(T), pri: pr, pi });
              });
      });
  }
  return out;
}
/* Which categories should end their pools earlier, and by how many rounds (lists of rounds per category, one list per variant tried).
   A category qualifies when its first playoff round has more matches than it has courts (the courts it asked for, else its share
   of the courts at the height T): that round then takes several waves, each as long as a match of that round. */
function poPriority(ev, divs, T, slot) {
  const nC = evCourts(ev);
  const first = N => bracketShape(N)[0] || { m: 0, left: 2 };
  const need = divs.map(d => {
    const M = d.pools.filter(p => !isSwiss(d, p) && p.teams.length >= 2).reduce((a, p) => a + poolMatches(d, p).length, 0);
    if (!M) return 0;
    const a = first(Math.max(0, Math.min(d.advAll || 0, d.teams.length)));
    const b = first(Math.max(0, d.consAll || 0));
    const m1 = a.m + b.m;
    if (m1 < 2) return 0;
    const pc = prefOf(d, nC).length;
    const c = pc || Math.max(1, Math.round(M / Math.max(1, T)));
    if (m1 <= c) return 0;
    return Math.ceil(((Math.ceil(m1 / c) - 1) * roundMin(d, roundKey(a.left))) / slot);
  });
  const idx = need.map((e, i) => (e > 0 ? i : -1)).filter(i => i >= 0);
  if (!idx.length) return [];
  const out = idx.slice(0, 3).map(i => need.map((e, k) => (k === i ? e : 0)));
  if (idx.length > 1) out.push(need.slice());
  return out;
}
/* 17.8 (Chris: "use every court in the morning"): court-slots left empty at the start of the day while a court is open and a division has
   already started. */
function idleCourts(placed, slots, divs) {
  const day0 = slots.filter(x => x.day === 0);
  const first = {};
  placed.forEach(x => {
    if (slots[x.s].day === 0 && (first[x.c] === undefined || x.s < first[x.c])) first[x.c] = x.s;
  });
  const st = Math.min(...divs.map(d => startSlot(slots, d)));
  let n = 0;
  const end = Math.max(0, ...placed.map(x => x.s));
  day0.forEach((sl, s) => {
    if (s < st || s > end) return;
    sl.avail.forEach(c => {
      if (first[c] === undefined ? s <= end : s < first[c]) n++;
    });
  });
  return n;
}
/* each round beyond 2 in a row without playing */
function poolBreaks(placed, slots) {
  const P = {};
  placed.forEach(x => [x.h, x.a].forEach(t => (P[t] = P[t] || []).push(x.s)));
  let n = 0;
  Object.values(P).forEach(l => {
    l.sort((a, b) => a - b);
    for (let i = 1; i < l.length; i++) {
      const g = l[i] - l[i - 1] - 1;
      if (slots[l[i]].day === slots[l[i - 1]].day && g >= 3) n += g - 2;
    }
  });
  return n;
}
function refSpread(placed) {
  const c = {};
  placed.forEach(x => {
    if (x.ref) c[x.ref] = (c[x.ref] || 0) + 1;
  });
  const v = Object.values(c);
  return v.length ? Math.max(...v) - Math.min(...v) + placed.filter(x => !x.ref).length * 20 : 0;
}
function seedOrder(N) {
  let a = [0, 1];
  while (a.length < N) {
    const L = a.length * 2;
    const n = [];
    a.forEach(x => n.push(x, L - 1 - x));
    a = n;
  }
  return a;
}
/* The format of a playoff round; a round with no format of its own plays the final's (review of 18.63: the path and the matches read the
   same). */
const rFmt = (d, k) => (d.rfmt || {})[k] || (d.rfmt || {}).f || d.fmt;
/* a quarter-final with no format of its own plays the earlier rounds' format before the final's */
function fmtForRound(div, stage, left) {
  const k = stage === 'cons' ? 'cons' : roundKey(left);
  return k === 'qf' ? (div.rfmt || {}).qf || rFmt(div, 'early') : rFmt(div, k);
}
const leftOf = label => {
  const m = /^(R(\d+)|QF|SF|F)/.exec(label || '');
  return !m ? 2 : m[1] === 'F' ? 2 : m[1] === 'SF' ? 4 : m[1] === 'QF' ? 8 : +m[2];
};
/* The round of a bracket by the teams left in it: final, semi-finals, quarter-finals, earlier (the keys of d.rfmt and d.rdur). */
const roundKey = left => (left === 2 ? 'f' : left === 4 ? 'sf' : left === 8 ? 'qf' : 'early');
/* The rounds of a bracket of N teams, first to last: matches in each and teams left. The first round plays only what the byes leave. */
function bracketShape(N) {
  const out = [];
  if (N < 2) return out;
  let P = 1;
  while (P < N) P *= 2;
  out.push({ m: N === P ? N / 2 : N - P / 2, left: P });
  for (let k = P / 2; k >= 2; k /= 2) out.push({ m: k / 2, left: k });
  return out;
}
/* Both playoff modes use a TOTAL number of teams (advAll in the main bracket, consAll in consolation).
   "Best of each pool": the total is shared between the pools in proportion to their size (largest remainders), so
   uneven pools send about the same share of their teams. */
function quotas(d, N, taken) {
  const P = d.pools;
  const room = P.map((p, i) => Math.max(0, p.teams.length - (taken ? taken[i] : 0)));
  const tot = room.reduce((a, x) => a + x, 0);
  N = Math.min(Math.max(0, N || 0), tot);
  if (!tot || !N) return P.map(() => 0);
  return largestRem(room, N, 0, room);
}
/* N places shared in proportion to the weights w (largest remainders): each gets the whole part of its share (at least min, at most
   cap[i]), the places left go to the largest remainders; ties to the larger cap, then to the first. Bracket places among pools (quotas),
   courts among categories in a round (packTape o.share). */
function largestRem(w, N, min, cap) {
  const tot = w.reduce((a, x) => a + x, 0);
  const raw = w.map(x => (N * x) / tot);
  const q = raw.map(x => Math.max(min, Math.floor(x)));
  let left = N - q.reduce((a, x) => a + x, 0);
  w.map((x, i) => i)
    .sort((a, b) => raw[b] - q[b] - (raw[a] - q[a]) || (cap ? cap[b] - cap[a] : 0) || a - b)
    .forEach(i => {
      if (left > 0 && (!cap || q[i] < cap[i])) {
        q[i]++;
        left--;
      }
    });
  return q;
}
function poQuotas(d) {
  const qm = quotas(d, d.advAll);
  const qc = (d.consAll || 0) > 0 ? quotas(d, d.consAll, qm) : d.pools.map(() => 0);
  return { qm, qc };
}
function poSeeds(d, stage) {
  const nT = d.teams.length;
  if (d.poMode === 'overall') {
    const from = stage === 'main' ? 1 : (d.advAll || 0) + 1;
    const n = stage === 'main' ? d.advAll : d.consAll || 0;
    return Array.from({ length: Math.max(0, Math.min(n, nT - from + 1)) }, (_, i) => '#' + (from + i));
  }
  // teams of the same pool rank are compared with each other (results per game) to decide who is seed 1, 2, 3…
  const { qm, qc } = poQuotas(d);
  const q = stage === 'main' ? qm : qc;
  const out = [];
  const mx = Math.max(0, ...q);
  const tag = stage === 'main' ? 'm' : 'c';
  for (let r = 1; r <= mx; r++) {
    const n = q.filter(x => x >= r).length;
    for (let k = 1; k <= n; k++) out.push('@' + tag + r + '.' + k);
  }
  return out;
}
function tierRank(ev, div, tag, r) {
  const { qm, qc } = poQuotas(div);
  const q = tag === 'm' ? qm : qc;
  const base = tag === 'm' ? div.pools.map(() => 0) : qm;
  const pools = div.pools.map((p, i) => [p, i]).filter(([, i]) => q[i] >= r);
  if (!pools.length || !pools.every(([p]) => poolDone(ev.id, p.id, div.id))) return null;
  const avg = (x, v) => (x.mp ? v / x.mp : 0);
  const rows = pools
    .map(([p, i]) => {
      const st = table(
        S.matches.filter(m => m.ev === ev.id && m.div === div.id && m.pool === p.id && m.stage === 'pool'),
        p.teams,
        div
      );
      return Object.assign({}, st[base[i] + r - 1], { pi: i });
    })
    .filter(x => x.t);
  return rows
    .sort(
      (a, b) =>
        avg(b, b.mpts) - avg(a, a.mpts) ||
        avg(b, b.sw - b.sl) - avg(a, a.sw - a.sl) ||
        avg(b, b.pw - b.pl) - avg(a, a.pw - a.pl) ||
        a.pi - b.pi
    )
    .map(x => x.t);
}
function mkBracket(ev, div, stage, seeds) {
  const n = seeds.length;
  const out = [];
  if (n < 2) return out;
  const size = bracketShape(n)[0].left;
  const order = seedOrder(size);
  let pairs = [];
  for (let i = 0; i < size; i += 2) {
    const a = order[i];
    const b = order[i + 1];
    pairs.push([seeds[a], b < n ? seeds[b] : null]);
  }
  let left = size;
  let round = 1;
  while (pairs.length) {
    const real = pairs.filter(p => p[1]).length;
    let idx = 0;
    const base = left === 2 ? 'F' : left === 4 ? 'SF' : left === 8 ? 'QF' : 'R' + left;
    const specs = pairs.map(([x, y]) => {
      if (!y) return x;
      const m = mkMatch({
        ev: ev.id,
        div: div.id,
        stage,
        round,
        label: base + (real > 1 ? (base[0] === 'R' ? '-' : '') + ++idx : ''),
        hs: x,
        as: y,
        fmt: fmtForRound(div, stage, left)
      });
      out.push(m);
      return 'W:' + m.id;
    });
    if (specs.length === 1) {
      // optional match for 3rd place between the two semifinal losers
      const fin = out[out.length - 1];
      if (stage === 'main' && div.third && fin && fin.label === 'F' && /^W:/.test(fin.hs || '') && /^W:/.test(fin.as || ''))
        out.push(
          mkMatch({
            ev: ev.id,
            div: div.id,
            stage,
            round,
            label: 'B',
            hs: 'L:' + fin.hs.slice(2),
            as: 'L:' + fin.as.slice(2),
            fmt: fmtForRound(div, stage, 2)
          })
        );
      break;
    }
    pairs = [];
    for (let i = 0; i < specs.length; i += 2) pairs.push([specs[i], specs[i + 1]]);
    left /= 2;
    round++;
  }
  return out;
}
function guarantee(d) {
  if (!d.pools.length) return null;
  const nT = d.teams.length;
  const ov = d.poMode === 'overall';
  // a rank plays at least one playoff game if it lands in a bracket of 2 teams or more
  let inBr;
  if (ov) {
    const m = Math.min(nT, d.advAll || 0);
    const c = Math.min(Math.max(0, nT - m), d.consAll || 0);
    inBr = r => (r <= m && m >= 2) || (r > m && r <= m + c && c >= 2);
  } else {
    const { qm, qc } = poQuotas(d);
    const mS = qm.reduce((a, x) => a + x, 0);
    const cS = qc.reduce((a, x) => a + x, 0);
    inBr = (r, pi) => (r <= qm[pi] && mS >= 2) || (r > qm[pi] && r <= qm[pi] + qc[pi] && cS >= 2);
  }
  let low = Infinity;
  let every = true;
  d.pools.forEach(p => {
    const c = {};
    if (isSwiss(d, p)) {
      const R = swissRounds(d, p);
      p.teams.forEach(t => (c[t] = p.teams.length % 2 ? R - 1 : R));
    } else
      poolMatches(d, p).forEach(([a, b]) => {
        c[a] = (c[a] || 0) + 1;
        c[b] = (c[b] || 0) + 1;
      });
    const pi = d.pools.indexOf(p);
    const all = ov
      ? Array.from({ length: nT }, (_, i) => i + 1).every(r => inBr(r))
      : Array.from({ length: p.teams.length }, (_, i) => i + 1).every(r => inBr(r, pi));
    if (!all) every = false;
    p.teams.forEach(t => {
      const g = (c[t] || 0) + (all ? 1 : 0);
      if (g < low) low = g;
    });
  });
  return { low, everyoneInPlayoffs: every };
}
function syncPlan(d) {
  if (!d.plan) return;
  d.plan.length = d.pools.length;
  d.pools.forEach((p, i) => {
    d.plan[i] = d.plan[i] || { size: 0, cross: false, games: 0 };
    d.plan[i].size = p.teams.length;
  });
}
/* 18.37 (Chris: "a pool of 5 and a team does not show up: you give 3 matches of 3 sets for the same play time... it suggests the
   change, avoids touching the other matches of the day, and you can see it before accepting"). Only when no match of the pool is
   played yet. The pool's remaining matches are placed again, longer, inside the court time the pool already had (the absent team's
   matches free some); every other match of the day stays where it is. apply = false: a trial, everything is put back. */
function absent3Plan(ev, div, X, apply) {
  const pool = div.pools.find(p => p.teams.includes(X));
  if (!pool || pool.teams.length < 4) return null;
  const cur = poolFmt(div, pool);
  const f = F(cur);
  if (f.n >= 3) return null;
  const inPool = m => m.ev === ev.id && m.div === div.id && m.pool === pool.id && m.stage === 'pool';
  if (S.matches.some(m => inPool(m) && played(m))) return null;
  const key = fkey('f', 3, f.pts, 15);
  const L = scaleLen(poolLen(ev, div, pool), cur, key);
  const Lm = L * MIN;
  const pid = pool.id;
  const letter = LET[div.pools.indexOf(pool)];
  const nWas = pool.teams.length;
  const W = S.matches.filter(inPool).map(m => ({ c: m.court, s: m.start, e: mEnd(m) }));
  if (!W.length) return null;
  return simulate({ ev, deep: true, keep: out => apply && out }, () => {
    let out = null;
    absentTeam(ev, div, X);
    const d2 = ev.divs.find(x => x.id === div.id);
    const p2 = d2 && d2.pools.find(p => p.id === pid);
    /* 18.41 (Rayan: "if needed, the referees can come from the other categories"): a match its own pool cannot referee */
    if (p2) {
      const all = S.matches.filter(m => m.ev === ev.id);
      const mine = all.filter(m => inPool(m) && !played(m));
      const others = all.filter(m => !mine.includes(m));
      const tEnd = Math.max(...W.map(w => w.e));
      const t0 = Math.max(Math.min(...W.map(w => w.s)), ev.started ? Math.ceil(Date.now() / (5 * MIN)) * 5 * MIN : 0);
      const trial = JSON.parse(JSON.stringify(mine));
      trial.forEach(m => {
        m.fmt = key;
        m.dur = L;
      });
      const ok =
        trial.length > 0 &&
        placeFree(ev, d2, trial, others, { from: t0, until: tEnd, courts: [...new Set(W.map(w => w.c))], pools: d2.pools });
      const placed = trial.map(m => ({ id: m.id, home: m.home, away: m.away, ref: m.ref, court: m.court, start: m.start }));
      if (ok) {
        out = {
          key,
          L,
          letter,
          n: p2.teams.length,
          nWas,
          placed,
          endWas: tEnd,
          end: Math.max(...placed.map(q => q.start + Lm)),
          teams: p2.teams.slice()
        };
        if (apply) {
          placed.forEach(q => {
            const m = S.matches.find(x => x.id === q.id);
            m.start = q.start;
            m.court = q.court;
            m.ref = q.ref;
            m.fmt = key;
            m.dur = L;
          });
          const P = ensurePlan(d2, false);
          const i2 = d2.pools.indexOf(p2);
          if (P[i2]) {
            P[i2].fmt = key;
            P[i2].len = L;
          }
          fillMissingRefs(ev);
        }
      }
    }
    return out;
  });
}
/* The one placer behind "redo this category" and "play this pool in 3 sets": each match of the list, in order, takes the earliest
   time when a court and its teams are free. frozen: matches that do not move. o.from: not before; o.courts: only these courts;
   o.until: must end by then (returns false when it does not fit); o.pools: the pools the referees come from. */
function placeFree(ev, d, list, frozen, o) {
  o = o || {};
  const NAd = (netAllow(ev) || {})[d.id];
  const isPool = m => m.stage === 'pool';
  const num = c => courtNo(c, 0);
  list.sort((a, b) => (isPool(a) ? 0 : 1) - (isPool(b) ? 0 : 1) || a.start - b.start || num(a.court) - num(b.court));
  const now = o.from || (ev.started ? Math.ceil(Date.now() / (5 * MIN)) * 5 * MIN : 0);
  const maxRow = Math.max(1, +(ev.rules || {}).maxPlay || 2);
  const used = {};
  list.forEach(m => {
    used[m.court] = (used[m.court] || 0) + 1;
  });
  const pref = (d.prefCourts || []).map(c => 'Court ' + (c + 1));
  const byUse = Object.keys(used).sort((a, b) => used[b] - used[a]);
  const endOf = {};
  const busyList = frozen.map(o => ({ s: o.start, e: mEnd(o), c: o.court, who: [o.home, o.away, o.ref], play: [o.home, o.away] }));
  const hitC = (c, s, e) => busyList.some(q => q.c === c && q.s < e && s < q.e);
  const hitT = (t, s, e) => !!t && busyList.some(q => q.who.includes(t) && q.s < e && s < q.e);
  const row = (t, s) =>
    inRow(s, a => {
      const q = busyList.find(x => x.play.includes(t) && Math.abs(x.e - a) < 5 * MIN);
      return q ? q.s : null;
    });
  /* a frozen feeder or pool match of this category is waited for too (18.81, adjustPlan keeps matches that are not played yet) */
  frozen.forEach(q => {
    endOf[q.id] = mEnd(q);
  });
  let poolEnd = Math.max(0, ...frozen.filter(q => q.div === d.id && q.stage === 'pool').map(mEnd));
  const feed = x => {
    const k = /^[WL]:(.+)$/.exec(x || '');
    return k ? k[1] : null;
  };
  for (const m of list) {
    const di = schedDay(ev, m.start);
    const cfg = dayCfg(ev, di);
    const day0 = at(dayTs(ev, di), cfg.start);
    const L = mLen(m) * 1;
    const Lms = L;
    let lo = Math.max(day0, now);
    if (!isPool(m)) {
      lo = Math.max(
        lo,
        poolEnd,
        ...[m.hs, m.as]
          .map(feed)
          .filter(Boolean)
          .map(id => endOf[id] || 0)
      );
    } else if (m.swiss > 1) lo = Math.max(lo, endOf['sw' + m.pool + (m.swiss - 1)] || 0);
    /* 18.59 'never': its net's courts only */
    const courts = [
      ...new Set([m.court, ...pref, ...byUse, ...Array.from({ length: cfg.courts || 1 }, (_, c) => 'Court ' + (c + 1))])
    ].filter(c => num(c) <= (cfg.courts || 1) && (!o.courts || o.courts.includes(c)) && (!NAd || NAd.has(num(c) - 1)));
    const PZ = pausesOn(ev, di);
    const cand = [...new Set([lo, ...busyList.map(q => q.e), ...PZ.map(q => q.e)].filter(t => t >= lo && t < day0 + DAY))].sort(
      (a, b) => a - b
    );
    let got = null;
    let fb = null;
    for (const s of cand) {
      const e = s + Lms;
      if (PZ.some(q => s < q.e && e > q.s)) continue;
      if (hitT(m.home, s, e) || hitT(m.away, s, e)) continue;
      if (isPool(m) && [m.home, m.away].some(t => t && row(t, s) >= maxRow)) continue;
      const c = courts.find(x => !hitC(x, s, e));
      if (!c) continue;
      /* a pool match waits up to one match length for a time when a team of its pool can referee */
      if (isPool(m)) {
        const p = (o.pools || d.pools).find(q => q.id === m.pool);
        const okRef = (m.ref && !hitT(m.ref, s, e)) || ((p && p.teams) || []).some(t => t !== m.home && t !== m.away && !hitT(t, s, e));
        if (!okRef) {
          if (!fb) fb = { s, c };
          if (s - fb.s > Lms) break;
          continue;
        }
      }
      got = { s, c };
      break;
    }
    if (!got && fb) got = fb;
    if (o.until && (!got || got.s + Lms > o.until)) return false; /* asked to stay inside a window: it does not fit */
    /* never left out: after everything on its court */
    if (!got) {
      const s = Math.max(lo, ...busyList.filter(q => q.c === courts[0]).map(q => q.e));
      got = { s, c: courts[0] };
    }
    let ref = m.ref;
    if (isPool(m) && (!ref || hitT(ref, got.s, got.s + Lms))) {
      const p = (o.pools || d.pools).find(q => q.id === m.pool);
      ref = ((p && p.teams) || []).find(t => t !== m.home && t !== m.away && !hitT(t, got.s, got.s + Lms)) || null;
    }
    m.start = got.s;
    m.court = got.c;
    if (isPool(m)) m.ref = ref;
    const e = got.s + Lms;
    endOf[m.id] = e;
    if (isPool(m)) {
      poolEnd = Math.max(poolEnd, e);
      if (m.swiss) endOf['sw' + m.pool + m.swiss] = Math.max(endOf['sw' + m.pool + m.swiss] || 0, e);
    }
    busyList.push({ s: got.s, e, c: got.c, who: [m.home, m.away, m.ref], play: [m.home, m.away] });
  }
  return true;
}

/* 18.39 (Chris: "change one category and freeze the others, so it optimizes a new schedule without touching the rest... you can
   see it before accepting"). The matches of one category are placed again in the court time left free by everything else:
   - nothing played yet in the category: its matches are made again from its current settings (pools, formats, lengths, playoffs);
   - something is played: the matches to come keep their teams and are placed again from now on.
   Every other match of the day is an obstacle that does not move. Returns the plan without changing anything. */
function relayPlan(ev, d) {
  const mine0 = S.matches.filter(m => m.ev === ev.id && m.div === d.id);
  const anyPlayed = mine0.some(played);
  const frozen = S.matches.filter(m => m.ev === ev.id && (m.div !== d.id || (anyPlayed && played(m))));
  let list;
  let pools = null;
  let plan = null;
  if (anyPlayed) list = JSON.parse(JSON.stringify(mine0.filter(m => !played(m))));
  else {
    const sc = JSON.parse(JSON.stringify(ev));
    sc.id = ev.id + 'rl';
    sc.divs = sc.divs.filter(x => x.id === d.id);
    const got = simulate({ events: S.events.concat(sc) }, () => {
      try {
        syncDays(sc);
        buildEvent0(sc, undefined, null, null, true);
        return { list: JSON.parse(JSON.stringify(S.matches.filter(m => m.ev === sc.id))), pools: sc.divs[0].pools, plan: sc.divs[0].plan };
      } catch (e) {
        return null;
      }
    });
    if (!got) return null;
    ({ list, pools, plan } = got);
    list.forEach(m => {
      m.ev = ev.id;
    });
  }
  if (!list.length) return null;
  const isPool = m => m.stage === 'pool';
  placeFree(ev, d, list, frozen, { pools: pools || d.pools });
  const placed = list;
  const endP = l => {
    const x = l.filter(isPool);
    return x.length ? Math.max(...x.map(mEnd)) : 0;
  };
  const endA = l => (l.length ? Math.max(...l.map(mEnd)) : 0);
  const closeT = at(dayTs(ev, ev.days - 1), dayCfg(ev, ev.days - 1).end);
  const key = m => [m.home, m.away, m.hs, m.as, m.label].join('|');
  const was = new Map(mine0.filter(m => !played(m)).map(m => [key(m), m]));
  return {
    placed,
    pools,
    plan,
    anyPlayed,
    frozen: frozen.length,
    poolEnd: endP(placed),
    end: endA(placed),
    poolEndWas: endP(mine0),
    endWas: endA(mine0),
    closeT,
    moved: placed.filter(m => {
      const o = was.get(key(m));
      return !o || o.start !== m.start || o.court !== m.court;
    }).length,
    n: placed.length,
    nWas: mine0.filter(m => !played(m)).length
  };
}
/* a free team of another category referees what the category cannot (18.41) */
function relayApply(ev, d) {
  const p = relayPlan(ev, d);
  if (!p) return null;
  S.matches = S.matches.filter(m => !(m.ev === ev.id && m.div === d.id && (!p.anyPlayed || !played(m)))).concat(p.placed);
  if (p.pools) {
    d.pools = p.pools;
    if (p.plan) d.plan = p.plan;
  }
  fillMissingRefs(ev);
  ev.schedStale = false;
  ev.poStale = false;
  return p;
}
const relayCard = (ev, d) =>
  !S.matches.some(m => m.ev === ev.id && m.div === d.id) || ev.finished
    ? ''
    : `<section class="card stack"><h2>${T('Redo the schedule of this category only')}</h2><span class="hint">${T('After a change to this category (pools, formats, lengths, a team that left). Its matches are placed again in the free court time; the other categories do not move. You see the result before accepting.')}</span><button class="btn" style="align-self:flex-start" data-act="relaySee" data-d="${d.id}">${T('See the new schedule of {0}', esc(d.name))}</button></section>`;
/* Rayan, 10 Dec. (« si le tournoi a déjà commencé, il faut modifier le moins possible »): a change on the Courts page (a length, the
   hours, the courts, a pause) once the tournament has started. Played matches, matches under way and matches whose time has passed
   stay. Each match to come takes its new length and keeps its court and time while they still work with the new settings; only the
   others are placed again in the free court time (placeFree). Returns the plan without changing anything. */
function adjustPlan(ev) {
  const now = Date.now();
  const maxRow = Math.max(1, +(ev.rules || {}).maxPlay || 2);
  const all = S.matches.filter(m => m.ev === ev.id);
  const NA = netAllow(ev) || {};
  const num = c => courtNo(c, 0);
  const fixed = m => played(m) || !!m.live || m.start < now;
  const frozen = all.filter(fixed);
  const todo = JSON.parse(JSON.stringify(all.filter(m => !fixed(m)))).sort((a, b) => a.start - b.start);
  if (!todo.length) return null;
  const was = new Map(todo.map(m => [m.id, m.start + '|' + m.court + '|' + mLen(m)]));
  const dOf = id => ev.divs.find(x => x.id === id);
  todo.forEach(m => {
    const d = dOf(m.div);
    if (!d) return;
    if (m.stage === 'pool') {
      const p = d.pools.find(q => q.id === m.pool);
      const L = p ? poolLen(ev, d, p) : ev.slot || 30;
      if (L !== (ev.slot || 30)) m.dur = L;
      else delete m.dur;
    } else m.dur = roundMin(d, rKey(m.stage, m.label));
  });
  const kept = frozen.slice();
  const move = [];
  const busy = (s, e, f) => kept.some(q => f(q) && q.start < e && s < mEnd(q));
  /* matches in a row for a team ending at s, as placeFree counts them (review of 18.81) */
  const row = (t, s0) =>
    inRow(s0, a => {
      const q = kept.find(x => (x.home === t || x.away === t) && Math.abs(mEnd(x) - a) < 5 * MIN);
      return q ? q.start : null;
    });
  for (const m of todo) {
    const d = dOf(m.div);
    const s = m.start;
    const e = mEnd(m);
    const di = schedDay(ev, s);
    const cfg = dayCfg(ev, di);
    const n = num(m.court);
    const pool = m.stage === 'pool' && d && d.pools.find(q => q.id === m.pool);
    const from = pool ? poolStartHM(d, pool) : d && d.startAt;
    const feeds = [m.hs, m.as].map(x => (/^[WL]:(.+)$/.exec(x || '') || [])[1]).filter(Boolean);
    const ok =
      d &&
      n >= 1 &&
      n <= (cfg.courts || 1) &&
      (!NA[d.id] || NA[d.id].has(n - 1)) &&
      s >= at(dayTs(ev, di), cfg.start) &&
      !pausesOn(ev, di).some(q => s < q.e && e > q.s) &&
      !busy(s, e, q => q.court === m.court) &&
      !busy(s, e, q => [q.home, q.away, q.ref].some(t => t && (t === m.home || t === m.away))) &&
      !feeds.some(id => move.some(q => q.id === id) || kept.some(q => q.id === id && mEnd(q) > s)) &&
      !(from && s < at(dayTs(ev, di), from)) &&
      !(m.stage === 'pool' && [m.home, m.away].some(t => t && row(t, s) >= maxRow)) &&
      !(m.swiss > 1 && move.some(q => q.div === m.div && q.pool === m.pool && q.swiss && q.swiss < m.swiss)) &&
      (m.stage === 'pool' ||
        (!kept.some(q => q.div === m.div && q.stage === 'pool' && mEnd(q) > s) && !move.some(q => q.div === m.div && q.stage === 'pool')));
    if (!ok) {
      move.push(m);
      continue;
    }
    if (m.ref && busy(s, e, q => [q.home, q.away, q.ref].includes(m.ref))) m.ref = null; /* fillMissingRefs gives it another */
    kept.push(m);
  }
  const placed = [];
  ev.divs.forEach(d => {
    const mine = move.filter(m => m.div === d.id);
    if (!mine.length) return;
    placeFree(ev, d, mine, kept.concat(placed));
    placed.push(...mine);
  });
  const ends = l => (l.length ? Math.max(...l.map(mEnd)) : 0);
  const changed = todo.filter(m => was.get(m.id) !== m.start + '|' + m.court + '|' + mLen(m));
  return {
    at: now,
    list: todo,
    n: todo.length,
    moved: changed.length,
    frozen: frozen.length,
    end: ends(frozen.concat(todo)),
    endWas: ends(all),
    closeT: at(dayTs(ev, ev.days - 1), dayCfg(ev, ev.days - 1).end),
    divs: [...new Set(changed.map(m => m.div))]
  };
}
/* p: the plan the organizer saw; worked out again when a match it placed has started or been played since (review of 18.81) */
function adjustApply(ev, p) {
  const cur = id => S.matches.find(m => m.id === id);
  if (
    !p ||
    p.list.some(q => {
      const m = cur(q.id);
      return !m || played(m) || m.live || m.start < Date.now();
    })
  )
    p = adjustPlan(ev);
  if (!p) {
    ev.schedStale = false;
    return null;
  }
  const ids = new Set(p.list.map(m => m.id));
  const keepRef = new Map(S.matches.filter(m => m.ev === ev.id && !ids.has(m.id)).map(m => [m.id, [m.ref, m.refSpec]]));
  S.matches = S.matches.filter(m => !ids.has(m.id)).concat(p.list);
  fillMissingRefs(ev);
  /* what is played or under way keeps its referee as it was */
  S.matches.forEach(m => {
    const r = keepRef.get(m.id);
    if (r) {
      m.ref = r[0];
      m.refSpec = r[1];
    }
  });
  ev.schedStale = false;
  return p;
}
/* A team does not show up: remove it and fix the schedule with as few changes as possible.
   Every remaining team keeps its times (so the teams that start the morning still start it); only opponents change.
   For each match the absent team had, its opponent gets, in order of preference:
   1. another opponent of the absent team who is already at the gym by then (their two matches merge into one: no one loses a game);
   2. a team of the same pool that already played that day (present, and it gets one extra game);
   3. the team that was refereeing at that time (it was planned to be there);
   otherwise the match is cancelled. Referees are then refilled, and an unplayed bracket is redrawn in the same time slots. */
function absentTeam(ev, div, X) {
  const all = () => S.matches.filter(m => m.ev === ev.id);
  const changes = [];
  const day = t => midnight(t);
  const pool = div.pools.find(p => p.teams.includes(X));
  const mates = pool ? pool.teams.filter(t => t !== X) : [];
  const playsAt = (t, at0, skip) => all().some(m => m !== skip && m.start === at0 && (m.home === t || m.away === t));
  const met = (a, b) => all().some(m => m.stage === 'pool' && ((m.home === a && m.away === b) || (m.home === b && m.away === a)));
  const present = (t, at0, skip) =>
    all().some(m => m !== skip && day(m.start) === day(at0) && m.start <= at0 && (m.home === t || m.away === t || m.ref === t));
  const played1 = (t, at0) => all().some(m => day(m.start) === day(at0) && m.start < at0 && (m.home === t || m.away === t));
  const games = t => all().filter(m => m.stage === 'pool' && (m.home === t || m.away === t)).length;
  let U = all()
    .filter(m => m.stage === 'pool' && !played(m) && (m.home === X || m.away === X))
    .sort((a, b) => a.start - b.start);
  const gone = new Set();
  const done = new Set();
  for (const m of U) {
    if (gone.has(m.id) || done.has(m.id)) continue;
    const O = m.home === X ? m.away : m.home;
    const t = m.start;
    const put = (P, how) => {
      if (m.home === X) m.home = P;
      else m.away = P;
      if (m.ref === P) m.ref = null;
      all().forEach(y => {
        if (y !== m && y.start === t && y.ref === P && !played(y)) y.ref = null;
      });
      m.log.push({ at: Date.now(), who: S.me, k: '{0} replaces {1} (absent)', a: [tName(P), tName(X)] });
      changes.push({ m, P, how });
    };
    // 1. merge with a later match of the absent team
    const later = U.find(
      y =>
        y !== m &&
        !gone.has(y.id) &&
        !done.has(y.id) &&
        y.start > t &&
        (() => {
          const O2 = y.home === X ? y.away : y.home;
          return O2 !== O && !met(O, O2) && !playsAt(O2, t, y) && present(O2, t, y);
        })()
    );
    if (later) {
      const O2 = later.home === X ? later.away : later.home;
      put(O2, 'merge');
      gone.add(later.id);
      changes.push({ m: later, cancel: true, moved: O2 });
      continue;
    }
    // 1b. (18.38) the same merge at the later time: this opponent joins the later match in place of the absent team and this match is
    //     dropped. Tried before lending a third team: that gave it one match more than everyone else (5 against 4 in a pool of 9).
    const laterB = U.find(
      y =>
        y !== m &&
        !gone.has(y.id) &&
        !done.has(y.id) &&
        y.start > t &&
        (() => {
          const O2 = y.home === X ? y.away : y.home;
          return O2 !== O && !met(O, O2) && !playsAt(O, y.start, m);
        })()
    );
    if (laterB) {
      if (laterB.home === X) laterB.home = O;
      else laterB.away = O;
      if (laterB.ref === O) laterB.ref = null;
      all().forEach(y => {
        if (y !== laterB && y !== m && y.start === laterB.start && y.ref === O && !played(y)) y.ref = null;
      });
      laterB.log.push({ at: Date.now(), who: S.me, k: '{0} replaces {1} (absent)', a: [tName(O), tName(X)] });
      changes.push({ m: laterB, P: O, how: 'merge' });
      done.add(laterB.id);
      gone.add(m.id);
      changes.push({ m, cancel: true, moved: O });
      continue;
    }
    // 2. a team of the pool that already played that day / 3. the referee of that time
    const free = mates.filter(P => P !== O && !playsAt(P, t) && !met(O, P));
    const morning = free.filter(P => played1(P, t)).sort((a, b) => games(a) - games(b));
    if (morning.length) {
      put(morning[0], 'morning');
      continue;
    }
    const refNow = free.find(P => all().some(y => y.start === t && y.ref === P)) || (free.includes(m.ref) ? m.ref : null);
    if (refNow) {
      put(refNow, 'ref');
      continue;
    }
    gone.add(m.id);
    changes.push({ m, cancel: true, lost: O });
  }
  S.matches = S.matches.filter(m => !gone.has(m.id));
  const hisRefs = all().filter(m => m.ref === X && !played(m));
  hisRefs.forEach(m => {
    m.ref = null;
    m.refSpec = null;
  });
  all()
    .filter(m => m.stage !== 'pool' && !played(m) && (m.home === X || m.away === X) && m.home && m.away)
    .forEach(m => {
      doForfeit(m, X);
      changes.push({ m, forfeit: true });
    });
  // the team leaves the division (its played results no longer count in the standings)
  div.teams = div.teams.filter(t => t !== X);
  if (pool) pool.teams = pool.teams.filter(t => t !== X);
  if (pool && div.plan) {
    const pi = div.pools.indexOf(pool);
    if (div.plan[pi]) div.plan[pi].seq = null;
  }
  if (pool && !pool.teams.length) {
    const pi = div.pools.indexOf(pool);
    div.pools = div.pools.filter(p => p !== pool);
    if (div.plan) div.plan.splice(pi, 1);
  }
  syncPlan(div);
  // brackets: redrawn in the same slots if none of their matches is played yet
  const br = all().filter(m => m.div === div.id && m.stage !== 'pool');
  let bracket = 'kept';
  if (br.length && !br.some(played)) {
    const slots = br.map(m => ({ t: m.start, c: m.court })).sort((a, b) => a.t - b.t || courtNo(a.c) - courtNo(b.c));
    S.matches = S.matches.filter(m => !br.includes(m));
    const main = mkBracket(ev, div, 'main', poSeeds(div, 'main'));
    const cs = (div.consAll || 0) > 1 ? poSeeds(div, 'cons') : [];
    const cons = cs.length >= 2 ? mkBracket(ev, div, 'cons', cs) : [];
    const q = [...main, ...cons].sort((a, b) => a.round - b.round || (a.stage === 'main' ? -1 : 1));
    const used = new Set();
    const byId = {};
    for (const m of q) {
      const after = Math.max(
        -Infinity,
        ...[m.hs, m.as].filter(x => /^[WL]:/.test(x || '')).map(x => (byId[x.slice(2)] ? mEnd(byId[x.slice(2)]) - 1 : Infinity))
      );
      const k = slots.findIndex((x, i) => !used.has(i) && x.t > after);
      if (k < 0) {
        bracket = 'none';
        break;
      }
      used.add(k);
      m.start = slots[k].t;
      m.court = slots[k].c;
      m.dur = roundMin(div, rKey(m.stage, m.label));
      byId[m.id] = m;
    }
    if (bracket === 'none') {
      S.matches.push(...br);
      bracket = 'stale';
    } else {
      refBracketFixed(div, q, rng(Date.now() % 100000));
      S.matches.push(...q);
      bracket = 'redrawn';
    }
  }
  fillMissingRefs(ev);
  ev.schedSig = sig(ev);
  if (bracket !== 'stale') ev.schedStale = false;
  else ev.schedStale = true;
  const noRef = hisRefs.filter(m => S.matches.includes(m) && noRefM(m)); /* its referee duties that no free team could take */
  /* covered, but by a team that already referees another court at that time */
  const doubled = all().filter(m => !played(m) && m.ref && m.refDouble);
  return {
    changes,
    bracket,
    refsMoved: hisRefs.length - noRef.length,
    noRef,
    doubled,
    moved: hisRefs.filter(m => S.matches.includes(m) && m.ref)
  };
}
/* JF (12 Dec.: « quand je configure qu'une équipe arbitre 2 matchs en même temps, ça ne le fait pas à l'horaire »): the referee
   setting was only a limit used when teams run short. With « Each team takes 2 courts » (Rayan), the pool matches of a category
   played at the same time on neighbouring courts share one referee team, so the other teams get a break. */
function pairRefs(ev, ms) {
  const cap = Math.max(2, refCap(ev));
  const by = {};
  const cn = m => courtNo(m.court);
  ms.filter(m => m.stage === 'pool' && m.ref).forEach(m => {
    const k = m.start + '|' + m.div;
    (by[k] = by[k] || []).push(m);
  });
  const tot = {};
  ms.forEach(m => {
    if (m.stage === 'pool' && m.ref) tot[m.ref] = (tot[m.ref] || 0) + 1;
  });
  Object.keys(by)
    .sort()
    .forEach(k => {
      const l = by[k].sort((a, b) => cn(a) - cn(b));
      const use = {};
      l.forEach(m => {
        use[m.ref] = (use[m.ref] || 0) + 1;
      });
      for (let i = 0; i + 1 < l.length; i++) {
        const a = l[i];
        const b = l[i + 1];
        if (a.ref === b.ref || cn(b) - cn(a) !== 1) continue; /* neighbouring courts only */
        const ov = (x, y) => x.start < mEnd(y) && y.start < mEnd(x);
        const free = t =>
          use[t] < cap && !ms.some(x => x !== a && x !== b && [x.home, x.away, x.ref].includes(t) && (ov(x, a) || ov(x, b)));
        const ok = [a.ref, b.ref].filter(free).sort((x, y) => tot[x] - tot[y]);
        if (!ok.length) continue; /* the team that refereed least so far keeps both, if it is free during both */
        i++;
        const keep = ok[0];
        const other = keep === a.ref ? b : a;
        use[other.ref]--;
        tot[other.ref]--;
        other.ref = keep;
        use[keep]++;
        tot[keep]++;
      }
    });
}
/* Matches of one candidate layout: its pool matches, the Swiss rounds and the playoffs (on the division's courts, right after its pools).
 */
function schedFrom(ev, divs, slots, best, base) {
  const occ = slots.map(() => new Set());
  const ms = [];
  const byS = {};
  (best?.placed || []).forEach(x => (byS[x.s] = byS[x.s] || []).push(x));
  Object.keys(byS)
    .map(Number)
    .forEach(s => {
      byS[s].forEach(x => {
        const c = Math.max(0, slots[s].avail.indexOf(x.c));
        occ[s].add(c);
        const d = divs.find(v => v.id === x.div);
        ms.push(
          mkMatch({
            ev: ev.id,
            div: x.div,
            pool: x.pool,
            stage: 'pool',
            home: x.h,
            away: x.a,
            ref: x.ref,
            court: 'Court ' + ((slots[s].avail ? slots[s].avail[c] : c) + 1),
            start: slots[s].t,
            fmt: poolFmt(
              d,
              d.pools.find(q => q.id === x.pool)
            )
          })
        );
      });
    });
  // round numbers inside each pool (display order)
  const rc = {};
  ms.sort((a, b) => a.start - b.start).forEach(m => {
    const k = m.div + m.pool;
    rc[k] = (rc[k] || 0) + 1;
    m.round = rc[k];
  });
  // Swiss pools: reserve every round (round r+1 always after round r), round 1 paired by seed
  divs.forEach(d =>
    d.pools.forEach(p => {
      if (!isSwiss(d, p)) return;
      const n = p.teams.length;
      const R = swissRounds(d, p);
      const per = Math.floor(n / 2);
      let after = -1;
      let inRow = 0;
      for (let r = 1; r <= R; r++) {
        let s = after + 1;
        let placed = 0;
        const used = [];
        if (inRow >= (ev.rules.maxPlay || 2)) {
          s++;
          inRow = 0;
        }
        const pairs = r === 1 ? swissFirst(p.teams) : null;
        while (placed < per && s < slots.length) {
          for (let k = occ[s].size; k < slots[s].courts && placed < per; k++) {
            let c = 0;
            while (occ[s].has(c)) c++;
            occ[s].add(c);
            const pr = pairs ? pairs[placed] : null;
            ms.push(
              mkMatch({
                ev: ev.id,
                div: d.id,
                pool: p.id,
                stage: 'pool',
                swiss: r,
                round: r,
                home: pr ? pr[0] : null,
                away: pr ? pr[1] : null,
                hs: pr ? null : 'SW' + r,
                as: pr ? null : 'SW' + r,
                court: 'Court ' + ((slots[s].avail ? slots[s].avail[c] : c) + 1),
                start: slots[s].t,
                fmt: poolFmt(d, p)
              })
            );
            placed++;
            used.push(s);
          }
          s++;
        }
        after = used.length ? Math.max(...used) : after;
        inRow = new Set(used).size === 1 ? inRow + 1 : 0;
      }
    })
  );
  ev.divCourts = Object.fromEntries(Object.entries(best.divCourts || {}).map(([k, v]) => [k, [...v]]));
  ev.courtNet = best.lastNet || [];
  retimePools(ev, divs, ms);
  if (ev.rules.refPair) pairRefs(ev, ms); /* after the pool times are final (review of 18.87) */
  ms.push(...placePlayoffs(ev, divs, ms, base));
  return ms;
}
/* How good a whole schedule is (lower is better). In order of weight:
   1. when the day ends (each round later = 100), then when each category ends;
   2. category changes on a court (190 each: a change is kept only when it saves two rounds), net height changes;
   3. long breaks, matches without referee, uneven refereeing, courts outside a category's preferred courts. */
/* 18.58 (Rayan: « favorise TOUT LE TEMPS de garder les catégories sur les mêmes terrains »): a category change on a court weighs almost
   two rounds (it was 90, less than one): a mix is kept only when it saves two rounds, and never past closing time (1000 a round). */
const CHG = 190;
function schedScore(ev, divs, slots, cand, ms) {
  const len = (ev.slot || 30) * MIN;
  const dayOf = t => schedDay(ev, t);
  /* after midnight on the last day: still the same day, later */
  const rows = t => {
    const d = dayOf(t);
    return d * 1000 + (t - at(dayTs(ev, d), dayCfg(ev, d).start)) / len;
  };
  const endRow = ms.length ? Math.max(...ms.map(m => rows(mEnd(m)))) : 0;
  const divEnd = divs.reduce((a, d) => {
    const l = ms.filter(m => m.div === d.id);
    return a + (l.length ? Math.max(...l.map(m => rows(mEnd(m)))) : 0);
  }, 0);
  const ch = courtChanges(ev, ms);
  const changes = ch.length;
  const netCh = ch.filter(c => c.net).length;
  const nC = slotCourts(slots);
  const prefOver = divs.reduce((a, d) => {
    const pc = prefOf(d, nC);
    if (!pc.length) return a;
    const set = new Set(pc.map(c => 'Court ' + (c + 1)));
    return a + ms.filter(m => m.div === d.id && !set.has(m.court)).length;
  }, 0);
  const noRef = cand.placed.filter(x => !x.ref).length;
  const PT = {};
  divs.forEach(d => d.pools.forEach(p => (PT[d.id + '/' + p.id] = new Set(p.teams))));
  /* Chris: the referee comes from the pool */
  const outRef = cand.placed.filter(x => x.ref && PT[x.div + '/' + x.pool] && !PT[x.div + '/' + x.pool].has(x.ref)).length;
  /* 18.24: pairs of matches of a pool played in the opposite order of its sequence (in different rounds), for the pools that have one of
     Chris's */
  let seqInv = 0;
  let bigEarly = 0;
  {
    const g = {};
    const all = {};
    cand.placed.forEach(x => {
      if (x.sq) (g[x.pk] = g[x.pk] || []).push(x);
      if (x.si !== undefined) (all[x.pk] = all[x.pk] || []).push(x);
    });
    Object.values(g).forEach(l =>
      l.forEach(a =>
        l.forEach(b => {
          if (a.s < b.s && a.si > b.si) seqInv++;
        })
      )
    );
    Object.values(all).forEach(l => {
      const last = Math.max(...l.filter(x => !x.big).map(x => x.s), -1);
      bigEarly += l.filter(x => x.big && x.s < last).length;
    });
  } /* big matches played before the rest of their pool is over */
  const parts = {
    endRow,
    changes,
    netCh,
    netOut: netOut(ev, ms, m => courtNo(m.court) - 1),
    breaks: poolBreaks(cand.placed, slots),
    noRef,
    outRef,
    prefOver,
    idle: idleCourts(cand.placed, slots, divs),
    seqInv,
    bigEarly
  };
  /* major terms: a round = 100, a category change = 190 (kept only if it saves two rounds), a 3-break run = 45, a match outside the
     preferred courts = 30;
     minor terms together never weigh more than 80 (less than a round): net changes, morning gaps, referees from another pool, when each
     category ends */
  const few = netMode(ev) === 'few';
  const minor = Math.min(
    80,
    (few ? 0 : netCh * 10) + parts.idle * 5 + outRef * 3 + refSpread(cand.placed) * 2 + Math.max(0, cand.wait - 1) * 10
  );
  parts.minor = minor;
  /* 18.4 (Muse): finishing after closing time is what an organizer avoids first: each round past closing weighs 1100 in all (more than 10
     category changes) */
  /* 18.23: counted from the real closing time (it was counted from the end of the last full time slot, so a day that ended a few minutes
     before closing weighed the same as one that ended after) */
  const closeT = at(dayTs(ev, ev.days - 1), dayCfg(ev, ev.days - 1).end);
  const lastEnd = ms.length ? Math.max(...ms.map(mEnd)) : 0;
  parts.overRows = Math.max(0, Math.ceil((lastEnd - closeT) / len - 1e-9));
  /* never as much as a round, a category change or two teams with 3 breaks */
  return {
    parts,
    score:
      parts.netOut * 3000 +
      (few ? netCh * 150 : 0) +
      endRow * 100 +
      changes * CHG +
      parts.breaks * 45 +
      noRef * 500 +
      prefOver * 30 +
      minor +
      divEnd * 8 +
      parts.overRows * 1000 +
      Math.min(80, seqInv * 0.5 + bigEarly * 10)
  };
}
/* Quick estimate of when each category ends: its playoff rounds placed one after the other on the courts left free,
   the categories whose pools end first served first (used to rank the layouts before building them for real). */
function poEstimate(ev, divs, slots, placed) {
  const len = ev.slot || 30;
  const use = {};
  placed.forEach(x => (use[x.s] = (use[x.s] || 0) + 1));
  const free = s => (slots[s] ? slots[s].avail.length : 1) - (use[s] || 0);
  const ends = divs.map(d => {
    const l = placed.filter(x => x.div === d.id).map(x => x.s);
    return l.length ? Math.max(...l) + 1 : 0;
  });
  divs
    .map((d, i) => i)
    .sort((a, b) => ends[a] - ends[b])
    .forEach(i => {
      const d = divs[i];
      let t = ends[i];
      const main = bracketShape(Math.max(0, d.advAll || 0));
      const cons = bracketShape(Math.max(0, d.consAll || 0));
      main.forEach((r, k) => {
        const rows = Math.max(1, Math.ceil(roundMin(d, roundKey(r.left)) / len));
        const m = r.m + (cons[k] ? cons[k].m : 0);
        let done = t;
        for (let j = 0; j < m; j++) {
          let s = t;
          while (s < t + 400 && ![...Array(rows).keys()].every(q => free(s + q) > 0)) s++;
          for (let q = 0; q < rows; q++) use[s + q] = (use[s + q] || 0) + 1;
          done = Math.max(done, s + rows);
        }
        t = done;
      });
      ends[i] = t;
    });
  return ends;
}
/* Polish one layout without changing which category plays on which court and when: inside a category, two matches swap
   their slots (same pool or another pool of the category) when that shortens the longest waits (never 3 matches in a row,
   never a team twice in a round, always a free team of the category to referee, Chris's fixed orders untouched). */
function polish(ev, slots, r, R, divs) {
  const mp = ev.rules.maxPlay || 2;
  const by = {};
  r.placed.forEach(x => (by[x.div] = by[x.div] || []).push(x));
  Object.entries(by).forEach(([did, L0]) => {
    const L = L0.filter(x => !(r.ordKeys && r.ordKeys.has(x.pk)));
    if (L.length < 3) return;
    const nT = (divs.find(d => d.id === did) || { teams: [] }).teams.length;
    /* The cost is a sum per team (long waits, too many in a row) plus a sum per round, and a swap moves two matches between two rounds:
       only the teams of those two matches and the rules of their pools are worked out again (it was the whole category at every swap,
       the slowest part of a build, map §7). */
    const byPk = {};
    const byT = {};
    for (const x of L0) {
      (byPk[x.pk] = byPk[x.pk] || []).push(x);
      for (const t of [x.h, x.a]) (byT[t] = byT[t] || []).push(x);
    }
    const poolBad = pk => {
      const l = byPk[pk];
      let endS = Infinity;
      for (const x of l) if (x.tl) endS = Math.min(endS, x.s);
      for (const x of l) if (!x.tl && x.s > endS) return true; /* 18.24: the big matches stay at the end of their pool */
      const w = l.filter(x => x.sw).sort((a, b) => a.s - b.s);
      let mx = -1;
      let cur = -1;
      let curS = -1; /* and a pool that follows a sequence stays close to its order */
      for (const x of w) {
        if (x.s !== curS) {
          mx = Math.max(mx, cur);
          curS = x.s;
          cur = -1;
        }
        if (x.si < mx - (x.tl ? 0 : x.sw)) return true;
        cur = Math.max(cur, x.si);
      }
      return false;
    };
    const teamCost = t => {
      const l = byT[t].map(x => x.s).sort((a, b) => a - b);
      let c = 0;
      let run = 1;
      for (let i = 1; i < l.length; i++) {
        if (l[i] === l[i - 1]) return Infinity; /* twice in one round */
        if (slots[l[i]].day !== slots[l[i - 1]].day) {
          run = 1;
          continue;
        }
        const g = l[i] - l[i - 1] - 1;
        if (g === 0) {
          if (++run > mp) c += 1000;
        } else {
          run = 1;
          if (g >= 3) c += 20 * (g - 2) * (g - 2);
        }
      }
      return c;
    };
    const rowN = {};
    const tc = {};
    for (const x of L0) rowN[x.s] = (rowN[x.s] || 0) + 1;
    let cur = Object.keys(byPk).some(poolBad) ? Infinity : 0;
    for (const s in rowN) if (nT - 2 * rowN[s] < rowN[s]) cur += 500; /* a round where the category has too few free teams to referee */
    for (const t in byT) {
      tc[t] = teamCost(t);
      cur += tc[t];
    }
    if (!cur || cur === Infinity) return;
    const sw = (a, b) => {
      [a.s, b.s] = [b.s, a.s];
      [a.c, b.c] = [b.c, a.c];
    };
    for (let it = 0; it < 80 * L.length && cur > 0; it++) {
      const a = L[Math.floor(R() * L.length)];
      const b = L[Math.floor(R() * L.length)];
      if (a === b || a.s === b.s) continue;
      if (tooEarly(a.h, slots[b.s].t) || tooEarly(a.a, slots[b.s].t) || tooEarly(b.h, slots[a.s].t) || tooEarly(b.a, slots[a.s].t))
        continue;
      sw(a, b);
      const nc = {};
      let v = poolBad(a.pk) || (b.pk !== a.pk && poolBad(b.pk)) ? Infinity : cur;
      if (v !== Infinity)
        for (const t of new Set([a.h, a.a, b.h, b.a])) {
          nc[t] = teamCost(t);
          v += nc[t] - tc[t];
        }
      if (v <= cur) {
        cur = v;
        Object.assign(tc, nc);
      } else sw(a, b);
    }
  });
}
/* matches that cannot have a referee of their category: in a round, a category needs one free team per match */
function refShort(placed, divs) {
  const n = {};
  placed.forEach(x => {
    const k = x.div + ':' + x.s;
    n[k] = (n[k] || 0) + 1;
  });
  let short = 0;
  const size = {};
  divs.forEach(d => (size[d.id] = d.teams.length));
  Object.entries(n).forEach(([k, m]) => {
    const free = size[k.split(':')[0]] - 2 * m;
    if (free < m) short += m - Math.max(0, free);
  });
  return short;
}
/* where a court goes from one category to another during a day (pools and playoffs), and whether the net height changes with it;
   list: a candidate schedule not yet in S.matches. The one definition read by the report, schedScore and objective (map.md 3.10). */
function courtChanges(ev, list) {
  const seq = {};
  const out = [];
  const net = {};
  ev.divs.forEach(d => {
    net[d.id] = netOf(d);
  });
  /* after midnight on the last day: still that day (as the score counts it) */
  (list || S.matches.filter(m => m.ev === ev.id))
    .slice()
    .sort((a, b) => a.start - b.start)
    .forEach(m => {
      const k = schedDay(ev, m.start) + ':' + m.court;
      (seq[k] = seq[k] || []).push(m);
    });
  Object.values(seq).forEach(l => {
    for (let i = 1; i < l.length; i++)
      if (l[i].div !== l[i - 1].div)
        out.push({ court: l[i].court, from: l[i - 1].div, to: l[i].div, at: l[i].start, net: net[l[i].div] !== net[l[i - 1].div] });
  });
  return out.sort((a, b) => a.at - b.at || a.court.localeCompare(b.court, undefined, { numeric: true }));
}
/* teams with 3 time slots or more in a row without playing (refereeing counts as a break), in a layout */
function breakTeams(placed, slots) {
  const P = {};
  placed.forEach(x => [x.h, x.a].forEach(t => (P[t] = P[t] || []).push(x.s)));
  let n = 0;
  Object.values(P).forEach(l => {
    l.sort((a, b) => a - b);
    for (let i = 1; i < l.length; i++)
      if (slots[l[i]].day === slots[l[i - 1]].day && l[i] - l[i - 1] - 1 >= 3) {
        n++;
        break;
      }
  });
  return n;
}
/* pick: the signature of another option shown to the organizer ("Choices made"): rebuilds with the same draw and keeps that option */
function buildEvent(ev, seedNum, pick) {
  syncDays(ev);
  /* test harness only: each full candidate with its schedScore and its objective vector (clean-up step 3) */
  const DBG = window.SCHED_DEBUG ? (window.SCHED_DEBUG = { full: [], keys: objKeys(ev) }) : null;
  buildEvent0(ev, seedNum, DBG, pick);
  /* 18.39: a category that has pools with longer matches is then placed again on its own, the others frozen, and kept when it ends
     sooner (on Chris's tournament, a pool at 60 min among pools at 45: pools end at 16:45 instead of 17:30) */
  {
    const slot = ev.slot || 30;
    ev.divs.forEach(d => {
      if (!S.matches.some(m => m.ev === ev.id && m.div === d.id && m.stage === 'pool' && (m.dur || slot) > slot)) return;
      const p = relayPlan(ev, d);
      if (p && !p.anyPlayed && p.end < p.endWas - MIN && p.poolEnd <= p.poolEndWas) relayApply(ev, d);
    });
  }
  if (ev.report) {
    ev.report.delays = null;
    ev.report.delayState = null;
  }
}
/* One way to try something without leaving a trace: the capacity trial (capProbe), a later start (probeStart), a fit lever (probeWith),
   the preview of a rebuild (schedPreview), the referee advice (refMissing), a category redone (relayPlan), a pool in 3 sets (absent3Plan).
   run() may build and change anything; then S.matches and S.events come back as they were, and so does o.ev: the fields a build writes
   on it (BUILT), or all of it (o.deep, for a trial that changes the teams, pools or rules too). o.events: what the generator sees
   meanwhile (a scratch copy added or swapped in); o.mutate(): a change for the trial only, returning its undo; o.keep(result): true
   keeps what run() did (absent3Plan when it is applied). */
const BUILT = ['report', 'divCourts', 'courtNet', 'schedSig', 'schedStale', 'poStale', 'builtAt'];
function simulate(o, run) {
  const ev = o.ev;
  const keepM = o.deep ? JSON.stringify(S.matches) : S.matches;
  const keepE = S.events;
  const keepEv = ev && (o.deep ? JSON.stringify(ev) : Object.fromEntries(BUILT.map(k => [k, ev[k]])));
  const undo = o.mutate ? o.mutate() : null;
  let kept = false;
  if (o.events) S.events = o.events;
  try {
    const out = run();
    kept = !!(o.keep && o.keep(out));
    return out;
  } finally {
    if (undo) undo();
    if (!kept) {
      S.matches = o.deep ? JSON.parse(keepM) : keepM;
      S.events = keepE;
      if (ev && o.deep) {
        const x = JSON.parse(keepEv);
        Object.keys(ev).forEach(k => {
          if (!(k in x)) delete ev[k];
        });
        Object.assign(ev, x);
      } else if (ev) Object.assign(ev, keepEv);
    }
  }
}
const strSeed = t => {
  let h = 5381;
  for (let i = 0; i < t.length; i++) h = ((h * 33) ^ t.charCodeAt(i)) >>> 0;
  return h % 100000;
};
function buildEvent0(ev, seedNum, DBG, pick, lite) {
  /* lite: a quicker search, to try other start times */
  const keep = S.matches.filter(m => m.ev !== ev.id);
  S.matches = keep;
  const divs = ev.divs.filter(d => d.teams.length >= 2);
  ev.divs.forEach(d => {
    if (d.teams.length < 2) d.pools = [];
  });
  divs.forEach(d => {
    if (!poolsMatch(d)) makePools(d);
  });
  const memo = [TE_MEMO, PM_MEMO];
  TE_MEMO = new Map();
  PM_MEMO = new WeakMap();
  try {
    const slots = slotsOf(ev);
    const base = seedNum ?? strSeed(sig(ev)); /* the same tournament and settings always give the same schedule */
    /* candidates: the court-per-pool layout (a few referee draws, both placement orders) and the column layouts */
    const cands = [];
    for (let i = 0; i < (lite ? 2 : 8); i++) cands.push(packPools(ev, divs, slots, rng(base * 7919 + i), i % 2 === 1));
    const want = divs.reduce(
      (a, d) => a + d.pools.filter(p => !isSwiss(d, p) && p.teams.length >= 2).reduce((b, p) => b + poolMatches(d, p).length, 0),
      0
    );
    const pickOrders = (pool, T, k) =>
      pool
        .map(order => {
          let q = Infinity;
          for (const dir of pool.length > 24 ? [0] : [0, 1])
            for (const fill of divs.length > 1 ? ['div', 'all'] : ['div']) {
              const r = packTape(ev, divs, slots, rng(7919 + 50), { order, T, dir, big: false, fill, w: 1, pair: false, oi: -1, dT: 0 });
              if (r.placed.length < want) continue;
              qOf(r);
              q = Math.min(q, r.q);
            }
          return { order, q };
        }) /* fixed draw: the orders tried never depend on luck */
        .sort((a, b) => a.q - b.q)
        .slice(0, lite ? 2 : k)
        .map(x => x.order);
    const tA = performance.now();
    /* lite: one layout in three */
    tapeOptions(ev, divs, slots, pickOrders).forEach((o, i) => {
      if ((!lite || i % 3 === 0) && !netAllow(ev)) cands.push(packTape(ev, divs, slots, rng(base * 7919 + 100 + i), o));
    });
    /* 18.58 (Rayan: « favorise TOUT LE TEMPS de garder les catégories sur les mêmes terrains »). With no preferred courts, the layouts
       above
     never tried giving each category its own block of courts, so a schedule with categories mixed on the last courts was kept even when
     a clean one ends at the same time (as with preferred courts). The same layouts are now also tried with an automatic split; the
     ranking then keeps the clean one unless mixing saves a whole round. */
    {
      const split = autoSplit(ev, divs, slots);
      if (split) {
        const had = divs.map(d => d.prefCourts);
        divs.forEach((d, i) => {
          d.prefCourts = split[i];
        });
        const pref = {};
        divs.forEach((d, i) => {
          pref[d.id] = split[i];
        });
        try {
          tapeOptions(ev, divs, slots, pickOrders).forEach((o, i) => {
            if (lite && i % 3) return;
            cands.push(packTape(ev, divs, slots, rng(base * 7919 + 300 + i), Object.assign({}, o, { pref })));
          });
        } finally {
          divs.forEach((d, i) => {
            if (had[i] === undefined) delete d.prefCourts;
            else d.prefCourts = had[i];
          });
        }
      }
    }
    /* quick ranking on the pool phase (when each category could end: pools + one round per playoff round), then full schedules for the best
       ones */
    function qOf(r) {
      const endD = poEstimate(ev, divs, slots, r.placed);
      const seq = {};
      r.placed
        .slice()
        .sort((a, b) => a.s - b.s)
        .forEach(x => {
          const k = slots[x.s].day + ':' + x.c;
          (seq[k] = seq[k] || []).push(x.div);
        });
      let ch = 0;
      Object.values(seq).forEach(l => {
        for (let i = 1; i < l.length; i++) if (l[i] !== l[i - 1]) ch++;
      });
      if (DBG)
        r.qp = {
          end: Math.max(0, ...endD),
          idle: idleCourts(r.placed, slots, divs),
          ch,
          br: poolBreaks(r.placed, slots),
          noRef: r.placed.filter(x => !x.ref).length,
          wait: r.wait
        };
      const ovS = slots.findIndex(x => x.over);
      r.q =
        netOut(ev, r.placed, x => x.c) * 3000 +
        (ovS >= 0 ? Math.max(0, Math.max(0, ...endD) - ovS) * 1000 : 0) +
        Math.max(0, ...endD) * 100 +
        endD.reduce((a, x) => a + x, 0) * 8 +
        ch * CHG +
        poolBreaks(r.placed, slots) * 45 +
        (r.refs ? refShort(r.placed, divs) : r.placed.filter(x => !x.ref).length) * 500 +
        Math.min(80, idleCourts(r.placed, slots, divs) * 5 + Math.max(0, r.wait - 1) * 10);
    }
    /* a layout that leaves a pool match out is never kept (Chris: no match forgotten) */
    for (let i = cands.length - 1; i >= 0; i--) if (cands[i].placed.length < want && cands.length > 1) cands.splice(i, 1);
    /* 18.23: the layouts where a category ends early are ranked apart (the quick ranking cannot see their playoffs): the usual ones are
       built exactly as before */
    let priC = [];
    for (let i = cands.length - 1; i >= 0; i--)
      if (cands[i].tape && cands[i].tape.pri && cands.length > 1) priC.unshift(cands.splice(i, 1)[0]);
    cands.forEach(qOf);
    priC.forEach(qOf);
    {
      const seenP = new Set();
      const keyP = r =>
        r.placed
          .map(x => x.s + '.' + x.c + '.' + x.h + '.' + x.a)
          .sort()
          .join('|');
      for (let i = cands.length - 1; i >= 0; i--) {
        const k = keyP(cands[i]); /* the same layout reached twice: keep one */
        if (seenP.has(k)) cands.splice(i, 1);
        else seenP.add(k);
      }
      priC = priC
        .filter(r => {
          const k = keyP(r);
          if (seenP.has(k)) return false;
          seenP.add(k);
          return true;
        })
        .sort((a, b) => a.q - b.q)
        .slice(0, lite ? 2 : 6);
    }
    cands.sort((a, b) => a.q - b.q);
    /* polish the most promising layouts (fewer long breaks), then rank them again */
    const RP = rng(base * 13 + 3);
    cands.slice(0, lite ? 4 : 10).forEach(r => {
      if (r.tape) {
        polish(ev, slots, r, RP, divs);
        qOf(r);
      }
    });
    cands.sort((a, b) => a.q - b.q);
    {
      const RQ = rng(base * 13 + 4);
      priC.forEach(r => {
        polish(ev, slots, r, RQ, divs);
        qOf(r);
      });
    }
    if (DBG) (DBG.tCands = performance.now() - tA), (DBG.n = cands.length);
    if (DBG)
      DBG.rect = cands
        .filter(r => r.tape && (r.tape.rect || r.tape.pair))
        .slice(0, 6)
        .map(r => ({
          q: r.q,
          qp: r.qp,
          rank: cands.indexOf(r),
          o: JSON.stringify(Object.assign({}, r.tape, { order: r.tape.order.join('') }))
        }));
    if (DBG)
      DBG.greedy = cands
        .filter(r => r.tape && !r.tape.T)
        .map(r => ({
          q: r.q,
          qp: r.qp,
          rank: cands.indexOf(r),
          o: JSON.stringify(r.tape).slice(0, 90),
          last: Math.max(...r.placed.map(x => x.s))
        }));
    let best = null;
    const full = [];
    const sigOf = r =>
      (r.tape ? JSON.stringify(Object.assign({}, r.tape, { order: r.tape.order.join('') })) : 'pools') +
      '|' +
      Math.round(r.q) +
      '|' +
      full.length;
    const tryFull = (r, pb = base) => {
      if (r.refs) r.refs();
      const ms = schedFrom(ev, divs, slots, r, pb);
      const e = schedScore(ev, divs, slots, r, ms);
      e.m = {
        end: ms.length ? Math.max(...ms.map(mEnd)) : 0,
        changes: e.parts.changes,
        teams3: breakTeams(r.placed, slots),
        noRef: e.parts.noRef,
        prefOver: e.parts.prefOver
      };
      const f = { r, e, pb, sig: sigOf(r) + (pb !== base ? '|p' + pb : '') };
      full.push(f);
      if (DBG)
        DBG.full.push({
          tape: r.tape ? JSON.stringify(Object.assign({}, r.tape, { order: r.tape.order.join('') })) : 'pools',
          q: r.q,
          score: e.score,
          parts: e.parts,
          v: objective(ev, ms)
        });
      if (!best || e.score < best.e.score) best = f;
    };
    cands.slice(0, lite ? 4 : 14).forEach(r => tryFull(r));
    priC.forEach(r => tryFull(r));
    /* 18.24: the same layouts with the pools following Chris's sequences (when a pool has one) */
    if (divs.some(d => d.pools.some(p => p.teams.length > 4 && !isSwiss(d, p) && !poolSpec(d, p).seq))) {
      const RS = rng(base * 13 + 6);
      cands
        .slice(0, lite ? 4 : 14)
        .concat(priC)
        .filter(r => r.tape && !r.tape.rect)
        .forEach((r, i) => {
          const t = packTape(ev, divs, slots, rng(base * 7919 + 9000 + i), Object.assign({}, r.tape, { soft: true }));
          if (t.placed.length < want) return;
          polish(ev, slots, t, RS, divs);
          qOf(t);
          tryFull(t);
        });
    }
    if (DBG)
      DBG.c = cands.slice(0, 14).map(r => ({
        q: r.q,
        qp: r.qp,
        tape: r.tape && { order: r.tape.order.join(''), T: r.tape.T, dir: r.tape.dir, big: r.tape.big, fill: r.tape.fill },
        last: Math.max(...r.placed.map(x => x.s))
      }));
    /* the former layout always stays in the running (its 3 best draws: the quick ranking can misjudge it) */
    if (!lite)
      cands
        .filter(r => !r.tape)
        .slice(0, 3)
        .forEach(r => {
          if (!cands.slice(0, 14).includes(r)) tryFull(r, base);
        });
    /* the 3 best complete schedules again with other referee draws and touch-ups, kept only if better: the result depends much less on luck
     */
    if (!lite) {
      const seenO = new Set();
      const big = want > 150;
      let n = 0;
      let poolsDone = false;
      /* big tournaments: a little less, to stay quick */ for (const f of full.slice().sort((a, b) => a.e.score - b.e.score)) {
        if (!f.r.tape) {
          if (poolsDone) continue;
          poolsDone = true; /* the court-per-pool layout: more referee draws, the best few built for real */
          const more = [];
          for (let j = 0; j < (big ? 8 : 16); j++) {
            const r = packPools(ev, divs, slots, rng(base * 7919 + 7000 + j * 31), j % 2 === 1);
            if (r.placed.length < want) continue;
            qOf(r);
            more.push(r);
          }
          more
            .sort((a, b) => a.q - b.q)
            .slice(0, want < 200 ? 16 : 4)
            .forEach(r => tryFull(r));
          for (let j = 1; j <= (big ? 4 : 8); j++) tryFull(f.r, base + j * 101); /* and other playoff referee draws */
          continue;
        }
        const k = JSON.stringify(f.r.tape);
        if (seenO.has(k)) continue;
        seenO.add(k);
        if (++n > (big ? 3 : 5)) break;
        for (let j = 1; j <= (big ? 2 : 4); j++) {
          const r = packTape(ev, divs, slots, rng(base * 7919 + 5000 + n * 97 + j * 13), f.r.tape);
          if (r.placed.length < want) continue;
          polish(ev, slots, r, rng(base * 13 + 3 + j * 7), divs);
          qOf(r);
          tryFull(r);
        }
        for (let j = 1; j <= (big ? 4 : 8); j++) tryFull(f.r, base + j * 101);
      }
      /* 18.4: the court-per-pool layout always gets its own draws, even when 5 column layouts rank before it (a lucky draw can end sooner)
       */
      if (!poolsDone && full.some(f => !f.r.tape)) {
        const more = [];
        for (let j = 0; j < 8; j++) {
          const r = packPools(ev, divs, slots, rng(base * 7919 + 7000 + j * 31), j % 2 === 1);
          if (r.placed.length < want) continue;
          qOf(r);
          more.push(r);
        }
        more
          .sort((a, b) => a.q - b.q)
          .slice(0, 4)
          .forEach(r => tryFull(r));
      }
    }
    const rec = best;
    let picked = false;
    if (pick) {
      const f = full.find(x => x.sig === pick);
      if (f && f !== best) {
        best = f;
        picked = true;
      }
    }
    /* the other options, for the organizer: for each compromise of the kept schedule, the best schedule tried without it (or with less of
       it) */
    const me = best.e.m;
    const alts = [];
    const lenMs = (ev.slot || 30) * MIN;
    const closeT = at(dayTs(ev, ev.days - 1), dayCfg(ev, ev.days - 1).end);
    /* an organizer would not take an option that ends much later or after closing time */
    const sane = m => m.end <= me.end + 2 * lenMs && (m.end <= closeT || m.end <= me.end);
    [
      ['end', m => m.end],
      ['teams3', m => m.teams3],
      ['changes', m => m.changes],
      ['noRef', m => m.noRef],
      ['prefOver', m => m.prefOver]
    ].forEach(([k, f]) => {
      const l = full.filter(x => f(x.e.m) < f(me) && sane(x.e.m)).sort((a, b) => a.e.score - b.e.score);
      if (l.length) alts.push({ kind: k, sig: l[0].sig, m: l[0].e.m, rec: l[0] === rec });
    });
    if (picked && !alts.some(a => a.rec)) alts.push({ kind: 'rec', sig: rec.sig, m: rec.e.m, rec: true });
    const ms = schedFrom(ev, divs, slots, best.r, best.pb);
    if (DBG) DBG.best = { q: best.r.q, e: best.e };
    S.matches.push(...ms);
    ev.schedSig = sig(ev);
    ev.schedStale = false;
    ev.poStale = false;
    ev.builtAt = Date.now();
    ev.report = {
      over: false,
      base,
      pb: best.pb,
      picked,
      me,
      alts,
      slot: ev.slot || 30,
      layout: best.r.tape ? 'tape' : 'pools',
      pri: best.r.tape && best.r.tape.pri ? divs.filter((d, i) => best.r.tape.pri[i] > 0).map(d => d.id) : [],
      parts: best.e.parts,
      opt: best.r.tape
        ? { T: best.r.tape.T, dir: best.r.tape.dir, big: best.r.tape.big, fill: best.r.tape.fill, w: best.r.tape.w, oi: best.r.tape.oi }
        : null
    };
  } finally {
    [TE_MEMO, PM_MEMO] = memo;
  }
}
/* Chris: suggest starting a category later (at most 2 h 30 after the gym opens) when that removes a compromise without ending
   later. Searched in the background after the schedule is built: each try rebuilds with the same draw, then puts everything back,
   so the numbers shown are exactly what the organizer gets by tapping "Apply". */
const DELAY_MAX = 150;
const hmMin = s => +s.slice(0, 2) * 60 + +s.slice(3, 5);
const minHm = m => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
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
  if (!me.teams3 && !me.changes && !me.noRef && !me.prefOver && !r.over) return []; /* 18.25: also when the day ends after closing time */
  const open = hmMin(dayCfg(ev, 0).start);
  const len = ev.slot || 30;
  const inv = new Set();
  const lim = open < 12 * 60 ? 12 * 60 : open + DELAY_MAX; /* 18.24 (Chris, 4 Dec.: "noon at most") */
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
  return out.slice(0, 12);
}
let delayRun = null; /* the search running now (a 'busy' state saved in a report is only shown while it really runs) */
function findDelays(ev, onDone) {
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
  const len = (ev.slot || 30) * MIN;
  const res = [];
  delayRun = { id: ev.id, stamp };
  const gain = (m, k) =>
    ((me.end - m.end) / len) * 100 +
    (me.changes - m.changes) * CHG +
    (me.teams3 - m.teams3) * 60 +
    (me.noRef - m.noRef) * 500 +
    (me.prefOver - m.prefOver) * 30 -
    k * 10;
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
        findDelays(cur, typeof delayRefresh === 'function' ? delayRefresh(cur) : null);
      return;
    }
    if (phase === 'lite') {
      const t = tries[i++];
      const d = ev.divs.find(x => x.id === t.div);
      const m = d && probeStart(ev, d, t.to, true);
      if (ok(m) && gain(m, t.k) >= 50) res.push(Object.assign({}, t, { g: gain(m, t.k) }));
      if (i >= tries.length) {
        phase = 'full';
        i = 0;
        const seen = new Set();
        top = res
          .sort((a, b) => b.g - a.g)
          .filter(x => !seen.has(x.div) && seen.add(x.div))
          .slice(0, 3);
      }
    } else {
      const t = top[i++];
      const d = t && ev.divs.find(x => x.id === t.div);
      const m = d && probeStart(ev, d, t.to, false);
      if (ok(m) && gain(m, t.k) >= 50) r.delays.push({ div: t.div, from: t.from, to: t.to, m, g: gain(m, t.k) });
    }
    if (phase === 'full' && i >= top.length) {
      r.delays = r.delays.sort((a, b) => b.g - a.g).slice(0, 2);
      r.delayState = 'done';
      delayRun = null;
      if (onDone) onDone();
      return;
    }
    setTimeout(step, 0);
  };
  setTimeout(step, 0);
}
/* Length of a match. Pool matches use the tournament's time per match; playoff matches have their own length per round
   (Chris: best of 3 = 1 h, 1 set to 25 = 25 min), editable in the playoff settings. */
const mLen = m => ((m && m.dur) || evById(m.ev)?.slot || 30) * MIN;
const mEnd = m => m.start + mLen(m);
const overlap = (a, b) => a.start < mEnd(b) && b.start < mEnd(a);
function fmtMinutes(fk) {
  const f = F(fk);
  if (f.fixed) return Math.max(10, Math.round(f.to.reduce((a, x) => a + x, 0) / 5) * 5);
  if (f.bestOf === 1) return Math.max(10, Math.round(f.to[0] / 5) * 5);
  return Math.max(20, Math.round((f.to[0] * (f.bestOf === 3 ? 2.4 : 4)) / 5) * 5);
}
const rKey = (stage, label) => (stage === 'cons' ? 'cons' : label === 'B' ? 'f' : roundKey(leftOf(label)));
/* 18.33: a playoff round lasts, in this order: the length typed for that round of that category; the tournament's length for a
   best of 3 (ev.b3Min, 0 or absent = by the format, as before 18.33); else the length of its format. */
const DIV_EV = new WeakMap();
const evOfDiv = d => {
  let e = DIV_EV.get(d);
  if (!e || e.divs.indexOf(d) < 0 || S.events.indexOf(e) < 0) {
    e = S.events.find(x => x.divs.indexOf(d) >= 0);
    if (e) DIV_EV.set(d, e);
  }
  return e;
};
const isB3 = fk => {
  const f = F(fk);
  return !!f && !f.fixed && f.bestOf === 3;
};
const b3Of = ev => +(ev && ev.b3Min) || 0;
const roundMin = (d, k) => {
  const fk = (d.rfmt || {})[k] || (d.rfmt || {}).f || d.fmt;
  return clamp(+(d.rdur || {})[k] || (isB3(fk) && b3Of(evOfDiv(d))) || fmtMinutes(fk), 5, 240);
};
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
/* Playoffs are placed after each division's last pool match, on the division's courts first (same net height next),
   one after the other in real time with the length of each round. They can be rebuilt alone: the pool matches never move. */
function placePlayoffs(ev, divs, poolMs, base) {
  const nC = evCourts(ev);
  const dayOpen = d => at(dayTs(ev, d), dayCfg(ev, d).start);
  const dayClose = d => at(dayTs(ev, d), dayCfg(ev, d).end);
  const onC = Array.from({ length: nC }, (_, c) => poolMs.filter(m => m.court === 'Court ' + (c + 1)).sort((a, b) => mEnd(a) - mEnd(b)));
  const free0 = onC.map(l => (l.length ? mEnd(l[l.length - 1]) : dayOpen(0)));
  const lastOn = onC.map(l => (l.length ? l[l.length - 1].div : null));
  /* 18.23: a category keeps for its playoffs the courts it asked for and the courts where it plays the last pool match */
  const jobs = divs.map((d, i) => {
    const pm = poolMs.filter(m => m.div === d.id);
    let t0 = pm.length ? Math.max(...pm.map(mEnd)) : dayOpen(0);
    if (ev.poDay > 0 && ev.poDay < ev.days) t0 = Math.max(t0, dayOpen(ev.poDay));
    const main = mkBracket(ev, d, 'main', poSeeds(d, 'main'));
    const cs = (d.consAll || 0) > 1 ? poSeeds(d, 'cons') : [];
    const cons = cs.length >= 2 ? mkBracket(ev, d, 'cons', cs) : [];
    const queue = [...main, ...cons].sort((a, b) => a.round - b.round || (a.stage === 'main' ? -1 : 1));
    queue.forEach(m => {
      m.dur = roundMin(d, rKey(m.stage, m.label));
    });
    const asked = new Set(divs.filter(o => o.id !== d.id).flatMap(o => prefOf(o, nC)));
    return {
      d,
      i,
      t0,
      queue,
      home: new Set([...prefOf(d, nC), ...lastOn.map((x, c) => (x === d.id && !asked.has(c) ? c : -1)).filter(c => c >= 0)])
    };
  });
  /* the categories are served in the order their pools end; the list order and the reverse are tried too, the day that ends first is kept
     (then the categories that end first, then the fewest matches away from their own courts) */
  const sigO = o => o.map(j => j.i).join(',');
  const orders = [
    jobs.slice().sort((a, b) => a.t0 - b.t0 || a.i - b.i),
    jobs.slice(),
    jobs.slice().sort((a, b) => b.t0 - a.t0 || a.i - b.i)
  ].filter((o, k, l) => l.findIndex(x => sigO(x) === sigO(o)) === k);
  const memo = new Map();
  const play = (order, hold) => {
    const free = free0.slice();
    const cn = (ev.courtNet || []).slice();
    jobs.forEach(j =>
      j.queue.forEach(m => {
        delete m.start;
        delete m.court;
        m.refSpec = null;
        m.refCoi = false;
      })
    );
    order.forEach((j, k) => {
      const claimed = new Set();
      if (hold) order.slice(k + 1).forEach(o => o.home.forEach(c => claimed.add(c)));
      placeBracket(ev, j.d, j.queue, { free, cn, t0: j.t0, nC, dayOpen, dayClose, claimed, home: j.home, memo }, rng(base + 17));
    });
    const ends = jobs.map(j => Math.max(j.t0, ...j.queue.filter(m => m.start).map(mEnd)));
    return {
      order,
      cn,
      keep: jobs.flatMap(j => j.queue.map(m => [m, m.start, m.court, m.refSpec, m.refCoi])),
      score: [
        jobs.reduce((a, j) => a + j.queue.filter(m => !m.start).length, 0),
        jobs.reduce((a, j) => a + j.queue.filter(m => m.start && !m.refSpec).length, 0),
        Math.max(0, ...ends),
        ends.reduce((a, x) => a + x, 0),
        jobs.reduce((a, j) => a + j.queue.filter(m => m.start && !j.home.has(courtNo(m.court) - 1)).length, 0)
      ]
    };
  };
  const less = (x, y) => {
    for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return x[i] < y[i];
    return false;
  };
  /* Chris (13 Dec., « pas capable d'utiliser les terrains disponibles »): keeping the courts of a category whose playoffs come later left
     free courts empty while a quarter-final waited a whole time slot. Each order is also tried without holding those courts; the
     score keeps whichever ends the day (then the categories) sooner. */
  let best = null;
  orders.forEach(o =>
    [true, false].forEach(hold => {
      const r = play(o, hold);
      if (!best || less(r.score, best.score)) best = r;
    })
  );
  /* the matches hold the times of the order kept */
  best.keep.forEach(([m, st, court, ref, coi]) => {
    if (st) {
      m.start = st;
      m.court = court;
    } else {
      delete m.start;
      delete m.court;
    }
    m.refSpec = ref;
    m.refCoi = coi;
  });
  const out = jobs.flatMap(j => j.queue);
  const ms = poolMs.concat(out);
  ev.courtNet = best.cn;
  // number the matches of each round in the order they are played (QF 1 first), so the schedule reads in order
  const grp = {};
  ms.filter(m => m.stage !== 'pool' && /^(QF|SF)\d+$|^R\d+-\d+$/.test(m.label || '')).forEach(m =>
    (grp[m.div + m.stage + m.round] = grp[m.div + m.stage + m.round] || []).push(m)
  );
  Object.values(grp).forEach(g => {
    g.sort((a, b) => a.start - b.start || courtNo(a.court) - courtNo(b.court));
    g.forEach((m, i) => {
      m.label = m.label.replace(/\d+$/, String(i + 1));
    });
  });
  return out;
}
function rebuildPlayoffs(ev) {
  syncDays(ev);
  const poolMs = S.matches.filter(m => m.ev === ev.id && m.stage === 'pool');
  S.matches = S.matches.filter(m => !(m.ev === ev.id && m.stage !== 'pool'));
  const divs = ev.divs.filter(d => d.teams.length >= 2);
  /* same draw as the schedule: same result every time */
  const po = placePlayoffs(ev, divs, poolMs, (ev.report && ev.report.pb) ?? strSeed(sig(ev)));
  S.matches.push(...po);
  ev.poStale = false;
  ev.schedSig = sig(ev);
  ev.report = Object.assign(ev.report || {}, { over: !!overHours(ev) });
}
/* Who can referee a bracket match: one token per team-to-be (seed, pool rank that is out, winner/loser of a match). */
function bracketTokens(div, queue, t0) {
  const tok = new Map();
  const mk = () => ({ ready: t0, busy: 0, refs: 0 });
  if (div.poMode === 'overall') div.teams.forEach((_, i) => tok.set('#' + (i + 1), mk()));
  else {
    /* a pool rank that goes to a bracket is the same team as one of the '@' seeds: only the ranks that are out can referee by name */
    const { qm, qc } = poQuotas(div);
    div.pools.forEach((p, pi) =>
      p.teams.forEach((_, i) => {
        if (i + 1 > (qm[pi] || 0) + (qc[pi] || 0)) tok.set(p.id + (i + 1), mk());
      })
    );
  }
  queue.forEach(m =>
    [m.hs, m.as].forEach(sp => {
      if (sp && sp[0] === '@' && !tok.has(sp)) tok.set(sp, mk());
    })
  );
  /* seeds with a bye: they referee round 1 */
  const byeSeeds = new Set(
    queue
      .filter(m => m.round > 1)
      .flatMap(m => [m.hs, m.as])
      .filter(sp => sp && !/^[WL]:/.test(sp))
  );
  /* the team that waits for the winner of a match should not referee it (it would referee the match that picks its next opponent) */
  const nextOpp = {};
  queue.forEach(n =>
    [
      [n.hs, n.as],
      [n.as, n.hs]
    ].forEach(([x, o]) => {
      if (/^W:/.test(x || '')) nextOpp[x.slice(2)] = o;
    })
  );
  return { tok, byeSeeds, nextOpp };
}
function pickBracketRef(K, m, st, end, R) {
  const { tok, byeSeeds, nextOpp } = K;
  let ref = null;
  let bs = -Infinity;
  tok.forEach((v, k) => {
    if (k === m.hs || k === m.as || v.ready > st || v.busy > st || (K.skip && K.skip.has(k))) return;
    /* K.wait: its own match of the round would wait for it */
    const sc =
      (nextOpp[m.id] === k ? -80 : 0) +
      R() * 2 -
      v.refs * 10 +
      (k.startsWith('L:') ? 30 : 0) +
      (m.round === 1 && byeSeeds.has(k) ? 50 : 0) -
      (K.wait && K.wait.has(k) ? 45 : 0);
    if (sc > bs) {
      bs = sc;
      ref = k;
    }
  });
  m.refSpec = ref;
  m.refCoi = !!ref && nextOpp[m.id] === ref;
  if (ref) {
    const v = tok.get(ref);
    v.refs++;
    v.busy = Math.max(v.busy, end);
  }
  tok.delete(m.hs);
  tok.delete(m.as);
  tok.set('W:' + m.id, { ready: end, busy: 0, refs: 0 });
  tok.set('L:' + m.id, { ready: end, busy: 0, refs: 0 });
}
/* Referees for a bracket whose matches already have their times (redrawn in place). */
function refBracketFixed(div, queue, R) {
  const q = queue.slice().sort((a, b) => a.start - b.start || courtNo(a.court) - courtNo(b.court));
  const K = bracketTokens(div, q, -Infinity);
  q.forEach(m => {
    m.ref = null;
    m.refManual = false;
    K.skip = new Set(q.filter(x => x !== m && overlap(x, m)).flatMap(x => [x.hs, x.as])); /* plays on another court at that time */
    pickBracketRef(K, m, m.start, mEnd(m), R);
  });
}
/* 18.23 (Chris, 7 Dec.: "use only 2 courts for 2 rounds of quarter-finals, then semi-finals and final").
   A bracket is placed round by round, on as few courts as it takes to end the round as early as possible: a round with more
   matches than the category has courts is played in waves on its own courts (4 quarter-finals on 2 courts: 2 then 2) instead of
   spilling onto another category's courts. A round starts when the round before is over (no semi-final beside a quarter-final),
   and a team that still has to play in the round referees only when nobody else can (it would hold its own match back). */
function placeBracket(ev, div, queue, C, R) {
  const { free, cn, t0, nC, dayOpen, dayClose } = C;
  const K = bracketTokens(div, queue, t0);
  const tok = K.tok;
  const net = netOf(div);
  const slotLen = (ev.slot || 30) * MIN;
  const home = C.home || new Set();
  const mine = new Set([...((ev.divCourts || {})[div.id] || []), ...prefOf(div, nC)]);
  const others = new Set(ev.divs.filter(o => o.id !== div.id).flatMap(o => prefOf(o, nC))); /* courts another division asked for */
  /* 0: its own courts (the ones it asked for, the ones it ends its pools on) · 3: a court of a category whose playoffs are still to come ·
     2: asked by another category, or another net height · 1: free for all */
  const claimed = C.claimed || new Set();
  /* 18.27: a court another category asked for is never "its own", even if it borrowed it for a pool match */
  const rank = c =>
    home.has(c)
      ? 0
      : claimed.has(c)
        ? 3
        : others.has(c)
          ? 2
          : mine.has(c)
            ? 0
            : !cn[c] || cn[c] === net
              ? 1
              : netMode(ev) === 'few'
                ? 3
                : 2;
  let NOREF = 0;
  /* set for each round: another court only if it saves a whole wave of the round (another net height: 30 minutes more; a court another
     category still needs: 2 time slots) */
  let PEN = [0, 0, 0, 0];
  /* earliest time a match of `len` ms fits on court c from time t (next day if the day is over, the court's own hours) */
  const memo = C.memo || new Map();
  const fit = (c, t, len) => {
    const k = c + '|' + t + '|' + len;
    let v = memo.get(k);
    if (v === undefined) {
      v = fit0(c, t, len);
      memo.set(k, v);
    }
    return v;
  };
  const fit0 = (c, t, len) => {
    for (let i = 0; i < 400; i++) {
      const d = schedDay(ev, t);
      const cfg = dayCfg(ev, d);
      const last = d === ev.days - 1;
      if (c >= cfg.courts) {
        if (!last) {
          t = dayOpen(d + 1);
          continue;
        }
        return Infinity;
      }
      const w = courtWin(ev, d, c);
      const ws = at(dayTs(ev, d), w.start);
      const we = at(dayTs(ev, d), w.end);
      if (t < ws) {
        t = ws;
        continue;
      }
      if (t + len > we) {
        if (!last) {
          t = dayOpen(d + 1);
          continue;
        }
        /* last day, schedule does not fit: only the courts that close the latest keep going (flagged as after hours), never a court that
           already closed */
        const ends = cfg.byCourt
          ? cfg.byCourt
              .slice(0, cfg.courts)
              .map(x => x.end)
              .sort()
          : [cfg.end];
        if (w.end !== ends[ends.length - 1]) return Infinity;
      }
      const pz = pauseHit(ev, t, len);
      if (pz) {
        t = pz.e;
        continue;
      }
      return t;
    }
    return t;
  };
  const lastClose = dayClose(ev.days - 1);
  const all = Array.from({ length: nC }, (_, c) => c);
  const tok0 = new Map([...tok].map(([k, v]) => [k, Object.assign({}, v)]));
  const free0 = free.slice();
  /* the whole bracket, round after round. strict: a round starts when the round before is over (no semi-final beside a quarter-final).
     Not strict: a match starts as soon as its two teams are known (useful when the first round is short: the teams with a bye play at
     once). */
  const whole = strict => {
    const F0 = free0.slice();
    const TK0 = new Map([...tok0].map(([k, v]) => [k, Object.assign({}, v)]));
    const stEnd = {};
    const usedC = new Set();
    const plan = [];
    let held = false;
    let floorT = 0;
    /* one round tried on the courts W: each match as early as its teams and a court allow. Nothing is kept until a try is chosen. */
    const run = (M, W) => {
      const F = F0.slice();
      const TK = new Map([...TK0].map(([k, v]) => [k, Object.assign({}, v)]));
      const KK = Object.assign({}, K, { tok: TK });
      const pend = M.slice();
      const pl = [];
      let cost = 0;
      /* 18.4 (Muse): never past closing time to keep a category on its courts */
      while (pend.length) {
        let best = null;
        for (const m of pend) {
          const a = TK.get(m.hs);
          const b = TK.get(m.as);
          if (!a || !b) continue;
          const tk = Math.max(a.ready, b.ready, a.busy, b.busy, t0, floorT);
          const tr = strict ? Math.max(tk, stEnd[m.stage] ?? t0) : tk;
          const len = m.dur * MIN;
          if (tr > tk) held = true;
          for (const c of W) {
            const st = fit(c, Math.max(tr, F[c]), len);
            if (st === Infinity) continue;
            const key = st + PEN[rank(c)];
            if (!best || key < best.key) best = { m, c, st, key };
          }
        }
        if (!best) return null;
        const { m, c, st } = best;
        const en = st + m.dur * MIN;
        pend.splice(pend.indexOf(m), 1);
        KK.wait = new Set(pend.flatMap(x => [x.hs, x.as]));
        pickBracketRef(KK, m, st, en, R);
        pl.push({ m, c, st, en, ref: m.refSpec, coi: m.refCoi });
        F[c] = en;
        cost = Math.max(cost, en + PEN[rank(c)] + (en > lastClose ? 4 * slotLen + (en - lastClose) : 0));
      }
      cost += pl.filter(x => !x.ref).length * NOREF; /* a match without a referee: rather one wave later with one */
      return { pl, F, TK, cost };
    };
    for (const r of [...new Set(queue.map(m => m.round))].sort((x, y) => x - y)) {
      const M = queue.filter(m => m.round === r);
      const tr0 = Math.min(
        ...M.map(m =>
          Math.max(
            strict ? (stEnd[m.stage] ?? t0) : t0,
            ...[m.hs, m.as].map(sp => {
              const v = TK0.get(sp);
              return v ? Math.max(v.ready, v.busy) : t0;
            })
          )
        )
      );
      const len0 = Math.max(...M.map(m => m.dur)) * MIN;
      const p1 = Math.min(slotLen, len0) - MIN;
      PEN = [0, p1, p1 + 30 * MIN, Math.max(2 * slotLen, len0 + slotLen)];
      NOREF = len0 + slotLen;
      /* the courts in the order the category would take them: free first, its own, the ones its bracket already uses */
      const ord0 = all.map(c => ({ c, k: fit(c, Math.max(tr0, F0[c]), len0) })).filter(x => x.k !== Infinity);
      const NA = netAllow(ev);
      const okC = NA && NA[div.id];
      /* 'never': only its net's courts (all courts if none of them can take the round: counted in the report) */
      const ordOk = okC ? ord0.filter(x => okC.has(x.c)) : ord0;
      const order = (ordOk.length ? ordOk : ord0)
        .sort(
          (x, y) =>
            x.k + PEN[rank(x.c)] - (y.k + PEN[rank(y.c)]) ||
            (usedC.has(y.c) ? 1 : 0) - (usedC.has(x.c) ? 1 : 0) ||
            rank(x.c) - rank(y.c) ||
            x.c - y.c
        )
        .map(x => x.c);
      let best = null;
      /* one more court only when the round then ends sooner */
      for (let k = 1; k <= Math.min(M.length, order.length); k++) {
        const res = run(M, order.slice(0, k));
        if (res && (!best || res.cost < best.cost - MIN / 2)) best = res;
      }
      if (!best) break;
      /* 18.27 (Chris, 8 Dec.: "the finals have all kinds of lengths, it looks weird"): the matches of a wave start together. When the
         courts of the first wave free up a few minutes apart, the round is placed again from the latest of those times, and kept if
         it does not end more than 10 minutes later. */
      {
        const s0 = Math.min(...best.pl.map(x => x.st));
        const e0 = Math.min(...best.pl.map(x => x.en));
        const s1 = Math.max(...best.pl.filter(x => x.st < e0).map(x => x.st));
        if (s1 > s0) {
          const keepE = Object.assign({}, stEnd);
          M.forEach(m => {
            stEnd[m.stage] = Math.max(stEnd[m.stage] ?? t0, s1);
          });
          floorT = s1;
          const al = run(M, [...new Set(best.pl.map(x => x.c))]);
          floorT = 0;
          Object.keys(stEnd).forEach(k => delete stEnd[k]);
          Object.assign(stEnd, keepE);
          if (
            al &&
            Math.max(...al.pl.map(x => x.en)) <= Math.max(...best.pl.map(x => x.en)) + 10 * MIN &&
            al.pl.filter(x => !x.ref).length <= best.pl.filter(x => !x.ref).length
          )
            best = al;
        }
      }
      const e = {};
      best.pl.forEach(x => {
        plan.push(x);
        usedC.add(x.c);
        e[x.m.stage] = Math.max(e[x.m.stage] || 0, x.en);
      });
      Object.assign(stEnd, e);
      best.F.forEach((t, c) => {
        F0[c] = t;
      });
      TK0.clear();
      best.TK.forEach((v, k) => TK0.set(k, v));
    }
    return {
      plan,
      F: F0,
      TK: TK0,
      end: plan.length ? Math.max(...plan.map(x => x.en)) : t0,
      n: plan.length,
      noRef: plan.filter(x => !x.ref).length,
      held
    };
  };
  const A = whole(true);
  const B = A.held || A.n < queue.length ? whole(false) : A;
  const val = x => [-x.n, x.noRef, x.end];
  const va = val(A);
  const vb = val(B);
  const i = vb.findIndex((x, k) => (k < 2 ? x !== va[k] : x <= va[k] - slotLen + MIN / 2));
  /* round by round, unless the other way places more matches, leaves fewer without a referee or ends a whole time slot sooner (18.27) */
  const res = i >= 0 && vb[i] < va[i] ? B : A;
  /* the tries leave their referees on the matches */
  queue.forEach(m => {
    m.refSpec = null;
    m.refCoi = false;
  });
  res.plan.forEach(({ m, c, st, ref, coi }) => {
    m.start = st;
    m.court = 'Court ' + (c + 1);
    m.refSpec = ref;
    m.refCoi = coi;
    cn[c] = net;
  });
  res.F.forEach((t, c) => {
    free[c] = t;
  });
  tok.clear();
  res.TK.forEach((v, k) => tok.set(k, v));
}
/* Fill referees for matches that have none (after manual moves or old data). */
function fillMissingRefs(ev) {
  syncBrackets();
  let n = 0;
  const ms = S.matches.filter(m => m.ev === ev.id);
  ms.filter(noRefM)
    .filter(m => !(m.swiss && !m.home))
    .forEach(m => {
      if (refBad(m)) {
        m.ref = null;
        m.refSpec = null;
      }
      const div = divOf(m);
      if (!div) return;
      const same = ms.filter(x => x.id !== m.id && overlap(x, m));
      const cap = refCap(ev);
      const refsNow = t => same.filter(x => x.ref === t).length;
      const busyT = new Set([...same.flatMap(x => [x.home, x.away]).filter(Boolean), ...div.teams.filter(t => refsNow(t) >= cap)]);
      const busyS = new Set(same.flatMap(x => [x.hs, x.as, x.refSpec]).filter(Boolean));
      [m.home, m.away].forEach(t => t && busyT.add(t));
      const pool = div.pools.find(p => p.id === m.pool);
      const evT =
        m.stage !== 'pool'
          ? []
          : evById(m.ev)
              .divs.flatMap(d => d.teams)
              .filter(
                /* playoffs: the referees stay in the category (Rayan, Dec 9) */
                t => !busyT.has(t) && !same.some(x => x.home === t || x.away === t || refsNow(t) >= cap)
              );
      const cands = [...new Set([...(pool ? pool.teams : []), ...div.teams, ...evT])].filter(
        t => !busyT.has(t) && !maybeIn(m).has(t) && !tooEarly(t, m.start, true)
      );
      if (cands.length) {
        const cnt = t => ms.filter(x => x.ref === t).length;
        const free = cands.filter(t => !refsNow(t)); /* a team already refereeing at this time only as a last resort */
        /* 18.46 (Rayan: "if needed, the referees can come from the other categories"): only if needed. A team of the pool first, then of
         the category, then of another category; among equals, the one with the fewest duties. (It used to take the fewest duties
         of the whole tournament, so another category could referee while a team of the pool was free.) */
        const tier = t => (pool && pool.teams.includes(t) ? 0 : div.teams.includes(t) ? 1 : 2);
        m.ref = (free.length ? free : cands).sort((a, b) => tier(a) - tier(b) || cnt(a) - cnt(b))[0];
        m.refDouble = !free.length;
        n++;
        return;
      }
      if (m.stage !== 'pool') {
        const prior = ms
          .filter(x => x.div === m.div && x.stage !== 'pool' && mEnd(x) <= m.start)
          .map(x => 'L:' + x.id)
          .filter(sp => !busyS.has(sp) && sp !== m.hs && sp !== m.as);
        if (prior.length) {
          m.refSpec = prior[prior.length - 1];
          n++;
        }
      }
    });
  syncBrackets();
  return n;
}
/* Rule check on the actual schedule (after manual moves too). A break = a time slot where the team neither plays nor referees. */
function fairness(ev) {
  const out = [];
  const rules = ev.rules;
  const cap = refCap(ev);
  const all = S.matches.filter(m => m.ev === ev.id);
  ev.divs.forEach(d =>
    d.teams.forEach(t => {
      const mine = all.filter(m => m.stage === 'pool' && (m.home === t || m.away === t));
      const refs = all.filter(m => m.ref === t); /* "max in a row" is a pool rule: playoff rounds may follow each other */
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
        if (maxRun > rules.maxPlay) out.push({ t, kind: 'play', n: maxRun });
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
/* The hard rules of a schedule, one list (map.md §8.1 S4; owner decision O1, 13 Dec. 2026: no team, court or referee twice at once, max
   matches in a row, pauses, court hours, start times, notBefore, playoffs after the pools). The same rules, counted the same way, as the
   stress bench's own checker (tests/stress.js, B.check; `--validate` compares the two), so that the generator can refuse what the bench
   fails. ms: a whole schedule of ev, in S.matches or not. Read-only: nothing chooses with it yet (clean-up step 3). Each violation is
   { rule, ids } (the matches involved) plus the team (t) or category (div) when there is one; it carries no text, it is never shown.
   Not called validate: model.js has that name for a score. */
function schedViolations(ev, ms) {
  const out = [];
  const bad = (rule, l, o) => out.push(Object.assign({ rule, ids: (l || []).map(m => m.id) }, o));
  const divs = ev.divs.filter(d => d.teams.length >= 2);
  const dOf = {};
  const teamDiv = {};
  const teamPool = {};
  const rc = refCap(ev);
  const mp = ev.rules.maxPlay || 2;
  const last = ev.days - 1;
  const day0 = dayTs(ev, 0);
  ev.divs.forEach(d => {
    dOf[d.id] = d;
    d.teams.forEach(t => {
      teamDiv[t] = d;
    });
    d.pools.forEach(p =>
      p.teams.forEach(t => {
        teamPool[t] = p;
      })
    );
  });
  /* every match placed, once, in a category; the pools hold the category's teams; every pool match and every bracket round there */
  const ok = ms.filter(m => {
    const good = isFinite(m.start) && typeof m.court === 'string' && courtNo(m.court) >= 1 && mLen(m) > 0;
    if (!good) bad('UNPLACED', [m]);
    return good;
  });
  if (new Set(ms.map(m => m.id)).size !== ms.length) bad('DUP_ID');
  ms.forEach(m => {
    if (!dOf[m.div]) bad('BAD_DIV', [m]);
  });
  divs.forEach(d => {
    const mine = ms.filter(m => m.div === d.id);
    if (
      d.pools
        .flatMap(p => p.teams)
        .sort()
        .join() !== d.teams.slice().sort().join()
    )
      bad('POOLS_TEAMS', [], { div: d.id });
    d.pools.forEach(p => {
      const got = mine.filter(m => m.stage === 'pool' && m.pool === p.id);
      if (isSwiss(d, p)) {
        if (got.length !== swissRounds(d, p) * Math.floor(p.teams.length / 2)) bad('POOL_COUNT', got, { div: d.id });
        return;
      }
      const key = (a, b) => [a, b].sort().join('|');
      const exp = {};
      poolMatches(d, p).forEach(([a, b]) => {
        const k = key(a, b);
        exp[k] = (exp[k] || 0) + 1;
      });
      got.forEach(m => {
        const k = key(m.home, m.away);
        if (exp[k]) exp[k]--;
        else bad('POOL_EXTRA', [m]);
      });
      Object.values(exp).forEach(v => {
        if (v > 0) bad('POOL_MISSING', [], { div: d.id });
      });
    });
    /* the rounds mkBracket makes, counted from bracketShape (mkBracket draws match ids, and a check must not move the random draws) */
    const want = {};
    /* the match for 3rd place, in the final's round */
    const rounds = (stage, n) => {
      const l = bracketShape(n);
      l.forEach((r, k) => {
        want[stage + ':' + (k + 1)] = r.m;
      });
      if (stage === 'main' && d.third && l.length > 1 && l[l.length - 2].m === 2) want['main:' + l.length]++;
    };
    rounds('main', poSeeds(d, 'main').length);
    if ((d.consAll || 0) > 1) rounds('cons', poSeeds(d, 'cons').length);
    const got = {};
    mine
      .filter(m => m.stage !== 'pool')
      .forEach(m => {
        const k = m.stage + ':' + m.round;
        got[k] = (got[k] || 0) + 1;
      });
    Object.keys(Object.assign({}, want, got)).forEach(k => {
      if ((want[k] || 0) !== (got[k] || 0)) bad('BRACKET', [], { div: d.id, round: k });
    });
    if (!mine.length) bad('NO_MATCHES', [], { div: d.id });
  });
  /* one match per court at a time */
  const byCourt = {};
  ok.forEach(m => (byCourt[m.court] = byCourt[m.court] || []).push(m));
  Object.values(byCourt).forEach(l => {
    l.sort((a, b) => a.start - b.start);
    for (let i = 1; i < l.length; i++)
      for (let j = i - 1; j >= 0 && j >= i - 6; j--) if (overlap(l[i], l[j])) bad('COURT_CLASH', [l[j], l[i]]);
  });
  /* the court exists that day and is open; after closing only on the last day, on a latest-closing court, and flagged as after hours */
  const late = (overHours(ev, ms) || {}).ids || new Set();
  ok.forEach(m => {
    if (dayIndex(ev, m.start) < 0) {
      bad('BEFORE_DAY1', [m]);
      return;
    }
    const d = schedDay(ev, m.start);
    const cfg = dayCfg(ev, d);
    const c = courtNo(m.court) - 1;
    if (c >= cfg.courts) {
      bad('NO_COURT', [m]);
      return;
    }
    const w = courtWin(ev, d, c);
    const ws = at(dayTs(ev, d), w.start);
    const we = at(dayTs(ev, d), w.end);
    if (m.start < ws) bad('COURT_CLOSED', [m]);
    if (mEnd(m) > we) {
      if (d < last) bad('LATE_DAY', [m]);
      else {
        const ends = cfg.byCourt
          ? cfg.byCourt
              .slice(0, cfg.courts)
              .map(x => x.end)
              .sort()
          : [cfg.end];
        if (w.end !== ends[ends.length - 1]) bad('COURT_CLOSED', [m]);
        else if (!late.has(m.id)) bad('LATE_UNFLAGGED', [m]);
      }
    }
    if (pausesOn(ev, d).some(p => m.start < p.e && mEnd(m) > p.s)) bad('PAUSE', [m]);
  });
  /* a team by name: never twice at once, never refereeing while it plays, at most refCap courts refereed at once */
  const uses = {};
  ok.forEach(m => {
    [m.home, m.away].forEach(t => {
      if (t) (uses[t] = uses[t] || []).push({ m, k: 'P' });
    });
    if (m.ref) (uses[m.ref] = uses[m.ref] || []).push({ m, k: 'R' });
  });
  ok.forEach(m => {
    if (m.ref && (m.ref === m.home || m.ref === m.away)) bad('REF_SELF', [m]);
    if (m.refSpec && (m.refSpec === m.hs || m.refSpec === m.as)) bad('REF_SELF', [m]);
    if (m.ref && !S.teams[m.ref]) bad('REF_GHOST', [m]);
  });
  Object.entries(uses).forEach(([t, l]) => {
    l.sort((a, b) => a.m.start - b.m.start);
    for (let i = 0; i < l.length; i++)
      for (let j = i + 1; j < l.length && l[j].m.start < mEnd(l[i].m); j++) {
        const a = l[i];
        const b = l[j];
        if (a.m === b.m || !overlap(a.m, b.m)) continue;
        if (a.k === 'P' && b.k === 'P') bad('TEAM_TWICE', [a.m, b.m], { t });
        else if (a.k !== b.k) bad('REF_PLAYS', [a.m, b.m], { t });
      }
    const rf = l.filter(x => x.k === 'R');
    rf.forEach(a => {
      if (rf.filter(b => overlap(a.m, b.m)).length > rc) bad('REF_OVERCAP', [a.m], { t });
    });
  });
  /* bracket seats: a seat plays once, after its feeder ends; a referee seat exists by then, is not playing, and has not moved on to a match
     at that time */
  const byId = {};
  ms.forEach(m => {
    byId[m.id] = m;
  });
  divs.forEach(d => {
    const plays = {};
    const refs = {};
    ok.filter(m => m.div === d.id && m.stage !== 'pool').forEach(m => {
      [m.hs, m.as].forEach(k => {
        if (k) (plays[k] = plays[k] || []).push(m);
      });
      if (m.refSpec) (refs[m.refSpec] = refs[m.refSpec] || []).push(m);
    });
    const born = k => {
      if (!/^[WL]:/.test(k)) return -Infinity;
      const s = byId[k.slice(2)];
      return s && isFinite(s.start) ? mEnd(s) : NaN;
    };
    const next = (k, depth) => {
      const p = (plays[k] || [])[0];
      if (!p || depth > 10) return [];
      const ks = ['W:' + p.id, 'L:' + p.id];
      return ks.concat(...ks.map(x => next(x, depth + 1)));
    };
    Object.entries(plays).forEach(([k, l]) => {
      const b = born(k);
      if (isNaN(b)) bad('BAD_SEAT', l);
      if (l.length > 1) bad('SEAT_TWICE', l);
      l.forEach(m => {
        if (m.start < b) bad('DEP_ORDER', [m]);
      });
    });
    Object.entries(refs).forEach(([k, l]) => {
      const b = born(k);
      const p = (plays[k] || [])[0];
      l.forEach(r => {
        if (r.start < b) bad('REF_EARLY', [r]);
        if (p && overlap(p, r)) bad('REF_PLAYS', [r, p]);
        if (p && r.start >= mEnd(p)) {
          const clash = next(k, 0)
            .flatMap(x => plays[x] || [])
            .find(x => overlap(x, r));
          if (clash) bad('REF_STALE', [r, clash]);
        }
      });
      l.forEach(a => {
        if (l.filter(b2 => overlap(a, b2)).length > rc) bad('REF_OVERCAP', [a]);
      });
    });
  });
  /* a team named in a match while it may be in a bracket seat or a Swiss round of its own category at that time (O2: « cannot be playing
     then ») */
  const could = (d, m, spec, depth) => {
    if (!spec || depth > 10) return [];
    if (/^[WL]:/.test(spec)) {
      const s = byId[spec.slice(2)];
      return s ? [s.home, s.away].filter(Boolean).concat(could(d, s, s.hs, depth + 1), could(d, s, s.as, depth + 1)) : [];
    }
    if (/^SW/.test(spec)) {
      const p = d.pools.find(q => q.id === m.pool);
      return p ? p.teams : d.teams;
    }
    if (spec[0] === '#' || spec[0] === '@') return d.teams;
    const p = d.pools.find(q => q.id === spec[0]);
    return p ? p.teams : d.teams;
  };
  const seats = ok
    .filter(m => (m.hs || m.as || m.refSpec) && dOf[m.div])
    .map(m => {
      const d = dOf[m.div];
      return { m, who: new Set([m.hs, m.as, m.refSpec].flatMap(sp => could(d, m, sp, 0))) };
    });
  Object.entries(uses).forEach(([t, l]) => {
    const d = teamDiv[t];
    if (!d) return;
    seats.forEach(x => {
      if (x.m.div !== d.id || !x.who.has(t)) return;
      const u = l.find(u => u.m !== x.m && overlap(u.m, x.m));
      if (u) bad('TEAM_MAYBE', [u.m, x.m], { t });
    });
  });
  /* max matches in a row, in real time (the next pool match within 5 minutes of the end of the previous one) */
  Object.entries(uses).forEach(([t, l]) => {
    const p = l.filter(x => x.k === 'P' && x.m.stage === 'pool').map(x => x.m);
    let run = 1;
    for (let i = 1; i < p.length; i++) {
      if (schedDay(ev, p[i].start) === schedDay(ev, p[i - 1].start) && p[i].start - mEnd(p[i - 1]) < 5 * MIN) {
        if (++run > mp) bad('MAX_IN_ROW', [p[i]], { t });
      } else run = 1;
    }
  });
  /* Swiss rounds in order */
  divs.forEach(d =>
    d.pools.forEach(p => {
      if (!isSwiss(d, p)) return;
      const l = ok.filter(m => m.div === d.id && m.pool === p.id && m.swiss);
      const R = Math.max(0, ...l.map(m => m.swiss));
      for (let r = 2; r <= R; r++) {
        const a = l.filter(m => m.swiss === r - 1);
        const b = l.filter(m => m.swiss === r);
        if (a.length && b.length && Math.min(...b.map(m => m.start)) < Math.max(...a.map(mEnd))) bad('SWISS_ORDER', b, { div: d.id });
      }
    })
  );
  /* start times: the category's and pool's on day 1 (referees too), a team's notBefore (refereeing too with lateRefs); playoffs after the
     pools, on poDay */
  const poolStart = (d, p) => {
    const s = poolStartHM(d, p);
    return s ? at(day0, s) : -Infinity;
  };
  ok.forEach(m => {
    const d = dOf[m.div];
    if (!d) return;
    if (m.stage === 'pool') {
      const p = d.pools.find(q => q.id === m.pool);
      if (p && dayIndex(ev, m.start) === 0 && m.start < poolStart(d, p)) bad('START_AT', [m]);
    }
    [m.home, m.away].forEach(t => {
      const T0 = S.teams[t];
      if (T0 && T0.notBefore && hm(m.start) < T0.notBefore) bad('NOT_BEFORE', [m], { t });
    });
    if (m.ref) {
      const T0 = S.teams[m.ref];
      const rd = teamDiv[m.ref];
      const rp = teamPool[m.ref];
      if (T0 && T0.notBefore && T0.lateRefs && hm(m.start) < T0.notBefore) bad('NOT_BEFORE', [m], { t: m.ref });
      if (rd && rp && dayIndex(ev, m.start) === 0 && m.start < poolStart(rd, rp)) bad('START_AT', [m], { t: m.ref });
    }
  });
  const poOpen = ev.poDay > 0 && ev.poDay < ev.days ? at(dayTs(ev, ev.poDay), dayCfg(ev, ev.poDay).start) : -Infinity;
  divs.forEach(d => {
    const pm = ok.filter(m => m.div === d.id && m.stage === 'pool');
    const po = ok.filter(m => m.div === d.id && m.stage !== 'pool');
    if (!po.length) return;
    const pe = pm.length ? Math.max(...pm.map(mEnd)) : -Infinity;
    po.forEach(m => {
      if (m.start < pe) bad('PO_BEFORE_POOLS', [m]);
      if (m.start < poOpen) bad('PO_DAY', [m]);
    });
  });
  return out;
}
/* How good a schedule is, as a vector compared term by term, in the order the owner gave (decision O1, 13 Dec. 2026): hard rules
   broken; matches after closing and minutes past it; the end of the day; each category's final (the latest, then the sum); preferred
   courts (L7: left only when the day or a category would end later); matches without referee; the teams' court changes (O1: two
   duties in a row of a team on the same day, playing or refereeing, on different courts), then the categories' changes on a court
   (18.58); net changes (O4: only a tie-breaker when « Limit net changes » is off); long breaks (more than rules.maxBreak rounds, L2);
   tie-breakers. With « Keep teams on their courts » (ev.rules.keepCourts, O1) the teams' court changes come before the end of the day.
   « hard » also counts the matches off their net's courts with « Never change nets » (O4: a hard block; the bench measures it as
   netOut, not as a failure). Times are minutes after the first day opens. Read-only in clean-up step 3: logged next to schedScore
   (window.SCHED_DEBUG). */
const OBJ_KEYS = ['hard', 'lateN', 'lateMin', 'end', 'finMax', 'finSum', 'pref', 'noRef', 'teamChg', 'catChg', 'net', 'breaks', 'minor'];
const objKeys = ev =>
  !(ev.rules && ev.rules.keepCourts)
    ? OBJ_KEYS
    : OBJ_KEYS.slice(0, 3).concat(
        'teamChg',
        OBJ_KEYS.slice(3).filter(k => k !== 'teamChg')
      );
function objective(ev, ms) {
  const open0 = at(dayTs(ev, 0), dayCfg(ev, 0).start);
  const mins = t => Math.round((t - open0) / MIN);
  const divs = ev.divs.filter(d => d.teams.length >= 2);
  const nC = evCourts(ev);
  const close = at(dayTs(ev, ev.days - 1), dayCfg(ev, ev.days - 1).end);
  const lastEnd = ms.length ? Math.max(...ms.map(mEnd)) : open0;
  const oh = overHours(ev, ms);
  const fin = divs.map(d => {
    const dm = ms.filter(m => m.div === d.id);
    const main = dm.filter(m => m.stage === 'main');
    const f = main.find(m => m.label === 'F');
    const l = f ? [f] : main.length ? main : dm;
    return mins(l.length ? Math.max(...l.map(mEnd)) : open0);
  });
  const pref = divs.reduce((a, d) => {
    const pc = prefOf(d, nC);
    if (!pc.length) return a;
    const set = new Set(pc.map(c => 'Court ' + (c + 1)));
    return a + ms.filter(m => m.div === d.id && !set.has(m.court)).length;
  }, 0);
  const noRef = ms.filter(m => (m.stage === 'pool' ? !m.ref && !(m.swiss && !m.home) : !m.ref && !m.refSpec)).length;
  const duty = {};
  ms.slice()
    .sort((a, b) => a.start - b.start)
    .forEach(m =>
      [m.home, m.away, m.ref].forEach(t => {
        if (t) (duty[t] = duty[t] || []).push(m);
      })
    );
  let teamChg = 0;
  Object.values(duty).forEach(l => {
    for (let i = 1; i < l.length; i++)
      if (l[i].court !== l[i - 1].court && schedDay(ev, l[i].start) === schedDay(ev, l[i - 1].start)) teamChg++;
  });
  const ch = courtChanges(ev, ms);
  const netCh = ch.filter(c => c.net).length;
  const strict = !!netMode(ev);
  const poolOf = {};
  divs.forEach(d =>
    d.pools.forEach(p =>
      p.teams.forEach(t => {
        poolOf[t] = d.id + '/' + p.id;
      })
    )
  );
  /* Chris: the referee comes from the pool */
  const outRef = ms.filter(m => m.stage === 'pool' && m.ref && poolOf[m.ref] !== m.div + '/' + m.pool).length;
  const o = {
    hard: schedViolations(ev, ms).length + netOut(ev, ms, m => courtNo(m.court) - 1),
    lateN: oh ? oh.n : 0,
    lateMin: Math.max(0, Math.round((lastEnd - close) / MIN)),
    end: mins(lastEnd),
    finMax: Math.max(0, ...fin),
    finSum: fin.reduce((a, x) => a + x, 0),
    pref,
    noRef,
    teamChg,
    catChg: ch.length,
    net: strict ? netCh : 0,
    breaks: breakRuns(ev, ms, (ev.rules.maxBreak || MAX_BREAK) + 1).length,
    minor: (strict ? 0 : netCh) + outRef
  };
  return objKeys(ev).map(k => o[k]);
}
/* the one comparator of two objective vectors of the same tournament: negative when a is better */
const objCmp = (a, b) => {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] - b[i];
  return 0;
};
function applyFormats(ev, div) {
  S.matches
    .filter(m => m.ev === ev.id && m.div === div.id && !played(m))
    .forEach(m => {
      m.fmt = m.stage === 'pool' ? poolFmt(div, div.pools.find(q => q.id === m.pool) || {}) : fmtForRound(div, m.stage, leftOf(m.label));
    });
}
