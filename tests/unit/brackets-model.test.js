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

test('a consolation shorter than the main bracket is played counted back from the final: its final in the round of the main final', () => {
  /* Chris: the consolation final and the main final line up. A consolation of 4 beside a main bracket of 8 used to play its
     semi-finals with the quarter-finals, and its final before the main semi-finals. */
  const [ev, d] = category(12, { advAll: 8, consAll: 4 });
  const rounds = app.playRounds(app.bracketsOf(ev, d)).map(l => l.map(m => (m.stage === 'cons' ? 'c' : '') + m.label.replace(/\d+$/, '')));
  same(rounds, [['QF', 'QF', 'QF', 'QF'], ['SF', 'SF', 'cSF', 'cSF'], ['F', 'cF']]);
  same(app.bracketsOf(ev, d).filter(m => m.stage === 'cons').map(m => m.round), [1, 1, 2], 'the consolation keeps its own rounds');
});

test('a consolation longer than the main bracket never makes the main bracket wait: its first round goes with the main first round', () => {
  const [ev, d] = category(14, { advAll: 4, consAll: 8 });
  const rounds = app.playRounds(app.bracketsOf(ev, d)).map(l => l.map(m => (m.stage === 'cons' ? 'c' : '') + m.label.replace(/\d+$/, '')));
  same(rounds, [['SF', 'SF', 'cQF', 'cQF', 'cQF', 'cQF'], ['F', 'cSF', 'cSF'], ['cF']]);
});

test('a quarter-final with no format of its own is played in the format it is timed with: the final\'s', () => {
  /* a category with no format for its quarter-finals (the app's own data always has one: normDiv copies the earlier rounds' format
     there): the quarter-finals were played in the earlier rounds' format (one set) and timed with the final's (a best of 3) */
  const [ev, d] = category(12, { advAll: 12, rfmt: { early: 'f1-21', f: 'b3-21-15' } });
  delete d.rfmt.qf;
  const qf = app.bracketsOf(ev, d).filter(m => /^QF/.test(m.label));
  assert.equal(qf.length, 4);
  same([...new Set(qf.map(m => m.fmt))], [app.rFmt(d, 'qf')]);
  same(app.rFmt(d, 'qf'), 'b3-21-15');
  assert.equal(app.roundMin(d, 'qf'), app.fmtMinutes('b3-21-15'));
  same([...new Set(app.bracketsOf(ev, d).filter(m => /^R16/.test(m.label)).map(m => m.fmt))], ['f1-21'], 'the earlier rounds keep theirs');
});
