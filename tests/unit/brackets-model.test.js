/* Unit tests of js/sched/brackets-model.js: what the playoff brackets of a category are, before anything has a time or a court. */
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { load, tournament, same } = require('./load.js');

const app = load('js/sched/brackets-model.js');
const category = (n, set) => {
  const ev = tournament(app, { cats: [{ n, set }] });
  app.makePools(ev.divs[0]);
  return [ev, ev.divs[0]];
};
const labels = (ms, stage) => ms.filter(m => m.stage === stage).map(m => m.label);

test('shape of a bracket: matches per round and teams left, for 4, 6, 8 and 12 qualified teams', () => {
  const shape = n => app.bracketShape(n).map(r => [r.m, r.left]);
  same(shape(4), [[2, 4], [1, 2]]);
  same(shape(6), [[2, 8], [2, 4], [1, 2]], 'the two best seeds skip the first round');
  same(shape(8), [[4, 8], [2, 4], [1, 2]]);
  same(shape(12), [[4, 16], [4, 8], [2, 4], [1, 2]], 'the four best seeds skip the first round');
  same(shape(1), []);
});

test('the matches of a bracket of 4: two semi-finals fed by the pools, a final fed by the semi-finals', () => {
  const [ev, d] = category(8, { advAll: 4 });
  const ms = app.bracketsOf(ev, d);
  same(labels(ms, 'main'), ['SF2', 'SF1', 'F']);
  same(labels(ms, 'cons'), []);
  const f = ms.find(m => m.label === 'F');
  assert.ok(/^W:/.test(f.hs) && /^W:/.test(f.as), 'the final waits for the winners of the semi-finals');
  assert.ok(ms.filter(m => m.label !== 'F').every(m => /^@m/.test(m.hs) && /^@m/.test(m.as)), 'a semi-final seat is a pool rank');
  assert.ok(ms.every(m => !m.court && !m.start), 'no match of a new bracket has a court or a time');
});

test('a bracket of 6: the quarter-finals play only what the byes leave', () => {
  const [ev, d] = category(8, { advAll: 6 });
  same(labels(app.bracketsOf(ev, d), 'main'), ['QF2', 'QF1', 'SF2', 'SF1', 'F']);
});

test('consolation: a bracket of its own when at least 2 teams go to it, and the third place match when asked', () => {
  const [ev, d] = category(8, { advAll: 4, consAll: 4, third: true });
  const ms = app.bracketsOf(ev, d);
  same(labels(ms, 'cons').sort(), ['F', 'SF1', 'SF2']);
  assert.ok(labels(ms, 'main').includes('B'), 'match for the third place');
  same(app.consSeeds(category(8, { advAll: 4, consAll: 0 })[1]), []);
  assert.ok(ms.every((m, i) => !i || ms[i - 1].round <= m.round), 'listed round by round');
});

test('minutes of a playoff round: typed for the round, else the tournament best-of-3 length, else from the format', () => {
  const [ev, d] = category(8, { rfmt: { early: 'f1-25', qf: 'f2-21', sf: 'b3-21-15', f: 'b3-25-15', cons: 'f1-21' }, rdur: { qf: 35 } });
  same(['early', 'qf', 'sf', 'f', 'cons'].map(k => app.roundMin(d, k)), [25, 35, 50, 60, 20]);
  ev.b3Min = 45;
  same(['sf', 'f', 'cons'].map(k => app.roundMin(d, k)), [45, 45, 20], 'the best of 3 rounds take the tournament length');
});
