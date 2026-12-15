/* Sideout · js/sched/place-playoffs.js
   Layer 7: the playoff matches get a time and a court.

   For:      placing the brackets of every category after its pools, round by round, on as few courts as it takes.
   Offers:   placePlayoffs (every category: the order they go in, the courts each takes, several tries kept by its own ranking).
   Inside:   placeBracket (one bracket, on the courts and from the time it is given); in it, fit0 is the earliest time a court can
             take a match (its hours, the pauses, the next day, and after closing only a court that closes last).
   Uses:     contract.js (netMode, poDayOf, prefOf, slotMin), brackets-model.js (bracketsOf, roundMin, rKey), calendar.js, referees.js
             (bracketTokens, pickBracketRef), utils.js (rng), model.js.
   Does not: touch a pool match.
   Reads ev.divCourts and ev.courtNet (the courts of each category and the last net on each court, left by the pool phase) and writes
   ev.courtNet back: the one piece of state that travels on the tournament instead of in the arguments. It keeps its own ranking of the
   tries, apart from objective.js. Both are for the pass on the playoffs. */

/* How many times the search for the earliest time on a court may step forward (to the court's opening, the end of a pause, the next
   day) before it stops: a guard against a calendar that never opens, not a setting. The reason for 400 was not recorded. */
const FIT_TRIES = 400;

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
  const slotLen = slotMin(ev) * MIN;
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
    for (let i = 0; i < FIT_TRIES; i++) {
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
        if (!closesLast(ev, d, c)) return Infinity;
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
        /* 18.4 (Muse): never past closing time to keep a category on its courts */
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
  const poDay = poDayOf(ev);
  const jobs = divs.map((d, i) => {
    const pm = poolMs.filter(m => m.div === d.id);
    let t0 = pm.length ? Math.max(...pm.map(mEnd)) : dayOpen(0);
    if (poDay) t0 = Math.max(t0, dayOpen(poDay));
    const queue = bracketsOf(ev, d);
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
