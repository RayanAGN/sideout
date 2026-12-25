window.__dbg = ev => { const L='ABCDEFGH'; const all = () => S.matches.filter(m=>m.ev===ev.id);
const a = objective(ev, all()); const d = ev.divs[0]; const day0 = all().reduce((x,m)=>Math.min(x,m.start), Infinity);
const at = (lab, min, c) => { const m = all().find(m => m.div === d.id && m.stage !== 'pool' && m.label === lab); m.start = day0 + min * 60000; m.court = courtName(c - 1); };
at('QF3', 360, 6); at('QF4', 385, 1); at('SF2', 445, 1); at('F', 505, 1);
{ const A = all(), O = A.filter(m=>m.stage!=='pool'); O.forEach(m=>{m.ref=null;m.refSpec=null;m.refCoi=false;m.refDouble=false;}); assignRefs(ev, A, O, false); }
const ms = all().sort((x,y)=>x.start-y.start || courtNo(x.court)-courtNo(y.court)); const b = objective(ev, ms);
return JSON.stringify({cmp: objCmp(b.v, a.v), a: a.v, b: b.v, hard: schedViolations(ev, ms), noRef: ms.filter(m=>!m.ref&&!m.refSpec).length}) + '\n' +
 ms.filter(m=>m.stage!=='pool').map(m => hm(m.start)+'-'+hm(mEnd(m))+' c'+courtNo(m.court)+' '+L[ev.divs.findIndex(d=>d.id===m.div)]+':'+m.label+' ref='+(m.ref?tName(m.ref).slice(0,7):m.refSpec||'NONE')).join('\n'); };
