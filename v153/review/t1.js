module.exports=async({X,run})=>{const cl=o=>JSON.parse(JSON.stringify(o));let n=0,st={un:0,thirds:0,same:0,fits:0};
 for(let i=0;n<110&&i<700;i++){const s=X.genRandom(77,i);const T=s.cats.reduce((a,c)=>a+c.n,0);if(T>26||s.ev.courts>10)continue;s.seed=5;
  s.ev.rules=Object.assign({},s.ev.rules);const u=cl(s);u.ev.rules.maxPlay=2;const k=cl(s);k.ev.rules.maxPlay=3;
  const post="const o={};const keep=JSON.stringify(S.matches),kev=JSON.stringify(ev);const res=()=>{S.matches=JSON.parse(keep);const q=JSON.parse(kev);Object.keys(ev).forEach(k=>{if(!(k in q))delete ev[k]});Object.assign(ev,q)};const chk=n=>{const m=S.matches.filter(m=>m.ev===ev.id);const h=schedViolations(ev,m).filter(v=>v.rule==='MAX_IN_ROW').length;const rr=runs(ev,m).length;if(h||rr)o[n]={h,rr,ex:runs(ev,m)[0]}};"+
  "const d=ev.divs.filter(d=>d.teams.length>=3).sort((a,b)=>b.teams.length-a.teams.length)[0];if(d){d.mlen=Math.min(240,catLen(ev,d)+10);const p=relayApply(ev,d);if(!(p&&p.refused))chk('relay');else o.relayRef=p.refused;res();"+
  "const d2=ev.divs.find(x=>x.id===d.id);const pl=d2.pools.slice().sort((a,b)=>b.teams.length-a.teams.length)[0];if(pl){const a=absentTeam(ev,d2,pl.teams[pl.teams.length-1]);if(!a.refused)chk('absent');}res();"+
  "const d3=ev.divs.find(x=>x.id===d.id);const p3=d3.pools.find(q=>q.teams.length>=4&&!isSwiss(d3,q));if(p3){const a=absent3Plan(ev,d3,p3.teams[p3.teams.length-1],true);if(a&&!a.refused)chk('absent3');}res();}"+
  "{const r1=S.matches.filter(m=>m.ev===ev.id&&m.swiss===1&&m.home&&m.away);if(r1.length){o.sw=1;r1.forEach(m=>{m.status='posted';m.sets=[[21,10],[21,12]]});syncSwiss(()=>{});chk('swiss');for(let q=2;q<6;q++){S.matches.filter(m=>m.ev===ev.id&&m.swiss===q&&m.home&&m.away).forEach(m=>{m.status='posted';m.sets=[[21,10],[21,12]]});syncSwiss(()=>{});}chk('swissAll');}res();}"+
  "{const m=S.matches.filter(m=>m.ev===ev.id).sort((a,b)=>a.start-b.start);const cut=m[Math.floor(m.length/3)].start;m.forEach(x=>{if(x.start<cut)x.live=[[1,0]]});ev.started=true;pinLen(ev);ev.slot=Math.min(120,slotMin(ev)+10);ui.orgEv=ev.id;const p=adjustApply(ev);if(!(p&&p.refused))chk('adjust');else o.adjRef=p.refused;res();}return o;";
  const a=await run(u,{det:n%4===0,post});const b=await run(k,{det:n%4===0});n++;const id=s.id+' '+s.desc;
  if(a.err||b.err){console.log('ERR',id,a.err||b.err);continue;}
  st.un++;if(a.det===false||b.det===false)console.log('NONDET',id,a.det,b.det);if(a.build||b.build)console.log('BUILD left',id);
  if(a.run.length||a.hard.length)console.log('UNCHECKED RUN/HARD',id,JSON.stringify([a.hard,a.run.slice(0,2)]));
  const P=a.post||{};['relay','absent','absent3','swiss','swissAll','adjust'].forEach(q=>P[q]&&console.log('TOOL',q,id,JSON.stringify(P[q])));if(P.sw)st.sw=(st.sw||0)+1;
  if(b.hard.length)console.log('CHECKED HARD',id,b.hard);
  if(a.late===0){st.fits++;if(b.run.length)console.log('THIRD ON A DAY THAT FITS',id,b.end,a.end,JSON.stringify(b.run.slice(0,2)));if(a.fp===b.fp)st.same++;else console.log('DIFF ON FIT',id);}
  if(b.run.length){st.thirds++;if(!(b.late<a.late))console.log('THIRDS WITHOUT FEWER LATE MIN',id,'late',a.late,b.late,'thirds',b.thirds,'v',JSON.stringify(a.v.slice(0,5)),JSON.stringify(b.v.slice(0,5)));
   const g=b.run.filter(r=>r.gaps.some(x=>x>0));if(g.length)console.log('NOT BACK TO BACK',id,JSON.stringify(g.slice(0,2)));}
  if(b.late>a.late)console.log('CHECKED IS LATER',id,a.late,b.late);
 }console.log(JSON.stringify(st));};
