/* Sideout · js/sched/referees.js
   Layer 6: who referees.

   For:      the referee of every match: the pool matches, the playoff matches, and the matches left without one after a change.
             ONE assigner for all three, with one order of choice.
   Offers:   assignRefs (the assigner: a whole schedule, or only the matches it is given), refFor (the referee of one pool match,
             for the tool that places a match after the build), fillMissingRefs (« complete the referees »: the matches that have
             none), refFacts and refHolds (can the referee a match has still referee it: « rebuild the playoffs »).
   Inside:   refFacts (who plays, who referees and who may be playing, when), nameState and seatState (may this team, or this
             bracket seat, referee that match), mayBeIn, the ranking REF_RANK, serveWave (the matches that start together; choiceAgain:
             the team just taken, looked at again for the other matches of the wave), evenDuties (duties move from the teams that
             referee the most to those that referee the least; sideKept and handOverFits: each team keeps neighbouring courts).
   Uses:     contract.js (poOverall, refCap, refPair, refRest), pools-model.js (isSwiss, poQuotas), calendar.js (courtNo, mEnd, mLen,
             overlap, poolStartHM, tooEarly), ledger.js (restGap, rightAfter, seatTeams), utils.js (at), model.js (dayIndex, dayTs, noRefM,
             played, S, schedDay, syncBrackets).
   Does not: choose a time or a court. A match never waits for a referee: the placers set the times, the referees follow.

   The order of choice (Chris, 7 Dec. 2026: the referee comes from the pool, the duties are shared equally; JF, 12 Dec.: a team really
   covers the number of courts set; Rayan, 13 Dec.: a playoff match never waits for a referee beside a free court):
     a pool match     a free team of its pool; a team of its pool that already referees the court beside it at that time, up to the
                      number of courts per referee team; the same two in the rest of the category; then in another category
                      (18.46, Rayan: « if needed, the referees can come from the other categories »); else nobody.
     a playoff match  a free seat of its bracket (a team eliminated, a team waiting for its next match); the seat that will play the
                      winner of this very match only when no other seat can; else a free team of another category; else nobody.
   Never a team that plays then, nor one that MAY be playing then: a Swiss round not paired yet, a bracket match whose teams are
   not known yet. With « each team takes 2 courts » a team that already referees the court beside comes first, in its category. */

/* How the assigner ranks the teams (or bracket seats) that may referee a match, in points, the highest total first. The step of
   the order of choice above always comes before these points. Who asked for each rule is written beside it; the sizes of the
   numbers were set by hand so that each rule keeps the place it had in the three rankings this one replaces, and were never asked
   for as such.
     duty     10  less for each match the team already referees (Chris: duties shared equally);
     rest     25  a team that sits out two rounds or more around the match (« teams with 2 breaks in a row referee first »);
     stay      4  it plays on that very court just before or just after (Chris: it stays at its court);
     run       2  less when it plays just before or after on ANOTHER court (no duty right beside its own match when avoidable);
     again     5  less when it referees just before (two duties in a row);
     outside   8  less before its first match of the day or after its last (it would come early or stay late);
   playoffs only:
     later    45  less for a seat that still has to play in this round (Chris: it referees only when nobody else can);
     loser    30  a team eliminated (it is free for good);
     idle      8  less for a team that has been out for longer than the match before (18.157: with as many duties, the loser of the
                  round just played referees, rather than a team out since the pools that would stay for the final);
     bye      50  in the first round, a team that has a bye (it is waiting anyway). */
const REF_RANK = { duty: 10, rest: 25, stay: 4, run: 2, again: 5, outside: 8, later: 45, loser: 30, idle: 8, bye: 50 };

/* How many duties the evening-out may move in one group of teams before it stops: a guard against a loop that never ends. The
   reason for this value was not recorded. */
const LEVEL_GUARD = 300;

/* What the assigner needs to know about a schedule (ms: every match of the tournament, placed).
     the facts     byId, plays and duties (the matches each team plays and referees), teamDiv and teamPool, open (the matches played
                   by seats, category by category: a bracket, a Swiss round not paired yet); setRef keeps duties true;
     short         true while serveWave pairs the courts of a wave that lacks teams;
     the settings  cap (courts per referee team), pair (« each team takes 2 courts »), rest (teams on a break referee first);
     answers kept  who (the teams that may be in a match), free and span (is a team free during a time span), seats (the seats of
                   each bracket): setRef forgets who for the match it changes, and free and span when a seat is named or taken off
                   (a seat that referees may be any team of its category); day and near (the day of a match, a team's own matches
                   around it) never change while the referees are named. */
function refFacts(ev, ms) {
  const F = {
    ev,
    ms,
    cap: refCap(ev),
    pair: refPair(ev),
    rest: refRest(ev),
    byId: {},
    plays: {},
    duties: {},
    teamDiv: {},
    teamPool: {},
    open: {},
    who: new Map(),
    free: new Map(),
    span: {},
    seats: {},
    day: new Map(),
    near: new Map()
  };
  ev.divs.forEach(d => {
    d.teams.forEach(t => (F.teamDiv[t] = d));
    d.pools.forEach(p => p.teams.forEach(t => (F.teamPool[t] = p)));
  });
  ms.forEach(m => {
    F.byId[m.id] = m;
    [m.home, m.away].forEach(t => t && (F.plays[t] = F.plays[t] || []).push(m));
    if (m.ref) (F.duties[m.ref] = F.duties[m.ref] || []).push(m);
    if (m.hs || m.as) (F.open[m.div] = F.open[m.div] || []).push(m);
  });
  return F;
}

/* How many matches team t referees. */
const dutyCount = (F, t) => (F.duties[t] || []).length;

/* The teams that are, or may turn out to be, in match m: its two sides and its referee when they are bracket seats or a Swiss round
   not paired yet (seatTeams, ledger.js: what the hard rule « a team that may be playing » reads too). */
function mayBeIn(F, m) {
  if (!F.who.has(m)) {
    const d = F.ev.divs.find(x => x.id === m.div);
    F.who.set(m, new Set(d ? [m.hs, m.as, m.refSpec].flatMap(sp => seatTeams(F.byId, d, m, sp)) : []));
  }
  return F.who.get(m);
}

/* The courts of a list of matches are neighbours, with no gap. */
const sideBySide = l => {
  const c = l.map(x => courtNo(x.court)).sort((a, b) => a - b);
  return c.every((x, i) => !i || x === c[i - 1] + 1);
};

/* 0: this one may not referee m · 1: free at that time · 2: already referees then, and may take m too (fewer than the courts per
   referee team, matches that start together on courts side by side). mine: what it referees already. */
const dutyState = (F, mine, m) => {
  const l = (mine || []).filter(x => x !== m && overlap(x, m));
  if (!l.length) return 1;
  return l.length < F.cap && l.every(x => x.start === m.start) && sideBySide(l.concat(m)) ? 2 : 0;
};

/* Is team t free from s to e, whatever the match: not playing, not maybe playing or refereeing as a bracket seat or in a Swiss
   round not paired yet, and not before the time it or its pool starts (a late team with « no refereeing either », a category or
   a pool that starts later). Remembered: asked for every team around every match (setRef forgets it when a seat is named). */
function freeAt(F, t, s, e) {
  /* one table per time span, the last one asked kept at hand: a wave of matches asks the same span for every team */
  if (F.span.s !== s || F.span.e !== e) {
    const k = s + '|' + e;
    if (!F.free.has(k)) F.free.set(k, new Map());
    F.span = { s, e, of: F.free.get(k) };
  }
  const known = F.span.of;
  let v = known.get(t);
  if (v !== undefined) return v;
  const d = F.teamDiv[t];
  const p = F.teamPool[t];
  const hm0 = d && p && dayIndex(F.ev, s) === 0 ? poolStartHM(d, p) : '';
  const during = x => x.start < e && s < mEnd(x);
  v =
    !(F.plays[t] || []).some(during) &&
    !tooEarly(t, s, true) &&
    !(hm0 && s < at(dayTs(F.ev, 0), hm0)) &&
    !(d && (F.open[d.id] || []).some(x => during(x) && mayBeIn(F, x).has(t)));
  known.set(t, v);
  return v;
}

/* May team t, by name, referee match m, its other duties aside? */
const nameFree = (F, t, m) => !!S.teams[t] && t !== m.home && t !== m.away && freeAt(F, t, m.start, mEnd(m));

/* The same with its duties: 0 no · 1 free · 2 it already referees then and may take m too (dutyState). */
const nameState = (F, t, m) => (nameFree(F, t, m) ? dutyState(F, F.duties[t], m) : 0);

/* The day of a match, remembered: asked for every team that could referee every match. */
function dayOfMatch(F, m) {
  let d = F.day.get(m);
  if (d === undefined) F.day.set(m, (d = schedDay(F.ev, m.start)));
  return d;
}

/* The team's own matches around m, that day: the one that ends right when m starts, the one that starts right when m ends, and
   whether m falls in a break of two rounds or more, or outside its matches of the day. Remembered (the matches a team plays do
   not change while the referees are named): asked again for every team each time two choices are compared. */
function around(F, t, m) {
  let of = F.near.get(m);
  if (!of) F.near.set(m, (of = new Map()));
  let v = of.get(t);
  if (!v) of.set(t, (v = aroundNow(F, t, m)));
  return v;
}

function aroundNow(F, t, m) {
  const day = dayOfMatch(F, m);
  const end = mEnd(m);
  let before = null;
  let after = null;
  let any = false;
  for (const x of F.plays[t] || []) {
    if (dayOfMatch(F, x) !== day) continue;
    any = true;
    if (mEnd(x) <= m.start && (!before || mEnd(x) > mEnd(before))) before = x;
    if (x.start >= end && (!after || x.start < after.start)) after = x;
  }
  return {
    prev: before && rightAfter(mEnd(before), m.start, mLen(before)) ? before : null,
    next: after && rightAfter(end, after.start, end - m.start) ? after : null,
    rest: !!before && !!after && after.start - mEnd(before) >= 2 * (end - m.start) - restGap(end - m.start),
    outside: any && (!before || !after)
  };
}

/* The points of team t for the pool or playoff match m (REF_RANK). */
function namePoints(F, t, m) {
  const a = around(F, t, m);
  const beside = x => (x ? (x.court === m.court ? REF_RANK.stay : -REF_RANK.run) : 0);
  const again = (F.duties[t] || []).some(x => Math.abs(mEnd(x) - m.start) < restGap(mLen(x)));
  return (
    -dutyCount(F, t) * REF_RANK.duty +
    (F.rest && a.rest ? REF_RANK.rest : 0) +
    beside(a.prev) +
    beside(a.next) -
    (again ? REF_RANK.again : 0) -
    (a.outside ? REF_RANK.outside : 0)
  );
}

/* The seats of a category's brackets, for the referees: every seat that plays (a seed, the winner or the loser of a match), the
   winner and the loser of every match, and the teams that are out after the pools. Each: when the team is known (born), the
   match it plays, the matches it referees. */
function bracketSeats(F, d) {
  if (F.seats[d.id]) return F.seats[d.id];
  const Q = F.ms.filter(m => m.div === d.id && m.stage !== 'pool');
  const pm = F.ms.filter(m => m.div === d.id && m.stage === 'pool');
  const t0 = pm.length ? Math.max(...pm.map(mEnd)) : -Infinity;
  const seat = new Map();
  const mk = (k, born) => seat.has(k) || seat.set(k, { k, born, plays: null, refs: [], out: false });
  if (poOverall(d)) d.teams.forEach((_, i) => mk('#' + (i + 1), t0));
  else {
    /* a pool rank that goes to a bracket is the same team as one of the '@' seeds: only the ranks that are out referee by name */
    const { qm, qc } = poQuotas(d);
    d.pools.forEach((p, pi) => p.teams.forEach((_, i) => i + 1 > (qm[pi] || 0) + (qc[pi] || 0) && mk(p.id + (i + 1), t0)));
  }
  seat.forEach(v => (v.out = true));
  Q.forEach(m => {
    [m.hs, m.as].forEach(sp => sp && !/^[WL]:/.test(sp) && mk(sp, t0));
    mk('W:' + m.id, mEnd(m));
    mk('L:' + m.id, mEnd(m));
  });
  const nextOpp = {};
  Q.forEach(m => {
    [m.hs, m.as].forEach(sp => {
      if (!sp || !seat.has(sp)) return;
      seat.get(sp).plays = m;
      seat.get(sp).out = false;
    });
    if (m.refSpec && seat.has(m.refSpec)) seat.get(m.refSpec).refs.push(m);
    /* the seat that waits for the winner of a match would referee the match that picks its next opponent */
    if (/^W:/.test(m.hs || '')) nextOpp[m.hs.slice(2)] = m.as;
    if (/^W:/.test(m.as || '')) nextOpp[m.as.slice(2)] = m.hs;
  });
  const byes = new Set(Q.filter(m => m.round > 1).flatMap(m => [m.hs, m.as].filter(sp => sp && !/^[WL]:/.test(sp))));
  return (F.seats[d.id] = { seat, nextOpp, byes });
}

/* May this seat referee the playoff match m? It must be known when m starts, and not play before m is over: a seat whose match
   is already played is no longer a team (its winner and its loser are), a seat that plays during m is busy. */
const seatState = (F, v, m) =>
  v.k === m.hs || v.k === m.as || v.born > m.start || (v.plays && v.plays.start < mEnd(m)) ? 0 : dutyState(F, v.refs, m);

function seatPoints(K, v, m) {
  const R = REF_RANK;
  const gone = v.out || (v.k.startsWith('L:') && !v.plays);
  const later = v.plays && v.plays.round === m.round && v.plays.stage === m.stage;
  const idle = gone && m.start - v.born >= restGap(mLen(m));
  return (
    (gone ? R.loser : 0) -
    (idle ? R.idle : 0) +
    (m.round === 1 && K.byes.has(v.k) ? R.bye : 0) -
    (later ? R.later : 0) -
    v.refs.length * R.duty
  );
}

/* One choice for the referee of m, or null when it may not: a team by name (tier 0: of the pool, 1: of the category, 2: of another
   category) or a bracket seat. step: its place in the order of choice (the lowest first). */
function nameChoice(F, m, t, tier) {
  const st = nameState(F, t, m);
  if (!st) return null;
  /* « each team takes 2 courts », or a wave short of teams (serveWave): in its category, the team that already referees the court
     beside goes first */
  return { t, tier, step: (F.pair || F.short) && st === 2 && tier < 2 ? -1 : tier * 2 + st - 1, double: st === 2 };
}

/* The seat that will play the winner of this very match would referee its next opponent: it comes after every other seat (two
   steps later), and when it is taken all the same the match is marked refCoi and the pages say so. */
function seatChoice(F, m, v) {
  const st = seatState(F, v, m);
  if (!st) return null;
  const coi = F.seats[m.div].nextOpp[m.id] === v.k;
  return { seat: v, step: F.short && st === 2 && !coi ? -1 : st - 1 + (coi ? 2 : 0), double: st === 2, coi };
}

/* Everyone who may referee m. wide: the teams of the other categories, looked at only when nobody of its own category can. */
function refChoices(F, m, wide) {
  const d = F.ev.divs.find(x => x.id === m.div);
  if (!d) return [];
  if (wide) return F.ev.divs.flatMap(o => (o === d ? [] : o.teams.map(t => nameChoice(F, m, t, 2)))).filter(Boolean);
  if (m.stage !== 'pool') return [...bracketSeats(F, d).seat.values()].map(v => seatChoice(F, m, v)).filter(Boolean);
  return d.teams.map(t => nameChoice(F, m, t, (F.teamPool[t] || {}).id === m.pool ? 0 : 1)).filter(Boolean);
}

/* The best choice of a list for m: the lowest step, then the most points (REF_RANK), then the first met (the teams in their
   seeding order). */
function bestChoice(F, m, l) {
  const step = Math.min(...l.map(c => c.step));
  const pts = c => (c.t ? namePoints(F, c.t, m) : seatPoints(F.seats[m.div], c.seat, m));
  let best = null;
  let top = -Infinity;
  l.forEach(c => {
    if (c.step !== step) return;
    const p = pts(c);
    if (p > top) [best, top] = [c, p];
  });
  return best;
}

/* Writes the referee of a match (a team by name, a bracket seat, or nobody) and keeps the facts true. */
function setRef(F, m, c) {
  const off = (l, x) => l && l.includes(x) && l.splice(l.indexOf(x), 1);
  if (m.ref) off(F.duties[m.ref], m);
  const K = F.seats[m.div];
  if (m.refSpec && K && K.seat.has(m.refSpec)) off(K.seat.get(m.refSpec).refs, m);
  F.who.delete(m);
  /* a seat named or taken off as a referee changes who may be busy then */
  if (m.refSpec || (c && c.seat)) {
    F.free.clear();
    F.span = {};
  }
  Object.assign(m, { ref: (c && c.t) || null, refSpec: (c && c.seat && c.seat.k) || null, refDouble: !!(c && c.double) });
  Object.assign(m, { refCoi: !!(c && c.coi), refManual: false });
  if (m.ref) (F.duties[m.ref] = F.duties[m.ref] || []).push(m);
  if (m.refSpec) c.seat.refs.push(m);
}

/* What team t referees among the matches that `ok` keeps, grouped by start time (Map start -> matches): the matches a team
   referees at one time change hands together. */
function dutyUnits(F, t, ok) {
  const by = new Map();
  for (const m of F.duties[t] || []) {
    if (!ok(m)) continue;
    if (!by.has(m.start)) by.set(m.start, []);
    by.get(m.start).push(m);
  }
  return by;
}

/* May team t referee the matches u, once it has dropped the matches `drop`? */
const canTakeDuties = (F, t, u, drop) =>
  u.every(m => nameFree(F, t, m)) && (F.duties[t] || []).every(x => drop.includes(x) || !u.some(m => overlap(x, m)));

/* Does team t still referee courts side by side at that time once it has taken the matches `add` and dropped `drop`? A pool is
   levelled alone, so the matches it moves can be the two ends of a team's three courts (1 and 3, court 2 being another pool's):
   the team that keeps them, or gets them, would cover courts that are not neighbours, which the rule forbids (refHolds then
   took them away when the playoffs were rebuilt: 8 tournaments of the bench with « each team takes 2 courts », Dec. 2026). */
function sideKept(F, t, add, drop) {
  const m0 = add[0] || drop[0];
  const l = (F.duties[t] || []).filter(x => !drop.includes(x) && overlap(x, m0)).concat(add);
  return l.length < 2 || (l.length <= F.cap && l.every(x => x.start === l[0].start) && sideBySide(l));
}
/* May a hand-over e of evenDuties happen: team e.b takes the matches e.u, team e.a takes back e.ub, each still free then and still
   on courts side by side? */
const handOverFits = (F, e) =>
  canTakeDuties(F, e.b, e.u, e.ub) &&
  (!e.ub.length || canTakeDuties(F, e.a, e.ub, e.u)) &&
  sideKept(F, e.b, e.u, e.ub) &&
  sideKept(F, e.a, e.ub, e.u);

/* Chris (7 Dec.: « avoid teams that referee 3 games while others referee 1 »). After the first choice, the pool duties move from the
   teams that referee the most to the teams that referee the least: inside each pool first, then inside the category. A hand-over:
   a team gives the matches it referees at one time (one, or the courts side by side it covers together) to a team free then, or
   swaps them with the fewer matches another team referees at that very time (JF's setting gave 0 duties to some teams and 4 to
   others: the team that covers two courts and the one that covers one change places). One hand-over, or a chain of them (A to
   B, B to C), each of the same number of matches. */
function evenDuties(F, todo) {
  const mine = new Set(todo);
  const n = t => dutyCount(F, t);
  /* what a team referees among the matches being levelled, asked for every pair of teams of every search: kept until a duty
     moves (give) or another group is levelled */
  const unitsOf = new Map();
  const units = (t, ok) => unitsOf.get(t) || unitsOf.set(t, dutyUnits(F, t, ok)).get(t);
  const fits = e => handOverFits(F, e);
  /* the hand-overs of k matches from team a to a team not met yet; not: the time a itself was just handed matches at */
  const handOvers = (a, k, teams, ok, met, not) =>
    [...units(a, ok).values()]
      .filter(u => u[0].start !== not)
      .flatMap(u =>
        teams
          .filter(b => !met.has(b))
          .map(b => ({ a, b, u, ub: units(b, ok).get(u[0].start) || [] }))
          .filter(e => e.u.length - e.ub.length === k && fits(e))
          .map(e => Object.assign(e, { points: namePoints(F, e.b, e.u[0]) }))
      )
      /* among the teams that can take them, first the one it suits best (it stays at its court, it is on a break) */
      .sort((x, y) => y.points - x.points);
  /* the shortest chain of hand-overs of k matches from src to a team that ends up with fewer duties than src had. dead: the teams
     a search already went through without finding one; a team among them with no more duties than that search's start would
     find nothing either (what it reaches was reached), so it is not searched again until a duty moves. */
  const chain = (src, k, teams, ok, dead) => {
    if (dead.has(src)) return null;
    const met = new Map([[src, null]]);
    const q = [src];
    while (q.length) {
      const a = q.shift();
      for (const e of handOvers(a, k, teams, ok, met, met.get(a) ? met.get(a).u[0].start : null)) {
        if (met.has(e.b)) continue;
        met.set(e.b, e);
        if (n(e.b) + k < n(src)) {
          const out = [];
          for (let x = e; x; x = met.get(x.a)) out.push(x);
          return out;
        }
        q.push(e.b);
      }
    }
    met.forEach((_, t) => n(t) <= n(src) && dead.add(t));
    return null;
  };
  const give = (l, t) => {
    l.forEach(m => setRef(F, m, { t, double: l.length > 1 }));
    unitsOf.clear();
  };
  const level = (teams, ok) => {
    unitsOf.clear();
    for (let guard = 0; teams.length > 1 && guard < LEVEL_GUARD; guard++) {
      const low = Math.min(...teams.map(n));
      const dead = Array.from({ length: F.cap + 1 }, () => new Set());
      let found = null;
      for (const src of teams.slice().sort((a, b) => n(b) - n(a))) {
        if (n(src) - low < 2) break;
        for (let k = 1; k <= F.cap && !found; k++) found = chain(src, k, teams, ok, dead[k]);
        if (found) break;
      }
      if (!found) return;
      /* from the end of the chain back to its start; a hand-over that no longer fits stops it */
      for (const e of found) {
        if (!fits(e)) break;
        give(e.u, e.b);
        give(e.ub, e.a);
      }
    }
  };
  F.ev.divs.forEach(d => {
    const ps = d.pools.filter(p => !isSwiss(d, p) && p.teams.length >= 2);
    const own = m => mine.has(m) && m.div === d.id;
    ps.forEach(p => level(p.teams, m => own(m) && m.pool === p.id));
    if (ps.length > 1)
      level(
        ps.flatMap(p => p.teams),
        own
      );
  });
}

/* The choice that the one just taken (got: a team by name or a bracket seat) is for another match of the wave, or null: a team of
   the match's own category whatever was looked at so far, a team of another category once nobody of its own could (wide). */
function choiceAgain(F, y, got) {
  if (got.seat) {
    const K = F.seats[y.m.div];
    return y.m.stage !== 'pool' && K && K.seat.get(got.seat.k) === got.seat ? seatChoice(F, y.m, got.seat) : null;
  }
  const own = F.teamDiv[got.t] && F.teamDiv[got.t].id === y.m.div;
  if (!own) return y.wide ? nameChoice(F, y.m, got.t, 2) : null;
  return y.m.stage === 'pool' ? nameChoice(F, y.m, got.t, (F.teamPool[got.t] || {}).id === y.m.pool ? 0 : 1) : null;
}

/* The matches that start together are served together, step by step of the order of choice, so that a pool keeps its own free
   team before another pool or category borrows it. Returns the choices made: { m, got }. */
function serveOnce(F, wave) {
  const gave = [];
  let left = wave.map(m => ({ m, c: refChoices(F, m, false), wide: false }));
  const same = (a, b) => (a.t ? a.t === b.t : a.seat === b.seat);
  while (left.length) {
    left.forEach(x => {
      if (x.c.length || x.wide) return;
      x.wide = true;
      x.c = refChoices(F, x.m, true);
    });
    const step = Math.min(...left.flatMap(x => x.c.map(c => c.step)));
    if (!isFinite(step)) break;
    const x = left.find(y => y.c.some(c => c.step === step));
    const got = bestChoice(F, x.m, x.c);
    setRef(F, x.m, got);
    gave.push({ m: x.m, got });
    left = left.filter(y => y !== x);
    /* the one just taken is looked at again for every other match: it is no longer free, or it may now take the court beside
       (also a court it could not take a moment ago: the third of three once it has the second) */
    left.forEach(y => {
      y.c = y.c.filter(c => !same(c, got));
      const again = choiceAgain(F, y, got);
      if (again) y.c.push(again);
    });
  }
  return gave;
}

/* serveOnce, and when a match of the wave stays without a referee, once more with the courts paired first (F.short): two free teams
   for four quarter-finals took courts 1 and 2, the second one court 3 too, and nobody could reach court 4; paired, they take
   1-2 and 3-4 (18.157). Kept when more matches then have a referee. Returns how many got one. */
function serveWave(F, wave) {
  const gave = serveOnce(F, wave);
  if (gave.length === wave.length || F.cap < 2) return gave.length;
  const undo = l => l.forEach(x => setRef(F, x.m, null));
  undo(gave);
  F.short = true;
  const paired = serveOnce(F, wave);
  F.short = false;
  if (paired.length > gave.length) return paired.length;
  undo(paired);
  gave.forEach(x => setRef(F, x.m, x.got));
  return gave.length;
}

/* A pool match the waves left without a referee gets one by a swap (18.107, Rayan: « les arbitres, points 2 et 3 »): a team that
   referees another match at that time takes this one, when that other match finds someone else. Two matches refereed instead of
   one; no time and no court moves. A referee chosen by hand or a bracket seat is never taken. Returns how many matches got one. */
function refSwaps(F, list) {
  let n = 0;
  list.forEach(m => {
    if (m.stage !== 'pool' || m.ref || m.refSpec) return;
    const d = F.ev.divs.find(x => x.id === m.div);
    if (!d) return;
    const tierOf = t => (F.teamDiv[t] !== d ? 2 : (F.teamPool[t] || {}).id === m.pool ? 0 : 1);
    const busy = list.filter(x => x !== m && x.ref && !x.refSpec && !x.refManual && overlap(x, m));
    for (const x of busy) {
      const t = x.ref,
        was = { t, double: x.refDouble };
      setRef(F, x, null);
      const mine = nameChoice(F, m, t, tierOf(t));
      const other = mine && [false, true].map(wide => refChoices(F, x, wide).filter(c => c.t !== t)).find(l => l.length);
      if (mine && other) {
        setRef(F, m, mine);
        setRef(F, x, bestChoice(F, x, other));
        if (refHolds(F, m) && refHolds(F, x)) {
          n++;
          return;
        }
        setRef(F, m, null);
      }
      setRef(F, x, was);
    }
  });
  return n;
}

/* THE assigner. ms: every match of the tournament as it stands (a schedule being built, or the one in S.matches), placed. Gives a
   referee to each match of `todo` (all of ms unless given) that has none. even: then share the pool duties equally (a build; not
   when only the missing referees are completed: nothing the organizer has seen moves). A Swiss round not paired yet gets no
   referee: its teams are not known. Returns how many matches got one. */
function assignRefs(ev, ms, todo, even) {
  const F = refFacts(ev, ms);
  const list = (todo || ms).filter(m => !m.ref && !m.refSpec && !(m.swiss && !m.home));
  list.sort((a, b) => a.start - b.start || courtNo(a.court) - courtNo(b.court));
  let n = 0;
  for (let i = 0, j = 0; i < list.length; i = j) {
    while (j < list.length && list[j].start === list[i].start) j++;
    n += serveWave(F, list.slice(i, j));
  }
  n += refSwaps(F, list);
  if (even)
    evenDuties(
      F,
      list.filter(m => m.stage === 'pool' && m.ref)
    );
  return n;
}

/* The referee of ONE pool match that a tool places after the build (m is not in `others`, the matches that have their time): the
   same order of choice, a team by name or null. pools: the pools of its category as the tool will leave them (it may draw them
   again). A Swiss round not paired yet gets none. */
function refFor(ev, m, others, pools) {
  if (m.swiss && !m.home) return null;
  const F = refFacts(ev, others.concat(m));
  pools.forEach(p => p.teams.forEach(t => (F.teamPool[t] = p)));
  const l = [false, true].map(wide => refChoices(F, m, wide)).find(x => x.length);
  return l ? bestChoice(F, m, l).t : null;
}

/* Can the referee a match has still referee it? Not when it plays then, may be playing then, is not known yet, or covers too
   many courts: the tests of the assigner itself. A referee the organizer chose by hand is his to change. */
function refHolds(F, m) {
  if (m.refManual || (!m.ref && !m.refSpec)) return true;
  const d = F.ev.divs.find(x => x.id === m.div);
  const v = m.refSpec && d ? bracketSeats(F, d).seat.get(m.refSpec) : null;
  if (m.refSpec) return !!v && seatState(F, v, m) > 0;
  return nameState(F, m.ref, m) > 0;
}

/* « Complete the referees »: a referee for the matches that have none (after a move by hand, a team that left, old data) and for
   the matches not played yet whose referee can no longer referee them (a tool moved a match), with the same assigner. Nothing
   else moves. Returns how many were found. */
function fillMissingRefs(ev) {
  syncBrackets();
  const ms = S.matches.filter(m => m.ev === ev.id);
  const F = refFacts(ev, ms);
  const todo = ms.filter(m => noRefM(m) || (!played(m) && !refHolds(F, m)));
  todo.forEach(m => {
    m.ref = null;
    m.refSpec = null;
  });
  const n = assignRefs(ev, ms, todo, false);
  syncBrackets();
  return n;
}
