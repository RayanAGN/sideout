const { load, tournament } = require('/home/user/sideout-rest/tests/unit/load.js');
const app = load('js/sched/report.js');
const specs = JSON.parse(process.argv[2]);
for (const sp of specs) for (const mp of [2, 3]) {
  const spec = JSON.parse(JSON.stringify(sp)); spec.rules = Object.assign({}, spec.rules, { maxPlay: mp });
  const ev = tournament(app, spec);
  const t0 = Date.now(); app.buildEvent(ev); const dt = Date.now() - t0;
  const ms = app.run('S.matches').filter(m => m.ev === ev.id);
  const pool = ms.filter(m => m.stage === 'pool');
  const end = app.hm(Math.max(...ms.map(m => app.mEnd(m))));
  const v = ev.report.v;
  const off = pool.filter(m => (new Date(m.start).getMinutes() * 60000) % (ev.slot * 60000) !== 0 && ((m.start - app.dayOpens(ev, 0)) % (ev.slot * 60000)) !== 0).length;
  console.log(JSON.stringify(sp).slice(0, 110), 'mp' + mp, 'end', end, 'late', v[1], 'lateN', v[2], 'thirds', v[3], 'hard', v[0], 'poolOffGrid', off, 'pools', JSON.stringify(ev.divs.map(d => d.pools.map(p => p.teams.length))), 'pm', pool.length, 'po', ms.length - pool.length, 'runs', JSON.stringify(app.poolRuns(ev, ms).map(r => r.ms.length).sort().reverse().slice(0, 4)), dt + 'ms');
}
