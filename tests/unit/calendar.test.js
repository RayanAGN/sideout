/* Unit tests of js/sched/calendar.js: the days, the court hours, the pauses and the grid of time slots. */
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { load, tournament, same } = require('./load.js');

const app = load('js/sched/calendar.js');
const hm = t => app.hm(t);
/* 3 courts 09:00-12:00 with matches of 45 minutes; court 2 opens at 09:45, court 3 closes at 11:00, a pause 10:30-11:00 */
const HOURS = [{ start: '09:00', end: '12:00' }, { start: '09:45', end: '12:00' }, { start: '09:00', end: '11:00' }];
const gym = cats =>
  tournament(app, {
    courts: 3,
    end: '12:00',
    slot: 45,
    dayCfg: [{ pauses: [{ start: '10:30', end: '11:00' }], byCourt: HOURS }],
    cats: cats || [{ n: 8 }]
  });

test('court hours: a court with hours of its own keeps them, the others follow the day', () => {
  const ev = gym();
  same([0, 1, 2].map(i => app.courtWin(ev, 0, i)), HOURS);
  same(app.courtWin(tournament(app, { courts: 2 }), 0, 1), { start: '09:00', end: '18:00' }, 'no hours of its own: the hours of the day');
  same(app.lastCourts(ev, 0), [0, 1], 'after closing time only the courts that close last go on');
  assert.equal(app.closesLast(ev, 0, 2), false);
  assert.equal(app.evCourts(ev), 3);
});

test('pauses: read from the day, in order, and a match that would run into one is told', () => {
  const ev = gym();
  same(app.pausesOn(ev, 0).map(p => [hm(p.s), hm(p.e)]), [['10:30', '11:00']]);
  const at = s => app.at(ev.date, s);
  assert.equal(app.pauseHit(ev, at('09:45'), 45 * app.MIN), null);
  assert.ok(app.pauseHit(ev, at('10:00'), 45 * app.MIN), 'a match 10:00-10:45 runs into the pause');
});

test('slots of a day: only the courts open for the whole match, no slot over a pause, play resumes when the pause ends', () => {
  const ev = gym();
  const day = app.slotsOf(ev).filter(s => !s.over);
  same(day.map(s => [hm(s.t), s.avail]), [['09:00', [0, 2]], ['09:45', [0, 1, 2]], ['11:00', [0, 1]]]);
});

test('slots after closing time: marked over, on the courts that close last only', () => {
  const ev = gym();
  const late = app.slotsOf(ev).filter(s => s.over);
  same([hm(late[0].t), late[0].avail], ['11:45', [0, 1]]);
  assert.equal(app.slotsOf(ev).length, app.GRID_SLOTS);
});

test('start time per category: the first slot a category may play in; a pool can start later than its category', () => {
  const ev = gym([{ n: 8 }, { n: 8, set: { startAt: '09:30' } }, { n: 8, plan: [{ size: 4 }, { size: 4, startAt: '11:00' }] }]);
  ev.divs.forEach(d => app.makePools(d));
  const slots = app.slotsOf(ev);
  const [open, later, planned] = ev.divs;
  assert.equal(app.startSlot(slots, open), 0);
  assert.equal(hm(slots[app.startSlot(slots, later)].t), '09:45', 'the first slot at or after 09:30');
  assert.equal(app.startSlot(slots, planned), 0, 'the category starts with its first pool');
  assert.equal(hm(slots[app.startSlot(slots, planned, planned.pools[1])].t), '11:00');
});

test('net height of a category: from its gender and type unless the organizer chose one', () => {
  const cats = [{ gender: 'Men', type: '6x6', n: 4 }, { gender: 'Coed', type: '6x6', n: 4 }, { gender: 'Women', type: '2x2', n: 4, set: { net: '2.15' } }];
  const ev = tournament(app, { cats });
  same(ev.divs.map(d => app.netH(d)), ['2.43', '2.35', '2.15']);
});

test('the earliest time a court can take a match: its own hours, past a pause, and the next day rather than the evening', () => {
  const ev = gym();
  const t = hhmm => app.at(app.dayTs(ev, 0), hhmm);
  const L = 45 * app.MIN;
  assert.equal(hm(app.courtFit(ev, 1, t('09:00'), L)), '09:45', 'court 2 opens at 09:45');
  assert.equal(hm(app.courtFit(ev, 0, t('10:00'), L)), '11:00', 'a match would run into the pause 10:30-11:00');
  assert.equal(app.courtFit(ev, 2, t('10:30'), L), Infinity, 'court 3 closes at 11:00, the last day: never after it');
  assert.equal(hm(app.courtFit(ev, 0, t('11:30'), L)), '11:30', 'the court that closes last keeps going after closing time');
  const two = tournament(app, { courts: 2, days: 2, end: '12:00', slot: 45, cats: [{ n: 8 }] });
  const t2 = app.courtFit(two, 0, app.at(app.dayTs(two, 0), '11:30'), L);
  assert.equal(app.dayIndex(two, t2), 1, 'not the last day: the next morning');
  assert.equal(hm(t2), '09:00');
});

test('the earliest a match may start by the start times asked: its pool on day 1, each team every day', () => {
  const ev = tournament(app, { courts: 2, slot: 45, cats: [{ n: 8, pools: [[1, 2, 3, 4], [5, 6, 7, 8]], plan: [{ size: 4 }, { size: 4, startAt: '11:00' }] }] });
  const d = ev.divs[0];
  const t = hhmm => app.at(app.dayTs(ev, 0), hhmm);
  const m = { div: d.id, pool: 'B', stage: 'pool', home: d.teams[4], away: d.teams[5] };
  assert.equal(hm(app.startFloor(ev, m, t('09:00'))), '11:00');
  app.run('S.teams')[d.teams[5]].notBefore = '12:15';
  assert.equal(hm(app.startFloor(ev, m, t('09:00'))), '12:15');
  assert.equal(hm(app.startFloor(ev, m, t('13:00'))), '13:00');
});

test('« Never change nets »: the net heights take the courts their categories asked for, and share the courts that close early', () => {
  const cats = [{ gender: 'Men', type: '6x6', n: 8 }, { gender: 'Women', type: '6x6', n: 6 }];
  const courts = (more, women) => {
    const two = [cats[0], Object.assign({}, cats[1], women)];
    const ev = tournament(app, Object.assign({ courts: 6, set: { netMode: 'never' }, cats: two }, more));
    return ev.divs.map(d => [...app.netAllow(ev)[d.id]].map(c => c + 1));
  };
  same(courts(), [[1, 2, 3, 4], [5, 6]], 'the men from court 1');
  same(courts({}, { set: { prefCourts: [0, 1] } }), [[3, 4, 5, 6], [1, 2]], 'the women asked for courts 1 and 2');
  const byCourt = [0, 1, 2, 3, 4, 5].map(i => ({ start: '09:00', end: i < 4 ? '18:00' : '13:00' }));
  same(courts({ dayCfg: [{ byCourt }] }), [[1, 2, 5], [3, 4, 6]], 'one court that closes at 13:00 each');
});
