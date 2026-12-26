/* Sideout · js/sched/edits.js
   Layer 10: every change made to a schedule after it was generated.

   For:      the organizer's tools on an existing schedule: redo one category, adjust the day once it has started, a team that is
             absent, a pool in 3 sets, the playoffs alone, the next Swiss round, new formats.
   Offers:   relayPlan / relayApply (redo a category), adjustPlan / adjustApply (adjust the schedule once started), absentTeam,
             lateRepair (a team that arrives later: the fewest matches moved),
             absent3Plan, rebuildPlayoffs, syncSwiss (takes the function that tells the teams of a round just paired), applyFormats.
   Inside:   lateTrade and lateReplace (the two steps of lateRepair). placeFree, the one placer of these tools: each match takes
             the earliest time when a court can take it by the hard rules (earliestOn of ledger.js: the court's hours, the start
             times, who is busy, matches in a row) after the matches it waits for (waitsUntil); with the ideal number of matches in
             a row first, the organizer's maximum only when they would otherwise end after closing time (placeOnce, holdMatches,
             lateBy).
             keepRules, the safety net every tool that moves a match goes through.
   Uses:     contract.js (idealInRow, maxPlay, poDayOf, prefOf, refPair, slotMin, thirdsAllowed), pools-model.js (ensurePlan,
             poolFmt, poolLen, scaleLen, swissPair, syncPlan), brackets-model.js (bracketsOf, fmtForRound, leftOf, rKey,
             roundMin), calendar.js (courtFit, courtName, courtNo, dayOpens, evCourts, keepNets, lastClosing, mEnd, mLen,
             netAllow, overlap, startFloor), ledger.js (busyBook, earliestOn, netOut, schedViolations, seatTeams), referees.js
             (assignRefs, fillMissingRefs, refFacts, refFor, refHolds), place-playoffs.js (placePlayoffs), build.js (buildEvent0,
             simulate), utils.js (hm, midnight, MIN), lang.js (cName, fTime), model.js (F, fkey, LET, markBuilt, markForfeit,
             noRefM, played, poSet, S, schedDay, sig, syncDays, tName).
   Does not: draw a page or tell anyone: a plan function (…Plan) changes nothing and returns what would happen; its …Apply does it,
             and returns what the page needs to tell the teams. A tool that would break a hard rule the schedule did not break
             changes nothing and returns { refused: [the rules] } (keepRules): the page says so to the organizer.
   Kept between calls: swissBusy (syncSwiss is running: it is called on every render and must not start itself again). */

/* Once the tournament has started, a match placed again starts no earlier than now, rounded up to the next 5 minutes: every time
   the app shows or lets the organizer type is a multiple of 5 minutes. */
const NOW_STEP = 5 * MIN;

const nowUp = () => Math.ceil(Date.now() / NOW_STEP) * NOW_STEP;

/* The safety net of the tools (Rayan, 13 Dec. 2026: zero hard rule broken, at the build and after every tool; never a schedule at
   fault without the organizer knowing). run() changes the schedule; the hard rules of the ledger are counted before and after, and a
   rule broken more often than before puts everything back: the result is then { refused: [the rules] }, which the page shows.
   skip: the rules the tool changes on purpose (a team that leaves changes how many pool matches its pool has). */
function keepRules(ev, run, skip) {
  const count = () => {
    const n = {};
    const ms = S.matches.filter(m => m.ev === ev.id);
    schedViolations(ev, ms).forEach(v => {
      if (!(skip || []).includes(v.rule)) n[v.rule] = (n[v.rule] || 0) + 1;
    });
    /* « Never change nets » is a hard rule the judge counts (netOut), not one of schedViolations: a tool never adds a match on a
       court of another net height (Rayan, 15 Dec. 2026) */
    const net = netOut(ev, ms, m => courtNo(m.court) - 1);
    if (net && !(skip || []).includes('NET_NEVER')) n.NET_NEVER = net;
    return n;
  };
  return keepNets(ev, () => {
    const before = count();
    let broken = [];
    const kept = out => {
      const after = count();
      broken = Object.keys(after).filter(k => after[k] > (before[k] || 0));
      return !!out && !broken.length;
    };
    const out = simulate({ ev, deep: true, keep: kept }, run);
    return out && broken.length ? { refused: broken } : out;
  });
}

/* What a match waits for, from the matches already placed (D: the end of each match, of each category's pools and of each Swiss round):
   a Swiss round waits for the round before it; a playoff match for its category's pools, the matches that feed its seats and the day
   the playoffs may start on. */
const feeders = m => [m.hs, m.as].map(x => (/^[WL]:(.+)$/.exec(x || '') || [])[1]).filter(Boolean);

const swissKey = (m, r) => m.div + '|' + m.pool + '|' + r;

function endsOf(ms) {
  const D = { id: {}, pools: {}, swiss: {} };
  ms.forEach(m => noteEnd(D, m));
  return D;
}

function noteEnd(D, m) {
  const e = mEnd(m);
  D.id[m.id] = e;
  if (m.stage !== 'pool') return;
  D.pools[m.div] = Math.max(D.pools[m.div] || 0, e);
  if (m.swiss) D.swiss[swissKey(m, m.swiss)] = Math.max(D.swiss[swissKey(m, m.swiss)] || 0, e);
}

function waitsUntil(ev, m, D) {
  if (m.stage === 'pool') return m.swiss > 1 ? D.swiss[swissKey(m, m.swiss - 1)] || 0 : 0;
  const poDay = poDayOf(ev);
  const open = poDay ? dayOpens(ev, poDay) : 0;
  return Math.max(D.pools[m.div] || 0, open, ...feeders(m).map(id => D.id[id] || 0));
}

/* A match that stays where it is once the tournament has started, for every tool (Rayan, 10 Dec. 2026): it is played, under way, or
   its time has passed. */
const settled = m => played(m) || !!m.live || m.start < Date.now();

/* How many rounds of the list come before each match (0: a pool match). */
function feedDepth(list) {
  const byId = new Map(list.map(m => [m.id, m]));
  const memo = new Map();
  const depth = m => {
    if (m.stage === 'pool') return 0;
    if (!memo.has(m)) memo.set(m, 1 + Math.max(0, ...feeders(m).map(id => (byId.has(id) ? depth(byId.get(id)) : 0))));
    return memo.get(m);
  };
  return depth;
}

/* Sorts a list in the order it is placed: the pool matches first, then the playoff matches in the order the schedule plays them,
   each after the matches of the list that feed its seats, so that a match always knows when its seats are decided. By time, not by
   round of the bracket: a consolation final has no match before it, so it was placed ahead of the semi-finals, took a semi-final's
   court, and the day ended an hour later with nothing changed (18.157). A bracket just drawn has one time for all its matches: its
   rounds decide. */
function inPlayOrder(list) {
  const byId = new Map(list.map(m => [m.id, m]));
  const depth = feedDepth(list);
  const memo = new Map();
  const turn = m => {
    if (!memo.has(m)) {
      const before = feeders(m).map(id => (byId.has(id) ? turn(byId.get(id)) : 0));
      memo.set(m, Math.max(isFinite(m.start) ? m.start : 0, ...before));
    }
    return memo.get(m);
  };
  const phase = m => (m.stage === 'pool' ? 0 : 1);
  return list.sort((a, b) => phase(a) - phase(b) || turn(a) - turn(b) || depth(a) - depth(b) || courtNo(a.court, 0) - courtNo(b.court, 0));
}

/* The courts a match of category d may take, in order of preference: its own court, the courts its category asked for, the courts
   the list already uses most, then every court; only the ones the tool allows (o.courts) and, with « Never change nets », the
   courts of its net height. */
function courtsFor(ev, d, list, o) {
  const used = {};
  list.forEach(m => {
    used[m.court] = (used[m.court] || 0) + 1;
  });
  const NAd = (netAllow(ev) || {})[d.id];
  const all = Array.from({ length: evCourts(ev) }, (_, c) => courtName(c));
  const pref = prefOf(d, evCourts(ev)).map(c => all[c]);
  const byUse = Object.keys(used).sort((a, b) => used[b] - used[a]);
  const ok = c =>
    courtNo(c, 0) >= 1 && courtNo(c) <= all.length && (!o.courts || o.courts.includes(c)) && (!NAd || NAd.has(courtNo(c) - 1));
  return m => [...new Set([m.court, ...pref, ...byUse, ...all])].filter(ok);
}

/* The matches of a list as they are now; call the result to put them back (placeFree places them two ways). */
function holdMatches(list) {
  const was = list.map(m => [m, Object.assign({}, m)]);
  return () =>
    was.forEach(([m, x]) => {
      Object.keys(m).forEach(k => {
        if (!(k in x)) delete m[k];
      });
      Object.assign(m, x);
    });
}

/* How long after the last closing time the last match of a list ends. */
const lateBy = (ev, list) => (list.length ? Math.max(0, Math.max(...list.map(mEnd)) - lastClosing(ev)) : 0);

/* The one placer behind « redo this category », « adjust the schedule », « play this pool in 3 sets » and the brackets redrawn for an
   absent team (placeOnce, below, does the placing). 18.153 (Rayan, 26 Dec. 2026: a third match in a row « ne devrait JAMAIS
   ARRIVER »; review: with « Allow 3 matches in a row » checked, a category redone played third matches in a row on half of the
   days that ended well inside the hours). The matches are placed with the ideal number of matches in a row (idealInRow); only
   when the organizer allows more and the day then ends after closing time, or they do not fit the window asked (o.until), are
   they placed again with his maximum, kept when the day (the matches that stay included) then ends less late. With the maximum,
   the tool does not look for the fewest third matches in a row as a build does (the known debt). */
function placeFree(ev, d, list, frozen, o) {
  const day = () => lateBy(ev, frozen.concat(list));
  const first = holdMatches(list);
  const rested = placeOnce(ev, d, list, frozen, o || {}, idealInRow(ev));
  if (!thirdsAllowed(ev) || (rested && !day())) return rested;
  const late = rested ? day() : Infinity;
  const ideal = holdMatches(list);
  first();
  const fits = placeOnce(ev, d, list, frozen, o || {}, maxPlay(ev));
  if (fits && day() < late) return fits;
  ideal();
  return rested;
}

/* Each match of the list, in order (pool matches first), takes the earliest time when a court can take it (earliestOn,
   ledger.js), on its day or later. frozen: the matches that do not move. o.from: not before; o.courts: only these courts;
   o.until: must end by then (returns false when one does not fit); o.pools: the pools the referees come from. inRow: the most pool
   matches a team plays in a row. A pool match whose referee is no longer free gets another from the one assigner (refFor,
   referees.js); a match never waits for a referee (Rayan, 13 Dec. 2026). */
function placeOnce(ev, d, list, frozen, o, inRow) {
  inPlayOrder(list);
  const from = Math.max(o.from || 0, ev.started ? nowUp() : 0);
  const book = busyBook(ev, frozen, inRow);
  const D = endsOf(frozen);
  const courts = courtsFor(ev, d, list, o);
  const allCourts = Array.from({ length: evCourts(ev) }, (_, c) => courtName(c));
  const NAd = (netAllow(ev) || {})[d.id];
  const byId = {};
  frozen.concat(list).forEach(m => {
    byId[m.id] = m;
  });
  /* every match that has its time, for the referee of the next one */
  const done = frozen.slice();
  for (const m of list) {
    const day = isFinite(m.start) ? dayOpens(ev, schedDay(ev, m.start)) : 0;
    const lo = Math.max(from, day, waitsUntil(ev, m, D));
    /* a playoff seat: every team it may turn out to be is free then, as the hard rule TEAM_MAYBE asks (ledger.js, rulesMaybe) */
    const who = [m.home, m.away].concat(m.stage === 'pool' ? [] : [m.hs, m.as].flatMap(sp => seatTeams(byId, d, m, sp)));
    const best = names =>
      names.reduce((b, c) => {
        const s = earliestOn(ev, m, c, lo, book, who);
        return isFinite(s) && (!b || s < b.s) ? { s, c } : b;
      }, null);
    /* none of its own courts can take it (a court that closes earlier): any court that can, before nothing; never a court of
       another net height under « Never change nets » (Rayan, 15 Dec. 2026: that option stays a hard rule) */
    const got = best(courts(m)) || (o.until ? null : best(allCourts.filter(c => !NAd || NAd.has(courtNo(c) - 1))));
    if (o.until && (!got || got.s + mLen(m) > o.until)) return false; /* asked to stay inside a window: it does not fit */
    /* never left out: the tool's safety net (keepRules) says what such a match breaks */
    const at0 = got || { s: lo, c: courts(m)[0] || m.court };
    const keepRef = m.ref && book.teamFree(m.ref, at0.s, at0.s + mLen(m));
    m.start = at0.s;
    m.court = at0.c;
    if (m.stage === 'pool' && !keepRef) m.ref = refFor(ev, m, done, o.pools || d.pools);
    done.push(m);
    book.add(m);
    noteEnd(D, m);
  }
  return true;
}

/* 18.39 (Chris: "change one category and freeze the others, so it optimizes a new schedule without touching the rest... you can
   see it before accepting"). The matches of one category are placed again in the court time left free by everything else:
   - nothing played yet in the category: its matches are made again from its current settings (pools, formats, lengths, playoffs);
   - something is played, under way or its time has passed (relayKeeps): those matches stay, the matches to come keep their teams,
     take the length set now and are placed again from now on (18.157: a match under way was moved, and a category under way with no
     score entered yet was drawn again).
   Every other match of the day is an obstacle that does not move. Returns the plan without changing anything.
   18.153 (Rayan, 26 Dec. 2026: a third match in a row « ne devrait JAMAIS ARRIVER »): the plan is made with the ideal number of
   matches in a row; only when the organizer allows more and the day then ends after closing time is it made again with his
   maximum, and that one kept when the day ends less late. */
function relayPlan(ev, d) {
  const stays = relayKeeps(ev, d);
  const others = S.matches.filter(m => m.ev === ev.id && (m.div !== d.id || stays(m)));
  const late = p => lateBy(ev, others.concat(p.placed));
  const rested = relayOnce(ev, d, idealInRow(ev));
  if (!rested || !thirdsAllowed(ev) || !late(rested)) return rested;
  const allowed = relayOnce(ev, d, maxPlay(ev));
  return allowed && late(allowed) < late(rested) ? allowed : rested;
}

/* The matches of the category that « redo this category » leaves alone. Before the start, only one that has a score; once started,
   every match settled. One exception: a team that joined during the first round has no match in the schedule. While no match of the
   category is played, marked under way or over, the category is made again with it, as before the start; otherwise that team would
   stay without a match and nothing would say so. */
function relayKeeps(ev, d) {
  if (!ev.started) return played;
  const mine = S.matches.filter(m => m.ev === ev.id && m.div === d.id);
  const left = d.teams.some(t => !mine.some(m => m.home === t || m.away === t));
  return left && !mine.some(m => played(m) || m.live || mEnd(m) <= Date.now()) ? played : settled;
}

/* relayPlan, with at most inRow pool matches in a row for a team: the category alone is built so, then placed so. */
function relayOnce(ev, d, inRow) {
  const stays = relayKeeps(ev, d);
  const mine0 = S.matches.filter(m => m.ev === ev.id && m.div === d.id);
  const begun = mine0.some(stays);
  const frozen = S.matches.filter(m => m.ev === ev.id && (m.div !== d.id || stays(m)));
  let list;
  let pools = null;
  let plan = null;
  if (begun) {
    list = JSON.parse(JSON.stringify(mine0.filter(m => !stays(m))));
    list.forEach(m => newLength(ev, d, m));
  } else {
    const sc = JSON.parse(JSON.stringify(ev));
    sc.id = ev.id + 'rl';
    sc.divs = sc.divs.filter(x => x.id === d.id);
    sc.rules = Object.assign({}, sc.rules, { maxPlay: inRow });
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
  placeOnce(ev, d, list, frozen, { pools: pools || d.pools }, inRow);
  const placed = list;
  const endP = l => {
    const x = l.filter(isPool);
    return x.length ? Math.max(...x.map(mEnd)) : 0;
  };
  const endA = l => (l.length ? Math.max(...l.map(mEnd)) : 0);
  const closeT = lastClosing(ev);
  const key = m => [m.home, m.away, m.hs, m.as, m.label].join('|');
  const was = new Map(mine0.filter(m => !stays(m)).map(m => [key(m), m]));
  return {
    placed,
    pools,
    plan,
    begun,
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
    nWas: mine0.filter(m => !stays(m)).length
  };
}

function relayApply(ev, d) {
  return keepRules(ev, () => {
    const p = relayPlan(ev, d);
    if (!p) return null;
    const stays = relayKeeps(ev, d);
    S.matches = S.matches.filter(m => !(m.ev === ev.id && m.div === d.id && !stays(m))).concat(p.placed);
    if (p.pools) {
      d.pools = p.pools;
      if (p.plan) d.plan = p.plan;
    }
    /* a free team of another category referees what the category cannot (18.41) */
    fillMissingRefs(ev);
    ev.schedStale = false;
    ev.poStale = false;
    markBuilt(ev);
    return p;
  });
}

/* A match to come takes the length its settings give now: a pool's own length (none when it is the tournament's time slot), a
   playoff round's own. */
function newLength(ev, d, m) {
  if (m.stage !== 'pool') {
    m.dur = roundMin(d, rKey(m.stage, m.label));
    return;
  }
  const p = d.pools.find(q => q.id === m.pool);
  const L = p ? poolLen(ev, d, p) : slotMin(ev);
  if (L !== slotMin(ev)) m.dur = L;
  else delete m.dur;
}

/* Can a match to come keep its court and time with the new settings? Its court exists and is open for its whole new length (a court's
   own hours, the pauses, the closing time: courtFit), the start times and the matches it waits for allow it, nothing it waits for
   moves, its court and its teams are free (busyBook: the matches kept so far) and no team plays one match too many in a row. moved:
   the ids, categories and Swiss rounds of the matches already sent to be placed again. */
function stillWorks(ev, m, book, D, moved) {
  const d = ev.divs.find(x => x.id === m.div);
  const NAd = (netAllow(ev) || {})[m.div];
  const s = m.start;
  const e = mEnd(m);
  const n = courtNo(m.court, 0);
  if (!d || n < 1 || (NAd && !NAd.has(n - 1)) || courtFit(ev, n - 1, s, e - s) !== s) return false;
  if (startFloor(ev, m, s) > s || waitsUntil(ev, m, D) > s) return false;
  if (feeders(m).some(id => moved.ids.has(id)) || (m.stage !== 'pool' && moved.pools.has(m.div))) return false;
  if (m.swiss > 1 && moved.swiss.has(swissKey(m, m.swiss - 1))) return false;
  if (book.busyUntil(m.court, [m.home, m.away], s, e)) return false;
  return m.stage !== 'pool' || ![m.home, m.away].some(t => book.rowAfter(t, s, e));
}

/* Rayan, 10 Dec. (« si le tournoi a déjà commencé, il faut modifier le moins possible »): a change on the Courts page (a length, the
   hours, the courts, a pause) once the tournament has started. Played matches, matches under way and matches whose time has passed
   stay. Each match to come takes its new length and keeps its court and time while they still work with the new settings
   (stillWorks); only the others are placed again in the free court time (placeFree). When a day then ends later than before, the
   whole schedule to come is also tried shifted, and kept when the tournament ends earlier, or at the same time with days that end
   earlier. Returns the plan without changing anything. */
function adjustPlan(ev) {
  const all = S.matches.filter(m => m.ev === ev.id);
  const frozen = all.filter(settled);
  const toCome = all.filter(m => !settled(m)).sort((a, b) => a.start - b.start);
  if (!toCome.length) return null;
  const ends = l => Math.max(...l.map(mEnd));
  const endWas = ends(all);
  /* how long each day lasts: with the finals on day 2, day 1 alone ended later and the last end did not show it (18.157) */
  const daysOf = l =>
    Array.from({ length: ev.days }, (_, i) =>
      Math.max(0, ...l.filter(m => schedDay(ev, m.start) === i).map(m => mEnd(m) - dayOpens(ev, i)))
    );
  const sum = l => daysOf(l).reduce((a, x) => a + x, 0);
  const fresh = () => {
    const l = JSON.parse(JSON.stringify(toCome));
    l.forEach(m => {
      const d = ev.divs.find(x => x.id === m.div);
      if (d) newLength(ev, d, m);
    });
    return l;
  };
  let list = adjustKeep(ev, frozen, fresh());
  const dayWas = daysOf(all);
  if (daysOf(frozen.concat(list)).some((x, i) => x > dayWas[i])) {
    const kept = frozen.concat(list);
    const shifted = adjustShift(ev, frozen, fresh());
    const all2 = frozen.concat(shifted);
    const gain = ends(kept) - ends(all2) || sum(kept) - sum(all2);
    if (gain > 0 && schedViolations(ev, all2).length <= schedViolations(ev, kept).length) list = shifted;
  }
  const at = m => m.start + '|' + m.court + '|' + mLen(m);
  const was = new Map(toCome.map(m => [m.id, at(m)]));
  const changed = list.filter(m => was.get(m.id) !== at(m));
  return {
    at: Date.now(),
    list,
    n: list.length,
    moved: changed.length,
    frozen: frozen.length,
    end: ends(frozen.concat(list)),
    endWas,
    closeT: lastClosing(ev),
    divs: [...new Set(changed.map(m => m.div))]
  };
}

/* First way to adjust: each match to come keeps its court and time while they still work, the others are placed around them. */
function adjustKeep(ev, frozen, todo) {
  const book = busyBook(ev, frozen);
  const D = endsOf(frozen);
  const kept = frozen.slice();
  const moved = { ids: new Set(), pools: new Set(), swiss: new Set() };
  for (const m of todo) {
    if (stillWorks(ev, m, book, D, moved)) {
      if (m.ref && !book.teamFree(m.ref, m.start, mEnd(m))) m.ref = null; /* fillMissingRefs gives it another */
      kept.push(m);
      book.add(m);
      noteEnd(D, m);
      continue;
    }
    moved.ids.add(m.id);
    if (m.stage === 'pool') moved.pools.add(m.div);
    if (m.swiss) moved.swiss.add(swissKey(m, m.swiss));
  }
  const placed = [];
  ev.divs.forEach(d => {
    const mine = todo.filter(m => m.div === d.id && moved.ids.has(m.id));
    if (!mine.length) return;
    placeFree(ev, d, mine, kept.concat(placed));
    placed.push(...mine);
  });
  return todo;
}

/* Second way (18.157), tried when the first one ends a day later than before: every match to come, in the order of the schedule (todo
   comes by time), starts as soon as it can but never before its time. With longer matches, one round out of two « still works » where
   it was and the rounds between them went to the end of the day: 10 minutes more per match ended a day of 18:00 at 20:40, 18:40 this
   way. */
function adjustShift(ev, frozen, todo) {
  const done = frozen.slice();
  todo.forEach(m => {
    const d = ev.divs.find(x => x.id === m.div);
    if (d) placeFree(ev, d, [m], done, { from: m.start });
    done.push(m);
  });
  return todo;
}

/* p: the plan the organizer saw; worked out again when a match it placed has started or been played since (18.81) */
function adjustApply(ev, p) {
  const cur = id => S.matches.find(m => m.id === id);
  const stale = q => {
    const m = cur(q.id);
    return !m || settled(m);
  };
  if (!p || p.list.some(stale)) p = adjustPlan(ev);
  if (!p) {
    ev.schedStale = false;
    markBuilt(ev);
    return null;
  }
  return keepRules(ev, () => {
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
    markBuilt(ev);
    return p;
  });
}

/* Can team P play match m (in place of the absent team) without being in two places or playing one match too many in a row (Rayan,
   13 Dec. 2026: the team that replaces an absent one never breaks max in a row), nor before its own start time? skip: a match of P that
   goes away. Its referee duties at that time are given to others (fillMissingRefs). 18.153: one match too many is counted from the
   ideal (idealInRow), whatever the organizer allows: a third match in a row is only for a day that would end after closing time
   (Rayan, 26 Dec. 2026), and a stand-in never changes when the day ends. */
function canStandIn(ev, P, m, skip) {
  const book = busyBook(
    ev,
    S.matches.filter(x => x.ev === ev.id && x !== skip && x !== m),
    idealInRow(ev)
  );
  const s = m.start;
  const e = mEnd(m);
  const as = Object.assign({}, m, { home: P, away: null });
  return !book.playsDuring(P, s, e) && !book.rowAfter(P, s, e) && startFloor(ev, as, s) === s;
}

/* Team P takes the place of the absent team X in match m: its referee duties that overlap the match are given up. */
function standIn(ev, m, X, P) {
  if (m.home === X) m.home = P;
  else m.away = P;
  if (m.ref === P) m.ref = null;
  S.matches.forEach(y => {
    if (y.ev === ev.id && y !== m && y.ref === P && !played(y) && overlap(y, m)) y.ref = null;
  });
  m.log.push({ at: Date.now(), who: S.me, k: '{0} replaces {1} (absent)', a: [tName(P), tName(X)] });
}

/* For each pool match the absent team X had, in order of time, who plays instead (see absentTeam). Returns the changes; the matches
   cancelled are taken out of S.matches. */
function standIns(ev, div, X) {
  const all = () => S.matches.filter(m => m.ev === ev.id);
  const changes = [];
  const pool = div.pools.find(p => p.teams.includes(X));
  const mates = pool ? pool.teams.filter(t => t !== X) : [];
  const met = (a, b) => all().some(m => m.stage === 'pool' && ((m.home === a && m.away === b) || (m.home === b && m.away === a)));
  const sameDay = (m, t) => midnight(m.start) === midnight(t);
  const present = (t, t0, skip) => all().some(m => m !== skip && sameDay(m, t0) && m.start <= t0 && [m.home, m.away, m.ref].includes(t));
  const played1 = (t, t0) => all().some(m => sameDay(m, t0) && m.start < t0 && (m.home === t || m.away === t));
  const games = t => all().filter(m => m.stage === 'pool' && (m.home === t || m.away === t)).length;
  const other = (m, t) => (m.home === t ? m.away : m.home);
  const U = all()
    .filter(m => m.stage === 'pool' && !played(m) && (m.home === X || m.away === X))
    .sort((a, b) => a.start - b.start);
  const gone = new Set();
  const open = y => !gone.has(y.id) && !changes.some(c => c.m === y);
  for (const m of U) {
    if (!open(m)) continue;
    const O = other(m, X);
    const later = U.filter(y => y !== m && open(y) && y.start > m.start && other(y, X) !== O && !met(O, other(y, X)));
    // 1. merge with a later match of the absent team: its opponent, already at the gym, plays now
    const merge = later.find(y => canStandIn(ev, other(y, X), m, y) && present(other(y, X), m.start, y));
    if (merge) {
      standIn(ev, m, X, other(merge, X));
      changes.push({ m, P: other(merge, X), how: 'merge' }, { m: merge, cancel: true, moved: other(merge, X) });
      gone.add(merge.id);
      continue;
    }
    // 1b. (18.38) the same merge at the later time: this opponent joins the later match in place of the absent team and this match is
    //     dropped. Tried before lending a third team: that gave it one match more than everyone else (5 against 4 in a pool of 9).
    const mergeB = later.find(y => canStandIn(ev, O, y, m));
    if (mergeB) {
      standIn(ev, mergeB, X, O);
      changes.push({ m: mergeB, P: O, how: 'merge' }, { m, cancel: true, moved: O });
      gone.add(m.id);
      continue;
    }
    // 2. a team of the pool that already played that day / 3. the team refereeing at that time
    const free = mates.filter(P => P !== O && !met(O, P) && canStandIn(ev, P, m));
    const morning = free.filter(P => played1(P, m.start)).sort((a, b) => games(a) - games(b));
    const refNow = free.find(P => all().some(y => y.ref === P && overlap(y, m)));
    const P = morning[0] || refNow;
    if (P) {
      standIn(ev, m, X, P);
      changes.push({ m, P, how: morning[0] ? 'morning' : 'ref' });
      continue;
    }
    gone.add(m.id);
    changes.push({ m, cancel: true, lost: O });
  }
  S.matches = S.matches.filter(m => !gone.has(m.id));
  return changes;
}

/* The playoffs of a category when a team left: redrawn from its seeds when none of their matches is played yet, each round at its
   own length (roundMin), placed by placeFree from the time the old brackets started, on their courts first. 'kept' otherwise. */
function redrawBrackets(ev, div) {
  const br = S.matches.filter(m => m.ev === ev.id && m.div === div.id && m.stage !== 'pool');
  if (!br.length || br.some(played)) return 'kept';
  const old = br.slice().sort((a, b) => a.start - b.start || courtNo(a.court) - courtNo(b.court));
  S.matches = S.matches.filter(m => !br.includes(m));
  const q = bracketsOf(ev, div);
  q.forEach((m, i) => {
    m.dur = roundMin(div, rKey(m.stage, m.label));
    m.start = old[0].start;
    m.court = (old[i] || old[0]).court;
  });
  placeFree(
    ev,
    div,
    q,
    S.matches.filter(m => m.ev === ev.id),
    { from: old[0].start }
  );
  S.matches.push(...q);
  return 'redrawn';
}

/* 18.147, a team that arrives later (team.notBefore, set on the Teams page) once the schedule exists: as few matches as possible
   move, instead of a whole new schedule (Rayan, « si le tournoi a déjà commencé, il faut modifier le moins possible »).
   A duty it can no longer referee goes to another team (fillMissingRefs). Each match it plays too early trades its time and court
   with a later match of the same length and the same phase, its own category and court first; a trade is kept only when the
   schedule then breaks fewer hard rules; a match still too early takes the first free court time after the team's arrival
   (placeFree). Returns { moved, refs } when the team has nothing left before its time and the day does not end later past
   closing time, else null and
   nothing changes: the page then asks for a new schedule, as before. Played matches, matches under way and past ones stay. */
function lateRepair(ev, t) {
  const T0 = (S.teams || {})[t];
  if (!T0 || !T0.notBefore) return null;
  const L = {
    ev,
    t,
    nb: T0.notBefore,
    moved: new Set(),
    mine: () => S.matches.filter(m => m.ev === ev.id),
    free: m => !settled(m)
  };
  L.early = (m, ref) => L.free(m) && hm(m.start) < L.nb && (ref ? m.ref === t : m.home === t || m.away === t);
  const endOf = () => Math.max(...L.mine().map(mEnd));
  const end0 = endOf();
  const out = keepRules(ev, () => {
    let refs = 0;
    if (T0.lateRefs)
      L.mine()
        .filter(m => L.early(m, true))
        .forEach(m => {
          m.ref = m.refSpec = null;
          refs++;
        });
    if (refs) fillMissingRefs(ev);
    L.mine()
      .filter(m => L.early(m))
      .sort((a, b) => b.start - a.start)
      .forEach(m => lateTrade(L, m));
    lateReplace(L);
    /* a duty that no longer holds after the moves (its team now plays then) goes to another team */
    fillMissingRefs(ev);
    if (L.mine().some(m => L.early(m) || (T0.lateRefs && L.early(m, true)))) return null;
    /* never a day that ends later past closing time because of it (Rayan: « Jamais après fermeture »): a new schedule instead */
    if (endOf() > Math.max(end0, lastClosing(ev))) return null;
    return { moved: L.moved.size, refs };
  });
  return out && !out.refused ? out : null;
}

/* lateRepair, step 1: match m of the late team trades its time and court with a later match, its own category and court first, when
   the schedule then breaks fewer hard rules. Their referees stay with the time: the two matches get theirs again (fillMissingRefs). */
function lateTrade(L, m) {
  const broken = () => schedViolations(L.ev, L.mine()).length;
  const near = x => (x.div === m.div ? 0 : 2) + (x.court === m.court ? 0 : 1);
  const swaps = L.mine()
    .filter(x => L.free(x) && x !== m && x.start > m.start && x.stage === m.stage && mLen(x) === mLen(m))
    .filter(x => ![x.home, x.away].includes(L.t) && hm(x.start) >= L.nb)
    .sort((a, b) => near(a) - near(b) || a.start - b.start);
  for (const x of swaps) {
    const was = broken();
    const refs0 = L.mine().map(y => [y, y.ref, y.refSpec]);
    [m.start, x.start, m.court, x.court] = [x.start, m.start, x.court, m.court];
    [m, x].forEach(y => (y.ref = y.refSpec = null));
    fillMissingRefs(L.ev);
    if (broken() < was) {
      L.moved.add(m.id).add(x.id);
      return;
    }
    [m.start, x.start, m.court, x.court] = [x.start, m.start, x.court, m.court];
    refs0.forEach(([y, r, rs]) => Object.assign(y, { ref: r, refSpec: rs }));
  }
}

/* lateRepair, step 2: a match no trade could fix takes the first free court time after the team's arrival (placeFree), the others
   staying; then its category's playoff matches that now start before its pools end, and those they feed, follow. */
function lateReplace(L) {
  const left = L.mine().filter(m => L.early(m));
  L.ev.divs.forEach(d => {
    const l = left.filter(m => m.div === d.id);
    if (!l.length) return;
    placeFree(
      L.ev,
      d,
      l,
      L.mine().filter(m => !left.includes(m))
    );
    l.forEach(m => L.moved.add(m.id));
    const poolEnd = Math.max(
      ...L.mine()
        .filter(m => m.div === d.id && m.stage === 'pool')
        .map(mEnd)
    );
    const po = [];
    L.mine()
      .filter(m => m.div === d.id && m.stage !== 'pool' && L.free(m))
      .sort((a, b) => a.start - b.start)
      .forEach(m => {
        if (m.start < poolEnd || feeders(m).some(id => po.some(x => x.id === id))) po.push(m);
      });
    if (!po.length) return;
    placeFree(
      L.ev,
      d,
      po,
      L.mine().filter(m => !po.includes(m))
    );
    po.forEach(m => L.moved.add(m.id));
  });
}

/* A team does not show up: remove it and fix the schedule with as few changes as possible (dropTeam), under the safety net of the
   tools (keepRules: the number of pool matches of its pool changes on purpose). */
function absentTeam(ev, div, X) {
  return keepRules(ev, () => dropTeam(ev, div, X), ABSENT_CHANGES);
}

/* The rules about how many matches a pool and a bracket have: a team that leaves changes them on purpose. */
const ABSENT_CHANGES = ['POOL_COUNT', 'POOL_EXTRA', 'POOL_MISSING', 'BRACKET'];

/* Every remaining team keeps its times (so the teams that start the morning still start it); only opponents change.
   For each match the absent team had, its opponent gets, in order of preference:
   1. another opponent of the absent team who is already at the gym by then (their two matches merge into one: no one loses a game);
   2. a team of the same pool that already played that day (present, and it gets one extra game);
   3. the team that was refereeing at that time (it was planned to be there);
   never a team that would then be in two places or play one match too many in a row (canStandIn); otherwise the match is cancelled.
   Its playoff matches already set are forfeits (markForfeit), its referee duties go to others, an unplayed bracket is redrawn. */
function dropTeam(ev, div, X) {
  const all = () => S.matches.filter(m => m.ev === ev.id);
  const pool = div.pools.find(p => p.teams.includes(X));
  const changes = standIns(ev, div, X);
  const hisRefs = all().filter(m => m.ref === X && !played(m));
  const wasDouble = new Set(
    all()
      .filter(m => m.refDouble)
      .map(m => m.id)
  );
  hisRefs.forEach(m => {
    m.ref = null;
    m.refSpec = null;
  });
  all()
    .filter(m => m.stage !== 'pool' && !played(m) && (m.home === X || m.away === X) && m.home && m.away)
    .forEach(m => {
      markForfeit(m, X);
      changes.push({ m, forfeit: true });
    });
  leaveCategory(div, pool, X);
  const bracket = redrawBrackets(ev, div);
  fillMissingRefs(ev);
  ev.schedSig = sig(ev);
  ev.schedStale = false;
  markBuilt(ev);
  const noRef = hisRefs.filter(m => S.matches.includes(m) && noRefM(m)); /* its referee duties that no free team could take */
  /* covered, but by a team that already referees another court at that time, which it did not do before; with « each team takes 2
     courts » that is how the organizer wants it (18.157: every normal pair of courts was listed under « No free team ») */
  const doubled = refPair(ev) ? [] : all().filter(m => !played(m) && m.ref && m.refDouble && !wasDouble.has(m.id));
  return {
    changes,
    bracket,
    refsMoved: hisRefs.length - noRef.length,
    noRef,
    doubled,
    moved: hisRefs.filter(m => S.matches.includes(m) && m.ref)
  };
}

/* The team leaves the category (its played results no longer count in the standings), its pool, and its pool's typed order. */
function leaveCategory(div, pool, X) {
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
  const run = () =>
    simulate({ ev, deep: true, keep: out => apply && out }, () => {
      let out = null;
      dropTeam(ev, div, X);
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
  return apply ? keepRules(ev, run, ABSENT_CHANGES) : run();
}

/* « Rebuild the playoffs »: the pool matches stay as they are; the playoffs are placed as the build places them, from those pool matches
   (placePlayoffs reads nothing else that a build left), then named their referees on the pool duties as they stand, as the build does
   once the pool referees are named: the same tournament gives the same playoffs as a whole build. A pool referee that can no longer
   referee (a team that may play a playoff match placed again at that time) is named again by the same assigner, like
   « complete the referees »; after a build there is none, so nothing else moves. */
function rebuildPlayoffs(ev) {
  syncDays(ev);
  const poolMs = S.matches.filter(m => m.ev === ev.id && m.stage === 'pool');
  S.matches = S.matches.filter(m => !(m.ev === ev.id && m.stage !== 'pool'));
  const divs = ev.divs.filter(d => d.teams.length >= 2);
  const po = placePlayoffs(ev, divs, poolMs);
  S.matches.push(...po);
  const all = poolMs.concat(po);
  const F = refFacts(ev, all);
  const lost = poolMs.filter(m => !played(m) && !refHolds(F, m));
  lost.forEach(m => (m.ref = m.refSpec = null));
  assignRefs(ev, all, po.concat(lost), false);
  ev.poStale = false;
  ev.poSet = poSet(ev);
  ev.schedSig = sig(ev);
}

/* Which pair of a Swiss round plays in which of its slots: each slot a pair whose two teams are free then and do not play one match too
   many in a row (busyBook: the hard rules of the ledger). The pairs of one round share no team, so whether a pair fits a slot does not
   depend on the other slots: a matching, slot by slot, each taking the first pair that fits and moving an earlier slot to another pair
   when none is left (the first slot taking the first pair that fits could leave a later slot with none: a team 2 in a row, max 1).
   A slot no pair fits takes a pair left over. 18.153: « too many in a row » is counted from the ideal first (idealInRow); only when
   a pair then fits no slot, and the organizer allows more, from his maximum (the slots of a build's last resort need it). */
function pairsToSlots(ev, slots, pairs) {
  const rested = slotsOfPairs(ev, slots, pairs, idealInRow(ev));
  const slotOf = rested.includes(-1) && thirdsAllowed(ev) ? slotsOfPairs(ev, slots, pairs, maxPlay(ev)) : rested;
  const left = pairs.filter((_, j) => slotOf[j] < 0);
  return slots.map((_, i) => {
    const j = slotOf.indexOf(i);
    return j >= 0 ? pairs[j] : left.shift() || null;
  });
}

/* pairsToSlots: the slot of each pair (-1: none fits), a team playing at most inRow pool matches in a row. */
function slotsOfPairs(ev, slots, pairs, inRow) {
  const book = busyBook(
    ev,
    S.matches.filter(m => m.ev === ev.id && !slots.includes(m)),
    inRow
  );
  const fits = slots.map(m => pairs.map(pr => pr.every(t => book.teamFree(t, m.start, mEnd(m)) && !book.rowAfter(t, m.start, mEnd(m)))));
  const slotOf = pairs.map(() => -1);
  const take = (i, seen) =>
    pairs.some((_, j) => {
      if (!fits[i][j] || seen.has(j)) return false;
      seen.add(j);
      if (slotOf[j] >= 0 && !take(slotOf[j], seen)) return false;
      slotOf[j] = i;
      return true;
    });
  slots.forEach((_, i) => take(i, new Set()));
  return slotOf;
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
            const pick = pairsToSlots(ev, slotsOrd, pairs);
            slotsOrd.forEach((m, i) => {
              const pr = pick[i];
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
