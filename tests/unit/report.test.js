/* Unit tests of js/sched/report.js: what the organizer is told about a schedule. Here: when a later start is worth looking for. */
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { load, tournament } = require('./load.js');

const app = load('js/sched/report.js');
const built = spec => {
  const ev = tournament(app, spec);
  app.buildEvent(ev);
  return ev;
};
const NONE = { teams3: 0, changes: 0, noRef: 0, prefOver: 0, late: 0 };

test('a later start is looked for when the only fault of the schedule is to end after closing time', () => {
  /* 10 teams on 2 courts until 13:00: the day cannot end on time */
  const ev = built({ courts: 2, end: '13:00', cats: [{ type: '2x2', n: 10 }] });
  assert.ok(ev.report.me.late > 0, 'the schedule ends ' + ev.report.me.late + ' minutes after closing time');
  ev.report.me = Object.assign({}, ev.report.me, NONE, { late: ev.report.me.late });
  assert.ok(app.delayTries(ev).length > 0);
});

test('no later start is looked for when the schedule has no compromise, or once the organizer picked another option', () => {
  const ev = built({ courts: 4, cats: [{ type: '2x2', n: 8 }] });
  ev.report.me = Object.assign({}, ev.report.me, NONE);
  assert.equal(app.delayTries(ev).length, 0);
  ev.report.me.noRef = 1;
  assert.ok(app.delayTries(ev).length > 0);
  ev.report.picked = true;
  assert.equal(app.delayTries(ev).length, 0);
});

test('a later start tried gives the measures and the vector the judge compares with those of the schedule kept', () => {
  const ev = built({ courts: 3, cats: [{ type: '2x2', n: 6 }, { gender: 'Women', type: '2x2', n: 6 }] });
  const kept = JSON.stringify(app.run('S.matches').map(m => [m.id, m.start, m.court, m.ref]));
  const x = app.probeStart(ev, ev.divs[1], '10:00', true);
  assert.equal(x.v.length, app.OBJ_KEYS.length);
  assert.ok(x.me.end >= ev.report.me.end - 0, 'starting a category later does not end this day sooner');
  assert.equal(JSON.stringify(app.run('S.matches').map(m => [m.id, m.start, m.court, m.ref])), kept, 'the trial leaves no trace');
  assert.equal(ev.divs[1].startAt, undefined);
});

test('with « Never change the net », the matches on a court of another net height are counted on the schedule as it is', () => {
  /* men (high net) and women (low net) on 4 courts: each net height gets its own courts */
  const cats = [
    { gender: 'Men', type: '2x2', n: 6 },
    { gender: 'Women', type: '2x2', n: 6 }
  ];
  const ev = built({ courts: 4, set: { netMode: 'never' }, cats });
  assert.equal(app.netOff(ev), 0, 'the schedule as generated keeps the nets apart');
  /* the organizer moves a men's match to a court of the women by hand */
  const ms = app.run('S.matches');
  const theirs = ms.find(m => m.div === 'c2').court;
  ms.find(m => m.div === 'c1').court = theirs;
  assert.equal(app.netOff(ev), 1);
  ev.netMode = 'few';
  assert.equal(app.netOff(ev), 0, 'asked only with « Never change the net »');
});
