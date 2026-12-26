/* Sideout · js/sched/pools-model.js
   Layer 1: what a category's pools ARE, before anything has a time or a court.

   For:      the pools of a category and the matches each pool plays: the pool plan (sizes, crossed pools, number of matches, Swiss rounds,
             a format or a length per pool), the draw of the teams into pools, the pairs and their order, and who goes to the playoffs.
   Offers:   the plan: specFor (what a pool of a given size plays), planIdeas, planOk, ownPools, ensurePlan, syncPlan, planOf,
             poolSpec, poolFmt, poolLen, scaleLen; every team in a bracket: coverAll; the draw: makePools, poolsMatch; the matches:
             poolMatches (the pairs of a pool, in order), poolOrd (is that order fixed?), halves (the two sides of a crossed pool);
             Swiss: isSwiss, swissRounds, swissFirst, swissPair; the playoff shares: poQuotas, largestRem.
   Inside:   the plan that keeps the promised matches: autoPlan (the ideas ranked by PLAN_POOLS and PLAN_RANK), and uncoverAll (the
             organizer's brackets given back, MAIN_WANT_DEF when he never chose); the memory of a build per pool: poolMemo; the
             pairs of a pool and their order: autoPairs (Chris's orders, the tables SEQ_DEF and SEQ_4G), else poolPairs, crossPairs
             for a crossed pool; swissStand; the shares: quotas, poolQ.
   Uses:     contract.js (BUILD, catLen, consSeats, evOfDiv, mainSeats, MATCH_LEN, matchLen, minOf, minWayOf, poOverall), utils.js (clamp,
             rng), model.js (F, LET, played, res).
   Does not: know the courts, the hours or the day. Nothing here gives a match a time, a court or a referee.
   The order of the pairs is made here. A pool has a FIXED order (poolOrd answers true) when the organizer typed one (the plan row's
   seq) or when autoPairs finds one of Chris's: SEQ_DEF for a whole round robin of 4 or 5 teams, SEQ_4G when every team plays 4
   matches in a pool of 6, 7 or 9 or a crossed pool of 8. Any other pool (a pool of 3 among them) gets the pairs of poolPairs with
   the big matches moved to the end (1 vs 2, and the match that decides who qualifies), and no fixed order.
   How strictly a fixed order is kept is decided by the two pool placers (place-pools.js), and they differ: packPools keeps every
   fixed order strictly; packTape keeps a typed order strictly, Chris's order strictly up to 4 teams only, and above 4 teams
   follows it loosely (its option soft) or not at all, keeping only the big matches for the end. Making it one rule would change
   schedules: it is left (CLAUDE.md, Known debt).
   Not from the settings: makePools with « random draw » shuffles the teams with the clock (rng(Date.now())), on purpose. */

/* Pool combinations that add up to n teams, where every team plays exactly G pool games:
   a pool of G+1 (everyone plays everyone), a cross pool of 2G (each half plays the other), or a bigger pool with G games. */
function specFor(s, G) {
  if (s - 1 < G) return null;
  if (s - 1 === G || (s % 2 && G % 2 && s - 1 === G + 1)) return { size: s, cross: false, games: 0 };
  /* odd pool × odd games: one team would play fewer */
  if (s % 2 && G % 2) return null;
  if (s === 2 * G) return { size: s, cross: true, games: 0 };
  return { size: s, cross: false, games: G };
}

/* How many ways to split a category into pools are offered to the organizer. The reason for this value was not recorded. */
const PLAN_IDEAS_KEPT = 6;

/* The pools a plan idea may hold. most: no pool larger than 9 (18.27, Chris, 8 Dec.: « never propose 1 pool of 10, it is 2 pools of
   5 »). least (pools of 4 or more), count (8 pools at most) and spread (two sizes in one plan at most 2 apart): reason not recorded.
   18.125 (Chris, 18 Dec.: « pour 13 équipes, ça devrait prioriser poule de 5 et 8 (cross), c'est même pas une suggestion »): the
   spread is measured on what a team plays, not on the number of teams: a crossed pool of 2G plays like a pool of G + 1 (each team
   meets G opponents, the whole other half), so a pool of 5 and a crossed pool of 8 are the same size for 4 games (seenSize). */
const PLAN_POOLS = { least: 4, most: 9, count: 8, spread: 2 };

/* How the plan ideas are ranked, the lowest first: each pool size in the plan costs `pool`, each size of partial pool (where a team
   meets neither every other team nor the whole other half) `partial`, and each team of distance between the average pool and a pool
   of G + 1 (everyone plays everyone once) costs 1. The reason for these weights was not recorded.
   18.125 (Chris, 18 Dec.: 13 teams are « poule de 5 et 8 (cross) »; his 18 men of December were 5 + 5 + crossed 8): a plan where
   every pool is complete (round robins and crossed pools: every team meets the same opponents as its pool mates) comes before any
   plan with a partial pool, whatever the rest (`complete`). Between two plans with partial pools, the order is the one before. */
const PLAN_RANK = { pool: 10, partial: 3, complete: 100 };

function planIdeas(n, G) {
  const out = [];
  const ok = s => !!specFor(s, G);
  const { least, most, count, spread } = PLAN_POOLS;
  for (let s = least; s <= most; s++) if (ok(s) && n % s === 0 && n / s <= count) out.push([[n / s, s]]);
  /* the pool a team feels it is in: a crossed pool of 2G is a pool of G + 1 (see PLAN_POOLS) */
  const seenSize = s => (specFor(s, G).cross ? G + 1 : s);
  for (let s1 = least; s1 <= most - 1; s1++)
    for (let s2 = s1 + 1; s2 <= most; s2++) {
      if (!ok(s1) || !ok(s2) || Math.abs(seenSize(s2) - seenSize(s1)) > spread) continue;
      for (let a = 1; a * s1 < n; a++) {
        const r = n - a * s1;
        if (r % s2 === 0 && r / s2 >= 1 && a + r / s2 <= count)
          out.push([
            [a, s1],
            [r / s2, s2]
          ]);
      }
    }
  const exact = s => (specFor(s, G) && specFor(s, G).games === 0 ? 0 : 1); /* 1: a partial pool */
  const score = c =>
    c.length * PLAN_RANK.pool +
    (c.some(([, s]) => exact(s)) ? PLAN_RANK.complete : 0) +
    c.reduce((x, [, s]) => x + exact(s) * PLAN_RANK.partial, 0) +
    Math.abs(c.reduce((x, [k, s]) => x + k * s, 0) / c.reduce((x, [k]) => x + k, 0) - (G + 1));
  return out.sort((a, b) => score(a) - score(b)).slice(0, PLAN_IDEAS_KEPT);
}

/* The main bracket a category wants when nobody changed it: 8 teams, the size every category is made with (normDiv, model.js). */
const MAIN_WANT_DEF = 8;

/* Every team in a bracket: the main one keeps the size the organizer wants (8 unless changed by hand), the others go to the consolation;
   a team that would be alone there joins the main bracket. Called again each time the number of teams changes, so the wish is kept
   apart (advWant, consWant) from what was last written (advPut): 6 teams then 12 gives 8 + 4, not 6 + 6. */
function coverAll(d) {
  const n = d.teams.length;
  if (!n) return;
  if (d.advPut == null || d.advAll !== d.advPut) {
    d.advWant = mainSeats(d) || MAIN_WANT_DEF;
    d.consWant = consSeats(d);
  }
  let A = clamp(d.advWant || MAIN_WANT_DEF, 2, n);
  if (n - A === 1) A = n;
  d.advAll = d.advPut = A;
  d.consAll = n - A;
}

/* 18.49: when the promise is kept in the pools, or turned off, the brackets go back to what the organizer had (the main bracket
   AND the consolation), unless he changed them by hand in the meantime. */
function uncoverAll(d) {
  if (d.advPut == null) return;
  if (d.advAll === d.advPut) {
    d.advAll = d.advWant || MAIN_WANT_DEF;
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
    if (minWayOf(ev) && div.plan && div.plan.length && !div.planAuto) div.minMode = minWayOf(ev);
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

/* Pool plan: d.plan = [{ size, cross, games, seq }] one entry per pool (A, B, C…). cross: the two halves of the pool play each other
   (seeds 1·4·5·8 against 2·3·6·7). games: 0 = everyone (or the whole other half). seq: a custom order of matches, by seed number in the
   pool. */
const planOk = d => !!(d.plan && d.plan.length && d.plan.reduce((a, x) => a + (+x.size || 0), 0) === d.teams.length);

/* Pools the organizer chose himself (moved by hand, or picked on the category page for its number of teams): the tournament-wide way of
   guaranteeing matches does not change them. One test for promiseChanged, the capacity trial and its hint (18.73). */
const ownPools = d =>
  !!d.manual ||
  (!d.planAuto && !!(d.plan && d.plan.length) && d.plan.reduce((a, x) => a + (+x.size || 0), 0) === (d.teams.length || d.max));

/* own: the organizer is changing the pools, so they are his from now on and no longer follow the promise. The 3-set answer to an
   absent team changes a pool's format, not its teams: the pools stay the app's (18.49). */
function ensurePlan(d, own = true) {
  if (own) delete d.planAuto;
  if (!d.plan || !d.plan.length) d.plan = d.pools.map(p => ({ size: p.teams.length, cross: false, games: d.gamesPer || 0 }));
  return d.plan;
}

function syncPlan(d) {
  if (!d.plan) return;
  d.plan.length = d.pools.length;
  d.pools.forEach((p, i) => {
    d.plan[i] = d.plan[i] || { size: 0, cross: false, games: 0 };
    d.plan[i].size = p.teams.length;
  });
}

/* While a schedule is built the pools do not change, and their plan row and match list are asked thousands of times (13 000 match lists
   per build before): kept per pool in the build's own memory (BUILD.pools, contract.js) and forgotten with it. */
const poolMemo = (k, d, p, f) => {
  if (!BUILD || !p) return f();
  let m = BUILD.pools.get(p);
  if (!m || m.d !== d) BUILD.pools.set(p, (m = { d }));
  return k in m ? m[k] : (m[k] = f());
};

/* Chris (13 Dec., « Test 1 VRS22 »): a plan of 4+5+9 kept after a 19th team joined. The pools were drawn again (3-4-4-4-4) but each one
   still took the settings of the plan row with its letter, so pool C (4 teams) played the best of 5 meant for the pool of 9 and kept its
   court until 21:00, pushing the finals past midnight. A plan row only describes its pool while the plan holds exactly the teams. */
const planOf = (d, p) => poolMemo('plan', d, p, () => (planOk(d) && d.plan.length === d.pools.length && d.plan[d.pools.indexOf(p)]) || {});

function poolSpec(d, p) {
  const sp = planOf(d, p);
  return { swiss: !!sp.swiss, cross: !!sp.cross, games: sp.games ?? d.gamesPer ?? 0, seq: sp.seq || null };
}

const poolFmt = (d, p) => planOf(d, p).fmt || d.fmt;

/* 18.36: how long the matches of a pool last. In order: the length typed for the pool; the category's length ("Length of a match",
   else the tournament's), in proportion to the points of the pool's own format when it has one (2 sets to 21 at 45 min -> 3 sets
   21-21-15 at 60 min, 1 set at 25 min). */
const fmtW = fk => F(fk).to.reduce((a, x) => a + x, 0) || 1;

const scaleLen = (base, from, to) =>
  from === to ? base : matchLen(Math.round((base * fmtW(to)) / fmtW(from) / MATCH_LEN.step) * MATCH_LEN.step);

const poolLen = (ev, d, p) => {
  const x = planOf(d, p);
  return +x.len ? matchLen(+x.len) : scaleLen(catLen(ev, d), d.fmt, x.fmt || d.fmt);
};

/* Swiss pool: everyone plays the same number of rounds; round 1 by seeds, then each round pairs teams with the same record
   (never twice the same opponent). Rounds are reserved in the schedule and paired once the previous round is played. */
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

function poQuotas(d) {
  const qm = quotas(d, mainSeats(d));
  const qc = consSeats(d) > 0 ? quotas(d, consSeats(d), qm) : d.pools.map(() => 0);
  return { qm, qc };
}

function poolQ(d, p) {
  if (poOverall(d) || !d.pools.length) return 1;
  const q = (poQuotas(d).qm || [])[d.pools.indexOf(p)] || 1;
  return Math.max(1, Math.min(q, p.teams.length - 1));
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
      [1, 3],
      [2, 4],
      [1, 2],
      [3, 4],
      [1, 4],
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

/* Chris (Volley Rive-Sud) standard orders when every team plays 4 matches: pools of 6, 7 and 9, and the crossed pool of 8.
   The pool of 6 was re-ordered (Rayan, 13 Dec. 2026: a default order may be re-optimised when that removes a round, its last
   round kept): Chris's order needed 7 rounds under max 2 in a row, this one plays in 6 and ends on the same two matches, so a
   tournament of 12 teams in two pools of 6 on 4 courts ends at 18:00 instead of 19:00. */
const SEQ_4G = {
  6: [
    [1, 2],
    [6, 3],
    [3, 4],
    [2, 5],
    [6, 5],
    [1, 4],
    [1, 3],
    [6, 2],
    [2, 3],
    [4, 5],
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

/* All pairs (round robin), or only the first k rounds so each team plays k games. */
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
