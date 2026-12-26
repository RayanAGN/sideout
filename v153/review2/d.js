const h=require('./h.js'); const root=process.argv[2];
h(()=>{ const out=[]; const C=[];
  for(const courts of [2,3,4,5,6,8]) for(const ns of [[8],[10],[16],[8,8],[8,6],[12,8],[8,8,6],[6,5,4]]) C.push([courts,ns]);
  const G=['Men','Women','Coed']; const t0=performance.now();
  for(const [courts,ns] of C){ if(performance.now()-t0>80000) break;
    const ev=MK(ns.map((n,i)=>({max:n,gender:G[i]})),{courts}); capStatusNow(ev); takeWay(ev); generate(ev); const ms=MS(ev);
    let changed=[], lastBad=[], big=[];
    ev.divs.forEach((d,i)=>d.pools.forEach((p,k)=>{ if(isSwiss(d,p)) return; const gp=poolMatches(d,p); const l=ms.filter(m=>m.div===d.id&&m.stage==='pool'&&m.pool===p.id);
      const at=gp.map(([a,b])=>(l.find(m=>(m.home===a&&m.away===b)||(m.home===b&&m.away===a))||{}).start);
      const inO=at.every((s,j)=>!j||s>=at[j-1]); if(!inO){ changed.push(i+p.id+(poolOrd(d,p,gp)?'F':'-')+p.teams.length); const la=lastRoundAt?.call? null:null; }
      const tail=gp.tail||0; if(gp.length && at[gp.length-1]<Math.max(...at)) big.push(i+p.id+(poolOrd(d,p,gp)?'F':'-')+p.teams.length);
    }));
    out.push([courts+':'+ns.join('+'),END(ev),objTerm(ev.report.v,'lateMin'),ms.filter(m=>!m.ref).length,schedViolations(ev,ms).map(v=>v.rule).join()||'-','reord='+changed.join(),'lastNotLast='+big.join()].join(' | '));
    S.events=S.events.filter(x=>x!==ev); S.matches=S.matches.filter(m=>m.ev!==ev.id);
  } return out; }, root);
