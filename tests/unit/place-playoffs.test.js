/* Unit tests of js/sched/place-playoffs.js: when and where the playoff matches go, on small tournaments built in full (the
   playoff placer reads the pool schedule it follows). Who referees them is not its business: see referees.test.js and
   build.test.js. */
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { load, tournament } = require('./load.js');

const app = load('js/sched/build.js');
const B3 = { early: 'b3-21-15', qf: 'b3-21-15', sf: 'b3-21-15', f: 'b3-21-15', cons: 'b3-21-15' };
const cat = (gender, n, set) => ({ gender, type: '2x2', n, set: Object.assign({ rfmt: B3 }, set) });
const build = spec => {
  const ev = tournament(app, Object.assign({ slot: 45, set: { minGames: 3, b3Min: 60 } }, spec));
  app.buildEvent(ev);
  const ms = app.run('S.matches').filter(m => m.ev === ev.id);
  return { ev, ms, po: d => ms.filter(m => m.div === d.id && m.stage !== 'pool') };
};
const hm = t => app.hm(t);
const starts = l => [...new Set(l.map(m => hm(m.start)))].sort();
const courts = l => [...new Set(l.map(m => m.court))].sort();

test('a court another category asked for is borrowed when that category does not need it then', () => {
  /* the men asked for courts 1-2, the women for courts 3-4. When the men's pools end, the women only have their final left: the
     four quarter-finals of the men start together on the four courts instead of two of them waiting an hour beside a free court */
  const { ev, ms, po } = build({ courts: 4, cats: [cat('Men', 12, { advAll: 8, prefCourts: [0, 1] }), cat('Women', 4, { advAll: 2, prefCourts: [2, 3] })] });
  const qf = po(ev.divs[0]).filter(m => /^QF/.test(m.label));
  assert.equal(qf.length, 4);
  assert.equal(starts(qf).length, 1, 'quarter-finals at ' + starts(qf));
  assert.equal(courts(qf).length, 4);
  assert.equal(hm(Math.max(...ms.map(m => app.mEnd(m)))), '16:30');
});

test('a court another category asked for is left to it while its own playoffs are still to come', () => {
  const { ev, po } = build({ courts: 4, cats: [cat('Men', 8, { advAll: 4, prefCourts: [0, 1] }), cat('Women', 8, { advAll: 4, prefCourts: [2, 3] })] });
  ev.divs.forEach((d, i) => {
    const mine = i ? ['Court 3', 'Court 4'] : ['Court 1', 'Court 2'];
    assert.ok(courts(po(d)).every(c => mine.includes(c)), d.name + ' playoffs on ' + courts(po(d)));
  });
});

test('« Never change nets »: a playoff match never goes to a court of the other net height, even to start sooner', () => {
  const { ev, ms } = build({ courts: 4, set: { minGames: 3, b3Min: 60, netMode: 'never' }, cats: [cat('Men', 8, { advAll: 8 }), cat('Women', 8, { advAll: 4 })] });
  assert.equal(app.netOut(ev, ms, m => app.courtNo(m.court) - 1), 0);
});

test('a final is not played before the semi-finals that feed it are over, whatever the lengths of the rounds', () => {
  const { ev, po } = build({ courts: 4, cats: [cat('Men', 6, { advAll: 4, rdur: { sf: 50, f: 75 } })] });
  const l = po(ev.divs[0]);
  const f = l.find(m => m.label === 'F');
  const sf = l.filter(m => /^SF/.test(m.label));
  assert.equal(sf.length, 2);
  assert.ok(sf.every(m => app.mEnd(m) <= f.start), 'final at ' + hm(f.start));
  assert.equal(app.mEnd(f) - f.start, 75 * 60000);
});

test('a quarter-final never waits beside an idle court when starting on it does not end the round later', () => {
  /* Chris (13 Dec.: « pas capable d'utiliser les terrains disponibles »), on his own tournament: 4 quarter-finals, 3 courts free
     when the pools end. Two waves on 2 courts end the round at the same time as 3 courts do, so the third court used to stay
     empty for an hour while the third quarter-final waited beside it. */
  const { ev, po } = build({ courts: 3, cats: [cat('Men', 8, { advAll: 8 })] });
  const qf = po(ev.divs[0]).filter(m => /^QF/.test(m.label));
  const first = Math.min(...qf.map(m => m.start));
  assert.equal(qf.length, 4);
  assert.equal(qf.filter(m => m.start === first).length, 3, 'quarter-finals at ' + qf.map(m => hm(m.start) + ' ' + m.court));
  assert.equal(courts(qf).length, 3);
});

test('a consolation of 4 beside a main bracket of 8: the two finals start together, the quarter-finals keep every court they need', () => {
  /* Chris: the consolation final and the main final line up. Counted from the start of each bracket, the consolation played its
     semi-finals beside the quarter-finals and its final before the main semi-finals, and every team played at once: nobody was
     free to referee the quarter-finals. */
  const ev = tournament(app, { courts: 6, slot: 60, cats: [{ gender: 'Coed', type: '6x6', n: 12, set: { advAll: 8, consAll: 4 } }] });
  app.buildEvent(ev);
  const l = app.run('S.matches').filter(m => m.stage !== 'pool');
  const fin = st => l.find(m => m.stage === st && m.label === 'F');
  const qf = l.filter(m => /^QF/.test(m.label));
  assert.equal(hm(fin('cons').start), hm(fin('main').start));
  assert.equal(starts(qf).length, 1, 'quarter-finals at ' + starts(qf));
  const qfEnd = Math.max(...qf.map(m => app.mEnd(m)));
  assert.ok(l.filter(m => m.stage === 'cons').every(m => m.start >= qfEnd), 'no consolation match beside the quarter-finals');
  assert.ok(qf.every(m => /^@c/.test(m.refSpec || '')), 'the consolation teams referee the quarter-finals');
});

test('with a consolation, the main quarter-finals do not wait beside a free court for the consolation to end', () => {
  /* the main quarter-finals and the consolation semi-finals shared a round judged by its last match: on the category's 3 courts
     with the 2 courts of the other category free, the fourth quarter-final waited a whole match and the final came 40 minutes
     later */
  const ev = tournament(app, {
    courts: 5,
    slot: 60,
    cats: [
      { gender: 'Coed', type: '6x6', n: 12, set: { advAll: 8, consAll: 4, prefCourts: [0, 1, 2] } },
      { gender: 'Men', type: '6x6', n: 8, set: { advAll: 4, prefCourts: [3, 4] } }
    ]
  });
  app.buildEvent(ev);
  const qf = app.run('S.matches').filter(m => m.div === ev.divs[0].id && m.stage === 'main' && /^QF/.test(m.label));
  assert.equal(qf.length, 4);
  assert.equal(starts(qf).length, 1, 'quarter-finals at ' + qf.map(m => hm(m.start) + ' ' + m.court));
});

test('a consolation longer than the main bracket keeps its own rounds: only a consolation no longer than it waits for the main rounds', () => {
  /* bench r1-94, r1-58: a consolation of 3 rounds beside a main bracket of 2 cannot line up with the main final;
     waiting for each main round pushed its final an hour later and past closing */
  const ev = tournament(app, { courts: 4, slot: 60, cats: [{ gender: 'Coed', type: '6x6', n: 12, set: { advAll: 4, consAll: 8 } }] });
  const C = { free: [], cn: [], t0: 0, nC: 4, home: new Set(), claimed: new Set(), asked: new Set(), mine: new Set(), memo: new Map() };
  const wait = (main, cons) => {
    const q = [{ stage: 'main', round: main }, { stage: 'cons', round: cons }];
    return app.bracketPlace(ev, ev.divs[0], q, C).waitsMain('cons');
  };
  assert.equal(wait(2, 3), false, 'longer: keeps its own rounds');
  assert.equal(wait(3, 2), true, 'shorter: counted back from the final');
  assert.equal(wait(3, 3), true, 'as long: counted back from the final');
  assert.equal(app.bracketPlace(ev, ev.divs[0], [{ stage: 'main', round: 3 }], C).waitsMain('main'), false);
});

test('a consolation round does not wait for the main round before it beside an idle court when the day then ends sooner', () => {
  /* the audit of the playoff placer, note PO-1 (18.153): 10 teams on 3 courts, 6 to the main bracket and 4 to the consolation. The two
     quarter-finals left court 3 empty while the four consolation teams waited for them to end; the round after then had 4 matches
     for 3 courts, and the consolation final was played alone an hour after the main final. The first consolation semi-final goes
     beside the quarter-finals: one round less, and the two finals still start together (Chris) */
  const { ev, po } = build({ courts: 3, cats: [cat('Coed', 10, { advAll: 6, consAll: 4 })] });
  const l = po(ev.divs[0]);
  const qf = l.filter(m => /^QF/.test(m.label));
  const fin = st => l.find(m => m.stage === st && m.label === 'F');
  const t0 = Math.min(...l.map(m => m.start));
  assert.equal(qf.length, 2);
  assert.ok(qf.every(m => m.start === t0), 'quarter-finals at ' + starts(qf));
  assert.equal(l.filter(m => m.stage === 'cons' && m.start === t0).length, 1, 'a consolation semi-final beside the quarter-finals');
  assert.equal(hm(fin('cons').start), hm(fin('main').start));
  assert.equal((Math.max(...l.map(m => app.mEnd(m))) - t0) / 60000, 180, 'the bracket takes 3 rounds of 60 minutes');
});
