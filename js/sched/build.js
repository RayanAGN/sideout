/* Sideout · js/sched/build.js
   Layer 9: one build, from the tournament's settings to the schedule in S.matches.

   For:      trying many layouts of the pools, completing the best ones with their playoffs, keeping the best schedule and the other
             options shown to the organizer; trying something without leaving a trace.
   Offers:   buildEvent (the entry point of « Generate ») and buildEvent0 (one build; lite = the quick search of the trials);
             around a build: simulate (run anything, then put everything back).
   Inside:   buildEvent0 starts from startBuild (the pools of every category) and reads as four numbered steps, the first three
             being one search (searchSchedules), made a second time only as a last resort (lastResort: « Allow 3 matches in a
             row » is checked and the day still ends after closing time; the placers then aim at the organizer's maximum):
               1. the pool layouts   poolLayouts (packPools of place-pools.js: a court per pool), then columnLayouts (the courts
                                     filled in columns);
               2. their ranking      rankLayouts (the quick vector of each, the most promising polished);
               3. whole schedules    completeLayout (one layout with its playoffs and its referees: schedFrom, itself
                                     layoutMatches, numberRounds, reserveSwiss), cleanestLayouts (the layouts that keep the
                                     categories on their courts best, completed too), sequenceLayouts, retryBest (the best ones
                                     again with other draws of the polish), regroup (18.139: the best ones with their borrowed
                                     matches grouped), tighten (18.151: their pools in the fewest rounds),
                                     completeUntilSound (more layouts while every
                                     schedule breaks a hard rule);
               4. the one kept       bestOf, then groupedOf (18.142: the categories grouped on their courts, when it ends
                                     at most 30 min later and before closing; the best one is then « Finir plus tôt »),
                                     then keepSchedule (into S.matches, with the report and otherOptions: the best
                                     schedule without each compromise, never one that breaks more hard rules), its pool
                                     courts renumbered in the order of the categories (inCourtOrder, courtUnits: 18.146, the
                                     men from court 1 as on Chris's grids, when the judge finds it as good), and with
                                     « Pause before a net change » the free moments moved before them (pauseBeforeNets).
             SEARCH says how many candidates each step tries. Every choice between two candidates is the judge's (objCmp).
   Uses:     contract.js (BUILD, inRowAim, maxPlay, mkMatch, netMode, netPause, newBuild, noRefMax, refCap, slotMin, thirdsAllowed),
             pools-model.js (isSwiss,
             makePools, poolFmt, poolMatches,
             poolOrd, poolsMatch, poolSpec, swissFirst, swissRounds), calendar.js (courtName, courtNo, lastClosing,
             mEnd, netAllow, netOf, slotsOf, startSlot), ledger.js (rightAfter, schedViolations, thirdsInRow), objective.js (OBJ_KEYS,
             objCmp, objective, objTerm, quickScore, STRAY_MAX_MIN),
             referees.js (assignRefs), place-pools.js (autoSplit, backStarts, lastRoundOf, packPools, packTape, pairSplits, polish, regroup,
             retimePools, tighten, STRICT_ORDER_UPTO, tapeBackward, tapeOptions), place-playoffs.js (placePlayoffs), utils.js (MIN, rng),
             model.js (S, schedDay, sig, syncDays, markBuilt).
   Does not: change a schedule once it exists (edits.js), look for a later start that would help (report.js: advice to the organizer,
             searched when the organizer asks; the build itself tries later starts, read backward from the end of the day), or
             draw anything on a page.

   What outlives a call in the whole generator, all of it (nothing else is kept between two builds):
     BUILD (contract.js)       the build's own memory, made at the start of buildEvent0 and put back at its end. A variable of the
                               whole generator: the placers read it without being handed it (still a global: CLAUDE.md, Known
                               debt).
     ev.report, ev.schedSig, ev.schedSet, ev.poSet, ev.schedStale, ev.poStale, ev.builtAt
       the result, written on the tournament (the list BUILT).
     delayRun (report.js)      which search for later starts is running (so that a newer build cancels an older search).
     swissBusy (edits.js)      syncSwiss is running.
     SLOT_C, SLOT_AT, NA_MEMO  small memories of calendar.js, keyed by the object they describe.
     DIV_EV (contract.js)      the tournament of a category.
     DAY_SPAN, AT_MEMO (utils.js)  the last answers of midnight and at (a day and a time give the same instant in one page).
   The draws: the pool placers, the playoff placer and the referee assigner draw nothing. The one random choice of a build is the
   polish of a pool layout (which matches it tries to swap), drawn from rng(seed) with a seed derived from the categories and their
   teams (strSeed(sig(ev))), so the same tournament with the same settings always gives the same schedule. The ORDER in which
   candidates are tried is part of the result (among equals the first is kept), and so are the numbers each seed is made of
   (base * 13 + ...): changing one changes schedules.
   One draw comes from the clock instead, outside a build, and is not repeatable: the « random draw » of the teams into pools
   (makePools, pools-model.js). */

/* One way to try something without leaving a trace: the capacity trial (capProbe), a later start (probeStart), a fit lever (probeWith),
   the referee advice (refMissing), a category redone (relayPlan), a pool in 3 sets (absent3Plan),
   the safety net of the tools (keepRules).
   run() may build and change anything; then S.matches and S.events come back as they were, and so does o.ev: the fields a build writes
   on it (BUILT), or all of it (o.deep, for a trial that changes the teams, pools or rules too). o.events: what the generator sees
   meanwhile (a scratch copy added or swapped in); o.mutate(): a change for the trial only, returning its undo; o.keep(result): true
   keeps what run() did (absent3Plan when it is applied). */
const BUILT = ['report', 'schedSig', 'schedSet', 'poSet', 'schedStale', 'poStale', 'builtAt'];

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

/* The pool matches of a layout (best.placed: a slot and a court each) as real matches, added to ms. Returns the courts taken in each
   slot, for the Swiss rounds that come next. */
function layoutMatches(ev, divs, slots, best, ms) {
  const occ = slots.map(() => new Set());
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
            court: courtName(slots[s].avail ? slots[s].avail[c] : c),
            start: slots[s].t,
            fmt: poolFmt(
              d,
              d.pools.find(q => q.id === x.pool)
            )
          })
        );
      });
    });
  return occ;
}

/* Round numbers inside each pool, in the order played (what the pages show). Sorts ms by start time. */
function numberRounds(ms) {
  const rc = {};
  ms.sort((a, b) => a.start - b.start).forEach(m => {
    const k = m.div + m.pool;
    rc[k] = (rc[k] || 0) + 1;
    m.round = rc[k];
  });
}

/* Swiss pools: every round is reserved on the courts left free (round r+1 always after round r), round 1 paired by seed; the next
   rounds are paired once the round before is played (syncSwiss, edits.js). */
function reserveSwiss(ev, divs, slots, occ, ms) {
  divs.forEach(d =>
    d.pools.forEach(p => {
      if (!isSwiss(d, p)) return;
      const n = p.teams.length;
      const R = swissRounds(d, p);
      const per = Math.floor(n / 2);
      /* not before the pool's start time (Chris: a start time per pool): round 1 was reserved from the first slot of the day */
      let after = startSlot(slots, d, p) - 1;
      let inRow = 0;
      for (let r = 1; r <= R; r++) {
        let s = after + 1;
        let placed = 0;
        const used = [];
        /* a pause between the rounds (lunch, the night) ends the run */
        if (after >= 0 && s < slots.length && !rightAfter(slots[after].e, slots[s].t, slots[after].e - slots[after].t)) inRow = 0;
        if (inRow >= inRowAim(ev)) {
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
                court: courtName(slots[s].avail ? slots[s].avail[c] : c),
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
        /* the pairs are not known yet: a team of the round's last slot may have played the round before's last slot too. A round on
           several slots still leaves its last slot's teams one match in a row (it was 0, and a round 2 right after could not be
           paired: 4 teams, max 1 in a row) */
        if (used.length) inRow = new Set(used).size === 1 ? inRow + 1 : 1; /* a round that placed nothing changes nothing */
      }
    })
  );
}

/* Matches of one candidate layout: its pool matches, the Swiss rounds, the playoffs (on the division's courts, right after its
   pools: the playoff placer reads what the pools leave from the pool matches themselves), then the referees of them all. */
function schedFrom(ev, divs, slots, best, renumber) {
  const ms = [];
  const occ = layoutMatches(ev, divs, slots, best, ms);
  numberRounds(ms);
  reserveSwiss(ev, divs, slots, occ, ms);
  retimePools(ev, divs, ms);
  /* 18.146: the pool courts renumbered in the order of the categories (inCourtOrder), before the playoffs are placed on them */
  if (renumber) ms.forEach(m => (m.court = renumber(m)));
  const po = placePlayoffs(ev, divs, ms);
  const pools = ms.slice();
  ms.push(...po);
  /* the referees last, on the real times: a match never waits for one (Rayan, 13 Dec. 2026). The pool matches first, their duties
     shared equally, then the playoffs: the playoffs rebuilt alone (rebuildPlayoffs) start from those same pool duties, so they get
     the same referees as the build. */
  assignRefs(ev, ms, pools, true);
  assignRefs(ev, ms, po, false);
  return ms;
}

/* How hard a build searches: how many candidates each step makes or keeps. full: « Generate »; lite: the quick search of the trials
   (the capacity card, a later start, a category redone on its own), about a quarter of the work. Nobody asked for these values: they
   were set by hand, version after version, on Chris's tournaments, so that a build stays between 1 and 2 seconds. Changing one
   changes which schedules are tried, so which one wins: compare a whole bench before and after (tools/check.sh --full). */
const SEARCH = {
  /* the orders of categories are ranked with the columns filled both ways, unless there are more orders than this */
  bothDirsUpTo: 24,
  /* lite: orders of categories kept for each column height (full: as many as tapeOptions asks for) */
  liteOrders: 2,
  /* lite: one column layout in three is placed */
  liteEvery: 3,
  /* layouts where a category ends its pools early to play its playoffs in waves, kept after the quick ranking */
  waves: { full: 6, lite: 2 },
  /* 18.126: layouts where a category starts later (read backward from the end of the day: tapeBackward and backStarts of
     place-pools.js), kept after the quick ranking. every: the later starts of backStarts are tried with every layout where a
     category ends its pools early to play its playoffs in waves (Chris's grids: a category starts later and the others play
     their quarter-finals in 2 rounds), and with one other column layout in this many (every one of them made a build twice as
     long). Set on Chris's 51 teams of 18 Dec.: the layout he would have made is kept, and the build takes a fifth longer. */
  later: { full: 8, lite: 2, every: 6 },
  /* 18.127: the best layouts ranked with the stray matches counted (blockFirst), polished and completed on top of the
     others in each share. Set on Chris's 51 teams of 18 Dec. (his clean blocks reach the judge), not tuned further. */
  blocks: { full: 4, lite: 2 },
  /* 18.139: the best complete schedules whose borrowed matches are grouped again (regroup), each completed once more */
  regroup: { full: 3, lite: 1 },
  /* 18.151: the best complete schedules whose pools are placed again in the fewest rounds (tighten), each completed once more */
  tighten: { full: 3, lite: 1 },
  /* best layouts polished (fewer long breaks) */
  polished: { full: 10, lite: 4 },
  /* best layouts completed with their playoffs and judged for real */
  completed: { full: 14, lite: 4 },
  /* cleanestLayouts: layouts completed on top of the best ones because they keep the categories on their courts better than
     every layout ranked before them. Set on the first-time organizer's tournaments of the bench (15 Dec. 2026). */
  cleanest: { full: 3, lite: 1 },
  /* completeUntilSound: layouts completed on top of the others while every schedule breaks a hard rule. Set on the bench of
     15 Dec. 2026: the five scenarios that get a schedule without a broken rule this way find it within 93 more layouts (18 in the
     quick search); the five that never do pay for all of them, about half a build more. */
  moreIfBroken: { full: 100, lite: 20 },
  /* retryBest (full only): the best column layouts again, each with other draws of the polish. big: a tournament of more than
     bigFrom pool matches gets a little less, to stay quick. */
  retry: { bigFrom: 150, layouts: { usual: 5, big: 3 }, draws: { usual: 4, big: 2 } }
};

/* The court-per-pool layouts (packPools): with one court per referee team (Chris's grid: a free team of the pool for each match)
   and with the tournament's number (JF, 12 Dec. 2026: a pool of 5 then plays on 2 courts), each with the categories served in
   the order of the list, then the ones that start first served first. */
function poolLayouts(ev, divs, slots) {
  const out = [];
  const caps = [...new Set([1, refCap(ev)])];
  if (noRefMax(ev)) caps.push(Infinity); /* « Matchs sans arbitre permis »: also as many matches at once as the free teams allow */
  caps.forEach(cap => [false, true].forEach(early => out.push(packPools(ev, divs, slots, early, cap))));
  return out;
}

/* The column layouts worth trying (tapeOptions), each placed for real (packTape) and added to cands; then the same with a block of
   courts per category (autoSplit). pickOrders ranks the orders of categories tapeOptions hands it (pool) and keeps the k best. */
function columnLayouts(ev, divs, slots, lite, want, qOf, cands) {
  const every = lite ? SEARCH.liteEvery : 1;
  const pickOrders = (pool, T, k) =>
    pool
      .map(order => {
        let q = null;
        for (const dir of pool.length > SEARCH.bothDirsUpTo ? [0] : [0, 1])
          for (const fill of divs.length > 1 ? ['div', 'all'] : ['div']) {
            const r = packTape(ev, divs, slots, { order, T, dir, big: false, fill, w: 1, pair: false, oi: -1, dT: 0 });
            if (r.placed.length < want) continue;
            qOf(r);
            if (!q || objCmp(r.q, q) < 0) q = r.q;
          }
        return { order, q };
      })
      .sort((a, b) => (a.q && b.q ? objCmp(a.q, b.q) : (a.q ? 0 : 1) - (b.q ? 0 : 1)))
      .slice(0, lite ? SEARCH.liteOrders : k)
      .map(x => x.order);
  const opts = tapeOptions(ev, divs, slots, pickOrders);
  opts.forEach((o, i) => {
    if (i % every !== 0 || netAllow(ev)) return;
    cands.push(packTape(ev, divs, slots, o));
    /* « Matchs sans arbitre permis » (noRefMax): the same layout with no referee planned for, as many matches at once as the free
       teams allow; refFit then keeps it only if it leaves no more matches without a referee than allowed */
    if (noRefMax(ev)) cands.push(packTape(ev, divs, slots, Object.assign({}, o, { noRef: true })));
  });
  /* 18.126: Chris's grids, read backward from the end of the day (tapeBackward), and the later starts read the same way tried with
     the layouts above (backStarts) */
  const back = tapeBackward(ev, divs, slots);
  back.forEach((o, i) => {
    if (!lite || i % every === 0) cands.push(packTape(ev, divs, slots, o));
  });
  backStarts(ev, divs, slots).forEach(from =>
    opts.forEach((o, i) => {
      if (i % every === 0 && !netAllow(ev) && (o.pri || i % (every * SEARCH.later.every) === 0))
        cands.push(packTape(ev, divs, slots, Object.assign({}, o, { from })));
    })
  );
  /* 18.58 (Rayan: « favorise TOUT LE TEMPS de garder les catégories sur les mêmes terrains »). With no preferred courts, the layouts
     above never tried giving each category its own block of courts, so a schedule with categories mixed on the last courts was kept
     even when a clean one ends at the same time (as with preferred courts). The same layouts are also tried with an automatic
     split; the judge then keeps the clean one unless mixing ends the day or a final sooner. 18.127: also with the smallest category
     sharing the block of another (pairSplits, Chris's grids). */
  const splits = [autoSplit(ev, divs, slots), ...pairSplits(ev, divs, slots).map(n => Object.assign(n, { shared: true }))];
  splits.filter(Boolean).forEach(split => {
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
        if (i % every) return;
        cands.push(packTape(ev, divs, slots, Object.assign({}, o, { pref }, split.shared ? { shared: true } : {})));
      });
    } finally {
      divs.forEach((d, i) => {
        if (had[i] === undefined) delete d.prefCourts;
        else d.prefCourts = had[i];
      });
    }
  });
}

/* Chris's model for the pools (7 Dec. 2026): every pool match has a free team to referee it. The placers plan each round with
   that in mind (refRoom, contract.js), and a layout where a category still plays more matches at once than its free teams can
   referee (refShort, objective.js) is not kept, as long as one layout does better. No match is held back for a referee once it has
   its time: the referees are named last, on the real times (Rayan, 13 Dec. 2026). With « Matchs sans arbitre permis » (noRefMax)
   a layout may leave that many matches without one. */
const refFit = ev => r => objTerm(r.q, 'noRef') <= noRefMax(ev);

/* What tells two pool layouts apart: which match is on which court in which round. Two layouts with the same key give the same
   schedule (the playoff placer and the referee assigner draw nothing). */
const layoutKey = r =>
  r.placed
    .map(x => x.s + '.' + x.c + '.' + x.h + '.' + x.a)
    .sort()
    .join('|');

/* Ranks the pool layouts with their quick vector and polishes the most promising (cands is sorted in place, best first). Returns
   apart the layouts where a category ends early to play its playoffs in waves: the quick vector cannot see their playoffs. */
function rankLayouts(ev, divs, slots, base, lite, want, qOf, cands) {
  const mode = lite ? 'lite' : 'full';
  const byQ = (a, b) => objCmp(a.q, b.q);
  /* a layout that leaves a pool match out is never kept (Chris: no match forgotten) */
  for (let i = cands.length - 1; i >= 0; i--) if (cands[i].placed.length < want && cands.length > 1) cands.splice(i, 1);
  /* 18.23: the layouts where a category ends early, 18.126: where one starts later, and 18.127: where two share a block, are ranked
     apart (the quick ranking cannot see their playoffs): the usual ones are built exactly as before */
  let priC = [];
  for (let i = cands.length - 1; i >= 0; i--)
    if (cands[i].tape && (cands[i].tape.pri || cands[i].tape.from || cands[i].tape.shared) && cands.length > 1)
      priC.unshift(cands.splice(i, 1)[0]);
  cands.forEach(qOf);
  priC.forEach(qOf);
  const fits = refFit(ev);
  if (cands.some(fits)) for (let i = cands.length - 1; i >= 0; i--) if (!fits(cands[i])) cands.splice(i, 1);
  {
    const seenP = new Set();
    for (let i = cands.length - 1; i >= 0; i--) {
      const k = layoutKey(cands[i]); /* the same layout reached twice: keep one */
      if (seenP.has(k)) cands.splice(i, 1);
      else seenP.add(k);
    }
    priC = priC
      .filter(r => {
        const k = layoutKey(r);
        if (seenP.has(k)) return false;
        seenP.add(k);
        return true;
      })
      .sort(byQ);
    /* 18.126: the layouts where a category starts later (tapeBackward, backStarts) have their own share: the quick vector cannot
       see their playoffs either, and the layouts of every build before them keep their places (a build only gains options) */
    const later = r => !!r.tape.from;
    /* 18.127: the blocks shared by two categories (pairSplits) have their own share too */
    const shared = r => !!r.tape.shared;
    const shares = [priC.filter(r => !later(r) && !shared(r)), priC.filter(r => later(r) && !shared(r)), priC.filter(shared)];
    priC = [
      ...shares[0].slice(0, SEARCH.waves[mode]),
      ...shares[1].slice(0, SEARCH.later[mode]),
      ...shares[2].slice(0, SEARCH.blocks[mode])
    ];
    /* 18.127: then the cleanest of each share (blockFirst), after the others so these are polished exactly as before */
    shares.forEach(l => blockFirst(l, SEARCH.blocks[mode]).forEach(r => !priC.includes(r) && priC.push(r)));
  }
  cands.sort(byQ);
  /* polish the most promising layouts (fewer long breaks), then rank them again */
  const RP = rng(base * 13 + 3);
  cands.slice(0, SEARCH.polished[mode]).forEach(r => {
    if (r.tape) {
      polish(ev, slots, r, RP, divs);
      qOf(r);
    }
  });
  cands.sort(byQ);
  /* 18.127: the cleanest layouts (blockFirst) polished too, with their own draws and after the ranking, so the layouts completed
     first stay those of every earlier build */
  {
    const RB = rng(base * 13 + 5);
    blockFirst(cands.slice(SEARCH.polished[mode]), SEARCH.blocks[mode]).forEach(r => {
      if (!r.tape) return;
      polish(ev, slots, r, RB, divs);
      qOf(r);
    });
  }
  {
    const RQ = rng(base * 13 + 4);
    priC.forEach(r => {
      polish(ev, slots, r, RQ, divs);
      qOf(r);
    });
  }
  return priC;
}

/* The best complete schedules so far, their column layout once more with other draws of the polish (tryFull adds each to full;
   the judge keeps the best at the end): the result depends much less on luck. The pool placers and the referees draw nothing, so
   a layout placed again is the same layout; only the polish differs, and a draw that ends on a layout already completed is not
   completed again (it would be the same schedule). */
function retryBest(ev, divs, slots, base, want, qOf, full, tryFull) {
  const RE = SEARCH.retry;
  /* big tournaments: a little less, to stay quick */
  const size = want > RE.bigFrom ? 'big' : 'usual';
  const seenO = new Set();
  const seenP = new Set(full.map(f => layoutKey(f.r)));
  let n = 0;
  for (const f of full.slice().sort((a, b) => objCmp(a.v, b.v))) {
    if (!f.r.tape) continue;
    const k = JSON.stringify(f.r.tape);
    if (seenO.has(k)) continue;
    seenO.add(k);
    if (++n > RE.layouts[size]) break;
    for (let j = 1; j <= RE.draws[size]; j++) {
      const r = packTape(ev, divs, slots, f.r.tape);
      if (r.placed.length < want) continue;
      polish(ev, slots, r, rng(base * 13 + 3 + j * 7), divs);
      if (seenP.has(layoutKey(r))) continue;
      seenP.add(layoutKey(r));
      qOf(r);
      tryFull(r);
    }
  }
}

/* The quick vector only estimates when the finals end (the playoffs are not placed yet) and, like the owner's order, it ranks them
   before the court changes. A layout that keeps the categories on their courts better than every layout ranked before it can so
   be left out although its real finals end no later (a first-time organizer's 6 + 8 + 10 teams on 4 courts ended 15 minutes later
   for that). The layouts ranked from `from` on that are cleaner than every layout before them, first ranked first, at most max. */
function cleanestLayouts(cands, from, max) {
  const changes = r => objTerm(r.q, 'catChg');
  let least = Math.min(...cands.slice(0, from).map(changes));
  const out = [];
  for (const r of cands.slice(from)) {
    if (out.length >= max) break;
    if (changes(r) >= least) continue;
    least = changes(r);
    out.push(r);
  }
  return out;
}

/* 18.127: the quick vector ranks the layouts as before, without the stray matches (r.strayMin, worth STRAY of a slot each in
   the judge, objective.js), so every layout an earlier build completed is still completed and the organizer can be
   shown the one that ends soonest (« finishes earlier », otherOptions). These are the n best ranked with those minutes added:
   completed on top (SEARCH.blocks), so a clean layout that ends a little later reaches the judge. */
function blockFirst(list, n) {
  const endK = OBJ_KEYS.indexOf('end');
  const v = r => r.q.map((x, k) => (k === endK ? x + (r.strayMin || 0) : x));
  return list
    .slice()
    .sort((a, b) => objCmp(v(a), v(b)))
    .slice(0, n);
}

/* The owner's order (13 Dec. 2026) puts the hard rules first, and the quick vector that ranks the layouts cannot see the rules a
   schedule breaks once its playoffs and its real match lengths are placed. So while every schedule completed breaks a hard rule, the
   next layouts of the ranking are completed too, until one breaks none (at most max more). */
function completeUntilSound(cands, full, tryFull, max) {
  const sound = () => full.some(f => !objTerm(f.v, 'hard'));
  let n = 0;
  for (const r of cands) {
    if (sound() || n >= max) return;
    if (full.some(f => f.r === r)) continue;
    const had = full.length;
    tryFull(r);
    n += full.length - had;
  }
}

/* An option shown to the organizer never ends more than this many time slots after the schedule kept. The reason for 2 was not
   recorded. */
const OPTION_LATER = 2;

/* The other options, for the organizer (« Choices made »): for each compromise of the schedule kept, the best schedule tried
   without it, or with less of it (the best: as the judge ranks them). A schedule that breaks more hard rules than the one kept is
   never an option: the owner's order (13 Dec. 2026) puts the hard rules before everything else, the end of the day included.
   rec: the schedule the generator recommends; picked: the organizer chose another. */
function otherOptions(ev, full, kept, rec, picked) {
  const alts = [];
  const me = kept.m;
  const lenMs = slotMin(ev) * MIN;
  const closeT = lastClosing(ev);
  /* an organizer would not take an option that ends much later or after closing time */
  const sane = m => m.end <= me.end + OPTION_LATER * lenMs && (m.end <= closeT || m.end <= me.end);
  /* 18.127 (Rayan, 19 Dec. 2026: « si l'horaire ne fit pas avec les règles de l'organisateur, on le montre pas »): never an option
     that keeps the organizer's settings less than the schedule kept. The hard rules and « Never change nets » are in the hard term;
     the courts asked for a category (prefOver) and « Limit net changes » (netChg) are checked here; « Matchs sans arbitre permis »
     is kept by every schedule completed (refFit), « Toutes les catégories commencent dès l'ouverture » by every layout tried
     (allStart: no later start is tried), closing time by sane. */
  const keeps = m => m.prefOver <= me.prefOver && (netMode(ev) !== 'few' || m.netChg <= me.netChg);
  /* 18.153 (Rayan, 26 Dec. 2026: a third match in a row « ne devrait JAMAIS ARRIVER »): nor an option with more of them than the
     schedule kept, which would use them to end earlier */
  const rests = x => objTerm(x.v, 'thirds') <= objTerm(kept.v, 'thirds');
  const sound = full.filter(x => objTerm(x.v, 'hard') <= objTerm(kept.v, 'hard') && sane(x.m) && keeps(x.m) && rests(x));
  /* 18.150 (Rayan, 21 Dec. 2026: « 3 pauses n'est pas un dilemne »): no option for fewer breaks in a row */
  ['end', 'changes', 'strays', 'noRef', 'prefOver'].forEach(k => {
    const l = sound.filter(x => x.m[k] < me[k]).sort((a, b) => objCmp(a.v, b.v));
    if (l.length) alts.push({ kind: k, sig: l[0].sig, m: l[0].m, rec: l[0] === rec });
  });
  if (picked && !alts.some(a => a.rec)) alts.push({ kind: 'rec', sig: rec.sig, m: rec.m, rec: true });
  return alts;
}

/* What a build starts from: the tournament's former schedule is dropped, a category of fewer than 2 teams has no pool, and the
   pools that do not hold the category's teams any more are drawn again. Returns the categories to schedule. */
function startBuild(ev) {
  S.matches = S.matches.filter(m => m.ev !== ev.id);
  const divs = ev.divs.filter(d => d.teams.length >= 2);
  ev.divs.forEach(d => {
    if (d.teams.length < 2) d.pools = [];
  });
  divs.forEach(d => {
    if (!poolsMatch(d)) makePools(d);
  });
  return divs;
}

/* The pool matches a layout must hold to be kept (Chris: no match forgotten). Swiss rounds are reserved apart (reserveSwiss). */
const poolMatchCount = divs =>
  divs.reduce(
    (a, d) => a + d.pools.filter(p => !isSwiss(d, p) && p.teams.length >= 2).reduce((b, p) => b + poolMatches(d, p).length, 0),
    0
  );

/* What the organizer is shown of a schedule (« Choices made »), from its measures (objective). */
const shownMeasures = o => ({
  end: o.endAt,
  late: o.lateMin,
  changes: o.catChg,
  noRef: o.noRef,
  prefOver: o.pref,
  netChg: o.netChg,
  strays: o.strays,
  poolChg: o.poolChg,
  apart: o.apart
});

/* One pool layout (r) completed into a whole schedule (schedFrom), judged (objective) and added to full. Each entry of full:
   { r, v: its vector for the judge, m: what the organizer is shown of it, sig, inRow }. sig is what finds this very schedule again
   when the organizer picks it in « Choices made »: its layout, its quick vector and its rank among the schedules completed. inRow:
   how many matches in a row the placers aimed at when it was made (BUILD.inRow), for keepSchedule to make it again the same way. */
function completeLayout(ev, divs, slots, full, r) {
  const ms = schedFrom(ev, divs, slots, r);
  /* the tie-breakers only the layout knows are the last term of its quick vector */
  const o = objective(ev, ms, objTerm(r.q, 'minor'));
  const m = shownMeasures(o);
  const tape = r.tape ? JSON.stringify(Object.assign({}, r.tape, { order: r.tape.order.join('') })) : 'pools';
  full.push({ r, v: o.v, m, sig: tape + '|' + r.q.join('.') + '|' + full.length, inRow: BUILD.inRow });
}

/* The complete schedule the judge ranks first; among equals, the one completed first. */
const bestOf = full => full.reduce((best, f) => (!best || objCmp(f.v, best.v) < 0 ? f : best), null);

/* 18.142 (Rayan, 19-20 Dec. 2026: « Tant que ça ne change pas le tournoi de plus de 15 minutes plus tard, je préfère grouper… donne
   des points en plus si ce n'est pas sandwich… si c'est des playoffs après, c'est encore mieux »; « on propose l'horaire groupé, et
   après, on peut proposer une alternative pour finir plus tôt »). The grouped schedule: among the complete schedules no worse than
   the best one on anything else (hard rules, closing time, referees, preferred courts, net changes, side-by-side courts, strays) and
   that end at most STRAY_MAX_MIN minutes after it (« Garde 30 min », the most a clean schedule may cost: Chris's grids), the one
   with the fewest category changes into a pool match on a court (poolChg: a group
   borrowed between two pool matches of another category counts 2, one at the end of a court or before the playoffs 1), then the
   fewest courts left out inside a category's block (apart), then the fewest strays. Recommended only when it is better so; the
   best one then shows as « Finir plus tôt » (otherOptions, end). */
function groupedOf(ev, full, best) {
  if (!best) return best;
  const b = best.m;
  const ok = f =>
    objTerm(f.v, 'hard') <= objTerm(best.v, 'hard') &&
    f.m.noRef <= b.noRef &&
    f.m.prefOver <= b.prefOver &&
    f.m.netChg <= b.netChg /* never more net changes: grouping is to save them */ &&
    f.m.apart <= b.apart /* nor a category less side by side */ &&
    f.m.strays <= b.strays /* nor more matches away from their category's courts */ &&
    f.m.late <= b.late /* never after closing time because of it (Rayan, 20 Dec. 2026: « Jamais après fermeture ») */ &&
    objTerm(f.v, 'lateN') <= objTerm(best.v, 'lateN') /* nor more matches after hours */ &&
    objTerm(f.v, 'thirds') <= objTerm(best.v, 'thirds') /* nor more third matches in a row (18.153: a last resort) */ &&
    f.m.end <= b.end + STRAY_MAX_MIN * MIN;
  const better = (f, g) => f.m.poolChg - g.m.poolChg || f.m.apart - g.m.apart || f.m.strays - g.m.strays || objCmp(f.v, g.v);
  return full.reduce((g, f) => (ok(f) && better(f, g) < 0 ? f : g), best);
}

/* 18.24: the layouts completed so far, once more with the pools following Chris's sequences (o.soft of packTape), when a pool of
   more than 4 teams has one */
function sequenceLayouts(ev, divs, slots, base, want, qOf, layouts, tryFull) {
  if (!divs.some(d => d.pools.some(p => p.teams.length > STRICT_ORDER_UPTO && !isSwiss(d, p) && !poolSpec(d, p).seq))) return;
  const RS = rng(base * 13 + 6);
  layouts
    .filter(r => r.tape && !r.tape.rect)
    .forEach(r => {
      const t = packTape(ev, divs, slots, Object.assign({}, r.tape, { soft: true }));
      if (t.placed.length < want) return;
      polish(ev, slots, t, RS, divs);
      qOf(t);
      tryFull(t);
    });
}

/* 18.146, Chris's grids: the men from court 1, then each category in its order (the order of ev.divs). The pool courts are only
   renumbered, day by day (every pool match keeps its time, its teams and its neighbours on its court), then the playoffs are placed
   again on them: « rebuild the playoffs » starts from the same pool courts, so it finds the same playoffs. Each court goes with the
   category that plays the most pool matches on it. The courts move by blocks (courtUnits): a block of one category, or blocks held
   together by a category that plays on both, stay side by side and may only be turned around. Kept only when the judge finds the
   new schedule as good on every count (a court with its own hours, a preferred court or a block of courts per net height can make
   it worse: then the schedule stays as it was). */
function inCourtOrder(ev, divs, slots, r, ms) {
  const rank = Object.fromEntries(ev.divs.map((d, i) => [d.id, i]));
  const byDay = {};
  ms.forEach(m => (byDay[schedDay(ev, m.start)] = byDay[schedDay(ev, m.start)] || []).push(m));
  const to = {};
  let moved = false;
  Object.entries(byDay).forEach(([d, day]) => {
    const courts = [...new Set(day.map(m => courtNo(m.court) - 1))].sort((x, y) => x - y);
    const order = courtUnits(day, courts, rank)
      .sort((x, y) => x.first - y.first || x.at - y.at)
      .flatMap(u => u.courts);
    to[d] = Object.fromEntries(order.map((c, k) => [c, courts[k]]));
    moved = moved || order.some((c, k) => c !== courts[k]);
  });
  if (!moved) return ms;
  const at = m => (to[schedDay(ev, m.start)] || {})[courtNo(m.court) - 1];
  const ms2 = schedFrom(ev, divs, slots, r, m => (at(m) === undefined ? m.court : courtName(at(m))));
  const was = objective(ev, ms);
  const now = objective(ev, ms2);
  const worse = objCmp(now.v, was.v) > 0 || now.apart > was.apart || now.strays > was.strays || now.pref > was.pref;
  return worse ? ms : ms2;
}

/* 18.149, « Pause before a net change » (netPause, contract.js). How long the pause is when the rest of the day moves for it. */
const NET_PAUSE_MIN = 10;

/* On each court, a net change with no time between the two matches gets a pause (pauseAt), the first way that works:
   1. the court's last free moment before it, since its previous net change: the matches between that moment and the change are
      played that much earlier;
   2. else every match from the change on, on every court, is played NET_PAUSE_MIN later (a pause for the whole gym: the nets of
      the other courts that change then get it too), only when the day still ends before closing time.
   A move is kept only when no hard rule is broken more often than before (a team busy then, a pause of the day…) and no team
   plays one more third match in a row (18.153, Rayan: « ça ne devrait JAMAIS ARRIVER »; the judge has already chosen, so nothing
   would weigh it after); otherwise those matches stay. Returns true when a match moved. */
function pauseBeforeNets(ev, ms) {
  const net = Object.fromEntries(ev.divs.map(d => [d.id, netOf(d)]));
  const byCourt = {};
  ms.forEach(m => (byCourt[schedDay(ev, m.start) + '|' + m.court] = byCourt[schedDay(ev, m.start) + '|' + m.court] || []).push(m));
  const faults = () => [schedViolations(ev, ms).length, thirdsInRow(ev, ms).length];
  const P = { faults, was: faults(), ms, last: Math.max(...ms.map(mEnd)), close: lastClosing(ev) };
  Object.values(byCourt).forEach(l => {
    l.sort((a, b) => a.start - b.start);
    let from = 0; /* the first match since the last net change */
    for (let i = 1; i < l.length; i++) {
      if (net[l[i].div] === net[l[i - 1].div]) continue;
      if (l[i].start - mEnd(l[i - 1]) < MIN) P.moved = pauseAt(P, l, from, i) || P.moved;
      from = i;
    }
  });
  return !!P.moved;
}

/* pauseBeforeNets: one net change, between l[i - 1] and l[i] on one court (from: the first match of this net height there). */
function pauseAt(P, l, from, i) {
  const tryMove = (block, by) => {
    block.forEach(m => (m.start += by));
    const now = P.faults();
    if (now.some((n, k) => n > P.was[k])) {
      block.forEach(m => (m.start -= by));
      return false;
    }
    P.was = now;
    return true;
  };
  let g = i - 1; /* the last match of this net, since the change before, that follows a free moment */
  while (g > from && l[g].start - mEnd(l[g - 1]) < MIN) g--;
  const gap = g > from ? l[g].start - mEnd(l[g - 1]) : 0;
  if (gap >= MIN && tryMove(l.slice(g, i), -gap)) return true;
  const d = NET_PAUSE_MIN * MIN;
  const at = l[i].start;
  if (
    P.last + d > P.close ||
    !tryMove(
      P.ms.filter(m => m.start >= at),
      d
    )
  )
    return false;
  P.last += d;
  return true;
}

/* inCourtOrder: the blocks of one day's courts that move together. A segment: courts side by side owned by one category (the most
   pool matches). Two segments side by side are one block when a category plays pool matches on both. Each block is turned around
   when that puts its categories more in their order; first: the rank of its first category, at: where it was. */
function courtUnits(day, courts, rank) {
  const use = {};
  day.forEach(m => {
    const c = (use[courtNo(m.court) - 1] = use[courtNo(m.court) - 1] || {});
    c[m.div] = (c[m.div] || 0) + (m.stage === 'pool' ? 1000 : 1);
  });
  const owner = c => Object.keys(use[c]).sort((a, b) => use[c][b] - use[c][a] || rank[a] - rank[b])[0];
  const pools = cs => new Set(cs.flatMap(c => Object.keys(use[c]).filter(d => use[c][d] >= 1000)));
  const segs = [];
  courts.forEach((c, i) => {
    const s = segs[segs.length - 1];
    if (s && courts[i - 1] === c - 1 && s.o === owner(c)) s.courts.push(c);
    else segs.push({ o: owner(c), courts: [c] });
  });
  const units = [];
  segs.forEach(s => {
    const u = units[units.length - 1];
    const prev = u && u.courts[u.courts.length - 1];
    const shared = u && prev === s.courts[0] - 1 && [...pools(u.courts)].some(d => pools(s.courts).has(d));
    if (shared) u.courts.push(...s.courts);
    else units.push({ courts: s.courts.slice(), at: units.length });
  });
  const inv = cs => {
    const r = cs.map(c => rank[owner(c)]);
    return r.reduce((n, x, i) => n + r.slice(i + 1).filter(y => y < x).length, 0);
  };
  units.forEach(u => {
    const back = u.courts.slice().reverse();
    if (inv(back) < inv(u.courts)) u.courts = back;
    u.first = Math.min(...u.courts.map(c => rank[owner(c)]));
  });
  return units;
}

/* The schedule kept goes into S.matches and the tournament gets its report. It is built once more from its layout: a candidate keeps
   only its measures, not its matches.
   rec: the schedule the generator recommends; kept: the same, or the option the organizer picked. */
function keepSchedule(ev, divs, slots, base, full, rec, kept) {
  const picked = kept !== rec;
  const alts = otherOptions(ev, full, kept, rec, picked);
  BUILD.inRow = kept.inRow;
  const ms0 = schedFrom(ev, divs, slots, kept.r);
  const ms = inCourtOrder(ev, divs, slots, kept.r, ms0);
  /* the courts renumbered (18.151: they can change a team's courts, so the vector) and the pauses move matches after the schedule
     was judged: what the organizer is shown is measured again, with the layout's own tie-breakers as completeLayout did */
  const moved = netPause(ev) && pauseBeforeNets(ev, ms);
  const o = ms !== ms0 || moved ? objective(ev, ms, objTerm(kept.r.q, 'minor')) : null;
  S.matches.push(...ms);
  const tape = kept.r.tape;
  ev.schedSig = sig(ev);
  ev.schedStale = false;
  ev.poStale = false;
  markBuilt(ev);
  ev.builtAt = Date.now();
  ev.report = {
    base,
    picked,
    me: o ? shownMeasures(o) : kept.m,
    v: o ? o.v : kept.v,
    alts,
    slot: slotMin(ev),
    layout: tape ? 'tape' : 'pools',
    /* these two lists are read by the page as facts (18.157: « starts later, at 9:00 » for a category that starts at opening, « in
       waves » for four quarter-finals at once): the plan of the layout, and only when the schedule really does it */
    pri: tape && tape.pri && !tape.back ? divs.filter((d, i) => tape.pri[i] > 0 && inWaves(d, ms)).map(d => d.id) : [],
    /* 18.126: the categories that start later than asked, the day being read backward from its end (tapeBackward, backStarts) */
    late: tape && tape.from ? divs.filter((d, i) => tape.from[i] > startSlot(slots, d) && startsLate(slots, d, ms)).map(d => d.id) : [],
    opt: tape ? { T: tape.T, dir: tape.dir, big: tape.big, fill: tape.fill, w: tape.w, oi: tape.oi } : null
  };
}

/* Is the first round of the main bracket of a category played at more than one time? */
function inWaves(d, ms) {
  const main = ms.filter(m => m.div === d.id && m.stage === 'main');
  const first = Math.min(...main.map(m => m.round));
  return new Set(main.filter(m => m.round === first).map(m => m.start)).size > 1;
}

/* Does a category play its first pool match after the time it could start at? */
function startsLate(slots, d, ms) {
  const pool = ms.filter(m => m.div === d.id && m.stage === 'pool');
  return pool.length > 0 && Math.min(...pool.map(m => m.start)) > slots[startSlot(slots, d)].t;
}

/* 18.151 (Rayan: « il faut VRAIMENT que l'algorithme marche »): the best n schedules so far, each pool in the fewest rounds it can
   (tighten): one more candidate each, kept only if better (10 courts, 8/6/6 teams: 18:05 became a day that fits).
   18.153: and the best court-per-pool schedule, whatever its rank. Each pool sits alone on its courts there, in its order: the
   layout tighten gains the most rounds on (6 courts, 16 teams in two pools of 8: 18:00 that way, 19:00 without).
   18.157: with « Up to 4 matches without a referee », each layout is also tightened up to that number. */
function tightenBest(ev, divs, slots, pools, full, n, tryFull) {
  const ranked = full.slice().sort((a, b) => objCmp(a.v, b.v));
  const perPool = ranked.filter(f => pools.includes(f.r)).slice(0, 1);
  const layouts = new Set(
    ranked
      .slice(0, n)
      .concat(perPool)
      .map(f => f.r)
  );
  const some = isFinite(noRefMax(ev)) ? noRefMax(ev) : 0;
  [...layouts]
    .flatMap(r => [tighten(ev, divs, slots, r), some ? tighten(ev, divs, slots, r, some) : null])
    .filter(Boolean)
    .forEach(tryFull);
}

/* Rayan, 13 Dec. 2026: a default order of matches (Chris's) may change only when that removes a round and keeps the same last round.
   Every schedule of full that plays one out of its order is dropped, unless it beats the best schedule that keeps them all:
     - its pools still end on their last round: on the hard rules, the day, a final, the courts asked for, the referees or the
       categories' courts, never for fewer court changes of the teams or a tie-breaker;
     - a pool plays its last round earlier: on the hard rules or the minutes after closing time only.
   18.153, the review: 6, 5 and 4 teams on 3 courts played the last match of a pool of 5 first, for fewer court changes of the
   teams. A typed order is never changed by any placer. */
const ORDER_WORTH = { lastKept: OBJ_KEYS.indexOf('teamChg'), lastMoved: OBJ_KEYS.indexOf('thirds') };

function keepOrders(ev, divs, full) {
  const pools = divs.flatMap(d =>
    d.pools.filter(p => poolOrd(d, p, poolMatches(d, p))).map(p => ({ pk: d.id + '/' + p.id, lastAt: lastRoundOf(ev, divs, d, p) }))
  );
  /* how many terms of the judge a layout may change the orders for; 0: it changes none */
  const worth = r => {
    let terms = 0;
    for (const { pk, lastAt } of pools) {
      const l = r.placed.filter(x => x.pk === pk).sort((a, b) => a.si - b.si);
      if (l.every((x, i) => !i || x.s >= l[i - 1].s)) continue;
      const before = Math.max(...l.filter(x => x.si < lastAt).map(x => x.s));
      if (l.some(x => x.si >= lastAt && x.s < before)) return ORDER_WORTH.lastMoved;
      terms = ORDER_WORTH.lastKept;
    }
    return terms;
  };
  const all = full.map(f => ({ f, terms: worth(f.r) }));
  const best = bestOf(all.filter(x => !x.terms).map(x => x.f));
  if (!best) return;
  const kept = all.filter(x => !x.terms || objCmp(x.f.v, best.v, x.terms) < 0).map(x => x.f);
  full.splice(0, full.length, ...kept);
}

/* Steps 1 to 3 of a build: every whole schedule worth judging, added to full. The pool placers aim at inRowAim (contract.js): the
   ideal number of matches in a row, or the organizer's maximum when buildEvent0 searches a second time (lastResort). */
function searchSchedules(ev, divs, slots, base, lite, full) {
  const mode = lite ? 'lite' : 'full';
  /* 1. the pool layouts: a court per pool, then the columns */
  const pools = poolLayouts(ev, divs, slots);
  const cands = pools.slice();
  const want = poolMatchCount(divs);
  const qOf = r => quickScore(ev, divs, slots, r);
  columnLayouts(ev, divs, slots, lite, want, qOf, cands);
  /* 2. the quick vector of each layout (quickScore, objective.js), the most promising polished */
  const priC = rankLayouts(ev, divs, slots, base, lite, want, qOf, cands);
  /* 3. whole schedules for the best layouts, each judged for real */
  const fits = refFit(ev);
  const fit = cands.some(fits);
  const tryFull = r => (fit && !fits(r) ? null : completeLayout(ev, divs, slots, full, r));
  const top = cands.slice(0, SEARCH.completed[mode]);
  top.forEach(tryFull);
  cleanestLayouts(cands, top.length, SEARCH.cleanest[mode]).forEach(tryFull);
  blockFirst(cands, SEARCH.blocks[mode])
    .filter(r => !top.includes(r))
    .forEach(tryFull);
  priC.forEach(tryFull);
  sequenceLayouts(ev, divs, slots, base, want, qOf, top.concat(priC), tryFull);
  if (!lite) {
    /* the court-per-pool layouts always stay in the running (the quick ranking can misjudge them) */
    cands.filter(r => pools.includes(r) && !top.includes(r)).forEach(tryFull);
    retryBest(ev, divs, slots, base, want, qOf, full, tryFull);
  }
  /* 18.139: the best schedules so far, their borrowed matches grouped (regroup): one more candidate each, kept only if better.
     A grouped schedule with more net changes than the one it comes from is dropped: grouping is for fewer net changes (Rayan), and
     the judge ranks the categories on a court before the nets (the bench: one fewer category change had cost six more nets). */
  full
    .slice()
    .sort((a, b) => objCmp(a.v, b.v))
    .slice(0, SEARCH.regroup[mode])
    .forEach(f => {
      const g = regroup(ev, divs, slots, f.r);
      if (!g) return;
      const n = full.length;
      tryFull(g);
      if (full.length > n && full[n].m.netChg > f.m.netChg) full.splice(n, 1);
    });
  tightenBest(ev, divs, slots, pools, full, SEARCH.tighten[mode], tryFull);
  completeUntilSound(cands, full, tryFull, SEARCH.moreIfBroken[mode]);
  keepOrders(ev, divs, full);
}

/* 18.153 (Rayan, 26 Dec. 2026: « Ajoute une option d'autoriser 3 matchs de suite, mais ça ne devrait JAMAIS ARRIVER. Si ça arrive…
   l'option doit être cochée et met les back to back »). A third match in a row is worth looking for only when the organizer allows
   it (maxPlay above the ideal) and the best schedule without one still ends after closing time: never to end earlier inside the
   hours. full: the schedules of the first search. */
function lastResort(ev, full) {
  const best = bestOf(full);
  return !!best && thirdsAllowed(ev) && objTerm(best.v, 'lateMin') > 0;
}

/* One build. seedNum: the draw to use (a rebuild that must give the same schedule),
   else the tournament's own. pick: the signature of the option to keep instead of the best one. lite: the quick search of the
   trials (SEARCH). */
function buildEvent0(ev, seedNum, pick, lite) {
  const divs = startBuild(ev);
  const outer = BUILD;
  BUILD = newBuild();
  try {
    const slots = slotsOf(ev);
    /* the same categories and teams always give the same draws, so the same schedule while the settings do not change */
    const base = seedNum ?? strSeed(sig(ev));
    /* 1 to 3. the pool layouts, their ranking, whole schedules (searchSchedules): no team plays a third match in a row */
    const full = [];
    searchSchedules(ev, divs, slots, base, lite, full);
    /* 1 to 3 again, as a last resort: the same search with up to the organizer's maximum in a row. The judge then chooses among
       the schedules of both (fewer minutes after closing time first, then fewer third matches in a row, before anything else) */
    if (lastResort(ev, full)) {
      BUILD.inRow = maxPlay(ev);
      searchSchedules(ev, divs, slots, base, lite, full);
    }
    /* 4. the best one, or the option the organizer picked */
    const rec = groupedOf(ev, full, bestOf(full));
    keepSchedule(ev, divs, slots, base, full, rec, (pick && full.find(x => x.sig === pick)) || rec);
  } finally {
    BUILD = outer;
  }
}

/* « Generate ». pick: the signature of another option shown to the organizer ("Choices made"): rebuilds with the same draw and
   keeps that option, as it was shown. Pools with longer matches get their real times inside the build (retimePools), before the
   playoffs are placed: the playoffs rebuilt alone start from the same pool matches. */
function buildEvent(ev, seedNum, pick) {
  syncDays(ev);
  buildEvent0(ev, seedNum, pick);
  ev.report.delays = null;
  ev.report.delayState = null;
}
