const h=require('./h.js'); const root=process.argv[2];
h(()=>{ const out=[]; const G=['Men','Women','Coed'];
  for(const [courts,ns] of [[3,[16,5,11]],[6,[15,15,12]],[5,[12,12,8]]]){ const ev=MK(ns.map((n,i)=>({max:n,gender:G[i]})),{courts,end:'17:00'}); capStatusNow(ev); takeWay(ev);
    let t=performance.now(); buildEvent(ev); const one=Math.round(performance.now()-t); t=performance.now(); generate(ev); out.push([courts,ns.join('+'),'one build',one,'generate',Math.round(performance.now()-t),END(ev)].join(' '));
    S.events=S.events.filter(x=>x!==ev); S.matches=S.matches.filter(m=>m.ev!==ev.id); }
  return out; }, root);
