/* Sideout · js/sched/edits.js
   Layer 10: every change made to a schedule after it was generated.

   For:      the organizer's tools on an existing schedule: redo one category, adjust the day once it has started, a team that is
             absent, a pool in 3 sets, the playoffs alone, the next Swiss round, new formats.
   Offers:   relayPlan / relayApply (redo a category), adjustPlan / adjustApply (adjust the schedule once started), absentTeam,
             absent3Plan, rebuildPlayoffs, syncSwiss (takes the function that tells the teams of a round just paired), applyFormats.
   Inside:   placeFree, the one placer of these tools: each match takes the earliest time when a court and its teams are free.
   Uses:     contract.js, pools-model.js, brackets-model.js, calendar.js, ledger.js (inRow, IN_ROW_GAP), referees.js (refFor,
             assignRefs, fillMissingRefs), place-playoffs.js, build.js (simulate, buildEvent0), utils.js (midnight); lang.js and
             model.js for the names in the notices it writes; actions.js (doForfeit: the one call to a page file, see the known
             limits).
   Does not: draw a page. A plan function (…Plan) changes nothing and returns what would happen; its …Apply does it.
   Known limits, for the pass on hours and durations (what these tools do NOT ask the layers above, so a change made there does not
   reach them):
     court hours   placeFree and adjustPlan read the day's start and the pauses (placeFree looks up to 24 hours after the start):
                   never a court's own hours nor the closing time (courtWin and courtOpen of calendar.js are not called here).
                   The schedule check (schedViolations, ledger.js) and overHours see the result afterwards.
     who is busy   each of the two keeps its own table of who plays, referees and which court is taken, and counts the matches in a
                   row from that table.
     referees      adjustPlan takes a referee off with its own test of who is busy. placeFree makes a pool match wait, up to one
                   match length, for a time when a team of its pool neither plays nor referees: its own test too, where the
                   assigner (refFor) only names the referee once the time is chosen. Asking the assigner at each time was tried
                   on the named scenarios of the bench (15 Dec. 2026): « redo a category » then broke « max matches in a row » in
                   6 scenarios instead of 10, but « adjust » in 43 instead of 37, so it waits for the pass that puts these tools
                   on the calendar and the ledger.
     page file     absentTeam records the forfeits through js/actions.js (doForfeit).
   Kept between calls: swissBusy (syncSwiss is running: it is called on every render and must not start itself again). */

/* Once the tournament has started, a match placed again starts no earlier than now, rounded up to the next 5 minutes: every time
   the app shows or lets the organizer type is a multiple of 5 minutes. */
const NOW_STEP = 5 * MIN;

const nowUp = () => Math.ceil(Date.now() / NOW_STEP) * NOW_STEP;

/* How far after the opening of its day placeFree looks for a time: 24 hours, so a match that does not fit still gets a time that
   evening or that night instead of none (the schedule check and overHours then say it is late). Known limit of this tool, kept
   for the pass on hours and durations: it does not go to the next day's opening. */
const FREE_SPAN = DAY;

/* The one placer behind "redo this category" and "play this pool in 3 sets": each match of the list, in order, takes the earliest
   time when a court and its teams are free. frozen: matches that do not move. o.from: not before; o.courts: only these courts;
   o.until: must end by then (returns false when it does not fit); o.pools: the pools the referees come from. A pool match whose
   referee is no longer free gets another from the one assigner (refFor, referees.js). */
function placeFree(ev, d, list, frozen, o) {
  o = o || {};
  const NAd = (netAllow(ev) || {})[d.id];
  const isPool = m => m.stage === 'pool';
  const num = c => courtNo(c, 0);
  list.sort((a, b) => (isPool(a) ? 0 : 1) - (isPool(b) ? 0 : 1) || a.start - b.start || num(a.court) - num(b.court));
  const now = o.from || (ev.started ? nowUp() : 0);
  const maxRow = maxPlay(ev);
  const used = {};
  list.forEach(m => {
    used[m.court] = (used[m.court] || 0) + 1;
  });
  const pref = prefOf(d, evCourts(ev)).map(c => 'Court ' + (c + 1));
  const byUse = Object.keys(used).sort((a, b) => used[b] - used[a]);
  const endOf = {};
  const busyList = frozen.map(o => ({ s: o.start, e: mEnd(o), c: o.court, who: [o.home, o.away, o.ref], play: [o.home, o.away] }));
  /* every match that has its time, for the referee of the next one */
  const done = frozen.slice();
  const hitC = (c, s, e) => busyList.some(q => q.c === c && q.s < e && s < q.e);
  const hitT = (t, s, e) => !!t && busyList.some(q => q.who.includes(t) && q.s < e && s < q.e);
  const row = (t, s) =>
    inRow(s, a => {
      const q = busyList.find(x => x.play.includes(t) && Math.abs(x.e - a) < IN_ROW_GAP);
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
    const Lms = mLen(m);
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
    const cand = [...new Set([lo, ...busyList.map(q => q.e), ...PZ.map(q => q.e)].filter(t => t >= lo && t < day0 + FREE_SPAN))].sort(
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
    const keepRef = m.ref && !hitT(m.ref, got.s, got.s + Lms);
    m.start = got.s;
    m.court = got.c;
    if (isPool(m) && !keepRef) m.ref = refFor(ev, m, done, o.pools || d.pools);
    done.push(m);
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
        buildEvent0(sc, undefined, null, true);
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

function relayApply(ev, d) {
  const p = relayPlan(ev, d);
  if (!p) return null;
  S.matches = S.matches.filter(m => !(m.ev === ev.id && m.div === d.id && (!p.anyPlayed || !played(m)))).concat(p.placed);
  if (p.pools) {
    d.pools = p.pools;
    if (p.plan) d.plan = p.plan;
  }
  /* a free team of another category referees what the category cannot (18.41) */
  fillMissingRefs(ev);
  ev.schedStale = false;
  ev.poStale = false;
  return p;
}

/* Rayan, 10 Dec. (« si le tournoi a déjà commencé, il faut modifier le moins possible »): a change on the Courts page (a length, the
   hours, the courts, a pause) once the tournament has started. Played matches, matches under way and matches whose time has passed
   stay. Each match to come takes its new length and keeps its court and time while they still work with the new settings; only the
   others are placed again in the free court time (placeFree). Returns the plan without changing anything. */
function adjustPlan(ev) {
  const now = Date.now();
  const maxRow = maxPlay(ev);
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
      const L = p ? poolLen(ev, d, p) : slotMin(ev);
      if (L !== slotMin(ev)) m.dur = L;
      else delete m.dur;
    } else m.dur = roundMin(d, rKey(m.stage, m.label));
  });
  const kept = frozen.slice();
  const move = [];
  const busy = (s, e, f) => kept.some(q => f(q) && q.start < e && s < mEnd(q));
  /* matches in a row for a team ending at s, as placeFree counts them (review of 18.81) */
  const row = (t, s0) =>
    inRow(s0, a => {
      const q = kept.find(x => (x.home === t || x.away === t) && Math.abs(mEnd(x) - a) < IN_ROW_GAP);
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
    const q = bracketsOf(ev, div);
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
    if (p2) {
      const all = S.matches.filter(m => m.ev === ev.id);
      const mine = all.filter(m => inPool(m) && !played(m));
      const others = all.filter(m => !mine.includes(m));
      const tEnd = Math.max(...W.map(w => w.e));
      const t0 = Math.max(Math.min(...W.map(w => w.s)), ev.started ? nowUp() : 0);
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
          /* 18.41 (Rayan: "if needed, the referees can come from the other categories"): a match its own pool cannot referee */
          fillMissingRefs(ev);
        }
      }
    }
    return out;
  });
}

/* « Rebuild the playoffs »: the pool matches stay as they are; the playoffs are placed as the build places them, from those pool matches
   (placePlayoffs reads nothing else that a build left), then named their referees on the pool duties as they stand, as the build does
   once the pool referees are named: the same tournament gives the same playoffs as a whole build. */
function rebuildPlayoffs(ev) {
  syncDays(ev);
  const poolMs = S.matches.filter(m => m.ev === ev.id && m.stage === 'pool');
  S.matches = S.matches.filter(m => !(m.ev === ev.id && m.stage !== 'pool'));
  const divs = ev.divs.filter(d => d.teams.length >= 2);
  const po = placePlayoffs(ev, divs, poolMs);
  S.matches.push(...po);
  assignRefs(ev, poolMs.concat(po), po, false);
  ev.poStale = false;
  ev.schedSig = sig(ev);
}

let swissBusy = false;

/* tell(teams, text, arguments, link): how the teams of a round just paired are told, once the tournament has started (notifyTeams of
   the pages: this file sends nothing itself). Without it the round is paired the same and nobody is told. */
function syncSwiss(tell = () => {}) {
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
                  tell(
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

function applyFormats(ev, div) {
  S.matches
    .filter(m => m.ev === ev.id && m.div === div.id && !played(m))
    .forEach(m => {
      m.fmt = m.stage === 'pool' ? poolFmt(div, div.pools.find(q => q.id === m.pool) || {}) : fmtForRound(div, m.stage, leftOf(m.label));
    });
}
