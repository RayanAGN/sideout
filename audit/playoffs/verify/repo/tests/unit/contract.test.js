/* Unit tests of js/sched/contract.js: one reader per organizer setting, each with the default the app gives a new tournament. */
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { load, tournament, same } = require('./load.js');

const app = load('js/sched/contract.js');
const withRules = rules => {
  const ev = tournament(app, {});
  ev.rules = rules;
  return ev;
};

test('courts per referee team: the number of the tournament, between 1 and 3', () => {
  assert.equal(app.refCap(withRules({ refCourts: 1 })), 1);
  assert.equal(app.refCap(withRules({ refCourts: 3 })), 3);
  assert.equal(app.refCap(withRules({ refCourts: 7 })), 3);
});

test('courts per referee team: a tournament with no number gets the default of a new tournament (2), as the screen shows', () => {
  assert.equal(app.DEF_RULES.refCourts, 2);
  assert.equal(app.refCap(withRules({})), 2);
  assert.equal(app.refCap(tournament(app, {})), 2);
});

test('« each team takes 2 courts » means at least 2 courts per referee team, whatever the number says', () => {
  assert.equal(app.refCap(withRules({ refPair: true, refCourts: 1 })), 2);
  assert.equal(app.refCap(withRules({ refPair: true, refCourts: 3 })), 3);
});

test('the rules that are switches: off unless the tournament says so, except « teams with 2 breaks referee first »', () => {
  const plain = tournament(app, {});
  assert.equal(app.refPair(plain), false);
  assert.equal(app.refWide(plain), false);
  assert.equal(app.refRest(plain), true);
  assert.equal(app.refRest(withRules({ refPreferBreak: false })), false);
});

test('max matches in a row: the number of the tournament, never under 1, the default without one', () => {
  assert.equal(app.maxPlay(withRules({ maxPlay: 3 })), 3);
  assert.equal(app.maxPlay(withRules({})), app.DEF_RULES.maxPlay);
});

test('how many matches a group can play at once and still referee itself: a free team per match, each covering the courts set', () => {
  same(
    [3, 4, 5, 8].map(n => app.refRoom(n, 1)),
    [1, 1, 1, 2]
  );
  same(
    [4, 5, 7, 10].map(n => app.refRoom(n, 2)),
    [1, 2, 2, 4]
  );
  assert.equal(app.refRoom(7, 3), 3);
});

test('the matches a group can play at once (refRoom) are the most that its free teams can still referee (refCover)', () => {
  for (const cap of [1, 2, 3])
    for (let n = 2; n <= 14; n++) {
      const most = Math.max(1, ...Array.from({ length: n }, (_, m) => m).filter(m => app.refCover(n, m, cap) >= m));
      assert.equal(app.refRoom(n, cap), most, n + ' teams, ' + cap + ' court(s) per referee team');
    }
  /* 4 teams in 2 matches at once: nobody is free; 5 teams: one team is, for 1 court or for 2 */
  same([app.refCover(4, 2, 1), app.refCover(5, 2, 1), app.refCover(5, 2, 2)], [0, 1, 2]);
});
