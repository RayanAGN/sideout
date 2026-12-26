/* finding 7: could a third match in a row that starts later than the end of the one before have started right after it? */
module.exports=async({X,run,p})=>{
 const ids=(process.env.IDS||'209,213,216').split(',').map(Number);
 for(const i of ids){const s=X.genRandom(77,i);s.seed=5;s.ev.rules=Object.assign({},s.ev.rules,{maxPlay:3});
  const r=await p.evaluate(s=>{BENCH.make.x=0;const ev=BENCH.make(s);try{buildEvent(ev);const ms=S.matches.filter(m=>m.ev===ev.id);const out={gaps:0,couldCourt:0,could:0,ex:[]};
   const NA=netAllow(ev)||{};const nC=evCourts(ev);
   poolRuns(ev,ms).filter(r=>r.ms.length>2).forEach(r=>{const l=r.ms.slice().sort((a,b)=>a.start-b.start);l.forEach((m,k)=>{if(k<2)return;const e=mEnd(l[k-1]);if(m.start<=e)return;out.gaps++;
     const len=mLen(m);const opp=[m.home,m.away];
     const free=[];for(let c=0;c<nC;c++){if(NA[m.div]&&!NA[m.div].has(c))continue;const nm=courtName(c);if(courtFit(ev,c,e,len)!==e)continue;if(ms.some(x=>x!==m&&x.court===nm&&x.start<e+len&&e<mEnd(x)))continue;free.push(c+1);}
     if(free.length)out.couldCourt++;
     const busy=opp.some(t=>ms.some(x=>x!==m&&[x.home,x.away,x.ref].includes(t)&&x.start<e+len&&e<mEnd(x)));
     if(free.length&&!busy){out.could++;if(out.ex.length<3)out.ex.push([hm(e),hm(m.start),m.court,'free courts',free.join()])}})});
   return out}finally{BENCH.clean(ev);BUILD=null}},s);
  console.log(i,JSON.stringify(r));}
};
