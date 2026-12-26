const { load, tournament } = require('/home/user/sideout-rest/tests/unit/load.js');
const app = load('js/sched/edits.js');
const mine = ev => app.run('S.matches').filter(m => m.ev === ev.id);
const hm = t => app.hm(t);
let n = 0;
for (let i = 0; i < 60 && n < 6; i++) {
  const spec = mp => ({ courts: 2 + (i % 3), slot: [30, 45, 60][i % 3], end: ['13:00', '14:00', '15:00', '16:00'][i % 4], rules: { maxPlay: mp }, set: { minGames: [0, 3, 4][(i >> 1) % 3] },
    cats: [{ gender: 'Men', type: '6x6', n: 5 + (i % 5) }, { gender: 'Women', type: '6x6', n: 4 + (i % 3) }] });
  const go = mp => { const ev = tournament(app, spec(mp)); app.buildEvent(ev); const b = [hm(Math.max(...mine(ev).map(app.mEnd))), app.thirdsInRow(ev, mine(ev)).length];
    const r = app.relayApply(ev, ev.divs[0]); const ms = mine(ev); return { build: b, refused: r && r.refused, end: Math.max(...ms.map(app.mEnd)), endS: hm(Math.max(...ms.map(app.mEnd))), thirds: app.thirdsInRow(ev, ms).length, hard: app.schedViolations(ev, ms).length }; };
  const a = go(3), b = go(2);
  if (a.thirds && !a.refused) { n++; console.log(i, JSON.stringify(spec(3)).slice(0, 200), '\n  box on ', JSON.stringify(a), '\n  box off', JSON.stringify(b)); }
}
