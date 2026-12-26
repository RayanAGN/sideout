const { load, tournament } = require('/home/user/sideout-rest/tests/unit/load.js');
const app = load('js/sched/edits.js');
const mine = ev => app.run('S.matches').filter(m => m.ev === ev.id);
const hm = t => app.hm(t);
const spec = mp => ({ courts: 3, slot: 45, end: '14:00', rules: { maxPlay: mp }, set: { minGames: 0 }, cats: [{ gender: 'Men', type: '6x6', n: 8 }, { gender: 'Women', type: '6x6', n: 5 }] });
for (const mp of [2, 3]) { const ev = tournament(app, spec(mp)); app.buildEvent(ev);
  const endOf = (div) => hm(Math.max(...mine(ev).filter(m => !div || m.div === div).map(app.mEnd)));
  console.log(mp, 'build', endOf(), 'men', endOf(ev.divs[0].id), 'women', endOf(ev.divs[1].id));
  app.relayApply(ev, ev.divs[0]);
  console.log(mp, 'relay', endOf(), 'men', endOf(ev.divs[0].id), 'women', endOf(ev.divs[1].id), 'thirds', app.thirdsInRow(ev, mine(ev)).length);
  const T = app.thirdsInRow(ev, mine(ev)); T.forEach(m => console.log('   third', hm(m.start), m.court, m.div)); }
