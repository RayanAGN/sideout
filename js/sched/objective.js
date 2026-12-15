/* Sideout · js/sched/objective.js
   Layer 8: how good a schedule is. The one place where the priorities are written.

   For:      measuring a schedule (when it ends, court changes, long breaks, matches without referee, preferred courts) and comparing two.
   Offers:   the measures: courtChanges, breakRuns, breakTeams, refSpread; schedScore (a complete schedule as one number, lower is
             better: what chooses the schedule today), quickScore (the same for a pool layout whose playoffs do not exist yet),
             delayGain (what a later start is worth); objective, objKeys, objCmp (the same judgment as a vector compared term by
             term, in the order Rayan gave on 13 Dec. 2026: it chooses nothing yet. objective and objKeys are logged by a build for
             the bench; objCmp is called by the bench only, tests/stress.js --objective).
   Inside:   the weights, in one table: SCORE, and CHG (a category change on a court); OBJ_KEYS (the order of the vector); the
             measures only the scores read: idleCourts, poolBreaks, refShort, poEstimate.
   Uses:     contract.js (keepCourts, maxBreak, netMode, prefOf, slotMin), brackets-model.js, calendar.js, ledger.js (netOut, overHours,
             schedViolations), utils.js, model.js.
   Does not: place, move or build anything.
   Known limit, for the pass on the objective: two judgments live side by side (schedScore decides, objective() is only logged), and the
   pool placers and the playoff placer (place-pools.js, place-playoffs.js) still rank their own tries with numbers of their own. */

/* 18.58 (Rayan: « favorise TOUT LE TEMPS de garder les catégories sur les mêmes terrains »): a category change on a court weighs almost
   two rounds (it was 90, less than one): a mix is kept only when it saves two rounds, and never past closing time (1000 a round). */
const CHG = 190;

/* The weights of the score, in points (lower is better; one round of the day = 100). ONE table, read by schedScore (complete schedules)
   and quickScore (pool layouts), so the two cannot drift apart. A number changed here changes which schedule is chosen: run the whole
   bench before and after (tools/check.sh --full). The weight of a category change on a court is CHG, above. Where a line says « number
   not explained », the code it came from gave the number without a reason. */
const SCORE = {
  /* a match off the courts of its net height with « Never change nets » (18.59, Rayan): a disaster, so a clean schedule always wins */
  netOut: 3000,
  /* 18.4 (Muse): finishing after closing time is what an organizer avoids first: each round past closing weighs 1100 in all (with
     `round`), more than 10 category changes */
  overRound: 1000,
  /* a match without a referee (Chris: every pool match has a referee from its pool); number not explained */
  noRef: 500,
  /* a net height change on a court, with « Limit net changes » (18.59, Rayan); number not explained */
  netFew: 150,
  /* the day ends one round later: the unit of the table */
  round: 100,
  /* a team that waits 3 time slots in a row (Chris asked for the warning); number not explained */
  breaks: 45,
  /* a match outside the preferred courts of its category (Chris: "courts 1 to 5 for the men"); number not explained */
  pref: 30,
  /* a category ends one round later: never as much as a round, a category change or two teams with 3 breaks */
  divEnd: 8,
  /* the minor terms together never weigh more than this (less than a round): a net change without « Limit net changes », a court left
     empty while a match could start, a referee from another pool (Chris: the referee comes from the pool), uneven refereeing, a category
     that waits before its first match */
  minorCap: 80,
  netChange: 10,
  idle: 5,
  outRef: 3,
  refSpread: 2,
  wait: 10,
  /* 18.24, Chris's match orders: a pair of matches played in the opposite order of the pool's sequence, a big match played before the
     rest of its pool is over; together never more than seqCap */
  seqCap: 80,
  seqInv: 0.5,
  bigEarly: 10
};

/* where a court goes from one category to another during a day (pools and playoffs), and whether the net height changes with it;
   list: a candidate schedule not yet in S.matches. The one definition read by the report, schedScore and objective: the score and the
   report used to count them two different ways. */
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
        out.push({ court: l[i].court, from: l[i - 1].div, to: l[i].div, at: l[i].start, net: net[l[i].div] !== net[l[i - 1].div] });
  });
  return out.sort((a, b) => a.at - b.at || a.court.localeCompare(b.court, undefined, { numeric: true }));
}

/* Chris: warn when a team has 3 time slots in a row without playing between two of its matches — refereeing counts as a break
   (2 breaks + 1 refereeing, or 2 refereeing + 1 break). Returns one entry per run, with the matches to circle in red.
   list: a candidate schedule not yet in S.matches; over: the run that counts (3 here, as Chris asked; objective() passes
   rules.maxBreak + 1, which the report will follow once the choice moves to objective()) */
function breakRuns(ev, list, over = 3) {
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

/* each round beyond 2 in a row without playing */
function poolBreaks(placed, slots) {
  const P = {};
  placed.forEach(x => [x.h, x.a].forEach(t => (P[t] = P[t] || []).push(x.s)));
  let n = 0;
  Object.values(P).forEach(l => {
    l.sort((a, b) => a - b);
    for (let i = 1; i < l.length; i++) {
      const g = l[i] - l[i - 1] - 1;
      if (slots[l[i]].day === slots[l[i - 1]].day && g >= 3) n += g - 2;
    }
  });
  return n;
}

/* teams with 3 time slots or more in a row without playing (refereeing counts as a break), in a layout */
function breakTeams(placed, slots) {
  const P = {};
  placed.forEach(x => [x.h, x.a].forEach(t => (P[t] = P[t] || []).push(x.s)));
  let n = 0;
  Object.values(P).forEach(l => {
    l.sort((a, b) => a - b);
    for (let i = 1; i < l.length; i++)
      if (slots[l[i]].day === slots[l[i - 1]].day && l[i] - l[i - 1] - 1 >= 3) {
        n++;
        break;
      }
  });
  return n;
}

/* In refSpread (how unevenly the referee duties are shared: the most duties of a team minus the fewest), a match with no referee
   counts like 20 duties of difference, so that a draw that leaves a match without a referee never looks more even than one that
   covers it. The reason for 20 was not recorded. */
const REF_SPREAD_NONE = 20;

function refSpread(placed) {
  const c = {};
  placed.forEach(x => {
    if (x.ref) c[x.ref] = (c[x.ref] || 0) + 1;
  });
  const v = Object.values(c);
  return v.length ? Math.max(...v) - Math.min(...v) + placed.filter(x => !x.ref).length * REF_SPREAD_NONE : 0;
}

/* matches that cannot have a referee of their category: in a round, a category needs one free team per match */
function refShort(placed, divs) {
  const n = {};
  placed.forEach(x => {
    const k = x.div + ':' + x.s;
    n[k] = (n[k] || 0) + 1;
  });
  let short = 0;
  const size = {};
  divs.forEach(d => (size[d.id] = d.teams.length));
  Object.entries(n).forEach(([k, m]) => {
    const free = size[k.split(':')[0]] - 2 * m;
    if (free < m) short += m - Math.max(0, free);
  });
  return short;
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
      const main = bracketShape(Math.max(0, d.advAll || 0));
      const cons = bracketShape(Math.max(0, d.consAll || 0));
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

/* The quick score of a pool layout, before its playoffs exist (r: what a pool placer returns): when each category could end (its pools,
   then one round per playoff round: poEstimate), with the same weights as schedScore. buildEvent0 ranks the layouts with it and builds
   complete schedules only for the best ones. Writes r.q (and r.qp, the detail, for the bench: DBG). */
function quickScore(ev, divs, slots, r, DBG) {
  const endD = poEstimate(ev, divs, slots, r.placed);
  const seq = {};
  r.placed
    .slice()
    .sort((a, b) => a.s - b.s)
    .forEach(x => {
      const k = slots[x.s].day + ':' + x.c;
      (seq[k] = seq[k] || []).push(x.div);
    });
  let ch = 0;
  Object.values(seq).forEach(l => {
    for (let i = 1; i < l.length; i++) if (l[i] !== l[i - 1]) ch++;
  });
  if (DBG)
    r.qp = {
      end: Math.max(0, ...endD),
      idle: idleCourts(r.placed, slots, divs),
      ch,
      br: poolBreaks(r.placed, slots),
      noRef: r.placed.filter(x => !x.ref).length,
      wait: r.wait
    };
  const ovS = slots.findIndex(x => x.over);
  r.q =
    netOut(ev, r.placed, x => x.c) * SCORE.netOut +
    (ovS >= 0 ? Math.max(0, Math.max(0, ...endD) - ovS) * SCORE.overRound : 0) +
    Math.max(0, ...endD) * SCORE.round +
    endD.reduce((a, x) => a + x, 0) * SCORE.divEnd +
    ch * CHG +
    poolBreaks(r.placed, slots) * SCORE.breaks +
    (r.refs ? refShort(r.placed, divs) : r.placed.filter(x => !x.ref).length) * SCORE.noRef +
    Math.min(SCORE.minorCap, idleCourts(r.placed, slots, divs) * SCORE.idle + Math.max(0, r.wait - 1) * SCORE.wait);
}

/* How good a whole schedule is, as one number (lower is better): the sum of its measures, each times its weight in SCORE (a category
   change on a court: CHG). This number is what chooses the schedule today. parts: the measures, kept in the report. */
function schedScore(ev, divs, slots, cand, ms) {
  const len = slotMin(ev) * MIN;
  const dayOf = t => schedDay(ev, t);
  /* after midnight on the last day: still the same day, later */
  const rows = t => {
    const d = dayOf(t);
    return d * 1000 + (t - at(dayTs(ev, d), dayCfg(ev, d).start)) / len;
  };
  const endRow = ms.length ? Math.max(...ms.map(m => rows(mEnd(m)))) : 0;
  const divEnd = divs.reduce((a, d) => {
    const l = ms.filter(m => m.div === d.id);
    return a + (l.length ? Math.max(...l.map(m => rows(mEnd(m)))) : 0);
  }, 0);
  const ch = courtChanges(ev, ms);
  const changes = ch.length;
  const netCh = ch.filter(c => c.net).length;
  const nC = slotCourts(slots);
  const prefOver = divs.reduce((a, d) => {
    const pc = prefOf(d, nC);
    if (!pc.length) return a;
    const set = new Set(pc.map(c => 'Court ' + (c + 1)));
    return a + ms.filter(m => m.div === d.id && !set.has(m.court)).length;
  }, 0);
  const noRef = cand.placed.filter(x => !x.ref).length;
  const PT = {};
  divs.forEach(d => d.pools.forEach(p => (PT[d.id + '/' + p.id] = new Set(p.teams))));
  /* Chris: the referee comes from the pool */
  const outRef = cand.placed.filter(x => x.ref && PT[x.div + '/' + x.pool] && !PT[x.div + '/' + x.pool].has(x.ref)).length;
  /* 18.24: pairs of matches of a pool played in the opposite order of its sequence (in different rounds), for the pools that have one of
     Chris's */
  let seqInv = 0;
  let bigEarly = 0;
  {
    const g = {};
    const all = {};
    cand.placed.forEach(x => {
      if (x.sq) (g[x.pk] = g[x.pk] || []).push(x);
      if (x.si !== undefined) (all[x.pk] = all[x.pk] || []).push(x);
    });
    Object.values(g).forEach(l =>
      l.forEach(a =>
        l.forEach(b => {
          if (a.s < b.s && a.si > b.si) seqInv++;
        })
      )
    );
    /* big matches played before the rest of their pool is over */
    Object.values(all).forEach(l => {
      const last = Math.max(...l.filter(x => !x.big).map(x => x.s), -1);
      bigEarly += l.filter(x => x.big && x.s < last).length;
    });
  }
  const parts = {
    endRow,
    changes,
    netCh,
    netOut: netOut(ev, ms, m => courtNo(m.court) - 1),
    breaks: poolBreaks(cand.placed, slots),
    noRef,
    outRef,
    prefOver,
    idle: idleCourts(cand.placed, slots, divs),
    seqInv,
    bigEarly
  };
  /* the weights are the table SCORE; the minor terms together are capped (less than a round) */
  const few = netMode(ev) === 'few';
  const minor = Math.min(
    SCORE.minorCap,
    (few ? 0 : netCh * SCORE.netChange) +
      parts.idle * SCORE.idle +
      outRef * SCORE.outRef +
      refSpread(cand.placed) * SCORE.refSpread +
      Math.max(0, cand.wait - 1) * SCORE.wait
  );
  parts.minor = minor;
  /* rounds past closing time. 18.23: counted from the real closing time (it was counted from the end of the last full time slot, so a
     day that ended a few minutes before closing weighed the same as one that ended after) */
  const closeT = at(dayTs(ev, ev.days - 1), dayCfg(ev, ev.days - 1).end);
  const lastEnd = ms.length ? Math.max(...ms.map(mEnd)) : 0;
  parts.overRows = Math.max(0, Math.ceil((lastEnd - closeT) / len - 1e-9));
  return {
    parts,
    score:
      parts.netOut * SCORE.netOut +
      (few ? netCh * SCORE.netFew : 0) +
      endRow * SCORE.round +
      changes * CHG +
      parts.breaks * SCORE.breaks +
      noRef * SCORE.noRef +
      prefOver * SCORE.pref +
      minor +
      divEnd * SCORE.divEnd +
      parts.overRows * SCORE.overRound +
      Math.min(SCORE.seqCap, seqInv * SCORE.seqInv + bigEarly * SCORE.bigEarly)
  };
}

/* What a later start of a category is worth (findDelays, report.js): what the schedule tried (m) saves on the one kept (me), in the
   points of SCORE, less a little for each time slot of delay. me and m: the measures kept in a report (end in ms, changes, teams3,
   noRef, prefOver); len: a time slot in ms. A team with 3 breaks weighs 60 here and each slot of delay 10: numbers not explained. */
const DELAY_GAIN = { teams3: 60, perSlot: 10 };

const delayGain = (me, m, k, len) =>
  ((me.end - m.end) / len) * SCORE.round +
  (me.changes - m.changes) * CHG +
  (me.teams3 - m.teams3) * DELAY_GAIN.teams3 +
  (me.noRef - m.noRef) * SCORE.noRef +
  (me.prefOver - m.prefOver) * SCORE.pref -
  k * DELAY_GAIN.perSlot;

/* How good a schedule is, as a vector compared term by term, in the order Rayan gave (13 Dec. 2026): hard rules
   broken; matches after closing and minutes past it; the end of the day; each category's final (the latest, then the sum); preferred
   courts (left only when the day or a category would end later); matches without referee; the teams' court changes (two
   duties in a row of a team on the same day, playing or refereeing, on different courts), then the categories' changes on a court
   (18.58); net changes (only a tie-breaker when « Limit net changes » is off); long breaks (more than rules.maxBreak rounds);
   tie-breakers. With « Keep teams on their courts » (ev.rules.keepCourts) the teams' court changes come before the end of the day.
   « hard » also counts the matches off their net's courts with « Never change nets » (a hard block; the bench measures it as
   netOut, not as a failure). Times are minutes after the first day opens. Read-only for now (the choice still follows schedScore):
   logged next to it for the bench (window.SCHED_DEBUG). */
const OBJ_KEYS = ['hard', 'lateN', 'lateMin', 'end', 'finMax', 'finSum', 'pref', 'noRef', 'teamChg', 'catChg', 'net', 'breaks', 'minor'];

const objKeys = ev =>
  !keepCourts(ev)
    ? OBJ_KEYS
    : OBJ_KEYS.slice(0, 3).concat(
        'teamChg',
        OBJ_KEYS.slice(3).filter(k => k !== 'teamChg')
      );

function objective(ev, ms) {
  const open0 = at(dayTs(ev, 0), dayCfg(ev, 0).start);
  const mins = t => Math.round((t - open0) / MIN);
  const divs = ev.divs.filter(d => d.teams.length >= 2);
  const nC = evCourts(ev);
  const close = at(dayTs(ev, ev.days - 1), dayCfg(ev, ev.days - 1).end);
  const lastEnd = ms.length ? Math.max(...ms.map(mEnd)) : open0;
  const oh = overHours(ev, ms);
  const fin = divs.map(d => {
    const dm = ms.filter(m => m.div === d.id);
    const main = dm.filter(m => m.stage === 'main');
    const f = main.find(m => m.label === 'F');
    const l = f ? [f] : main.length ? main : dm;
    return mins(l.length ? Math.max(...l.map(mEnd)) : open0);
  });
  const pref = divs.reduce((a, d) => {
    const pc = prefOf(d, nC);
    if (!pc.length) return a;
    const set = new Set(pc.map(c => 'Court ' + (c + 1)));
    return a + ms.filter(m => m.div === d.id && !set.has(m.court)).length;
  }, 0);
  const noRef = ms.filter(m => (m.stage === 'pool' ? !m.ref && !(m.swiss && !m.home) : !m.ref && !m.refSpec)).length;
  const duty = {};
  ms.slice()
    .sort((a, b) => a.start - b.start)
    .forEach(m =>
      [m.home, m.away, m.ref].forEach(t => {
        if (t) (duty[t] = duty[t] || []).push(m);
      })
    );
  let teamChg = 0;
  Object.values(duty).forEach(l => {
    for (let i = 1; i < l.length; i++)
      if (l[i].court !== l[i - 1].court && schedDay(ev, l[i].start) === schedDay(ev, l[i - 1].start)) teamChg++;
  });
  const ch = courtChanges(ev, ms);
  const netCh = ch.filter(c => c.net).length;
  const strict = !!netMode(ev);
  const poolOf = {};
  divs.forEach(d =>
    d.pools.forEach(p =>
      p.teams.forEach(t => {
        poolOf[t] = d.id + '/' + p.id;
      })
    )
  );
  /* Chris: the referee comes from the pool */
  const outRef = ms.filter(m => m.stage === 'pool' && m.ref && poolOf[m.ref] !== m.div + '/' + m.pool).length;
  const o = {
    hard: schedViolations(ev, ms).length + netOut(ev, ms, m => courtNo(m.court) - 1),
    lateN: oh ? oh.n : 0,
    lateMin: Math.max(0, Math.round((lastEnd - close) / MIN)),
    end: mins(lastEnd),
    finMax: Math.max(0, ...fin),
    finSum: fin.reduce((a, x) => a + x, 0),
    pref,
    noRef,
    teamChg,
    catChg: ch.length,
    net: strict ? netCh : 0,
    breaks: breakRuns(ev, ms, maxBreak(ev) + 1).length,
    minor: (strict ? 0 : netCh) + outRef
  };
  return objKeys(ev).map(k => o[k]);
}

/* the one comparator of two objective vectors of the same tournament: negative when a is better */
const objCmp = (a, b) => {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] - b[i];
  return 0;
};
