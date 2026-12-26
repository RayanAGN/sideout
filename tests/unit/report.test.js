/* Unit tests of js/sched/report.js: what the organizer is told about a schedule. Here: when a later start is worth looking for. */
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { load, tournament, same } = require('./load.js');

const app = load('js/sched/report.js');
const built = spec => {
  const ev = tournament(app, spec);
  app.buildEvent(ev);
  return ev;
};
const NONE = { teams3: 0, changes: 0, noRef: 0, prefOver: 0, late: 0 };

test('a later start is looked for when the only fault of the schedule is to end after closing time', () => {
  /* 10 teams on 2 courts until 13:00: the day cannot end on time */
  const ev = built({ courts: 2, end: '13:00', cats: [{ type: '2x2', n: 10 }] });
  assert.ok(ev.report.me.late > 0, 'the schedule ends ' + ev.report.me.late + ' minutes after closing time');
  ev.report.me = Object.assign({}, ev.report.me, NONE, { late: ev.report.me.late });
  assert.ok(app.delayTries(ev).length > 0);
});

test('no later start is looked for when the schedule has no compromise, or once the organizer picked another option', () => {
  const ev = built({ courts: 4, cats: [{ type: '2x2', n: 8 }] });
  ev.report.me = Object.assign({}, ev.report.me, NONE);
  assert.equal(app.delayTries(ev).length, 0);
  ev.report.me.noRef = 1;
  assert.ok(app.delayTries(ev).length > 0);
  ev.report.picked = true;
  assert.equal(app.delayTries(ev).length, 0);
});

test('a later start tried gives the measures and the vector the judge compares with those of the schedule kept', () => {
  const ev = built({ courts: 3, cats: [{ type: '2x2', n: 6 }, { gender: 'Women', type: '2x2', n: 6 }] });
  const kept = JSON.stringify(app.run('S.matches').map(m => [m.id, m.start, m.court, m.ref]));
  const x = app.probeStart(ev, ev.divs[1], '10:00', true);
  assert.equal(x.v.length, app.OBJ_KEYS.length);
  /* 18.142: the schedule kept may group the categories and end later than the earliest one (« Finir plus tôt », an alt) */
  const early = Math.min(ev.report.me.end, ...ev.report.alts.filter(a => a.kind === 'end').map(a => a.m.end));
  assert.ok(x.me.end >= early, 'starting a category later does not end this day sooner than the earliest schedule');
  assert.equal(JSON.stringify(app.run('S.matches').map(m => [m.id, m.start, m.court, m.ref])), kept, 'the trial leaves no trace');
  assert.equal(ev.divs[1].startAt, undefined);
});

test('a schedule built before 18.153 holds a vector in the older order: a later start is compared with it measured again', () => {
  const ev = built({ courts: 3, cats: [{ type: '2x2', n: 6 }] });
  const now = ev.report.v.slice();
  same(app.keptVector(ev), now);
  ev.report.v = now.filter((x, i) => i !== app.OBJ_KEYS.indexOf('thirds'));
  const again = app.keptVector(ev);
  assert.equal(again.length, app.OBJ_KEYS.length);
  assert.equal(app.objCmp(again, now, app.OBJ_MAIN), 0, 'the same schedule on every priority');
});

/* 18.153 (Rayan, 26 Dec. 2026: « Ajoute une option d'autoriser 3 matchs de suite… Si ça arrive… l'option doit être cochée ») */
test('a team that plays 3 matches in a row while the organizer allows it is named apart: it is no rule broken', () => {
  const games = [[1, 2, '09:00'], [1, 3, '09:30'], [1, 4, '10:00']];
  const placed = rules => {
    const ev = tournament(app, { courts: 2, rules, cats: [{ type: '2x2', n: 4, pools: [[1, 2, 3, 4]] }] });
    const d = ev.divs[0];
    const l = games.map(([h, a, hm]) => ({ ev: ev.id, div: d.id, pool: 'A', stage: 'pool', home: d.teams[h - 1], away: d.teams[a - 1], court: 'Court 1', start: app.at(app.dayTs(ev, 0), hm) }));
    app.run('(function (j) { S.matches.push(...JSON.parse(j).map(mkMatch)); })')(JSON.stringify(l));
    return ev;
  };
  const allowed = placed({ maxPlay: 3 });
  same(app.thirdRuns(allowed).map(x => [x.t, x.n]), [[allowed.divs[0].teams[0], 3]]);
  same(app.fairness(allowed).filter(x => x.kind === 'play'), []);
  const strict = placed({ maxPlay: 2 });
  same(app.thirdRuns(strict), [], 'box unchecked: it is a rule broken, said by the warning');
  same(app.fairness(strict).filter(x => x.kind === 'play').map(x => x.n), [3]);
});

test('with « Never change the net », the matches on a court of another net height are counted on the schedule as it is', () => {
  /* men (high net) and women (low net) on 4 courts: each net height gets its own courts */
  const cats = [
    { gender: 'Men', type: '2x2', n: 6 },
    { gender: 'Women', type: '2x2', n: 6 }
  ];
  const ev = built({ courts: 4, set: { netMode: 'never' }, cats });
  assert.equal(app.netOff(ev), 0, 'the schedule as generated keeps the nets apart');
  /* the organizer moves a men's match to a court of the women by hand */
  const ms = app.run('S.matches');
  const theirs = ms.find(m => m.div === 'c2').court;
  ms.find(m => m.div === 'c1').court = theirs;
  assert.equal(app.netOff(ev), 1);
  ev.netMode = 'few';
  assert.equal(app.netOff(ev), 0, 'asked only with « Never change the net »');
});

/* « Too many in a row », the warning the organizer reads: the hard rule's own count (poolRuns, ledger.js) */
const handMade = (more, list) => {
  const ev = tournament(app, Object.assign({ courts: 4, slot: 60, cats: [{ type: '2x2', n: 8, pools: [[1, 2, 3, 4], [5, 6, 7, 8]] }] }, more));
  const d = ev.divs[0];
  const made = list.map(([h, a, hhmm, court]) => {
    const o = { ev: ev.id, div: d.id, pool: h <= 4 ? 'A' : 'B', stage: 'pool', home: d.teams[h - 1], away: d.teams[a - 1] };
    return Object.assign(o, { court: 'Court ' + court, start: app.at(app.dayTs(ev, 0), hhmm) });
  });
  app.run('(function (j) { S.matches.push(...JSON.parse(j).map(mkMatch)); })')(JSON.stringify(made));
  return ev;
};
const inRowWarnings = ev => app.fairness(ev).filter(w => w.kind === 'play');

test('a whole time slot without any match is a rest: no « too many in a row » warning (12:00 and 14:00 held no match)', () => {
  /* max 1 in a row; team 1 plays 11:00 and 13:00, nothing at all is played at 12:00: the warning used to count them in a row */
  const ev = handMade({ rules: { maxPlay: 1 } }, [[1, 2, '11:00', 1], [5, 6, '11:00', 2], [1, 3, '13:00', 1]]);
  assert.equal(inRowWarnings(ev).length, 0);
  assert.equal(app.schedViolations(ev, app.run('S.matches')).filter(v => v.rule === 'MAX_IN_ROW').length, 0);
});

test('around a lunch pause: the matches before and after are not in a row for the warning either', () => {
  const lunch = { rules: { maxPlay: 2 }, dayCfg: [{ pauses: [{ start: '12:00', end: '13:00' }] }] };
  const ev = handMade(lunch, [[1, 2, '10:00', 1], [1, 3, '11:00', 1], [1, 4, '13:00', 1]]);
  assert.equal(inRowWarnings(ev).length, 0);
});

test('three matches back to back with max 2 in a row: the warning and the hard rule both say so', () => {
  const ev = handMade({ rules: { maxPlay: 2 } }, [[1, 2, '10:00', 1], [1, 3, '11:00', 1], [1, 4, '12:00', 1]]);
  same(inRowWarnings(ev).map(w => w.n), [3]);
  assert.equal(app.schedViolations(ev, app.run('S.matches')).filter(v => v.rule === 'MAX_IN_ROW').length, 1);
});

test('the search for a later start, in the background: quick tries, the best tried again in full, at most two suggestions', () => {
  /* the tries themselves are probeStart's (tested above): here a stand-in says which start would end the day sooner, and the
     timer of the page is a queue the test empties, so the steps of findDelays run in order without a browser */
  const ev = built({ courts: 4, cats: [{ type: '2x2', n: 6 }, { gender: 'Women', type: '2x2', n: 6 }] });
  ev.report.me = Object.assign({}, ev.report.me, NONE, { noRef: 1 });
  const tries = app.delayTries(ev);
  assert.ok(tries.length > 2);
  app.run('globalThis.timers = []; globalThis.setTimeout = f => timers.push(f); globalThis.probed = []');
  const better = new Set([tries[0].to + tries[0].div, tries[1].to + tries[1].div]);
  const kept = ev.report.v;
  const end = app.OBJ_KEYS.indexOf('end');
  app.run('globalThis').probeGive = (div, to) => ({ me: {}, v: kept.map((x, i) => (i === end && better.has(to + div) ? x - 1 : x)) });
  app.run('globalThis.probeStart = (ev, d, to, lite) => (probed.push([d.id, to, lite]), probeGive(d.id, to))');
  let told = 0;
  app.findDelays(ev, () => () => told++);
  assert.equal(ev.report.delayState, 'busy');
  for (let n = 0; n < 100 && app.run('timers.length'); n++) app.run('timers.shift()()');
  assert.equal(ev.report.delayState, 'done');
  assert.equal(told, 1, 'the page is told once, at the end');
  const probed = app.run('probed');
  assert.equal(probed.filter(p => p[2]).length, tries.length, 'every start is tried quickly');
  const full = probed.filter(p => !p[2]);
  assert.ok(full.length >= 1 && full.length <= app.DELAY_FULL, 'only the best are tried in full');
  assert.ok(ev.report.delays.length >= 1 && ev.report.delays.length <= app.DELAY_SHOWN);
  ev.report.delays.forEach(x => assert.ok(better.has(x.to + x.div), 'only a start that ends the day sooner is suggested'));
});
