const h=require('./h.js'); const [root,mode,courts,ns]=process.argv.slice(2);
h((a)=>{ if(a.mode==='notight') tighten=()=>null; const G=['Men','Women','Coed']; const ev=MK(a.ns.map((n,i)=>({max:n,gender:G[i]})),{courts:a.courts}); capStatusNow(ev); takeWay(ev); generate(ev); const ms=MS(ev);
  const o=[a.courts+':'+a.ns+' '+a.mode+' end '+END(ev)+' v='+ev.report.v.join(',')];
  ev.divs.forEach((d,i)=>d.pools.forEach(p=>{ const gp=poolMatches(d,p); o.push(i+p.id+' '+p.teams.length+'t fixed='+!!poolOrd(d,p,gp)+' '+gp.map(([x,y])=>hm(ms.find(m=>m.div===d.id&&m.pool===p.id&&[m.home,m.away].includes(x)&&[m.home,m.away].includes(y)).start).slice(0,2)).join(' '))}));
  return o; }, root, {mode,courts:+courts,ns:ns.split(',').map(Number)});
