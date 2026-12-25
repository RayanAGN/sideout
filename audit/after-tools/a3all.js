// builds the "js" tool that tries « pool in 3 sets » for every team of every pool of 4+ and says where it is offered
const fs=require('fs'); const s=JSON.parse(fs.readFileSync(process.argv[2])); 
s.tool={name:'js',js:`
const L='ABCDEFGH'; const out=[]; const sig0=JSON.stringify(S.matches)+JSON.stringify(ev);
const list=[]; ev.divs.forEach((dd,i)=>dd.pools.forEach((p,pi)=>{ if(p.teams.length>=4) list.push([i,pi,p.teams.slice()]); }));
list.forEach(([i,pi,teams])=>{ const r=teams.map(X=>{ const dd=ev.divs[i]; const t=absent3Plan(ev,dd,X,false); return t? 'Y('+t.L+'m:'+tm(t.end)+')':'no'; });
 const dd=ev.divs[i], p=dd.pools[pi]; const ms=S.matches.filter(m=>m.ev===ev.id&&m.div===dd.id&&m.pool===p.id&&m.stage==='pool');
 out.push(L[i]+':P'+p.id+' n='+p.teams.length+' fmt='+poolFmt(dd,p)+' courts='+[...new Set(ms.map(m=>courtNo(m.court)))].sort().join('+')+' '+tm(Math.min(...ms.map(m=>m.start)))+'-'+tm(Math.max(...ms.map(mEnd)))+' -> '+r.join(' ')); });
out.push('trace left: '+(sig0!==JSON.stringify(S.matches)+JSON.stringify(ev)));
return out;`};
console.log(JSON.stringify(s));
