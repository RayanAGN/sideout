/* Sideout · js/sched/build.js
   Layer 9: one build, from the tournament's settings to the schedule in S.matches.

   For:      trying many layouts of the pools, completing the best ones with their playoffs, keeping the best schedule and the other
             options shown to the organizer; trying something without leaving a trace; looking for a later start that helps.
   Offers:   buildEvent (the entry point of « Generate ») and buildEvent0 (one build, no touch-up; lite = the quick search of the
             trials). buildEvent0 starts from startBuild (the pools of every category) and reads as four numbered steps:
               1. the pool layouts   packPools (place-pools.js) for a few draws, then columnLayouts (the courts filled in columns);
               2. their ranking      rankLayouts (a quick score of each, the most promising polished);
               3. whole schedules    completeLayout (one layout with its playoffs: schedFrom, itself layoutMatches, numberRounds,
                                     reserveSwiss), sequenceLayouts, retryBest (the best ones again with other referee draws);
               4. the one kept       bestOf, then keepSchedule (into S.matches, with the report and otherOptions).
             SEARCH says how many candidates each step tries.
             Around a build: simulate (run anything, then put everything back), strSeed; probeStart, delayTries, findDelays (the
             search for later starts, in the background) and delayRun (the search running now).
   Uses:     contract.js (BUILD, mkMatch, the setting readers), pools-model.js (makePools, the matches and the Swiss rounds of a
             pool), calendar.js (slotsOf, netAllow, the clock), referees.js (pairRefs), place-pools.js (packPools, packTape,
             tapeOptions, autoSplit, polish, retimePools), place-playoffs.js (placePlayoffs), objective.js (quickScore, schedScore,
             the measures of the report, delayGain); model.js (S, sig, syncDays), utils.js (rng).
             One call goes the wrong way, to a later layer: buildEvent ends by redoing, with relayPlan and relayApply of edits.js,
             each category whose pools have longer matches. It goes when the placers place real durations (the pass on hours and
             durations).
   Does not: change a schedule once it exists (edits.js), or draw anything on a page.

   What outlives a call in the whole generator, all of it (nothing else is kept between two builds):
     BUILD (contract.js)       the build's own memory, made at the start of buildEvent0 and put back at its end. A variable of the
                               whole generator for now: the placers read it without being handed it. It becomes an argument in the
                               passes that rework the placers.
     ev.report, ev.schedSig, ev.schedStale, ev.poStale, ev.builtAt   the result, written on the tournament (the list BUILT).
     ev.divCourts, ev.courtNet written by schedFrom for EVERY candidate tried, read by the playoff placer during the build and again by
                               rebuildPlayoffs later: they must match the schedule kept, which keepSchedule sees to.
     delayRun                  which search for later starts is running (so that a newer build cancels an older search).
     swissBusy (edits.js)      syncSwiss is running.
     SLOT_C, SLOT_AT, NA_MEMO  small memories of calendar.js, keyed by the object they describe.
     DIV_EV (contract.js)      the tournament of a category.
     window.SCHED_DEBUG        the bench only: when set, buildEvent logs every complete candidate in it.
   The draws: in a build, every random choice comes from rng(seed) with a seed derived from the categories and their teams
   (strSeed(sig(ev))), so the same tournament with the same settings always gives the same schedule. The ORDER in which candidates
   are tried is part of the result, and so are the numbers each draw's seed is made of (base * 7919 + ..., base * 13 + ...): changing
   one changes every schedule.
   Two draws come from the clock instead, outside a build, and are not repeatable: the « random draw » of the teams into pools
   (makePools, pools-model.js) and the referees of a bracket drawn again when a team is absent (absentTeam, edits.js). */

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
      let after = -1;
      let inRow = 0;
      for (let r = 1; r <= R; r++) {
        let s = after + 1;
        let placed = 0;
        const used = [];
        if (inRow >= maxPlay(ev)) {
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
}

/* Matches of one candidate layout: its pool matches, the Swiss rounds and the playoffs (on the division's courts, right after its pools).
   Leaves on the tournament what the playoff placer reads (ev.divCourts, ev.courtNet: see the top of this file). */
function schedFrom(ev, divs, slots, best, base) {
  const ms = [];
  const occ = layoutMatches(ev, divs, slots, best, ms);
  numberRounds(ms);
  reserveSwiss(ev, divs, slots, occ, ms);
  ev.divCourts = Object.fromEntries(Object.entries(best.divCourts || {}).map(([k, v]) => [k, [...v]]));
  ev.courtNet = best.lastNet || [];
  retimePools(ev, divs, ms);
  if (refPair(ev)) pairRefs(ev, ms); /* after the pool times are final (review of 18.87) */
  ms.push(...placePlayoffs(ev, divs, ms, base));
  return ms;
}

/* How hard a build searches: how many candidates each step makes or keeps. full: « Generate »; lite: the quick search of the trials
   (the capacity card, a later start, a category redone on its own), about a quarter of the work. Nobody asked for these values: they
   were set by hand, version after version, on Chris's tournaments, so that a build stays between 1 and 2 seconds. Changing one
   changes which schedules are tried, so which one wins: compare a whole bench before and after (tools/check.sh --full). */
const SEARCH = {
  /* referee draws of the court-per-pool layout (every other one lets the categories that start first pick their courts first) */
  poolDraws: { full: 8, lite: 2 },
  /* the orders of categories are ranked with the columns filled both ways, unless there are more orders than this */
  bothDirsUpTo: 24,
  /* lite: orders of categories kept for each column height (full: as many as tapeOptions asks for) */
  liteOrders: 2,
  /* lite: one column layout in three is placed */
  liteEvery: 3,
  /* layouts where a category ends its pools early to play its playoffs in waves, kept after the quick ranking */
  waves: { full: 6, lite: 2 },
  /* best layouts polished (fewer long breaks) */
  polished: { full: 10, lite: 4 },
  /* best layouts completed with their playoffs and scored for real */
  completed: { full: 14, lite: 4 },
  /* draws of the court-per-pool layout that are always completed, even ranked lower (full only) */
  formerKept: 3,
  /* retryBest (full only): the best complete schedules again with other draws. big: a tournament of more than bigFrom pool matches
     gets a little less, to stay quick. */
  retry: {
    bigFrom: 150,
    /* more referee draws of the court-per-pool layout, and how many of them are completed (fewer from hugeFrom pool matches on) */
    poolDraws: { usual: 16, big: 8 },
    poolKept: 16,
    hugeFrom: 200,
    poolKeptHuge: 4,
    /* other draws of the playoff referees for each schedule retried */
    refDraws: { usual: 8, big: 4 },
    /* column layouts retried, and the pool draws tried for each */
    layouts: { usual: 5, big: 3 },
    layoutDraws: { usual: 4, big: 2 },
    /* the court-per-pool layout when no column layout retried left it its turn: draws, and how many are completed */
    latePoolDraws: 8,
    latePoolKept: 4
  }
};

/* The column layouts worth trying (tapeOptions), each placed for real (packTape) and added to cands; then the same with a block of
   courts per category (autoSplit). pickOrders ranks the orders of categories tapeOptions hands it (pool) and keeps the k best. */
function columnLayouts(ev, divs, slots, base, lite, want, qOf, cands) {
  const every = lite ? SEARCH.liteEvery : 1;
  const pickOrders = (pool, T, k) =>
    pool
      .map(order => {
        let q = Infinity;
        for (const dir of pool.length > SEARCH.bothDirsUpTo ? [0] : [0, 1])
          for (const fill of divs.length > 1 ? ['div', 'all'] : ['div']) {
            /* the same fixed draw for every order and every tournament: the orders tried never depend on luck */
            const r = packTape(ev, divs, slots, rng(7919 + 50), { order, T, dir, big: false, fill, w: 1, pair: false, oi: -1, dT: 0 });
            if (r.placed.length < want) continue;
            qOf(r);
            q = Math.min(q, r.q);
          }
        return { order, q };
      })
      .sort((a, b) => a.q - b.q)
      .slice(0, lite ? SEARCH.liteOrders : k)
      .map(x => x.order);
  tapeOptions(ev, divs, slots, pickOrders).forEach((o, i) => {
    if (i % every === 0 && !netAllow(ev)) cands.push(packTape(ev, divs, slots, rng(base * 7919 + 100 + i), o));
  });
  /* 18.58 (Rayan: « favorise TOUT LE TEMPS de garder les catégories sur les mêmes terrains »). With no preferred courts, the layouts
     above never tried giving each category its own block of courts, so a schedule with categories mixed on the last courts was kept
     even when a clean one ends at the same time (as with preferred courts). The same layouts are now also tried with an automatic
     split; the ranking then keeps the clean one unless mixing saves a whole round. */
  const split = autoSplit(ev, divs, slots);
  if (!split) return;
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
      cands.push(packTape(ev, divs, slots, rng(base * 7919 + 300 + i), Object.assign({}, o, { pref })));
    });
  } finally {
    divs.forEach((d, i) => {
      if (had[i] === undefined) delete d.prefCourts;
      else d.prefCourts = had[i];
    });
  }
}

/* Ranks the pool layouts with the quick score and polishes the most promising (cands is sorted in place, best first). Returns apart the
   layouts where a category ends early to play its playoffs in waves: the quick score cannot see their playoffs. */
function rankLayouts(ev, divs, slots, base, lite, want, qOf, cands) {
  const mode = lite ? 'lite' : 'full';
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
      .slice(0, SEARCH.waves[mode]);
  }
  cands.sort((a, b) => a.q - b.q);
  /* polish the most promising layouts (fewer long breaks), then rank them again */
  const RP = rng(base * 13 + 3);
  cands.slice(0, SEARCH.polished[mode]).forEach(r => {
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
  return priC;
}

/* The bench only (window.SCHED_DEBUG): what the ranking of the layouts looked like. */
function logLayouts(DBG, cands, tA) {
  DBG.tCands = performance.now() - tA;
  DBG.n = cands.length;
  DBG.rect = cands
    .filter(r => r.tape && (r.tape.rect || r.tape.pair))
    .slice(0, 6)
    .map(r => ({
      q: r.q,
      qp: r.qp,
      rank: cands.indexOf(r),
      o: JSON.stringify(Object.assign({}, r.tape, { order: r.tape.order.join('') }))
    }));
  DBG.greedy = cands
    .filter(r => r.tape && !r.tape.T)
    .map(r => ({
      q: r.q,
      qp: r.qp,
      rank: cands.indexOf(r),
      o: JSON.stringify(r.tape).slice(0, 90),
      last: Math.max(...r.placed.map(x => x.s))
    }));
}

/* The bench only: the layouts that were completed first, as ranked. */
function logCompleted(DBG, cands) {
  DBG.c = cands.slice(0, SEARCH.completed.full).map(r => ({
    q: r.q,
    qp: r.qp,
    tape: r.tape && { order: r.tape.order.join(''), T: r.tape.T, dir: r.tape.dir, big: r.tape.big, fill: r.tape.fill },
    last: Math.max(...r.placed.map(x => x.s))
  }));
}

/* The best complete schedules again with other referee draws and touch-ups (tryFull keeps one only if it is better): the result depends
   much less on luck. full: the complete schedules built so far, tryFull adds to it. */
function retryBest(ev, divs, slots, base, want, qOf, full, tryFull) {
  const RE = SEARCH.retry;
  /* big tournaments: a little less, to stay quick */
  const size = want > RE.bigFrom ? 'big' : 'usual';
  /* the court-per-pool layout with `draws` more referee draws, the `kept` best built for real */
  const morePools = (draws, kept) => {
    const more = [];
    for (let j = 0; j < draws; j++) {
      const r = packPools(ev, divs, slots, rng(base * 7919 + 7000 + j * 31), j % 2 === 1);
      if (r.placed.length < want) continue;
      qOf(r);
      more.push(r);
    }
    more
      .sort((a, b) => a.q - b.q)
      .slice(0, kept)
      .forEach(r => tryFull(r));
  };
  /* the same pool layout with other playoff referee draws */
  const moreRefDraws = f => {
    for (let j = 1; j <= RE.refDraws[size]; j++) tryFull(f.r, base + j * 101);
  };
  const seenO = new Set();
  let n = 0;
  let poolsDone = false;
  for (const f of full.slice().sort((a, b) => a.e.score - b.e.score)) {
    if (!f.r.tape) {
      if (poolsDone) continue;
      poolsDone = true;
      morePools(RE.poolDraws[size], want < RE.hugeFrom ? RE.poolKept : RE.poolKeptHuge);
      moreRefDraws(f);
      continue;
    }
    const k = JSON.stringify(f.r.tape);
    if (seenO.has(k)) continue;
    seenO.add(k);
    if (++n > RE.layouts[size]) break;
    for (let j = 1; j <= RE.layoutDraws[size]; j++) {
      const r = packTape(ev, divs, slots, rng(base * 7919 + 5000 + n * 97 + j * 13), f.r.tape);
      if (r.placed.length < want) continue;
      polish(ev, slots, r, rng(base * 13 + 3 + j * 7), divs);
      qOf(r);
      tryFull(r);
    }
    moreRefDraws(f);
  }
  /* 18.4: the court-per-pool layout always gets its own draws, even when the column layouts retried all rank before it (a lucky draw
     can end sooner) */
  if (!poolsDone && full.some(f => !f.r.tape)) morePools(RE.latePoolDraws, RE.latePoolKept);
}

/* The other options, for the organizer (« Choices made »): for each compromise of the kept schedule (me: its measures), the best
   schedule tried without it, or with less of it. rec: the schedule the generator recommends; picked: the organizer chose another. */
function otherOptions(ev, full, me, rec, picked) {
  const alts = [];
  const lenMs = slotMin(ev) * MIN;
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

/* One pool layout (r) completed into a whole schedule (schedFrom), scored (schedScore) and added to full. pb: the draw of the playoff
   referees, the build's own (base) unless another one is being tried. Each entry of full: { r, e: the score with its measures
   (e.m: what the organizer is shown), pb, sig }. sig is what finds this very schedule again when the organizer picks it in
   « Choices made »: its layout, its quick score and its rank among the schedules completed. */
function completeLayout(ev, divs, slots, base, DBG, full, r, pb) {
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
  const tape = r.tape ? JSON.stringify(Object.assign({}, r.tape, { order: r.tape.order.join('') })) : 'pools';
  const sig = tape + '|' + Math.round(r.q) + '|' + full.length + (pb !== base ? '|p' + pb : '');
  full.push({ r, e, pb, sig });
  if (DBG) DBG.full.push({ tape, q: r.q, score: e.score, parts: e.parts, v: objective(ev, ms) });
}

/* The complete schedule with the lowest score; among equals, the one completed first. */
const bestOf = full => full.reduce((best, f) => (!best || f.e.score < best.e.score ? f : best), null);

/* 18.24: the layouts completed so far, once more with the pools following Chris's sequences (o.soft of packTape), when a pool of
   more than 4 teams has one */
function sequenceLayouts(ev, divs, slots, base, want, qOf, layouts, tryFull) {
  if (!divs.some(d => d.pools.some(p => p.teams.length > 4 && !isSwiss(d, p) && !poolSpec(d, p).seq))) return;
  const RS = rng(base * 13 + 6);
  layouts
    .filter(r => r.tape && !r.tape.rect)
    .forEach((r, i) => {
      const t = packTape(ev, divs, slots, rng(base * 7919 + 9000 + i), Object.assign({}, r.tape, { soft: true }));
      if (t.placed.length < want) return;
      polish(ev, slots, t, RS, divs);
      qOf(t);
      tryFull(t);
    });
}

/* The schedule kept goes into S.matches and the tournament gets its report. It is built once more, last: schedFrom leaves on the
   tournament the courts of the schedule it builds (ev.divCourts, ev.courtNet), which must be those of the schedule kept.
   rec: the schedule the generator recommends; kept: the same, or the option the organizer picked. */
function keepSchedule(ev, divs, slots, base, full, rec, kept, DBG) {
  const picked = kept !== rec;
  const me = kept.e.m;
  const alts = otherOptions(ev, full, me, rec, picked);
  const ms = schedFrom(ev, divs, slots, kept.r, kept.pb);
  if (DBG) DBG.best = { q: kept.r.q, e: kept.e };
  S.matches.push(...ms);
  const tape = kept.r.tape;
  ev.schedSig = sig(ev);
  ev.schedStale = false;
  ev.poStale = false;
  ev.builtAt = Date.now();
  ev.report = {
    over: false,
    base,
    pb: kept.pb,
    picked,
    me,
    alts,
    slot: slotMin(ev),
    layout: tape ? 'tape' : 'pools',
    pri: tape && tape.pri ? divs.filter((d, i) => tape.pri[i] > 0).map(d => d.id) : [],
    parts: kept.e.parts,
    opt: tape ? { T: tape.T, dir: tape.dir, big: tape.big, fill: tape.fill, w: tape.w, oi: tape.oi } : null
  };
}

/* One build, with no touch-up afterwards (buildEvent adds it). seedNum: the draw to use (a rebuild that must give the same schedule),
   else the tournament's own. DBG: the bench's log. pick: the signature of the option to keep instead of the best one. lite: the
   quick search of the trials (SEARCH). */
function buildEvent0(ev, seedNum, DBG, pick, lite) {
  const mode = lite ? 'lite' : 'full';
  const divs = startBuild(ev);
  const outer = BUILD;
  BUILD = newBuild();
  try {
    const slots = slotsOf(ev);
    /* the same categories and teams always give the same draws, so the same schedule while the settings do not change */
    const base = seedNum ?? strSeed(sig(ev));
    /* 1. the pool layouts: a court per pool (a few referee draws, both placement orders), then the columns */
    const cands = [];
    for (let i = 0; i < SEARCH.poolDraws[mode]; i++) cands.push(packPools(ev, divs, slots, rng(base * 7919 + i), i % 2 === 1));
    const want = poolMatchCount(divs);
    const qOf = r => quickScore(ev, divs, slots, r, DBG);
    const tA = performance.now();
    columnLayouts(ev, divs, slots, base, lite, want, qOf, cands);
    /* 2. a quick score of each layout (quickScore, objective.js), the most promising polished */
    const priC = rankLayouts(ev, divs, slots, base, lite, want, qOf, cands);
    if (DBG) logLayouts(DBG, cands, tA);
    /* 3. whole schedules for the best layouts, each scored for real */
    const full = [];
    const tryFull = (r, pb = base) => completeLayout(ev, divs, slots, base, DBG, full, r, pb);
    const top = cands.slice(0, SEARCH.completed[mode]);
    top.forEach(r => tryFull(r));
    priC.forEach(r => tryFull(r));
    sequenceLayouts(ev, divs, slots, base, want, qOf, top.concat(priC), tryFull);
    if (DBG) logCompleted(DBG, cands);
    if (!lite) {
      /* the court-per-pool layout always stays in the running (its best draws: the quick ranking can misjudge it) */
      cands
        .filter(r => !r.tape)
        .slice(0, SEARCH.formerKept)
        .forEach(r => {
          if (!top.includes(r)) tryFull(r, base);
        });
      retryBest(ev, divs, slots, base, want, qOf, full, tryFull);
    }
    /* 4. the best one, or the option the organizer picked */
    const rec = bestOf(full);
    keepSchedule(ev, divs, slots, base, full, rec, (pick && full.find(x => x.sig === pick)) || rec, DBG);
  } finally {
    BUILD = outer;
  }
}

/* pick: the signature of another option shown to the organizer ("Choices made"): rebuilds with the same draw and keeps that option */
function buildEvent(ev, seedNum, pick) {
  syncDays(ev);
  /* test harness only: each full candidate with its schedScore and its objective vector */
  const DBG = window.SCHED_DEBUG ? (window.SCHED_DEBUG = { full: [], keys: objKeys(ev) }) : null;
  buildEvent0(ev, seedNum, DBG, pick);
  /* 18.39: a category that has pools with longer matches is then placed again on its own, the others frozen, and kept when it ends
     sooner (on Chris's tournament, a pool at 60 min among pools at 45: pools end at 16:45 instead of 17:30) */
  {
    const slot = slotMin(ev);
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
  if (!me.teams3 && !me.changes && !me.noRef && !me.prefOver && !r.over) return []; /* 18.25: also when the day ends after closing time */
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
