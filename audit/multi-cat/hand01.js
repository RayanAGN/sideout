capStatusNow(ev); takeWay(ev);
ev.divs.forEach(d => { if (!poolsMatch(d)) makePools(d); ensurePlan(d); (d.plan||[]).forEach(r => { if (r.size===4) r.seq=[[1,4],[2,3],[1,3],[2,4],[1,2],[3,4]]; }); });
window.__dbg = ev => { const L='ABCDEFGH'; const all = () => S.matches.filter(m=>m.ev===ev.id); const day0 = midnight(all()[0].start) + 9*3600000;
/* pool X: pair -> [round, court offset]; pool Y the same */
const X = { '1-4': [0,0], '2-3': [0,1], '1-3': [1,0], '2-4': [1,1], '1-2': [3,0], '3-4': [3,1] };
const Y = { '1-4': [0,2], '2-3': [1,2], '1-3': [2,2], '2-4': [2,1], '1-2': [4,2], '3-4': [4,1] };
ev.divs.forEach((d, di) => d.pools.forEach((p, pi) => { const pos = t => p.teams.indexOf(t) + 1;
  all().filter(m => m.div === d.id && m.stage === 'pool' && m.pool === p.id).forEach(m => { const k = [pos(m.home), pos(m.away)].sort().join('-'); const [r, c] = (pi ? Y : X)[k];
    m.start = day0 + r * 3600000; m.court = courtName(di * 3 + c); m.ref = null; m.refSpec = null; m.refDouble = false; }); }));
const at = (di, lab, h, c) => { const m = all().find(m => m.div === ev.divs[di].id && m.stage !== 'pool' && m.label === lab); m.start = midnight(m.start) + h * 3600000; m.court = courtName(c - 1); m.ref = null; m.refSpec = null; m.refCoi = false; m.refDouble = false; };
[['QF1',14,1],['QF2',14,2],['QF3',14,3],['QF4',14,4],['SF1',15,1],['SF2',15,2],['F',16,1]].forEach(x => at(0, ...x));
[['QF1',14,5],['QF2',14,6],['QF3',15,5],['QF4',15,6],['SF1',16,5],['SF2',16,6],['F',17,5]].forEach(x => at(1, ...x));
{ const A = all(), P = A.filter(m=>m.stage==='pool'), O = A.filter(m=>m.stage!=='pool'); assignRefs(ev, A, P, true); assignRefs(ev, A, O, false); }
const ms = all().sort((x,y)=>x.start-y.start || courtNo(x.court)-courtNo(y.court)); const b = objective(ev, ms);
const lab = m => L[ev.divs.findIndex(d=>d.id===m.div)] + ':' + (m.stage==='pool' ? 'P'+m.pool : m.label) + (m.ref||m.refSpec?'':'!');
const T=[...new Set(ms.map(m=>m.start))].sort((x,y)=>x-y);
const grid = T.map(t => hm(t)+' '+Array.from({length:6},(_,c)=>{const m=ms.find(x=>x.start===t&&courtNo(x.court)===c+1);return (m?lab(m):'').padEnd(8);}).join('|')).join('\n');
return JSON.stringify({v: b.v, hard: schedViolations(ev, ms), noRef: ms.filter(m=>!m.ref&&!m.refSpec).length, end: hm(Math.max(...ms.map(mEnd))), strays: b.strays, apart: b.apart}) + '\n' + grid; };
