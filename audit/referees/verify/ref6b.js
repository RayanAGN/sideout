const fs=require('fs');
const dbg = function(ev){
  const out=[]; const ms=S.matches.filter(m=>m.ev===ev.id);
  const hmOf=t=>{const d=new Date(t);return String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0')};
  const o0=objective(ev,ms); out.push('BEFORE v='+JSON.stringify(o0.v)+' viol='+schedViolations(ev,ms).length);
  const m7=ms.find(m=>hmOf(m.start)==='11:00'&&courtNo(m.court)===7), m6=ms.find(m=>hmOf(m.start)==='11:00'&&courtNo(m.court)===6);
  out.push('c6 ref '+tName(m6.ref)+' c7 ref '+tName(m7.ref));
  m7.ref=m6.ref; m7.refDouble=true; m6.refDouble=true;
  out.push('VIOL '+JSON.stringify(schedViolations(ev,ms)));
  const o1=objective(ev,ms); out.push('AFTER v='+JSON.stringify(o1.v));
  const n={}; ev.divs[0].teams.forEach(t=>n[tName(t).slice(4,6)]=ms.filter(m=>m.ref===t).length); out.push(JSON.stringify(n));
  return '\n'+out.join('\n');
};
fs.writeFileSync(__dirname+'/ref6b.json',JSON.stringify({courts:8,start:'09:00',end:'18:00',cats:[{gender:'Men',type:'6x6',n:8},{gender:'Women',type:'6x6',n:8},{gender:'Coed',type:'6x6',n:6},{gender:'Coed',type:'6x6',level:'Recreational',n:4}],code:'window.__dbg='+dbg.toString()}));
