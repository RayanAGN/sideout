/* Sideout · js/sched/objective.js
   Layer 5: which of two schedules is better. The one place where the priorities are written.

   For:      measuring a schedule and saying which of two is better, in ONE order of priorities, for every choice the generator
             makes: two whole schedules (build.js), two ways to place the playoffs or one bracket (place-playoffs.js), two pool
             layouts whose playoffs do not exist yet (the quick ranking of build.js), a later start (report.js).
   Offers:   objCmp (the one comparison: two vectors, the first term that differs decides); what makes a vector: objective (a whole
             schedule, with the measures the organizer is shown), objPlaced (a schedule whose referees are not named yet: the tries
             of the playoff placer), objVec (from the measures a caller has: one bracket being placed), quickScore (a pool layout,
             its playoffs estimated: the one cheap pre-filter of a build); objTerm (one term of a vector, by name) and OBJ_MAIN
             (how many terms are priorities, the last one being tie-breakers); the measures the pages read too: courtChanges,
             breakRuns; OBJ_KEYS (the order of the terms: build.js finds the end term in it); STRAY_MAX_MIN (build.js: the most a
             grouped schedule may cost before closing time),
             refShort (the matches of a pool layout that cannot have a referee).
   Inside:   NET_FEW and netMinutes (what « Limit net changes » is worth in time), STRAY, STRAY_MAX_MIN,
             strayMatches and strayMinutes (what a pool match away from its category's courts is worth in time),
             MINOR (the small weights inside the last term), whenMeasures and whereMeasures (the times and the courts of a
             schedule), layoutMinor, poEstimate, idleCourts, poolBreaks, gridThirds (the third matches in a row of a pool
             layout).
   Uses:     contract.js (consSeats, idealInRow, inRowAim, mainSeats, maxBreak, netMode, prefOf, refCap, refCover, refWide, slotMin),
             brackets-model.js (bracketShape, roundKey, roundMin), calendar.js (courtName, courtNo, dayOpens, evCourts, GRID_SLOTS,
             lastClosing, mEnd, netOf, slotCourts, startSlot), ledger.js (inRowSlots, netOut, overHours, schedViolations,
             thirdsInRow), utils.js (MIN), model.js (dayIndex, S, schedDay).
   Does not: place, move or build anything, and holds no option: one order for every tournament (Rayan, 15 Dec. 2026). */

/* THE ORDER (Rayan, 13 Dec. 2026). A schedule is a vector of these terms, lower is better, compared term by term (objCmp):
     hard     hard rules broken (ledger.js), and matches off their net's courts with « Never change nets »;
     lateMin  minutes the last day ends after its closing time;
     thirds   pool matches that are a team's third match in a row or more, with « Allow 3 matches in a row » (18.153, Rayan,
              26 Dec. 2026: « ça ne devrait JAMAIS ARRIVER »): a last resort, kept only when the day would otherwise end more
              minutes after closing time; never to end earlier inside the hours, and never for the number of matches after
              closing (the review of 18.153: placed after lateN, 4 of them bought 2 late matches instead of 3 with the same 60
              minutes after closing). Always 0 while the box is unchecked (thirdsInRow);
     lateN    matches after hours: only looked at when the minutes and the third matches in a row are equal (never a reason to
              end later);
     end      when the day ends. With « Limit net changes », each net height change on a court counts as NET_FEW time slots more
              (below), and each pool match played away from its category's block of courts as STRAY of a slot (18.127): the one place
              where measures share a term, because both were chosen as an amount of time;
     finMax   each category's final as early as possible: the latest of them,
     finSum   then all of them together;
     pref     matches off the courts their category asked for (Chris: « courts 1 to 5 for the men »): left only when the day or a
              final would end later;
     noRef    matches without a referee (a match never waits for one: ending sooner comes first);
     catChg   court changes: of the categories on a court (18.58, Rayan: « favorise TOUT LE TEMPS de garder les catégories sur les
              mêmes terrains »),
     teamChg  then of the teams (two duties in a row of a team on the same day, playing or refereeing, on two courts). The owner's
              order says « fewer court changes » and does not say which of the two counts first: the categories do, because that is
              the one he asked for in his own words and the only one the former score counted;
     net      then of the net height, with « Limit net changes » or « Never change nets » (off: a tie-breaker only, in minor);
     breaks   long breaks: a team that waits more rounds in a row than the tournament's maximum, refereeing included (Chris);
     minor    tie-breakers, added up with the small weights of MINOR.
   Times are minutes after the first day opens. */
const OBJ_KEYS = [
  'hard',
  'lateMin',
  'thirds',
  'lateN',
  'end',
  'finMax',
  'finSum',
  'pref',
  'noRef',
  'catChg',
  'teamChg',
  'net',
  'breaks',
  'minor'
];

/* « Limit net changes » ('few', 18.59, Rayan; 15 Dec. 2026: the setting keeps the strength it had). A net height change on a court is
   worth this many time slots of the day: a schedule with one more is kept only when the day then ends more than that sooner, and
   never to end after closing time. One and a half is what it weighed in the former score (150 points against 100 for a round);
   the reason for that number was not recorded. */
const NET_FEW = 1.5;

/* The minutes the net changes of a schedule are worth (netChg: how many), with « Limit net changes »; 0 with any other setting. */
const netMinutes = (ev, netChg) => (netMode(ev) === 'few' ? netChg * NET_FEW * slotMin(ev) : 0);

/* 18.127 (Rayan, 19 Dec. 2026, on Chris's 51 teams: of a grid ending at 19:30 where 4 pool matches of the men are played away from
   their block of courts, and one ending at 19:45 with each category on its own block, he chose the clean one, the earlier one
   being shown as an option). A stray match (strayMatches) is worth this much of a time slot in the end of the day: he accepted 15
   minutes for 4 of them on 45-minute slots, so the weight is at least 1/12; 1/8 was chosen to keep a margin, not measured
   further. A clean schedule is never kept to end after closing time (lateMin comes first); the earlier one stays an option
   (otherOptions, build.js). Playoffs are not counted: their placer keeps them on the category's courts (place-playoffs.js). */
const STRAY = 1 / 8;

/* A category's block: as many courts as it needs for its pool matches over the rounds its pools span (its matches divided by
   those rounds, rounded up); its block is the courts where it plays most. Its pool matches anywhere else are strays (Chris's
   grids: none; « C'est tout croche » on a grid with categories mixed). The strays of every category, added up. list: pool
   matches or placed cells; divOf, courtOf, roundOf: read them. */
function strayMatches(list, divOf, courtOf, roundOf) {
  const by = {};
  list.forEach(x => (by[divOf(x)] = by[divOf(x)] || []).push(x));
  return Object.values(by).reduce((n, l) => {
    const k = Math.ceil(l.length / new Set(l.map(roundOf)).size);
    const per = {};
    l.forEach(x => (per[courtOf(x)] = (per[courtOf(x)] || 0) + 1));
    const block = Object.values(per)
      .sort((a, b) => b - a)
      .slice(0, k)
      .reduce((a, x) => a + x, 0);
    return n + l.length - block;
  }, 0);
}

/* At most this many minutes for all the stray matches of a schedule: a clean schedule is never kept to end more than 30 minutes
   after one with strays (Rayan, 19 Dec. 2026: « Garde 30 min »; the bench of 417 tournaments without a bound kept clean
   schedules up to an hour later). The faster one stays an option. */
const STRAY_MAX_MIN = 30;

/* The minutes the stray matches are worth in the end of the day (n: strayMatches). */
const strayMinutes = (ev, n) => Math.min(n * STRAY * slotMin(ev), STRAY_MAX_MIN);

/* How many terms are priorities: all but the tie-breakers. A later start is only suggested for a gain among these (report.js). */
const OBJ_MAIN = OBJ_KEYS.length - 1;

/* A vector from the measures a caller has, by name; a measure it does not have counts 0 on both sides of a comparison. netMin: the
   minutes its net changes are worth (netMinutes), which count with the end of the day. */
const objVec = o => OBJ_KEYS.map(k => (o[k] || 0) + (k === 'end' ? (o.netMin || 0) + (o.strayMin || 0) : 0));

/* One term of a vector, by its name. */
const objTerm = (v, key) => v[OBJ_KEYS.indexOf(key)];

/* THE comparison of two vectors of the same tournament: negative when a is better. n: only the first n terms. */
const objCmp = (a, b, n = a.length) => {
  for (let i = 0; i < n; i++) if (a[i] !== b[i]) return a[i] - b[i];
  return 0;
};

/* The tie-breakers of the last term, in points. The numbers are those these measures had in the former score, where together
   they never weighed a round; the reason for each was not recorded.
     net       a net height change on a court, without « Limit net changes »;
     outRef    a pool match refereed by a team from outside its pool (Chris: the referee comes from the pool);
     uneven    in a category, the most pool matches refereed by a team minus the fewest (Chris: duties shared equally);
     idle      a court left empty in the morning while a category has started (Chris, 17.8: « use every court in the morning »);
     wait      a category that waits before its first match;
     seqInv    two matches of a pool played in the opposite order of the pool's sequence (18.24, Chris's match orders);
     bigEarly  a big match of a pool played before the rest of the pool is over (the same). */
const MINOR = { net: 10, outRef: 3, uneven: 2, idle: 5, wait: 10, seqInv: 0.5, bigEarly: 10 };

/* where a court goes from one category to another during a day (pools and playoffs), whether the net height changes with it, and
   whether it goes into a playoff match (po);
   list: a candidate schedule not yet in S.matches. The one definition, read by the report and by the judge. */
function courtChanges(ev, list) {
  const seq = {};
  const out = [];
  const net = {};
  ev.divs.forEach(d => {
    net[d.id] = netOf(d);
  });
  /* after midnight on the last day: still that day (as the score counts it) */
  (list || S.matches.filter(m => m.ev === ev.id))
    .slice()
    .sort((a, b) => a.start - b.start)
    .forEach(m => {
      const k = schedDay(ev, m.start) + ':' + m.court;
      (seq[k] = seq[k] || []).push(m);
    });
  Object.values(seq).forEach(l => {
    for (let i = 1; i < l.length; i++)
      if (l[i].div !== l[i - 1].div)
        out.push({
          court: l[i].court,
          from: l[i - 1].div,
          to: l[i].div,
          at: l[i].start,
          net: net[l[i].div] !== net[l[i - 1].div],
          po: l[i].stage !== 'pool' /* 18.142: into a playoff match (the courts are set again for the playoffs) */
        });
  });
  return out.sort((a, b) => a.at - b.at || a.court.localeCompare(b.court, undefined, { numeric: true }));
}

/* Chris: warn when a team has 3 time slots in a row without playing between two of its matches — refereeing counts as a break
   (2 breaks + 1 refereeing, or 2 refereeing + 1 break). Returns one entry per run, with the matches to circle in red.
   list: a candidate schedule not yet in S.matches; over: the run that counts, one more than the tournament's longest break allowed
   (rules.maxBreak: 2 unless the tournament holds another number, so 3 in a row, as Chris asked) */
function breakRuns(ev, list, over = maxBreak(ev) + 1) {
  const all = (list || S.matches).filter(m => m.ev === ev.id && m.home && m.away && m.stage === 'pool'),
    out = []; /* pool play: playoff rounds have their own lengths */
  [...new Set(all.map(m => dayIndex(ev, m.start)))].forEach(day => {
    const ms = all.filter(m => dayIndex(ev, m.start) === day),
      times = [...new Set(ms.map(m => m.start))].sort((a, b) => a - b);
    [...new Set(ms.flatMap(m => [m.home, m.away]))].forEach(t => {
      const plays = times.map(x => ms.some(m => m.start === x && (m.home === t || m.away === t)));
      const first = plays.indexOf(true),
        last = plays.lastIndexOf(true);
      let run = 0;
      for (let i = first + 1; i <= last; i++) {
        if (!plays[i]) {
          run++;
          continue;
        }
        if (run >= over) {
          const gap = times.slice(i - run, i),
            refs = ms.filter(m => m.ref === t && gap.includes(m.start));
          const before = ms.find(m => m.start === times[i - run - 1] && (m.home === t || m.away === t)),
            after = ms.find(m => m.start === times[i] && (m.home === t || m.away === t));
          out.push({
            t,
            day,
            from: gap[0],
            to: gap[gap.length - 1],
            run,
            refs: refs.length,
            mids: [before, ...refs, after].filter(Boolean).map(m => m.id)
          });
        }
        run = 0;
      }
    });
  });
  return out;
}

/* 17.8 (Chris: "use every court in the morning"): court-slots left empty at the start of the day while a court is open and a division has
   already started. */
function idleCourts(placed, slots, divs) {
  const day0 = slots.filter(x => x.day === 0);
  const first = {};
  placed.forEach(x => {
    if (slots[x.s].day === 0 && (first[x.c] === undefined || x.s < first[x.c])) first[x.c] = x.s;
  });
  const st = Math.min(...divs.map(d => startSlot(slots, d)));
  let n = 0;
  const end = Math.max(0, ...placed.map(x => x.s));
  day0.forEach((sl, s) => {
    if (s < st || s > end) return;
    sl.avail.forEach(c => {
      if (first[c] === undefined ? s <= end : s < first[c]) n++;
    });
  });
  return n;
}

/* in a pool layout, each round a team waits beyond the longest break allowed (over: one more than it), between two of its matches */
function poolBreaks(placed, slots, over) {
  const P = {};
  placed.forEach(x => [x.h, x.a].forEach(t => (P[t] = P[t] || []).push(x.s)));
  let n = 0;
  Object.values(P).forEach(l => {
    l.sort((a, b) => a - b);
    for (let i = 1; i < l.length; i++) {
      const g = l[i] - l[i - 1] - 1;
      if (slots[l[i]].day === slots[l[i - 1]].day && g >= over) n += g - over + 1;
    }
  });
  return n;
}

/* The matches of a pool layout that cannot have a referee: in a round, the teams of a category left free referee what they can
   (refCover, contract.js). wide: the organizer lets the referees come from the other categories, so the teams of the whole
   tournament are counted together. */
function refShort(placed, divs, cap, wide) {
  const n = {};
  const size = {};
  const group = id => (wide ? '' : id);
  divs.forEach(d => (size[group(d.id)] = (size[group(d.id)] || 0) + d.teams.length));
  placed.forEach(x => {
    const k = group(x.div) + ':' + x.s;
    n[k] = (n[k] || 0) + 1;
  });
  let short = 0;
  Object.entries(n).forEach(([k, m]) => {
    short += Math.max(0, m - refCover(size[k.split(':')[0]], m, cap));
  });
  return short;
}

/* The cells of a pool layout that are a team's third match in a row or more, on the slot grid: the count thirdsInRow (ledger.js)
   makes on real times, as far as it can be told before the pools have them. A cell is past the ideal when the run of one of its
   teams up to its slot is (inRowSlots on the slots played so far). Only in the search that aims at more than the ideal (inRowAim:
   the last resort of build.js). The first search aims at the ideal and every pool then gets its rest on the real times
   (retimePools), so a layout is ranked there as with the box unchecked: counted there too, a day that fits got another schedule
   with the box checked than unchecked (review of 18.153: 19 teams on 7 courts, the same end, 179 court changes against 184). */
function gridThirds(ev, placed, slots) {
  const ideal = idealInRow(ev);
  if (inRowAim(ev) <= ideal) return 0;
  const at = {};
  placed.forEach(x => [x.h, x.a].forEach(t => (at[t] = at[t] || new Set()).add(x.s)));
  const upTo = (t, s) => ({ has: k => k <= s && at[t].has(k) });
  return placed.filter(x => [x.h, x.a].some(t => inRowSlots(upTo(t, x.s), x.s, slots) > ideal)).length;
}

/* Quick estimate of when each category ends: its playoff rounds placed one after the other on the courts left free,
   the categories whose pools end first served first (used to rank the layouts before building them for real). A round looks for
   free courts no further than the length of the slot grid (GRID_SLOTS, calendar.js) after the round before it. */
function poEstimate(ev, divs, slots, placed) {
  const len = slotMin(ev);
  const use = {};
  placed.forEach(x => (use[x.s] = (use[x.s] || 0) + 1));
  const free = s => (slots[s] ? slots[s].avail.length : 1) - (use[s] || 0);
  const ends = divs.map(d => {
    const l = placed.filter(x => x.div === d.id).map(x => x.s);
    return l.length ? Math.max(...l) + 1 : 0;
  });
  divs
    .map((d, i) => i)
    .sort((a, b) => ends[a] - ends[b])
    .forEach(i => {
      const d = divs[i];
      let t = ends[i];
      const main = bracketShape(Math.max(0, mainSeats(d)));
      const cons = bracketShape(Math.max(0, consSeats(d)));
      main.forEach((r, k) => {
        const rows = Math.max(1, Math.ceil(roundMin(d, roundKey(r.left)) / len));
        const m = r.m + (cons[k] ? cons[k].m : 0);
        let done = t;
        for (let j = 0; j < m; j++) {
          let s = t;
          while (s < t + GRID_SLOTS && ![...Array(rows).keys()].every(q => free(s + q) > 0)) s++;
          for (let q = 0; q < rows; q++) use[s + q] = (use[s + q] || 0) + 1;
          done = Math.max(done, s + rows);
        }
        t = done;
      });
      ends[i] = t;
    });
  return ends;
}

/* The tie-breakers only a pool layout knows (r: what a pool placer returns), in the points of MINOR: courts left empty in the
   morning, a category that waits, Chris's match orders. A whole schedule made from the layout carries them in its last term. */
function layoutMinor(r, slots, divs) {
  const seq = {};
  const all = {};
  r.placed.forEach(x => {
    if (x.sq) (seq[x.pk] = seq[x.pk] || []).push(x);
    if (x.si !== undefined) (all[x.pk] = all[x.pk] || []).push(x);
  });
  let seqInv = 0;
  Object.values(seq).forEach(l => l.forEach(a => l.forEach(b => a.s < b.s && a.si > b.si && seqInv++)));
  let bigEarly = 0;
  Object.values(all).forEach(l => {
    const last = Math.max(...l.filter(x => !x.big).map(x => x.s), -1);
    bigEarly += l.filter(x => x.big && x.s < last).length;
  });
  const idle = idleCourts(r.placed, slots, divs);
  return idle * MINOR.idle + Math.max(0, r.wait - 1) * MINOR.wait + seqInv * MINOR.seqInv + bigEarly * MINOR.bigEarly;
}

/* The vector of a pool layout before its playoffs exist (r: what a pool placer returns), written on it as r.q: the same terms in
   the same order, with what can be told so early. When each category could end is an estimate (its pools, then one round per
   playoff round on the courts left free: poEstimate), in minutes of rounds; the matches that cannot have a referee are those a
   category has too few free teams for; the breaks are counted on the pool grid. THE ONE PRE-FILTER of a build: build.js ranks
   every layout with it and makes whole schedules, judged for real by objective(), only for the best ones (a whole schedule for
   each layout would take about ten times longer). */
function quickScore(ev, divs, slots, r) {
  const len = slotMin(ev);
  const endD = poEstimate(ev, divs, slots, r.placed);
  const end = Math.max(0, ...endD);
  const seq = {};
  r.placed
    .slice()
    .sort((a, b) => a.s - b.s)
    .forEach(x => {
      const k = slots[x.s].day + ':' + x.c;
      (seq[k] = seq[k] || []).push(x.div);
    });
  const net = Object.fromEntries(divs.map(d => [d.id, netOf(d)]));
  let catChg = 0;
  let netChg = 0;
  Object.values(seq).forEach(l => {
    for (let i = 1; i < l.length; i++) {
      if (l[i] !== l[i - 1]) catChg++;
      if (net[l[i]] !== net[l[i - 1]]) netChg++;
    }
  });
  const nC = slotCourts(slots);
  const pref = divs.reduce((a, d) => {
    const pc = new Set(prefOf(d, nC));
    return a + (pc.size ? r.placed.filter(x => x.div === d.id && !pc.has(x.c)).length : 0);
  }, 0);
  const ovS = slots.findIndex(x => x.over);
  /* the stray matches: kept apart, not in r.q (build.js ranks the layouts both ways: blockFirst) */
  r.strayMin = strayMinutes(
    ev,
    strayMatches(
      r.placed,
      x => x.div,
      x => slots[x.s].day + ':' + x.c,
      x => x.s
    )
  );
  r.q = objVec({
    hard: netOut(ev, r.placed, x => x.c),
    lateMin: ovS >= 0 ? Math.max(0, end - ovS) * len : 0,
    thirds: gridThirds(ev, r.placed, slots),
    end: end * len,
    finMax: end * len,
    finSum: endD.reduce((a, x) => a + x, 0) * len,
    pref,
    noRef: refShort(r.placed, divs, refCap(ev), refWide(ev)),
    catChg,
    net: netMode(ev) ? netChg : 0,
    netMin: netMinutes(ev, netChg),
    breaks: poolBreaks(r.placed, slots, maxBreak(ev) + 1),
    minor: layoutMinor(r, slots, divs)
  });
}

/* When a schedule ends (ms: matches that all have a time): the day, each category's final (its last match when it has no final),
   the minutes past the closing time of the last day. end: the real time, for the organizer. */
function whenMeasures(ev, ms) {
  const open0 = dayOpens(ev, 0);
  const mins = t => Math.round((t - open0) / MIN);
  const close = lastClosing(ev);
  const last = {};
  let end = open0;
  ms.forEach(m => {
    const e = mEnd(m);
    if (e > end) end = e;
    const l = last[m.div] || (last[m.div] = { all: 0, main: 0, f: 0 });
    l.all = Math.max(l.all, e);
    if (m.stage === 'main') l.main = Math.max(l.main, e);
    if (m.stage === 'main' && m.label === 'F') l.f = Math.max(l.f, e);
  });
  const fin = Object.values(last).map(l => mins(l.f || l.main || l.all));
  return {
    endAt: end,
    lateMin: Math.max(0, Math.round((end - close) / MIN)),
    end: mins(end),
    finMax: Math.max(0, ...fin),
    finSum: fin.reduce((a, x) => a + x, 0)
  };
}

/* Where a schedule is played: matches off the courts their category asked for, the courts each category plays its pools on
   (strays, worth strayMin minutes; apart, the courts left out inside its block), category changes on a court, and the net height
   changes among them (netChg): a
   tie-breaker, unless the organizer limits them (« Limit net changes »: netMin, the minutes they are worth;
   « Never change nets »: a term of their own, the matches off their net's courts being a hard rule). */
function whereMeasures(ev, ms) {
  const nC = evCourts(ev);
  const pref = ev.divs.reduce((a, d) => {
    const pc = prefOf(d, nC);
    if (!pc.length) return a;
    const set = new Set(pc.map(courtName));
    return a + ms.filter(m => m.div === d.id && !set.has(m.court)).length;
  }, 0);
  const ch = courtChanges(ev, ms);
  const netCh = ch.filter(c => c.net).length;
  const strict = !!netMode(ev);
  const strays = strayMatches(
    ms.filter(m => m.stage === 'pool'),
    m => m.div,
    m => schedDay(ev, m.start) + ':' + m.court,
    m => m.start
  );
  /* 18.142: courts left out inside a category's block of pool courts on a day (Chris's grids: side by side; groupedOf) */
  const apart = ev.divs.reduce((a, d) => {
    const by = {};
    ms.forEach(m => {
      if (m.div === d.id && m.stage === 'pool') (by[schedDay(ev, m.start)] = by[schedDay(ev, m.start)] || new Set()).add(courtNo(m.court));
    });
    return a + Object.values(by).reduce((b, c) => b + Math.max(...c) - Math.min(...c) + 1 - c.size, 0);
  }, 0);
  return {
    pref,
    apart,
    catChg: ch.length,
    poolChg: ch.filter(c => !c.po).length /* 18.142: into a pool match only (groupedOf, build.js) */,
    net: strict ? netCh : 0,
    netChg: netCh,
    netMin: netMinutes(ev, netCh),
    strays,
    strayMin: strayMinutes(ev, strays),
    minor: strict ? 0 : netCh * MINOR.net
  };
}

/* The vector of a schedule whose referees are not named yet (the tries of the playoff placer, which chooses times and courts
   only). ms: the matches placed so far; open: how many are not placed (they count as hard rules broken: no match forgotten). */
const objPlaced = (ev, ms, open) => objVec(Object.assign({ hard: open }, whenMeasures(ev, ms), whereMeasures(ev, ms)));

/* A whole schedule as the judge sees it. Returns its measures by name (those of OBJ_KEYS, and for the organizer: endAt, the real
   time the day ends, and teams3, the teams with a long break), with v: the vector. more: the tie-breakers only the pool layout
   it was made from knows (layoutMinor). */
function objective(ev, ms, more = 0) {
  const o = Object.assign(whenMeasures(ev, ms), whereMeasures(ev, ms));
  const oh = overHours(ev, ms);
  o.hard = schedViolations(ev, ms).length + netOut(ev, ms, m => courtNo(m.court) - 1);
  o.lateN = oh ? oh.n : 0;
  o.thirds = thirdsInRow(ev, ms).length;
  o.noRef = ms.filter(m => !m.ref && !m.refSpec && !(m.swiss && !m.home)).length;
  const duty = {};
  ms.slice()
    .sort((a, b) => a.start - b.start)
    .forEach(m => [m.home, m.away, m.ref].forEach(t => t && (duty[t] = duty[t] || []).push(m)));
  o.teamChg = 0;
  Object.values(duty).forEach(l => {
    for (let i = 1; i < l.length; i++)
      if (l[i].court !== l[i - 1].court && schedDay(ev, l[i].start) === schedDay(ev, l[i - 1].start)) o.teamChg++;
  });
  const runs = breakRuns(ev, ms);
  o.breaks = runs.length;
  o.teams3 = new Set(runs.map(x => x.t)).size;
  /* the referees of the pool matches: from outside the pool, and how unevenly each category shares them */
  let outRef = 0;
  let uneven = 0;
  ev.divs.forEach(d => {
    const n = {};
    const poolOf = {};
    d.teams.forEach(t => (n[t] = 0));
    d.pools.forEach(p => p.teams.forEach(t => (poolOf[t] = p.id)));
    ms.forEach(m => {
      if (m.div !== d.id || m.stage !== 'pool' || !m.ref) return;
      if (poolOf[m.ref] !== m.pool) outRef++;
      if (m.ref in n) n[m.ref]++;
    });
    const l = Object.values(n);
    if (l.length) uneven += Math.max(...l) - Math.min(...l);
  });
  o.minor += outRef * MINOR.outRef + uneven * MINOR.uneven + more;
  o.v = objVec(o);
  return o;
}
