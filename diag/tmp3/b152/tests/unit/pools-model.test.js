/* Unit tests of js/sched/pools-model.js: what the pools of a category are, before anything has a time or a court. */
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { load, tournament, same } = require('./load.js');

const app = load('js/sched/pools-model.js');
/* the pools of a category as team numbers (1 = first team registered), and the matches of a pool as pairs of places in the pool */
const sizes = d => d.pools.map(p => p.teams.length);
const places = (d, p) => app.poolMatches(d, p).map(([a, b]) => [p.teams.indexOf(a) + 1, p.teams.indexOf(b) + 1]);
const drawn = cats => {
  const ev = tournament(app, { cats });
  ev.divs.forEach(d => app.makePools(d));
  return ev.divs;
};

test('pool sizes: pools of about 4, the teams dealt in a snake', () => {
  const [seven, eight, five] = drawn([{ n: 7 }, { n: 8 }, { n: 5 }]);
  same(sizes(seven), [3, 4]);
  same(sizes(eight), [4, 4]);
  same(sizes(five), [5]);
  same(eight.pools.map(p => p.teams), [['c2t1', 'c2t4', 'c2t5', 'c2t8'], ['c2t2', 'c2t3', 'c2t6', 'c2t7']]);
});

test('pool sizes: the plan of the organizer wins when it adds up to the teams, and is ignored when it does not', () => {
  const [kept, ignored] = drawn([{ n: 9, plan: [{ size: 4 }, { size: 5 }] }, { n: 9, plan: [{ size: 4 }, { size: 4 }] }]);
  same(sizes(kept), [4, 5]);
  same(sizes(ignored), [5, 4], 'round(9 / 4) = 2 pools dealt in a snake, the plan for 8 teams is not used');
});

test('matches of a pool: everyone meets everyone once', () => {
  for (const n of [3, 4, 5, 6]) {
    const [d] = drawn([{ n, set: { poolCount: 1 } }]);
    const l = places(d, d.pools[0]);
    assert.equal(l.length, (n * (n - 1)) / 2, 'pool of ' + n);
    assert.equal(new Set(l.map(([a, b]) => Math.min(a, b) + '-' + Math.max(a, b))).size, l.length, 'no pair twice in a pool of ' + n);
  }
});

test("Chris's order for a pool of 4: 1 plays first, 2 vs 3 (who qualifies) last", () => {
  const [d] = drawn([{ n: 4 }]);
  same(places(d, d.pools[0]), [[1, 4], [1, 3], [2, 4], [1, 2], [3, 4], [2, 3]]);
  assert.equal(app.poolOrd(d, d.pools[0], app.poolMatches(d, d.pools[0])), true, 'the order is fixed');
});

test("Chris's order for a pool of 4 with one qualifier: 1 vs 2 last", () => {
  const [d] = drawn([{ n: 8, set: { advAll: 2 } }]);
  same(places(d, d.pools[0]), [[1, 3], [2, 4], [1, 4], [2, 3], [3, 4], [1, 2]]);
});

test('a pool of 3 has no fixed order, and its big match (1 vs 2) is not played first', () => {
  const [d] = drawn([{ n: 3 }]);
  const l = app.poolMatches(d, d.pools[0]);
  same(places(d, d.pools[0]), [[1, 3], [1, 2], [2, 3]]);
  assert.equal(app.poolOrd(d, d.pools[0], l), false);
});

test('an order typed by the organizer is kept as typed', () => {
  const typed = [[3, 4], [1, 2], [2, 4], [1, 3], [2, 3], [1, 4]];
  const [d] = drawn([{ n: 4, plan: [{ size: 4, seq: typed }] }]);
  same(places(d, d.pools[0]), typed);
  assert.equal(app.poolOrd(d, d.pools[0], app.poolMatches(d, d.pools[0])), true);
});

test('playoff places are shared between the pools by their size', () => {
  const [d] = drawn([{ n: 9, plan: [{ size: 4 }, { size: 5 }], set: { advAll: 4, consAll: 2 } }]);
  const q = app.poQuotas(d);
  same(q.qm, [2, 2]);
  assert.equal(q.qc.reduce((a, x) => a + x, 0), 2);
});

test('a pool of 6 where every team plays 4: 6 rounds of 2 matches, never 3 in a row, the same last round as before', () => {
  /* the old order needed 7 rounds on 2 courts with « max 2 in a row », so the default tournament of 12 teams ended an hour after
     closing time (Rayan, 13 Dec. 2026: a default order may be changed when that removes a round, its last round kept) */
  const [d] = drawn([{ n: 6, plan: [{ size: 6, games: 4 }] }]);
  const p = d.pools[0];
  const l = places(d, p);
  assert.equal(l.length, 12);
  const rounds = [0, 2, 4, 6, 8, 10].map(i => l.slice(i, i + 2));
  rounds.forEach(r => assert.equal(new Set(r.flat()).size, 4, 'a team twice in round ' + JSON.stringify(r)));
  for (let t = 1; t <= 6; t++) {
    const on = rounds.map(r => r.flat().includes(t));
    assert.equal(on.filter(Boolean).length, 4, 'team ' + t + ' plays 4');
    on.forEach((x, i) => assert.ok(!(x && on[i + 1] && on[i + 2]), 'team ' + t + ' plays 3 rounds in a row'));
  }
  same(rounds[5], [[1, 5], [4, 6]]);
});

test("Chris's order for a pool of 4 that sends 2 teams on: 1 vs 4 first, 2 vs 3 (the match that decides who goes on) last", () => {
  const [d] = drawn([{ n: 8 }]);
  d.pools.forEach(p => {
    same(places(d, p), [[1, 4], [1, 3], [2, 4], [1, 2], [3, 4], [2, 3]]);
    assert.equal(app.poolOrd(d, p, app.poolMatches(d, p)), true, 'a fixed order');
  });
});

test('the plans offered never hold a pool of more than 9 teams (Chris: a pool of 10 is 2 pools of 5)', () => {
  for (const G of [3, 4, 5, 8])
    for (const n of [10, 18, 19, 20, 27, 40])
      app.planIdeas(n, G).forEach(plan => plan.forEach(([, size]) => assert.ok(size <= 9, n + ' teams, ' + G + ' games: a pool of ' + size)));
  assert.ok(app.planIdeas(10, 4).some(plan => plan.length === 1 && plan[0][0] === 2 && plan[0][1] === 5));
});
