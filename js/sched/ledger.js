/* Sideout · js/sched/ledger.js
   Layer 4: the hard rules. The one list of what a schedule may never do.

   For:      who is busy when, matches in a row, and checking a whole schedule against every hard rule (a team, a court or a
             referee twice at once, max matches in a row, pauses, court hours, start times, playoffs after the pools, nets that must
             not change).
   Offers:   busyBook (the one table of who is busy when: the courts, the teams that play or referee) and earliestOn (the earliest
             time a court can take a match by the hard rules, or Infinity when none before a given limit): asked before a match
             is placed once the pool grid is made; backToBack
             (the one predicate of « in a row »: the next match starts before the team has rested, restedAt: one whole match, or
             a pause of the day, pausesOf), poolRuns (each team's matches in a row, read by the hard rule and by the warning of
             report.js), thirdsInRow (the pool matches past the ideal in a run: the last resort the judge counts), inRowSlots (the
             same on the slot grid, for the pool placers), rightAfter (a match that starts less than
             restGap after another ends: the grid and the referees); netOut
             (matches off their net's courts); overHours (matches past closing time); schedViolations (every hard rule broken, as
             data); seatTeams (the teams a bracket seat or a Swiss round not paired yet may turn out to be).
   Inside:   schedViolations is a list of rule families, RULE_FAMILIES at the end of the file, checked one after the other on the same
             facts (ruleFacts: the matches, who plays and referees when). One family = one function rules…(V) that adds what it
             finds to V.out (rulesCourtClash, rulesCourtHours, rulesTeams, rulesSeats, rulesInRow...). A new hard rule is a new
             family in that list, or a line in the family it belongs to.
   Uses:     contract.js (idealInRow, maxPlay, poDayOf, refCap, thirdPlace), pools-model.js (isSwiss, poolMatches, swissRounds),
             brackets-model.js (bracketShape, consSeeds, poSeeds), calendar.js (closesLast, courtFit, courtNo, courtWin, dayCloses,
             dayOpens, FIT_TRIES, mEnd, mLen, netAllow, overlap, pausesOn, poolStartHM, startFloor), utils.js (at, hm, midnight,
             MIN), model.js (dayCfg, dayIndex, dayTs, S, schedDay).
   Does not: place or move anything, and holds no text: what it finds is shown by the pages (js/organizer.js, js/grid.js,
             js/actions.js). The pool placers (place-pools.js) and the playoff placer still keep their own table of who is busy while
             they build a candidate (CLAUDE.md, Known debt); everything that places a match after them asks busyBook. */

/* A stop shorter than this never rests a team: 15 minutes. Rayan, 23 Dec. 2026: « 5 min, ce n'est pas du repos » (the generator
   started a match 5 minutes after the hour to call it a rest, and every next match of that court came 5 minutes late). Then, asked
   on 26 Dec. 2026 whether a third match may start 15 minutes later: « Pourquoi il y aurait un 15 min de pause ? », « Pas 10 minutes,
   juste met les back to back ». So no wait the generator chooses is a rest, whatever its length (restedAt, below), and this number
   only says two things: how long a pause set by the organizer must leave a team to be its rest, and what « right after » means
   for two slots of the grid and for a referee (rightAfter). */
const IN_ROW_GAP = 15 * MIN;

/* IN_ROW_GAP, or one match as long for a shorter one (an empty 10-minute slot is a rest; with 15 minutes the team of 10-minute matches
   had to sit out 2 slots, and the slot grid of the placers did not know it). */
const restGap = (lenFirst = Infinity) => Math.min(IN_ROW_GAP, lenFirst);

/* The next match starts right after the first one: less than restGap after its end. On the slot grid, two slots that follow each
   other and are not right after one another have a pause, a closed gym or the night between them. */
const rightAfter = (endFirst, startNext, lenFirst) => startNext - endFirst < restGap(lenFirst);

/* The pauses of every day (calendar.js), as instants: what backToBack and restedAt are given. */
const pausesOf = ev => Array.from({ length: ev.days }, (_, d) => pausesOn(ev, d)).flat();

/* When a team whose match of lenFirst ended at endFirst has rested: one whole match later (it sits one out, as an empty slot of the
   grid), or sooner at the end of a pause of the day (Chris counts a break the same way). 18.153 (Rayan, 26 Dec. 2026: « Pourquoi il
   y aurait un 15 min de pause ? »): with « 15 minutes apart » as the whole rule, the generator started a third match 15 minutes
   late to call it a rest, as it did with 5 minutes until 18.151: that court then played at 11:15, 12:15, 13:15 beside the others on
   the hour, and the day ended 15 minutes after closing time. A wait chosen by the generator is not a rest; a match the team sits
   out, or a pause the organizer set, is. */
const restedAt = (endFirst, lenFirst, pauses) =>
  Math.min(endFirst + lenFirst, ...pauses.filter(p => p.s >= endFirst && p.e - endFirst >= restGap(lenFirst)).map(p => p.e));

/* THE predicate of « in a row », in real time (Rayan, 13 Dec. 2026: max matches in a row is a hard rule; one definition for the hard
   rule, the placers, the tools and the warning the organizer reads, so that they never disagree): the next match starts before the
   team has rested (restedAt). pauses: pausesOf(ev); without them no pause counts as a rest. */
const backToBack = (endFirst, startNext, lenFirst, pauses = []) => startNext < restedAt(endFirst, lenFirst, pauses);

/* Max matches in a row on the slot grid (the pool placers): how many matches a team plays back to back with the one in slot s, A = the
   slots where the team plays. On the grid a team rests in an empty slot, or between two slots that do not follow right after one
   another (rightAfter: a pause, the night). A slot's end is e (slotsOf). */
function inRowSlots(A, s, slots) {
  let n = 1;
  const tied = k => rightAfter(slots[k].e, slots[k + 1].t, slots[k].e - slots[k].t);
  for (let k = s; k > 0 && A.has(k - 1) && tied(k - 1); k--) n++;
  for (let k = s; k + 1 < slots.length && A.has(k + 1) && tied(k); k++) n++;
  return n;
}

/* Each team's runs of pool matches in a row (playoff rounds may follow each other: « max in a row » is a pool rule), in order of
   time: [{ t, ms }], one entry per run of 2 matches or more. ms: the matches of a schedule that have a time. Read by the hard rule
   (rulesInRow) and by the warning the organizer reads (fairness, report.js). */
function poolRuns(ev, ms) {
  const PZ = pausesOf(ev);
  const plays = {};
  ms.forEach(m => {
    if (m.stage !== 'pool' || !isFinite(m.start)) return;
    [m.home, m.away].forEach(t => {
      if (t) (plays[t] = plays[t] || []).push(m);
    });
  });
  const out = [];
  Object.entries(plays).forEach(([t, l]) => {
    l.sort((a, b) => a.start - b.start);
    let run = [l[0]];
    for (let i = 1; i <= l.length; i++) {
      if (i < l.length && backToBack(mEnd(l[i - 1]), l[i].start, mLen(l[i - 1]), PZ)) run.push(l[i]);
      else {
        if (run.length > 1) out.push({ t, ms: run });
        run = [l[i]];
      }
    }
  });
  return out;
}

/* 18.153 (Rayan, 26 Dec. 2026: « Ajoute une option d'autoriser 3 matchs de suite, mais ça ne devrait JAMAIS ARRIVER »). The pool
   matches of a schedule that are past the ideal in a run (idealInRow, contract.js: the third match in a row of a team, and any
   after it), each match once even when it is so for both its teams. None while the organizer allows no more than the ideal: a
   match past his maximum is a hard rule broken (rulesInRow), not a last resort. Read by the judge (objective.js) and by what the
   organizer is told (report.js). */
function thirdsInRow(ev, ms) {
  const ideal = idealInRow(ev);
  if (maxPlay(ev) <= ideal) return [];
  return [...new Set(poolRuns(ev, ms).flatMap(r => r.ms.slice(ideal)))];
}

/* Who is busy when: the one table the tools that change a schedule ask before they place a match (Rayan, 14 Dec. 2026: the hard rules
   are the ledger's, not copied in each tool). Made from the matches that stay; each match placed is added (add). An interval is
   [s, e) in ms.
     busyUntil(c, who, s, e)     the end of what keeps court c or the teams who busy then, 0 when all are free;
     playsDuring(t, s, e)        team t plays then;
     teamFree(t, s, e)           team t neither plays nor referees then;
     rowAfter(t, s, e)           0 when a pool match of t at [s, e) leaves it at most max pool matches in a row, else a later time
                                 to try (past the neighbour that makes the run too long).
   max: the hard rule (maxPlay) unless the caller holds itself to fewer (the pools of a build aim at inRowAim, 18.153). */
function busyBook(ev, ms, max = maxPlay(ev)) {
  const PZ = pausesOf(ev);
  const courts = {};
  const teams = {};
  const put = (o, k, x) => (o[k] = o[k] || []).push(x);
  const hits = (l, s, e) => (l || []).filter(x => x.s < e && s < x.e);
  const book = {
    add(m) {
      if (!isFinite(m.start)) return;
      const x = { s: m.start, e: mEnd(m), m };
      if (m.court) put(courts, m.court, x);
      [m.home, m.away].forEach(t => {
        if (t) put(teams, t, Object.assign({ play: true, pool: m.stage === 'pool' }, x));
      });
      if (m.ref) put(teams, m.ref, Object.assign({ play: false }, x));
    },
    playsDuring: (t, s, e) => !!t && hits(teams[t], s, e).some(x => x.play),
    teamFree: (t, s, e) => !t || !hits(teams[t], s, e).length,
    busyUntil(c, who, s, e) {
      const l = hits(courts[c], s, e).concat(...who.filter(Boolean).map(t => hits(teams[t], s, e)));
      return l.length ? Math.max(...l.map(x => x.e)) : 0;
    },
    rowAfter(t, s, e) {
      if (!t) return 0;
      const l = (teams[t] || []).filter(x => x.pool);
      /* the nearest match on each side, as poolRuns walks them: with matches of different lengths, a long match and the short
         one after it can both still be « in a row » with a third */
      const nearest = (list, side) => list.reduce((best, y) => (!best || side * (y.s - best.s) < 0 ? y : best), null);
      const before = lo =>
        nearest(
          l.filter(y => y.s < lo && backToBack(y.e, lo, y.e - y.s, PZ)),
          -1
        );
      const after = (from, end) =>
        nearest(
          l.filter(y => y.s > from && backToBack(end, y.s, end - from, PZ)),
          1
        );
      let n = 1;
      let next = 0;
      for (let x = before(s); x; x = before(x.s)) {
        if (n === 1) next = restedAt(x.e, x.e - x.s, PZ);
        n++;
      }
      const first = after(s, e);
      if (first) next = Math.max(next, first.e);
      for (let x = first; x; x = after(x.s, x.e)) n++;
      return n > max ? next : 0;
    }
  };
  ms.forEach(book.add);
  return book;
}

/* The earliest time from lo when court c (its name) can take match m by the hard rules: the court open for the whole match (courtFit,
   calendar.js: its own hours, the pauses, the next day), after the start times asked (startFloor), its teams free (book: busyBook)
   and, for a pool match, not one match too many in a row. Infinity when the court cannot take it. who: the teams that must be free
   (a playoff seat: every team it may turn out to be, seatTeams). The one answer behind every match
   placed after the pool placers: the pools given their real lengths (retimePools) and the tools of edits.js. until: give up (Infinity)
   once the time reaches it, for a caller that only wants a court better than one it has. */
function earliestOn(ev, m, c, lo, book, who = [m.home, m.away], until = Infinity) {
  const L = mLen(m);
  let t = lo;
  for (let i = 0; i < FIT_TRIES; i++) {
    t = courtFit(ev, courtNo(c) - 1, t, L);
    if (!(t < until)) return Infinity;
    const rows = m.stage === 'pool' ? Math.max(...who.map(x => book.rowAfter(x, t, t + L))) : 0;
    const later = Math.max(startFloor(ev, m, t), book.busyUntil(c, who, t, t + L), rows);
    if (later <= t) return t;
    t = later;
  }
  return Infinity;
}

/* The matches of a list that are on a court of another net height, when « Never change nets » is asked and the courts can be split
   (netAllow, calendar.js; 0 otherwise). The judge counts each one as a broken hard rule (objective.js). */
const netOut = (ev, list, courtOf) => {
  const A = netAllow(ev);
  return A ? list.filter(x => A[x.div] && !A[x.div].has(courtOf(x))).length : 0;
};

/* 15.5 (found by a stress test of the app): when the schedule does not fit, matches go past closing time. Say so clearly instead of
   hiding it. */
function overHours(ev, list) {
  const ms = (list || S.matches).filter(m => m.ev === ev.id);
  if (!ms.length) return null; /* list: a candidate schedule (schedViolations, objective) */
  const last = ev.days - 1,
    late = ms.filter(m => {
      const d = dayIndex(ev, m.start);
      if (d > last) return true;
      return mEnd(m) > dayCloses(ev, d);
    });
  if (!late.length) return null;
  const lastEnd = Math.max(...ms.map(mEnd)),
    d0 = Math.min(dayIndex(ev, Math.min(...late.map(m => m.start))), last);
  return {
    n: late.length,
    close: dayCloses(ev, d0),
    closeDay: d0,
    lastEnd,
    nextDay: midnight(lastEnd - 1) > midnight(at(dayTs(ev, d0), '12:00')),
    ids: new Set(late.map(m => m.id))
  };
}

/* The hard rules of a schedule, one list (Rayan, 13 Dec. 2026: no team, court or referee twice at once, max matches in a row, pauses,
   court hours, start times, notBefore, playoffs after the pools). The same rules, counted the same way, as the
   stress bench's own checker (tests/stress.js, B.check; `--validate` compares the two), so that the generator can refuse what the bench
   fails. ms: a whole schedule of ev, in S.matches or not. Read-only: the judge counts what it finds as its first term (objective.js)
   and the tools' safety net refuses a change that adds to it (keepRules, edits.js). Each violation is { rule, ids } (the matches
   involved) plus the team (t) or category (div) when there is one; it carries no text: the page names a rule a tool would break
   (refusedNote, js/actions.js).
   Not called validate: model.js has that name for a score.
   One function per family of rules (RULE_FAMILIES, in the order they are checked, which is the order of the list returned); each gets
   the same facts about the schedule (ruleFacts) and adds what it finds with V.bad(rule, matches, more). */
function schedViolations(ev, ms) {
  const V = ruleFacts(ev, ms);
  RULE_FAMILIES.forEach(check => check(V));
  return V.out;
}

/* What the families share, worked out once: ms (the schedule), ok (its matches that have a time, a court and a length: the only
   ones the rules about time can judge), the categories that are scheduled (divs), each category by id (dOf), each team's category and
   pool, each match by id, and uses: for each team named in a match, its matches in order of time, with k = 'P' (plays) or 'R'
   (referees). */
function ruleFacts(ev, ms) {
  const out = [];
  const V = {
    ev,
    ms,
    out,
    bad: (rule, l, o) => out.push(Object.assign({ rule, ids: (l || []).map(m => m.id) }, o)),
    ok: ms.filter(m => isFinite(m.start) && typeof m.court === 'string' && courtNo(m.court) >= 1 && mLen(m) > 0),
    divs: ev.divs.filter(d => d.teams.length >= 2),
    dOf: {},
    teamDiv: {},
    teamPool: {},
    byId: {},
    uses: {}
  };
  ev.divs.forEach(d => {
    V.dOf[d.id] = d;
    d.teams.forEach(t => {
      V.teamDiv[t] = d;
    });
    d.pools.forEach(p =>
      p.teams.forEach(t => {
        V.teamPool[t] = p;
      })
    );
  });
  ms.forEach(m => {
    V.byId[m.id] = m;
  });
  V.ok.forEach(m => {
    [m.home, m.away].forEach(t => {
      if (t) (V.uses[t] = V.uses[t] || []).push({ m, k: 'P' });
    });
    if (m.ref) (V.uses[m.ref] = V.uses[m.ref] || []).push({ m, k: 'R' });
  });
  Object.values(V.uses).forEach(l => l.sort((a, b) => a.m.start - b.m.start));
  return V;
}

/* every match placed, once, in a category; the pools hold the category's teams; every pool match and every bracket round is there */
function rulesComplete(V) {
  const { ms, bad } = V;
  const placed = new Set(V.ok);
  ms.forEach(m => {
    if (!placed.has(m)) bad('UNPLACED', [m]);
  });
  if (new Set(ms.map(m => m.id)).size !== ms.length) bad('DUP_ID');
  ms.forEach(m => {
    if (!V.dOf[m.div]) bad('BAD_DIV', [m]);
  });
  V.divs.forEach(d => {
    const mine = ms.filter(m => m.div === d.id);
    if (
      d.pools
        .flatMap(p => p.teams)
        .sort()
        .join() !== d.teams.slice().sort().join()
    )
      bad('POOLS_TEAMS', [], { div: d.id });
    d.pools.forEach(p => rulesPoolMatches(V, d, p, mine));
    rulesBracketRounds(V, d, mine);
    if (!mine.length) bad('NO_MATCHES', [], { div: d.id });
  });
}

/* the matches of one pool: each pair as many times as the pool's plan says, none more; a Swiss pool: its number of matches */
function rulesPoolMatches(V, d, p, mine) {
  const bad = V.bad;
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
}

/* the rounds mkBracket makes, counted from bracketShape (mkBracket draws match ids, and a check must not move the random draws) */
function rulesBracketRounds(V, d, mine) {
  const want = {};
  const rounds = (stage, n) => {
    const l = bracketShape(n);
    l.forEach((r, k) => {
      want[stage + ':' + (k + 1)] = r.m;
    });
    /* the match for 3rd place, in the final's round */
    if (stage === 'main' && thirdPlace(d) && l.length > 1 && l[l.length - 2].m === 2) want['main:' + l.length]++;
  };
  rounds('main', poSeeds(d, 'main').length);
  rounds('cons', consSeeds(d).length);
  const got = {};
  mine
    .filter(m => m.stage !== 'pool')
    .forEach(m => {
      const k = m.stage + ':' + m.round;
      got[k] = (got[k] || 0) + 1;
    });
  Object.keys(Object.assign({}, want, got)).forEach(k => {
    if ((want[k] || 0) !== (got[k] || 0)) V.bad('BRACKET', [], { div: d.id, round: k });
  });
}

/* A match is compared with this many matches before it on its court (in order of start), not with all of them: the check runs on
   every schedule the bench builds. A clash with a match further back needs a match longer than six others in a row on the same
   court; the bench's own checker uses the same 6. The reason for this exact number was not recorded. */
const CLASH_LOOK_BACK = 6;

/* one match per court at a time */
function rulesCourtClash(V) {
  const byCourt = {};
  V.ok.forEach(m => (byCourt[m.court] = byCourt[m.court] || []).push(m));
  Object.values(byCourt).forEach(l => {
    l.sort((a, b) => a.start - b.start);
    for (let i = 1; i < l.length; i++)
      for (let j = i - 1; j >= 0 && j >= i - CLASH_LOOK_BACK; j--) if (overlap(l[i], l[j])) V.bad('COURT_CLASH', [l[j], l[i]]);
  });
}

/* the court exists that day and is open; after closing only on the last day, on a latest-closing court, and flagged as after hours;
   never during a pause */
function rulesCourtHours(V) {
  const { ev, bad } = V;
  const last = ev.days - 1;
  const late = (overHours(ev, V.ms) || {}).ids || new Set();
  V.ok.forEach(m => {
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
        if (!closesLast(ev, d, c)) bad('COURT_CLOSED', [m]);
        else if (!late.has(m.id)) bad('LATE_UNFLAGGED', [m]);
      }
    }
    if (pausesOn(ev, d).some(p => m.start < p.e && mEnd(m) > p.s)) bad('PAUSE', [m]);
  });
}

/* a team by name: never twice at once, never refereeing while it plays, at most refCap courts refereed at once; a referee is not in
   its own match and is a team that exists */
function rulesTeams(V) {
  const bad = V.bad;
  const rc = refCap(V.ev);
  V.ok.forEach(m => {
    if (m.ref && (m.ref === m.home || m.ref === m.away)) bad('REF_SELF', [m]);
    if (m.refSpec && (m.refSpec === m.hs || m.refSpec === m.as)) bad('REF_SELF', [m]);
    if (m.ref && !S.teams[m.ref]) bad('REF_GHOST', [m]);
  });
  Object.entries(V.uses).forEach(([t, l]) => {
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
}

/* How far a seat (« the winner of match X ») is followed from match to match: 10 rounds is a bracket of 1 024 teams, so the limit
   only stops a schedule whose seats point at each other in a circle. */
const SEAT_DEPTH = 10;

/* bracket seats: a seat plays once, after its feeder ends; a referee seat exists by then, is not playing, and has not moved on to a match
   at that time */
function rulesSeats(V) {
  const { byId, bad } = V;
  const rc = refCap(V.ev);
  V.divs.forEach(d => {
    const plays = {};
    const refs = {};
    V.ok
      .filter(m => m.div === d.id && m.stage !== 'pool')
      .forEach(m => {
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
      if (!p || depth > SEAT_DEPTH) return [];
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
}

/* The teams a seat may turn out to be (spec: « the winner of match X », a rank of a pool, a seed among all the pools, a Swiss round
   not paired yet; m: the match the seat is in; d: its category; byId: the matches by id). The one definition: the hard rule below
   and the referee assigner (referees.js) read it. */
function seatTeams(byId, d, m, spec, depth = 0) {
  if (!spec || depth > SEAT_DEPTH) return [];
  if (/^[WL]:/.test(spec)) {
    const s = byId[spec.slice(2)];
    if (!s) return [];
    return [s.home, s.away].filter(Boolean).concat(seatTeams(byId, d, s, s.hs, depth + 1), seatTeams(byId, d, s, s.as, depth + 1));
  }
  if (/^SW/.test(spec)) {
    const p = d.pools.find(q => q.id === m.pool);
    return p ? p.teams : d.teams;
  }
  if (spec[0] === '#' || spec[0] === '@') return d.teams;
  const p = d.pools.find(q => q.id === spec[0]);
  return p ? p.teams : d.teams;
}

/* a team named in a match while it may be in a bracket seat or a Swiss round of its own category at that time (Rayan, 13 Dec.: a referee
   « cannot be playing then ») */
function rulesMaybe(V) {
  const { byId, dOf } = V;
  const seats = V.ok
    .filter(m => (m.hs || m.as || m.refSpec) && dOf[m.div])
    .map(m => {
      const d = dOf[m.div];
      return { m, who: new Set([m.hs, m.as, m.refSpec].flatMap(sp => seatTeams(byId, d, m, sp))) };
    });
  Object.entries(V.uses).forEach(([t, l]) => {
    const d = V.teamDiv[t];
    if (!d) return;
    seats.forEach(x => {
      if (x.m.div !== d.id || !x.who.has(t)) return;
      const u = l.find(u => u.m !== x.m && overlap(u.m, x.m));
      if (u) V.bad('TEAM_MAYBE', [u.m, x.m], { t });
    });
  });
}

/* max matches in a row: every pool match past the maximum in a run (poolRuns, the one predicate) */
function rulesInRow(V) {
  const mp = maxPlay(V.ev);
  poolRuns(V.ev, V.ok).forEach(r => r.ms.slice(mp).forEach(m => V.bad('MAX_IN_ROW', [m], { t: r.t })));
}

/* Swiss rounds in order */
function rulesSwissOrder(V) {
  V.divs.forEach(d =>
    d.pools.forEach(p => {
      if (!isSwiss(d, p)) return;
      const l = V.ok.filter(m => m.div === d.id && m.pool === p.id && m.swiss);
      const R = Math.max(0, ...l.map(m => m.swiss));
      for (let r = 2; r <= R; r++) {
        const a = l.filter(m => m.swiss === r - 1);
        const b = l.filter(m => m.swiss === r);
        if (a.length && b.length && Math.min(...b.map(m => m.start)) < Math.max(...a.map(mEnd))) V.bad('SWISS_ORDER', b, { div: d.id });
      }
    })
  );
}

/* start times: the category's and pool's on day 1 (referees too), a team's notBefore (refereeing too with lateRefs) */
function rulesStartTimes(V) {
  const { ev, bad } = V;
  const day0 = dayTs(ev, 0);
  const poolStart = (d, p) => {
    const s = poolStartHM(d, p);
    return s ? at(day0, s) : -Infinity;
  };
  V.ok.forEach(m => {
    const d = V.dOf[m.div];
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
      const rd = V.teamDiv[m.ref];
      const rp = V.teamPool[m.ref];
      if (T0 && T0.notBefore && T0.lateRefs && hm(m.start) < T0.notBefore) bad('NOT_BEFORE', [m], { t: m.ref });
      if (rd && rp && dayIndex(ev, m.start) === 0 && m.start < poolStart(rd, rp)) bad('START_AT', [m], { t: m.ref });
    }
  });
}

/* the playoffs of a category after its pools, and not before the day they may start on (poDay) */
function rulesPlayoffsAfterPools(V) {
  const ev = V.ev;
  const poDay = poDayOf(ev);
  const poOpen = poDay ? dayOpens(ev, poDay) : -Infinity;
  V.divs.forEach(d => {
    const pm = V.ok.filter(m => m.div === d.id && m.stage === 'pool');
    const po = V.ok.filter(m => m.div === d.id && m.stage !== 'pool');
    if (!po.length) return;
    const pe = pm.length ? Math.max(...pm.map(mEnd)) : -Infinity;
    po.forEach(m => {
      if (m.start < pe) V.bad('PO_BEFORE_POOLS', [m]);
      if (m.start < poOpen) V.bad('PO_DAY', [m]);
    });
  });
}

/* The families of hard rules, in the order they are checked. A new rule goes in the family it belongs to, or in a new family
   added here; the same test goes in the bench's own checker (tests/stress.js, B.check). */
const RULE_FAMILIES = [
  rulesComplete,
  rulesCourtClash,
  rulesCourtHours,
  rulesTeams,
  rulesSeats,
  rulesMaybe,
  rulesInRow,
  rulesSwissOrder,
  rulesStartTimes,
  rulesPlayoffsAfterPools
];
