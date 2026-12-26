/* Unit tests of js/sched/objective.js: the one judgment of a schedule. The order of the priorities, on vectors made by hand; then
   what the judge measures on a small schedule placed by hand. */
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { load, tournament, same } = require('./load.js');

const app = load('js/sched/objective.js');
const better = (a, b) => app.objCmp(app.objVec(a), app.objVec(b)) < 0;
/* pool matches of the first category at given times and courts: [home, away, 'HH:MM', court number, referee] (teams as numbers) */
const place = (ev, list) => {
  const d = ev.divs[0];
  const made = list.map(([h, a, hm, court, ref]) => {
    const o = { ev: ev.id, div: d.id, pool: d.pools[0].id, stage: 'pool', home: d.teams[h - 1], away: d.teams[a - 1], court: 'Court ' + court };
    return Object.assign(o, { start: app.at(app.dayTs(ev, 0), hm), ref: ref ? d.teams[ref - 1] : null });
  });
  return app.run('(function (j) { const l = JSON.parse(j).map(mkMatch); S.matches.push(...l); return l; })')(JSON.stringify(made));
};
const pool4 = more => Object.assign({ courts: 2, end: '12:00', cats: [{ type: '2x2', n: 4, pools: [[1, 2, 3, 4]] }] }, more);

test('the order of the priorities: each one wins over everything after it', () => {
  const order = ['hard', 'lateMin', 'thirds', 'lateN', 'end', 'finMax', 'finSum', 'pref', 'noRef', 'catChg', 'teamChg', 'net'];
  order.push('breaks', 'minor');
  same(app.OBJ_KEYS, order);
  order.forEach((k, i) => {
    const worseLater = Object.fromEntries(order.slice(i + 1).map(x => [x, 999]));
    assert.ok(better(worseLater, { [k]: 1 }), 'one more of « ' + k + ' » loses to any amount of what comes after it');
  });
});

test('the number of late matches only decides between schedules that end as many minutes after closing time', () => {
  assert.ok(better({ lateMin: 15, lateN: 6 }, { lateMin: 30, lateN: 1 }), 'fewer minutes first, whatever the number of matches');
  assert.ok(better({ lateMin: 30, lateN: 1, end: 600 }, { lateMin: 30, lateN: 2, end: 540 }), 'then fewer late matches');
});

/* 18.153 (Rayan, 26 Dec. 2026: « Ajoute une option d'autoriser 3 matchs de suite, mais ça ne devrait JAMAIS ARRIVER ») */
test('a third match in a row is a last resort: it loses to any schedule without one, unless it ends less late after closing time', () => {
  assert.ok(better({ end: 600 }, { thirds: 1, end: 480 }), 'inside the hours: never a third match in a row to end earlier');
  assert.ok(better({ lateMin: 15, thirds: 4 }, { lateMin: 30 }), 'fewer minutes after closing time first');
  assert.ok(better({ lateMin: 30, thirds: 1 }, { lateMin: 30, thirds: 2, end: 1 }), 'then as few of them as possible');
  assert.ok(better({ lateMin: 30, lateN: 5 }, { lateMin: 30, lateN: 1, thirds: 1 }), 'never one to have fewer matches after closing time');
  assert.ok(better({ thirds: 9 }, { hard: 1 }), 'and never a hard rule broken for it');
});

test('the judge counts the third matches in a row of a schedule only when 3 in a row are allowed, and of a pool layout only in the search that aims at 3', () => {
  const games = [[1, 2, '09:00', 1, 3], [1, 3, '09:30', 1, 2], [1, 4, '10:00', 1, 3], [2, 3, '10:30', 1, 4]];
  const cells = d => games.map(([h, a], s) => ({ h: d.teams[h - 1], a: d.teams[a - 1], div: d.id, pool: 'A', pk: d.id + '/A', s, c: 0 }));
  /* aim: how many matches in a row the search of the build aims at (BUILD.inRow, set by build.js for its second search) */
  const quick = (ev, aim) => {
    const r = { placed: cells(ev.divs[0]), wait: 0 };
    app.run('(function (aim) { BUILD = newBuild(); BUILD.inRow = aim; })')(aim || 0);
    app.quickScore(ev, ev.divs, app.slotsOf(ev), r);
    app.run('BUILD = null');
    return app.objTerm(r.q, 'thirds');
  };
  const allowed = tournament(app, pool4({ rules: { maxPlay: 3 } }));
  const o = app.objective(allowed, place(allowed, games));
  assert.equal(o.thirds, 1, 'team 1 at 10:00');
  assert.equal(app.objTerm(o.v, 'thirds'), 1);
  assert.equal(quick(allowed, 3), 1, 'the same count on the grid, before the playoffs exist, in the search that aims at 3');
  /* review of 18.153: the first search aims at 2 and gives every pool its rest when the real times are set (retimePools), so it
     ranks the layouts as with the box unchecked: a day that fits gets the very same schedule */
  assert.equal(quick(allowed), 0, 'the first search of a build: as with the box unchecked');
  const strict = tournament(app, pool4());
  const o2 = app.objective(strict, place(strict, games));
  assert.equal(o2.thirds, 0, 'box unchecked: the term is always 0');
  assert.equal(app.objTerm(o2.v, 'hard') - app.objTerm(o.v, 'hard'), 1, 'the match breaks the hard rule instead');
  assert.equal(quick(strict), 0);
});

test('a hard rule broken is worse than ending late, and ending late worse than a match without a referee', () => {
  assert.ok(better({ lateMin: 120 }, { hard: 1 }));
  assert.ok(better({ noRef: 5 }, { lateMin: 5 }));
  assert.ok(better({ teamChg: 9, catChg: 9, breaks: 9 }, { noRef: 1 }));
});

test('only the first terms asked for are compared: a later start is never suggested for a tie-breaker', () => {
  const a = app.objVec({ end: 500, minor: 3 });
  const b = app.objVec({ end: 500, minor: 9 });
  assert.equal(app.objCmp(a, b, app.OBJ_MAIN), 0);
  assert.ok(app.objCmp(a, b) < 0);
});

test('what the judge measures on a schedule: minutes past closing, the end, matches without a referee, court changes of the teams', () => {
  const ev = tournament(app, pool4());
  /* 6 matches of 30 minutes; the last one ends at 12:30, half an hour after closing time; team 1 changes court once */
  const list = [[1, 2, '09:00', 1, 3], [3, 4, '09:30', 1, 1], [1, 3, '10:00', 2, 2], [2, 4, '10:30', 1, 1], [1, 4, '11:00', 2, 3], [2, 3, '12:00', 1, null]];
  const o = app.objective(ev, place(ev, list));
  assert.equal(o.lateMin, 30);
  assert.equal(o.lateN, 1);
  assert.equal(o.end, 210, 'minutes after the opening');
  assert.equal(o.noRef, 1);
  assert.equal(o.catChg, 0);
  assert.ok(o.teamChg > 0);
  assert.equal(app.objTerm(o.v, 'lateMin'), 30);
});

/* Two categories with two net heights on 2 courts. The men play twice on court 1; the women play twice on court 2 and once more:
   on court 1 right after the men (a net change, the day ends at 10:30), or on their own court at the time given. */
const nets = (netMode, third) => {
  const ev = tournament(app, { courts: 2, end: '13:00', set: { netMode }, cats: [{ gender: 'Men', n: 2 }, { gender: 'Women', n: 4 }] });
  const [men, women] = ev.divs;
  const mk = (d, h, a, hm, court) => {
    const o = { ev: ev.id, div: d.id, pool: 'A', stage: 'pool', home: d.teams[h - 1], away: d.teams[a - 1], court: 'Court ' + court };
    return Object.assign(o, { start: app.at(app.dayTs(ev, 0), hm), ref: null });
  };
  const list = [mk(men, 1, 2, '09:00', 1), mk(men, 1, 2, '09:30', 1), mk(women, 1, 2, '09:00', 2), mk(women, 3, 4, '09:30', 2)];
  list.push(third === 'mixed' ? mk(women, 1, 3, '10:00', 1) : mk(women, 1, 3, third, 2));
  const made = app.run('(function (j) { const l = JSON.parse(j).map(mkMatch); S.matches.push(...l); return l; })')(JSON.stringify(list));
  return app.objective(ev, made);
};

test('« Limit net changes » keeps its strength: a net change on a court is worth a time slot and a half of the day', () => {
  const mixed = nets('few', 'mixed');
  const oneSlotLater = nets('few', '10:30');
  const twoSlotsLater = nets('few', '11:00');
  assert.equal(app.objTerm(mixed.v, 'hard'), app.objTerm(oneSlotLater.v, 'hard'), 'the same rules broken: the times decide');
  assert.equal(mixed.net, 1);
  assert.equal(oneSlotLater.net, 0);
  assert.ok(app.objCmp(oneSlotLater.v, mixed.v) < 0, 'no net change wins when the day ends one time slot later');
  assert.ok(app.objCmp(mixed.v, twoSlotsLater.v) < 0, 'not when it ends two time slots later');
});

test('without « Limit net changes », a court with another net height only breaks a tie', () => {
  assert.ok(app.objCmp(nets('', 'mixed').v, nets('', '10:30').v) < 0, 'the day that ends sooner wins, net change or not');
  const a = app.objVec({ end: 600, minor: app.MINOR.net });
  assert.equal(app.objCmp(a, app.objVec({ end: 600 }), app.OBJ_MAIN), 0, 'a net change is in the tie-breakers');
});

test('long breaks follow the longest break the tournament allows (2 rounds unless it holds another number)', () => {
  /* team 1 plays at 09:00 and 11:00: three rounds of break between its two matches */
  const list = [[1, 2, '09:00', 1, 3], [3, 4, '09:30', 1, 2], [2, 3, '10:00', 1, 4], [2, 4, '10:30', 1, 3], [1, 3, '11:00', 1, 2]];
  const usual = tournament(app, pool4());
  assert.equal(app.objective(usual, place(usual, list)).breaks, 1);
  const more = tournament(app, pool4({ rules: { maxBreak: 3 } }));
  assert.equal(app.objective(more, place(more, list)).breaks, 0);
});

test('18.127: a pool match away from its category\'s block of courts is a stray (Chris\'s grids: none)', () => {
  /* a category of 8 matches over 2 rounds needs 4 courts: on courts 1 to 4, none is a stray; one on court 5 instead is one */
  const cell = (c, s) => ({ div: 'M', c, s });
  const clean = [1, 2, 3, 4].flatMap(c => [cell(c, 0), cell(c, 1)]);
  const odd = clean.slice(0, 7).concat([cell(5, 1)]);
  const n = l => app.strayMatches(l, x => x.div, x => x.c, x => x.s);
  assert.equal(n(clean), 0);
  assert.equal(n(odd), 1);
});
