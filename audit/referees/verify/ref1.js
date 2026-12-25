// builds a spec file for gen.js with a post-build debug hook
const fs=require('fs');
const dbg = function(ev){
  const out=[]; const ms=S.matches.filter(m=>m.ev===ev.id);
  const hmOf=t=>{const d=new Date(t);return String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0')};
  const find=(h,c)=>ms.find(m=>hmOf(m.start)===h&&courtNo(m.court)===c);
  const shift=(h,c,min)=>{const m=find(h,c); if(!m){out.push('no match '+h+' c'+c);return;} m.start+=min*60000; if(m.end) m.end+=min*60000;};
  shift('12:00',2,15); shift('12:00',3,15); shift('13:00',2,15);
  const pool=ms.filter(m=>m.stage==='pool'); pool.forEach(m=>{m.ref=null;m.refSpec=null;m.refDouble=false;});
  ms.filter(m=>m.stage!=='pool').forEach(m=>{m.ref=null;m.refSpec=null;});
  assignRefs(ev, ms, pool, true); assignRefs(ev, ms, ms.filter(m=>m.stage!=='pool'), false);
  ms.sort((a,b)=>a.start-b.start||courtNo(a.court)-courtNo(b.court));
  ms.forEach(m=>out.push(hmOf(m.start)+'-'+hmOf(mEnd(m))+' c'+courtNo(m.court)+' '+m.stage+' '+(m.home?tName(m.home).slice(0,6):m.hs)+' v '+(m.away?tName(m.away).slice(0,6):m.as)+' ref='+(m.ref?tName(m.ref).slice(0,6):m.refSpec||'NONE')));
  out.push('VIOL '+JSON.stringify(schedViolations(ev,ms)));
  out.push('noRef '+ms.filter(noRefM).length+' pool '+pool.filter(noRefM).length);
  try{ out.push('OBJ '+JSON.stringify(objective(ev,ms).v||objective(ev,ms))); }catch(e){out.push('obj threw '+e.message)}
  return '\n'+out.join('\n');
};
fs.writeFileSync(__dirname+'/ref1.json', JSON.stringify({courts:4,start:'09:00',end:'18:00',cats:[{gender:'Men',type:'6x6',n:8}], code:'window.__dbg='+dbg.toString()}));
