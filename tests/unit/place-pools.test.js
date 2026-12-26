/* Unit tests of js/sched/place-pools.js: what the pool placers plan for the referees (Chris's model: a free team for every pool
   match). The layouts themselves are judged through whole builds (build.test.js) and the bench. */
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { load, tournament, same } = require('./load.js');

const app = load('js/sched/place-pools.js');
const seq = n => Array.from({ length: n }, (_, i) => i + 1);
/* the most matches a category plays in one round of a layout */
const atOnce = (r, d) => {
  const n = {};
  r.placed.filter(x => x.div === d.id).forEach(x => (n[x.s] = (n[x.s] || 0) + 1));
  return Math.max(...Object.values(n));
};
const layouts = (ev, cap) => {
  const divs = ev.divs;
  const slots = app.slotsOf(ev);
  return [false, true].map(early => app.packPools(ev, divs, slots, early, cap));
};

test('a court per pool: a category that is one pool never plays more matches at once than its own free teams can referee', () => {
  /* 7 teams, 2 courts per referee team: 2 matches at once (4 play, 3 are free); a third court would have nobody */
  const spec = { courts: 6, rules: { refCourts: 2 }, cats: [{ type: '2x2', n: 7, pools: [seq(7)] }, { gender: 'Women', type: '2x2', n: 4, pools: [seq(4)] }] };
  const ev = tournament(app, spec);
  layouts(ev, 2).forEach(r => {
    assert.equal(r.placed.filter(x => x.div === ev.divs[0].id).length, 21, 'every match of the pool is placed');
    assert.equal(atOnce(r, ev.divs[0]), 2);
  });
});

test('a court per pool: a category of several pools never plays more matches at once than its free teams can referee', () => {
  /* 3 pools of 5, one court per referee team: 5 matches at once at most (10 play, 5 referee), even on 6 courts */
  const spec = { courts: 6, rules: { refCourts: 1 }, cats: [{ type: '2x2', n: 15, pools: [seq(5), seq(5).map(i => i + 5), seq(5).map(i => i + 10)] }] };
  const ev = tournament(app, spec);
  layouts(ev, 1).forEach(r => {
    assert.equal(r.placed.length, 30);
    assert.ok(atOnce(r, ev.divs[0]) <= 5, 'matches at once: ' + atOnce(r, ev.divs[0]));
  });
});

test('a court per pool: when the referees may come from the other categories, the whole tournament is counted together', () => {
  const spec = { courts: 6, rules: { refCourts: 1, refOther: true }, cats: [{ type: '2x2', n: 4, pools: [seq(4)] }, { gender: 'Women', type: '2x2', n: 8, pools: [seq(8)] }] };
  const ev = tournament(app, spec);
  layouts(ev, 1).forEach(r => {
    const n = {};
    r.placed.forEach(x => (n[x.s] = (n[x.s] || 0) + 1));
    /* 12 teams, one court per referee team: 4 matches at once at most (8 play, 4 referee) */
    assert.ok(Math.max(...Object.values(n)) <= 4, 'matches at once: ' + Math.max(...Object.values(n)));
  });
});

test('pool matches longer than the slot: a match goes to the court that takes it first rather than wait for its own', () => {
  /* longer matches were only pushed later on their own court, so a court left free never took them */
  const ev = tournament(app, { courts: 2, slot: 45, cats: [{ type: '2x2', n: 4, set: { mlen: 60 } }, { gender: 'Men', type: '2x2', n: 4, set: { mlen: 60 } }] });
  const [a, b] = ev.divs;
  app.makePools(a);
  app.makePools(b);
  const t = hhmm => app.at(app.dayTs(ev, 0), hhmm);
  const mk = (d, k, hhmm) => {
    const [h, w] = app.poolMatches(d, d.pools[0])[k];
    return { id: d.id + k, ev: ev.id, div: d.id, pool: d.pools[0].id, stage: 'pool', home: h, away: w, start: t(hhmm), court: 'Court 1' };
  };
  const ms = [mk(a, 0, '09:00'), mk(b, 0, '09:45')];
  app.retimePools(ev, ev.divs, ms);
  assert.equal(app.hm(ms[1].start), '09:00');
  assert.equal(ms[1].court, 'Court 2');
});

test('18.151 tighten: a pool of 8 placed in 8 rounds is placed again in the 6 it needs, within the rules', () => {
  /* 16 matches, each team 4 (the pairs of the men of 10 courts, 8/6/6 teams), 60-minute slots, 4 courts, 2 courts per referee team */
  const ev = tournament(app, { courts: 4, slot: 60, cats: [{ type: '6x6', n: 8, pools: [[1, 2, 3, 4, 5, 6, 7, 8]] }] });
  const d = ev.divs[0];
  const T = d.teams;
  const pairs = [[0, 6], [3, 5], [7, 1], [4, 2], [0, 5], [7, 2], [3, 6], [4, 1], [7, 5], [0, 2], [4, 6], [3, 1], [4, 5], [7, 6], [3, 2], [0, 1]];
  const r = { placed: pairs.map(([h, a], i) => ({ pk: 'k' + i, div: d.id, pool: 'A', h: T[h], a: T[a], s: Math.floor(i / 2), c: i % 2 })) };
  const slots = app.slotsOf(ev);
  const t = app.tighten(ev, ev.divs, slots, r);
  assert.ok(t, 'the pool got shorter');
  assert.equal(Math.max(...t.placed.map(x => x.s)), 5, '6 rounds');
  assert.equal(Math.max(...r.placed.map(x => x.s)), 7, 'the layout given is left as it was');
  const at = {};
  t.placed.forEach(x => [x.h, x.a].forEach(tm => (at[tm] = at[tm] || new Set()).add(x.s)));
  Object.values(at).forEach(A => {
    assert.equal(A.size, 4, 'never twice in a round');
    A.forEach(s => assert.ok(app.inRowSlots(A, s, slots) <= 2, 'never 3 in a row'));
  });
  const perRound = {};
  t.placed.forEach(x => (perRound[x.s] = (perRound[x.s] || 0) + 1));
  assert.ok(Object.values(perRound).every(k => k <= 3), 'never more at once than the free teams can referee');
  assert.equal(new Set(t.placed.map(x => x.s + ':' + x.c)).size, 16, 'one match per cell');
});

/* two pools of 4 of one category, each on its court for 6 rounds, 2 courts free beside them; 8 teams and 2 courts per referee
   team: 3 matches at once. plan: the rows of the category (a typed order goes there) */
const twoPoolsOf4 = plan => {
  const cat = { type: '6x6', n: 8, pools: [[1, 2, 3, 4], [5, 6, 7, 8]] };
  const ev = tournament(app, { courts: 4, slot: 60, rules: { refPair: true }, cats: [plan ? Object.assign(cat, { plan }) : cat] });
  const d = ev.divs[0];
  const pk = p => d.id + '/' + p.id;
  const placed = d.pools.flatMap((p, c) => app.poolMatches(d, p).map(([h, a], si) => ({ pk: pk(p), div: d.id, pool: p.id, h, a, s: si, c, si })));
  const slots = app.slotsOf(ev);
  const t = app.tighten(ev, ev.divs, slots, { placed, ordKeys: new Set(d.pools.map(pk)) });
  /* the round of each match of a pool, in the order of the pool */
  const rounds = p => t.placed.filter(x => x.pk === pk(p)).sort((x, y) => x.si - y.si).map(x => x.s);
  return { d, slots, t, rounds };
};
const inOrder = l => l.every((s, i) => !i || s >= l[i - 1]);

test("18.153 tighten: two pools of 4 in Chris's order: one gets shorter in its order, the other by keeping its last round only", () => {
  /* the order of a pool of 4 plays two matches at once in its 2nd and 4th rounds, and the category only 3 at once: both pools in
     their order cannot both end in round 5. Rayan, 13 Dec. 2026: a default order may change when that removes a round and keeps
     the same last round (2 vs 3, alone and after every other match) */
  const { d, slots, t, rounds } = twoPoolsOf4();
  assert.ok(t, 'a pool got shorter');
  const [A, B] = d.pools.map(rounds);
  assert.ok(inOrder(A) && Math.max(...A) === 4, 'pool A in its order, 5 rounds: ' + A);
  assert.equal(Math.max(...B), 4, 'pool B in 5 rounds too: ' + B);
  assert.ok(B.slice(0, 5).every(s => s < B[5]), 'pool B ends on its last match, alone: ' + B);
  assert.ok(!inOrder(B), 'pool B changed its order: ' + B);
  const at = {};
  t.placed.forEach(x => [x.h, x.a].forEach(tm => (at[tm] = at[tm] || new Set()).add(x.s)));
  Object.values(at).forEach(A => {
    assert.equal(A.size, 3, 'never twice in a round');
    A.forEach(s => assert.ok(app.inRowSlots(A, s, slots) <= 2, 'never 3 in a row'));
  });
  const perRound = {};
  t.placed.forEach(x => (perRound[x.s] = (perRound[x.s] || 0) + 1));
  assert.ok(Object.values(perRound).every(k => k <= 3), 'never more at once than the free teams can referee');
  assert.equal(new Set(t.placed.map(x => x.s + ':' + x.c)).size, 12, 'one match per cell');
});

test('18.153 tighten: an order the organizer typed is never changed, even where that would remove a round', () => {
  /* the same two pools, the second with the same order typed by the organizer: it stays in its 6 rounds */
  const typed = [[1, 4], [1, 3], [2, 4], [1, 2], [3, 4], [2, 3]];
  const { d, t, rounds } = twoPoolsOf4([{ size: 4 }, { size: 4, seq: typed }]);
  assert.ok(t, 'the other pool got shorter');
  d.pools.forEach(p => assert.ok(inOrder(rounds(p)), 'pool ' + p.id + ' plays its matches in rounds ' + rounds(p)));
  assert.equal(Math.max(...rounds(d.pools[1])), 5, 'the typed pool keeps its 6 rounds');
});

test('5 categories or more: the orders tried do not depend on how the browser sorts', () => {
  const orders = own => {
    const app = load('js/sched/place-pools.js');
    const ev = tournament(app, { courts: 6, cats: [{ n: 8 }, { n: 6 }, { n: 10 }, { n: 5 }, { n: 7 }] });
    ev.divs.forEach(d => app.makePools(d, ev));
    if (own) app.run(own);
    const got = [];
    app.tapeOrders(ev.divs, [10], list => (got.push(...list), list));
    return got.map(o => o.join());
  };
  /* another stable sort, one by one: the same answers for a true comparison, another number of questions */
  const bySteps = `Array.prototype.sort = function (f = (a, b) => (String(a) < String(b) ? -1 : 1)) {
    for (let i = 1; i < this.length; i++)
      for (let j = i; j > 0 && f(this[j - 1], this[j]) > 0; j--) [this[j - 1], this[j]] = [this[j], this[j - 1]];
    return this;
  }`;
  const here = orders();
  assert.ok(here.length > 10);
  same(orders(bySteps), here);
});
