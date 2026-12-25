window.__dbg = ev => { const L='ABCDEFGH'; const ms = S.matches.filter(m=>m.ev===ev.id&&m.stage!=='pool').sort((x,y)=>x.start-y.start);
const lab = id => { const m = S.matches.find(x=>x.id===id); return m ? L[ev.divs.findIndex(d=>d.id===m.div)]+':'+m.label : id; };
const seat = s => /^[WL]:/.test(s||'') ? s[0]+'('+lab(s.slice(2))+')' : s;
return '\n'+ms.map(m => hm(m.start)+'-'+hm(mEnd(m))+' c'+courtNo(m.court)+' '+lab(m.id)+' '+seat(m.hs)+' v '+seat(m.as)+' ref='+(m.ref?tName(m.ref):seat(m.refSpec)||'NONE')).join('\n'); };
