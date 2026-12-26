module.exports=async({X,run})=>{const cl=o=>JSON.parse(JSON.stringify(o));
 // diff on fit
 {const s=X.genRandom(77,153);s.seed=5;const u=cl(s);u.ev.rules.maxPlay=2;const k=cl(s);k.ev.rules.maxPlay=3;const a=await run(u),b=await run(k);console.log('153',a.end,b.end,a.late,b.late,JSON.stringify(a.v),JSON.stringify(b.v),a.thirds,b.thirds,s.ev.rules);
 const A=a.fp.split(';'),B=b.fp.split(';');console.log(A.length,B.length,A.filter(x=>!B.includes(x)).slice(0,5),B.filter(x=>!A.includes(x)).slice(0,5));}
 let R=(()=>{let s=9;return()=>{s=Math.imul(s^s>>>15,1|s)+0x6D2B79F5|0;let t=s;t^=t>>>13;t=Math.imul(t,0x5bd1e995);return((t^t>>>15)>>>0)/4294967296}})();const pick=l=>l[Math.floor(R()*l.length)];
 let st={n:0,fit:0,thirds:0,off:0};
 for(let i=0;i<150;i++){const ty=pick(['6x6','6x6','2x2']);const nc=pick([1,2,2,3]);const cats=Array.from({length:nc},(_,j)=>({gender:['Men','Women','Coed'][j],type:ty,level:'Intermediate',n:pick([4,5,6,7,8,9,10]),set:{}}));const T=cats.reduce((a,c)=>a+c.n,0);
  const slot=pick([30,45,60,20,50]);const s={id:'u'+i,seed:3,cats,ev:{preset:'indoor',courts:Math.max(2,Math.round(T/pick([3,2.7,3.5,4]))),slot,days:pick([1,1,1,2]),start:'09:00',end:pick(['13:00','15:00','17:00','18:00','20:00']),minGames:pick([0,3,4]),rules:{},dayCfg:[{}]}};
  const pz=pick([0,0,1,2,3,4]);if(pz)s.ev.dayCfg[0].pauses=[[{start:'12:00',end:'12:10'}],[{start:'11:50',end:'12:20'}],[{start:'10:35',end:'10:50'},{start:'12:15',end:'12:25'}],[{start:'10:00',end:'10:15'},{start:'10:10',end:'10:20'},{start:'13:07',end:'13:21'}]][pz-1];
  if(R()<.35)s.ev.netMode=pick(['few','never']);const np=R()<.6;const d=np?"ev.netPause=true;":"";
  const u=cl(s);u.ev.rules.maxPlay=2;const k=cl(s);k.ev.rules.maxPlay=3;const a=await run(u,{pre:d}),b=await run(k,{pre:d});st.n++;const id=JSON.stringify([s.cats.map(c=>c.n),s.ev.courts,'slot'+slot,'D'+s.ev.days,s.ev.end,'g'+s.ev.minGames,'pz'+pz,s.ev.netMode||'',np?'netPause':'']);
  if(a.err||b.err){console.log('ERR',id,a.err||b.err);continue}
  if(a.run.length||a.hard.length)console.log('UNCHECKED',id,a.hard,JSON.stringify(a.run.slice(0,2)));if(b.hard.length)console.log('CHK HARD',id,b.hard);
  if(a.late===0){st.fit++;if(b.run.length)console.log('THIRD ON FIT',id,a.end,b.end,JSON.stringify(b.run.slice(0,2)));else if(a.fp!==b.fp)console.log('DIFF FIT',id,a.end,b.end)}
  if(!pz&&!np&&a.off){st.off++;console.log('OFFGRID unchecked',id,a.off,a.end)}
  if(b.run.length){st.thirds++;if(!(b.late<a.late))console.log('NOT LESS LATE',id,a.late,b.late,b.thirds,b.v.slice(0,5).join(),a.v.slice(0,5).join());const g=b.run.filter(r=>r.gaps.some(x=>x>0));if(g.length)console.log('NOT B2B',id,JSON.stringify(g.slice(0,2)))}
  if(b.late>a.late)console.log('LATER',id,a.late,b.late);
 }console.log(st)};
