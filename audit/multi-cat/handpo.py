import json,sys
# usage: handpo.py spec.json 'A:QF1=14:15@1,B:SF1=15:00@5,...'
spec=json.loads(open(sys.argv[1]).read()); moves=sys.argv[2]
js = r'''
window.__dbg = ev => { const L='ABCDEFGH'; const all = () => S.matches.filter(m=>m.ev===ev.id);
const a = objective(ev, all()); const day0 = midnight(all()[0].start);
const MOVES = "__MOVES__".split(',').map(s => { const [k, v] = s.split('='); const [c, lab] = k.split(':'); const [t, ct] = v.split('@'); const [h, mi] = t.split(':'); return { c: L.indexOf(c), lab, min: +h*60 + +mi, court: +ct }; });
MOVES.forEach(o => { const m = all().find(m => m.div === ev.divs[o.c].id && m.stage !== 'pool' && (m.stage==='cons'?'c':'')+m.label === o.lab); if (!m) throw new Error('no ' + o.lab); m.start = day0 + o.min * 60000; m.court = courtName(o.court - 1); });
{ const A = all(), O = A.filter(m=>m.stage!=='pool'); O.forEach(m=>{m.ref=null;m.refSpec=null;m.refCoi=false;m.refDouble=false;}); assignRefs(ev, A, O, false); }
const ms = all().sort((x,y)=>x.start-y.start || courtNo(x.court)-courtNo(y.court)); const b = objective(ev, ms);
const lab = id => { const m = S.matches.find(x=>x.id===id); return m ? L[ev.divs.findIndex(d=>d.id===m.div)]+':'+m.label : id; };
const seat = s => /^[WL]:/.test(s||'') ? s[0]+'('+lab(s.slice(2))+')' : s;
return JSON.stringify({cmp: objCmp(b.v, a.v), a: a.v, b: b.v, hard: schedViolations(ev, ms), noRef: ms.filter(m=>!m.ref&&!m.refSpec).length, end: hm(Math.max(...ms.map(mEnd)))}) + '\n' +
 ms.filter(m=>m.stage!=='pool').map(m => hm(m.start)+'-'+hm(mEnd(m))+' c'+courtNo(m.court)+' '+lab(m.id)+' ref='+(m.ref?tName(m.ref).slice(0,8):seat(m.refSpec)||'NONE')).join('\n'); };
'''.replace('__MOVES__', moves)
spec['code']=js; print(json.dumps(spec))
