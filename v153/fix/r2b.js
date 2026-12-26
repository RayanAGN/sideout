/* findings 2, 3, 5 after the fix: the button path is takeWay + generate */
module.exports=async({X,run,p})=>{
 const specs=require('fs').readFileSync('/tmp/claude-0/s/044065882602/scratchpad/tmp/specs.txt','utf8').trim().split('\n').map(l=>JSON.parse(l));
 const seeds=(process.env.SEEDS||'7').split(',').map(Number);
 for(const sd of seeds)for(const sp of specs){const r=await p.evaluate(([sp,sd])=>{
   const mk=mp=>{__reseed(sd);CAPST.key='';const ev=neBuild({from:'',name:'A',date:'2027-01-09',start:'09:00',end:'18:00',courts:sp.courts,days:1,preset:'',city:'',venue:'',naming:'name',cats:sp.cats.map(c=>({gender:c.gender,type:c.type,level:'Intermediate',max:c.n}))});ev.rules=Object.assign({},DEF_RULES,ev.rules||{});ev.rules.maxPlay=mp;syncDays(ev);S.events.push(ev);ui.orgEv=ev.id;ev.capSeen=true;ev.divs.forEach((d,i)=>genTest(ev,d,sp.cats[i].n,2));return ev};
   const ms=ev=>S.matches.filter(m=>m.ev===ev.id);
   const E=ev=>hm(Math.max(...ms(ev).map(mEnd)))+(thirdsInRow(ev,ms(ev)).length?' t'+thirdsInRow(ev,ms(ev)).length:'')+(schedViolations(ev,ms(ev)).length?' HARD':'');const clr=ev=>{S.events=S.events.filter(x=>x!==ev);S.matches=S.matches.filter(m=>m.ev!==ev.id)};
   const o={};let t0=performance.now();let ev=mk(3);let v=capStatusNow(ev);o.fc3=v&&v.end?hm(v.end):JSON.stringify(v);takeWay(ev);generate(ev);o.first3=E(ev);o.ms3=Math.round(performance.now()-t0);clr(ev);
   t0=performance.now();ev=mk(2);v=capStatusNow(ev);o.fc2=v&&v.end?hm(v.end):JSON.stringify(v);takeWay(ev);generate(ev);o.off=E(ev);o.ms2=Math.round(performance.now()-t0);
   const x=jState(ev);const c=x.opts.find(q=>q.id==='maxPlay');for(const q of x.opts)x.res[q.id]=jTry(ev,[q.id],x.opts);
   o.gain=c?jGain(x.base,x.res.maxPlay)/6e4:'none';const h=justifyCard(ev);o.shown=h.includes('Allow 3 matches in a row');o.kinds=J_KINDS.filter(k=>x.days.some(d=>d&&d.gaps.some(g=>g.kind===k))).join();
   o.best=x.opts.filter(q=>jUseful(x,q)).map(q=>q.id.split(':')[0]).join();
   o.same=E(ev)===o.off;
   ev.rules.maxPlay=3;ev.schedStale=true;takeWay(ev);const mv=generate(ev);o.tick=E(ev)+(mv.length?' moved':'');
   ev.rules.maxPlay=2;ev.schedStale=true;takeWay(ev);const mv2=generate(ev);o.untick=E(ev)+(mv2.length?' moved':'');
   clr(ev);return o;},[sp,sd]);console.log(sd,JSON.stringify(sp.cats.map(c=>c.n)),sp.courts,JSON.stringify(r));}
};
