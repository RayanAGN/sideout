const fs=require('fs');
const dbg = function(ev){
  const out=[]; const ms=S.matches.filter(m=>m.ev===ev.id);
  const hmOf=t=>{const d=new Date(t);return String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0')};
  const o0=objective(ev,ms); out.push('BEFORE v='+JSON.stringify(o0.v)+' minorParts? '+JSON.stringify(Object.keys(o0)));
  const map={1:1,6:2,2:3,3:4,4:5,5:6};
  ms.filter(m=>m.stage==='pool'&&['13:00','14:00'].includes(hmOf(m.start))).forEach(m=>{m.court=courtName(map[courtNo(m.court)]-1);});
  const pool=ms.filter(m=>m.stage==='pool'); ms.forEach(m=>{m.ref=null;m.refSpec=null;m.refDouble=false;});
  assignRefs(ev, ms, pool, true); assignRefs(ev, ms, ms.filter(m=>m.stage!=='pool'), false);
  ms.sort((a,b)=>a.start-b.start||courtNo(a.court)-courtNo(b.court));
  ms.filter(m=>m.stage==='pool').forEach(m=>out.push(hmOf(m.start)+' c'+courtNo(m.court)+' P'+m.pool+' '+tName(m.home).slice(4,6)+' v '+tName(m.away).slice(4,6)+' ref='+(m.ref?tName(m.ref).slice(4,6):m.refSpec||'NONE')));
  out.push('VIOL '+JSON.stringify(schedViolations(ev,ms)));
  const o1=objective(ev,ms); out.push('AFTER v='+JSON.stringify(o1.v));
  const fromOther=ms.filter(m=>m.stage==='pool'&&m.ref&&!ev.divs[0].pools.find(p=>p.id===m.pool).teams.includes(m.ref)).length; out.push('pool matches refereed from another pool: '+fromOther);
  return '\n'+out.join('\n');
};
fs.writeFileSync(__dirname+'/ref5c.json', JSON.stringify({courts:6,start:'09:00',end:'19:00',cats:[{gender:'Men',type:'6x6',n:15}], code:'window.__dbg='+dbg.toString()}));
