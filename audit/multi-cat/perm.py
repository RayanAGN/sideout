import json,sys
# usage: perm.py spec.json '1>1,3>2,4>3,2>4'   (old court > new court)
spec=json.loads(open(sys.argv[1]).read())
js = r'''
window.__dbg = ev => { const L='ABCDEFGH'; const all = () => S.matches.filter(m=>m.ev===ev.id);
const MAP = Object.fromEntries("__MAP__".split(',').map(s => s.split('>').map(Number)));
const nc = m => courtName((MAP[courtNo(m.court)] || courtNo(m.court)) - 1);
const a = objective(ev, all());
const pure = all().map(m => Object.assign({}, m, { court: nc(m) })); const p = objective(ev, pure);
all().forEach(m => { if (m.stage === 'pool') m.court = nc(m); });
rebuildPlayoffs(ev);
const ms = all().sort((x,y)=>x.start-y.start || courtNo(x.court)-courtNo(y.court)); const b = objective(ev, ms);
const n = Math.max(...ev.dayCfg.map(c=>c.courts));
const lab = m => L[ev.divs.findIndex(d=>d.id===m.div)] + ':' + (m.stage==='pool' ? 'P'+m.pool : (m.stage==='cons'?'c':'')+m.label) + (m.ref||m.refSpec?'':'!');
const T=[...new Set(ms.map(m=>m.start))].sort((x,y)=>x-y);
const grid = T.map(t => hm(t)+' '+Array.from({length:n},(_,c)=>{const m=ms.find(x=>x.start===t&&courtNo(x.court)===c+1);return (m?lab(m):'').padEnd(8);}).join('|')).join('\n');
return JSON.stringify({keys: OBJ_KEYS, was: a.v, pureRelabel: {cmp: objCmp(p.v, a.v), v: p.v, hard: schedViolations(ev, pure).length, apart: [a.apart, p.apart], strays: [a.strays, p.strays]}, relabelPoolsThenPlacePlayoffs: {cmp: objCmp(b.v, a.v), v: b.v, hard: schedViolations(ev, ms).length}}) + '\n' + grid; };
'''.replace('__MAP__', sys.argv[2])
spec['code']=js; print(json.dumps(spec))
