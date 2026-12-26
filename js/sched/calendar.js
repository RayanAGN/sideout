/* Sideout · js/sched/calendar.js
   Layer 3: the time and the courts of the tournament: what answers « is this court open then? ».

   For:      the days, each court's hours, the pauses, the grid of pool time slots, the start time asked for a category, a pool or a team,
             and the net heights (which courts a category may use when nets must not change).
   Offers:   time: hmMin, minHm, mLen, mEnd, overlap; the days: dayOpens, dayCloses, lastClosing (when the last day closes);
             courts: courtNo, courtName, evCourts, courtWin, courtOpen, closesLast (the courts that keep going after closing time),
             courtFit (the earliest time a court can take a match) and FIT_TRIES, fitDayToCourts; pauses: pausesOn, pauseHit; the
             slot grid: slotsOf, GRID_SLOTS (how many slots it holds), slotCourts, startSlot; start times: poolStartHM, tooEarly,
             startFloor (the earliest a match may start by them); nets: netAuto, netH, netCm, netOf, shareCourts, netAllow, keepNets
             (while a tool runs, the courts per net height stay those the schedule was made with).
   Inside:   lastCourts (behind closesLast); divStartHM and divStartOf (the start asked for a category); the small memories SLOT_C,
             SLOT_AT and NA_MEMO, each keyed by the object it describes, and NA_KEPT (the courts per net height pinned by keepNets).
   Uses:     contract.js (BUILD, netMode, prefOf, slotMin, startAtOf), pools-model.js (planOf, poolMatches), utils.js (at, hm, midnight,
             MIN), model.js (dayCfg, dayIndex, dayTs, evById, S, schedDay).
   Does not: say whether a team is free (ledger.js) or choose anything. It answers « is this court open then? », never « where should
             this match go? ».
   Kept between calls: SLOT_C and SLOT_AT (answers per slot grid, forgotten with the grid), NA_MEMO (the courts per net height of a
   tournament, worked out again when anything it depends on changes), NA_KEPT (only while keepNets runs). */

const hmMin = s => +s.slice(0, 2) * 60 + +s.slice(3, 5);

const minHm = m => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');

/* Length of a match. Pool matches use the tournament's time per match; playoff matches have their own length per round
   (Chris: best of 3 = 1 h, 1 set to 25 = 25 min), editable in the playoff settings. */
const mLen = m => ((m && m.dur) || slotOfMatch(m)) * MIN;

/* The time slot of a match's tournament: the length of a pool match that has none of its own. During a build the answer is kept in
   the build's memory (BUILD.slot, contract.js) and forgotten with it. */
const slotOfMatch = m => {
  if (!BUILD) return slotMin(evById(m.ev) || {});
  let v = BUILD.slot.get(m.ev);
  if (v === undefined) BUILD.slot.set(m.ev, (v = slotMin(evById(m.ev) || {})));
  return v;
};

const mEnd = m => m.start + mLen(m);

const overlap = (a, b) => a.start < mEnd(b) && b.start < mEnd(a);

/* When day d opens and closes (the first court's opening, the last court's closing), as instants; lastClosing: when the last day
   closes, the end every schedule is measured against (after it, only the courts that close last keep going). */
const dayOpens = (ev, d) => at(dayTs(ev, d), dayCfg(ev, d).start);

const dayCloses = (ev, d) => at(dayTs(ev, d), dayCfg(ev, d).end);

const lastClosing = ev => dayCloses(ev, ev.days - 1);

/* 'Court 7' gives 7. none: what a match that has no court yet counts as (placeFree and adjustPlan have always counted it as 0). */
const courtNo = (name, none = 1) => +(/\d+/.exec(name || '') || [none])[0];

/* Court i (from 0) by its name: the inverse of courtNo. */
const courtName = i => 'Court ' + (i + 1);

/* How many courts: on the busiest day, or on the smallest (low: a block of courts must exist every day). From the days' settings, or
   from a slot grid (slotCourts, kept per grid: every layout tried asks again). */
const evCourts = (ev, low) => {
  const n = Array.from({ length: Math.max(1, ev.days || 1) }, (_, i) => Math.max(1, dayCfg(ev, i).courts || 1));
  return low ? Math.min(...n) : Math.max(...n);
};

/* Advanced: each court can have its own hours on a given day (gyms often open courts at different times). */
function courtWin(ev, d, i) {
  const c = dayCfg(ev, d);
  const w = c.byCourt && c.byCourt[i];
  return { start: (w && w.start) || c.start, end: (w && w.end) || c.end };
}

/* When a schedule does not fit in the day, the matches left go on after closing time on the courts that close last that day, never
   on a court that already closed (15.5, then the hours per court). The one place that says which courts those are: the slot grid
   (slotsOf), a manual move (courtOpen), the playoff placer (placeBracket) and the hard rule (rulesCourtHours, ledger.js) all ask
   here. Without hours per court every court closes with the day, so all of them do. */
function lastCourts(ev, d) {
  const ends = Array.from({ length: Math.max(1, dayCfg(ev, d).courts) }, (_, i) => courtWin(ev, d, i).end);
  const last = ends.slice().sort()[ends.length - 1];
  return ends.map((_, i) => i).filter(i => ends[i] === last);
}

const closesLast = (ev, d, i) => lastCourts(ev, d).includes(i);

function courtOpen(ev, t, courtName) {
  let d = dayIndex(ev, t);
  if (d < 0) return true;
  const late = d >= ev.days;
  if (late) d = ev.days - 1;
  const c = dayCfg(ev, d);
  if (!c.byCourt) return true;
  const i = courtNo(courtName) - 1;
  if (i >= c.courts) return false;
  /* after hours: only the courts that close last */
  if (late || t >= at(dayTs(ev, d), c.end)) return closesLast(ev, d, i);
  const w = courtWin(ev, d, i);
  const day = dayTs(ev, d);
  return at(day, w.start) <= t && t + slotMin(ev) * MIN <= at(day, w.end);
}

/* Keeps the hours per court of one day (Chris's « heures par terrain ») in step with the day: one entry per court, a court without
   hours of its own takes the day's, and the day then starts with its first court and ends with its last. The only place that
   WRITES the settings of a day; syncDays (model.js, loaded before this file) calls it when the days or the courts change, never
   while the scripts load. The rest of this file counts on it: closesLast and courtWin read byCourt without holes. */
function fitDayToCourts(c) {
  if (!c.byCourt) return;
  c.byCourt.length = Math.max(1, c.courts);
  for (let i = 0; i < c.byCourt.length; i++) c.byCourt[i] = c.byCourt[i] || { start: c.start, end: c.end };
  c.start = c.byCourt.map(w => w.start).sort()[0];
  c.end = c.byCourt
    .map(w => w.end)
    .sort()
    .slice(-1)[0];
}

/* How many times the search for the earliest time on a court may step forward (to the court's opening, the end of a pause, the next
   day) before it stops: a guard against a calendar that never opens, not a setting. The reason for 400 was not recorded. */
const FIT_TRIES = 400;

/* The earliest time from t when court c (a number from 0) can take a match of `len` ms: its own hours that day, never during a pause,
   the next day when the day is over, and after the closing time of the last day only on a court that closes last (flagged as after
   hours). Infinity when the court can never take it. The one answer to « when can this court take this match », asked by the playoff
   placer, the pools given their real lengths (retimePools) and every tool that places a match after the build (edits.js). */
function courtFit(ev, c, t, len) {
  for (let i = 0; i < FIT_TRIES; i++) {
    const d = schedDay(ev, t);
    const cfg = dayCfg(ev, d);
    const last = d === ev.days - 1;
    const next = () => dayOpens(ev, d + 1);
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

/* Pauses: times of a day when no match is played on any court (lunch, a ceremony). Kept per day in dayCfg as
   { start:'12:00', end:'13:00', label }. The slot list skips them and play resumes exactly when the pause ends. */
function pausesOn(ev, d) {
  const c = (ev.dayCfg || [])[d];
  const day = dayTs(ev, d);
  return ((c && c.pauses) || [])
    .filter(p => p && p.start < p.end)
    .map(p => ({ s: at(day, p.start), e: at(day, p.end), label: p.label || '' }))
    .sort((a, b) => a.s - b.s);
}

/* The pause that a match of `len` ms starting at t would run into, if any. */
function pauseHit(ev, t, len) {
  const d = dayIndex(ev, t);
  if (d < 0 || d >= ev.days) return null;
  return pausesOn(ev, d).find(p => t < p.e && t + len > p.s) || null;
}

/* The grid of pool time slots always holds this many slots: the ones of the days, then slots after the closing time of the last day
   (marked over), so that a schedule that does not fit is still placed whole and shown as running late. 400 slots is far more than
   any tournament uses (7 days of 12 hours in 15-minute slots are 336); the reason for this exact number was not recorded. */
const GRID_SLOTS = 400;

function slotsOf(ev) {
  const out = [];
  const len = slotMin(ev) * MIN;
  for (let d = 0; d < ev.days; d++) {
    const c = dayCfg(ev, d);
    const day = dayTs(ev, d);
    const n = Math.max(1, c.courts);
    const all = Array.from({ length: n }, (_, i) => i);
    const W = all.map(i => {
      const w = courtWin(ev, d, i);
      return [at(day, w.start), at(day, w.end)];
    });
    let t = Math.min(...W.map(w => w[0]));
    const end = Math.max(...W.map(w => w[1]));
    const PZ = pausesOn(ev, d);
    while (t + len <= end) {
      const pz = PZ.find(p => t < p.e && t + len > p.s);
      if (pz) {
        t = pz.e;
        continue;
      }
      const av = c.byCourt ? all.filter(i => W[i][0] <= t && t + len <= W[i][1]) : all;
      if (av.length) out.push({ day: d, t, e: t + len, courts: av.length, avail: av, over: false });
      t += len;
    }
  }
  const d = ev.days - 1;
  const c = dayCfg(ev, d);
  let t = out.length ? out[out.length - 1].t + len : at(dayTs(ev, d), c.start);
  // after hours (schedule does not fit): only the courts that stay open the latest keep going, never a court that already closed
  const allC = lastCourts(ev, d);
  while (out.length < GRID_SLOTS) {
    out.push({ day: d, t, e: t + len, courts: allC.length, avail: allC, over: true });
    t += len;
  }
  return out;
}

const SLOT_C = new WeakMap();

function slotCourts(slots, low) {
  let v = SLOT_C.get(slots);
  if (!v) {
    const top = l => Math.max(1, ...l.map(x => Math.max(...x.avail) + 1));
    v = { hi: top(slots), lo: Math.min(...[...new Set(slots.map(x => x.day))].map(dy => top(slots.filter(x => x.day === dy)))) };
    SLOT_C.set(slots, v);
  }
  return low ? v.lo : v.hi;
}

/* 18.24 (Chris, 1 Dec.: "in the pools you can set a time for each one"): a pool can start later than its category; the later of the two
   times applies */
const poolStartHM = (d, p) => {
  const a = startAtOf(d);
  const b = (p && planOf(d, p).startAt) || '';
  return a > b ? a : b;
};

/* when its first pool starts */
const divStartHM = d => {
  const l = d.pools.length ? d.pools.map(p => poolStartHM(d, p)) : [startAtOf(d)];
  return l.reduce((m, x) => (x < m ? x : m), l[0]);
};

/* The first slot of the grid a category (or one of its pools, p) may play in: its start time on day 1. Kept per grid and per time:
   the packers ask it for every cell they look at. */
const SLOT_AT = new WeakMap();

function startSlot(slots, d, p) {
  const st = p ? poolStartHM(d, p) : divStartHM(d);
  if (!st) return 0;
  let m = SLOT_AT.get(slots);
  if (!m) SLOT_AT.set(slots, (m = new Map()));
  let i = m.get(st);
  if (i === undefined) {
    i = Math.max(
      0,
      slots.findIndex(x => x.day > 0 || hm(x.t) >= st)
    );
    m.set(st, i);
  }
  return i;
}

/* A team can ask to start later: no match before team.notBefore ('HH:MM'), and no refereeing either if team.lateRefs.
   While a schedule is being built the same question comes back thousands of times: the answers are kept in the build's own memory
   (BUILD.tooEarly, contract.js) and forgotten with it. */
const tooEarly = (t, ts, ref) => {
  if (!BUILD) return tooEarly0(t, ts, ref);
  let m = BUILD.tooEarly.get(t);
  if (m === undefined) {
    /* most teams have no start time of their own, and neither has their pool or their category: never too early, nothing to keep */
    const T0 = S.teams[t];
    m = T0 && (T0.notBefore || divStartOf(T0)) ? new Map() : null;
    BUILD.tooEarly.set(t, m);
  }
  if (!m) return false;
  const k = ref ? -ts : ts;
  let v = m.get(k);
  if (v === undefined) {
    v = tooEarly0(t, ts, ref);
    m.set(k, v);
  }
  return v;
};

const tooEarly0 = (t, ts, ref) => {
  const T0 = S.teams[t];
  if (!T0) return false;
  if (T0.notBefore && (!ref || T0.lateRefs) && hm(ts) < T0.notBefore) return true;
  const st = divStartOf(T0);
  return !!(st && hm(ts) < st && dayIndex(evById(T0.ev), ts) === 0);
};

/* A division can start later on day 1 (Chris: a small category of 6 that plays only 3 games): no match and no refereeing before. */
const divStartOf = T0 => {
  const ev = evById(T0.ev);
  const d = ev && ev.divs.find(x => x.id === T0.div);
  return d
    ? poolStartHM(
        d,
        d.pools.find(p => p.teams.includes(T0.id))
      )
    : '';
};

/* The earliest time from t when match m may start by the start times asked (Chris: a start time per category and per pool, « Plus
   tard » per team): its pool's start on day 1, and each of its teams' own start (every day). The same start times as tooEarly and as
   the hard rule (rulesStartTimes, ledger.js); asked by every tool that places a match after the build. */
function startFloor(ev, m, t) {
  let f = t;
  const later = hhmm => {
    if (hhmm && hm(t) < hhmm) f = Math.max(f, at(midnight(t), hhmm));
  };
  const d = m.stage === 'pool' && ev.divs.find(x => x.id === m.div);
  const p = d && d.pools.find(q => q.id === m.pool);
  if (p && dayIndex(ev, t) === 0) later(poolStartHM(d, p));
  [m.home, m.away].forEach(x => {
    const T0 = S.teams[x];
    if (T0) later(T0.notBefore);
  });
  return f;
}

/* Net height of a division. Beach / grass (4x4, 2x2): women and mixed share the low net. Indoor 6x6: mixed plays on the men's net.
   18.59 (Rayan: « have the user input a net height just for scheduling »): d.net, in metres, overrides it. netOf keeps 'H' and 'L' for the
   two usual heights so every schedule made before stays the same; another height is its own class. */

/* Rayan (18.89): mixed 6x6 plays at 2.35 m, mixed 2x2 at 2.24 m */
const netAuto = d => (d.gender === 'Men' || d.gender === 'Open' ? '2.43' : d.gender !== 'Women' && d.type === '6x6' ? '2.35' : '2.24');

/* 18.108 (Rayan: « la hauteur du filet comme un chiffre qu'on peut changer »): any height from 1.50 m to 2.60 m, typed in centimetres */
const netOk = h => /^\d\.\d\d$/.test(h) && +h >= 1.5 && +h <= 2.6;
const netH = d => (netOk(d.net) ? d.net : netAuto(d));
const netCm = d => Math.round(netH(d) * 100);

const netOf = d => {
  const h = netH(d);
  return h === '2.43' ? 'H' : h === '2.24' ? 'L' : h;
};

/* Courts shared by load, at least one each: the court left over goes to the share with the most load per court, a court too many is
   taken back from the one with the least (net heights in netAllow0, categories in autoSplit). null when there are more shares than
   courts. */
function shareCourts(load, nC) {
  const sum = l => l.reduce((a, x) => a + x, 0);
  const tot = sum(load);
  const n = load.map(x => Math.max(1, Math.floor((x / tot) * nC)));
  while (sum(n) < nC) {
    let k = 0;
    load.forEach((x, i) => {
      if (x / n[i] > load[k] / n[k]) k = i;
    });
    n[k]++;
  }
  while (sum(n) > nC) {
    let k = -1;
    n.forEach((x, i) => {
      if (x > 1 && (k < 0 || load[i] / x < load[k] / n[k])) k = i;
    });
    if (k < 0) return null;
    n[k]--;
  }
  return n;
}

/* With « Never change nets » (netMode 'never', contract.js) netAllow gives each net height its own block of courts side by side
   (netBlocks: sized by its matches, on the smallest day; one block in each group of courts that keep the same hours) and returns,
   per category, the courts it may use; null when there is nothing to separate or not enough courts. */
const NA_MEMO = new WeakMap(); /* 18.59: computed for every layout tried, so kept until something it depends on changes */

/* The blocks of a schedule that exists stay those it was made with while a tool changes it: the blocks are sized by each height's
   matches, so a team that leaves (or a pool played in 3 sets) would move the line between two heights and put matches that did not
   move on « the other net », and the tool was refused (Rayan, 15 Dec. 2026: the option stays a hard rule).
   keepNets runs a change with the blocks of now; nothing is kept once it returns. */
const NA_KEPT = new WeakMap();

function keepNets(ev, run) {
  if (NA_KEPT.has(ev)) return run();
  NA_KEPT.set(ev, netAllow(ev));
  try {
    return run();
  } finally {
    NA_KEPT.delete(ev);
  }
}

function netAllow(ev) {
  if (netMode(ev) !== 'never') return null;
  if (NA_KEPT.has(ev)) return NA_KEPT.get(ev);
  const key = [
    ev.days,
    JSON.stringify((ev.dayCfg || []).map(c => [c.courts, c.byCourt && [c.start, c.end, c.byCourt]])),
    ev.divs
      .map(d => (d.prefCourts || []).join('.') + '/' + d.id + d.teams.length + '.' + d.pools.map(p => p.teams.length).join('-') + netOf(d))
      .join()
  ].join('|');
  const hit = NA_MEMO.get(ev);
  if (hit && hit.key === key) return hit.v;
  const v = netAllow0(ev);
  NA_MEMO.set(ev, { key, v });
  return v;
}

function netAllow0(ev) {
  const divs = ev.divs.filter(d => d.teams.length >= 2);
  const G = {};
  divs.forEach(d => {
    const n = d.teams.length;
    const l = d.pools.length ? d.pools.reduce((a, p) => a + (p.teams.length < 2 ? 0 : poolMatches(d, p).length), 0) : (n * (n - 1)) / 2;
    (G[netOf(d)] = G[netOf(d)] || { divs: [], load: 0 }).divs.push(d);
    G[netOf(d)].load += Math.max(1, l);
  });
  /* highest net first */
  const keys = Object.keys(G).sort((a, b) => ((a === 'H' ? 9 : a === 'L' ? 2.24 : +a) < (b === 'H' ? 9 : b === 'L' ? 2.24 : +b) ? 1 : -1));
  const nC = evCourts(ev, true);
  if (keys.length < 2 || keys.length > nC) return null;
  /* highest net from court 1, unless another order gives more of the courts the categories asked for (18.158: the women asked for
     courts 1 to 3 and played every match on 4 to 6) */
  const load = {};
  keys.forEach(k => (load[k] = G[k].load));
  const groups = courtsByHours(ev, nC, keys.length);
  const asked = sets => keys.reduce((a, k) => a + G[k].divs.reduce((b, d) => b + prefOf(d, nC).filter(c => sets[k].has(c)).length, 0), 0);
  let best = null;
  ordersOf(keys).forEach(order => {
    const sets = netBlocks(groups, order, load);
    const got = asked(sets);
    if (!best || got > best.got) best = { sets, got };
  });
  const out = {};
  keys.forEach(k => G[k].divs.forEach(d => (out[d.id] = best.sets[k])));
  return out;
}

/* Every order of a few things, the order given first. */
const ordersOf = l => (l.length < 2 ? [l] : l.flatMap((x, i) => ordersOf(l.filter((_, j) => j !== i)).map(o => [x, ...o])));

/* The courts 0 to nC - 1 in groups that keep the same hours every day, so that each net height gets its part of the courts that
   close early (18.158: one height had both of them, and played its last 5 matches one by one on its only other court, an hour after
   closing time). One group when a group has fewer courts than there are heights. */
function courtsByHours(ev, nC, heights) {
  const by = {};
  for (let c = 0; c < nC; c++) {
    const hours = JSON.stringify(Array.from({ length: Math.max(1, ev.days || 1) }, (_, day) => courtWin(ev, day, c)));
    (by[hours] = by[hours] || []).push(c);
  }
  const groups = Object.values(by);
  return groups.every(g => g.length >= heights) ? groups : [groups.flat().sort((a, b) => a - b)];
}

/* In each group of courts, a block of courts side by side per net height, in this order, sized by its matches: height -> courts. */
function netBlocks(groups, order, load) {
  const sets = {};
  order.forEach(k => (sets[k] = new Set()));
  const loads = order.map(k => load[k]);
  groups.forEach(g => {
    let at = 0;
    shareCourts(loads, g.length).forEach((n, i) => {
      g.slice(at, at + n).forEach(c => sets[order[i]].add(c));
      at += n;
    });
  });
  return sets;
}
