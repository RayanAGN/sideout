'use strict';
const { test } = require('node:test');
const { load, tournament } = require(process.env.LOADJS);
const app = load('js/sched/build.js');
const B3 = { early: 'b3-21-15', qf: 'b3-21-15', sf: 'b3-21-15', f: 'b3-21-15', cons: 'b3-21-15' };
const beach = (courts, cats, more) =>
  Object.assign({ courts, slot: 45, set: { minGames: 4, b3Min: 60 }, cats: cats.map(c => Object.assign({}, c, { set: Object.assign({ rfmt: B3 }, c.set) })) }, more);
test('x', () => {
  const typed = [[3, 4], [1, 2], [2, 4], [1, 3], [2, 3], [1, 4]];
  const cat = { type: '2x2', n: 8, set: { advAll: 4 }, plan: [{ size: 4, seq: typed }, { size: 4 }] };
  const ev = tournament(app, beach(4, [cat]));
  app.buildEvent(ev);
  const ms = app.run('S.matches').filter(m => m.ev === ev.id);
  const d = ev.divs[0];
  d.pools.forEach(p => {
    const order = app.poolMatches(d, p).map(([a, b]) => [a, b].sort().join());
    const played = ms.filter(m => m.stage === 'pool' && m.pool === p.id);
    console.log(p.id, order.map(k => { const m = played.find(m => [m.home, m.away].sort().join() === k); return app.hm(m.start) + '/' + m.court; }).join(' '));
  });
  console.log('vec', JSON.stringify(ev.report.v), 'layout', ev.report.layout, 'end', app.hm(Math.max(...ms.map(m => app.mEnd(m)))), 'refCap', app.refCap(ev));
});
