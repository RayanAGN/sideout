/* scratch: placePlayoffs on a hand-made pool phase. node hand.js <repo> '<json: {courts, slot, n, set, poolEnd:[hh:mm per court]}>' */
'use strict';
const repo = process.argv[2], o = JSON.parse(process.argv[3]);
const { load, tournament } = require(repo + '/tests/unit/load.js');
const app = load('js/sched/build.js');
const ev = tournament(app, { courts: o.courts, slot: o.slot || 60, cats: o.cats });
const hm = t => app.hm(t);
ev.divs.forEach(d => app.makePools(d));
/* one pool match per court and per hour from 09:00 to the court's end, of the category given for the court */
const open = app.dayOpens(ev, 0), H = 3600000, ms = [];
o.poolEnd.forEach((e, c) => {
  const [cat, hh] = Array.isArray(e) ? e : [0, e];
  const d = ev.divs[cat];
  for (let t = open; t < open + (hh - 9) * H; t += H) ms.push(app.mkMatch({ ev: ev.id, div: d.id, stage: 'pool', pool: d.pools[0].id, court: app.courtName(c), start: t, dur: 60, home: d.teams[0], away: d.teams[1] }));
});
if (o.tries) app.run('globalThis.__TRIES = true');
const po = app.placePlayoffs(ev, ev.divs, ms);
const all = po.slice().sort((a, b) => a.start - b.start || app.courtNo(a.court) - app.courtNo(b.court));
const T = [...new Set(all.map(m => m.start))].sort((a, b) => a - b);
T.forEach(t => console.log(hm(t).padStart(6) + ' ' + Array.from({ length: o.courts }, (_, c) => { const m = all.find(x => x.start === t && app.courtNo(x.court) === c + 1);
  return (m ? (ev.divs.length > 1 ? 'ABC'[ev.divs.findIndex(d => d.id === m.div)] + ':' : '') + (m.stage === 'cons' ? 'c' : '') + m.label + '(' + m.dur + ')' : '').padEnd(12); }).join('|')));
console.log('END ' + hm(Math.max(...all.map(m => app.mEnd(m)))));
