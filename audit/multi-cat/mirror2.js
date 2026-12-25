window.__dbg = ev => { const L='ABCDEFGH'; const all = () => S.matches.filter(m=>m.ev===ev.id); const n = Math.max(...ev.dayCfg.map(c=>c.courts));
const a = objective(ev, all());
all().forEach(m => { if (m.stage==='pool') m.court = courtName(n - courtNo(m.court)); });
rebuildPlayoffs(ev);
const ms = all().sort((x,y)=>x.start-y.start); const b = objective(ev, ms);
const lab = m => L[ev.divs.findIndex(d=>d.id===m.div)] + ':' + (m.stage==='pool' ? 'P'+m.pool : (m.stage==='cons'?'c':'')+m.label) + (m.ref||m.refSpec?'':'!');
const T=[...new Set(ms.map(m=>m.start))].sort((x,y)=>x-y);
const grid = T.map(t => hm(t)+' '+Array.from({length:n},(_,c)=>{const m=ms.find(x=>x.start===t&&courtNo(x.court)===c+1);return (m?lab(m):'').padEnd(8);}).join('|')).join('\n');
return JSON.stringify({cmp: objCmp(b.v, a.v), a: a.v, b: b.v, hardB: schedViolations(ev, ms).length, apart:[a.apart,b.apart], strays:[a.strays,b.strays], pref:[a.pref,b.pref]}) + '\n' + grid; };
