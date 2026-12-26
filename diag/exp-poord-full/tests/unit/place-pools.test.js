/* Unit tests of js/sched/place-pools.js: what the pool placers plan for the referees (Chris's model: a free team for every pool
   match). The layouts themselves are judged through whole builds (build.test.js) and the bench. */
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { load, tournament } = require('./load.js');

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

test("18.153 tighten: a pool of 4 in Chris's order gets shorter too, and is still played in that order", () => {
  /* two pools of 4 of one category, each on its court for 6 rounds, 2 courts free beside them; 8 teams and 2 courts per referee
     team: 3 matches at once. The order of a pool of 4 has its first two matches share a team, so 5 rounds is the fewest */
  const ev = tournament(app, { courts: 4, slot: 60, rules: { refPair: true }, cats: [{ type: '6x6', n: 8, pools: [[1, 2, 3, 4], [5, 6, 7, 8]] }] });
  const d = ev.divs[0];
  const pk = p => d.id + '/' + p.id;
  const placed = d.pools.flatMap((p, c) => app.poolMatches(d, p).map(([h, a], si) => ({ pk: pk(p), div: d.id, pool: p.id, h, a, s: si, c, si })));
  const r = { placed, ordKeys: new Set(d.pools.map(pk)) };
  const slots = app.slotsOf(ev);
  const t = app.tighten(ev, ev.divs, slots, r);
  assert.ok(t, 'a pool got shorter');
  const rounds = p => t.placed.filter(x => x.pk === pk(p)).sort((x, y) => x.si - y.si).map(x => x.s);
  assert.equal(Math.min(...d.pools.map(p => Math.max(...rounds(p)))), 4, 'the shorter pool ends in round 5');
  d.pools.forEach(p => rounds(p).forEach((s, i, l) => i && assert.ok(s >= l[i - 1], 'pool ' + p.id + ' plays its matches in rounds ' + l)));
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
