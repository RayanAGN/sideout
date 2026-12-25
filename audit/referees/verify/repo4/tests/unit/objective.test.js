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
  const order = ['hard', 'lateMin', 'end', 'finMax', 'finSum', 'pref', 'noRef', 'catChg', 'teamChg', 'net', 'breaks', 'minor'];
  same(
    app.OBJ_KEYS.filter(k => k !== 'lateN'),
    order
  );
  order.forEach((k, i) => {
    const worseLater = Object.fromEntries(order.slice(i + 1).map(x => [x, 999]));
    assert.ok(better(worseLater, { [k]: 1 }), 'one more of « ' + k + ' » loses to any amount of what comes after it');
  });
});

test('the number of late matches only decides between schedules that end as many minutes after closing time', () => {
  assert.ok(better({ lateMin: 15, lateN: 6 }, { lateMin: 30, lateN: 1 }), 'fewer minutes first, whatever the number of matches');
  assert.ok(better({ lateMin: 30, lateN: 1, end: 600 }, { lateMin: 30, lateN: 2, end: 540 }), 'then fewer late matches');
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
