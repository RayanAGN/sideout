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

test('a category redone on its own: the referees break no hard rule, and a match left without one had no team of its category free', () => {
  /* Rayan, 13 Dec. 2026: a match never waits for a referee when a court is free (the tool used to hold a match back up to one match
     length for a referee of its pool) */
  const ev = tournament(app, spec);
  app.buildEvent(ev);
  assert.ok(app.relayApply(ev, ev.divs[1]));
  same(refRules(ev), []);
  const busy = (t, m) => mine(ev).some(x => x !== m && [x.home, x.away, x.ref].includes(t) && app.overlap(x, m));
  mine(ev)
    .filter(m => m.stage === 'pool' && !m.ref)
    .forEach(m => assert.ok(ev.divs.find(d => d.id === m.div).teams.every(t => t === m.home || t === m.away || busy(t, m))));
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

/* The tools ask the calendar and the ledger: a court's own hours, the closing time, the start times, who is busy, matches in a row */
const hard = ev => app.schedViolations(ev, mine(ev)).map(v => v.rule);
const ownRules = (ev, was) => hard(ev).filter(r => !was.includes(r));

test('a category redone with longer matches keeps the hours of each court, the start times and the rule of matches in a row', () => {
  /* courts 3 and 4 close at 13:00, the Women start at 11:00 */
  const byCourt = [0, 1, 2, 3].map(i => ({ start: '09:00', end: i < 2 ? '18:00' : '13:00' }));
  const ev = tournament(app, Object.assign({}, spec, { dayCfg: [{ byCourt }] }));
  ev.divs[1].startAt = '11:00';
  app.buildEvent(ev);
  const was = hard(ev);
  ev.divs[1].mlen = 60;
  const p = app.relayApply(ev, ev.divs[1]);
  assert.ok(p && !p.refused);
  same(ownRules(ev, was), []);
});

/* 18.153 (Rayan, 26 Dec. 2026: a third match in a row « ne devrait JAMAIS ARRIVER »; review: with the box checked, a category
   redone or a team marked absent played third matches in a row on about half of the days that end well inside the hours) */
const allow3 = () => ({
  courts: 5,
  slot: 45,
  end: '22:00',
  rules: { maxPlay: 3 },
  set: { minGames: 4 },
  cats: [{ gender: 'Men', type: '6x6', n: 8 }, { gender: 'Women', type: '6x6', n: 6 }]
});
const thirds = ev => app.thirdsInRow(ev, mine(ev)).length;
const onTime = ev => Math.max(...mine(ev).map(app.mEnd)) <= app.lastClosing(ev);

test('« Allow 3 matches in a row », a day that fits: a category redone plays no third match in a row', () => {
  const ev = tournament(app, allow3());
  app.buildEvent(ev);
  same([thirds(ev), onTime(ev)], [0, true], 'the build');
  assert.ok(!app.relayApply(ev, ev.divs[0]).refused);
  same([thirds(ev), onTime(ev)], [0, true], 'the category redone');
});

test('« Allow 3 matches in a row », a day that fits: the team that replaces an absent one plays no third match in a row', () => {
  const ev = tournament(app, allow3());
  app.buildEvent(ev);
  assert.ok(!app.absentTeam(ev, ev.divs[0], ev.divs[0].teams[1]).refused);
  same([thirds(ev), onTime(ev)], [0, true]);
});

test('« Allow 3 matches in a row », a day too full: a category redone plays a third in a row only when the day then ends less late', () => {
  const redo = (mp, more) => {
    const o = { courts: 4, slot: 60, end: '13:00', rules: { maxPlay: mp }, set: { minGames: 3 } };
    const cats = [{ gender: 'Men', type: '6x6', n: 8 }, { gender: 'Women', type: '6x6', n: 6 }];
    const ev = tournament(app, Object.assign(o, { cats }, more));
    app.buildEvent(ev);
    assert.ok(!app.relayApply(ev, ev.divs[0]).refused);
    same(app.schedViolations(ev, mine(ev)), []);
    return [app.hm(Math.max(...mine(ev).map(app.mEnd))), thirds(ev)];
  };
  same(redo(2), ['17:20', 0], 'box unchecked');
  same(redo(3), ['16:20', 2], 'checked: an hour less late');
  /* the men end earlier with a third match in a row, but the women still end the day at 14:50: no third match in a row for that */
  const other = { courts: 5, slot: 45, end: '14:00', set: { minGames: 0 }, cats: [{ gender: 'Men', type: '6x6', n: 8 }] };
  other.cats.push({ gender: 'Women', type: '6x6', n: 5 });
  same(redo(3, other), ['14:50', 0], 'checked, and the day would end no earlier');
});

test('adjust once started, with longer matches and a pause: what stays and what moves keeps every hard rule', () => {
  const ev = tournament(app, spec);
  app.buildEvent(ev);
  const was = hard(ev);
  const ms = mine(ev).sort((a, b) => a.start - b.start);
  const cut = ms[Math.floor(ms.length / 3)].start;
  ms.forEach(m => {
    if (m.start < cut) m.live = [[1, 0]];
  });
  ev.started = true;
  /* what the Courts page does before a change of length once started: the matches keep the length they had */
  ms.forEach(m => {
    m.dur = app.mLen(m) / app.MIN;
  });
  ev.slot = 55;
  ev.dayCfg[0].pauses = [{ start: '13:00', end: '13:30' }];
  app.syncDays(ev);
  const p = app.adjustApply(ev);
  assert.ok(p && !p.refused);
  same(ownRules(ev, was), []);
});

test('the team that replaces an absent one is never in two places and never plays one match too many in a row', () => {
  const ev = tournament(app, Object.assign({}, spec, { rules: { maxPlay: 1 } }));
  app.buildEvent(ev);
  const d = ev.divs[0];
  const was = hard(ev);
  const r = app.absentTeam(ev, d, d.pools[0].teams[d.pools[0].teams.length - 1]);
  assert.ok(!r.refused);
  same(ownRules(ev, was).filter(x => !/^POOL_|^BRACKET/.test(x)), []);
});

test('a team that leaves before the playoffs: the brackets are redrawn with the length of each round, no court twice at once', () => {
  /* the old redraw put a round of 1 h 30 in the time slots of rounds of 45 minutes */
  const long = { early: 'b3-21-15', qf: 'b3-21-15', sf: 'b3-21-15', f: 'b3-21-15', cons: 'b3-21-15' };
  const ev = tournament(app, { courts: 3, slot: 30, set: { minGames: 3, b3Min: 90 }, cats: [{ type: '2x2', n: 8, set: { rfmt: long, advAll: 8 } }] });
  app.buildEvent(ev);
  const was = hard(ev);
  const d = ev.divs[0];
  const r = app.absentTeam(ev, d, d.teams[7]);
  assert.equal(r.bracket, 'redrawn');
  same(ownRules(ev, was).filter(x => !/^POOL_/.test(x)), []);
  mine(ev)
    .filter(m => m.stage !== 'pool')
    .forEach(m => assert.equal(app.mLen(m), app.roundMin(d, app.rKey(m.stage, m.label)) * app.MIN));
});

test('a team that leaves once its playoff match is set: the match is a forfeit, recorded by the tool itself', () => {
  const ev = tournament(app, spec);
  app.buildEvent(ev);
  const d = ev.divs[0];
  const m = mine(ev).find(x => x.div === d.id && x.stage !== 'pool');
  const [gone, other] = d.teams;
  m.home = gone;
  m.away = other;
  app.run('S.matches').filter(x => x.div === d.id && x.stage !== 'pool' && x !== m)[0].status = 'posted';
  const r = app.absentTeam(ev, d, gone);
  const got = mine(ev).find(x => x.id === m.id);
  assert.ok(r.changes.some(c => c.forfeit && c.m.id === m.id));
  assert.equal(got.status, 'confirmed');
  assert.equal(got.forfeit, gone);
});

test('the safety net: a change that would break a hard rule the schedule did not break changes nothing and names the rule', () => {
  const ev = tournament(app, spec);
  app.buildEvent(ev);
  const before = JSON.stringify(mine(ev));
  const r = app.keepRules(ev, () => {
    const [a, b] = mine(ev).filter(m => m.stage === 'pool');
    b.start = a.start;
    b.court = a.court;
    return { done: true };
  });
  assert.ok(r.refused.includes('COURT_CLASH'));
  assert.equal(JSON.stringify(mine(ev)), before);
});

test('a Swiss round paired on its slots: a pair goes where it fits, even when the first slot could take either pair', () => {
  /* the first slot used to take the first pair that fit: the second slot was then left with a pair whose team had just played
     (1 match in a row at most) */
  const ev = tournament(app, { courts: 2, rules: { maxPlay: 1 }, cats: [{ type: '2x2', n: 6 }] });
  const [A, B, C, D, X] = ev.divs[0].teams;
  const t = hhmm => app.at(app.dayTs(ev, 0), hhmm);
  const mk = (home, away, hhmm, dur, court) => ({ id: home + hhmm, ev: ev.id, div: ev.divs[0].id, stage: 'pool', home, away, start: t(hhmm), dur, court });
  const s1 = mk(null, null, '10:00', 20, 'Court 1');
  const s2 = mk(null, null, '11:00', 30, 'Court 1');
  /* C plays 10:40-10:58: free for the first slot (it rests 20 minutes after it, one whole match), not for the second (2 minutes
     before it) */
  app.run('S.matches').push(mk(C, X, '10:40', 18, 'Court 2'), s1, s2);
  same(app.pairsToSlots(ev, [s1, s2], [[A, B], [C, D]]), [[C, D], [A, B]]);
});

test('« Never change nets »: a category redone with longer matches never goes to a court of the other net height', () => {
  /* with its own courts closing early, a match fell back on any court, the other net's too, and the safety net
     did not count it (Rayan, 15 Dec. 2026: the option stays a hard rule) */
  for (const end of ['15:00', '16:00', '17:00'])
    for (const mlen of [60, 75, 90]) {
      const byCourt = [0, 1, 2, 3].map(i => ({ start: '09:00', end: i < 2 ? '18:00' : end }));
      const ev = tournament(app, {
        courts: 4,
        slot: 45,
        dayCfg: [{ byCourt }],
        set: { netMode: 'never' },
        cats: [{ gender: 'Men', type: '6x6', n: 8 }, { gender: 'Women', type: '6x6', n: 8 }]
      });
      app.buildEvent(ev);
      const out = () => app.netOut(ev, mine(ev), m => app.courtNo(m.court) - 1);
      const was = out();
      ev.divs[1].mlen = mlen;
      app.relayApply(ev, ev.divs[1]);
      assert.ok(out() <= was, end + ' ' + mlen + ': ' + was + ' -> ' + out());
    }
});

test('« Never change nets »: a team that leaves is not refused for matches that did not move', () => {
  /* the blocks of courts of each net height are sized by their matches: a team that left moved the line between two heights, and
     the safety net counted matches that never moved as being on the other net (three tools refused) */
  const refused = [];
  for (const [men, women, courts] of [[5, 5, 3], [6, 7, 3], [8, 4, 4], [9, 7, 4]]) {
    const cats = [{ gender: 'Men', type: '2x2', n: men }, { gender: 'Women', type: '2x2', n: women }];
    const ev = tournament(app, { courts, slot: 45, set: { netMode: 'never', minGames: 3 }, cats });
    app.buildEvent(ev);
    const d = ev.divs[0];
    const p = d.pools.slice().sort((x, y) => y.teams.length - x.teams.length)[0];
    const r = app.absentTeam(ev, d, p.teams[p.teams.length - 1]);
    if (r.refused) refused.push(men + '+' + women + ' on ' + courts + ': ' + r.refused);
  }
  same(refused, []);
});

test('the playoffs rebuilt: a team that may play a playoff match is not left refereeing a pool match at that time', () => {
  /* the pool referees stay as they were named; a playoff match placed again may now fall while a team it may turn out to be
     referees a pool match of another category (Women play their semi-final at 18:00, one of them referees a Men pool match
     17:45-18:45): that pool match gets another referee */
  const ev = tournament(app, {
    courts: 2,
    slot: 45,
    set: { minGames: 3, netMode: 'off' },
    cats: [{ gender: 'Men', type: '2x2', n: 5, set: { mlen: 40 } }, { gender: 'Women', type: '2x2', n: 6 }]
  });
  app.buildEvent(ev);
  ev.divs[0].mlen = 60;
  app.relayApply(ev, ev.divs[0]);
  app.rebuildPlayoffs(ev);
  same(app.schedViolations(ev, mine(ev)).map(v => v.rule).filter(r => r === 'TEAM_MAYBE'), []);
});

test('a team that arrives later: only a few matches move, nothing before its time, no hard rule broken (lateRepair, 18.147)', () => {
  const ev = tournament(app, { courts: 4, slot: 45, set: { minGames: 3 }, cats: [spec.cats[0], { gender: 'Women', type: '2x2', n: 6 }] });
  app.buildEvent(ev);
  const t = ev.divs[0].teams[0];
  const before = new Map(mine(ev).map(m => [m.id, m.start + '|' + m.court]));
  const first = Math.min(
    ...mine(ev)
      .filter(m => [m.home, m.away].includes(t))
      .map(m => m.start)
  );
  app.run(`S.teams['${t}'].notBefore = '${app.hm(first + 60 * 60000)}'; S.teams['${t}'].lateRefs = true;`);
  const r = app.lateRepair(ev, t);
  assert.ok(r, 'repaired');
  same(
    app.schedViolations(ev, mine(ev)).map(v => v.rule),
    []
  );
  const moved = mine(ev).filter(m => before.get(m.id) !== m.start + '|' + m.court).length;
  assert.ok(moved > 0 && moved <= mine(ev).length / 3, moved + ' matches moved');
});

test('« Pause before a net change »: no court changes net with no time to change it, no hard rule broken, never after closing (18.149)', () => {
  const ev = tournament(app, { courts: 4, end: '21:00', slot: 45, set: { minGames: 3 }, cats: [{ gender: 'Men', type: '6x6', n: 8 }, { gender: 'Women', type: '6x6', n: 6 }, { gender: 'Coed', type: '4x4', n: 6 }] });
  ev.netPause = true;
  app.buildEvent(ev);
  const ms = mine(ev);
  const net = Object.fromEntries(ev.divs.map(d => [d.id, app.netOf(d)]));
  const by = {};
  ms.forEach(m => (by[m.court] = by[m.court] || []).push(m));
  Object.values(by).forEach(l => {
    l.sort((a, b) => a.start - b.start);
    for (let i = 1; i < l.length; i++) if (net[l[i].div] !== net[l[i - 1].div]) assert.ok(l[i].start > app.mEnd(l[i - 1]), l[i].court);
  });
  same(app.schedViolations(ev, ms).map(v => v.rule), []);
  assert.ok(Math.max(...ms.map(app.mEnd)) <= app.lastClosing(ev));
  assert.equal(ev.report.me.end, Math.max(...ms.map(app.mEnd)));
});

/* The tests below play a tournament of 9 January 2027 at a given time of that day. */
const setClock = (app, h) =>
  app.run(`Date.now = () => ${app.at(new Date(2027, 0, 9).getTime(), h)}`);
const women2x2 = {
  courts: 2,
  slot: 45,
  start: '08:30',
  end: '19:00',
  set: { b3Min: 60 },
  cats: [{ gender: 'Women', type: '2x2', n: 8, set: { advAll: 6, rfmt: { f: 'b3-21-15', qf: 'b3-21-15', sf: 'b3-21-15', cons: 'b3-21-15' } } }]
};

test('« Redo this category » once started: a match under way or whose time has passed does not move, score entered or not', () => {
  const app = load('js/sched/edits.js');
  for (const scored of [true, false]) {
    const ev = tournament(app, women2x2);
    app.buildEvent(ev);
    const ms = app.S.matches.filter(m => m.ev === ev.id).sort((a, b) => a.start - b.start);
    const first = ms[0].start;
    ev.started = true;
    setClock(app, '09:30');
    if (scored) ms.filter(m => m.start === first).forEach(m => Object.assign(m, { status: 'posted', sets: [[21, 10], [21, 12]] }));
    const now = app.run('Date.now()');
    const begun = () => app.S.matches.filter(m => m.ev === ev.id && m.start < now).map(m => [m.id, m.start, m.court].join('|')).sort();
    const was = begun();
    assert.ok(was.length > 2);
    assert.ok(!app.relayApply(ev, ev.divs[0]).refused);
    same(begun(), was);
  }
});

test('« Redo this category » when only the clock says it began: a team that just joined gets its matches', () => {
  const app = load('js/sched/edits.js');
  const ev = tournament(app, women2x2);
  app.buildEvent(ev);
  ev.started = true;
  setClock(app, '08:35');
  const d = ev.divs[0];
  app.S.teams.late = Object.assign({}, app.S.teams[d.teams[0]], { id: 'late', name: 'Nouvelle' });
  d.teams.push('late');
  d.pools[0].teams.push('late');
  assert.ok(!app.relayApply(ev, d).refused);
  assert.ok(app.S.matches.some(m => m.home === 'late' || m.away === 'late'));
  /* later, with nothing new, nothing under way moves */
  setClock(app, '10:20');
  const begun = () => app.S.matches.filter(m => m.start < app.run('Date.now()')).map(m => [m.id, m.start, m.court].join('|')).sort();
  const was = begun();
  app.relayApply(ev, d);
  same(begun(), was);
});

test('« Redo this category » once started: a change in another category does not move a match under way', () => {
  const app = load('js/sched/edits.js');
  const ev = tournament(app, { courts: 4, cats: [{ n: 8 }, { n: 8 }] });
  app.buildEvent(ev);
  ev.started = true;
  setClock(app, '09:10');
  ev.divs[1].teams.pop();
  ev.schedStale = true;
  const now = app.run('Date.now()');
  const begun = () => app.S.matches.filter(m => m.div === 'c1' && m.start < now).map(m => [m.id, m.start, m.court].join('|')).sort();
  const was = begun();
  assert.ok(was.length > 0);
  app.relayApply(ev, ev.divs[0]);
  same(begun(), was);
});

test('« Redo this category » once started: the matches to come take the new length of the category', () => {
  const app = load('js/sched/edits.js');
  const ev = tournament(app, { courts: 4, cats: [{ n: 8 }] });
  app.buildEvent(ev);
  ev.started = true;
  setClock(app, '09:05');
  ev.divs[0].mlen = 40;
  assert.ok(!app.relayApply(ev, ev.divs[0]).refused);
  const later = app.S.matches.filter(m => m.stage === 'pool' && m.start > app.run('Date.now()'));
  assert.ok(later.length > 0 && later.every(m => app.mLen(m) === 40 * 60000));
});

test('« Redo this category » with nothing changed ends no later: the consolation final never takes a semi-final\'s court', () => {
  const app = load('js/sched/edits.js');
  const ev = tournament(app, women2x2);
  app.buildEvent(ev);
  const end = () => Math.max(...app.S.matches.filter(m => m.ev === ev.id).map(app.mEnd));
  const was = end();
  ev.started = true;
  setClock(app, '08:35');
  assert.ok(!app.relayApply(ev, ev.divs[0]).refused);
  assert.equal(app.hm(end()), app.hm(was));
});

test('« Adjust » with matches that last longer: the day shifts by what the matches gained, no round goes to the end of the day', () => {
  const app = load('js/sched/edits.js');
  const ev = tournament(app, { courts: 4, slot: 60, end: '19:00', cats: [{ type: '6x6', n: 12 }] });
  app.buildEvent(ev);
  const ms = () => app.S.matches.filter(m => m.ev === ev.id);
  const end = () => Math.max(...ms().map(app.mEnd));
  const was = end();
  const order = () => ms().filter(m => m.stage === 'pool').sort((a, b) => a.start - b.start || app.courtNo(a.court) - app.courtNo(b.court)).map(m => m.id);
  const first = order();
  ev.started = true;
  setClock(app, '10:30');
  ms().filter(m => m.start < app.run('Date.now()')).forEach(m => (m.dur = 60));
  ev.slot = 70;
  app.syncDays(ev);
  const p = app.adjustApply(ev);
  assert.ok(p && !p.refused);
  assert.ok(end() - was <= 40 * app.MIN, 'ends at ' + app.hm(end()) + ', before: ' + app.hm(was));
  same(order(), first);
  same(app.schedViolations(ev, ms()), []);
});

test('a team that leaves: with « each team takes 2 courts » its normal pairs are not said to be a lack of teams', () => {
  const app = load('js/sched/edits.js');
  const cats = [{ gender: 'Men', type: '6x6', n: 10 }];
  const ev = tournament(app, { courts: 4, slot: 60, rules: { refPair: true, refCourts: 2 }, set: { minGames: 4 }, cats });
  app.buildEvent(ev);
  assert.ok(app.S.matches.some(m => m.refDouble), 'some teams referee two courts');
  same(app.absentTeam(ev, ev.divs[0], ev.divs[0].teams[9]).doubled, []);
});

test('« Adjust » over two days: longer matches shift day 1 too, although the finals of day 2 do not move', () => {
  const app = load('js/sched/edits.js');
  const cats = [{ gender: 'Men', type: '6x6', n: 12 }];
  const ev = tournament(app, { courts: 4, start: '09:00', end: '19:00', days: 2, slot: 60, set: { poDay: 1, minGames: 4 }, cats });
  app.buildEvent(ev);
  const ms = () => app.S.matches.filter(m => m.ev === ev.id);
  const day1 = () => ms().filter(m => app.schedDay(ev, m.start) === 0).sort((a, b) => a.start - b.start);
  const rounds = new Set(day1().map(m => m.start)).size;
  const was = Math.max(...day1().map(app.mEnd));
  ev.started = true;
  setClock(app, '08:30');
  ev.slot = 70;
  assert.ok(!app.adjustApply(ev).refused);
  const grew = (Math.max(...day1().map(app.mEnd)) - was) / 60000;
  assert.ok(grew <= rounds * 10, `day 1 ends ${grew} minutes later for ${rounds} rounds of 10 more minutes`);
});

test('« Adjust » leaves alone the matches of a category that was removed', () => {
  const app = load('js/sched/edits.js');
  const ev = tournament(app, { courts: 4, slot: 60, cats: [{ n: 6 }, { n: 6 }] });
  app.buildEvent(ev);
  ev.started = true;
  setClock(app, '08:00');
  ev.divs.pop();
  assert.ok(app.adjustPlan(ev));
});
