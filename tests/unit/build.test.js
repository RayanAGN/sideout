/* Unit tests of js/sched/build.js: one whole build of a small tournament (the pools, their referees, the playoffs), judged on what
   the organizer would see. Kept to a few teams: the whole folder stays a matter of seconds. */
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { load, tournament, same } = require('./load.js');

const app = load('js/sched/report.js');
const B3 = { early: 'b3-21-15', qf: 'b3-21-15', sf: 'b3-21-15', f: 'b3-21-15', cons: 'b3-21-15' };
/* a tournament as the creation window makes it for 2x2 or 4x4: matches of 45 minutes, 4 matches promised, best of 3 playoffs of 1 h */
const beach = (courts, cats, more) =>
  Object.assign({ courts, slot: 45, set: { minGames: 4, b3Min: 60 }, cats: cats.map(c => Object.assign({}, c, { set: Object.assign({ rfmt: B3 }, c.set) })) }, more);
const build = spec => {
  const ev = tournament(app, spec);
  app.buildEvent(ev);
  const ms = app.run('S.matches').filter(m => m.ev === ev.id);
  return { ev, ms, pool: ms.filter(m => m.stage === 'pool'), po: ms.filter(m => m.stage !== 'pool') };
};
const hm = t => app.hm(t);
const end = l => hm(Math.max(...l.map(m => app.mEnd(m))));
const starts = l => [...new Set(l.map(m => hm(m.start)))].sort();
const broken = (ev, ms) => app.schedViolations(ev, ms).map(v => v.rule);
const duties = (d, ms) => d.teams.map(t => ms.filter(m => m.ref === t).length);
/* the most matches a list plays at the same time */
const atOnce = l => Math.max(...l.map(m => l.filter(x => x.start === m.start).length));

test('a category of 5 teams alone: every pool match has a referee, the free team covers the two courts side by side', () => {
  const { ev, ms, pool } = build(beach(4, [{ gender: 'Women', type: '2x2', n: 5 }]));
  assert.equal(pool.filter(m => !m.ref).length, 0, 'pool matches without a referee');
  same(broken(ev, ms), []);
});

test('« courts one referee team covers at once » changes the schedule: with 1 no team referees two courts at once', () => {
  const cats = [{ gender: 'Men', type: '2x2', n: 5 }, { gender: 'Women', type: '2x2', n: 5 }];
  const sig = ms => ms.map(m => [m.home, m.away, m.start, m.court, m.ref].join()).sort().join(';');
  const one = build(beach(4, cats, { rules: { refCourts: 1 } }));
  const two = build(beach(4, cats, { rules: { refCourts: 2 } }));
  assert.notEqual(sig(one.pool), sig(two.pool), 'the same schedule with 1 and with 2 courts per referee team');
  const double = l => l.filter(m => m.ref && l.some(x => x !== m && x.ref === m.ref && x.start === m.start)).length;
  assert.equal(double(one.pool), 0, 'with 1 court per referee team');
  assert.ok(end(two.pool) <= end(one.pool), 'two courts per referee team never make the pools end later');
});

test('a category that is one pool of 5 plays 2 matches at once when a referee team covers 2 courts (it no longer ends the day)', () => {
  const cats = [{ type: '2x2', n: 20 }, { gender: 'Women', type: '2x2', n: 5 }];
  const { ev, pool } = build(beach(6, cats, { set: { minGames: 2, b3Min: 60 } }));
  const women = pool.filter(m => m.div === ev.divs[1].id);
  assert.equal(atOnce(women), 2);
  assert.ok(end(women) <= '14:15', 'the pool of 5 ends at ' + end(women));
});

test('playoffs of a category of 5: the two semi-finals start together, no match waits for a referee beside a free court', () => {
  const { ms, po } = build(beach(4, [{ gender: 'Women', type: '2x2', n: 5, set: { advAll: 5 } }]));
  const sf = po.filter(m => /^SF/.test(m.label));
  assert.equal(sf.length, 2);
  assert.equal(starts(sf).length, 1, 'semi-finals at ' + starts(sf));
  assert.ok(end(ms) <= '18:00', 'the day ends at ' + end(ms));
});

test('every team in the bracket, default settings: the quarter-finals start together and the final is over by closing time', () => {
  const { ev, ms, po } = build(beach(4, [{ type: '4x4', n: 8, set: { advAll: 8 } }]));
  const qf = po.filter(m => /^QF/.test(m.label));
  assert.equal(qf.length, 4);
  assert.equal(starts(qf).length, 1, 'quarter-finals at ' + starts(qf));
  assert.ok(end(ms) <= '18:00', 'the day ends at ' + end(ms));
  same(broken(ev, ms), []);
});

test('net changes not limited: a quarter-final never waits a whole time slot beside a free court, whatever its net height', () => {
  /* the placer leaves its own courts only to save a whole wave of a round (courtWaits): a court of the other net height counts as
     any other free court, so no quarter-final waits a slot or more while one is free (its pools over) */
  const cats = [{ gender: 'Men', type: '2x2', n: 12, set: { advAll: 8 } }, { gender: 'Women', type: '2x2', n: 12, set: { advAll: 8 } }];
  const { ev, ms, po } = build(beach(6, cats));
  const slot = 45 * app.MIN;
  const step = 5 * app.MIN;
  const freeCourts = t => 6 - ms.filter(m => m.start <= t && t < app.mEnd(m)).length;
  ev.divs.forEach(d => {
    const over = Math.max(...ms.filter(m => m.div === d.id && m.stage === 'pool').map(app.mEnd));
    po.filter(m => m.div === d.id && /^QF/.test(m.label)).forEach(m => {
      for (let t = over; t <= m.start - slot; t += step) assert.equal(freeCourts(t), 0, m.label + ' of ' + d.name + ' waits at ' + hm(t));
    });
  });
});

test('« each team takes 2 courts »: the referee duties stay even', () => {
  const { ev, pool } = build(beach(6, [{ type: '4x4', n: 20 }], { rules: { refPair: true } }));
  const n = duties(ev.divs[0], pool);
  assert.ok(Math.max(...n) - Math.min(...n) <= 2, 'matches refereed per team: ' + n.join(' '));
  assert.equal(pool.filter(m => !m.ref).length, 0);
});

test('« teams with 2 breaks in a row referee first » changes who referees', () => {
  /* pools of 8: several teams are free for each match, so there is a choice */
  const cats = [{ type: '2x2', n: 16 }];
  const refs = ms => ms.map(m => [m.home, m.away, m.ref].join()).sort().join(';');
  const on = build(beach(4, cats, { rules: { refPreferBreak: true } }));
  const off = build(beach(4, cats, { rules: { refPreferBreak: false } }));
  assert.notEqual(refs(on.pool), refs(off.pool));
});

test('a team that may still be playing never referees: Swiss rounds not paired yet', () => {
  const cats = [{ type: '2x2', n: 12, plan: [{ size: 7, swiss: true, rounds: 4 }, { size: 5 }] }];
  const { ev, ms } = build(beach(4, cats, { set: { minGames: 0 }, rules: { refOther: true } }));
  const swiss = new Set(ev.divs[0].pools[0].teams);
  const open = ms.filter(m => m.swiss && !m.home);
  assert.ok(open.length > 0);
  const bad = ms.filter(m => m.ref && swiss.has(m.ref) && open.some(x => x !== m && app.overlap(x, m)));
  assert.equal(bad.length, 0, 'teams of the Swiss pool referee while one of its rounds is not paired');
});

test('every hard rule holds after a build with two categories and playoffs', () => {
  const { ev, ms } = build(beach(4, [{ gender: 'Men', type: '2x2', n: 8 }, { gender: 'Women', type: '2x2', n: 6 }]));
  same(broken(ev, ms), []);
});

test('a pool with longer matches: no match on a court that has closed, nor 3 in a row, once given its real times', () => {
  /* 3 courts, two of them close at 12:00; a pool at 60 minutes among matches of 45 */
  const byCourt = [{ start: '09:00', end: '18:00' }, { start: '09:00', end: '12:00' }, { start: '09:00', end: '12:00' }];
  const { ev, ms } = build({ courts: 3, slot: 45, dayCfg: [{ byCourt }], cats: [{ type: '2x2', n: 10, plan: [{ size: 5, len: 60 }, { size: 5 }] }] });
  same(broken(ev, ms), []);
});

/* 18.153 (Rayan, 26 Dec. 2026: « Pourquoi il y aurait un 15 min de pause ? … juste met les back to back »; « Ajoute une option
   d'autoriser 3 matchs de suite, mais ça ne devrait JAMAIS ARRIVER »). 8 teams of 6x6 in two pools of 4 on 3 courts, matches and
   playoff rounds of 1 hour, every team in the bracket: 12 pool matches and 7 playoff matches. Resting after 2 matches, the day
   ends at 19:00; with a third match in a row for 4 teams it ends at 18:00. */
const rest8 = more => {
  const cats = [{ gender: 'Men', type: '6x6', n: 8, pools: [[1, 2, 3, 4], [5, 6, 7, 8]], set: { advAll: 8, rfmt: B3 } }];
  return Object.assign({ courts: 3, slot: 60, set: { b3Min: 60 }, cats }, more);
};
const longestRun = (ev, ms) => Math.max(1, ...app.poolRuns(ev, ms).map(r => r.ms.length));
const offGrid = (ev, pool) => pool.filter(m => (m.start - app.dayOpens(ev, 0)) % (ev.slot * app.MIN)).map(m => hm(m.start));
/* a schedule as a person reads it (a playoff seat holds the random id of the match it comes from: its label stands for it) */
const sched = ms => ms.map(m => [m.label || m.pool, m.home, m.away, hm(m.start), m.court, m.ref].join()).sort();

test('box unchecked: never 3 matches in a row, a whole match of rest after 2, and no pool match off the hour to call a wait a rest', () => {
  const { ev, ms, pool } = build(rest8({ end: '17:00' }));
  assert.equal(longestRun(ev, ms), 2);
  same(offGrid(ev, pool), [], 'pool matches off the grid');
  ev.divs[0].teams.forEach(t => {
    const mine = pool.filter(m => m.home === t || m.away === t).sort((a, b) => a.start - b.start);
    for (let i = 2; i < mine.length; i++) {
      const two = mine[i - 1].start === app.mEnd(mine[i - 2]);
      if (two) assert.ok(mine[i].start - app.mEnd(mine[i - 1]) >= app.mLen(mine[i - 1]), t + ' plays again at ' + hm(mine[i].start));
    }
  });
  assert.equal(app.objTerm(ev.report.v, 'thirds'), 0);
  assert.equal(end(ms), '18:00', 'the day this tournament has without a third match in a row');
  same(broken(ev, ms), []);
});

test('box checked on a day that fits: no third match in a row at all, the same schedule as with the box unchecked', () => {
  const off = build(rest8({ end: '18:00' }));
  const kept = sched(off.ms);
  const on = build(rest8({ end: '18:00', rules: { maxPlay: 3 } }));
  assert.equal(longestRun(on.ev, on.ms), 2);
  assert.equal(app.objTerm(on.ev.report.v, 'thirds'), 0);
  same(sched(on.ms), kept);
});

test('box checked on a day that does not fit: third matches in a row, back to back on the grid, and the day ends less late', () => {
  const { ev, ms, pool } = build(rest8({ end: '17:00', rules: { maxPlay: 3 } }));
  assert.equal(longestRun(ev, ms), 3);
  assert.ok(app.objTerm(ev.report.v, 'thirds') > 0);
  same(offGrid(ev, pool), [], 'back to back: every pool match on the hour');
  assert.equal(end(ms), '17:00', 'an hour sooner than with the box unchecked, and by closing time');
  assert.equal(app.objTerm(ev.report.v, 'lateMin'), 0);
  same(broken(ev, ms), []);
  /* the schedule on screen is the one the report describes, made again the way it was found */
  assert.equal(app.thirdsInRow(ev, ms).length, app.objTerm(ev.report.v, 'thirds'));
});

test('an option offered to the organizer never breaks a hard rule the schedule kept does not break', () => {
  /* the same tournament: a schedule that ended sooner by playing on a closed court was offered as « ends earlier » */
  const byCourt = [{ start: '09:00', end: '18:00' }, { start: '09:00', end: '12:00' }, { start: '09:00', end: '12:00' }];
  const { ev } = build({ courts: 3, slot: 45, dayCfg: [{ byCourt }], cats: [{ type: '2x2', n: 10, plan: [{ size: 5, len: 60 }, { size: 5 }] }] });
  const r = ev.report;
  r.alts.filter(a => !a.rec).forEach(a => {
    app.buildEvent(ev, r.base, a.sig);
    same(broken(ev, app.run('S.matches').filter(m => m.ev === ev.id)), [], 'option « ' + a.kind + ' »');
  });
});

test('while every schedule completed breaks a hard rule, the next layouts are completed too, until one breaks none', () => {
  /* five layouts in the order of their quick ranking; the hard rules each one breaks once completed (the quick ranking cannot see
     them): the first was completed already */
  const broken = [2, 1, 3, 0, 0];
  const run = max => {
    const cands = broken.map((hard, i) => ({ i, hard }));
    const full = [{ r: cands[0], v: app.objVec({ hard: cands[0].hard }) }];
    app.completeUntilSound(cands, full, r => full.push({ r, v: app.objVec({ hard: r.hard }) }), max);
    return full.map(f => f.r.i);
  };
  same(run(10), [0, 1, 2, 3], 'stops at the first schedule that breaks no rule, never completes one twice');
  same(run(1), [0, 1], 'never more than the number allowed');
  const sound = [{ r: {}, v: app.objVec({}) }];
  app.completeUntilSound([{ i: 9 }], sound, () => assert.fail('a schedule already breaks no rule'), 10);
});

test('the schedule kept is the one the report describes: its end, its matches without a referee', () => {
  const { ev, ms } = build(beach(4, [{ gender: 'Men', type: '2x2', n: 8 }, { gender: 'Women', type: '2x2', n: 6 }]));
  const me = ev.report.me;
  assert.equal(me.end, Math.max(...ms.map(m => app.mEnd(m))));
  assert.equal(me.noRef, ms.filter(m => !m.ref && !m.refSpec).length);
  same(ev.report.v, app.objective(ev, ms, app.objTerm(ev.report.v, 'minor') - app.objTerm(app.objective(ev, ms).v, 'minor')).v);
});

test('a layout that keeps the categories on their courts better than every layout ranked before it is completed too', () => {
  /* eight layouts in the order of the quick ranking, with their number of courts that change category */
  const cands = [3, 2, 4, 2, 1, 1, 0, 5].map((catChg, rank) => ({ rank, q: app.objVec({ catChg }) }));
  const ranks = l => l.map(r => r.rank);
  /* the two best are completed anyway; after them, the first with fewer changes than all before it, then the next such one */
  same(ranks(app.cleanestLayouts(cands, 2, 3)), [4, 6]);
  same(ranks(app.cleanestLayouts(cands, 2, 1)), [4], 'never more than the number asked');
  same(ranks(app.cleanestLayouts(cands, 7, 3)), [], 'none when the layouts already completed are the cleanest');
});

test('a category with longer matches: none of them runs past the closing of its court (courts 3 and 4 close at 13:00)', () => {
  /* the grid checks a court's hours with the 45-minute slot; a 60-minute match started at 12:15 ran to 13:15 on a closed court,
     and no warning said so */
  const byCourt = [0, 1, 2, 3].map(i => ({ start: '09:00', end: i < 2 ? '20:00' : '13:00' }));
  const { ev, ms } = build(beach(4, [{ type: '2x2', n: 10, set: { mlen: 60 } }], { end: '20:00', dayCfg: [{ byCourt }] }));
  same(broken(ev, ms).filter(r => /COURT|LATE/.test(r)), []);
});

test('two days: pool matches longer than the slot that do not fit in day 1 go to day 2, not after day 1 closes', () => {
  const { ev, ms } = build(beach(4, [{ type: '2x2', n: 12 }, { gender: 'Women', type: '2x2', n: 12, set: { mlen: 60 } }], { days: 2 }));
  same(broken(ev, ms).filter(r => /LATE_DAY|COURT/.test(r)), []);
});

test('a pool with longer matches: the playoffs rebuilt alone are the playoffs of the build', () => {
  /* the build used to place such a category again after its playoffs (a touch-up a rebuild alone could not repeat) */
  const { ev, ms } = build({ courts: 4, slot: 45, cats: [{ type: '2x2', n: 10, plan: [{ size: 5, len: 60 }, { size: 5 }] }] });
  const was = ms.filter(m => m.stage !== 'pool').map(m => [m.label, m.start, m.court].join()).sort();
  app.rebuildPlayoffs(ev);
  same(app.run('S.matches').filter(m => m.ev === ev.id && m.stage !== 'pool').map(m => [m.label, m.start, m.court].join()).sort(), was);
});

test('a Swiss pool: round 1 not before the start time of its category, and round 2 never right after a round that ends a team\'s run', () => {
  /* round 1 was reserved from the first slot of the day; a round over two slots let round 2 start right after it, where whatever
     pairs came out had a team 2 in a row (1 at most) */
  const cats = [{ type: '2x2', n: 4, set: { startAt: '10:30' }, plan: [{ size: 4, swiss: true, rounds: 3 }] }];
  const { ev, pool } = build(beach(1, cats, { set: { minGames: 0 }, rules: { maxPlay: 1 } }));
  assert.ok(pool.every(m => hm(m.start) >= '10:30'), 'a Swiss match before 10:30: ' + starts(pool));
  for (let r = 2; r <= 3; r++) {
    const last = Math.max(...pool.filter(m => m.swiss === r - 1).map(app.mEnd));
    const first = Math.min(...pool.filter(m => m.swiss === r).map(m => m.start));
    assert.ok(!app.backToBack(last, first), 'round ' + r + ' starts at ' + hm(first) + ', right after round ' + (r - 1));
  }
  assert.ok(!broken(ev, pool).includes('START_AT'));
});

test('a Swiss pool with matches longer than the slot: once given their real times, no round right after the one before', () => {
  /* the pools given their real lengths saw no team in a round not paired yet: each round moved right after the one before, and
     whatever pairs came out had a team 2 in a row (1 at most) */
  const cats = [{ type: '2x2', n: 4, set: { mlen: 30 }, plan: [{ size: 4, swiss: true, rounds: 3 }] }];
  const { pool } = build({ courts: 1, slot: 20, set: { minGames: 0 }, rules: { maxPlay: 1 }, cats });
  assert.ok(pool.some(m => app.mLen(m) > 20 * 60000), 'the matches are not longer than the slot');
  for (let r = 2; r <= 3; r++) {
    const last = Math.max(...pool.filter(m => m.swiss === r - 1).map(app.mEnd));
    const first = Math.min(...pool.filter(m => m.swiss === r).map(m => m.start));
    assert.ok(!app.backToBack(last, first), 'round ' + r + ' starts at ' + hm(first) + ', right after round ' + (r - 1));
  }
});

test('the default tournament: 12 teams of 6x6 on 4 courts from 9:00 to 18:00 end by closing time', () => {
  /* what a first-time organizer gets with the app's defaults (Rayan, 15 Dec. 2026: the defaults give a good schedule): 1-hour
     matches, 4 matches promised, so two pools of 6; their old order took 7 rounds and the final ended at 19:00 */
  const B25 = { early: 'b3-25-15', qf: 'b3-25-15', sf: 'b3-25-15', f: 'b3-25-15', cons: 'b3-25-15' };
  const cat = { gender: 'Coed', type: '6x6', n: 12, set: { fmt: 'f2-25', advAll: 8, rfmt: B25 } };
  const { ev, ms } = build({ courts: 4, slot: 60, set: { minGames: 4 }, cats: [cat] });
  assert.ok(end(ms) <= '18:00', 'the day ends at ' + end(ms));
  same(broken(ev, ms), []);
});

test('8 courts, 8 + 8 + 6 teams of 6x6 from 9:00 to 18:00: the day ends by closing time and every match starts on the hour', () => {
  /* 18.153 (the audit of Rayan's vacation; « Jamais après fermeture »): this day ended at 18:15, with pool matches at 11:15 and
     12:15 beside matches at 11:00 and 12:00. With every pool on the hour it ended at 19:00: the category of 6 ended its pools
     first and played its semi-finals beside the quarter-finals of the two others, so two of those waited an hour. Its semi-finals
     now go after them, in the hour its courts were left idle (courtStart, place-playoffs.js) */
  const B25 = { early: 'b3-25-15', qf: 'b3-25-15', sf: 'b3-25-15', f: 'b3-25-15', cons: 'b3-25-15' };
  /* as the creation window makes them: a main bracket of 8, and with 4 matches promised every team in it (pools of 4, 4 and 6) */
  const cat = (gender, n) => ({ gender, type: '6x6', n, set: { fmt: 'f2-25', minMode: 'po', advAll: 8, rfmt: B25 } });
  const spec = { courts: 8, slot: 60, rules: { refPair: true }, set: { minGames: 4, b3Min: 60 }, cats: [cat('Men', 8), cat('Women', 8), cat('Coed', 6)] };
  const { ev, ms } = build(spec);
  assert.ok(end(ms) <= '18:00', 'the day ends at ' + end(ms));
  same(starts(ms).filter(t => !t.endsWith(':00')), [], 'starts off the hour');
  same(broken(ev, ms), []);
});

test('pool matches shorter than the slot use the time they free: a pool of 4 in 30-minute matches on a grid of 1 hour', () => {
  const { ev, ms, pool } = build({ courts: 1, slot: 60, set: { minGames: 3 }, cats: [{ type: '2x2', n: 4, set: { mlen: 30 } }] });
  assert.ok(end(pool) <= '12:30', 'the pool ends at ' + end(pool));
  same(broken(ev, ms), []);
});

test('a start time between two slots is kept to the minute', () => {
  const cats = [{ type: '2x2', n: 4 }, { gender: 'Men', type: '2x2', n: 4, set: { startAt: '09:20' } }];
  const { ev, ms, pool } = build({ courts: 2, slot: 45, set: { minGames: 3 }, cats });
  const men = pool.filter(m => m.div === ev.divs[1].id);
  assert.equal(starts(men)[0], '09:20');
  same(broken(ev, ms), []);
});

test('every team gets the pool matches promised, and the same tournament always gives the same schedule', () => {
  const spec = beach(3, [{ gender: 'Men', type: '2x2', n: 7 }]);
  const sig = ms => ms.map(m => [m.stage, m.label, m.home, m.away, m.start, m.court, m.ref].join()).join(';'); /* ids are drawn */
  const first = build(spec);
  first.ev.divs.forEach(d =>
    d.teams.forEach(t => assert.ok(first.pool.filter(m => m.home === t || m.away === t).length >= 4, t + ' plays fewer than 4'))
  );
  assert.equal(sig(build(spec).ms), sig(first.ms), 'a second build of the same tournament');
});

test("an order typed by the organizer and Chris's order for a pool of 4 are played in that order", () => {
  /* a hard rule: the schedule never plays a pair of a fixed order before the pair ahead of it */
  const typed = [[3, 4], [1, 2], [2, 4], [1, 3], [2, 3], [1, 4]];
  const cat = { type: '2x2', n: 8, set: { advAll: 4 }, plan: [{ size: 4, seq: typed }, { size: 4 }] };
  const { ev, pool } = build(beach(4, [cat]));
  const d = ev.divs[0];
  d.pools.forEach(p => {
    const order = app.poolMatches(d, p).map(([a, b]) => [a, b].sort().join());
    const played = pool.filter(m => m.pool === p.id).sort((x, y) => x.start - y.start);
    const at = played.map(m => order.indexOf([m.home, m.away].sort().join()));
    at.forEach((k, i) => i && assert.ok(played[i].start === played[i - 1].start || k > at[i - 1], 'pool ' + p.id + ' plays ' + at));
  });
  same(app.poolMatches(d, d.pools[0]).map(([a, b]) => [d.pools[0].teams.indexOf(a) + 1, d.pools[0].teams.indexOf(b) + 1]), typed);
});

/* 18.153 (review): « Pause before a net change » moves matches after the judge has chosen, and only refused a move that broke a
   hard rule: with « Allow 3 matches in a row » it closed a team's rest on a day that ends well inside the hours */
test('« Pause before a net change » never makes a third match in a row', () => {
  const day = maxPlay => {
    const cats = [{ gender: 'Men', type: '6x6', n: 6 }, { gender: 'Women', type: '6x6', n: 6 }];
    const ev = tournament(app, { courts: 1, slot: 30, end: '20:00', rules: { maxPlay }, cats });
    const [M, W] = ev.divs;
    const at = (d, h, a, t) => ({ ev: ev.id, div: d.id, pool: 'A', stage: 'pool', home: d.teams[h], away: d.teams[a], court: 'Court 1', t });
    const list = [at(M, 0, 1, '09:00'), at(M, 0, 2, '09:30'), at(M, 0, 3, '10:30'), at(W, 0, 1, '11:00')];
    const made = app.run('(function (j, ev) { return JSON.parse(j).map(m => mkMatch(Object.assign(m, { start: at(dayTs(ev, 0), m.t) }))); })');
    const ms = made(JSON.stringify(list), ev);
    app.pauseBeforeNets(ev, ms);
    return [ms.map(m => hm(m.start)), app.thirdsInRow(ev, ms).length];
  };
  same(day(3), [['09:00', '09:30', '10:30', '11:10'], 0], 'the men keep their rest: the pause is taken after them');
  same(day(2), day(3), 'as with the box unchecked');
});

test('the checker of the hard rules names each fault put into a correct schedule', () => {
  const { ev, ms } = build(beach(4, [{ type: '2x2', n: 8, set: { advAll: 4, startAt: '09:45' } }]));
  same(broken(ev, ms), []);
  const pool = ms.filter(m => m.stage === 'pool').sort((a, b) => a.start - b.start);
  const fin = ms.find(m => m.label === 'F');
  const semi = ms.find(m => m.label === 'SF1');
  const with1 = (m, o) => ms.map(x => (x === m ? Object.assign({}, x, o) : x));
  const other = pool.find(m => m.start === pool[0].start && m !== pool[0]);
  const has = (l, rule) => assert.ok(broken(ev, l).includes(rule), rule + ' not named: ' + broken(ev, l));
  has(with1(other, { court: pool[0].court }), 'COURT_CLASH');
  has(with1(other, { home: pool[0].home }), 'TEAM_TWICE');
  has(with1(other, { ref: other.home }), 'REF_SELF');
  has(with1(fin, { start: semi.start }), 'DEP_ORDER');
  has(with1(semi, { start: pool[0].start }), 'PO_BEFORE_POOLS');
  has(with1(pool[0], { start: pool[0].start - 60 * 60000 }), 'START_AT');
  has(with1(pool[0], { start: app.at(app.dayTs(ev, 0), '07:00') }), 'COURT_CLOSED');
  has(ms.filter(m => m !== pool[0]), 'POOL_MISSING');
});

test('one crossed pool of 8 on 4 courts: 6 rounds, not 7, and 1 vs 2 still plays in the last one', () => {
  const ev = tournament(app, { courts: 4, slot: 45, set: { minGames: 4 }, cats: [{ gender: 'Men', type: '4x4', n: 8 }] });
  app.buildEvent(ev);
  const d = ev.divs[0];
  const pool = app.run('S.matches').filter(m => m.ev === ev.id && m.stage === 'pool');
  const rounds = [...new Set(pool.map(m => m.start))].sort((a, b) => a - b);
  assert.equal(rounds.length, 6);
  const [one, two] = d.pools[0].teams;
  const big = pool.find(m => [m.home, m.away].includes(one) && [m.home, m.away].includes(two));
  assert.equal(big.start, rounds[5]);
});

test("keepOrders: a schedule that changes one of Chris's orders is kept only for a day, a final or a referee, never for team courts", () => {
  const ev = tournament(app, { courts: 2, cats: [{ gender: 'Men', type: '6x6', n: 4 }] });
  app.makePools(ev.divs[0]);
  const pk = ev.divs[0].id + '/' + ev.divs[0].pools[0].id;
  const layout = rounds => ({ placed: rounds.map((s, si) => ({ pk, s, si })) });
  const kept = (changed, more) => {
    const full = [
      { r: layout([0, 1, 2, 3, 4, 5]), v: app.objVec({ end: 60, teamChg: 9 }) },
      { r: layout(changed), v: app.objVec(Object.assign({ end: 60, teamChg: 9 }, more)) }
    ];
    app.keepOrders(ev, ev.divs, full);
    return full.length;
  };
  const lastKept = [1, 0, 2, 3, 4, 5];
  const lastMoved = [5, 1, 2, 3, 4, 0];
  assert.equal(kept(lastKept, { teamChg: 0 }), 1, 'fewer court changes of the teams: the order stays');
  assert.equal(kept(lastKept, { end: 0 }), 2, 'a day that ends sooner: worth it');
  assert.equal(kept(lastMoved, { end: 0 }), 1, 'the last match of the pool never moves for that');
});

test('« Up to 4 matches without a referee » lets a pool end a round earlier, with no more than 4 of them', () => {
  /* 7 teams on 3 courts: the box changed nothing, the day ended an hour after closing time as without it */
  const endOf = noRefOk => {
    const cats = [{ gender: 'Men', type: '6x6', n: 7, set: { advAll: 8 } }];
    const ev = tournament(app, { courts: 3, slot: 60, end: '17:00', rules: { noRefOk }, set: { minGames: 4 }, cats });
    app.buildEvent(ev);
    const ms = app.S.matches.filter(m => m.ev === ev.id);
    return [app.hm(Math.max(...ms.map(app.mEnd))), ms.filter(m => m.stage === 'pool' && !m.ref).length <= 4];
  };
  same([endOf(''), endOf('few')], [['18:00', true], ['17:00', true]]);
});
