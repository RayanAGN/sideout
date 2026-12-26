module.exports=async({X,run,p})=>{const cl=o=>JSON.parse(JSON.stringify(o));
 {const s=X.genRandom(77,153);s.seed=5;const u=cl(s);u.ev.rules.maxPlay=2;const k=cl(s);k.ev.rules.maxPlay=3;const f=async q=>{const r=await run(q);return r.end+' '+r.v.join()};console.log('u',await f(u));console.log('u',await f(u));console.log('k',await f(k));console.log('u',await f(u));console.log('k',await f(k));
  console.log(await p.evaluate(([u])=>{const ev=BENCH.make(u);buildEvent(ev);const a=ev.report.v.join(),l1=(ev.report.alts||[]).length;ev.rules.maxPlay=3;buildEvent(ev);const b=ev.report.v.join();ev.rules.maxPlay=2;buildEvent(ev);const c=ev.report.v.join();BENCH.clean(ev);return [a,b,c]},[u]));}
 const specs=require('fs').readFileSync('/tmp/claude-0/s/044065882602/scratchpad/tmp/specs.txt','utf8').trim().split('\n').map(l=>JSON.parse(l));
 for(const sp of specs){const r=await p.evaluate(sp=>{
   const mk=mp=>{__reseed(7);CAPST.key='';const ev=neBuild({from:'',name:'A',date:'2027-01-09',start:'09:00',end:'18:00',courts:sp.courts,days:1,preset:'',city:'',venue:'',naming:'name',cats:sp.cats.map(c=>({gender:c.gender,type:c.type,level:'Intermediate',max:c.n}))});ev.rules=Object.assign({},DEF_RULES,ev.rules||{});ev.rules.maxPlay=mp;syncDays(ev);S.events.push(ev);ui.orgEv=ev.id;ev.capSeen=true;ev.divs.forEach((d,i)=>genTest(ev,d,sp.cats[i].n,2));return ev};
   const E=ev=>hm(Math.max(...S.matches.filter(m=>m.ev===ev.id).map(mEnd)));const clr=ev=>{S.events=S.events.filter(x=>x!==ev);S.matches=S.matches.filter(m=>m.ev!==ev.id)};
   const o={};let ev=mk(3);takeWay(ev);buildEvent(ev);o.before=E(ev);clr(ev);
   ev=mk(2);takeWay(ev);buildEvent(ev);o.off=E(ev);
   const x=jState(ev);const c=x.opts.find(q=>q.id==='maxPlay');for(const q of x.opts)x.res[q.id]=jTry(ev,[q.id],x.opts);
   o.gain=c?jGain(x.base,x.res.maxPlay)/6e4:'none';const h=justifyCard(ev);o.shown=h.includes('Allow 3 matches in a row');o.kinds=J_KINDS.filter(k=>x.days.some(d=>d&&d.gaps.some(g=>g.kind===k))).join();
   o.best=x.opts.filter(q=>jUseful(x,q)).map(q=>q.id).join();
   ev.rules.maxPlay=3;ev.schedStale=true;takeWay(ev);buildEvent(ev);o.after=E(ev);
   clr(ev);return o;},sp);console.log(JSON.stringify(sp.cats.map(c=>c.n)),sp.courts,JSON.stringify(r));}
};
