/* Unit tests of js/sched/referees.js: the one referee assigner, on pool matches placed by hand (who is given which match, in
   which order of choice), and « complete the referees ». The playoff referees are tested through a whole build
   (build.test.js): their seats only exist once a bracket is placed. */
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { load, tournament, same } = require('./load.js');

const app = load('js/sched/referees.js');
/* pool matches at given times and courts, written into the app's data: [home, away, 'HH:MM', court number, more] with the teams as
   numbers of their category (1 = c1t1); cat: the category (1 by default) */
const place = (ev, list, cat = 1) => {
  const d = ev.divs[cat - 1];
  const made = list.map(([h, a, hm, court, more]) => {
    const pool = d.pools.find(p => p.teams.includes(d.teams[h - 1]));
    const o = { ev: ev.id, div: d.id, pool: pool.id, stage: 'pool', home: d.teams[h - 1], away: d.teams[a - 1], court: 'Court ' + court };
    return Object.assign(o, { start: app.at(app.dayTs(ev, 0), hm) }, more);
  });
  return app.run('(function (j) { const l = JSON.parse(j).map(mkMatch); S.matches.push(...l); return l; })')(JSON.stringify(made));
};
const all = ev => app.run('S.matches').filter(m => m.ev === ev.id);
const refs = l => l.map(m => m.ref);
const onePool = (n, more) => Object.assign({ courts: 4, cats: [{ type: '2x2', n, pools: [Array.from({ length: n }, (_, i) => i + 1)] }] }, more);

test('a referee team covers the number of courts set, side by side: 3 courts, one free team, three matches that start together', () => {
  const ev = tournament(app, onePool(7, { rules: { refCourts: 3 } }));
  const ms = place(ev, [[1, 2, '09:00', 1], [3, 4, '09:00', 2], [5, 6, '09:00', 3]]);
  assert.equal(app.assignRefs(ev, all(ev), null, false), 3);
  same(refs(ms), ['c1t7', 'c1t7', 'c1t7']);
  /* the hard rules on referees hold (the pool is not played in full here: the matches missing are not the point) */
  same(
    app.schedViolations(ev, all(ev)).filter(v => /^REF/.test(v.rule)),
    []
  );
});

test('with 2 courts per referee team the third match has nobody, and nobody at all covers two courts with 1', () => {
  const two = tournament(app, onePool(7, { rules: { refCourts: 2 } }));
  const ms2 = place(two, [[1, 2, '09:00', 1], [3, 4, '09:00', 2], [5, 6, '09:00', 3]]);
  app.assignRefs(two, all(two), null, false);
  same(refs(ms2), ['c1t7', 'c1t7', null]);
  const one = tournament(app, onePool(7, { rules: { refCourts: 1 } }));
  const ms1 = place(one, [[1, 2, '09:00', 1], [3, 4, '09:00', 2], [5, 6, '09:00', 3]]);
  app.assignRefs(one, all(one), null, false);
  same(refs(ms1), ['c1t7', null, null]);
});

test('two courts are covered together only side by side and when the matches start together', () => {
  const apart = tournament(app, onePool(5, { rules: { refCourts: 2 } }));
  const a = place(apart, [[1, 2, '09:00', 1], [3, 4, '09:00', 3]]);
  app.assignRefs(apart, all(apart), null, false);
  same(refs(a), ['c1t5', null]);
  const later = tournament(app, onePool(5, { rules: { refCourts: 2 } }));
  const b = place(later, [[1, 2, '09:00', 1], [3, 4, '09:15', 2]]);
  app.assignRefs(later, all(later), null, false);
  same(refs(b), ['c1t5', null]);
});

test('the order of choice: the pool, then the category, then another category, else nobody', () => {
  const spec = { courts: 6, cats: [{ type: '2x2', n: 8, pools: [[1, 2, 3, 4], [5, 6, 7, 8]] }, { gender: 'Women', type: '2x2', n: 2, pools: [[1, 2]] }] };
  spec.rules = { refCourts: 1 };
  const inPool = tournament(app, spec);
  const p = place(inPool, [[1, 2, '09:00', 1]]);
  app.assignRefs(inPool, all(inPool), null, false);
  assert.ok(['c1t3', 'c1t4'].includes(p[0].ref), 'a free team of the pool: ' + p[0].ref);

  const inCat = tournament(app, spec);
  const c = place(inCat, [[1, 2, '09:00', 1], [3, 4, '09:00', 2]]);
  app.assignRefs(inCat, all(inCat), null, false);
  assert.ok(refs(c).every(t => /^c1t[5-8]$/.test(t)), 'free teams of the other pool of the category: ' + refs(c));

  const other = tournament(app, spec);
  const o = place(other, [[1, 2, '09:00', 1], [3, 4, '09:00', 2], [5, 6, '09:00', 3], [7, 8, '09:00', 4]]);
  app.assignRefs(other, all(other), null, false);
  same(refs(o).filter(Boolean).sort(), ['c2t1', 'c2t2'], 'the two teams of the other category, each one court');
  assert.equal(refs(o).filter(t => !t).length, 2, 'and nobody for the two matches left');
});

test('a team that plays then never referees, and neither does a team that may be playing: a bracket whose teams are not known', () => {
  const spec = { courts: 6, rules: { refCourts: 1 }, cats: [{ type: '2x2', n: 4, pools: [[1, 2, 3, 4]] }, { gender: 'Women', type: '2x2', n: 4, pools: [[1, 2, 3, 4]] }] };
  const ev = tournament(app, spec);
  const ms = place(ev, [[1, 2, '09:00', 1], [3, 4, '09:00', 2]]);
  /* a semi-final of the other category at the same time: any of its teams may be in it */
  place(ev, [[1, 2, '09:00', 3, { stage: 'main', label: 'SF1', round: 1, home: null, away: null, hs: 'A1', as: 'A4', pool: null }]], 2);
  app.assignRefs(ev, all(ev), ms, false);
  same(refs(ms), [null, null]);
});

test('duties are shared: after the first choice, the team that referees the most hands a match to the one that referees the least', () => {
  const ev = tournament(app, onePool(4, { rules: { refCourts: 1 } }));
  const ms = place(ev, [[1, 2, '09:00', 1], [3, 4, '09:30', 1], [1, 3, '10:00', 1], [2, 4, '10:30', 1], [1, 4, '11:00', 1], [2, 3, '11:30', 1]]);
  app.assignRefs(ev, all(ev), null, true);
  const n = ev.divs[0].teams.map(t => ms.filter(m => m.ref === t).length);
  assert.ok(Math.max(...n) - Math.min(...n) <= 1, 'matches refereed per team: ' + n.join(' '));
  assert.equal(ms.filter(m => !m.ref).length, 0);
});

test('« complete the referees »: a referee who plays then, or who covers too many courts, is replaced', () => {
  const ev = tournament(app, onePool(6, { rules: { refCourts: 1 } }));
  const ms = place(ev, [[1, 2, '09:00', 1, { ref: 'c1t3' }], [3, 4, '09:00', 2, { ref: 'c1t5' }]]);
  assert.equal(app.fillMissingRefs(ev), 1);
  same(refs(ms), ['c1t6', 'c1t5']);
  const over = tournament(app, onePool(6, { rules: { refCourts: 1 } }));
  const mo = place(over, [[1, 2, '09:00', 1, { ref: 'c1t5' }], [3, 4, '09:00', 2, { ref: 'c1t5' }]]);
  app.fillMissingRefs(over);
  same(refs(mo).sort(), ['c1t5', 'c1t6']);
});

test('« complete the referees » leaves alone a team the organizer chose by hand to cover more courts than the number set', () => {
  const ev = tournament(app, onePool(6, { rules: { refCourts: 1 } }));
  const hand = { ref: 'c1t5', refManual: true };
  const ms = place(ev, [[1, 2, '09:00', 1, hand], [3, 4, '09:00', 2, hand]]);
  assert.equal(app.fillMissingRefs(ev), 0);
  same(refs(ms), ['c1t5', 'c1t5']);
});

test('the seat that will play the winner of a match referees it only when no other seat of its bracket can', () => {
  const ev = tournament(app, onePool(4));
  const seat = (id, label, round, hs, as, hm, more) => [1, 2, hm, 1, Object.assign({ id, stage: 'main', label, round, home: null, away: null, hs, as, pool: null }, more)];
  /* the second semi-final is over when the first one starts: its winner (who will play the winner of the first) and its loser are free */
  const list = [seat('sf2', 'SF2', 1, 'A2', 'A3', '09:00'), seat('sf1', 'SF1', 1, 'A1', 'A4', '10:00'), seat('fin', 'F', 2, 'W:sf1', 'W:sf2', '11:00')];
  /* the loser already referees twelve matches later in the day: by duties alone it would come after everybody */
  for (let i = 0; i < 12; i++) list.push(seat('b' + i, 'B', 3, null, null, app.minHm(12 * 60 + i * 30), { stage: 'cons', refSpec: 'L:sf2', court: 'Court 2' }));
  const ms = place(ev, list);
  app.assignRefs(ev, all(ev), [ms[1]], false);
  assert.equal(ms[1].refSpec, 'L:sf2');
  assert.equal(ms[1].refCoi, false);
  /* when the loser plays for the third place at that time, nobody else is left: the winner is taken and the match says so */
  const alone = tournament(app, onePool(4));
  const third = seat('b0', 'B', 2, 'L:sf2', 'L:sf1', '10:00', { court: 'Court 2' });
  const few = place(alone, list.slice(0, 3).concat([third]));
  app.assignRefs(alone, all(alone), [few[1]], false);
  assert.equal(few[1].refSpec, 'W:sf2');
  assert.equal(few[1].refCoi, true);
});

/* The referee seats of one category built alone: label of the playoff match -> its referee. */
const playoffRefs = (courts, n) => {
  const built = load('js/sched/build.js');
  const ev = tournament(built, { courts, slot: 60, start: '09:00', end: '19:00', set: { minGames: 4 }, cats: [{ gender: 'Women', type: '6x6', n, set: { advAll: 8 } }] });
  built.buildEvent(ev);
  return Object.fromEntries(built.S.matches.filter(m => m.ev === ev.id && m.stage === 'main').map(m => [m.label, m.refSpec]));
};

test('two free teams referee four quarter-finals: each takes two courts side by side, no match is left without a referee', () => {
  /* 10 teams on 4 courts: the first team took court 1, the second courts 2 and 3, and court 4 had nobody */
  const by = playoffRefs(4, 10);
  same([by.QF1 === by.QF2, by.QF3 === by.QF4, !!by.QF1 && !!by.QF3], [true, true, true]);
});

test('the semi-finals and the final are refereed by the teams that just lost, not by teams out since the pools', () => {
  /* 15 teams in 3 pools of 5: seven teams are out after the pools; three of them had to stay until the semi-finals and the final */
  const by = playoffRefs(6, 15);
  same([by.SF1, by.SF2, by.F].map(r => String(r).slice(0, 2)), ['L:', 'L:', 'L:']);
});
