const { chromium } = require('playwright');
(async()=>{ const b=await chromium.launch(); const O=__dirname+'/old'; let T0=Date.now();
  async function run(root,mode,courts,ns,seed){ const p=await b.newPage(); await p.addInitScript(seed=>{let s=seed; Math.random=()=>{s=(s*48271)%2147483647; return s/2147483647}},seed);
    await p.goto('file://'+root+'/index.html'); await p.waitForTimeout(300);
    const r=await p.evaluate(a=>{ S.me='u1'; S.orgMode={u1:true}; if(a.mode==='notight') tighten=()=>null; const G=['Men','Women','Coed'];
      const ev=neBuild({from:'',name:'x',date:'2027-03-06',start:'09:00',end:'18:00',courts:a.courts,days:1,preset:'',city:'',venue:'',naming:'name',cats:a.ns.map((n,i)=>({type:'6x6',level:'Intermediate',gender:G[i],max:n}))});
      syncDays(ev); S.events.push(ev); ui.orgEv=ev.id; ev.capSeen=true; ev.divs.forEach((d,i)=>genTest(ev,d,a.ns[i],i+1)); capStatusNow(ev); takeWay(ev); generate(ev); const ms=S.matches.filter(m=>m.ev===ev.id);
      const bad=[]; const times=[]; ev.divs.forEach((d,i)=>d.pools.forEach(p=>{ const gp=poolMatches(d,p); if(!poolOrd(d,p,gp)) return; const at=gp.map(([x,y])=>ms.find(m=>m.div===d.id&&m.pool===p.id&&[m.home,m.away].includes(x)&&[m.home,m.away].includes(y)).start);
        if(!at.every((s,j)=>!j||s>=at[j-1])){ const n=p.teams.length; const lastFirst=at[gp.length-1]<Math.max(...at); bad.push(i+p.id+':'+n+'t '+at.map(t=>hm(t).slice(0,2)).join(' ')+(lastFirst?' LAST-NOT-LAST':'')) } }));
      return {end:hm(Math.max(...ms.map(mEnd))), poolEnd:hm(Math.max(...ms.filter(m=>m.stage==='pool').map(mEnd))), tc:objTerm(ev.report.v,'teamChg'), bad}; }, {mode,courts,ns});
    await p.close(); return r; }
  for(const [c,ns] of [[5,[10]],[3,[6,5,4]],[6,[10]]]) for(const seed of [11,12,13,14,15,16]){ if(Date.now()-T0>200000) break;
    const a=await run('/home/user/v154','full',c,ns,seed), n=await run('/home/user/v154','notight',c,ns,seed);
    console.log(c+':'+ns,seed,a.end,n.end,a.tc,n.tc,a.bad.length,n.bad.length); if(a.bad.join()!==n.bad.join()||a.end!==n.end){ const o=await run(O,'full',c,ns,seed); console.log(c+':'+ns,'seed',seed,'\n  full   ',JSON.stringify(a),'\n  notight',JSON.stringify(n),'\n  011c100',JSON.stringify(o)) } }
  console.log('done'); await b.close(); })();
