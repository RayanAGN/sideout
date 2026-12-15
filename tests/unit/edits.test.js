/* Unit tests of js/sched/edits.js: the tools that change a schedule after it was generated ask the same referee assigner and the
   same playoff placer as a build. */
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { load, tournament, same } = require('./load.js');

const app = load('js/sched/edits.js');
const B3 = { early: 'b3-21-15', qf: 'b3-21-15', sf: 'b3-21-15', f: 'b3-21-15', cons: 'b3-21-15' };
const spec = { courts: 4, slot: 45, set: { minGames: 3, b3Min: 60 } };
spec.cats = [{ gender: 'Men', type: '2x2', n: 8, set: { rfmt: B3 } }, { gender: 'Women', type: '2x2', n: 6, set: { rfmt: B3 } }];
const mine = ev => app.run('S.matches').filter(m => m.ev === ev.id);
/* a schedule whatever the ids of its matches: « the winner of match X » reads as the label of X */
const sig = l => {
  const seat = sp => (/^[WL]:/.test(sp || '') ? sp.slice(0, 2) + l.find(m => m.id === sp.slice(2)).label : sp);
  return l.map(m => [m.div, m.label || m.pool, m.home, m.away, seat(m.hs), seat(m.as), m.start, m.court, m.ref, seat(m.refSpec)].join()).sort();
};
const refRules = ev => app.schedViolations(ev, mine(ev)).map(v => v.rule).filter(r => /^REF|TEAM_MAYBE/.test(r));

test('the playoffs rebuilt alone are the playoffs of the build, referees included', () => {
  const ev = tournament(app, spec);
  app.buildEvent(ev);
  const was = sig(mine(ev));
  app.rebuildPlayoffs(ev);
  same(sig(mine(ev)), was);
});

test('the playoffs rebuilt alone name the referees of the build, where the pool duties were shared out after the playoffs had theirs', () => {
  /* the build named the playoff referees together with the pool referees, then shared the pool duties equally; « rebuild the
     playoffs » named them on the shared duties: the same playoffs got other referees */
  const ev = tournament(app, {
    courts: 6,
    end: '21:00',
    set: { minGames: 3 },
    cats: [
      { gender: 'Women', type: '2x2', n: 4 },
      { gender: 'Coed', type: '4x4', n: 5 },
      { gender: 'Men', type: '6x6', n: 4, set: { mlen: 60 } },
      { gender: 'Women', type: '6x6', n: 4, set: { mlen: 60 } }
    ]
  });
  app.buildEvent(ev);
  const was = sig(mine(ev));
  app.rebuildPlayoffs(ev);
  same(sig(mine(ev)), was);
});

test('a category redone on its own: every pool match keeps a referee who is free then', () => {
  const ev = tournament(app, spec);
  app.buildEvent(ev);
  assert.ok(app.relayApply(ev, ev.divs[1]));
  assert.equal(mine(ev).filter(m => m.stage === 'pool' && !m.ref).length, 0);
  same(refRules(ev), []);
});

test('a team that leaves: its referee duties go to teams that are free then', () => {
  const ev = tournament(app, spec);
  app.buildEvent(ev);
  const d = ev.divs[0];
  const gone = d.teams[2];
  app.absentTeam(ev, d, gone);
  assert.equal(mine(ev).filter(m => m.ref === gone).length, 0);
  same(refRules(ev), []);
});
