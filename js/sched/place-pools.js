/* Sideout · js/sched/place-pools.js
   Layer 7: the pool matches get a time slot and a court.

   For:      placing every pool match on the slot grid, in two layouts: a court (or two) per pool for the whole pool phase, and Chris's
             columns (courts filled one after the other like columns of the same height).
   Offers:   packPools (a court per pool), packTape (columns), tapeOptions (the column layouts worth trying), tapeBackward (the column
             layouts read backward from the end of the day, 18.126), backStarts (the later starts tried with every layout, 18.126),
             autoSplit (a block of courts per category), pairSplits (the same with the smallest category sharing the block of
             another, 18.127), regroup (18.139: a category's borrowed matches grouped on fewer courts),
             tighten (18.151: each pool in the fewest rounds it can), lastRoundOf (the last round of a pool), polish (fewer long
             breaks, same courts), retimePools (every pool match
             gets its real time: a match shorter or longer than the slot, or a start between two slots, moves its pool's next
             matches; a match may take another court of its net that is free sooner); STRICT_ORDER_UPTO (up to how many teams
             Chris's orders are kept strictly in the columns).
   Inside:   the steps of packTape: tapeContext, tapeJobs, tapeReserve (tapeTake, tapeBlocks), tapePlay (tapeChoose, tapePut,
             tapeShare, tapeUrgency, tapeFreeCells, tapeRowsLeft); the steps of packPools: poolJobs, poolFill; the steps of
             tapeOptions: tapeHeights, tapeOrders (with permutations), tapeLayouts, tapePriorities; poolPace and poolCap (matches a
             pool can play at once), poolCourts (the courts of one pool in packPools), poPriority (which categories end early to
             play their playoffs in waves), playedRounds and waitCost (what polish holds against a team's waits); polishCategory
             and poolRulesBroken (the steps of polish); poTail and backShares (the steps of tapeBackward);
             poolLoad (the pool matches of each category: autoSplit, pairSplits); tightPool (one pool of tighten); retimeInOrder,
             poolsEndCmp and refereeRoom (the steps of retimePools: a match waits while its group has fewer free teams than
             referees needed). The numbers that decide, each named with its reason: POOL_COURT_COST (packPools), PICK, CELL_RANK,
             BLOCK_RANK, SEQ_AHEAD, PAIR_FROM (packTape), REGROUP_TRIES (regroup), TAPE_ORDERS, TAPE_HEIGHTS, PRIORITY_ALONE
             (tapeOptions), BACKWARD (tapeBackward), POLISH_TRIES, WAIT_COST, POLISH_NO_REF (polish), FILL_GUARD.
   Uses:     contract.js (allStart, consSeats, inRowAim, mainSeats, maxBreak, netMode, noRefMax, prefOf, refCap, refRoom, refWide,
             slotMin, startAtOf, thirdPlace),
             pools-model.js (isSwiss, largestRem, poolLen, poolMatches, poolOrd, poolSpec), brackets-model.js (bracketShape, roundKey,
             roundMin), calendar.js (courtName, courtNo, evCourts, FIT_TRIES, mEnd, mLen, netAllow, netOf, shareCourts, slotCourts,
             startSlot, tooEarly), objective.js (objCmp, quickScore, refShort: regroup and tighten only), ledger.js (backToBack, busyBook,
             earliestOn, inRowSlots, pausesOf, restedAt), utils.js (midnight, rng).
   Does not: compare two schedules (objective.js), place the playoffs (place-playoffs.js) or name a referee (referees.js: the
             placers only leave room for one, a free team per match). A placer returns a candidate:
             { placed: [{ h, a, pool, div, pk, s, c }], wait } (h and a: the two teams; pk: category/pool;
             s: the slot; c: the court, 0-based; packTape adds what it knows of the match's place in its pool's order), and writes
             nothing in S.matches: layoutMatches (build.js) makes the matches from it.
   Known limits (CLAUDE.md, Known debt): each placer ranks its own tries with numbers of its own (the cost of a court in packPools,
   of a net change, of a place in packTape, of a move in polish: named above, set by hand), apart from the order of objective.js;
   each keeps its own table of who is busy when on the slot grid. Both cap what a pool and a category play at once at what their
   free teams can referee (refRoom), counted in teams: a referee team only covers courts side by side, so where the organizer lets
   the referees come from the other categories a round can still hold more matches than the free teams can reach (those stay
   without a referee). */

/* Matches of one pool at the same time. With max 2 in a row a team plays at most 2 rounds out of 3, so a pool keeps up
   about a third of its teams' worth of matches per round (pool of 5 → 1.7, of 8 → 2.7); never all its teams at once.
   poolPace: the average matches per round a pool can sustain. */
const poolPace = (n, mp, wide) => Math.max(1, Math.min(poolCap(n, wide), (n * mp) / (2 * (mp + 1))));

/* At most per round: two teams a match and a free team of the pool to referee, so never all its teams at once (the rest rule, hard,
   keeps the average at the pace above); wide (refWide): every team of the pool may play, the referees come from elsewhere. */
const poolCap = (n, wide) => Math.max(1, Math.floor((wide ? n : n - 1) / 2));

/* How many slots the filling of one pool may look at before it gives up: a guard against a loop that never ends, far above what a
   day holds. The reason for this value was not recorded. */
const FILL_GUARD = 600;

/* What a choice of courts costs a pool in packPools, in rounds: its first round, then each round the pool lasts (fixedOrderRound
   instead of 1 when a pool with a fixed order takes more courts than it referees itself: its order keeps it from filling them), and:
     idle        per round a court is left empty before the pool starts on it (Chris, 17.8: « use every court in the morning »);
     extraCourt  per court taken beyond those the pool referees itself;
     netFew/net  per court whose net height changes: netFew with « Limit net changes » (18.59, Rayan), else net;
     category    per court that changes category;
     far         per court of distance from the courts the category already has (its pools side by side, Chris's grids).
   Who asked for each rule is written beside it; the sizes of the numbers were set by hand and their reason was not recorded. */
const POOL_COURT_COST = { fixedOrderRound: 1.34, idle: 0.1, extraCourt: 1.5, netFew: 25, net: 2.5, category: 0.2, far: 0.05 };

/* The courts of one pool in Chris's layout (packPools), side by side: those that finish it earliest, with no net change, next to
   the category's other courts. L: the layout so far (when each court is free, its last net and category, the courts of each
   category, NETW: what a net change costs, target: the length aimed at for the pool phase); job: the pool (M matches, not before
   round st, ok: the courts of its net with « Never change nets », k0: the courts it can referee itself, ord: its fixed order).
   The cost of a choice is in rounds (POOL_COURT_COST), the lowest kept. Returns { W: its courts, s0: its first round }. */
function poolCourts(ev, L, job) {
  const { nC, free, lastNet, lastDiv, divCourts, NETW, target } = L;
  const { d, p, M, st, ok, k0, ord } = job;
  const room = ok ? ok.size : nC;
  const net = netOf(d);
  let best = null;
  const inOk = (c, k) => !ok || Array.from({ length: k }, (_, i) => c + i).every(x => ok.has(x));
  const k0End =
    Math.min(
      ...Array.from({ length: nC - k0 + 1 }, (_, c) => c)
        .filter(c => inOk(c, k0))
        .map(c => Math.max(st, ...Array.from({ length: k0 }, (_, i) => free[c + i])))
    ) + Math.ceil(M / k0);
  /* an extra court only when the pool would end after the target, and only when somebody can referee on it: the other pools of
     the category, or anybody when the organizer lets the referees come from the other categories. A category of one pool
     never plays more matches at once than its own free teams can referee (Chris, 7 Dec. 2026: a free team for every match). */
  const lent = d.pools.length > 1 || refWide(ev);
  const kMax = k0End > target && lent ? Math.min(room, Math.max(k0, poolCap(p.teams.length, refWide(ev)))) : k0;
  for (let k = k0; k <= kMax; k++)
    for (let c = 0; c + k <= nC; c++) {
      if (!inOk(c, k)) continue;
      const W = Array.from({ length: k }, (_, i) => c + i);
      const s0 = Math.max(st, ...W.map(x => free[x]));
      const netCh = W.filter(x => lastNet[x] && lastNet[x] !== net).length;
      const divCh = W.filter(x => lastDiv[x] && lastDiv[x] !== d.id).length;
      const near = divCourts[d.id] ? Math.min(...W.map(x => Math.min(...[...divCourts[d.id]].map(y => Math.abs(x - y))))) : 0;
      const idle = W.reduce((a, x) => a + Math.max(0, s0 - free[x]), 0); /* do not leave a court empty before the pool starts */
      const C = POOL_COURT_COST;
      const rounds = Math.ceil(M / k) * (ord && k > k0 ? C.fixedOrderRound : 1);
      const cost = idle * C.idle + s0 + rounds + (k - k0) * C.extraCourt + netCh * NETW + divCh * C.category + near * C.far;
      if (!best || cost < best.cost) best = { W, s0, cost };
    }
  /* safety (18.59): never stop the build */
  return best || { W: [ok ? Math.min(...ok) : 0], s0: st, cost: 0 };
}

/* Chris's layout: each pool gets its own court(s) for the whole pool phase (teams play, rest and referee on the same court),
   the pools of a division sit on courts side by side, and a court changes net height as rarely as possible.
   A pool of n teams uses as many courts as it can referee itself (refRoom): 2 teams play each match and a free team of the pool
   referees `cap` courts. cap: 1 (Chris's grid: a third of the teams, 5 → 1 court, 6 to 8 → 2), or the tournament's courts per
   referee team (JF, 12 Dec. 2026: with 2 courts per team a pool of 5 plays on 2 courts). early: the category that starts first
   picks its courts first. */
function packPools(ev, divs, slots, early, cap) {
  const nC = slotCourts(slots);
  /* a court that opens later is free later */
  const free = Array.from({ length: nC }, (_, c) =>
    Math.max(
      0,
      slots.findIndex(x => x.avail.includes(c))
    )
  );
  const lastNet = Array(nC).fill(null);
  const lastDiv = Array(nC).fill(null);
  const divCourts = {};
  /* 18.59: 'never' keeps each pool in its net's courts (NA); 'few' makes a net change cost much more (NETW) */
  const NA = netAllow(ev);
  const NETW = netMode(ev) === 'few' ? POOL_COURT_COST.netFew : POOL_COURT_COST.net;
  const { jobs, target } = poolJobs(ev, divs, slots, early, cap);
  /* the matches a category plays at once never pass what its free teams can referee, each covering the tournament's courts per
     referee team (the whole tournament together when the organizer lets the referees come from the other categories) */
  const group = d => (refWide(ev) ? '' : d.id);
  const size = {};
  divs.forEach(d => (size[group(d)] = (size[group(d)] || 0) + d.teams.length));
  const K = { ev, slots, placed: [], busyAt: slots.map(() => new Set()), atOnce: slots.map(() => ({})), group, size, cap };
  const ordKeys = new Set();
  jobs.forEach(({ d, p, M, st }) => {
    let ok = NA && NA[d.id];
    /* 18.59: a court that never opens a whole slot is not in this layout: no block then (netOut counts it) */
    if (ok && ![...ok].every(c => c < nC)) ok = null;
    const room = ok ? ok.size : nC;
    const net = netOf(d);
    const k0 = Math.min(room, refRoom(p.teams.length, cap));
    const gp = poolMatches(d, p);
    const ord = poolOrd(d, p, gp);
    /* the orders this layout plays match for match, every fixed one here: regroup moves none of their matches (it removes no round),
       and tighten says what it keeps of each (orderKept: a typed one whole, one of Chris's whole or at least its last round) */
    if (ord) ordKeys.add(d.id + '/' + p.id);
    const best = poolCourts(ev, { nC, free, lastNet, lastDiv, divCourts, NETW, target }, { d, p, M, st, ok, k0, ord });
    const W = best.W;
    const J = { d, p, ord, ok, W, s0: best.s0, pend: gp.map(([h, a], si) => ({ h, a, si })), at: {} };
    poolFill(K, J, false);
    if (J.pend.length) poolFill(K, J, true);
    if (J.pend.length && ok) poolFill(K, J, 'any'); /* never a match left out: on another net's court if its own are closed (netOut) */
    const used = K.placed.filter(x => x.pk === d.id + '/' + p.id);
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
  });
  const { placed } = K;
  /* how long a division waits after its start time before its first match (in slots) */
  const wait = Math.max(
    0,
    ...divs.map(d => {
      const l = placed.filter(x => x.div === d.id).map(x => x.s);
      return l.length ? Math.min(...l) - startSlot(slots, d) : 0;
    })
  );
  return { placed, wait, ordKeys };
}

/* packPools, its pools in the order they pick their courts, and the target length of the pool phase (all the court time needed
   shared by all the courts). The net class with the most pools first, then the divisions in their order; the longest pools first
   inside each net group (they decide when the pool phase ends), divisions kept together. */
function poolJobs(ev, divs, slots, early, cap) {
  const nC = slotCourts(slots);
  const nets = {};
  divs.forEach(d => (nets[netOf(d)] = (nets[netOf(d)] || 0) + d.pools.length));
  const order = divs
    .slice()
    .sort((a, b) => nets[netOf(b)] - nets[netOf(a)] || netOf(a).localeCompare(netOf(b)) || divs.indexOf(a) - divs.indexOf(b));
  const jobs = [];
  order.forEach(d =>
    d.pools.forEach(p => {
      if (!isSwiss(d, p) && p.teams.length >= 2) jobs.push({ d, p, M: poolMatches(d, p).length, st: startSlot(slots, d, p) });
    })
  );
  const k0Of = p => Math.min(nC, refRoom(p.teams.length, cap));
  const lenOf = j => Math.ceil(j.M / k0Of(j.p));
  jobs.sort(
    (x, y) =>
      /* a division that starts later picks first: it takes the courts that open later; early: the division that starts first picks
         first (used when the other order makes it wait) */
      (early ? x.st - y.st : y.st - x.st) ||
      lenOf(y) - lenOf(x) ||
      nets[netOf(y.d)] - nets[netOf(x.d)] ||
      netOf(x.d).localeCompare(netOf(y.d)) ||
      order.indexOf(x.d) - order.indexOf(y.d)
  );
  const target = Math.ceil(jobs.reduce((a, j) => a + lenOf(j) * k0Of(j.p), 0) / nC);
  return { jobs, target };
}

/* packPools, one pool's matches round by round from its first round: on its own courts (spill false); if they close before the pool
   is over, any court of its net still free then (spill true), and at last any court at all (spill 'any'): never a match left out. */
function poolFill(K, J, spill) {
  const { ev, slots, placed, busyAt, atOnce, group, size, cap } = K;
  const { d, p, ord, ok, W, pend, at } = J;
  let s = J.s0;
  let guard = 0;
  while (pend.length && s < slots.length && guard++ < FILL_GUARD) {
    const open = spill
      ? slots[s].avail.filter(c => (spill === 'any' || !ok || ok.has(c)) && !placed.some(y => y.s === s && y.c === c))
      : W.filter(c => slots[s].avail.includes(c) && !placed.some(y => y.s === s && y.c === c));
    const here = new Set();
    const got = [];
    const room = Math.min(open.length, refRoom(size[group(d)], cap === Infinity ? cap : refCap(ev)) - (atOnce[s][group(d)] || 0));
    for (const x of pend.slice()) {
      if (got.length >= room) break;
      /* a fixed order (Chris's for 4, 5, 6, 7, 9 and the crossed 8, or one the organizer typed): strictly in order here */
      if (ord && pend.some(y => y.si < x.si && !got.includes(y))) break;
      if (
        here.has(x.h) ||
        here.has(x.a) ||
        busyAt[s].has(x.h) ||
        busyAt[s].has(x.a) ||
        tooEarly(x.h, slots[s].t) ||
        tooEarly(x.a, slots[s].t)
      )
        continue;
      if ([x.h, x.a].some(t => at[t] && inRowSlots(at[t], s, slots) > inRowAim(ev))) continue;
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
      placed.push({ h: x.h, a: x.a, pool: p.id, div: d.id, pk: d.id + '/' + p.id, s, c: open[i], si: x.si });
    });
    atOnce[s][group(d)] = (atOnce[s][group(d)] || 0) + got.length;
    s++;
  }
}

/* 18.0 "Column" layout (Chris's own way of drawing a schedule, feedback 4 Dec.):
   the pool phase gets a target number of rounds T (all the matches shared by all the open courts). Courts are filled one after the other,
   category after category, like columns of height T, in a snake (down court 1, up court 2…) so a pool that straddles two courts never has a
   hole.
   Every court is busy from the first round, all pools end about together, and a court changes category only where a column is split.
   Several orders, heights and directions are tried; buildEvent keeps the one that ends first (playoffs included), then the fewest category
   changes. */
function packTape(ev, divs, slots, o) {
  const K = tapeContext(ev, divs, slots, o);
  const jobs = tapeJobs(K);
  tapeReserve(K, jobs);
  tapePlay(K, jobs);
  const { placed } = K;
  return { placed, ...tapeFacts(divs, slots, placed, o), tape: o, ordKeys: new Set(jobs.filter(j => j.ord).map(j => j.key)) };
}

/* packTape, step 0: what every step reads and writes. busyAt: the teams playing in each round; taken: the courts used in each
   round; owner: which pool a cell was set aside for; T: the planned height of the columns (the rounds of the pool phase). */
function tapeContext(ev, divs, slots, o) {
  const nC = slotCourts(slots);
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
  const K = {
    ev,
    divs,
    slots,
    o,
    nC,
    mp: inRowAim(ev),
    wide: refWide(ev),
    rc: o.noRef ? Infinity : refCap(ev) /* o.noRef: « Matchs sans arbitre permis », no referee planned for (refRoom) */,
    pcOf,
    busyAt: slots.map(() => new Set()),
    taken: slots.map(() => new Set()),
    owner: slots.map(() => Array(nC).fill(null)),
    resv: slots.map(() => ({})),
    placed: [],
    T: Math.min(slots.length, o.rect ? slots.length : o.T),
    allCourts: Array.from({ length: nC }, (_, c) => c)
  };
  /* the tape: courts taken by groups of w side by side (w = 1: one column after the other), each group read round by round, snaking
     down and up */
  const W = Math.max(1, o.w || 1);
  K.tape = (courts, dir) => {
    const out = [];
    for (let g = 0; g * W < courts.length; g++) {
      const grp = courts.slice(g * W, g * W + W);
      const rows = [];
      for (let s = 0; s < K.T; s++) rows.push(s);
      if ((g + dir) % 2) rows.reverse();
      rows.forEach(s =>
        grp.forEach(c => {
          if (slots[s].avail.includes(c)) out.push([s, c]);
        })
      );
    }
    return out;
  };
  /* 18.23 (Chris, 7 Dec.): a category with more quarter-finals than courts ends its pools earlier (o.pri: rounds less for each
     category): its columns are lower, so it takes more courts in the morning, and the bottom of its last columns is kept for its
     playoffs */
  K.hOf = d => Math.max(1, K.T - ((o.pri && o.pri[divs.indexOf(d)]) || 0));
  return K;
}

/* Chris's orders of the pools (SEQ_DEF, SEQ_4G of pools-model.js) are kept strictly in the columns up to this many teams; a bigger
   pool follows its sequence loosely (o.soft) or keeps only its big matches for the end (18.24, Chris). Read by sequenceLayouts of
   build.js too. A typed order is always kept strictly. */
const STRICT_ORDER_UPTO = 4;

/* A pool of this many teams or more needs two courts at once most rounds (with one court, some teams would sit out 3 rounds): the
   column layouts may give it pairs of courts (o.pair). */
const PAIR_FROM = 7;

/* packTape, step 1: the jobs, one per pool, in the order of the categories tried (the largest pools first when asked).
   In the columns, a fixed order (Chris's for a pool of 4, an order the organizer typed) is kept strictly up to 4 teams, and for a
   typed order whatever the size. A bigger pool that has one of Chris's orders (5, 6, 7, 9, the crossed 8) is NOT held to it here
   (j.ord is turned off below), while packPools keeps every fixed order strictly.
   18.24 (Chris, 1 and 2 Dec.: "fix the sequences", "you keep the big match for the end"): with o.soft, in every pool the matches kept
   for the end (the last round of his sequence, else 1 vs 2 and the match that decides who qualifies) are never played while another
   match of the pool is still to come, and a bigger pool that has one of his sequences follows it as he does on his own grids: never
   more than a few matches ahead of the first one still to play. The best layouts are built both ways; the ranking keeps the
   sequence unless it costs a later end, a category change or teams with 3 breaks in a row. */
function tapeJobs(K) {
  const { divs, slots, o } = K;
  const jobs = [];
  o.order.forEach(di => {
    const d = divs[di];
    if (!d) return;
    const ps = d.pools
      .filter(p => !isSwiss(d, p) && p.teams.length >= 2)
      .map(p => {
        const gp = poolMatches(d, p);
        /* o.from (tapeBackward, backStarts): the round its category starts, later than asked when its bracket is short */
        const st = Math.max(startSlot(slots, d, p), (o.from && o.from[di]) || 0);
        return { d, p, gp, ord: poolOrd(d, p, gp), M: gp.length, st, pace: poolPace(p.teams.length, K.mp, K.wide) };
      });
    if (o.big) ps.sort((a, b) => b.M - a.M);
    jobs.push(...ps);
  });
  jobs.forEach(j => {
    j.key = j.d.id + '/' + j.p.id;
    j.sq = !!j.gp.ord && j.p.teams.length > STRICT_ORDER_UPTO && !poolSpec(j.d, j.p).seq;
    if (j.p.teams.length > STRICT_ORDER_UPTO && !poolSpec(j.d, j.p).seq) {
      j.soft = j.sq && !!o.soft;
      j.ord = false;
    }
    j.tailAt = lastRoundAt(j.d, j.p, j.gp);
    j.tailFrom = o.soft ? j.tailAt : j.gp.length;
  });
  return jobs;
}

/* Where the last round of a pool starts in its matches gp (poolMatches): the matches kept for the end. One of Chris's orders ends on
   a round of his own, its last matches that share no team (2 vs 3 alone in a pool of 4 with two qualifiers, four matches in the
   crossed pool of 8); any other pool keeps its big matches (gp.tail: 1 vs 2 and the match that decides who qualifies). Never the
   whole pool. Read by the columns (tapeJobs) and by tighten, which gives atOnce, the matches the category can play at once: four
   last matches with teams to play and referee only three at a time are not one round, the last three are (18.153: 8 teams in one
   crossed pool ended 45 minutes later with 1 vs 2 alone in a round of its own). */
function lastRoundAt(d, p, gp, atOnce = Infinity) {
  let tl = gp.tail || 0;
  if (gp.ord && !poolSpec(d, p).seq) {
    const seen = new Set();
    tl = 0;
    for (let i = gp.length - 1; i >= 0; i--) {
      const [a, b] = gp[i];
      if (seen.has(a) || seen.has(b)) break;
      seen.add(a);
      seen.add(b);
      tl++;
    }
    tl = Math.min(tl, atOnce);
  }
  return gp.length - Math.min(tl, Math.max(0, gp.length - 1));
}

/* The matches a category can play at once and still referee (refRoom, as the placers): the whole tournament together with « referees
   from another pool », any number with « Accept matches without a referee ». */
function roomOf(ev, divs, did) {
  const rc = noRefMax(ev) === Infinity ? Infinity : refCap(ev);
  return refRoom(
    divs.filter(d => refWide(ev) || d.id === did).reduce((a, d) => a + d.teams.length, 0),
    rc
  );
}

/* lastRoundAt with that room: where the last round a pool can really play starts. Read by tighten and by keepOrders (build.js). */
const lastRoundOf = (ev, divs, d, p) => lastRoundAt(d, p, poolMatches(d, p), roomOf(ev, divs, d.id));

/* packTape, step 2: each pool sets aside its cells (j.cells): preferred courts first (their own snake), then the shared tape; with
   o.rect, Chris's blocks (tapeBlocks). */
function tapeReserve(K, jobs) {
  const { o, slots, owner, resv } = K;
  const PT = {};
  jobs.forEach(j => {
    const pc = K.pcOf(j.d);
    if (pc.length && !PT[j.d.id]) PT[j.d.id] = { cells: K.tape(pc, o.dir), i: 0, courts: pc };
  });
  /* 18.27 (Chris, 8 Dec.: "I put Masculin on 1-4 and it goes to other courts"): when the courts asked for a category are enough for
     its pool matches, the category plays its pools on them and nowhere else; and whatever the order tried, they are set aside for it
     first */
  const need = {};
  jobs.forEach(j => (need[j.d.id] = (need[j.d.id] || 0) + j.M));
  jobs.forEach(j => {
    const P = PT[j.d.id];
    j.fits = !!P && need[j.d.id] <= P.cells.filter(([s2]) => s2 >= j.st).length;
  });
  if (o.rect) tapeBlocks(K, jobs);
  else {
    const G = { cells: K.tape(K.allCourts, o.dir), i: 0 };
    /* 18.23, priority variants: the courts a category asked for are set aside first, whatever the order tried */
    jobs.forEach(j => {
      j.need = j.M;
      j.cells = [];
      const P = PT[j.d.id];
      if (P) {
        const r = tapeTake(K, j, P.cells, P.i, j.need, P.courts);
        P.i = r.i;
        j.cells.push(...r.got);
        j.need -= r.got.length;
      }
    });
    jobs.forEach(j => {
      if (j.need > 0) {
        const r = tapeTake(K, j, G.cells, G.i, j.need, K.allCourts);
        G.i = r.i;
        j.cells.push(...r.got);
      }
    });
  }
  K.byKey = {};
  jobs.forEach(j => (K.byKey[j.key] = j));
  if (o.pri && !o.rect)
    jobs.forEach(j => {
      const h = K.hOf(j.d);
      if (h >= K.T) return;
      new Set(j.cells.map(x => x[1])).forEach(c => {
        for (let s = h; s < K.T; s++) if (!owner[s][c] && slots[s].avail.includes(c)) resv[s][c] = j.d.id;
      });
    });
}

/* The next cells of a tape a pool sets aside, from i on, up to need. Pools of 7 and more need two courts at once most rounds (with one
   court, some teams would sit out 3 rounds): with o.pair they take the cell beside each one they take (the next column of the tape,
   same round). */
function tapeTake(K, j, list, from, need, courts) {
  const { owner, slots } = K;
  const got = [];
  const pair = K.o.pair && j.p.teams.length >= PAIR_FROM;
  const h = K.hOf(j.d);
  let i = from;
  for (; i < list.length && got.length < need; i++) {
    const [s, c] = list[i];
    if (owner[s][c] || s < j.st || s >= h) continue;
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
}

/* Where a block goes (tapeBlocks): the earliest first round, then the nearest to its category's other pools, then the side the snake
   starts from. The weights only make each one count before the next (a block never spans 1000 rounds nor 100 courts). */
const BLOCK_RANK = { round: 1000, near: 10 };

/* Blocks (Chris's grid, o.rect): each pool on its own courts side by side, as many as a third of its teams (5 → 1 court, 6 to 8 → 2),
   placed where the courts free up first, next to the other pools of its category, on its preferred courts when it has some. The
   columns are then as high as the highest block. */
function tapeBlocks(K, jobs) {
  const { nC, o, slots, owner } = K;
  const sky = Array(nC).fill(0);
  const lastC = {};
  jobs.forEach(j => {
    const n = j.p.teams.length;
    /* o.wide: one court more for a pool of 5 or more beside other pools (a referee comes from them), and never fewer than the pool
       can referee itself with the tournament's courts per referee team */
    const w = Math.min(
      nC,
      o.wide ? Math.max(refRoom(n, 1) + (n >= 5 && j.d.pools.length > 1 ? 1 : 0), refRoom(n, K.rc)) : refRoom(n, o.noRef ? Infinity : 1)
    );
    const pc = K.pcOf(j.d);
    let best = null;
    for (const strict of pc.length >= w ? [true, false] : [false]) {
      if (best) break;
      for (let c0 = 0; c0 + w <= nC; c0++) {
        const win = Array.from({ length: w }, (_, i) => c0 + i);
        if (strict && !win.every(c => pc.includes(c))) continue;
        const r0 = Math.max(j.st, ...win.map(c => sky[c]));
        const near = lastC[j.d.id] === undefined ? 0 : Math.abs(c0 - lastC[j.d.id]);
        const key = r0 * BLOCK_RANK.round + near * BLOCK_RANK.near + (o.dir ? nC - c0 : c0);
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
  K.T = Math.max(1, ...sky);
}

/* packTape, step 3: all pools play together, round by round. Each pool first uses its own cells; a cell its owner cannot use right
   now (rest rule, late start, pool finished) goes at once to another pool: same category first, then the closest courts. After the
   planned height every court is free; a pool keeps to its category's courts when it can. */
function tapePlay(K, jobs) {
  const { divs, slots, o, wide, rc } = K;
  K.lastDiv = Array(K.nC).fill(null);
  jobs.forEach(j => {
    j.pend = j.gp.map(([h, a], si) => ({ h, a, si }));
    j.last = {};
    j.at = {};
    j.courts = new Set();
    /* a category of one pool referees itself: as many matches at once as its free teams cover (JF, 12 Dec. 2026: 5 teams and 2
       courts per referee team play 2 matches at once). Beside other pools, a referee may come from them. */
    j.cap = j.d.pools.length > 1 || wide ? poolCap(j.p.teams.length, wide || o.noRef) : refRoom(j.p.teams.length, rc);
    j.win = Math.max(SEQ_AHEAD, j.cap + 1); /* how many matches ahead of its sequence a pool may go */
    j.cols = new Set(j.cells.map(x => x[1]));
    j.first = j.cells.length ? Math.min(...j.cells.map(x => x[0])) : Infinity;
    j.pc = K.pcOf(j.d);
  });
  /* A category plays no more matches at once than its free teams can referee (Chris's model: a referee comes from the pool, else
     from the category); with referees from anywhere the whole tournament is the group. */
  const all = {
    id: '',
    room: refRoom(
      divs.reduce((n, d) => n + d.teams.length, 0),
      rc
    )
  };
  K.groups = {};
  divs.forEach(d => (K.groups[d.id] = wide ? all : { id: d.id, room: refRoom(d.teams.length, rc) }));
  K.shareOf = {};
  for (let s = 0; s < slots.length && jobs.some(j => j.pend.length); s++) {
    const live = jobs.filter(j => j.pend.length && s >= j.st);
    if (!live.length) continue;
    if (o.share) tapeShare(K, live, slots[s].avail.length);
    const rowN = new Map(live.map(j => [j, 0]));
    const divN = {}; /* matches of each category this round */
    const R = {
      divN,
      room: j => Math.min(j.cap - rowN.get(j), K.groups[j.d.id].room - (divN[K.groups[j.d.id].id] || 0)),
      count: j => {
        rowN.set(j, rowN.get(j) + 1);
        divN[j.d.id] = (divN[j.d.id] || 0) + 1;
        if (wide) divN[''] = (divN[''] || 0) + 1;
      }
    };
    /* own cells first, the pools with the most rounds left choosing first */
    live
      .sort((a, b) => tapeRowsLeft(b, s) - tapeRowsLeft(a, s))
      .forEach(j => {
        const mine = slots[s].avail.filter(c => K.owner[s][c] === j.key && !K.taken[s].has(c));
        if (!mine.length) return;
        mine.sort((a, b) => (j.courts.has(b) ? 1 : 0) - (j.courts.has(a) ? 1 : 0) || a - b);
        tapeChoose(K, j, s, Math.min(mine.length, R.room(j))).forEach((x, i) => {
          tapePut(K, j, x, s, mine[i]);
          R.count(j);
        });
      });
    tapeFreeCells(K, jobs, live, s, R);
  }
}

/* With o.soft, a pool that follows one of Chris's sequences plays no match more than this many places ahead of the first one still to
   play (18.24, Chris: « never more than a few matches ahead », as on his grids), or one more than it plays at once. The reason for 4
   was not recorded. */
const SEQ_AHEAD = 4;

/* The rounds a pool still needs from round s: until its start, then its matches left at its pace. */
const tapeRowsLeft = (j, s) => Math.max(0, j.st - s) + Math.ceil(j.pend.length / j.pace);

/* share: each round, the courts open are shared by the categories playing, by the matches each has left (a category that starts later
   gets more) */
function tapeShare(K, live, n) {
  const { shareOf } = K;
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
}

/* A match of pool j on court c at round s. */
function tapePut(K, j, x, s, c) {
  j.pend.splice(j.pend.indexOf(x), 1);
  [x.h, x.a].forEach(t => {
    (j.at[t] = j.at[t] || new Set()).add(s);
    j.last[t] = Math.max(s, j.last[t] ?? -1);
    K.busyAt[s].add(t);
  });
  K.taken[s].add(c);
  j.courts.add(c);
  K.lastDiv[c] = j.d.id;
  K.placed.push({
    h: x.h,
    a: x.a,
    pool: j.p.id,
    div: j.d.id,
    pk: j.key,
    s,
    c,
    tl: x.si >= j.tailFrom,
    big: x.si >= j.tailAt,
    si: x.si,
    sw: j.soft ? j.win : 0,
    sq: j.sq
  });
}

/* Which match of a pool plays next in the columns (tapeChoose, when its order is not fixed): the highest score first. Each team adds
   the rounds it has waited (firstOfDay for its first match of the day) and matchesLeft for each match it still has; a match later in
   the pool's order loses `order` per place; a team about to sit out its longWait-th round adds longWaitFirst (Chris: never 3 breaks in
   a row). The reason for these values was not recorded. */
const PICK = { firstOfDay: 3, matchesLeft: 0.6, order: 0.01, longWait: 3, longWaitFirst: 20 };

/* The next matches a pool can play at round s, k at most (strictly in order when j.ord: a pool of up to 4 teams with a fixed order,
   or an order the organizer typed; otherwise the teams that waited longest). */
function tapeChoose(K, j, s, k) {
  const { slots, busyAt, mp } = K;
  const got = [];
  const here = new Set();
  const { pend, last } = j;
  const tired = t => !!j.at[t] && inRowSlots(j.at[t], s, slots) > mp;
  const ok = x =>
    !(
      here.has(x.h) ||
      here.has(x.a) ||
      busyAt[s].has(x.h) ||
      busyAt[s].has(x.a) ||
      tired(x.h) ||
      tired(x.a) ||
      tooEarly(x.h, slots[s].t) ||
      tooEarly(x.a, slots[s].t)
    );
  const add = x => {
    got.push(x);
    here.add(x.h);
    here.add(x.a);
  };
  if (j.ord) {
    for (const x of pend) {
      if (got.length >= k) break;
      if (pend.some(y => y.si < x.si && !got.includes(y))) break;
      if (ok(x)) add(x);
    }
    return got;
  }
  /* the big matches wait for the rest of the pool, and keep their own order */
  const endOk = x => x.si < j.tailFrom || !pend.some(y => (y.si < j.tailFrom || (j.soft && y.si < x.si)) && !got.includes(y));
  const LN = {};
  pend.forEach(y => {
    LN[y.h] = (LN[y.h] || 0) + 1;
    LN[y.a] = (LN[y.a] || 0) + 1;
  });
  const left = t => LN[t] || 0;
  const waited = t => (last[t] === undefined || slots[last[t]].day !== slots[s].day ? PICK.firstOfDay : s - last[t]);
  const win = j.soft ? j.win : Infinity; /* soft: only among the next matches of the sequence */
  const lim = pend.length ? pend[0].si + win : 0; /* the first match still to play sets how far ahead the pool may go */
  while (got.length < k) {
    let bx = null;
    let bs = -Infinity;
    for (const x of pend) {
      if (got.includes(x)) continue;
      if (x.si > lim) break;
      if (!ok(x) || !endOk(x)) continue;
      let sc = waited(x.h) + waited(x.a) + (left(x.h) + left(x.a)) * PICK.matchesLeft - x.si * PICK.order;
      /* a team about to sit out a 3rd round plays first */
      [x.h, x.a].forEach(t => {
        if (waited(t) >= PICK.longWait) sc += PICK.longWaitFirst;
      });
      if (sc > bs) {
        bs = sc;
        bx = x;
      }
    }
    if (!bx) break;
    add(bx);
  }
  return got;
}

/* share: how many teams of the pool would sit out 3 rounds in a row (refereeing included) if the pool rested round s, counting the
   rounds until each team's next match when the pool then plays on (fixed order) */
function tapeUrgency(K, j, s) {
  if (!K.o.share) return 0;
  let n = 0;
  const mb = maxBreak(K.ev);
  const seen = new Set();
  j.pend.forEach((x, k) =>
    [x.h, x.a].forEach(t => {
      if (seen.has(t)) return;
      seen.add(t);
      const l = j.last[t];
      if (l === undefined || K.slots[l].day !== K.slots[s].day) return;
      const g = s - l - 1 + (j.ord ? k : 0);
      if (g + 1 > mb && g <= mb) n++;
    })
  );
  return n;
}

/* Which pool takes a cell still free in the columns (tapeFreeCells), compared in this order: the category of the cell (its own, a
   free cell, another's; offPref more when the court is not one its category asked for), then how long the pool still needs (with
   o.share, `urgent` less for each team about to sit out a long break), then the distance to its courts. A pool that has no court
   yet only starts when its own cells come within earlyRounds rounds. The reason for these values was not recorded. */
const CELL_RANK = { offPref: 1.5, urgent: 100, earlyRounds: 2 };

/* The cells still free at round s go to the pools that can play, one by one. o.share: each category first takes at most its share of
   the courts (by its matches), so its pools take turns on them; the courts still free then go to anyone (3 pools of 4 on 2 courts: 2
   pools play, 1 rests, in turn). */
function tapeFreeCells(K, jobs, live, s, R) {
  const { o, slots, owner, taken, resv, byKey, lastDiv, shareOf, T } = K;
  const late = s >= T;
  const nxt = new Map();
  /* each pool's next playable match, recomputed only when it plays */
  const next = j => {
    if (!nxt.has(j)) nxt.set(j, tapeChoose(K, j, s, 1)[0] || null);
    return nxt.get(j);
  };
  const dist = (j, c) => {
    const ref = j.courts.size ? j.courts : j.cols;
    return ref.size ? Math.min(...[...ref].map(y => Math.abs(y - c))) : 0;
  };
  for (const lim of o.share ? [true, false] : [false])
    for (let guard = 0; guard < K.nC; guard++) {
      const free = slots[s].avail.filter(c => !taken[s].has(c));
      if (!free.length) break;
      let best = null;
      const cand = live.filter(j => R.room(j) > 0 && j.pend.length && next(j) && (!lim || (R.divN[j.d.id] || 0) < shareOf[j.d.id]));
      const rr = new Map(cand.map(j => [j, -tapeRowsLeft(j, s)]));
      if (!cand.length) break;
      for (const c of free) {
        const ow = owner[s][c] && byKey[owner[s][c]];
        const owDiv = ow ? ow.d.id : late ? lastDiv[c] : null;
        for (const j of cand) {
          /* a pool does not start early only to wait for its own courts (long breaks) */
          if (!late && !j.courts.size && !(j.first <= s + CELL_RANK.earlyRounds)) continue;
          if (resv[s][c] && resv[s][c] !== j.d.id) continue; /* kept for the playoffs of the category that ends early */
          const inPref = !j.pc.length || j.pc.includes(c);
          if (!inPref && j.fits && !late) continue;
          const same = owDiv === j.d.id;
          const cls = same ? 0 : !owDiv ? 1 : 2;
          if (cls === 2 && o.fill === 'div' && !late) continue;
          /* share: a pool whose next match has a team about to sit out a 3rd round plays first; no columns, dir 1: categories in
             order, side by side */
          const key = [
            cls + (inPref ? 0 : CELL_RANK.offPref),
            o.share
              ? (o.share === 2 ? -rr.get(j) : rr.get(j)) - tapeUrgency(K, j, s) * CELL_RANK.urgent
              : !T && o.dir
                ? jobs.indexOf(j)
                : rr.get(j),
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
      tapePut(K, best.j, best.x, s, best.c);
      R.count(best.j);
      nxt.delete(best.j);
    }
}

/* What the build reads of a layout of packTape besides its matches: the longest wait of a category before its first match (in
   rounds). */
function tapeFacts(divs, slots, placed, o) {
  /* a start planned later (o.from: tapeBackward, backStarts) is not a wait */
  const wait = Math.max(
    0,
    ...divs.map((d, i) => {
      const l = placed.filter(x => x.div === d.id).map(x => x.s);
      return l.length ? Math.min(...l) - Math.max(startSlot(slots, d), (o && o.from && o.from[i]) || 0) : 0;
    })
  );
  return { wait };
}

/* Each category its own block of courts side by side, sized by its pool matches (categories with the same net next to each other).
   Only when no category asked for courts and every category can have at least one. */
function autoSplit(ev, divs, slots) {
  const nC = slotCourts(slots, true);
  const load = poolLoad(divs);
  const tot = load.reduce((a, x) => a + x, 0);
  const NA = netAllow(ev);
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
      /* C: courts of this net height, all among the courts every day has (netAllow) */
      const own = i => prefOf(divs[i], evCourts(ev, true)).filter(c => C.includes(c));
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
    /* a category outside every block (no teams yet): no split */
    return divs.length >= 2 && out.every(x => x.length) ? out : null;
  }
  /* a category with nothing to place would hold a court for nothing.
     Preferred courts are read raw here, on purpose for now: a category that asked for courts turns the automatic split off even when
     none of them exists any more (courts removed since), while prefOf, the reader, would say it asked for nothing. Making the two
     agree changes the schedules of such a tournament, so it is left as it is (CLAUDE.md, Known debt). */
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

/* The pool matches of each category the column layouts place (Swiss rounds are reserved apart). */
const poolLoad = divs =>
  divs.map(d => d.pools.reduce((a, p) => a + (isSwiss(d, p) || p.teams.length < 2 ? 0 : poolMatches(d, p).length), 0));

/* 18.127 (Rayan, 19 Dec. 2026, on Chris's 51 teams: « blocs parfaits », even with a few more teams waiting 3 rounds). Chris's grids
   put the smallest category on the block of a bigger one: they share its courts, one after the other (his 7 Women B on the Coed's
   courts 7 and 8). The same blocks as autoSplit, with the category of fewest pool matches joining the block of another category
   of the same net height (each tried); the shared block is sized by the matches of both, and the order of the column layouts
   tried decides which of the two plays first. Never with « Toutes les catégories commencent dès l'ouverture » (one of the two
   would start later) nor when the nets split the courts or a category asked for its courts. On his 51 teams: 4 courts for the men,
   4 for the Coed and the Women B, 2 for the Women A, one category change in the whole pool phase. Splits as autoSplit returns. */
function pairSplits(ev, divs, slots) {
  const nC = slotCourts(slots, true);
  const load = poolLoad(divs);
  if (allStart(ev) || netAllow(ev) || divs.length < 3 || divs.length - 1 > nC || load.some(x => !x)) return [];
  if (divs.some(d => (d.prefCourts || []).length)) return [];
  const small = load.indexOf(Math.min(...load));
  const order = divs.map((d, i) => i).sort((a, b) => netOf(divs[b]).localeCompare(netOf(divs[a])) || a - b);
  const units = order.filter(i => i !== small);
  return units
    .filter(j => netOf(divs[j]) === netOf(divs[small]))
    .map(j => {
      const n = shareCourts(
        units.map(i => load[i] + (i === j ? load[small] : 0)),
        nC
      );
      if (!n) return null;
      const out = [];
      let c = 0;
      units.forEach((i, k) => {
        out[i] = Array.from({ length: n[k] }, (_, x) => c + x);
        c += n[k];
      });
      out[small] = out[j];
      return out;
    })
    .filter(Boolean);
}

/* How many of the categories that would play their first playoff round in waves are each tried alone ending their pools earlier
   (then all of them together). The reason for 3 was not recorded. */
const PRIORITY_ALONE = 3;

/* Which categories should end their pools earlier, and by how many rounds (lists of rounds per category, one list per variant tried).
   A category qualifies when its first playoff round has more matches than it has courts (the courts it asked for, else its share
   of the courts at the height T): that round then takes several waves, each as long as a match of that round. */
function poPriority(ev, divs, T, slot) {
  const nC = evCourts(ev);
  const first = N => bracketShape(N)[0] || { m: 0, left: 2 };
  const need = divs.map(d => {
    const M = d.pools.filter(p => !isSwiss(d, p) && p.teams.length >= 2).reduce((a, p) => a + poolMatches(d, p).length, 0);
    if (!M) return 0;
    const a = first(Math.max(0, Math.min(mainSeats(d), d.teams.length)));
    const b = first(Math.max(0, consSeats(d)));
    const m1 = a.m + b.m;
    if (m1 < 2) return 0;
    const pc = prefOf(d, nC).length;
    const c = pc || Math.max(1, Math.round(M / Math.max(1, T)));
    if (m1 <= c) return 0;
    return Math.ceil(((Math.ceil(m1 / c) - 1) * roundMin(d, roundKey(a.left))) / slot);
  });
  const idx = need.map((e, i) => (e > 0 ? i : -1)).filter(i => i >= 0);
  if (!idx.length) return [];
  const out = idx.slice(0, PRIORITY_ALONE).map(i => need.map((e, k) => (k === i ? e : 0)));
  if (idx.length > 1) out.push(need.slice());
  return out;
}

/* With more than 4 categories every order of the categories cannot be tried: this many orders are drawn, always the same ones
   for a number of categories (the same tournament gives the same schedule). Part of how wide the search is, with the table
   SEARCH of build.js. kept: how many of the orders drawn or listed are kept after a quick try of each. blocks: Chris's blocks of
   courts per pool are tried with the first this many orders only. The reason for these values was not recorded. */
const TAPE_ORDERS = { draws: 30, seed: 4242, kept: 4, blocks: 6 };

/* The layouts tried: pool-phase heights from the minimum up, both snake directions, several category orders
   (same net height together, the original order, early divisions first, largest first, a few shuffles). */
function tapeOptions(ev, divs, slots, pickOrders) {
  const Ts = tapeHeights(ev, divs, slots);
  const orders = tapeOrders(divs, Ts, pickOrders);
  const fills = divs.length > 1 ? ['div', 'all'] : ['div'];
  return [...tapeLayouts(divs, slotCourts(slots), orders, Ts, fills), ...tapePriorities(ev, divs, slots, orders, Ts, fills)];
}

/* How many heights of columns are tried above the lowest (T0) and above Chris's own (T1): reason not recorded. */
const TAPE_HEIGHTS = { above: 3, aboveBlocks: 1 };

/* The heights of the columns tried (in rounds): T0 the fewest rounds that hold every pool match and let each pool end at its own
   pace (a third of its teams on court at once), a few more above it, and T1, Chris's layout with each pool at a third of its teams
   (its own referees). */
function tapeHeights(ev, divs, slots) {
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
  const mp = inRowAim(ev);
  let T1 = T0;
  divs.forEach(d =>
    d.pools.forEach(p => {
      if (isSwiss(d, p) || p.teams.length < 2) return;
      const M = poolMatches(d, p).length;
      T0 = Math.max(T0, Math.min(slots.length, startSlot(slots, d, p) + Math.ceil(M / poolPace(p.teams.length, mp, refWide(ev)))));
      T1 = Math.max(T1, Math.min(slots.length, startSlot(slots, d, p) + Math.ceil(M / refRoom(p.teams.length, 1))));
    })
  );
  const above = (T, k) => Array.from({ length: k + 1 }, (_, i) => T + i);
  return [...new Set([...above(T0, TAPE_HEIGHTS.above), ...above(T1, TAPE_HEIGHTS.aboveBlocks)].filter(t => t >= T0 && t <= slots.length))];
}

/* Every order of a list, the first element varying slowest. */
function permutations(idx) {
  const out = [];
  const perm = (l, a) => {
    if (!l.length) return void out.push(a);
    l.forEach((x, i) =>
      perm(
        l.filter((_, j) => j !== i),
        a.concat(x)
      )
    );
  };
  perm(idx, []);
  return out;
}

/* The orders of the categories tried: the original order, same net height together, early categories first, largest first,
   reversed; then every order when there are few categories (otherwise a fixed sample), each tried quickly, the best kept. No
   random draw here, so the same tournament always gets the same schedule. */
function tapeOrders(divs, Ts, pickOrders) {
  const idx = divs.map((d, i) => i);
  const st = startAtOf;
  const load = d => d.pools.reduce((a, p) => a + poolMatches(d, p).length, 0);
  const nets = {};
  divs.forEach(d => (nets[netOf(d)] = (nets[netOf(d)] || 0) + load(d)));
  const byNet = (a, b) => nets[netOf(divs[b])] - nets[netOf(divs[a])] || netOf(divs[a]).localeCompare(netOf(divs[b]));
  const orders = [
    idx,
    idx.slice().sort((a, b) => byNet(a, b) || a - b),
    idx.slice().sort((a, b) => st(divs[a]).localeCompare(st(divs[b])) || a - b),
    idx.slice().sort((a, b) => byNet(a, b) || st(divs[a]).localeCompare(st(divs[b])) || load(divs[b]) - load(divs[a])),
    idx.slice().sort((a, b) => load(divs[b]) - load(divs[a]) || a - b),
    idx.slice().reverse()
  ];
  if (divs.length > 2) {
    const keys = new Set(orders.map(o => o.join(',')));
    let pool;
    if (divs.length <= 4) pool = permutations(idx);
    else {
      const R2 = rng(TAPE_ORDERS.seed + divs.length);
      pool = [];
      for (let k = 0; k < TAPE_ORDERS.draws; k++) pool.push(idx.slice().sort(() => R2() - 0.5));
    }
    orders.push(
      ...pickOrders(
        pool.filter(o => !keys.has(o.join(',')) && keys.add(o.join(','))),
        Ts[0],
        TAPE_ORDERS.kept
      )
    );
  }
  return orders;
}

/* The column layouts for each order and height (both snake directions; the largest pools first or not, a category's cells for it
   alone or for all, columns 1 or 2 courts wide, pools of 7 and more on pairs of courts: only the options that can change
   something), then Chris's blocks of courts per pool, then no columns at all. */
function tapeLayouts(divs, nC, orders, Ts, fills) {
  const bigs = divs.some(d => new Set(d.pools.map(p => poolMatches(d, p).length)).size > 1) ? [false, true] : [false];
  const ws = nC >= 4 ? [1, 2] : [1];
  const pairs = divs.some(d => d.pools.some(p => p.teams.length >= PAIR_FROM)) && nC >= 2;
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
    if (oi >= TAPE_ORDERS.blocks) return;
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
  return out;
}

/* 18.23 (Chris, 7 Dec.: "if there are more quarter-finals than courts, make a category end earlier and play 2 rounds of quarter-finals
   on 2 courts"): the same columns with a lower one for such a category, by the length of the extra wave of its first playoff round.
   Tried for each such category alone and for all of them together; the usual ranking then says if the day really ends better. The
   place of that category in the order decides which courts it keeps: every order when there are few categories. */
function tapePriorities(ev, divs, slots, orders, Ts, fills) {
  const pri = poPriority(ev, divs, Ts[0], slotMin(ev));
  if (!pri.length) return [];
  const mp = inRowAim(ev);
  const po = orders.slice();
  const seenO = new Set(po.map(o => o.join(',')));
  if (divs.length > 2 && divs.length <= 4)
    permutations(divs.map((d, i) => i)).forEach(a => {
      if (!seenO.has(a.join(','))) {
        seenO.add(a.join(','));
        po.push(a);
      }
    });
  /* the earliest round each category's pools can end at their own pace */
  const lo = divs.map(d =>
    Math.max(
      1,
      ...d.pools
        .filter(q => !isSwiss(d, q) && q.teams.length >= 2)
        .map(q => startSlot(slots, d, q) + Math.ceil(poolMatches(d, q).length / poolPace(q.teams.length, mp, refWide(ev))))
    )
  );
  const out = [];
  po.forEach((order, oi) => {
    for (const T of Ts.slice(0, 2))
      for (const dir of [0, 1])
        for (const fill of fills)
          pri.forEach((p, pi) => {
            const pr = p.map((e, i) => Math.max(0, Math.min(e, T - lo[i])));
            if (pr.some(x => x > 0)) out.push({ order, T, dir, big: false, fill, w: 1, pair: false, oi, dT: Ts.indexOf(T), pri: pr, pi });
          });
  });
  return out;
}

/* 18.126 (Chris, 18 Dec. 2026, on his own grids of 47 and 51 teams: « valoriser de faire commencer du monde plus tard », « faire les
   quarts de finale plus tôt et en 2 rounds pour libérer d'autres terrains »). His grids are read backward from the end of the day:
     1. each category has its block of courts and plays its playoffs there, in waves (4 quarter-finals on 2 courts: 2 rounds), so the
        courts of the others stay free for their own pools and playoffs;
     2. so its pools end at the end of the day minus that playoff path (poTail): a long bracket (16 teams, 12 with byes) starts at
        opening and ends its pools first; a short one (4 teams) ends its pools last and starts later, as late as its pool matches
        allow;
     3. its block is as wide as its pool matches need between its start and the end of its pools (backShares): the men's 4 pools of
        5 over 10 rounds take 4 courts; a category that starts later lends the first rounds of its courts to the others (the shared
        tape gives them out: his Coed and Women A play their first rounds on Women B's courts).
   The layouts: the day ending E rounds after opening, from the shortest day the courts can hold (backShares) and a few rounds
   later (BACKWARD.above: 3, tried on Chris's two grids of 18 Dec. and not tuned further; without these layouts, 4 tournaments of
   the bench end later). Never with « Toutes les
   catégories commencent dès l'ouverture » (allStart), nor when a category asked for its courts (the organizer's blocks then hold)
   or the nets split the courts. Ranked apart (o.pri): only their playoffs tell (rankLayouts, build.js). */
const BACKWARD = { above: 3 };

/* The minutes of a category's playoffs on c courts: each round in as many waves as it has matches for the courts, the rounds of the
   main bracket and of the consolation counted back from the final and played together, the bronze match beside the final. */
function poTail(d, c) {
  const main = bracketShape(Math.max(0, Math.min(mainSeats(d), d.teams.length)));
  const cons = bracketShape(Math.max(0, consSeats(d)));
  let t = 0;
  for (let k = 1; k <= Math.max(main.length, cons.length); k++) {
    const a = main[main.length - k];
    const b = cons[cons.length - k];
    const m = (a ? a.m : 0) + (b ? b.m : 0) + (k === 1 && a && thirdPlace(d) ? 1 : 0);
    const len = Math.max(a ? roundMin(d, roundKey(a.left)) : 0, b ? roundMin(d, 'cons') : 0);
    t += Math.ceil(m / Math.max(1, c)) * len;
  }
  return t;
}

/* For a day of E rounds: each category's courts, the round its pools end (E minus its playoffs on those courts, in rounds) and the
   round they start (as late as its pool matches allow on its courts, never before the start asked). The courts are shared by the
   pool matches of each category, and once more by what it must play per round before its pools end (the end depends on the courts,
   through its playoffs). None when a category has no round left for its pools, or when the courts cannot hold the
   pool matches of the categories that end by a given round before it. Returns the ways to share ([] when none). */
function backShares(divs, nC, slot, cats, E) {
  const planOf = n =>
    cats.map((x, i) => {
      const end = Math.min(cats.rows, E - Math.ceil(poTail(divs[i], n[i]) / slot));
      return { end, from: Math.max(x.st, end - Math.ceil(x.M / Math.min(n[i], x.pace))), per: x.M / Math.max(1, end - x.st) };
    });
  const sound = plan =>
    plan.every((p, i) => p.end > cats[i].st) &&
    plan.every(p => plan.reduce((a, q, k) => a + (q.end <= p.end ? cats[k].M : 0), 0) <= nC * p.end);
  const n0 = shareCourts(
    cats.map(x => x.M),
    nC
  );
  const p0 = n0 && planOf(n0);
  if (!p0 || !sound(p0)) return [];
  const n1 = shareCourts(
    p0.map(p => p.per),
    nC
  );
  const p1 = n1 && planOf(n1);
  /* both are tried: by the rate, each category on courts of its own; by the matches (Chris's 4-2-2-2), the categories that end their
     pools first borrow the first rounds of the courts of one that starts later */
  const out = [{ n: n0, plan: p0 }];
  if (p1 && sound(p1) && n1.join() !== n0.join()) out.push({ n: n1, plan: p1 });
  return out;
}

function tapeBackward(ev, divs, slots) {
  const nC = slotCourts(slots);
  if (allStart(ev) || divs.length < 2 || divs.length > nC || netAllow(ev) || divs.some(d => prefOf(d, nC).length)) return [];
  const mp = inRowAim(ev);
  const slot = slotMin(ev);
  /* each category: its first round, its pool matches, how many it can play per round at its pools' pace */
  const cats = divs.map(d => {
    const ps = d.pools.filter(p => !isSwiss(d, p) && p.teams.length >= 2);
    return {
      st: startSlot(slots, d),
      M: ps.reduce((a, p) => a + poolMatches(d, p).length, 0),
      pace: ps.reduce((a, p) => a + poolPace(p.teams.length, mp, refWide(ev)), 0)
    };
  });
  if (cats.some(x => !x.M)) return [];
  cats.rows = slots.length;
  /* E1: the shortest day the courts can hold */
  let E1 = 0;
  for (let E = 1; E <= 2 * slots.length && !E1; E++) if (backShares(divs, nC, slot, cats, E).length) E1 = E;
  if (!E1) return [];
  const out = [];
  for (let E = E1; E <= E1 + BACKWARD.above; E++)
    backShares(divs, nC, slot, cats, E).forEach(r => {
      /* the blocks side by side, in the order of the list (same net height together, as autoSplit) */
      const pref = {};
      let c = 0;
      divs
        .map((d, i) => i)
        .sort((a, b) => netOf(divs[b]).localeCompare(netOf(divs[a])) || a - b)
        .forEach(i => {
          pref[divs[i].id] = Array.from({ length: r.n[i] }, (_, k) => c + k);
          c += r.n[i];
        });
      const T = Math.max(...r.plan.map(p => p.end));
      const pri = r.plan.map(p => T - p.end);
      const from = r.plan.map(p => p.from);
      /* the categories that start first take their cells first; then the list order */
      const early = divs.map((d, i) => i).sort((a, b) => from[a] - from[b] || a - b);
      [early, divs.map((d, i) => i)].forEach((order, oi) =>
        [0, 1].forEach(dir =>
          ['div', 'all'].forEach(fill => out.push({ order, T, dir, big: false, fill, w: 1, pair: false, oi, pri, from, pref, back: E }))
        )
      );
    });
  return out;
}

/* 18.126: the later starts worth trying with every column layout (build.js), read on Chris's grids the same backward way, each pool
   on its own natural width (a court per referee team: 5 teams → 1 court, 6 to 8 → 2, as his blocks, tapeBlocks): a category takes
   as many rounds as its longest pool, then its playoffs on those courts in waves (poTail); the day lasts as long as the longest
   category; a category starts that day's end, minus its playoffs, minus its rounds (never before the start asked). Tried for a
   day 1 and 2 rounds shorter: the courts a late category leaves free in the morning let the others end sooner (the longest day
   itself was never kept on Chris's grids, and each day tried makes a build about a tenth longer). His 51 teams: the 7 Women B
   start at 11:30 on 2 courts, as on his grid (10:45), and the day ends 15 minutes sooner than with every category at opening.
   Lists of rounds, one per category; only those where a category starts later than asked, each once. */
function backStarts(ev, divs, slots) {
  if (allStart(ev) || divs.length < 2) return [];
  const slot = slotMin(ev);
  const cat = divs.map(d => {
    const ps = d.pools.filter(p => !isSwiss(d, p) && p.teams.length >= 2);
    const w = ps.map(p => refRoom(p.teams.length, 1));
    const rows = Math.max(0, ...ps.map((p, k) => Math.ceil(poolMatches(d, p).length / w[k])));
    const width = w.reduce((a, x) => a + x, 0);
    return { st: startSlot(slots, d), rows, tail: Math.ceil(poTail(d, width) / slot) };
  });
  const E1 = Math.max(...cat.map(x => x.st + x.rows + x.tail));
  const seen = new Map();
  for (let E = E1 - 1; E >= E1 - 2; E--) {
    const from = cat.map(x => Math.min(slots.length - 1, Math.max(x.st, E - x.tail - x.rows)));
    if (from.some((f, i) => f > cat[i].st)) seen.set(from.join(), from);
  }
  return [...seen.values()];
}

/* How many swaps of two matches the polishing tries, per pool match. Part of how wide the search is, with the table SEARCH of
   build.js. The reason for this value was not recorded. */
const POLISH_TRIES = 80;

/* The rounds a team plays in (ms: its matches), in order: a handful of numbers sorted in place (asked four times per swap that
   polish tries). */
function playedRounds(ms) {
  const l = [];
  for (const x of ms) {
    let i = l.length;
    while (i > 0 && l[i - 1] > x.s) {
      l[i] = l[i - 1];
      i--;
    }
    l[i] = x.s;
  }
  return l;
}

/* What polish holds against the rounds l a team plays in: Infinity for two matches in one round, WAIT_COST.inRow for each match over
   the most a team plays in a row (mp), and for a wait longer than WAIT_COST.free rounds, WAIT_COST.wait times the square of what
   exceeds it (Chris: never 3 breaks in a row). These weights are the pool placers' own (see the known limits at the top); their
   reason was not recorded. */
const WAIT_COST = { inRow: 1000, wait: 20, free: 2 };

function waitCost(l, slots, mp) {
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
      if (++run > mp) c += WAIT_COST.inRow;
    } else {
      run = 1;
      if (g > WAIT_COST.free) c += WAIT_COST.wait * (g - WAIT_COST.free) * (g - WAIT_COST.free);
    }
  }
  return c;
}

/* A round where the category has too few free teams to referee all its matches costs this much to polish. Part of the weights of
   the pool placers (see the known limits at the top); the reason for 500 was not recorded. */
const POLISH_NO_REF = 500;

/* Polish one layout without changing which category plays on which court and when: inside a category, two matches swap
   their slots (same pool or another pool of the category) when that shortens the longest waits (never 3 matches in a row,
   never a team twice in a round, always a free team of the category to referee, Chris's fixed orders untouched). */
function polish(ev, slots, r, R, divs) {
  const mp = inRowAim(ev);
  const by = {};
  r.placed.forEach(x => (by[x.div] = by[x.div] || []).push(x));
  Object.entries(by).forEach(([did, L0]) => {
    const L = L0.filter(x => !(r.ordKeys && r.ordKeys.has(x.pk)));
    if (L.length < 3) return;
    const nT = (divs.find(d => d.id === did) || { teams: [] }).teams.length;
    polishCategory(slots, mp, L0, L, nT, R);
  });
}

/* The rules of its pool a swap may break (polish), as a question per pool: the big matches stay at the end of their pool (18.24), and
   a pool that follows a sequence stays close to its order. Which pools have big matches kept for the end, and which follow a
   sequence, is worked out once: a swap changes neither, and most pools have none, so the checks are skipped for them. */
function poolRulesBroken(byPk) {
  const hasTail = {};
  const seqOf = {};
  for (const pk in byPk) {
    hasTail[pk] = byPk[pk].some(x => x.tl);
    const w = byPk[pk].filter(x => x.sw);
    if (w.length) seqOf[pk] = w.map((x, i) => ({ x, i }));
  }
  const tailEarly = l => {
    let endS = Infinity;
    for (const x of l) if (x.tl) endS = Math.min(endS, x.s);
    return l.some(x => !x.tl && x.s > endS);
  };
  /* its matches by round, in their first order among equals: a swap moves two of them, so the list kept sorted from the last
     question is nearly sorted, and an insertion sort is quicker there than a sort (polish asks this for every swap) */
  const offOrder = w => {
    for (let j = 1; j < w.length; j++) {
      const y = w[j];
      let k = j - 1;
      while (k >= 0 && (w[k].x.s > y.x.s || (w[k].x.s === y.x.s && w[k].i > y.i))) w[k + 1] = w[k--];
      w[k + 1] = y;
    }
    let mx = -1;
    let cur = -1;
    let curS = -1;
    for (const { x } of w) {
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
  return pk => (hasTail[pk] && tailEarly(byPk[pk])) || (!!seqOf[pk] && offOrder(seqOf[pk]));
}

/* polish, for one category: L0 its matches, L those it may swap (not in a fixed order), nT its number of teams. The cost is a sum per
   team (long waits, too many in a row, waitCost) plus a sum per round, and a swap moves two matches between two rounds: only the
   teams of those two matches and the rules of their pools are worked out again (it was the whole category at every swap, the
   slowest part of a build). */
function polishCategory(slots, mp, L0, L, nT, R) {
  const byPk = {};
  const byT = {};
  for (const x of L0) {
    (byPk[x.pk] = byPk[x.pk] || []).push(x);
    for (const t of [x.h, x.a]) (byT[t] = byT[t] || []).push(x);
  }
  const poolBad = poolRulesBroken(byPk);
  const teamCost = t => waitCost(playedRounds(byT[t]), slots, mp);
  const rowN = {};
  const tc = {};
  for (const x of L0) rowN[x.s] = (rowN[x.s] || 0) + 1;
  let cur = Object.keys(byPk).some(poolBad) ? Infinity : 0;
  for (const s in rowN) if (nT - 2 * rowN[s] < rowN[s]) cur += POLISH_NO_REF;
  for (const t in byT) {
    tc[t] = teamCost(t);
    cur += tc[t];
  }
  if (!cur || cur === Infinity) return;
  const sw = (a, b) => {
    [a.s, b.s] = [b.s, a.s];
    [a.c, b.c] = [b.c, a.c];
  };
  const early = (x, s) => tooEarly(x.h, slots[s].t) || tooEarly(x.a, slots[s].t);
  for (let it = 0; it < POLISH_TRIES * L.length && cur > 0; it++) {
    const a = L[Math.floor(R() * L.length)];
    const b = L[Math.floor(R() * L.length)];
    if (a === b || a.s === b.s || early(a, b.s) || early(b, a.s)) continue;
    sw(a, b);
    let v = poolBad(a.pk) || (b.pk !== a.pk && poolBad(b.pk)) ? Infinity : cur;
    const four = [a.h, a.a, b.h, b.a];
    const nc = [];
    if (v !== Infinity)
      for (let k = 0; k < 4; k++) {
        if (four.indexOf(four[k]) < k) continue;
        nc[k] = teamCost(four[k]);
        v += nc[k] - tc[four[k]];
      }
    if (v <= cur) {
      cur = v;
      nc.forEach((c, k) => {
        tc[four[k]] = c;
      });
    } else sw(a, b);
  }
}

/* 18.139 (Rayan: « Pourquoi on ne peut pas grouper les 3 matchs en jaune qui font changer de filet? »). A category with fewer courts
   than its pools need borrows cells left free by the others, and the placers take the earliest ones, spread over several courts:
   each borrowed match changes the category, often the net, twice on its court. regroup moves those matches, one at a time, to a
   free cell or into another match's cell (the two swap), wherever that lowers the category changes of the courts. A move is kept
   only when the layout's quick vector gets better (objCmp: never a later day, final, pool or referee shortage to group) and no
   team it touches waits longer or plays more in a row (waitCost). Pools whose order is fixed (Chris's orders, sequences, the big
   matches at the end) are left alone. Inside: regroupEdges. Returns a new layout, or null when nothing was gained; build.js
   completes it as one more candidate, so the judge keeps it only when the whole schedule is better (a build only gains options). */
const REGROUP_TRIES = 4000; /* evaluations per layout: a guard far above what a day of 10 courts asks; set by hand */

/* The matches next to a category change on their court (L: the layout's matches): the only ones regroup tries to move. */
function regroupEdges(L, slots) {
  const seq = {};
  L.slice()
    .sort((a, b) => a.s - b.s)
    .forEach(x => (seq[slots[x.s].day + ':' + x.c] = seq[slots[x.s].day + ':' + x.c] || []).push(x));
  const out = new Set();
  Object.values(seq).forEach(l => {
    for (let i = 1; i < l.length; i++)
      if (l[i].div !== l[i - 1].div) {
        out.add(l[i]);
        out.add(l[i - 1]);
      }
  });
  return [...out];
}

function regroup(ev, divs, slots, r) {
  const mp = inRowAim(ev);
  const locked = new Set(r.placed.filter(x => x.tl || x.sw).map(x => x.pk));
  const t = Object.assign({}, r, { placed: r.placed.map(x => Object.assign({}, x)) });
  const L = t.placed;
  const movable = x => !locked.has(x.pk) && !(r.ordKeys && r.ordKeys.has(x.pk));
  const byT = {};
  for (const x of L) for (const tm of [x.h, x.a]) (byT[tm] = byT[tm] || []).push(x);
  const tCost = tm => waitCost(playedRounds(byT[tm].slice().sort((a, b) => a.s - b.s)), slots, mp);
  const early = (x, s) => tooEarly(x.h, slots[s].t) || tooEarly(x.a, slots[s].t);
  quickScore(ev, divs, slots, t);
  const q0 = r.q ? r.q.slice() : t.q.slice();
  let cur = t.q;
  let tries = 0;
  let gained = false;
  const edges = () => regroupEdges(L, slots).filter(movable);
  /* one move: x to (s, c), and y (the match there, if any) to x's cell; kept when better, else undone */
  const tryMove = (x, s, c, y) => {
    if (++tries > REGROUP_TRIES) return false;
    const xs = x.s,
      xc = x.c;
    if (early(x, s) || (y && early(y, xs))) return false;
    const four = [...new Set(y ? [x.h, x.a, y.h, y.a] : [x.h, x.a])];
    const before = four.map(tCost);
    x.s = s;
    x.c = c;
    if (y) {
      y.s = xs;
      y.c = xc;
    }
    const worse = four.some((tm, i) => tCost(tm) > before[i]);
    if (!worse) {
      quickScore(ev, divs, slots, t);
      if (objCmp(t.q, cur) < 0) {
        cur = t.q;
        return true;
      }
    }
    x.s = xs;
    x.c = xc;
    if (y) {
      y.s = s;
      y.c = c;
    }
    t.q = cur;
    return false;
  };
  const cellOf = () => new Map(L.map(x => [x.s + ':' + x.c, x]));
  for (let pass = 0, moved = true; moved && tries < REGROUP_TRIES; pass++) {
    moved = false;
    for (const x of edges()) {
      const cells = cellOf();
      for (let s = 0; s < slots.length && !moved; s++)
        for (const c of slots[s].avail) {
          if (s === x.s && c === x.c) continue;
          const y = cells.get(s + ':' + c);
          if (y && (!movable(y) || y.div === x.div)) continue;
          if (tryMove(x, s, c, y)) {
            moved = gained = true;
            break;
          }
        }
      if (moved) break;
    }
  }
  if (!gained || objCmp(cur, q0) >= 0) return null;
  t.tape = r.tape ? Object.assign({}, r.tape, { regroup: true }) : r.tape;
  return t;
}

/* 18.151 (Rayan, 21 Dec. 2026: « il faut VRAIMENT que l'algorithme marche »). The placers fill the grid match by match, and a big
   pool can come out a round longer than it must: on 10 courts, 8/6/6 teams, the men's pool of 8 took 7 rounds of 3 matches where
   6 hold its 16 matches (each team 4, never 3 in a row, two free teams to referee), and the day ended at 18:05 for a closing at
   18:00. tighten places each pool again, the latest first, in the fewest rounds it can from its first round: on the cells the
   other matches leave free (its own courts first), its matches in their order, never a team twice in a round, never one match
   too many in a row (inRowSlots), never before a team's start time (tooEarly), and no more matches at once than its category can
   referee (refRoom, as the placers: the whole tournament with « referees from another pool », any number with « Matchs sans
   arbitre permis »). The lengths are tried by halves (from the shortest the pool could be, tightFloor, up to one round less than
   now), each a search of TIGHT_NODES steps at most, and a whole call stops after TIGHT_BUDGET steps (the bench: a tournament of 52
   teams on 16 courts took 8 times longer to build without it). A pool on two days is left alone; a pool with a fixed order keeps
   of it what the owner's rule says (orderKept). Returns a new layout, or null when no pool got shorter; build.js completes it as
   one more candidate, so the judge keeps it only when the whole schedule is better, and keepOrders only when an order changed
   for a real gain. unref: the number of matches the organizer lets go without a referee (« Up to 4 »): the pools are then placed
   without counting the free teams, and a pool is put back when the layout has more matches than that without a referee. 18.158: only
   « Any number » shortened a pool this way, and « Up to 4 » changed nothing (7 teams on 3 courts ended at 19:00 for a closing at
   18:00, when 3 pool matches without a referee end it at 18:00). Inside: orderKept, tightPool. */
const TIGHT_NODES = 20000; /* a guard: a pool of 8 found its 6 rounds in about 600 steps; set by hand */
const TIGHT_BUDGET = 60000; /* the steps of one whole call of tighten, every pool together; set by hand on the bench */

function tighten(ev, divs, slots, r, unref = 0) {
  const t = Object.assign({}, r, { placed: r.placed.map(x => Object.assign({}, x)) });
  const byPool = {};
  t.placed.forEach(x => (byPool[x.div + '|' + x.pool] = byPool[x.div + '|' + x.pool] || []).push(x));
  const last = P => Math.max(...P.map(x => x.s));
  const pools = Object.values(byPool)
    .filter(P => P.length > 1 && new Set(P.map(x => slots[x.s].day)).size === 1)
    .sort((a, b) => last(b) - last(a));
  let gained = false;
  const budget = { left: TIGHT_BUDGET, unref };
  const tooFew = () => unref > 0 && refShort(t.placed, divs, refCap(ev), refWide(ev)) > unref;
  pools.forEach(P => {
    const keeps = orderKept(ev, divs, P);
    keeps.forEach(keep => {
      const was = P.map(x => [x, x.s, x.c]);
      if (budget.left <= 0 || !tightPool(ev, divs, slots, t.placed, P, budget, keep)) return;
      if (tooFew()) was.forEach(([x, s, c]) => Object.assign(x, { s, c }));
      else gained = true;
    });
  });
  if (!gained) return null;
  quickScore(ev, divs, slots, t);
  t.tape = r.tape ? Object.assign({}, r.tape, { tight: true }) : r.tape;
  return t;
}

/* What tighten keeps of a pool's order (P: its matches in the layout): one search after the other, each kept only when it makes
   the pool shorter. Rayan, 13 Dec. 2026: a default order may change only when that removes a round and keeps the same last round;
   an order the organizer typed never changes. 18.153, the audit of Rayan's vacation: 8 teams in two pools of 4 on 3 courts ended
   at 19:00 for a closing at 18:00 with both orders kept match for match (6 rounds: only one pool finds two courts in its 2nd and
   4th rounds), and at 18:00 with the second pool re-ordered, 2 vs 3 still last and alone (5 rounds).
     'all'   every match in its order: all that is tried for an order the organizer typed, and the first try for one of Chris's;
     'last'  only its last round, after every other match of the pool (lastRoundAt), so the pool ends on the same matches: the
             second try for one of Chris's orders, and the one try for a pool whose big matches the columns keep for the end
             (tl, sw);
     ''      its matches are free: a pool with no order, and one of Chris's that the layout does not end on its last round (the
             columns above STRICT_ORDER_UPTO teams, tapeJobs): tighten never breaks what a layout keeps, and keeps no more. */
function orderKept(ev, divs, P) {
  const d = divs.find(x => x.id === P[0].div);
  const p = d.pools.find(x => x.id === P[0].pool);
  if (poolSpec(d, p).seq) return ['all'];
  const gp = poolMatches(d, p);
  const lastAt = lastRoundOf(ev, divs, d, p);
  const before = Math.max(...P.filter(x => x.si < lastAt).map(x => x.s));
  if (gp.ord && P.every(x => x.si < lastAt || x.s >= before)) return ['all', 'last'];
  return P.some(x => x.tl || x.sw) ? ['last'] : [''];
}

/* One pool of tighten (P: its matches in the layout L; budget.left: the steps the call
   has left, budget.unref as in tighten; keep: what stays of its order,
   orderKept): the fewest rounds from its first one, or nothing changed. True when shorter. */
function tightPool(ev, divs, slots, L, P, budget, keep) {
  const mp = inRowAim(ev);
  const G = tightGrid(ev, divs, slots, L, P, budget.unref > 0);
  const s0 = Math.min(...P.map(x => x.s));
  const sEnd = Math.max(...P.map(x => x.s));
  const { order, rounds } = tightOrder(ev, divs, P, keep, s0);
  let plays = {};
  let cnt = {};
  let cell = new Set();
  const put = [];
  let nodes = 0;
  const fits = (x, s) => {
    if (G.others(s) + (cnt[s] || 0) >= G.room) return false;
    if (tooEarly(x.h, slots[s].t) || tooEarly(x.a, slots[s].t)) return false;
    return [x.h, x.a].every(tm => !(plays[tm] && plays[tm].has(s)));
  };
  const go = (i, end) => {
    if (i === order.length) return true;
    if (++nodes > TIGHT_NODES || --budget.left < 0) return false;
    const x = order[i];
    for (const s of rounds(i, put, end)) {
      if (slots[s].day !== slots[s0].day || !fits(x, s)) continue;
      const c = G.courts(s).find(y => !cell.has(s + ':' + y));
      if (c === undefined) continue;
      [x.h, x.a].forEach(tm => (plays[tm] = plays[tm] || new Set()).add(s));
      const ok = [x.h, x.a].every(tm => inRowSlots(plays[tm], s, slots) <= mp);
      if (ok) {
        cnt[s] = (cnt[s] || 0) + 1;
        cell.add(s + ':' + c);
        put[i] = [s, c];
        if (go(i + 1, end)) return true;
        cnt[s]--;
        cell.delete(s + ':' + c);
      }
      [x.h, x.a].forEach(tm => plays[tm].delete(s));
    }
    return false;
  };
  /* the lengths by halves: from the shortest the pool could be, up to one round less than now */
  let lo = tightFloor(G, slots, mp, order, s0, sEnd);
  let hi = sEnd - 1;
  let best = null;
  while (lo <= hi && budget.left > 0) {
    const end = (lo + hi) >> 1;
    /* a search that succeeds leaves its matches in: each length starts empty */
    [plays, cnt, cell, nodes] = [{}, {}, new Set(), 0];
    if (go(0, end)) {
      best = put.slice();
      hi = end - 1;
    } else lo = end + 1;
  }
  if (!best) return false;
  order.forEach((x, i) => ([x.s, x.c] = best[i]));
  return true;
}

/* tightPool, what the other matches of the layout L leave to the pool P: room (the matches its category can play at once and still
   referee, refRoom as the placers), others(s) (those the rest of the category already plays in round s) and courts(s) (the courts
   free in round s, of its net with « Never change nets », its own first). anyRoom: the referees are not counted here. */
function tightGrid(ev, divs, slots, L, P, anyRoom) {
  const wide = refWide(ev);
  const group = x => (wide ? '' : x.div);
  const NA = (netAllow(ev) || {})[P[0].div];
  const mine = new Set(P);
  const used = new Set();
  const atOnce = {};
  L.forEach(x => {
    if (mine.has(x)) return;
    used.add(x.s + ':' + x.c);
    if (group(x) === group(P[0])) atOnce[x.s] = (atOnce[x.s] || 0) + 1;
  });
  const own = [...new Set(P.map(x => x.c))];
  const courts = s => {
    const av = slots[s].avail.filter(c => !used.has(s + ':' + c) && (!NA || NA.has(c)));
    return own.filter(c => av.includes(c)).concat(av.filter(c => !own.includes(c)));
  };
  return { room: anyRoom ? Infinity : roomOf(ev, divs, P[0].div), others: s => atOnce[s] || 0, courts };
}

/* tightPool, the matches of the pool in the order they are placed again, and rounds(i, put, end): the rounds match i may take, in
   the order they are tried, once the matches before it are in (put: their round and court; end: the last round allowed).
     keep 'all'   each match in its place of the order, never in a round before the match ahead of it (the same round is in order,
                  as the placers);
     keep 'last'  the matches of its last round (lastRoundOf) first, from the last one back and from the end
                  back, then the others before all of them. 18.153: placed last, they made the search run out of steps on a pool of
                  8 (6 rounds were there to take, found in 2000 steps this way and in none with 20 000 the other way);
     keep ''      every match from the pool's first round s0. */
function tightOrder(ev, divs, P, keep, s0) {
  const order = P.slice().sort((a, b) => (keep ? a.si - b.si : 0) || a.s - b.s || a.c - b.c);
  const upTo = (a, b) => Array.from({ length: Math.max(0, b - a + 1) }, (_, k) => a + k);
  if (keep === 'all') return { order, rounds: (i, put, end) => upTo(i ? put[i - 1][0] : s0, end) };
  if (!keep) return { order, rounds: (i, put, end) => upTo(s0, end) };
  const d = divs.find(x => x.id === P[0].div);
  const p = d.pools.find(x => x.id === P[0].pool);
  const lastAt = lastRoundOf(ev, divs, d, p);
  const tail = order.filter(x => x.si >= lastAt).reverse();
  const rounds = (i, put, end) => {
    if (i < tail.length) return upTo(s0, i ? put[i - 1][0] : end).reverse();
    return upTo(s0, tail.length ? put[tail.length - 1][0] - 1 : end);
  };
  return { order: tail.concat(order.filter(x => x.si < lastAt)), rounds };
}

/* tightPool, the last round of the shortest pool worth a search (never past sEnd, its last round now). 18.153: the lengths started
   at « its matches at room per round », 3 rounds for the 16 matches of a pool of 8 in a category of 16, and each length that
   cannot be cost a whole search (TIGHT_NODES): the steps of a call (TIGHT_BUDGET) were spent before the length that can. Two counts
   no schedule escapes: the team with the most matches plays at most inRowAim rounds in a row, then rests one; and a round holds no
   more matches than the room and the courts the others leave, nor than half the pool's teams. */
function tightFloor(G, slots, mp, order, s0, sEnd) {
  const need = {};
  order.forEach(x => [x.h, x.a].forEach(tm => (need[tm] = (need[tm] || 0) + 1)));
  const most = Math.max(...Object.values(need));
  const half = Object.keys(need).length >> 1;
  let played = 0;
  let run = 0;
  let held = 0;
  for (let s = s0; s < sEnd; s++) {
    if (s > s0 && inRowSlots(new Set([s - 1, s]), s, slots) < 2) run = 0;
    run = run < mp ? run + 1 : 0;
    if (run) played++;
    held += Math.max(0, Math.min(G.room - G.others(s), G.courts(s).length, half));
    if (played >= most && held >= order.length) return s;
  }
  return sEnd;
}

/* Pool matches are packed on one grid (the tournament's length): the grid gives them their order and their court, not their time.
   Each match then starts at the earliest time the hard rules allow (earliestOn, ledger.js, on the one table of who is busy,
   busyBook), in the order of the grid, never before the match its pool played before it nor on an earlier day: its court open for
   the whole match (its own hours, the pauses, the next day rather than the evening after closing), its two teams free and not one
   match too many in a row, its start times (a start time between two slots is kept to the minute). So a pool whose matches are
   longer than the slot is pushed only as far as it must, and one whose matches are shorter, or that a rest left a hole in, uses the
   time it frees (Rayan, 15 Dec. 2026: the simplest app, a day that ends by its closing time with the defaults). Each match goes on
   whichever court of its net takes it first, its own among equals, and the pools are also retimed on their own courts only
   (roam false): the one that ends the pools sooner is kept (poolsEndCmp), the courts of the grid when it is a tie, for fewer court
   changes. Moving to another court can end one pool sooner and another later (bench: three random tournaments ended 40 to 155
   minutes later with it alone). The referees are named afterwards, on the real times. */
function retimePools(ev, divs, ms) {
  const slot = slotMin(ev);
  const dOf = {};
  divs.forEach(d => {
    dOf[d.id] = d;
  });
  ms.forEach(m => {
    if (m.stage !== 'pool') return;
    const d = dOf[m.div];
    const p = d && d.pools.find(q => q.id === m.pool);
    const L = p ? poolLen(ev, d, p) : slot;
    if (L !== slot) m.dur = L;
    else delete m.dur;
  });
  const pools = ms.filter(m => m.stage === 'pool');
  const grid = pools.map(m => [m.start, m.court]);
  const back = () =>
    pools.forEach((m, i) => {
      [m.start, m.court] = grid[i];
    });
  const roamed = retimeInOrder(ev, pools, true) && pools.map(m => [m.start, m.court]);
  back();
  retimeInOrder(ev, pools, false);
  if (
    !roamed ||
    poolsEndCmp(
      pools.map((m, i) => ({ ...m, start: roamed[i][0] })),
      pools
    ) >= 0
  )
    return;
  pools.forEach((m, i) => {
    [m.start, m.court] = roamed[i];
  });
}

/* Which retiming ends the pools sooner: the last pool end of the tournament, then the last end of each category added up. */
function poolsEndCmp(a, b) {
  const key = list => {
    const end = {};
    list.forEach(m => {
      end[m.div] = Math.max(end[m.div] || 0, mEnd(m));
    });
    const v = Object.values(end);
    return [Math.max(...v), v.reduce((x, y) => x + y, 0)];
  };
  const [x, y] = [key(a), key(b)];
  return x[0] - y[0] || x[1] - y[1];
}

/* The pools moved off their grid times still leave a free team to referee each match (Chris, 7 Dec. 2026: the referee comes from the
   pool; a team covers refCap courts, side by side: matches that start together): a match only starts where the teams of its
   category that play nothing then can still referee it and every match it overlaps. With « referees from another pool »
   (refWide) the whole tournament counts together. earliest: earliestOn, then later while that is short; add: a match placed. */
function refereeRoom(ev, book) {
  const cap = refCap(ev);
  const wide = refWide(ev);
  const group = div => (wide ? '' : div);
  const size = {};
  ev.divs.forEach(d => {
    size[group(d.id)] = (size[group(d.id)] || 0) + d.teams.length;
  });
  const under = {};
  const short = (m, t) => {
    const e = t + mLen(m);
    const l = (under[group(m.div)] || []).filter(x => x.s < e && t < x.e);
    const teams = new Set([m.home, m.away]);
    const waves = { [t]: 1 };
    l.forEach(x => {
      teams.add(x.h);
      teams.add(x.a);
      waves[x.s] = (waves[x.s] || 0) + 1;
    });
    const need = Object.values(waves).reduce((n, k) => n + Math.ceil(k / cap), 0);
    return size[group(m.div)] - teams.size < need ? Math.min(...l.map(x => x.e)) : 0;
  };
  return {
    earliest(m, c, lo, limit) {
      for (let t = lo, i = 0; i < FIT_TRIES; i++) {
        t = earliestOn(ev, m, c, t, book, undefined, limit);
        const later = isFinite(t) ? short(m, t) : 0;
        if (!later) return t;
        t = later;
      }
      return Infinity;
    },
    add(m) {
      (under[group(m.div)] = under[group(m.div)] || []).push({ s: m.start, e: mEnd(m), h: m.home, a: m.away });
    }
  };
}

/* retimePools, once the lengths are known: in the order of the grid, each match as early as a court can take it (roam: any court of its
   net, the earliest; else its own, or failing it the court of its net that takes it first), after the Swiss round before it. A
   Swiss round keeps its reserved time as the earliest (reserveSwiss in build.js reserved it after the round before). */
function retimeInOrder(ev, pools, roam) {
  const order = pools.slice().sort((a, b) => a.start - b.start || courtNo(a.court) - courtNo(b.court));
  /* 18.153: the pools of a build keep to what the placers aim at (inRowAim: no third match in a row unless the build looks for
     them), which the book then holds in place of the hard rule's maximum */
  const book = busyBook(ev, [], inRowAim(ev));
  const PZ = pausesOf(ev);
  const swEnd = {};
  const NA = netAllow(ev) || {};
  const courts = Array.from({ length: evCourts(ev) }, (_, c) => courtName(c));
  const poolTeams = m => ((ev.divs.find(d => d.id === m.div) || { pools: [] }).pools.find(p => p.id === m.pool) || { teams: [] }).teams;
  /* per Swiss round: how many matches in a row a team of its pool may have played by its end (its pairs are not known yet) */
  const swRun = {};
  const poolAt = {};
  const room = refereeRoom(ev, book);
  let placedAll = true;
  order.forEach(m => {
    const grid = m.start;
    const prev = m.div + m.pool + (m.swiss - 1);
    const from = m.swiss || !roam ? m.start : Math.max(midnight(m.start), poolAt[m.div + m.pool] || 0);
    let lo = Math.max(from, m.swiss > 1 ? swEnd[prev] || 0 : 0);
    /* a Swiss round not paired yet may be any pair of its pool: none of them one match too many in a row. The teams of the round
       before when it is paired (who), else a rest after it once the run is full (round 2 was set right after round 1, and whatever
       pair came out had a team 2 in a row, 1 at most) */
    const who = m.swiss && !m.home ? poolTeams(m) : undefined;
    const run0 = m.swiss > 1 ? swRun[prev] || 1 : 0;
    if (who && run0 >= inRowAim(ev)) lo = Math.max(lo, restedAt(swEnd[prev] || 0, mLen(m), PZ));
    const on = (c, limit) => (roam && !m.swiss ? room.earliest(m, c, lo, limit) : earliestOn(ev, m, c, lo, book, who, limit));
    let t = on(m.court, Infinity);
    /* another court is only worth asking when this one makes the match wait */
    const other =
      (roam && t > lo) || !isFinite(t) ? courts.filter(c => c !== m.court && (!NA[m.div] || NA[m.div].has(courtNo(c) - 1))) : [];
    other.forEach(c => {
      const u = on(c, t);
      if (u < t) {
        m.court = c;
        t = u;
      }
    });
    if (!isFinite(t)) {
      t = Math.max(lo, grid);
      placedAll = false;
    }
    m.start = t;
    poolAt[m.div + m.pool] = Math.max(poolAt[m.div + m.pool] || 0, t);
    book.add(m);
    room.add(m);
    if (m.swiss) {
      const k = m.div + m.pool + m.swiss;
      swEnd[k] = Math.max(swEnd[k] || 0, mEnd(m));
      const run = who && m.swiss > 1 && backToBack(swEnd[prev] || 0, m.start, mLen(m), PZ) ? run0 + 1 : 1;
      swRun[k] = Math.max(swRun[k] || 1, run);
    }
  });
  return placedAll;
}
