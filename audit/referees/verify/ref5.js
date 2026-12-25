const fs=require('fs');
const code = function(){
  const ks=window.keepSchedule;
  window.keepSchedule=function(ev,divs,slots,base,full,rec,kept){
    const rows={}; kept.r.placed.forEach(x=>{(rows[x.s]=rows[x.s]||[])[x.c]=x.pool;});
    window.__k='tape='+JSON.stringify(kept.r.tape)+'\nq='+JSON.stringify(kept.r.q)+'\n'+Object.keys(rows).map(s=>s+': '+Array.from({length:8},(_,c)=>rows[s][c]||'.').join(' ')).join('\n');
    // all complete candidates: vector + court pattern of last pool round
    window.__k+='\nFULL '+full.length+'\n'+full.map(f=>{const mx=Math.max(...f.r.placed.map(x=>x.s)); const row=[]; f.r.placed.filter(x=>x.s===mx).forEach(x=>row[x.c]=x.pool); return JSON.stringify(f.v)+' last='+Array.from({length:8},(_,c)=>row[c]||'.').join('')+' '+(f.r.tape?'T'+f.r.tape.T+' fill='+f.r.tape.fill+' w='+f.r.tape.w+(f.r.tape.pref?' pref':'')+(f.r.tape.tight?' tight':'')+(f.r.tape.regroup?' regroup':''):'pools');}).join('\n');
    return ks.apply(this,arguments);
  };
  window.__dbg=()=>'\n'+window.__k;
};
const mk=(o)=>Object.assign(o,{code:'('+code.toString()+')()'});
fs.writeFileSync(__dirname+'/ref5.json',JSON.stringify(mk({courts:6,start:'09:00',end:'19:00',cats:[{gender:'Men',type:'6x6',n:15}]})));
fs.writeFileSync(__dirname+'/ref5b.json',JSON.stringify(mk({courts:4,start:'09:00',end:'18:00',cats:[{gender:'Women',type:'6x6',n:10}]})));
