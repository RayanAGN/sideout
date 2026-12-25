const fs=require('fs');
const code = function(){
  window.__log=[];
  const rl=window.rankLayouts;
  window.rankLayouts=function(ev,divs,slots,base,lite,want,qOf,cands){
    if(!lite){ cands.forEach(r=>{ if(r.placed.length<want) return; const q=quickScore(ev,divs,slots,r); const per={}; r.placed.forEach(x=>per[x.s]=(per[x.s]||0)+1);
      window.__log.push('CAND '+(r.tape?'tape'+(r.tape.noRef?'-noRef':''):'pools')+' noRefQ='+objTerm(r.q,'noRef')+' endQ='+objTerm(r.q,'end')+' rounds='+Object.values(per).join(',')); }); }
    return rl.apply(this,arguments);
  };
  const cl=window.completeLayout;
  window.completeLayout=function(ev,divs,slots,full,r){ const n=full.length; const out=cl.apply(this,arguments); if(window.__full){ const per={}; r.placed.forEach(x=>per[x.s]=(per[x.s]||0)+1); const f=full[n]; window.__log.push('FULL '+(r.tape?'tape'+(r.tape.noRef?'-noRef':'')+(r.tape.tight?'-tight':''):'pools')+' q.noRef='+objTerm(r.q,'noRef')+' rounds='+Object.values(per).join(',')+' v='+JSON.stringify(f.v)); } return out; };
  const be=window.buildEvent; window.buildEvent=function(){ window.__full=true; const o=be.apply(this,arguments); window.__full=false; return o; };
  window.__dbg=()=>{ const u={}; window.__log.forEach(l=>u[l]=(u[l]||0)+1); return '\n'+Object.entries(u).map(([l,n])=>n+'x '+l).join('\n'); };
};
const mk=(v)=>({courts:3,start:'09:00',end:'18:00',cats:[{gender:'Men',type:'6x6',n:7}],ev:{rules:v===''?{}:{noRefOk:v}},code:'('+code.toString()+')()'});
fs.writeFileSync(__dirname+'/ref2-few.json',JSON.stringify(mk('few')));
fs.writeFileSync(__dirname+'/ref2-any.json',JSON.stringify(mk('any')));
