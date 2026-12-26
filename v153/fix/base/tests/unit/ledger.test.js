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

/* « Matches in a row »: one predicate (backToBack) for the hard rule, the placers, the tools and the warning of the organizer */
const runOf = (ev, ms) => app.poolRuns(ev, ms).map(r => r.ms.length);
const inRowRule = (ev, ms) => app.schedViolations(ev, ms).filter(v => v.rule === 'MAX_IN_ROW').length;

/* 18.152 (Rayan, 23 Dec. 2026: « 5 min, ce n'est pas du repos »), then 18.153: the generator did the same with 15 minutes (a third
   match 15 minutes late, and that court off the hour for the rest of the day). A team has rested once it sat out one whole match */
test('in a row: a team has rested once it sat out one whole match; a third match 15 minutes late is still in a row', () => {
  const ev = tournament(app, spec({ slot: 45, rules: { maxPlay: 2 } }));
  const close = place(ev, [[1, 2, '09:00', 1], [1, 3, '09:45', 1], [1, 4, '10:45', 1]]);
  same(runOf(ev, close), [3]);
  assert.equal(inRowRule(ev, close), 1);
  const apart = tournament(app, spec({ slot: 45, rules: { maxPlay: 2 } }));
  const rest = place(apart, [[1, 2, '09:00', 1], [1, 3, '09:45', 1], [1, 4, '11:15', 1]]);
  same(runOf(apart, rest), [2]);
  assert.equal(inRowRule(apart, rest), 0);
});

/* 18.153 (Rayan, 26 Dec. 2026: « Ajoute une option d'autoriser 3 matchs de suite, mais ça ne devrait JAMAIS ARRIVER ») */
test('a third match in a row is counted once the organizer allows 3: each match once, even when it is the third of both its teams', () => {
  const games = [[1, 3, '09:00', 1], [2, 4, '09:00', 2], [1, 4, '09:45', 1], [2, 3, '09:45', 2], [1, 2, '10:30', 1], [3, 4, '11:15', 1]];
  const ev = tournament(app, spec({ slot: 45, rules: { maxPlay: 3 } }));
  const ms = place(ev, games);
  same(app.thirdsInRow(ev, ms).map(m => app.hm(m.start)), ['10:30'], '10:30 is the third of teams 1 and 2; 11:15 follows a rest');
  assert.equal(inRowRule(ev, ms), 0, 'allowed: not a hard rule broken');
  /* with the box unchecked the same match breaks the hard rule, and is not counted a second time as a last resort */
  const strict = tournament(app, spec({ slot: 45, rules: { maxPlay: 2 } }));
  const ms2 = place(strict, games);
  same(app.thirdsInRow(strict, ms2), []);
  assert.ok(inRowRule(strict, ms2) > 0);
  /* a tournament that holds 1 match in a row: the ideal is 1 too, nothing is a last resort */
  assert.equal(app.idealInRow(tournament(app, spec({ rules: { maxPlay: 1 } }))), 1);
  assert.equal(app.idealInRow(tournament(app, spec({ rules: { maxPlay: 4 } }))), 2);
});

test('in a row around a short pause: a pause that leaves the team 15 minutes rests it, a shorter one does not', () => {
  const day = (start, end) => spec({ slot: 45, rules: { maxPlay: 2 }, dayCfg: [{ pauses: [{ start, end }] }] });
  const games = last => [[1, 2, '09:00', 1], [1, 3, '09:45', 1], [1, 4, last, 1]];
  const ev = tournament(app, day('10:30', '10:45'));
  assert.equal(inRowRule(ev, place(ev, games('10:45'))), 0);
  const short = tournament(app, day('10:30', '10:40'));
  assert.equal(inRowRule(short, place(short, games('10:40'))), 1);
  /* and without a pause, the same 15 minutes are a wait, not a rest */
  const none = tournament(app, spec({ slot: 45, rules: { maxPlay: 2 } }));
  assert.equal(inRowRule(none, place(none, games('10:45'))), 1);
});

test('in a row with 10-minute matches: an empty 10-minute slot is a rest, 5 minutes is not (restGap)', () => {
  const ev = tournament(app, spec({ slot: 10, rules: { maxPlay: 2 } }));
  const close = place(ev, [[1, 2, '09:00', 1], [1, 3, '09:10', 1], [1, 4, '09:25', 1]]);
  assert.equal(inRowRule(ev, close), 1);
  const apart = tournament(app, spec({ slot: 10, rules: { maxPlay: 2 } }));
  assert.equal(inRowRule(apart, place(apart, [[1, 2, '09:00', 1], [1, 3, '09:10', 1], [1, 4, '09:30', 1]])), 0);
});

test('in a row around a lunch pause: the matches before and after the pause are not in a row, on real times and on the slot grid', () => {
  const lunch = { slot: 45, rules: { maxPlay: 2 }, dayCfg: [{ pauses: [{ start: '12:00', end: '13:00' }] }] };
  const ev = tournament(app, spec(lunch));
  const ms = place(ev, [[1, 2, '10:30', 1], [1, 3, '11:15', 1], [1, 4, '13:00', 1]]);
  same(runOf(ev, ms), [2]);
  assert.equal(inRowRule(ev, ms), 0);
  /* the grid: 10:30, 11:15, then 13:00 (the pause in between); before, the slot grid counted 3 in a row there */
  const slots = app.slotsOf(ev);
  const k = t => slots.findIndex(x => app.hm(x.t) === t);
  const A = new Set([k('10:30'), k('11:15'), k('13:00')]);
  assert.equal(app.inRowSlots(A, k('13:00'), slots), 1);
  assert.equal(app.inRowSlots(A, k('11:15'), slots), 2);
});

test('in a row off the grid: matches moved by hand or longer than the slot are counted on their real times', () => {
  const ev = tournament(app, spec({ slot: 45, rules: { maxPlay: 1 } }));
  /* a 60-minute match at 09:00 and the next at 10:00: in a row, though 10:00 is not a time of the 45-minute grid */
  const ms = place(ev, [[1, 2, '09:00', 1], [1, 3, '10:00', 2]]);
  ms[0].dur = 60;
  assert.equal(inRowRule(ev, ms), 1);
});

test('who is busy when: a team that plays or referees is busy, a court is taken, and a pool match that makes one too many in a row is pushed past its neighbour', () => {
  const ev = tournament(app, spec({ slot: 45, rules: { maxPlay: 2 } }));
  const d = ev.divs[0];
  const ms = place(ev, [[1, 2, '09:00', 1, 5], [1, 3, '09:45', 2]]);
  const book = app.busyBook(ev, ms);
  const t = hhmm => app.at(app.dayTs(ev, 0), hhmm);
  assert.equal(book.busyUntil('Court 1', [], t('09:00'), t('09:45')), t('09:45'));
  assert.equal(book.busyUntil('Court 3', [], t('09:00'), t('09:45')), 0);
  assert.equal(book.teamFree(d.teams[4], t('09:15'), t('10:00')), false, 'the referee of the first match');
  assert.equal(book.playsDuring(d.teams[4], t('09:15'), t('10:00')), false, 'refereeing is not playing');
  /* a third match of team 1 at 10:30 would be 3 in a row: the next time to try is one whole match after its last match ends */
  assert.equal(book.rowAfter(d.teams[0], t('10:30'), t('11:15')), t('11:15'));
  assert.equal(book.rowAfter(d.teams[0], t('10:45'), t('11:30')), t('11:15'), '15 minutes late is not a rest');
  assert.equal(book.rowAfter(d.teams[0], t('11:15'), t('12:00')), 0);
});

test('who is busy when, with matches of different lengths: the run is counted through the nearest match, as the hard rule counts it', () => {
  const ev = tournament(app, spec({ slot: 20, rules: { maxPlay: 2 } }));
  const d = ev.divs[0];
  /* a 60-minute match, then a 20-minute one right after: a third at 10:20 would be 3 in a row (both rests still run) */
  const ms = place(ev, [[1, 2, '09:00', 1], [1, 3, '10:00', 1]]);
  ms[0].dur = 60;
  const t = hhmm => app.at(app.dayTs(ev, 0), hhmm);
  const third = place(ev, [[1, 4, '10:20', 1]]);
  assert.equal(inRowRule(ev, ms.concat(third)), 1, 'the hard rule');
  assert.ok(app.busyBook(ev, ms).rowAfter(d.teams[0], t('10:20'), t('10:40')) > 0, 'the book says the same, whatever the order of its matches');
  assert.ok(app.busyBook(ev, ms.slice().reverse()).rowAfter(d.teams[0], t('10:20'), t('10:40')) > 0);
});

test('the earliest time a court can take a match: its own hours, then who is busy, then the start time of the team', () => {
  const ev = tournament(app, spec({ slot: 45, dayCfg: [{ byCourt: [{}, { start: '10:00', end: '18:00' }, {}, {}] }] }));
  const d = ev.divs[0];
  const ms = place(ev, [[1, 2, '10:00', 2]]);
  const book = app.busyBook(ev, ms);
  const m = { ev: ev.id, div: d.id, pool: 'A', stage: 'pool', home: d.teams[2], away: d.teams[3], court: 'Court 2', start: 0 };
  const t = hhmm => app.at(app.dayTs(ev, 0), hhmm);
  assert.equal(app.hm(app.earliestOn(ev, m, 'Court 2', t('09:00'), book)), '10:45', 'court 2 opens at 10:00 and is taken until 10:45');
  app.run('S.teams')[d.teams[2]].notBefore = '11:30';
  assert.equal(app.hm(app.earliestOn(ev, m, 'Court 3', t('09:00'), book)), '11:30', 'a team that asked to start later');
});
