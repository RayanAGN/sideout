const { load, tournament } = require('/home/user/sideout-rest/tests/unit/load.js');
const app = load('js/sched/report.js');
const B3 = { early: 'b3-21-15', qf: 'b3-21-15', sf: 'b3-21-15', f: 'b3-21-15', cons: 'b3-21-15' };
const out = [2, 3].map(mp => {
  const ev = tournament(app, { courts: 3, slot: 60, end: '19:00', rules: { maxPlay: mp }, set: { b3Min: 60 }, cats: [{ gender: 'Men', type: '6x6', n: 8, pools: [[1, 2, 3, 4], [5, 6, 7, 8]], set: { advAll: 8, rfmt: B3 } }] });
  app.buildEvent(ev);
  const ms = app.run('S.matches').filter(m => m.ev === ev.id);
  return { v: ev.report.v, l: ms.map(m => [app.hm(m.start), m.court, m.stage, m.label || m.pool, m.home || m.hs, m.away || m.as, m.ref || m.refSpec].join(' ')).sort() };
});
console.log(JSON.stringify(out[0].v)); console.log(JSON.stringify(out[1].v));
out[0].l.forEach((x, i) => { if (x !== out[1].l[i]) console.log(x, ' | ', out[1].l[i]); });
