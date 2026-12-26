const h=require('./h.js'); const root=process.argv[2];
h(()=>{ const out=[]; const G=['Men','Women','Coed']; let s=991; const R=n=>{s=(s*48271)%2147483647; return s%n}; const t0=performance.now(); let N=0;
  while(performance.now()-t0<75000){ const nc=1+R(3); const ns=Array.from({length:nc},()=>4+R(13)); const days=R(5)==0?2:1;
    const o={courts:2+R(7),end:['16:00','17:00','18:00','20:00'][R(4)],days}; const ev=MK(ns.map((n,i)=>({max:n,gender:G[i]})),o); const tags=[];
    ev.dayCfg.forEach(c=>{c.byCourt=Array.from({length:o.courts},(_,i)=>i%3==1?{start:'11:00',end:c.end}:i%3==2?{start:c.start,end:'15:00'}:{start:c.start,end:c.end})}); if(R(2)==0){ev.divs.forEach(d=>{d.advAll=Math.min(6,d.teams.length); d.consAll=d.teams.length>7?d.teams.length-6:0})}
    if(R(4)==0){ev.dayCfg[0].pauses=[{from:'12:00',to:'13:00',start:'12:00',end:'13:00'}]; tags.push('pause')}
    if(R(5)==0){ev.netMode='never'; tags.push('never')}
    if(R(5)==0){ const d=ev.divs[0]; if(d.teams.length>=8){ d.pools=[]; d.plan=[{size:d.teams.length,cross:false,games:4,swiss:true}]; tags.push('sw?')} }
    if(R(5)==0){ const d=ev.divs[0]; if(d.teams.length===8){d.plan=[{size:8,cross:true,games:4}]; d.poolCount=1; makePools(d); tags.push('cross')} }
    let typed=null; if(R(4)==0){ const d=ev.divs[0]; if(d.teams.length===8){ typed=[[1,4],[1,3],[2,4],[1,2],[3,4],[2,3]]; d.plan=[{size:4,cross:false,games:0,seq:typed},{size:4,cross:false,games:0,seq:typed}]; d.poolCount=2; makePools(d); tags.push('typed') } }
    if(R(4)==0){ ev.divs.forEach(d=>{d.advAll=Math.min(8,d.teams.length); d.consAll=d.teams.length-d.advAll>1?d.teams.length-d.advAll:0}); tags.push('cons') }
    const id=[o.courts,ns.join('+'),o.end,days,tags.join()].join(' ');
    try{ capStatusNow(ev); takeWay(ev); const t=performance.now(); generate(ev); const dt=performance.now()-t; const ms=MS(ev); N++;
      const v=schedViolations(ev,ms); const bad=[]; if(v.length) bad.push('hard '+v.map(x=>x.rule).join());
      if(ms.some(m=>!m.start||!m.court)) bad.push('unplaced');
      const th=thirdsInRow(ev,ms); if(th&&(th.length||th>0)) bad.push('thirds '+JSON.stringify(th).slice(0,40));
      if(typed) ev.divs[0].pools.forEach(p=>{ const at=poolMatches(ev.divs[0],p).map(([a,b])=>ms.find(m=>m.pool===p.id&&m.div===ev.divs[0].id&&[m.home,m.away].includes(a)&&[m.home,m.away].includes(b)).start); if(!at.every((x,j)=>!j||x>=at[j-1])) bad.push('TYPED broken') });
      if(dt>6000) bad.push('slow '+Math.round(dt));
      if(bad.length) out.push(id+' :: '+bad.join('; ')+' end '+END(ev));
    }catch(e){ out.push(id+' THROW '+e.message+' '+(e.stack||'').split('\n')[1]) }
    S.events=S.events.filter(x=>x!==ev); S.matches=S.matches.filter(m=>m.ev!==ev.id);
  } out.push('N='+N); return out; }, root);
