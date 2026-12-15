/* Sideout · js/sched/ledger.js
   Layer 4: the hard rules. The one list of what a schedule may never do.

   For:      counting matches in a row, and checking a whole schedule against every hard rule (a team, a court or a referee twice at
             once, max matches in a row, pauses, court hours, start times, playoffs after the pools, nets that must not change).
   Offers:   inRow, inRowSlots (matches in a row, in real time and on the slot grid) and IN_ROW_GAP (how close two matches are to be
             in a row); netOut (matches off their net's courts); overHours (matches past closing time); schedViolations (every hard
             rule broken, as data); seatTeams (the teams a bracket seat or a Swiss round not paired yet may turn out to be).
   Inside:   schedViolations is a list of rule families, RULE_FAMILIES at the end of the file, checked one after the other on the same
             facts (ruleFacts: the matches, who plays and referees when). One family = one function rules…(V) that adds what it
             finds to V.out (rulesCourtClash, rulesCourtHours, rulesTeams, rulesSeats, rulesInRow...). A new hard rule is a new
             family in that list, or a line in the family it belongs to.
   Uses:     contract.js (maxPlay, poDayOf, refCap), pools-model.js, brackets-model.js, calendar.js, utils.js, model.js.
   Does not: place or move anything, and holds no text: what it finds is shown by the pages (js/tournament.js, js/organizer.js).
   Known limit, kept for the pass on hours and durations: the placers (place-pools.js, place-playoffs.js, edits.js) still each keep
   their own table of who is busy when; this file checks the result, it is not yet what they ask before placing. */

/* Two matches of a team are « in a row », in real time, when the second starts less than this after the first ends. 5 minutes: on a
   grid of slots two matches back to back are 0 minutes apart, and a match moved by hand or given a longer length is still in a row
   when only a few minutes are left between the two (the smallest step of a time in the app is 5 minutes). Read by the hard rule
   below (rulesInRow) and by the two tools of edits.js that place a match after the build.
   Known limit, for the pass on hours and durations: « in a row » is still counted four ways. (1) rulesInRow here: real time, this
   gap, pool matches of the same day. (2) inRowSlots here: next to each other on the slot grid, which is what the two pool placers
   ask while they place. (3) placeFree and adjustPlan (edits.js): this gap, backwards only, on their own table of who is busy.
   (4) fairness (report.js), the warning the organizer reads: back to back among the start times used that day by the whole
   tournament. The warning and the hard rule can therefore disagree on a schedule whose matches are not on one grid. */
const IN_ROW_GAP = 5 * MIN;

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
      return mEnd(m) > at(dayTs(ev, d), dayCfg(ev, d).end);
    });
  if (!late.length) return null;
  const lastEnd = Math.max(...ms.map(mEnd)),
    d0 = Math.min(dayIndex(ev, Math.min(...late.map(m => m.start))), last);
  return {
    n: late.length,
    close: at(dayTs(ev, d0), dayCfg(ev, d0).end),
    closeDay: d0,
    lastEnd,
    nextDay: midnight(lastEnd - 1) > midnight(at(dayTs(ev, d0), '12:00')),
    ids: new Set(late.map(m => m.id))
  };
}

/* The hard rules of a schedule, one list (Rayan, 13 Dec. 2026: no team, court or referee twice at once, max matches in a row, pauses,
   court hours, start times, notBefore, playoffs after the pools). The same rules, counted the same way, as the
   stress bench's own checker (tests/stress.js, B.check; `--validate` compares the two), so that the generator can refuse what the bench
   fails. ms: a whole schedule of ev, in S.matches or not. Read-only: nothing chooses with it yet. Each violation is
   { rule, ids } (the matches involved) plus the team (t) or category (div) when there is one; it carries no text, it is never shown.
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

/* max matches in a row, in real time (the next pool match within IN_ROW_GAP of the end of the previous one) */
function rulesInRow(V) {
  const ev = V.ev;
  const mp = maxPlay(ev);
  Object.entries(V.uses).forEach(([t, l]) => {
    const p = l.filter(x => x.k === 'P' && x.m.stage === 'pool').map(x => x.m);
    let run = 1;
    for (let i = 1; i < p.length; i++) {
      if (schedDay(ev, p[i].start) === schedDay(ev, p[i - 1].start) && p[i].start - mEnd(p[i - 1]) < IN_ROW_GAP) {
        if (++run > mp) V.bad('MAX_IN_ROW', [p[i]], { t });
      } else run = 1;
    }
  });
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
  const poOpen = poDay ? at(dayTs(ev, poDay), dayCfg(ev, poDay).start) : -Infinity;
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
