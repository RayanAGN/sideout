/* Unit tests of js/sched/ledger.js: the hard rules about referees, and who may be in a bracket seat (the one definition the
   schedule check and the referee assigner both read). */
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { load, tournament, same } = require('./load.js');

const app = load('js/sched/ledger.js');
const spec = more => Object.assign({ courts: 4, cats: [{ type: '2x2', n: 8, pools: [[1, 2, 3, 4], [5, 6, 7, 8]] }] }, more);
const place = (ev, list) => {
  const d = ev.divs[0];
  const made = list.map(([h, a, hm, court, ref]) => {
    const pool = d.pools.find(p => p.teams.includes(d.teams[h - 1]));
    const o = { ev: ev.id, div: d.id, pool: pool.id, stage: 'pool', home: d.teams[h - 1], away: d.teams[a - 1], court: 'Court ' + court };
    return Object.assign(o, { start: app.at(app.dayTs(ev, 0), hm), ref: ref ? d.teams[ref - 1] : null });
  });
  return app.run('(function (j) { const l = JSON.parse(j).map(mkMatch); S.matches.push(...l); return l; })')(JSON.stringify(made));
};
const refRules = (ev, ms) => app.schedViolations(ev, ms).map(v => v.rule).filter(r => /^REF/.test(r));

test('a seat of a bracket may be any team it can turn out to be: a pool rank, a seed among all the pools, the winner of a match', () => {
  const ev = tournament(app, spec());
  const d = ev.divs[0];
  const byId = { q1: { id: 'q1', hs: 'A1', as: 'B2' } };
  same(app.seatTeams(byId, d, {}, 'A2'), d.pools[0].teams, 'a rank of pool A: any team of pool A');
  same(app.seatTeams(byId, d, {}, '#3'), d.teams, 'a seed among all the pools: any team of the category');
  same(app.seatTeams(byId, d, {}, 'W:q1'), d.teams, 'the winner of a match between pool A and pool B: any team of the two');
  same(app.seatTeams(byId, d, {}, ''), []);
});

test('a referee team covers at most the courts set at once, and never referees while it plays', () => {
  const two = tournament(app, spec({ rules: { refCourts: 2 } }));
  const ok = place(two, [[1, 2, '09:00', 1, 5], [3, 4, '09:00', 2, 5]]);
  same(refRules(two, ok), []);
  const one = tournament(app, spec({ rules: { refCourts: 1 } }));
  const over = place(one, [[1, 2, '09:00', 1, 5], [3, 4, '09:00', 2, 5]]);
  assert.ok(refRules(one, over).includes('REF_OVERCAP'));
  const plays = tournament(app, spec());
  const bad = place(plays, [[1, 2, '09:00', 1, 3], [3, 4, '09:00', 2, 5]]);
  assert.ok(refRules(plays, bad).includes('REF_PLAYS'));
});
