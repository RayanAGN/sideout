window.__dbg = ev => { const L='ABCDEFGH'; const all = () => S.matches.filter(m=>m.ev===ev.id);
const PAT = [[0,1,1,2],[0,2,4,3],[1,1,5,6],[1,2,1,3],[2,1,4,2],[3,1,1,6],[3,2,5,3],[4,1,4,6],[4,2,5,2]]; /* round, court (1|2), team, team : the men of t04 */
const a = objective(ev, all());
const day0 = all().reduce((x,m)=>Math.min(x,m.start), Infinity);
ev.divs.forEach((d, di) => { const len = di === 0 ? 60 : 45; const num = t => +tName(t).split(' ')[1];
  const pm = all().filter(m => m.div === d.id && m.stage === 'pool');
  PAT.forEach(([r, c, x, y]) => { const m = pm.find(m => (num(m.home) === x && num(m.away) === y) || (num(m.home) === y && num(m.away) === x)); if (!m) throw new Error('no match ' + x + '-' + y);
    m.start = day0 + r * len * 60000; m.court = courtName(di * 2 + c - 1); m.ref = null; m.refSpec = null; m.refDouble = false; }); });
{ const A = all(), P = A.filter(m=>m.stage==='pool'), O = A.filter(m=>m.stage!=='pool'); O.forEach(m=>{m.ref=null;m.refSpec=null;}); assignRefs(ev, A, P, true); assignRefs(ev, A, O, false); }
const ms = all().sort((x,y)=>x.start-y.start || courtNo(x.court)-courtNo(y.court)); const b = objective(ev, ms);
return JSON.stringify({cmp: objCmp(b.v, a.v), a: a.v, b: b.v, hard: schedViolations(ev, ms), noRef: ms.filter(m=>!m.ref&&!m.refSpec).length}) + '\n' +
 ms.map(m => hm(m.start)+' c'+courtNo(m.court)+' '+L[ev.divs.findIndex(d=>d.id===m.div)]+':'+(m.stage==='pool'?'P':m.label)+' '+(m.home?tName(m.home).slice(0,7):m.hs)+' v '+(m.away?tName(m.away).slice(0,7):m.as)+' ref='+(m.ref?tName(m.ref).slice(0,7):m.refSpec||'NONE')).join('\n'); };
