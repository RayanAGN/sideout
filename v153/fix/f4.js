const { load, tournament } = require('/home/user/sideout-rest/tests/unit/load.js');
const app = load('js/sched/edits.js');
const mine = ev => app.run('S.matches').filter(m => m.ev === ev.id);
let st = { n: 0, relay: 0, absent: 0 }, shown = 0;
for (let i = 0; i < 40; i++) {
  const mk = () => tournament(app, { courts: 3 + (i % 3), slot: [45, 60][i % 2], end: '22:00', rules: { maxPlay: 3 }, set: { minGames: 4 },
    cats: [{ gender: 'Men', type: '6x6', n: 6 + (i % 5) }, { gender: 'Women', type: '6x6', n: 4 + (i % 4) }] });
  const T = ev => app.thirdsInRow(ev, mine(ev)).length, late = ev => Math.max(...mine(ev).map(app.mEnd)) > app.lastClosing(ev);
  let ev = mk(); app.buildEvent(ev); if (T(ev) || late(ev)) continue; st.n++;
  const r = app.relayApply(ev, ev.divs[0]); const a = [T(ev), late(ev), r && r.refused];
  ev = mk(); app.buildEvent(ev); const x = app.absentTeam(ev, ev.divs[0], ev.divs[0].teams[1]); const b = [T(ev), late(ev), x && x.refused];
  if (a[0] && !a[1]) st.relay++; if (b[0] && !b[1]) st.absent++;
  if ((a[0] || b[0]) && shown++ < 8) console.log(i, 'courts', 3 + (i % 3), 'slot', [45, 60][i % 2], 'n', 6 + (i % 5), 4 + (i % 4), 'relay', a, 'absent', b);
}
console.log(st);
