/* Sideout · js/justify.js
   « Pourquoi cet horaire », on the Schedule page (Rayan, 17 Dec. 2026: option 3 « avant / après » of the mockups).

   For:      the organizer who wonders why the grid has empty spaces. Each empty space is hatched in the colour of its reason, with
             the reason's number, and the reasons are listed under the grid. A reason offers the real settings that would fill it,
             each with what it gains (the new end) and what it costs. As soon as one is ticked, a second grid « Avec vos choix »
             appears beside the first: the real generator, run on a copy, with the moved matches ringed in green. « Appliquer ce
             nouvel horaire » changes those settings exactly as the organizer would by hand, and the schedule becomes the one shown.
             The banner of every suggested change then lists what changed, with a link to each setting, the end before and after,
             the moved matches marked, and « Annuler le changement » (chgKeep, actions.js; 18.141). The same card stands on the
             Capacity page, on the example of the day of the option on screen (5. CAPACITÉ, 18.141).
   Offers:   justifyCard (the card, under « Choix faits pour cet horaire »), jCapCard (the same on the Capacity example), and for the
             buttons (click-sched.js): jOrCap (a button on either page), jToggle (Masquer / show again), jTick (tick or untick an
             option, or untick all), jBest (« Essayer tous les gains »), jTab (the phone tabs), jApply.
   Inside:   1. RAISONS   J_KINDS (the reasons, in the order they are numbered), jGaps (the empty spaces of each day), jWhy (the
                          reason of one space), jText (what a reason says)
             2. ESSAIS    J_OPTS and jOptions (the options, one real setting each), jFewerCourts (one court less for a category),
                          jSmallerMains (a round less in the main bracket),
                          jTry (the generator on a copy, nothing kept), jSum (what a schedule gives: the end of each day, matches
                          without referee, net changes), jGain and jUseful, jState, jStep (one trial per tick, in the background,
                          the ticked options first)
             3. AFFICHAGE jGrid (a day to the scale of time, like the capacity preview), jOptRow, jTabs, jLeft (today's grid), jRight
                          (the new grid and what it changes), jReasons, jCapLink, jBar (the dark bar), justifyCard, jRedraw (the
                          card in place, without a full render), and the buttons
             4. APPLIQUER jSays, jApply
             5. CAPACITÉ  jOnCap, jOrCap, jCapRun (the example's context), jCapCard, jCapApply
   Uses:     js/sched (simulate, buildEvent0, busyBook, courtNo, courtWin, mEnd, netOf, pausesOn, maxPlay, idealInRow,
             thirdsAllowed, ALLOWED_IN_ROW, thirdsInRow, refCap, refWide, noRefMax, NOREF_FEW, netMode, slotMin),
             tournament.js (generate, waySay, evSnap, fitSig, the fewer sets: fewerPoolSets, fewerPoolSay,
             applyFewerPoolSets, b3Rounds, applyPlayoffsTwoSets; a smaller bracket: smallerMain, smallerMainSay, applySmallerMain),
             organizer.js (capDur, capProbe, capSrc, capCounts, capDraw, CAPST),
             legend.js (catHue, legendOf), actions.js (chgBefore, chgDiff, chgSays, chgKeep, OEV0),
             model.js (dayCfg, dayIndex, dayTs, isPub, noRefM, played), views.js (ask, toast).
   Does not: change anything before « Appliquer ». The trials run on the tournament itself inside simulate(), which puts back the
             matches and the settings after each one. */

/* ============ 1. RAISONS: why each empty space of the grid is empty ============ */

/* The reasons, in the order they are numbered. Each has its colour in index.html (.jk-<kind>).
     busy   every match left has a team that plays already then: more courts than the teams can fill (Rayan, 18 Dec. 2026: courts
            7 and 8 empty all day read « the teams are resting »);
     rest   the teams of the match left are free, but would play more matches in a row than allowed;
     ref    a match could start there, but no free team is left to referee it;
     wait   only playoff matches are left for that court: they wait for the end of the pools or of the round before;
     net    « Never change the net »: the matches left need the other net height;
     few    nothing is left for that court: the last rounds have fewer matches than there are courts;
     order  a match could go there, but another place ended the day sooner (the generator compared them). */
const J_KINDS = ['busy', 'rest', 'ref', 'wait', 'net', 'few', 'order'];

const jTeams = m => [m.home, m.away].filter(Boolean);
/* How many pool matches in a row the schedule on screen keeps a team to. 18.153 (Rayan, 26 Dec. 2026: a third match in a row « ne
   devrait JAMAIS ARRIVER »): even with « Allow 3 matches in a row » checked, the generator rests a team after 2 unless the day
   would end after closing time. So the reason « the teams are resting » counts with the ideal, unless these matches do play a
   third in a row (thirdsInRow, js/sched/ledger.js). */
const jInRow = (ev, ms) => (thirdsInRow(ev, ms).length ? maxPlay(ev) : idealInRow(ev));
const jDiv = (ev, id) => ev.divs.find(d => d.id === id);

/* A court free for less than half a pool match, or 15 minutes, is not an empty space worth a reason (Rayan, 18 Dec. 2026: the thin
   hatched strips between two playoff matches read as a bug). */
const jMinGap = ev => Math.max(15 * MIN, (slotMin(ev) * MIN) / 2);

/* The empty spaces of each day, court by court, from the day's start to the court's last match, between the court's own hours and
   outside the pauses: [{ d, t0, t1, nC, gaps: [{ c, s, e, kind, div }] }] (null for a day without a match). The space after a court's
   last match is not one (18.129, Rayan, 19 Dec. 2026: « ça s'explique de lui-même »). */
function jGaps(ev, ms) {
  return Array.from({ length: ev.days }, (_, d) => {
    const day = dayTs(ev, d);
    const dm = ms.filter(m => dayIndex(ev, m.start) === d);
    if (!dm.length) return null;
    const t0 = at(day, dayCfg(ev, d).start);
    const t1 = Math.max(...dm.map(mEnd));
    const nC = Math.max(dayCfg(ev, d).courts || 1, ...dm.map(m => courtNo(m.court)));
    const pz = pausesOn(ev, d).map(p => [p.s, p.e]);
    const row = jInRow(ev, ms);
    const gaps = [];
    for (let c = 0; c < nC; c++) {
      const w = courtWin(ev, d, c);
      const onC = dm.filter(m => courtNo(m.court) - 1 === c);
      const last = onC.length ? Math.max(...onC.map(mEnd)) : t1; /* a court with no match is empty all day */
      const close = Math.min(last, at(day, w.end));
      const busy = onC
        .map(m => [m.start, mEnd(m)])
        .concat(pz, [[close, close]])
        .sort((a, b) => a[0] - b[0]);
      let t = Math.max(t0, at(day, w.start));
      for (const [s, e] of busy) {
        if (t >= close) break;
        const g = Math.min(s, close);
        if (g - t >= jMinGap(ev)) gaps.push(Object.assign({ c, s: t, e: g }, jWhy(ev, dm, c, t, row)));
        t = Math.max(t, e);
      }
    }
    return { d, t0, t1, nC, gaps };
  });
}

/* The reason of the empty space that starts at t on court c (index from 0), from the matches of that day (dm). row: how many
   matches in a row the schedule keeps a team to (jInRow). */
function jWhy(ev, dm, c, t, row) {
  const onC = dm.filter(m => courtNo(m.court) - 1 === c).sort((a, b) => a.start - b.start);
  const net = netMode(ev) === 'never' && onC.length ? netOf(jDiv(ev, onC[0].div)) : null;
  const later = dm.filter(m => m.start > t);
  const fits = later.filter(m => !net || netOf(jDiv(ev, m.div)) === net);
  if (!fits.length) return { kind: later.length ? 'net' : 'few' };
  const pool = fits.filter(m => m.stage === 'pool');
  /* only playoff matches later: they wait for the pools while a pool match still plays, else for the round before, which has fewer
     matches than courts (18.129, Rayan: « la justification 1 ne rentre pas dans la 2 ? ») */
  if (!pool.length) return { kind: dm.some(m => m.stage === 'pool' && mEnd(m) > t) ? 'wait' : 'few', div: fits[0].div };
  const len = m => mEnd(m) - m.start;
  const plays = (tm, s, e) => dm.some(x => jTeams(x).includes(tm) && x.start < e && mEnd(x) > s);
  const refs = (tm, s, e) => dm.filter(x => x.ref === tm && x.start < e && mEnd(x) > s).length;
  const free = pool.filter(m => jTeams(m).every(tm => !plays(tm, t, t + len(m))));
  /* « In a row » is the ledger's (18.153: one whole match of rest, or a pause). m leaves its own time to come here, so it is not one
     of the matches it would be in a row with. */
  const rests = m => {
    const book = busyBook(
      ev,
      dm.filter(x => x !== m),
      row
    );
    return jTeams(m).every(tm => !book.rowAfter(tm, t, t + len(m)));
  };
  const rested = free.filter(rests);
  if (!free.length) return { kind: 'busy', div: pool[0].div };
  if (!rested.length) return { kind: 'rest', div: free[0].div };
  /* a referee: a team of the category (of any category with referees from anywhere) that does not play then and still has a court */
  const ref = m => {
    const from = refWide(ev) ? ev.divs.flatMap(d => d.teams) : jDiv(ev, m.div).teams;
    return from.some(tm => !jTeams(m).includes(tm) && !plays(tm, t, t + len(m)) && refs(tm, t, t + len(m)) < refCap(ev));
  };
  if (!rested.some(ref)) return { kind: 'ref', div: rested[0].div };
  return { kind: 'order', div: rested[0].div };
}

/* What a reason says: a title and one line with the numbers of the category it concerns most. */
function jText(ev, kind, gaps, ms) {
  const top = Object.entries(gaps.reduce((n, g) => ((n[g.div] = (n[g.div] || 0) + 1), n), {})).sort((a, b) => b[1] - a[1])[0];
  const d = top && jDiv(ev, top[0]);
  const n = d ? d.teams.length : 0;
  const nC = d ? new Set(ms.filter(m => m.div === d.id && m.stage === 'pool').map(m => m.court)).size : 0;
  const k = jInRow(ev, ms);
  /* the most pool matches the category plays at once today */
  const pm = d ? ms.filter(m => m.div === d.id && m.stage === 'pool') : [];
  const most = Math.max(0, ...pm.map(m => pm.filter(x => x.start <= m.start && mEnd(x) > m.start).length));
  const say = {
    busy: [
      T('Every team plays already'),
      d
        ? T('{0}: with {1} teams, at most {2} matches at once; the other teams referee or wait.', esc(d.name), n, most)
        : T('Every team that could play here plays already.')
    ],
    rest: [
      T('The teams are resting'),
      d && 2 * nC < n
        ? T(
            '{0}: {1} teams for {2} courts: {3} of {1} should play in every slot, but a team plays at most {4} matches in a row.',
            esc(d.name),
            n,
            nC,
            2 * nC,
            k
          )
        : T('The teams that could play here play already, or would play more than {0} matches in a row.', k)
    ],
    ref: [
      T('Not enough teams to referee'),
      d
        ? T('{0}: each match needs a free team to referee it, and the others play already.', esc(d.name))
        : T('Each match needs a free team to referee it, and the others play already.')
    ],
    wait: [T('The playoffs wait for the end of the pools'), T('A playoff match starts once its teams are known.')],
    net: [T('Other net height: courts not shared'), T('« Never change the net »: each court keeps one net height all day.')],
    few: [
      T('The last rounds have fewer matches than courts'),
      T('A playoff round has fewer matches than courts: the next one starts once its teams are known.')
    ],
    order: [T('Another place ended the day sooner'), T('A match could go here, but the generator compared and this order ends earlier.')]
  };
  return say[kind];
}

/* ============ 2. ESSAIS: the options, each tried by the real generator on a copy, in the background ============ */

/* Each entry gives its option, or false when the tournament cannot take it (the setting is already there). An option: its id,
   the reasons it may fill (kinds), the page of its setting (for the banner's link), what it says, what it costs (from its trial:
   r), its change (apply, on any copy of the tournament) and its group (g). */
const J_OPTS = [
  ev =>
    !thirdsAllowed(ev) && {
      id: 'maxPlay',
      kinds: ['rest', 'order'],
      page: 'rules',
      say: T('Allow 3 matches in a row'),
      cost: () => T('A team may play 3 matches in a row'),
      apply: e => void (e.rules.maxPlay = ALLOWED_IN_ROW)
    },
  ev =>
    !refWide(ev) && {
      id: 'refOther',
      kinds: ['ref', 'rest'],
      page: 'rules',
      say: T('Referees from another pool'),
      cost: () => T('A team may referee another pool or category'),
      apply: e => void (e.rules.refOther = true)
    },
  ev =>
    refCap(ev) < 3 && {
      id: 'refCourts',
      kinds: ['ref'],
      page: 'rules',
      say: T('One referee team covers {0} courts', refCap(ev) + 1),
      cost: () => T('Fewer breaks between duties'),
      apply: e => void Object.assign(e.rules, { refCourts: refCap(ev) + 1, refSet: true })
    },
  ev =>
    !noRefMax(ev) && {
      id: 'noRefFew',
      g: 'noRef',
      kinds: ['busy', 'ref', 'rest'],
      page: 'rules',
      say: T('Accept a few matches without a referee (up to {0})', NOREF_FEW),
      cost: jNoRefCost,
      apply: e => void (e.rules.noRefOk = 'few')
    },
  ev =>
    noRefMax(ev) < Infinity && {
      id: 'noRefAny',
      g: 'noRef',
      kinds: ['busy', 'ref', 'rest'],
      page: 'rules',
      say: T('Accept matches without a referee'),
      cost: jNoRefCost,
      apply: e => void (e.rules.noRefOk = 'any')
    },
  ev =>
    netMode(ev) === 'never' && {
      id: 'net',
      kinds: ['net', 'few'],
      page: 'cats',
      say: T('Allow net changes'),
      cost: r => T('{0} net changes', r.netCh),
      apply: e => void (e.netMode = 'few')
    },
  /* 18.129 (Rayan): fewer sets, each at its usual length, not fewer minutes (tournament.js, Fewer sets) */
  ev => {
    const fp = fewerPoolSets(ev);
    return (
      fp && {
        id: 'slot',
        kinds: ['rest', 'ref', 'order'],
        page: 'cats' /* the formats and their lengths sit on Category formats since 18.115 */,
        say: fewerPoolSay(fp),
        cost: () => T('Shorter matches'),
        apply: e => applyFewerPoolSets(e, fp)
      }
    );
  },
  ev =>
    ev.divs.some(d => b3Rounds(d).length) && {
      id: 'b3',
      kinds: ['wait', 'few'],
      page: 'cats',
      say: T('Playoffs in 2 sets instead of 2 out of 3'),
      cost: () => T('Shorter playoff matches'),
      apply: applyPlayoffsTwoSets
    },
  jSmallerMains,
  ev => ev.divs.map((d, i) => jFewerCourts(ev, d, i))
];
const jNoRefCost = r =>
  !r.noRef
    ? T('Every match still has a referee')
    : r.noRef === 1
      ? T('1 match without a referee')
      : T('{0} matches without a referee', r.noRef);

/* A smaller main bracket for one category (smallerMain, tournament.js), and for all of them at once: the categories play side by
   side, so the day often ends sooner only when each one plays a round less. Never without semifinals (4 teams at least). */
function jSmallerMains(ev) {
  const l = ev.divs.map((d, i) => ({ d, i, sm: smallerMain(ev, d) })).filter(x => x.sm && x.sm.to >= 4);
  const option = (id, xs, say) => ({
    id,
    g: 'main',
    kinds: ['wait', 'few'],
    page: 'cats',
    say,
    cost: () => jMainCost(xs),
    apply: e => xs.forEach(x => applySmallerMain(e.divs[x.i], x.sm))
  });
  return l
    .map(x => option('main:' + x.d.id, [x], smallerMainSay(x.d, x.sm)))
    .concat(l.length > 1 ? option('main:all', l, T('Main bracket: one round less in {0} categories', l.length)) : []);
}
/* What it costs: the teams that no longer play in the playoffs, or, when every team keeps a bracket, those moved to the consolation */
function jMainCost(xs) {
  const out = xs.reduce((n, x) => n + (x.sm.cons ? 0 : x.sm.from - x.sm.to), 0);
  const moved = xs.reduce((n, x) => n + (x.sm.cons ? x.sm.from - x.sm.to : 0), 0);
  return [
    out ? (out === 1 ? T('1 fewer team in the playoffs') : T('{0} fewer teams in the playoffs', out)) : '',
    moved
      ? moved === 1
        ? T('1 team plays the consolation instead of the main bracket')
        : T('{0} teams play the consolation instead of the main bracket', moved)
      : ''
  ]
    .filter(Boolean)
    .join(' · ');
}

/* « 2 terrains pour une catégorie au lieu de 3 » (Rayan's list): a category whose pools leave its teams resting plays on one court
   less, so it plays without holes and the court freed goes to the others. The setting is its preferred courts (d.prefCourts, « Terrains
   prioritaires », as the prefTog button writes it): the courts it uses most today, minus the least used. False when it plays on one
   court only. */
function jFewerCourts(ev, d, i) {
  const n = {};
  S.matches
    .filter(m => m.ev === ev.id && m.div === d.id && m.stage === 'pool')
    .forEach(m => {
      const c = courtNo(m.court) - 1;
      n[c] = (n[c] || 0) + 1;
    });
  const used = Object.keys(n)
    .map(Number)
    .sort((a, b) => n[b] - n[a] || a - b);
  if (used.length < 2) return false;
  const keep = used.slice(0, -1).sort((a, b) => a - b);
  return {
    id: 'courts:' + d.id,
    kinds: ['rest', 'order'],
    page: 'cats',
    say:
      keep.length === 1
        ? T('{0}: 1 court instead of {1} (court {2})', esc(d.name), used.length, keep[0] + 1)
        : T('{0}: {1} courts instead of {2} (courts {3})', esc(d.name), keep.length, used.length, keep.map(c => c + 1).join(', ')),
    cost: () => T('{0} plays longer on fewer courts', esc(d.name)),
    apply: e => {
      e.divs[i].prefCourts = keep;
      delete e.divs[i].prefTxt;
    }
  };
}

/* The options this tournament can take (the settings already at their most generous are left out). An entry of J_OPTS gives one
   option, a list of them (one per category), or false. */
const jOptions = ev =>
  J_OPTS.flatMap(f => f(ev) || [])
    .filter(Boolean)
    .map(o => Object.assign({ g: o.id }, o));

/* A match across two builds: the same category, stage, pool, teams and round (the ids are new at each build). */
const jKey = m => [m.div, m.stage, m.pool, m.home, m.away, m.round, m.label].join('|');

/* What a schedule gives: the end of each day, the matches without a referee, the net changes, and its matches for the grid. */
function jSum(ev, ms) {
  const ends = Array.from({ length: ev.days }, (_, d) => {
    const l = ms.filter(m => dayIndex(ev, m.start) === d).map(mEnd);
    return l.length ? Math.max(...l) : 0;
  });
  let netCh = 0;
  const byC = {};
  ms.slice()
    .sort((a, b) => a.start - b.start)
    .forEach(m => {
      const k = dayIndex(ev, m.start) + ':' + m.court,
        n = netOf(jDiv(ev, m.div));
      if (byC[k] && byC[k] !== n) netCh++;
      byC[k] = n;
    });
  const cells = ms.map(m => ({
    k: jKey(m),
    div: m.div,
    c: courtNo(m.court) - 1,
    s: m.start,
    e: mEnd(m),
    pool: m.stage === 'pool' ? m.pool : '',
    label: m.label || ''
  }));
  return { ends, noRef: ms.filter(noRefM).length, netCh, cells };
}

/* The generator on the tournament with the options ids set, inside simulate(): the settings and the matches come back after.
   generate (tournament.js) is the very build « Appliquer » runs (same settings, same seed: the same schedule; with « Allow 3
   matches in a row », the pools of the way that ends first). null if the build failed. */
function jTry(ev, ids, opts) {
  const L = opts.filter(o => ids.includes(o.id));
  const mutate = () => {
    const undo = evSnap(ev);
    L.forEach(o => o.apply(ev));
    ev.divs.forEach(d => applyFormats(ev, d));
    return undo;
  };
  return simulate({ ev, mutate }, () => {
    try {
      if (jOnCap(ev.id))
        buildEvent0(ev, undefined, null, true); /* the Capacity example: the quick build of its options, so the ends compare */
      else generate(ev);
      return jSum(
        ev,
        S.matches.filter(m => m.ev === ev.id)
      );
    } catch (e) {
      console.warn('justify trial', e);
      return null;
    }
  });
}

/* The minutes a trial gains over the schedule of today, all days counted (a day that ends later counts against). */
const jGain = (base, r) => (r ? base.ends.reduce((n, e, d) => n + (e - (r.ends[d] || e)), 0) : 0);
/* an option worth showing: once tried, it ends a day sooner */
const jUseful = (x, o) => o.id in x.res && jGain(x.base, x.res[o.id]) > 0;
const jSetKey = ids => ids.slice().sort().join('+');
/* anything else that changes (a setting, a match moved by hand) starts the trials over */
const jSig = ev =>
  fitSig(ev) +
  '|' +
  S.matches
    .filter(m => m.ev === ev.id)
    .map(m => m.court + '@' + m.start)
    .join();
/* the options may change the schedule: not once a match has a score or the tournament has started */
const jCanTry = ev => !ev.started && !S.matches.some(m => m.ev === ev.id && played(m));

/* ui.jx, the trials of the tournament on screen: key (its id), sig, base (the schedule of today), days (its empty spaces), opts,
   res (a result per set of options, by jSetKey), on (the ticked options), tab (the phone tab), t (the timer). */
function jState(ev) {
  const sig = jSig(ev);
  if (!ui.jx || ui.jx.key !== ev.id || ui.jx.sig !== sig) {
    if (ui.jx) clearTimeout(ui.jx.t);
    const ms = S.matches.filter(m => m.ev === ev.id);
    ui.jx = {
      key: ev.id,
      sig,
      base: jSum(ev, ms),
      days: jGaps(ev, ms),
      opts: jCanTry(ev) ? jOptions(ev) : [],
      res: {},
      on: [],
      tab: 'now',
      t: 0
    };
  }
  return ui.jx;
}

/* One trial per tick: the ticked options first (the right grid waits for them), then each option alone. Stops when the card is
   no longer on screen or the tournament changed. */
function jStep() {
  if (ui.jx && jOnCap(ui.jx.key)) return jCapRun(jStepIn); /* the Capacity page's example (5. CAPACITÉ) */
  return jStepIn();
}
function jStepIn() {
  const x = ui.jx,
    ev = x && evById(x.key);
  if (!ev || !$('#jcard') || jSig(ev) !== x.sig) return;
  const next = [x.on.length ? jSetKey(x.on) : '', ...x.opts.map(o => o.id)].find(k => k && !(k in x.res));
  if (!next) return;
  x.res[next] = jTry(ev, next.split('+'), x.opts);
  jRedraw(ev);
  x.t = setTimeout(jStep, 60);
}
const jKick = ev => {
  const x = ui.jx; /* jState was called by the card or the button: not again here, outside the Capacity example's context */
  if (!x || x.key !== ev.id) return;
  clearTimeout(x.t);
  x.t = setTimeout(jStep, 200);
};

/* ============ 3. AFFICHAGE: the two grids, the reasons and their options, the dark bar ============ */

/* the end of a schedule: one time, or each day's (« J1 12 h 00 · J2 13 h 00 ») over several days */
const jEnd = r =>
  r.ends.length > 1
    ? r.ends
        .map((e, d) => (e ? T('D{0}', d + 1) + ' ' + fTime(e) : ''))
        .filter(Boolean)
        .join(' · ')
    : fTime(r.ends[0]);

/* One day to the scale of time (the capacity preview's look, index.html .capg): its matches, its empty spaces hatched with the
   number of their reason (gaps), the matches that moved ringed in green (moved: their keys). fr: the frame { t0, t1, nC } shared
   by the two grids, so that the same time is at the same height. */
function jGrid(ev, fr, cells, gaps, num, moved) {
  const mins = (fr.t1 - fr.t0) / MIN,
    H = Math.round(Math.min(460, Math.max(240, mins * 0.56))),
    y = t => (((t - fr.t0) / MIN) * H) / mins,
    x = c => `left:calc(30px + ${c} * (100% - 30px) / ${fr.nC});width:calc((100% - 30px) / ${fr.nC} - 3px)`,
    hrs = [];
  for (let t = Math.ceil(fr.t0 / HOUR) * HOUR; t <= fr.t1; t += HOUR) hrs.push(t);
  const di = id => ev.divs.findIndex(d => d.id === id);
  const box = (s, e) => `top:${y(s).toFixed(1)}px;height:${Math.max(6, y(e) - y(s) - 2).toFixed(1)}px`;
  /* Rayan, 26 Dec. 2026, on this very grid: « je sais pas c'est quelle couleur par catégorie » (js/legend.js) */
  const LG = legendOf(
    cells.map(m => ({ ...m, di: di(m.div) })),
    ev.divs,
    { n: fr.nC, gut: '30px', inset: 19, l: 0, r: 3 }
  );
  return (
    `<div class="lgw">${LG.top}<div class="capg jg">${LG.band}<div class="capg-h"><span></span>` +
    Array.from({ length: fr.nC }, (_, i) => `<span>${i + 1}</span>`).join('') +
    `</div><div class="capg-b" style="height:${H + 16}px">` +
    hrs.map(t => `<i class="capg-l" style="top:${y(t).toFixed(1)}px"><em>${fTime(t).replace(/ h 00$|:00$/, ' h')}</em></i>`).join('') +
    gaps
      .map(
        g =>
          `<i class="jgap jk-${g.kind}" style="${box(g.s, g.e)};${x(g.c)}">` +
          `${y(g.e) - y(g.s) >= 18 ? `<b class="jpin">${num[g.kind]}</b>` : ''}</i>`
      )
      .join('') +
    cells
      .map(m => {
        const h = y(m.e) - y(m.s);
        return (
          `<b class="capg-c${m.pool ? '' : ' po'}${moved && moved.has(m.k) ? ' mv' : ''}" ` +
          `style="--pc:${catHue(di(m.div))};${box(m.s, m.e)};` +
          `${x(m.c)}">${h >= 13 ? esc(m.pool || m.label) : ''}</b>`
        );
      })
      .join('') +
    `</div></div>${LG.bottom}</div>`
  );
}

/* What an option gains, from its trial: « Fin 16 h 30 · −30 min » (each day that changes, over several days). null: no trial yet. */
function jGainText(ev, base, r) {
  if (!r) return '';
  const days = base.ends.map((e, d) => [d, e, r.ends[d]]).filter(([, e, n]) => e && n && n !== e);
  const one = ([d, e, n]) =>
    (ev.days > 1 ? T('Day {0}', d + 1) + ' : ' : '') + T('End {0}', fTime(n)) + ' · ' + (n < e ? '−' : '+') + capDur(Math.abs(e - n));
  return days.map(one).join(' · ');
}

/* What an option costs, in orange; nothing when it costs nothing (« sans arbitre » that still leaves every match a referee). */
const jCost = (o, r, sep, tag = 'span') => {
  const c = r ? o.cost(r) : '';
  return c ? `${sep}<${tag} class="jcost">${c}</${tag}>` : '';
};

/* One option: its box, what it changes, its gain (green) and its cost (orange), or « Calcul… » while its trial waits. */
function jOptRow(ev, x, o) {
  const r = x.res[o.id];
  return (
    `<label class="jopt"><input type="checkbox" data-act="jTick" data-id="${o.id}" ${x.on.includes(o.id) ? 'checked' : ''}>` +
    `<span class="grow"><b>${o.say}</b>` +
    (o.id in x.res
      ? `<span class="small"><span class="jgain">${jGainText(ev, x.base, r)}</span>${jCost(o, r, ' · ')}</span>`
      : `<span class="small muted">${T('Calculating…')}</span>`) +
    `</span></label>`
  );
}

/* The grid « Avec tes choix », what it gains, how many matches moved and what it costs; « Calcul… » while it is being built. */
function jRight(ev, x, fr, r) {
  if (!r)
    return `<div class="jcol jnew"><div class="jhd">${T('With your choices')}</div><p class="muted small">${T('Calculating…')}</p></div>`;
  const had = new Map(x.base.cells.map(m => [m.k, m]));
  const moved = new Set(r.cells.filter(m => !had.has(m.k) || had.get(m.k).s !== m.s || had.get(m.k).c !== m.c).map(m => m.k));
  const g = jGain(x.base, r);
  const costs = x.opts
    .filter(o => x.on.includes(o.id))
    .map(o => jCost(o, r, '', 'li'))
    .join('');
  return (
    `<div class="jcol jnew"><div class="jhd">${T('With your {0} choices · End {1}', x.on.length, jEnd(r))}</div>` +
    fr
      .map(
        f =>
          (ev.days > 1 ? `<b class="small">${T('Day {0}', f.d + 1)}</b>` : '') +
          jGrid(
            ev,
            f,
            r.cells.filter(m => dayIndex(ev, m.s) === f.d),
            [],
            {},
            moved
          )
      )
      .join('') +
    `<ul class="jsum"><li class="jgain">${g > 0 ? '−' + capDur(g) : g < 0 ? '+' + capDur(-g) : T('same end time')}</li>` +
    `<li>${moved.size === 1 ? T('1 match moved') : T('{0} matches moved', moved.size)}</li>${costs}</ul></div>`
  );
}

/* « Fin à 12 h 00 au lieu de 13 h 00 », for each day whose end changes (« Jour 1 : … » over several days) */
function jChanged(ev, base, r) {
  const l = base.ends
    .map((e, d) =>
      e && r.ends[d] && r.ends[d] !== e
        ? (ev.days > 1 ? T('Day {0}', d + 1) + ' : ' : '') + T('Ends at {0} instead of {1}', fTime(r.ends[d]), fTime(e))
        : ''
    )
    .filter(Boolean);
  return l.length ? l.join(' · ') : T('same end time');
}

/* The dark bar: how many choices, the new end, « Tout décocher » and « Appliquer ce nouvel horaire ». */
function jBar(ev, x, r) {
  const g = r ? jGain(x.base, r) : 0;
  return (
    `<div class="jbar"><span class="grow">${x.on.length === 1 ? T('1 choice') : T('{0} choices', x.on.length)}` +
    (r ? ' · ' + jChanged(ev, x.base, r) + (g ? ` (${g > 0 ? '−' : '+'}${capDur(Math.abs(g))})` : '') : '') +
    `</span><button class="btn sm" data-act="jTick">${T('Untick all')}</button>` +
    `<button class="btn sm primary" data-act="jApply" ${r ? '' : 'disabled'}>` +
    `${jOnCap(ev.id) ? T('Apply these settings') : T('Apply this new schedule')}</button></div>`
  );
}

/* The phone tabs « Actuel · 13 h 00 / Avec vos choix · 12 h 00 » (index.html shows them under 640 px only). */
function jTabs(ev, x, r) {
  const tab = (v, label) => `<button data-act="jTab" data-v="${v}" class="${x.tab === v ? 'on' : ''}">${label}</button>`;
  const one = ev.days === 1;
  return (
    `<div class="jtabs" role="tablist">${tab('now', T('Current') + (one ? ' · ' + jEnd(x.base) : ''))}` +
    `${tab('new', T('With your choices') + (r && one ? ' · ' + jEnd(r) : ''))}</div>`
  );
}

/* The grid of today, each day with its empty spaces hatched and numbered; best: « Essayer tous les gains » beside its title. */
function jLeft(ev, x, fr, num, two, best) {
  const day = f => (ev.days > 1 ? `<b class="small">${T('Day {0}', f.d + 1)}</b>` : '');
  const cells = f => x.base.cells.filter(m => dayIndex(ev, m.s) === f.d);
  return (
    `<div class="jcol jnow"><div class="jhd"><span class="grow">${two ? T('Current') + ' · ' : ''}${T('End {0}', jEnd(x.base))}</span>` +
    (best && !two ? `<button class="btn sm" data-act="jBest">${T('Try all the gains together')}</button>` : '') +
    `</div>` +
    fr.map(f => day(f) + jGrid(ev, f, cells(f), x.days[f.d].gaps, num)).join('') +
    `</div>`
  );
}

/* The reasons, numbered, each with its options. An option sits under the first of its reasons on screen; one that gains nothing
   once tried is left out (unless it is ticked), and a reason with no option left says so. An option that gains time and has none
   of its reasons on screen sits under the first reason (review of 18.153: 16 teams on 6 courts, reasons « every team plays
   already » and « the playoffs wait »: « Allow 3 matches in a row » gained an hour, was counted by « Essayer tous les gains » and
   was shown nowhere; Rayan, 26 Dec. 2026: the option must be offered whenever it helps). */
function jReasons(ev, x, kinds, num) {
  const allGaps = x.days.flatMap(dy => (dy ? dy.gaps : []));
  const ms = S.matches.filter(m => m.ev === ev.id);
  const home = o => kinds.find(k => o.kinds.includes(k)) || (jUseful(x, o) ? kinds[0] : undefined);
  const keep = o => !(o.id in x.res) || jUseful(x, o) || x.on.includes(o.id);
  const reason = k => {
    const [title, line] = jText(
      ev,
      k,
      allGaps.filter(g => g.kind === k),
      ms
    );
    const mine = x.opts.filter(o => home(o) === k);
    const opts = mine.filter(keep);
    const best = !opts.length && mine.every(o => o.id in x.res) && jCanTry(ev);
    return (
      `<li class="jk-${k}"><b class="jpin">${num[k]}</b><div class="grow stack" style="gap:4px"><div class="jttl"><b>${title}</b>` +
      (best ? `<span class="jok">${T('Best possible')}</span>` : '') +
      `</div>` +
      `<span class="small">${line}</span>` +
      (opts.length ? `<div class="jopts">${opts.map(o => jOptRow(ev, x, o)).join('')}</div>` : '') +
      `</div></li>`
    );
  };
  return `<ol class="jlist">${kinds.map(reason).join('')}</ol>`;
}

/* The card: the title, the grids (today, and with the ticked options), the reasons, the dark bar. Hidden (« Masquer »): only a
   button to show it again. */
function justifyCard(ev) {
  if ((ui.jHide || {})[ev.id]) return `<div id="jcard"><button class="btn sm" data-act="jToggle">${T('Why this schedule?')}</button></div>`;
  const x = jState(ev);
  setTimeout(() => jKick(ev), 0);
  const kinds = J_KINDS.filter(k => x.days.some(dy => dy && dy.gaps.some(g => g.kind === k)));
  if (!kinds.length) return '';
  const num = Object.fromEntries(kinds.map((k, i) => [k, i + 1]));
  const r = x.on.length ? x.res[jSetKey(x.on)] : null;
  const two = x.on.length > 0;
  /* each day's frame, shared by the two grids so that the same time is at the same height */
  const fr = x.days.filter(Boolean).map(dy => ({ d: dy.d, t0: dy.t0, t1: r ? Math.max(dy.t1, r.ends[dy.d] || 0) : dy.t1, nC: dy.nC }));
  const useful = x.opts.filter(o => jUseful(x, o));
  return (
    `<section class="card stack jcard" id="jcard"><div class="jtop"><h2 class="grow">${T('Why this schedule')}</h2>` +
    `<button class="btn sm ghost" data-act="jToggle">${T('Hide')}</button></div>` +
    `<p class="hint jhint">` +
    T('Each empty space is hatched in the colour of its reason. Tick a setting to see the schedule it would give.') +
    `</p>` +
    (two ? jTabs(ev, x, r) : '') +
    `<div class="jcols${two ? ' two' : ''}" data-tab="${x.tab}">` +
    `${jLeft(ev, x, fr, num, two, useful.length > 1)}${two ? jRight(ev, x, fr, r) : ''}</div>` +
    jReasons(ev, x, kinds, num) +
    (capShown(ev) && !jOnCap(ev.id) ? jCapLink() : '') +
    `${two ? jBar(ev, x, r) : ''}</section>`
  );
}

/* « Accepter 2 équipes de plus » (Rayan's list): more teams means more matches, so it never ends the day sooner; what it fills is
   the empty spaces. How many teams still fit is the capacity card's job (organizer.js, pCap, with its own trials): the card
   points there instead of trying the same thing twice. */
const jCapLink = () =>
  `<div class="row small" style="gap:8px"><span class="grow muted">${T('The empty spaces could also take more teams.')}</span>` +
  `<button class="btn sm ghost" data-act="opage" data-v="cap">${T('See the capacity')} ›</button></div>`;

/* The card again, in place: the trials finish one by one without a full render (the page keeps its scroll and its focus). */
function jRedraw(ev) {
  const el = $('#jcard');
  if (el && (evById(ui.orgEv) === ev || jOnCap(ev.id))) el.outerHTML = justifyCard(ev) || '<div id="jcard"></div>';
}

/* The buttons (click-sched.js). */
function jToggle(ev) {
  ui.jHide = Object.assign({}, ui.jHide, { [ev.id]: !(ui.jHide || {})[ev.id] });
  jRedraw(ev);
}
/* id: tick or untick that option (the others of its group are unticked); none: untick all */
function jTick(ev, id, on) {
  const x = jState(ev);
  const o = x.opts.find(y => y.id === id);
  if (!o) x.on = [];
  else x.on = x.on.filter(k => k !== id && x.opts.find(y => y.id === k).g !== o.g).concat(on ? [id] : []);
  if (!x.on.length) x.tab = 'now';
  jRedraw(ev);
  jKick(ev);
}
/* « Essayer tous les gains » : the options that gain alone, the best of each group, ticked together (the gains do not simply add
   up: the grid on the right shows what they really give together) */
function jBest(ev) {
  const x = jState(ev);
  const best = {};
  x.opts
    .filter(o => jUseful(x, o))
    .forEach(o => {
      if (!best[o.g] || jGain(x.base, x.res[o.id]) > jGain(x.base, x.res[best[o.g].id])) best[o.g] = o;
    });
  x.on = Object.values(best).map(o => o.id);
  jRedraw(ev);
  jKick(ev);
}
function jTab(ev, v) {
  jState(ev).tab = v === 'new' ? 'new' : 'now';
  jRedraw(ev);
}

/* ============ 4. APPLIQUER: the settings changed as by hand, then the very schedule shown; « Annuler » puts both back ============ */

/* what « Appliquer » changed: each setting, with a link to it */
const jSays = L =>
  L.map(o => `${o.say} · <button class="btn sm ghost" data-act="opage" data-v="${o.page}">` + `${T('See the setting')} ›</button>`);
function jApply(ev) {
  const x = ui.jx;
  if (x && jOnCap(x.key)) return jCapApply(x);
  if (!x || x.key !== ev.id || !x.on.length) return;
  if (jSig(ev) !== x.sig || !jCanTry(ev)) {
    toast(T('The tournament changed while the changes were being tried. Try again.'));
    ui.jx = null;
    render();
    return;
  }
  const go = () => {
    const L = x.opts.filter(o => x.on.includes(o.id));
    const was = chgBefore(ev);
    let moved;
    try {
      L.forEach(o => o.apply(ev));
      ev.divs.forEach(d => applyFormats(ev, d));
      moved = generate(ev);
    } catch (e) {
      console.warn('justify apply', e);
      was.restore();
      S.matches = S.matches.filter(m => m.ev !== ev.id).concat(was.old);
      toast(T('This change could not be applied. Nothing was changed.'));
      render();
      return;
    }
    ui.jx = null;
    /* 18.141 (Rayan: « voir le avant et après, après le changement… pouvoir undo »): the same banner as every change the app
       suggests (chgKeep, actions.js): the settings changed with a link to each, the end before and after, the moved matches marked */
    const says = jSays(L).concat(moved.length ? waySay(moved) : []);
    chgKeep(ev, chgDiff(ev, was), [...says, ...chgSays(ev, was)], T('New schedule applied. Settings changed:'));
    save();
    render();
    window.scrollTo(0, 0);
  };
  if (isPub(ev)) ask(T('The schedule is published: the teams will see the new times.'), T('Apply'), go);
  else go();
}

/* ============ 5. CAPACITÉ: the same card on the example of the day of the Capacity page ============ */
/* 18.141 (Rayan: « ce screen devrait être le même que celui dans capacité… le plus important, c'est lui dans capacité »). The example
   of the option on screen is a scratch tournament: the real one's settings with placeholder teams (capProbe, out); its trials use
   the same quick build as the capacity's options (buildEvent0, lite), so their ends compare with the option's. It never joins
   S.events: jCapRun puts it there, with its matches and teams, only while the card is
   drawn or a trial runs, and simulate() takes them out after. ui.capJ: { key (the real tournament), sig, ev, ms, teams }.
   « Appliquer » changes the real tournament's settings (jCapApply), with the banner and « Annuler » of every suggested change. */
const jOnCap = id => !!(ui.capJ && ui.capJ.ev && ui.capJ.ev.id === id && ui.op === 'cap');
/* a button of the card: on the Capacity page, on its example */
const jOrCap = fn => (ui.op === 'cap' && ui.capJ && ui.capJ.ev ? jCapRun(fn) : fn(OEV0()));
function jCapRun(fn) {
  const j = ui.capJ;
  return simulate({ events: S.events.concat(j.ev) }, () => {
    Object.assign(S.teams, j.teams);
    S.matches = S.matches.filter(m => m.ev !== j.ev.id).concat(structuredClone(j.ms));
    try {
      return fn(j.ev);
    } finally {
      Object.keys(j.teams).forEach(id => delete S.teams[id]);
    }
  });
}
/* the card for option o of the capacity c, or '' while its example is being built (then capDraw draws it) */
function jCapCard(c, o) {
  const src = c.key !== 'ne' && evById(c.key) && capSrc(c.key);
  if (!src || c.run || !o || o.over) return '';
  const sig = [c.key, src.sig, (o.counts || []).join() || o.nPer, o.mode, o.ro].join('|');
  if (ui.capJ && ui.capJ.sig === sig) return ui.capJ.ev ? jCapRun(justifyCard) : '';
  ui.capJ = { key: c.key, sig };
  setTimeout(() => {
    const j = ui.capJ;
    if (!j || j.sig !== sig) return;
    const out = {},
      mk = o.ro /* 18.67: the option needs referees from another pool */
        ? () => {
            const e = src.mk();
            e.rules = Object.assign({}, e.rules, { refOther: true });
            return e;
          }
        : src.mk;
    capProbe(mk, capCounts(o, c.cur.length), false, o.mode, out);
    if (!out.ev) return;
    Object.assign(j, out);
    capDraw();
  }, 0);
  return '';
}
/* « Appliquer » on the Capacity page: the ticked settings on the real tournament, then its capacity again */
function jCapApply(x) {
  const ev = evById(ui.capJ.key);
  if (!ev) return;
  const L = x.opts.filter(o => x.on.includes(o.id)),
    was = chgBefore(ev);
  L.forEach(o => o.apply(ev));
  ev.divs.forEach(d => applyFormats(ev, d));
  ui.jx = ui.capJ = null;
  CAPST.key = '';
  const says = jSays(L);
  chgKeep(ev, was, says, T('New settings applied:'));
  save();
  render();
  window.scrollTo(0, 0);
}
