const h=require('./h.js'); const root=process.argv[2];
h((root)=>{ const out=[]; const G=['Men','Women','Coed'];
  for(const [courts,ns] of [[6,[10]],[3,[6,5,4]],[5,[10]]]){
    if(!window.T0){window.T0=1; const t0=tighten; tighten=(a,b,c,r)=>{const t=t0(a,b,c,r); if(t){ t._t=1 } return t}; if(root==='notight'){tighten=()=>null}} const ev=MK(ns.map((n,i)=>({max:n,gender:G[i]})),{courts}); capStatusNow(ev); takeWay(ev); generate(ev); const ms=MS(ev);
    out.push([courts+':'+ns, END(ev), 'poolEnd', hm(Math.max(...ms.filter(m=>m.stage==='pool').map(mEnd))), 'picked rep', ev.report.v.join(',')].join(' '));
    ev.divs.forEach((d,i)=>d.pools.forEach(p=>{ const gp=poolMatches(d,p); const l=ms.filter(m=>m.div===d.id&&m.stage==='pool'&&m.pool===p.id);
      out.push(i+p.id+' n='+p.teams.length+' fixed='+!!poolOrd(d,p,gp)+' lastRoundFrom='+lastRoundSafe(d,p,gp)+' times(by order)='+gp.map(([a,b])=>{const m=l.find(m=>(m.home===a&&m.away===b)||(m.home===b&&m.away===a)); return hm(m.start)}).join(' ')); }));
    S.events=S.events.filter(x=>x!==ev); S.matches=S.matches.filter(m=>m.ev!==ev.id);
  } return out; function lastRoundSafe(d,p,gp){ try{ return lastRoundAt(d,p,gp) }catch(e){ return '?' } } }, '/home/user/v154', process.argv[3]);
