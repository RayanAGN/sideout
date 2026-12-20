/* Unit tests « ressemblance Chris »: Chris's two real tournaments of 18 Dec. 2026 (Messenger, screenshots of his MyTeamClick grids),
   built from the same settings as the bench scenarios vrs-1218a and vrs-1218b (tests/stress.js, VRS_1218), and judged on what his
   grids show: each category keeps its block of side-by-side courts, no pool match strays from it, the day ends about when his did,
   and the fastest schedule stays an option when it is not the clean one (Rayan, 19 Dec.). Two whole builds: about 20 seconds.
   A gap still known is a `todo` test: it is reported, it does not fail the suite; when the generator meets it, make it a test. */
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { load, tournament, same } = require('./load.js');

/* ---------------------------------------------------------------- Chris's two tournaments */
/* Formats read from his grids: pools of 2 sets to 21, playoffs best of 3 (21-15) of 1 h, the first playoff round in 1 set to 25. */
const FMT = { fmt: 'f2-21', consAll: 0, rfmt: { f: 'b3-21-15', qf: 'b3-21-15', sf: 'b3-21-15', cons: 'b3-21-15', early: 'f1-25' } };
const cat = (gender, level, n, adv) => ({ gender, type: '2x2', n, set: Object.assign({ level, advAll: adv }, FMT) });
const SETTINGS = { start: '08:30', end: '21:00', courts: 10, slot: 45, set: { minGames: 4, b3Min: 60, netMode: '' } };
const RULES = { maxPlay: 2, maxBreak: 2, refCourts: 2, refPreferBreak: true };
/* his: the time his own day ends on his grid; faster: true when a faster schedule with strays exists (the 51 teams: 19:30) */
const CHRIS = [
  {
    id: 'vrs-1218a',
    his: '19:00',
    cats: [cat('Men', 'A', 13, 8), cat('Women', 'A', 8, 6), cat('Coed', 'A', 16, 8), cat('Women', 'B', 10, 6)]
  },
  {
    id: 'vrs-1218b',
    his: '19:40',
    faster: true,
    cats: [cat('Men', 'A', 20, 12), cat('Coed', 'A', 13, 8), cat('Women', 'A', 11, 6), cat('Women', 'B', 7, 4)]
  }
];

/* ---------------------------------------------------------------- one build each, judged by the tests below */
const built = CHRIS.map(t => {
  const app = load('js/sched/report.js');
  const ev = tournament(app, Object.assign({ rules: RULES, cats: t.cats }, SETTINGS));
  app.buildEvent(ev);
  const ms = app.run('S.matches').filter(m => m.ev === ev.id);
  return { t, app, ev, ms, pool: ms.filter(m => m.stage === 'pool') };
});
const toMin = hm => +hm.slice(0, 2) * 60 + +hm.slice(3);
/* the court numbers a category's pool matches use, in order */
const poolCourts = (b, d) => [...new Set(b.pool.filter(m => m.div === d.id).map(m => b.app.courtNo(m.court)))].sort((x, y) => x - y);

/* ---------------------------------------------------------------- what his grids show */
built.forEach(b => {
  const { t, app, ev, ms, pool } = b;

  test(`${t.id}: no hard rule broken`, () =>
    same(
      app.schedViolations(ev, ms).map(v => v.rule),
      []
    ));

  test(`${t.id}: no pool match away from its category's block of courts (his grids: none)`, () => {
    assert.equal(
      app.strayMatches(
        pool,
        m => m.div,
        m => m.court,
        m => m.start
      ),
      0
    );
  });

  test(`${t.id}: each category plays its pools on side-by-side courts`, () => {
    ev.divs.forEach(d => {
      const c = poolCourts(b, d);
      assert.equal(c[c.length - 1] - c[0] + 1, c.length, d.name + ' on courts ' + c.join(','));
    });
  });

  test(`${t.id}: the day ends at most ${app.STRAY_MAX_MIN} min after his (${t.his}), the most a clean schedule may cost`, () => {
    const end = app.hm(app.objective(ev, ms).endAt);
    assert.ok(toMin(end) <= toMin(t.his) + app.STRAY_MAX_MIN, 'ends at ' + end);
  });

  if (t.faster)
    test(`${t.id}: the faster schedule stays an option (Rayan, 19 Dec.: the clean one is recommended)`, () => {
      const end = app.objective(ev, ms).endAt;
      assert.ok(
        (ev.report.alts || []).some(a => a.kind === 'end' && a.m.end < end),
        'no earlier « end » option'
      );
    });

  /* Chris puts the men from court 1 up: the blocks follow the order of the categories (inCourtOrder, build.js, 18.146). Known gap in
     vrs-1218a: there every block shares a court with the next one (the men's pools borrow a court of the mixed and of the women),
     so the blocks can only be turned around, and turned around the women come first. The layout itself would have to be made in
     the order of the categories. */
  const gap = t.id === 'vrs-1218a' ? { todo: 'the blocks share courts: only the layout can put the men first' } : {};
  test(`${t.id}: the men play their pools from court 1, as on his grids`, gap, () => {
    const men = ev.divs.find(d => d.gender === 'Men');
    assert.equal(poolCourts(b, men)[0], 1);
  });
});
