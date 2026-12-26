/* Sideout · js/sched/place-playoffs.js
   Layer 8: the playoff matches get a time and a court.

   For:      placing the brackets of every category after its pools, round by round: each match as early as its two teams and a
             court allow. A match never waits for a referee (Rayan, 13 Dec. 2026): the referees are named afterwards, on these
             times (referees.js).
   Offers:   placePlayoffs (every category: the order they go in, the courts each takes, several tries; the judge of objective.js
             keeps one).
   Inside:   poolsLeft (what the pools leave to the playoffs, read from the pool matches), placeBracket (one bracket, on the courts
             and from the time it is given: several whole tries, placeWhole, the judge keeps one), bracketVector (what the judge
             compares between two such tries); inside a round, one rule each: courtWaits (which court a match takes: how long it
             waits for a better one), moreCourts (how many courts the round takes), startTogether (the matches of a wave start
             together), roundOver (a round after the round before it; mainRound: the consolation after the main round before it, or
             beside its last wave); tryRound (one round on given courts), ROUND (their minutes).
             The earliest time a court can take a match is courtFit of calendar.js (its hours, the pauses, the next day).
   Uses:     contract.js (netMode, poDayOf, prefOf, slotMin), brackets-model.js (bracketsOf, playRounds, rKey, roundMin), calendar.js
             (courtFit, courtName, courtNo, dayOpens, evCourts, lastClosing, mEnd, netAllow, netOf), objective.js (objCmp, objPlaced,
             objVec), utils.js (MIN), model.js (schedDay).
   Does not: touch a pool match, name a referee, or keep anything on the tournament: the courts and nets the pools leave are read
             from the pool matches each time, so the playoffs rebuilt alone start from what the build started from.
   Inside a round, the choices are rules in minutes (courtWaits, moreCourts, startTogether, with ROUND), not the judge's: a round is
   one piece of a bracket, and the judge compares whole brackets (placeBracket) and whole sets of brackets (placePlayoffs). */

/* The minutes that decide inside one round of a bracket (placeBracket):
     askedWait   how much longer a match waits for one of its own courts before it takes a court asked by a category whose playoffs
                 are still to come, on top of the wait for any other court. Set in 18.23 on Chris's tournaments; the reason for 30
                 minutes was not recorded.
     lateSlots   a round that ends past closing time counts as this many time slots later, on top of the minutes past (18.4, Muse:
                 never past closing time to keep a category on its courts). The reason for 4 was not recorded.
     waveSlack   Chris, 8 Dec. (the matches of a wave start together): a round placed again from the latest start of its first wave
                 is kept when it ends at most this much later. The reason for 10 minutes was not recorded.
     sameTime    two times closer than this are the same time (the schedule is in whole minutes). */
const ROUND = { askedWait: 30 * MIN, lateSlots: 4, waveSlack: 10 * MIN, sameTime: MIN / 2 };

const earlier = (a, b) => a < b - ROUND.sameTime;
const sameTime = (a, b) => !earlier(a, b) && !earlier(b, a);

/* Which court a match of a round takes: the one where it starts first once each court's wait is added, the wait being set by the
   rank of the court (courtRank in placeBracket). Rank 0, its own courts: no wait. Rank 1, free for all: a little less than a time
   slot or one of its matches, whichever is shorter, so that it leaves its own courts only to save a whole wave of the round (Chris,
   7 Dec.: a round on few courts, in waves; the teams of the other wave are there to referee). Rank 2, asked by a category whose
   playoffs come later: ROUND.askedWait more. Rank 3, held for such a category, or another net height with « Limit net changes »:
   two time slots, or one match and a time slot, whichever is longer. wide: the try on every free court, where ranks 1 and 2 wait
   for nothing. len: the longest match of the round. */
function courtWaits(slotLen, len, wide) {
  const almostWave = Math.min(slotLen, len) - MIN;
  return [0, wide ? 0 : almostWave, wide ? 0 : almostWave + ROUND.askedWait, Math.max(2 * slotLen, len + slotLen)];
}

/* What the judge compares between two ways to place one bracket (objCmp, objective.js), in the judge's own terms: no match forgotten
   (hard), minutes past closing time (lateMin), the final (finMax), then the end of the whole bracket (finSum), then the matches
   away from the category's own courts (catChg: each one is a court that changes category). queue: its matches; plan: those placed
   ({ m, en: its end, rk: the rank of its court }); t0: the end of its pools; lastClose: the closing time of the last day. */
function bracketVector(queue, plan, t0, lastClose) {
  const end = plan.length ? Math.max(...plan.map(x => x.en)) : t0;
  const fin = plan.find(x => x.m.stage === 'main' && x.m.label === 'F');
  return objVec({
    hard: queue.length - plan.length,
    lateMin: Math.max(0, end - lastClose) / MIN,
    finMax: ((fin ? fin.en : end) - t0) / MIN,
    finSum: (end - t0) / MIN,
    catChg: plan.filter(x => x.rk > 0).length
  });
}

/* How many courts a round takes, one rule: one more court when the round then ends sooner, its main matches first (a main
   quarter-final never waits for a court so that the consolation ends no later: with the consolation in the same round, 3 courts
   and 4 ended the round together and the fourth quarter-final waited beside a free court); or when it ends at the same time and
   its matches start sooner (Chris, 13 Dec.: two quarter-finals waited an hour beside an idle court of their category, because 3
   courts ended the round no sooner than 2), the earlier start only on the category's own courts or on courts nobody asked for:
   borrowing one ends another category later. res, best: two tries of the round (tryRound). */
function moreCourts(res, best) {
  if (!best || earlier(res.cost.main, best.cost.main)) return true;
  if (!sameTime(res.cost.main, best.cost.main)) return false;
  if (earlier(res.cost.all, best.cost.all)) return true;
  return sameTime(res.cost.all, best.cost.all) && res.pl.every(x => x.rk <= 1) && earlier(res.starts, best.starts);
}

/* What one bracket is placed with, the same for every try: the courts and their ranks, the earliest time on a court (memoised), when
   the team of a seat is known. C: as placeBracket. */
function bracketPlace(ev, div, queue, C) {
  const { free, holes, cn, t0, nC, home, claimed, asked, mine, memo, ahead } = C;
  const net = netOf(div);
  const few = netMode(ev) === 'few';
  const lastClose = lastClosing(ev);
  const slotLen = slotMin(ev) * MIN;
  const NA = netAllow(ev);
  const last = {};
  queue.forEach(m => (last[m.stage] = Math.max(last[m.stage] || 0, m.round)));
  return {
    queue,
    t0,
    net,
    free,
    holes,
    ahead,
    slotLen,
    lastClose,
    all: Array.from({ length: nC }, (_, c) => c),
    /* 'never': only the courts of its net height (all of them when none can take a round: counted in the report) */
    netCourts: NA && NA[div.id],
    /* a consolation no longer than the main bracket is counted back from the final and waits for the main round before it; a longer
       one cannot line up with the main final, so it keeps its own rounds and waits for nothing (waiting for the main rounds made such
       tournaments end up to an hour later) */
    waitsMain: stage => stage !== 'main' && (last[stage] || 0) <= (last.main || 0),
    /* another net height was last played on court c, the same day (the nets are set again before a day starts) */
    otherNet: (c, last, st) => !!cn[c] && cn[c] !== net && schedDay(ev, last) === schedDay(ev, st),
    /* 0: its own courts (the ones it asked for, the ones it played its pools on) · 1: free for all; another net height too unless
       the organizer limits net changes (Rayan, 13 Dec. 2026: then it is a tie-breaker only) · 2: asked by a category whose playoffs
       are still to come (one whose playoffs are placed no longer needs it: the court is borrowed) · 3: held for such a category,
       or another net height with « Limit net changes » */
    rank: (c, other) => (home.has(c) ? 0 : claimed.has(c) ? 3 : asked.has(c) ? 2 : mine.has(c) ? 0 : other && few ? 3 : 1),
    fit: (c, t, len) => {
      const k = c + '|' + t + '|' + len;
      let v = memo.get(k);
      if (v === undefined) {
        v = courtFit(ev, c, t, len);
        memo.set(k, v);
      }
      return v;
    },
    /* when the team of a seat is known: a seed at the end of the pools, the winner or the loser of a match at its end (done: the
       end of each match placed) */
    known: (done, sp) => (!sp ? undefined : /^[WL]:/.test(sp) ? done.get(sp.slice(2)) : t0),
    /* 18.4 (Muse): never past closing time to keep a category on its courts */
    pastClosing: en => (en > lastClose ? ROUND.lateSlots * slotLen + (en - lastClose) : 0)
  };
}

/* The earliest a match may start, by the rounds before it: a consolation match no longer than the main bracket (waitsMain) waits for
   the main bracket's round before it (mainRound), so its teams are free to referee that round and the two finals line up (Chris); a
   main match never waits for the consolation. With the rounds played one after the other (strict), a match also waits for the round
   before it in its own bracket. */
const roundOver = (B, T, m) => {
  const own = T.strict ? (T.stEnd[m.stage] ?? B.t0) : B.t0;
  return Math.max(own, mainRound(B, T, m));
};

/* What a consolation match waits for in the main bracket (the rounds are counted back from the final): the END of the main round
   before it. 18.153 (the audit of the playoff placer, note PO-1: 10 teams on 3 courts, 6 to the main bracket and 4 to the
   consolation, ended at 18:15 where 17:15 was there to take; court 3 stayed empty beside the two quarter-finals while the four
   consolation teams waited, then the round after had 4 matches for 3 courts and the consolation final was played alone an hour
   after the main final): with B.ahead, the START of the last wave of that main round, so a consolation match takes a court the
   main round leaves idle (the main matches are placed before it and keep theirs). The consolation final still waits for the main
   semi-finals to end: the two finals line up (Chris). placePlayoffs tries it once and the judge keeps it only when the schedule is
   better (the day or a final sooner): where the consolation ends no sooner, it waits as before and its teams referee the main
   round. */
const mainRound = (B, T, m) => {
  if (!B.waitsMain(m.stage)) return B.t0;
  return (B.ahead && m.label !== 'F' ? T.lastWave : T.stEnd.main) ?? B.t0;
};

/* 18.153 (the audit of Rayan's vacation, « Jamais après fermeture »: 8 courts, 8/8/6 teams ended at 19:00 on the hour, or at 18:15 with
   matches at 11:15, where 18:00 was there to take). A court was one time, « free from »: a category placed first that waits for its
   next round leaves the court idle before it, and no category placed after could play there (the small category played its
   semi-finals beside the others' quarter-finals instead of after them, and two quarter-finals waited an hour). With G (the holes: per
   court, the [from, to] left idle before a playoff match placed on it; null = not filled, as before 18.153), a match takes the
   first hole that holds it whole, else the court once it is free. placePlayoffs tries each order both ways; the judge keeps one. */
function courtStart(B, F, G, c, t, len) {
  for (const [a, b] of G ? G[c] : []) {
    const st = B.fit(c, Math.max(t, a), len);
    if (st + len <= b) return st;
  }
  return B.fit(c, Math.max(t, F[c]), len);
}

/* A match placed on court c from st to en: the court is free after it, and what it left idle before it is a hole (or the hole it
   took is cut in two). */
function takeCourt(F, G, c, st, en) {
  if (st >= F[c]) {
    if (G && st > F[c]) G[c].push([F[c], st]);
    F[c] = en;
    return;
  }
  const i = G[c].findIndex(([a, b]) => a <= st && en <= b);
  const [a, b] = G[c][i];
  G[c].splice(
    i,
    1,
    ...[
      [a, st],
      [en, b]
    ].filter(([x, y]) => y > x)
  );
}

/* The match of the round to place next and its court: of the matches whose two teams are known, the one that starts first on a
   court of W once the court's wait is added (courtWaits); among equals the first in the round, so a main match before a
   consolation match. T: the try of the whole bracket (placeWhole; T.aligned: a consolation match waited for the main round, so the
   consolation ahead can differ); F, done: when each court is free and when each match ends in this try of the round; from: no start
   before. */
function nextMatch(B, T, pend, F, G, done, W, waits, from) {
  let best = null;
  for (const m of pend) {
    const a = B.known(done, m.hs);
    const b = B.known(done, m.as);
    if (a === undefined || b === undefined) continue;
    const ready = Math.max(a, b, B.t0, from);
    const tr = Math.max(ready, roundOver(B, T, m));
    if (tr > ready) T.held = true;
    if (mainRound(B, T, m) > ready) T.aligned = true;
    for (const c of W) {
      const st = courtStart(B, F, G, c, tr, m.dur * MIN);
      if (st === Infinity) continue;
      const rk = B.rank(c, B.otherNet(c, F[c], st));
      if (!best || st + waits[rk] < best.key) best = { m, c, st, rk, key: st + waits[rk] };
    }
  }
  return best;
}

/* One round M tried on the courts W: each match as early as its teams and a court allow, no start before `from`. Nothing is kept
   until a try is chosen. cost: the end of its last main match and of its last match, each with the wait for its court and the time
   past closing (moreCourts compares them). */
function tryRound(B, T, M, W, waits, from) {
  const F = T.free.slice();
  const G = T.holes && T.holes.map(l => l.slice());
  const done = new Map(T.done);
  const pend = M.slice();
  const pl = [];
  const cost = { main: 0, all: 0 };
  while (pend.length) {
    const next = nextMatch(B, T, pend, F, G, done, W, waits, from);
    if (!next) return null;
    const { m, c, st, rk } = next;
    const en = st + m.dur * MIN;
    pend.splice(pend.indexOf(m), 1);
    pl.push({ m, c, st, en, rk });
    takeCourt(F, G, c, st, en);
    done.set(m.id, en);
    const k = en + waits[rk] + B.pastClosing(en);
    cost.all = Math.max(cost.all, k);
    if (m.stage === 'main') cost.main = Math.max(cost.main, k);
  }
  return { pl, F, G, done, cost, end: Math.max(...pl.map(x => x.en)), starts: pl.reduce((a, x) => a + x.st, 0) };
}

/* The courts in the order the round would take them: free first (with each court's wait), the ones its bracket already uses, its
   own, its net height. ord0: every court that can take the round, with when (k), its rank and whether another net was played on it. */
function courtOrder(B, T, M, len, waits) {
  const fromT = m => Math.max(roundOver(B, T, m), ...[m.hs, m.as].map(sp => B.known(T.done, sp) ?? B.t0));
  const tr0 = Math.min(...M.map(fromT));
  const ord0 = B.all.map(c => ({ c, k: courtStart(B, T.free, T.holes, c, tr0, len) })).filter(x => x.k !== Infinity);
  ord0.forEach(x => {
    x.other = B.otherNet(x.c, T.free[x.c], x.k);
    x.rk = B.rank(x.c, x.other);
  });
  const ordOk = B.netCourts ? ord0.filter(x => B.netCourts.has(x.c)) : ord0;
  const order = (ordOk.length ? ordOk : ord0)
    .slice()
    .sort(
      (x, y) =>
        x.k + waits[x.rk] - (y.k + waits[y.rk]) ||
        (T.used.has(y.c) ? 1 : 0) - (T.used.has(x.c) ? 1 : 0) ||
        x.rk - y.rk ||
        x.other - y.other ||
        x.c - y.c
    )
    .map(x => x.c);
  return { ord0, order };
}

/* The round on the first k courts of the order, k from 1 up, as long as one more court helps (moreCourts). */
function roundOnCourts(B, T, M, order, waits) {
  let best = null;
  for (let k = 1; k <= Math.min(M.length, order.length); k++) {
    const res = tryRound(B, T, M, order.slice(0, k), waits, 0);
    if (res && moreCourts(res, best)) best = res;
  }
  return best;
}

/* Waiting for its own courts made this round end later than it could on every court not held for another category: the try of the
   bracket on every free court is worth making (the judge then says which whole bracket is better). */
function sparesWave(B, T, M, best, ord0, order, len) {
  const last = Math.max(...best.pl.map(x => x.st));
  if (!ord0.some(x => (x.rk === 1 || x.rk === 2) && earlier(x.k, last))) return false;
  const open = tryRound(B, T, M, order, courtWaits(B.slotLen, len, true), 0);
  return !!open && earlier(open.end, best.end);
}

/* 18.27 (Chris, 8 Dec.: "the finals have all kinds of lengths, it looks weird"): the matches of a wave start together. When the
   courts of the first wave free up a few minutes apart, the round is placed again on the same courts from the latest of those
   times, and kept if it ends at most ROUND.waveSlack later. With the consolation ahead (mainRound), its matches start before the
   main matches of their round: the main matches are not held back to start with them (20 teams on 6 courts: the semi-finals
   waited 25 minutes for the consolation's, and the final with them). */
function startTogether(B, T, M, best, waits) {
  const s0 = Math.min(...best.pl.map(x => x.st));
  const e0 = Math.min(...best.pl.map(x => x.en));
  const s1 = Math.max(...best.pl.filter(x => x.st < e0).map(x => x.st));
  if (s1 <= s0) return best;
  const al = tryRound(B, T, M, [...new Set(best.pl.map(x => x.c))], waits, s1);
  if (!al || al.end > best.end + ROUND.waveSlack) return best;
  const mainEnd = r => Math.max(0, ...r.pl.filter(x => x.m.stage === 'main').map(x => x.en));
  return B.ahead && mainEnd(al) > mainEnd(best) + ROUND.waveSlack ? best : al;
}

/* The whole bracket, round after round (playRounds: counted back from the final). strict: a round starts when the round before is
   over (no semi-final beside a quarter-final). Not strict: a match starts as soon as its two teams are known (useful when the first
   round is short: the teams with a bye play at once); a consolation match still waits for the main round before it (roundOver).
   wide: every court not held for another category is taken at once (no wait for its own courts). held: a match waited for the
   round before (the try that is not strict can differ); spared: a round would end sooner on every free court (the wide tries can
   differ); aligned: a consolation match waited for the main round before it (the consolation ahead can differ: mainRound, which
   reads T.lastWave, when the last wave of the main round placed last starts). */
function placeWhole(B, strict, wide) {
  const holes = B.holes && B.holes.map(l => l.slice());
  const T = {
    strict,
    free: B.free.slice(),
    holes,
    done: new Map(),
    stEnd: {},
    used: new Set(),
    plan: [],
    held: false,
    spared: false,
    aligned: false
  };
  for (const M of playRounds(B.queue)) {
    const len = Math.max(...M.map(m => m.dur)) * MIN;
    const waits = courtWaits(B.slotLen, len, wide);
    const { ord0, order } = courtOrder(B, T, M, len, waits);
    const placed = roundOnCourts(B, T, M, order, waits);
    if (!placed) break;
    if (!wide && !T.spared) T.spared = sparesWave(B, T, M, placed, ord0, order, len);
    const best = startTogether(B, T, M, placed, waits);
    best.pl.forEach(x => {
      T.plan.push(x);
      T.used.add(x.c);
      T.stEnd[x.m.stage] = Math.max(T.stEnd[x.m.stage] || 0, x.en);
    });
    const mainStarts = best.pl.filter(x => x.m.stage === 'main').map(x => x.st);
    if (mainStarts.length) T.lastWave = Math.max(...mainStarts);
    T.free = best.F;
    T.holes = best.G;
    T.done = best.done;
  }
  const v = bracketVector(B.queue, T.plan, B.t0, B.lastClose);
  return { plan: T.plan, F: T.free, G: T.holes, v, held: T.held, spared: T.spared, aligned: T.aligned };
}

/* 18.23 (Chris, 7 Dec.: "use only 2 courts for 2 rounds of quarter-finals, then semi-finals and final").
   A bracket is placed round by round, each match as early as its two teams and a court allow. Which courts: its own first; another
   one when the category then ends sooner, which the judge decides between whole tries (placeWhole: a round in waves on its own
   courts, or on every free court at once; round after round or not). Writes the times and courts of the try kept on the matches,
   and on C what the next category starts from. Returns true when a consolation match waited for the main round before it (the try
   of placePlayoffs with the consolation ahead can differ). C: free (when each court is free), holes (courtStart: what was left idle
   before a playoff match on each court, or null), cn (the last net height on each court), t0 (the
   end of its pools), nC, home (its own courts: asked for, or where it ends its pools), mine (the courts of its pools and the ones
   it asked for), claimed (courts held for a category whose playoffs come later), asked (courts such a category asked for), memo,
   ahead (mainRound: the consolation beside the last wave of the main round before it). */
function placeBracket(ev, div, queue, C) {
  const B = bracketPlace(ev, div, queue, C);
  /* round by round on its own courts first; the other ways only where they can differ. Among equals, the first is kept. */
  const tries = [placeWhole(B, true, false)];
  const loose = tries[0].held || tries[0].plan.length < queue.length;
  if (loose) tries.push(placeWhole(B, false, false));
  if (tries.some(x => x.spared)) tries.push(placeWhole(B, true, true), ...(loose ? [placeWhole(B, false, true)] : []));
  const res = tries.reduce((a, b) => (objCmp(b.v, a.v) < 0 ? b : a));
  res.plan.forEach(({ m, c, st }) => {
    m.start = st;
    m.court = courtName(c);
    C.cn[c] = B.net;
  });
  res.F.forEach((t, c) => {
    C.free[c] = t;
    if (C.holes) C.holes[c] = res.G[c];
  });
  return tries[0].aligned;
}

/* What the pools leave to the playoffs, read from the pool matches themselves and never from the tournament, so that the build and
   the playoffs rebuilt alone start from the same thing: when each court is free, the category and the net height last played on
   it, and the courts each category played its pools on. */
function poolsLeft(ev, poolMs, nC) {
  const open0 = dayOpens(ev, 0);
  const lastM = Array.from({ length: nC }, (_, c) => {
    const l = poolMs.filter(m => m.court === courtName(c));
    return l.length ? l.reduce((a, m) => (mEnd(m) > mEnd(a) ? m : a)) : null;
  });
  const netOn = m => netOf(ev.divs.find(d => d.id === m.div));
  const courtsOf = {};
  poolMs.forEach(m => {
    (courtsOf[m.div] = courtsOf[m.div] || new Set()).add(courtNo(m.court) - 1);
  });
  return {
    free: lastM.map(m => (m ? mEnd(m) : open0)),
    lastOn: lastM.map(m => (m ? m.div : null)),
    net: lastM.map(m => (m ? netOn(m) : null)),
    courtsOf
  };
}

/* True when a court stays idle for at least `len` between the end of its pools (free) and a playoff match placed on it, or between
   two of them: only then can filling the holes (courtStart) change a try of placePlayoffs. */
function idleBefore(free, placed, len) {
  const at = free.slice();
  return placed
    .slice()
    .sort((a, b) => a.start - b.start)
    .some(m => {
      const c = courtNo(m.court) - 1;
      const idle = m.start - at[c] >= len;
      at[c] = Math.max(at[c], mEnd(m));
      return idle;
    });
}

/* The matches of each round are numbered in the order they are played (QF 1 first), so the schedule reads in order. po: the
   playoff matches, placed. */
function numberAsPlayed(po) {
  const grp = {};
  po.filter(m => /^(QF|SF)\d+$|^R\d+-\d+$/.test(m.label || '')).forEach(m =>
    (grp[m.div + m.stage + m.round] = grp[m.div + m.stage + m.round] || []).push(m)
  );
  Object.values(grp).forEach(g => {
    g.sort((a, b) => a.start - b.start || courtNo(a.court) - courtNo(b.court));
    g.forEach((m, i) => {
      m.label = m.label.replace(/\d+$/, String(i + 1));
    });
  });
}

/* Playoffs are placed after each division's last pool match, on the division's courts first, one after the other in real time
   with the length of each round. They can be rebuilt alone: the pool matches never move. */
function placePlayoffs(ev, divs, poolMs) {
  const nC = evCourts(ev);
  const left = poolsLeft(ev, poolMs, nC);
  /* 18.23: a category keeps for its playoffs the courts it asked for and the courts where it plays the last pool match */
  const poDay = poDayOf(ev);
  const jobs = divs.map((d, i) => {
    const pm = poolMs.filter(m => m.div === d.id);
    let t0 = pm.length ? Math.max(...pm.map(mEnd)) : dayOpens(ev, 0);
    if (poDay) t0 = Math.max(t0, dayOpens(ev, poDay));
    const queue = bracketsOf(ev, d);
    queue.forEach(m => {
      m.dur = roundMin(d, rKey(m.stage, m.label));
    });
    const others = new Set(divs.filter(o => o.id !== d.id).flatMap(o => prefOf(o, nC)));
    const own = left.lastOn.map((x, c) => (x === d.id && !others.has(c) ? c : -1)).filter(c => c >= 0);
    const mine = new Set([...(left.courtsOf[d.id] || []), ...prefOf(d, nC)]);
    return { d, i, t0, queue, pref: prefOf(d, nC), home: new Set([...prefOf(d, nC), ...own]), mine };
  });
  /* the categories are served in the order their pools end; the list order and the reverse are tried too */
  const sigO = o => o.map(j => j.i).join(',');
  const orders = [
    jobs.slice().sort((a, b) => a.t0 - b.t0 || a.i - b.i),
    jobs.slice(),
    jobs.slice().sort((a, b) => b.t0 - a.t0 || a.i - b.i)
  ].filter((o, k, l) => l.findIndex(x => sigO(x) === sigO(o)) === k);
  const memo = new Map();
  const all = jobs.flatMap(j => j.queue);
  const shortest = Math.min(...all.map(m => m.dur)) * MIN;
  const play = (order, hold, fill, ahead) => {
    const free = left.free.slice();
    const holes = fill ? free.map(() => []) : null;
    const cn = left.net.slice();
    all.forEach(m => Object.assign(m, { start: undefined, court: undefined }));
    let aligned = false;
    order.forEach((j, k) => {
      /* the courts the categories still to come keep (hold) or asked for */
      const later = order.slice(k + 1);
      const claimed = new Set(hold ? later.flatMap(o => [...o.home]) : []);
      const asked = new Set(later.flatMap(o => o.pref));
      const C = { free, holes, cn, t0: j.t0, nC, claimed, asked, home: j.home, mine: j.mine, memo, ahead };
      aligned = placeBracket(ev, j.d, j.queue, C) || aligned;
    });
    const placed = all.filter(m => m.start);
    const keep = all.map(m => [m, m.start, m.court]);
    const v = objPlaced(ev, poolMs.concat(placed), all.length - placed.length);
    return { keep, v, idle: idleBefore(left.free, placed, shortest), aligned, how: [order, hold, fill] };
  };
  /* Chris (13 Dec., « pas capable d'utiliser les terrains disponibles »): keeping the courts of a category whose playoffs come later left
     free courts empty while a quarter-final waited a whole time slot. Each order is also tried without holding those courts. The
     judge keeps one try (objective.js: no match forgotten, the day, each final, the courts); among equals, the first. */
  let best = null;
  const judge = r => {
    if (!best || objCmp(r.v, best.v) < 0) best = r;
    return r;
  };
  /* 18.153: where a try left a court idle long enough for a match before one of its playoff matches, the same try with those holes
     filled (courtStart); a try without such a hole would come out the same */
  orders.forEach(o =>
    [true, false].forEach(hold => {
      if (judge(play(o, hold, false)).idle) judge(play(o, hold, true));
    })
  );
  /* 18.153 (mainRound): where a consolation match waited for the main round before it, the try kept once more with the consolation
     ahead. One try more, not every try twice: a build may not get slower */
  if (best.aligned) judge(play(...best.how, true));
  /* the matches hold the times of the try kept */
  best.keep.forEach(([m, st, court]) => {
    Object.assign(m, { start: st, court });
    if (!st) ['start', 'court'].forEach(k => delete m[k]);
  });
  numberAsPlayed(all);
  return all;
}
