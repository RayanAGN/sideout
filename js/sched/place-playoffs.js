/* Sideout · js/sched/place-playoffs.js
   Layer 8: the playoff matches get a time and a court.

   For:      placing the brackets of every category after its pools, round by round: each match as early as its two teams and a
             court allow. A match never waits for a referee (Rayan, 13 Dec. 2026): the referees are named afterwards, on these
             times (referees.js).
   Offers:   placePlayoffs (every category: the order they go in, the courts each takes, several tries; the judge of objective.js
             keeps one).
   Inside:   placeBracket (one bracket, on the courts and from the time it is given: round by round or not, on few courts or on
             every free one, the judge keeps one), bracketVector (what the judge compares between two such tries), ROUND (the
             minutes that decide inside a round), moreCourts (when a round takes one more court),
             courtFit (the earliest time a court can take a match: its hours, the pauses, the
             next day, and after closing only a court that closes last).
   Uses:     contract.js (netMode, poDayOf, prefOf, slotMin), brackets-model.js (bracketsOf, roundMin, rKey), calendar.js,
             objective.js (objCmp, objPlaced, objVec: every choice between two tries), utils.js, model.js.
   Does not: touch a pool match, or name a referee.
   Reads ev.divCourts and ev.courtNet (the courts of each category and the last net on each court, left by the pool phase) and writes
   ev.courtNet back: the one piece of state that travels on the tournament instead of in the arguments.
   Not the judge's yet, for the pass on the playoffs: inside a round, three choices are still made in minutes (ROUND below). A court
   is chosen by a cost (PEN: how long a match waits for one of its own courts before it takes another); one more court is given to
   the round only when the round then ends sooner (Chris, 7 Dec.: a round on few courts, in waves; the teams of the other wave are
   there to referee); and the matches of a wave are made to start together when the round then ends hardly later. Whole tries of a
   bracket, and whole tries of all the brackets, are compared by the judge. */

/* How many times the search for the earliest time on a court may step forward (to the court's opening, the end of a pause, the next
   day) before it stops: a guard against a calendar that never opens, not a setting. The reason for 400 was not recorded. */
const FIT_TRIES = 400;

/* earliest time a match of `len` ms fits on court c from time t (next day if the day is over, the court's own hours) */
function courtFit(ev, c, t, len) {
  for (let i = 0; i < FIT_TRIES; i++) {
    const d = schedDay(ev, t);
    const cfg = dayCfg(ev, d);
    const last = d === ev.days - 1;
    const next = () => at(dayTs(ev, d + 1), dayCfg(ev, d + 1).start);
    if (c >= cfg.courts) {
      if (last) return Infinity;
      t = next();
      continue;
    }
    const w = courtWin(ev, d, c);
    const ws = at(dayTs(ev, d), w.start);
    if (t < ws) {
      t = ws;
      continue;
    }
    if (t + len > at(dayTs(ev, d), w.end)) {
      if (!last) {
        t = next();
        continue;
      }
      /* last day, schedule does not fit: only the courts that close the latest keep going (flagged as after hours), never a court that
         already closed */
      if (!closesLast(ev, d, c)) return Infinity;
    }
    const pz = pauseHit(ev, t, len);
    if (!pz) return t;
    t = pz.e;
  }
  return t;
}

/* The minutes that decide inside one round of a bracket (placeBracket), until these choices are the judge's:
     askedWait   how much longer a match waits for one of its own courts before it takes a court asked by a category whose playoffs
                 are still to come, on top of the wait for any other court. Set in 18.23 on Chris's tournaments; the reason for 30
                 minutes was not recorded.
     lateSlots   a round that ends past closing time counts as this many time slots later, on top of the minutes past (18.4, Muse:
                 never past closing time to keep a category on its courts). The reason for 4 was not recorded.
     waveSlack   Chris, 8 Dec. (the matches of a wave start together): a round placed again from the latest start of its first wave
                 is kept when it ends at most this much later. The reason for 10 minutes was not recorded.
     sameTime    two times closer than this are the same time (the schedule is in whole minutes). */
const ROUND = { askedWait: 30 * MIN, lateSlots: 4, waveSlack: 10 * MIN, sameTime: MIN / 2 };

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

/* A round takes one more court when it then ends sooner (Chris, 7 Dec.: 4 quarter-finals on 2 courts, in 2 waves), or when it ends
   at the same time and its matches start sooner (Chris, 13 Dec.: two quarter-finals waited an hour beside an idle court of their
   category, because 3 courts ended the round no sooner than 2). The earlier start only on the category's own courts or on courts
   nobody asked for: borrowing one ends another category later. */
const moreCourts = (res, best) =>
  !best ||
  res.cost < best.cost - ROUND.sameTime ||
  (res.cost < best.cost + ROUND.sameTime && res.pl.every(x => x.rk <= 1) && res.starts < best.starts - ROUND.sameTime);

/* 18.23 (Chris, 7 Dec.: "use only 2 courts for 2 rounds of quarter-finals, then semi-finals and final").
   A bracket is placed round by round, each match as early as its two teams and a court allow. Which courts: its own first; another
   one when the category then ends sooner, which the judge decides between whole tries (a round in waves on its own courts, or on
   every free court at once). C: free (when each court is free), cn (the last net height on each court), t0 (the end of its pools),
   home (its own courts), claimed (courts held for a category whose playoffs come later), asked (courts such a category asked for). */
function placeBracket(ev, div, queue, C) {
  const { free, cn, t0, nC, home, claimed, asked, memo } = C;
  const net = netOf(div);
  const slotLen = slotMin(ev) * MIN;
  const few = netMode(ev) === 'few';
  const mine = new Set([...((ev.divCourts || {})[div.id] || []), ...prefOf(div, nC)]);
  /* another net height was last played on court c, the same day (the nets are set again before a day starts) */
  const otherNet = (c, last, st) => !!cn[c] && cn[c] !== net && schedDay(ev, last) === schedDay(ev, st);
  /* 0: its own courts (the ones it asked for, the ones it ends its pools on) · 1: free for all; another net height too unless the
     organizer limits net changes (Rayan, 13 Dec. 2026: then it is a tie-breaker only) · 2: asked by a category whose playoffs are
     still to come (one whose playoffs are placed no longer needs it: the court is borrowed) · 3: held for such a category, or
     another net height with « Limit net changes » */
  const rank = (c, other) => (home.has(c) ? 0 : claimed.has(c) ? 3 : asked.has(c) ? 2 : mine.has(c) ? 0 : other && few ? 3 : 1);
  /* set for each round: how long a match waits for a better court (see `whole`) */
  let PEN = [0, 0, 0, 0];
  const fit = (c, t, len) => {
    const k = c + '|' + t + '|' + len;
    let v = memo.get(k);
    if (v === undefined) {
      v = courtFit(ev, c, t, len);
      memo.set(k, v);
    }
    return v;
  };
  const lastClose = at(dayTs(ev, ev.days - 1), dayCfg(ev, ev.days - 1).end);
  const all = Array.from({ length: nC }, (_, c) => c);
  /* when the team of a seat is known: a seed at the end of the pools, the winner or the loser of a match at its end (done: the
     end of each match placed) */
  const known = (done, sp) => (!sp ? undefined : /^[WL]:/.test(sp) ? done.get(sp.slice(2)) : t0);
  /* the whole bracket, round after round. strict: a round starts when the round before is over (no semi-final beside a quarter-final).
     Not strict: a match starts as soon as its two teams are known (useful when the first round is short: the teams with a bye play at
     once). wide: every court that is not held for another category is taken at once; else another court than its own only when it
     saves a whole wave of the round (a court asked by a category still to come: 30 minutes more). */
  const whole = (strict, wide) => {
    const F0 = free.slice();
    const done0 = new Map();
    const stEnd = {};
    const usedC = new Set();
    const plan = [];
    let held = false;
    let spared = false;
    let floorT = 0;
    /* one round tried on the courts W: each match as early as its teams and a court allow. Nothing is kept until a try is chosen. */
    const run = (M, W) => {
      const F = F0.slice();
      const done = new Map(done0);
      const pend = M.slice();
      const pl = [];
      let cost = 0;
      while (pend.length) {
        let best = null;
        for (const m of pend) {
          const a = known(done, m.hs);
          const b = known(done, m.as);
          if (a === undefined || b === undefined) continue;
          const tk = Math.max(a, b, t0, floorT);
          const tr = strict ? Math.max(tk, stEnd[m.stage] ?? t0) : tk;
          if (tr > tk) held = true;
          for (const c of W) {
            const st = fit(c, Math.max(tr, F[c]), m.dur * MIN);
            if (st === Infinity) continue;
            const rk = rank(c, otherNet(c, F[c], st));
            if (!best || st + PEN[rk] < best.key) best = { m, c, st, rk, key: st + PEN[rk] };
          }
        }
        if (!best) return null;
        const { m, c, st, rk } = best;
        const en = st + m.dur * MIN;
        pend.splice(pend.indexOf(m), 1);
        pl.push({ m, c, st, en, rk });
        F[c] = en;
        done.set(m.id, en);
        /* 18.4 (Muse): never past closing time to keep a category on its courts */
        cost = Math.max(cost, en + PEN[rk] + (en > lastClose ? ROUND.lateSlots * slotLen + (en - lastClose) : 0));
      }
      return { pl, F, done, cost, end: Math.max(...pl.map(x => x.en)), starts: pl.reduce((a, x) => a + x.st, 0) };
    };
    for (const r of [...new Set(queue.map(m => m.round))].sort((x, y) => x - y)) {
      const M = queue.filter(m => m.round === r);
      const tr0 = Math.min(
        ...M.map(m => Math.max(strict ? (stEnd[m.stage] ?? t0) : t0, ...[m.hs, m.as].map(sp => known(done0, sp) ?? t0)))
      );
      const len0 = Math.max(...M.map(m => m.dur)) * MIN;
      const p1 = Math.min(slotLen, len0) - MIN;
      PEN = [0, wide ? 0 : p1, wide ? 0 : p1 + ROUND.askedWait, Math.max(2 * slotLen, len0 + slotLen)];
      /* the courts in the order the category would take them: free first, its own, the ones its bracket already uses, its net */
      const ord0 = all.map(c => ({ c, k: fit(c, Math.max(tr0, F0[c]), len0) })).filter(x => x.k !== Infinity);
      ord0.forEach(x => {
        x.other = otherNet(x.c, F0[x.c], x.k);
        x.rk = rank(x.c, x.other);
      });
      const NA = netAllow(ev);
      const okC = NA && NA[div.id];
      /* 'never': only its net's courts (all courts if none of them can take the round: counted in the report) */
      const ordOk = okC ? ord0.filter(x => okC.has(x.c)) : ord0;
      const order = (ordOk.length ? ordOk : ord0)
        .sort(
          (x, y) =>
            x.k + PEN[x.rk] - (y.k + PEN[y.rk]) ||
            (usedC.has(y.c) ? 1 : 0) - (usedC.has(x.c) ? 1 : 0) ||
            x.rk - y.rk ||
            x.other - y.other ||
            x.c - y.c
        )
        .map(x => x.c);
      let best = null;
      for (let k = 1; k <= Math.min(M.length, order.length); k++) {
        const res = run(M, order.slice(0, k));
        if (res && moreCourts(res, best)) best = res;
      }
      if (!best) break;
      /* waiting for its own courts made this round end later than it could on every court not held for another category: the try
         on every free court is worth making (the judge then says which whole bracket is better) */
      const last = Math.max(...best.pl.map(x => x.st));
      if (!wide && !spared && ord0.some(x => (x.rk === 1 || x.rk === 2) && x.k < last - ROUND.sameTime)) {
        const pen = PEN;
        PEN = [0, 0, 0, pen[3]];
        const open = run(M, order);
        PEN = pen;
        spared = !!open && open.end < best.end - ROUND.sameTime;
      }
      /* 18.27 (Chris, 8 Dec.: "the finals have all kinds of lengths, it looks weird"): the matches of a wave start together. When the
         courts of the first wave free up a few minutes apart, the round is placed again from the latest of those times, and kept if
         it hardly ends later (ROUND.waveSlack). */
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
          if (al && al.end <= best.end + ROUND.waveSlack) best = al;
        }
      }
      best.pl.forEach(x => {
        plan.push(x);
        usedC.add(x.c);
        stEnd[x.m.stage] = Math.max(stEnd[x.m.stage] || 0, x.en);
      });
      best.F.forEach((t, c) => {
        F0[c] = t;
      });
      best.done.forEach((v, k) => done0.set(k, v));
    }
    return { plan, F: F0, v: bracketVector(queue, plan, t0, lastClose), held, spared };
  };
  /* round by round on its own courts first; the other ways only where they can differ. Among equals, the first is kept. */
  const tries = [whole(true, false)];
  const loose = tries[0].held || tries[0].plan.length < queue.length;
  if (loose) tries.push(whole(false, false));
  if (tries.some(x => x.spared)) tries.push(whole(true, true), ...(loose ? [whole(false, true)] : []));
  const res = tries.reduce((a, b) => (objCmp(b.v, a.v) < 0 ? b : a));
  res.plan.forEach(({ m, c, st }) => {
    m.start = st;
    m.court = 'Court ' + (c + 1);
    cn[c] = net;
  });
  res.F.forEach((t, c) => {
    free[c] = t;
  });
}

/* Playoffs are placed after each division's last pool match, on the division's courts first, one after the other in real time
   with the length of each round. They can be rebuilt alone: the pool matches never move. */
function placePlayoffs(ev, divs, poolMs) {
  const nC = evCourts(ev);
  const dayOpen = d => at(dayTs(ev, d), dayCfg(ev, d).start);
  const onC = Array.from({ length: nC }, (_, c) => poolMs.filter(m => m.court === 'Court ' + (c + 1)).sort((a, b) => mEnd(a) - mEnd(b)));
  const free0 = onC.map(l => (l.length ? mEnd(l[l.length - 1]) : dayOpen(0)));
  const lastOn = onC.map(l => (l.length ? l[l.length - 1].div : null));
  /* 18.23: a category keeps for its playoffs the courts it asked for and the courts where it plays the last pool match */
  const poDay = poDayOf(ev);
  const jobs = divs.map((d, i) => {
    const pm = poolMs.filter(m => m.div === d.id);
    let t0 = pm.length ? Math.max(...pm.map(mEnd)) : dayOpen(0);
    if (poDay) t0 = Math.max(t0, dayOpen(poDay));
    const queue = bracketsOf(ev, d);
    queue.forEach(m => {
      m.dur = roundMin(d, rKey(m.stage, m.label));
    });
    const others = new Set(divs.filter(o => o.id !== d.id).flatMap(o => prefOf(o, nC)));
    const own = lastOn.map((x, c) => (x === d.id && !others.has(c) ? c : -1)).filter(c => c >= 0);
    return { d, i, t0, queue, pref: prefOf(d, nC), home: new Set([...prefOf(d, nC), ...own]) };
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
  const play = (order, hold) => {
    const free = free0.slice();
    const cn = (ev.courtNet || []).slice();
    all.forEach(m => Object.assign(m, { start: undefined, court: undefined }));
    order.forEach((j, k) => {
      /* the courts the categories still to come keep (hold) or asked for */
      const later = order.slice(k + 1);
      const claimed = new Set(hold ? later.flatMap(o => [...o.home]) : []);
      const asked = new Set(later.flatMap(o => o.pref));
      placeBracket(ev, j.d, j.queue, { free, cn, t0: j.t0, nC, claimed, asked, home: j.home, memo });
    });
    const placed = all.filter(m => m.start);
    return { cn, keep: all.map(m => [m, m.start, m.court]), v: objPlaced(ev, poolMs.concat(placed), all.length - placed.length) };
  };
  /* Chris (13 Dec., « pas capable d'utiliser les terrains disponibles »): keeping the courts of a category whose playoffs come later left
     free courts empty while a quarter-final waited a whole time slot. Each order is also tried without holding those courts. The
     judge keeps one try (objective.js: no match forgotten, the day, each final, the courts); among equals, the first. */
  let best = null;
  orders.forEach(o =>
    [true, false].forEach(hold => {
      const r = play(o, hold);
      if (!best || objCmp(r.v, best.v) < 0) best = r;
    })
  );
  /* the matches hold the times of the try kept */
  best.keep.forEach(([m, st, court]) => {
    Object.assign(m, { start: st, court });
    if (!st) ['start', 'court'].forEach(k => delete m[k]);
  });
  const ms = poolMs.concat(all);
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
  return all;
}
