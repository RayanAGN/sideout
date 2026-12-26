const h=require('./h.js'); const root=process.argv[2];
h(()=>{ const out=[];
  for(const [name,cats,o] of [['8+8+8 on 6, 17h',[{max:8,gender:'Coed',type:'4x4'},{max:8,type:'4x4'},{max:8,gender:'Women',type:'4x4'}],{courts:6,end:'17:00'}],['16 on 4 (late)',[{max:16}],{courts:4}],['12+10+8 on 5 (late)',[{max:12},{max:10,gender:'Women'},{max:8,gender:'Coed'}],{courts:5}],['16+16+12 on 10',[{max:16},{max:16,gender:'Women'},{max:12,gender:'Coed'}],{courts:10}]]){
    const ev=MK(cats,o); capStatusNow(ev); takeWay(ev); let n=0; const b0=buildEvent; buildEvent=e=>{n++; return b0(e)}; const t=performance.now(); const moved=generate(ev); const dt=Math.round(performance.now()-t); buildEvent=b0;
    out.push([name,END(ev),'builds',n,'ms',dt,'moved',moved.length,'late',objTerm(ev.report.v,'lateMin'),'hard',schedViolations(ev,MS(ev)).map(v=>v.rule).join(), ev.divs.map(d=>guarantee(d).low).join()].join(' '));
    S.events=S.events.filter(x=>x!==ev); S.matches=S.matches.filter(m=>m.ev!==ev.id);
  } return out; }, root);
