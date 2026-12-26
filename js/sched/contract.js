/* Sideout · js/sched/contract.js
   Layer 0 of the schedule generator (js/sched/, loaded in this order by index.html; a file only uses the files above it).

   For:      the contract between the generator and the rest of the app: the data it reads and writes (written once, below), one
             reader per organizer setting, the match factory, and the one object that carries what a build remembers.
   Offers:   mkMatch, evOfDiv, BUILD / newBuild; the setting readers slotMin, catLen, b3Of, minOf, minWayOf, maxPlay (with
             idealInRow and inRowAim: how many matches in a row a team ideally plays, and how many the placers aim at now;
             thirdsAllowed and ALLOWED_IN_ROW: the box « Allow 3 matches in a row »),
             maxBreak, refCap, NOREF_FEW and noRefMax (« matchs sans arbitre permis »), refWide, allStart, refPair, refRest, netMode,
             netPause,
             prefOf, poDayOf, poOverall, thirdPlace, mainSeats, consSeats, startAtOf; the referee model in numbers
             refCover and refRoom (how many matches a group of teams can play at once and still referee itself); the bounds of a
             match length MATCH_LEN and matchLen.
   Uses:     utils.js (clamp, uid), model.js (DEF_RULES, S).
   Does not: decide anything. No pool, no court, no time is chosen here. A setting that needs a calculation (the length of a pool
             match, the net height of a category, the start time of a pool) is worked out in the layer that owns the subject.

   THE DATA CONTRACT (what the generator reads: R, and writes: W). Anything not listed here is not the generator's business.

   Tournament (ev)
     R  id, name (in the notices edits.js writes), date (midnight of day 1), days (1 to 7), dayCfg[day] = { start, end 'HH:MM',
        courts, byCourt[court] = { start, end }, pauses[] = { start, end, label } }: read through calendar.js only.
     W  dayCfg[day].byCourt, by fitDayToCourts (calendar.js) alone: one entry per court, each inside the hours of the day. It is
        called by syncDays (model.js) whenever the days or the courts change, never while the scripts load.
     R  slot (minutes: the step of the pool grid and the default length of a pool match; read through slotMin only), b3Min (length
        of a best-of-3 playoff round), poDay (the playoffs start no earlier than that day), minGames and minWay (matches promised
        to every team), netMode ('' | 'few' | 'never'), netPause (bool), started, finished.
     R  rules = { maxPlay (pool matches in a row), maxBreak, refCourts (courts one referee team covers at once), refPair (two
        neighbouring courts share a referee team), refOther (referees from another pool), refPreferBreak (teams with 2 breaks
        in a row referee first) }. The default of a rule is written once, in DEF_RULES (model.js), which the app puts on every
        tournament it makes or loads.
     W  schedSig, schedSet, poSet, schedStale, poStale, builtAt, and report = { base (the draw: the same number rebuilds the same schedule),
        picked, me { end, late, changes, noRef, prefOver }, v (the schedule as the judge sees it: objective.js),
        alts[] { kind, sig, m, rec }, slot, layout, pri, opt, then delays and delayState written by the delay search }.

   Category (d in ev.divs; only a category of 2 teams or more is scheduled)
     R  id, fmt, mlen, net, gender, type, drawMode, poolCount, poolSize, gamesPer, minOwn, poMode ('pool' | 'overall'), third,
        rfmt { early, qf, sf, f, cons }, rdur { same keys }, max.
     R  startAt and prefCourts (0-based): a trial (a later start, report.js; the automatic split of the courts, build.js) sets one
        for the length of the trial and puts the organizer's value back.
     RW teams (in seeding order; absentTeam of edits.js takes a team out), pools[] = { id: 'A', teams }, manual, plan[] (one row per
        pool: { size, cross, games, seq, swiss, rounds, fmt, len, startAt }), planAuto, minMode (makePools puts the tournament's
        minWay back on a category whose own pools no longer fit its teams), advAll and consAll (teams in the main bracket and in
        the consolation), advWant, advPut, consWant.

   Team (S.teams[id])
     R  ev, div, notBefore ('HH:MM': no match before), lateRefs (no refereeing before either).

   Match (made by mkMatch; kept in S.matches)
     W  ev, div, stage ('pool' | 'main' | 'cons'), pool (letter), round, label ('R16-3', 'QF2', 'SF1', 'F', 'B'), swiss (round),
        home and away (team ids, null until known), hs and as (seats: '@m2.1' the best 2nd of the main quota, '@c1.2', '#5' overall
        rank, 'W:id' / 'L:id' winner / loser of a match, 'SW2' a Swiss round to pair), court ('Court 3'), start (ms), dur (minutes;
        absent on a pool match that lasts ev.slot), fmt, ref (team id), refSpec (a seat, playoffs), refCoi (the referee waits for
        the winner), refDouble (covered by a team that referees another court then), refManual (set by the organizer's picker).
        court and start are absent on a playoff match the placer could not fit (the hard rules then count it as missing).
     R  status, sets, live, forfeit (through played() and res() of model.js); log is appended to.
   A stored field is never renamed: saved tournaments hold these names. */

/* ---------------------------------------------------------------- the match factory and the lookups */

function mkMatch(o) {
  return Object.assign({ id: 'm' + uid(), sets: [], status: 'scheduled', log: [], live: null, ref: null, refSpec: null }, o);
}

/* The tournament of a category. Kept per category object: roundMin and makePools ask it for every match and every pool. */
const DIV_EV = new WeakMap();

const evOfDiv = d => {
  let e = DIV_EV.get(d);
  if (!e || e.divs.indexOf(d) < 0 || S.events.indexOf(e) < 0) {
    e = S.events.find(x => x.divs.indexOf(d) >= 0);
    if (e) DIV_EV.set(d, e);
  }
  return e;
};

/* ---------------------------------------------------------------- what one build remembers

   Rayan (14 Dec., « PAS DE SPAGHETTI CODE »): what a build needs to remember lives in ONE object, BUILD, made by buildEvent0 when it
   starts and put back when it ends (build.js). null outside a build: every reader then works the answer out again.
     tooEarly: Map team -> Map time -> answer (calendar.js, tooEarly): the same question comes back thousands of times in a build.
     pools:    WeakMap pool -> { d, plan, ms } (pools-model.js, poolMemo): the plan row and the match list of each pool, which do
               not change while a schedule is built (13 000 match lists were made per build before).
     slot:     Map tournament id -> its time slot in minutes (calendar.js, mLen): the length of a pool match is asked millions of
               times while the referees are named, and looking the tournament up each time took a tenth of a big build.
     inRow:    how many pool matches in a row the placers aim at now (inRowAim, below): 0 = the ideal, as every build starts;
               build.js sets the organizer's maximum for its second search, the last resort of « Allow 3 matches in a row ».
   The other things that outlive a build are listed at the top of build.js. */
let BUILD = null;

const newBuild = () => ({ tooEarly: new Map(), pools: new WeakMap(), slot: new Map(), inRow: 0 });

/* ---------------------------------------------------------------- the organizer's settings, one reader each */

/* The time slot of the tournament, in minutes: the step of the pool grid and the length of a pool match that has no length of
   its own. SLOT_DEF when it was never set: the 30 minutes a new tournament is made with (mkEv, model.js, and the creation window).
   A setting kept on the tournament or the category itself (not in ev.rules) has no table of defaults like DEF_RULES: its fallback
   is a named constant next to its reader, as here. The page files still write « ev.slot || 30 » themselves. */
const SLOT_DEF = 30;

const slotMin = ev => ev.slot || SLOT_DEF;

/* Length of a pool match of a category: « Length of a match » of the category, else the tournament's time slot. */
const catLen = (ev, d) => +d.mlen || slotMin(ev);

/* Length of every best-of-3 playoff round, in minutes (18.33): 0 when the tournament never set it (the format then decides). */
const b3Of = ev => +(ev && ev.b3Min) || 0;

/* 18.42 (Rayan: "2 matches per team in a pool is not acceptable... for 4 teams: 3 pool matches + 1 playoff match; or 4 pool
   matches"). A tournament promises a number of matches to every team (ev.minGames: 4 on a new tournament, absent on the older ones,
   where nothing changes). A category whose pools nobody chose gets the pool format that keeps the promise, one of two ways
   (d.minMode): 'pool' = that many pool matches; 'po' = one pool match less and every team in a bracket, main or consolation.
   The capacity card and the real schedule both go through here, so what was announced is what gets played.
   18.46 (Rayan: "an advanced option to change the minimum for one category"): d.minOwn replaces the tournament's number for that
   category. Below 3 there is no promise. */
const minOf = (ev, d) => {
  const g = +(d && d.minOwn) || +(ev && ev.minGames) || 0;
  return g >= 3 ? g : 0;
};

/* The reader of a rule (ev.rules.x) holds no default of its own: the default of a rule is DEF_RULES (model.js), the same object
   the app copies on every tournament it makes or loads. The readers below count on that: a tournament of the app always has
   ev.rules, with a number for each rule. */

/* « Max matches in a row » (pool play, a hard rule): a number, never under 1. Before the generator was split, this setting was read
   three ways: « rules.maxPlay || 2 » by the placers and the hard rule, with this guard (a tournament without rules, a typed value)
   by the two tools that place a match after the build, and raw by the warning of the schedule page, which then said nothing when
   the number was missing. All of them ask here now. For a tournament of the app (1 to 6, set by a stepper) nothing differs; a
   tournament built by hand without the number is now held to DEF_RULES.maxPlay everywhere, the warning included. */
const maxPlay = ev => Math.max(1, +(ev.rules || {}).maxPlay || DEF_RULES.maxPlay);

/* 18.153 (Rayan, 26 Dec. 2026: « Ajoute une option d'autoriser 3 matchs de suite, mais ça ne devrait JAMAIS ARRIVER »). Whatever
   the organizer allows (maxPlay: 3 once « Allow 3 matches in a row » is checked), a team ideally plays no more than this many pool
   matches in a row and then sits one whole match out. A match past it is a last resort: the judge counts each one right after the
   minutes after closing time and before the number of matches after closing (objective.js, thirds), and a build only looks for
   them when the day would otherwise end after closing time (build.js). 2 is the number the app always had as its default; the
   ideal is maxPlay itself when the tournament holds 1. */
const IDEAL_IN_ROW = 2;

const idealInRow = ev => Math.min(maxPlay(ev), IDEAL_IN_ROW);

/* The organizer allows more matches in a row than the ideal: « Allow 3 matches in a row » is checked (the box of the Schedule
   rules shows this, and sets rules.maxPlay to ALLOWED_IN_ROW; a tournament that holds 4 or more from the former stepper counts
   as checked too). */
const ALLOWED_IN_ROW = IDEAL_IN_ROW + 1;

const thirdsAllowed = ev => maxPlay(ev) > idealInRow(ev);

/* How many pool matches in a row the placers aim at now: the ideal, or what build.js wrote in the build's memory for its second
   search (BUILD.inRow: the organizer's maximum). The one reader of everything that places a pool match during a build; the hard
   rule and the tools that change a schedule afterwards (edits.js) keep maxPlay. */
const inRowAim = ev => (BUILD && BUILD.inRow) || idealInRow(ev);

/* How many time slots in a row a team may wait without playing before it counts as a long break (2, so 3 in a row is flagged, as
   Chris asked) unless the tournament holds its own number. */
const maxBreak = ev => ev.rules.maxBreak || DEF_RULES.maxBreak;

/* « A referee team covers 1, 2 or 3 courts at once » (JF, 12 Dec. 2026: the schedule must really follow it, in the pools and in
   the playoffs). The courts are neighbours and the matches start together (referees.js). « Each team takes 2 courts » (refPair)
   means at least 2, whatever the number says: a team cannot take two courts with a limit of one.
   Without a number the answer is the default of a new tournament (DEF_RULES.refCourts, 2), as for every other rule. It used to
   be 1 here while the screen showed 2: only a tournament made by hand, outside the app, has no number (the app writes one when
   it makes a tournament and when it loads one), and such a tournament is now scheduled with 2. */
const refCap = ev => {
  const R = ev.rules || {};
  return Math.max(R.refPair ? 2 : 1, clamp(+R.refCourts || DEF_RULES.refCourts, 1, 3));
};

/* The referee model in numbers, for the layers that plan before the referees are named (the pool placers, the judge of a pool
   layout): each match takes two teams, and each team left free covers `cap` courts (Chris's model: a free team per match; JF's
   setting: the courts one team covers).
     refCover  how many matches the teams left free can referee when a group of n teams plays m matches at once;
     refRoom   how many matches the group can play at once and still referee itself: the most m that refCover allows, and never
               less than 1 (a pool of 2 or 3 plays its match). 5 teams: 1 match with one court per referee team, 2 with two. */
const refCover = (n, m, cap) => Math.max(0, n - 2 * m) * cap;

/* cap Infinity: no referee is planned for (« Matchs sans arbitre permis », below): every team that is free may play. */
const refRoom = (n, cap) => Math.max(1, cap === Infinity ? Math.floor(n / 2) : Math.floor((n * cap) / (2 * cap + 1)));

/* « Matchs sans arbitre permis » (Rayan, 17 Dec. 2026: a box « Accepter des matchs sans arbitre » to end the day earlier).
   rules.noRefOk: '' (the default) = the pools are planned so that every match has a referee when it can; 'few' = up to NOREF_FEW
   pool matches may be planned without one; 'any' = as many as an earlier end needs. A match never waits for a referee either way
   (referees.js): this only lets the placers put more matches at once than the free teams can referee (build.js, poolLayouts).
   The courts one team covers (refCap) do not change. */
const NOREF_FEW = 4;
const noRefMax = ev => ({ few: NOREF_FEW, any: Infinity })[(ev.rules || {}).noRefOk] || 0;

/* 18.67 (Rayan: « les arbitres d'une autre poule, une option dans l'arbitrage »): a pool may then play one more match at once, its
   referee coming from another pool or category, so a pool of 4 can use 2 courts and no court stays empty (16 teams, 4 pools of 4,
   10 courts: 2 courts were empty all morning). Off by default: a pool referees itself, as Chris's grids do. */
const refWide = ev => !!(ev && ev.rules && ev.rules.refOther);

/* 18.126 (Chris, 18 Dec.: « une option qui oblige de tous commencer au début du tournoi »): every category starts at opening. Off by
   default: a category with a short bracket may start later so that every category ends its day about together (tapeBackward). */
const allStart = ev => !!(ev && ev.rules && ev.rules.allStart);

/* JF (12 Dec.), « Each team takes 2 courts »: two pool matches of a category played at the same time on neighbouring courts share
   one referee team, so the other teams get a break (the assigner of referees.js prefers it to a team per court). */
const refPair = ev => !!(ev.rules && ev.rules.refPair);

/* « Give referee duty to teams with 2 breaks in a row » (on for a new tournament): among the teams free to referee a pool match,
   one that sits out two rounds or more around it goes first. Off: the team that just played or plays next on that court. */
const refRest = ev => !!((ev.rules || {}).refPreferBreak ?? DEF_RULES.refPreferBreak);

/* ev.netMode (18.59, Rayan's two choices): 'few' = a court changes net height as rarely as possible; 'never' = each court keeps one
   net height all day (netAllow, calendar.js, gives each height its own block of courts). '' = no wish. */
const netMode = ev => (ev.netMode === 'few' || ev.netMode === 'never' ? ev.netMode : '');

/* ev.netPause (18.149, Rayan: « une pause avant un changement de filet, si choix »): a court that has a free moment in its day gets
   it right before its net changes height, so the net can be changed without holding the next match (pauseBeforeNets, build.js).
   Off by default. */
const netPause = ev => !!ev.netPause;

/* How the teams enter the playoffs: by their place in their pool (the default), or by one ranking of the whole category
   (d.poMode 'overall'). */
const poOverall = d => d.poMode === 'overall';

/* How many teams of a category go to its main bracket and to its consolation (d.advAll, d.consAll: a total for the whole category
   in both playoff modes), 0 when not set. The organizer sets them on the Brackets page and the Capacity card; coverAll
   (pools-model.js) writes them when every team must reach a bracket. Everything in js/sched reads them here (the pages do not yet). */
const mainSeats = d => d.advAll || 0;

const consSeats = d => d.consAll || 0;

/* The time a category starts on day 1, 'HH:MM' (Chris: « heure de début par catégorie »: no match and no refereeing before), '' when
   it starts with the day. A pool can start later still (its plan row, poolStartHM of calendar.js). */
const startAtOf = d => d.startAt || '';

/* A match for the third place is played (d.third, a switch of the category). */
const thirdPlace = d => !!d.third;

/* ev.minWay: the organizer's choice of how the promised matches are kept ('pool' or 'po'), '' when the app chooses. */
const minWayOf = ev => (ev && ev.minWay) || '';

/* A match lasts between 5 minutes and 4 hours, in steps of 5 minutes when the length is worked out from a format. The bounds were
   written as bare numbers in three places; the reason for these values was not recorded. */
const MATCH_LEN = { least: 5, most: 240, step: 5 };
const matchLen = x => clamp(x, MATCH_LEN.least, MATCH_LEN.most);

/* Preferred courts of a category (Chris: "courts 1 to 5 for the men"), 0-based, only the ones that exist among nC courts. */
const prefOf = (d, nC) => [...new Set((d.prefCourts || []).filter(c => c >= 0 && c < nC))].sort((a, b) => a - b);

/* The day the playoffs may start on (ev.poDay), or 0 when they simply follow the pools. */
const poDayOf = ev => (ev.poDay > 0 && ev.poDay < ev.days ? ev.poDay : 0);
