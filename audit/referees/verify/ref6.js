const fs=require('fs');
const code = function(){
  window.__log=[]; window.__on=false;
  const hmOf=t=>{const d=new Date(t);return String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0')};
  const sr=window.setRef;
  window.setRef=function(F,m,c){ if(window.__on && m.stage==='pool' && F.ev.divs[0].id===m.div){ window.__log.push(window.__phase+' '+hmOf(m.start)+' c'+courtNo(m.court)+' P'+m.pool+' '+(m.ref?tName(m.ref).slice(0,6):'-')+' -> '+(c&&c.t?tName(c.t).slice(0,6)+(c.double?' (double)':'')+' step='+c.step:'none')); } return sr.apply(this,arguments); };
  const ed=window.evenDuties; window.evenDuties=function(F,todo){ if(window.__on){ window.__phase='EVEN'; const n={}; F.ev.divs[0].teams.forEach(t=>n[tName(t).slice(4,6)]=(F.duties[t]||[]).length); window.__log.push('before even: '+JSON.stringify(n)); } const o=ed.apply(this,arguments); if(window.__on){ const n={}; F.ev.divs[0].teams.forEach(t=>n[tName(t).slice(4,6)]=(F.duties[t]||[]).length); window.__log.push('after even: '+JSON.stringify(n)); } return o; };
  const rs=window.refSwaps; window.refSwaps=function(){ window.__phase='SWAP'; return rs.apply(this,arguments); };
  const sw=window.serveWave; window.serveWave=function(){ window.__phase='WAVE'; return sw.apply(this,arguments); };
  const ks=window.keepSchedule; window.keepSchedule=function(){ window.__on=true; window.__log=[]; const o=ks.apply(this,arguments); window.__on=false; return o; };
  window.__dbg=()=>'\n'+window.__log.join('\n');
};
fs.writeFileSync(__dirname+'/ref6.json',JSON.stringify({courts:8,start:'09:00',end:'18:00',cats:[{gender:'Men',type:'6x6',n:8},{gender:'Women',type:'6x6',n:8},{gender:'Coed',type:'6x6',n:6},{gender:'Coed',type:'6x6',level:'Recreational',n:4}],code:'('+code.toString()+')()'}));
