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
  /* review of pass 3: longer matches were only pushed later on their own court, so a court left free never took them */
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
