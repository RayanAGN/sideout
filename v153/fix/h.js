'use strict';
const fs=require('fs'),path=require('path');const ROOT=process.env.REPO||'/home/user/sideout-rest';
const L=fs.readFileSync('/home/user/sideout-rest/tests/stress.js','utf8').split('\n');
const cut=L.findIndex(l=>/require\('playwright'\)/.test(l));let a=cut;while(!/^(async )?function|^const \w+ = async|^\(async/.test(L[a]))a--;
const src=L.slice(56,a).join('\n').replace("path.resolve(__dirname, '..')",JSON.stringify(ROOT));
const save=process.argv;process.argv=['node','x'];
const X=new Function('require','__dirname',src+'\nreturn {genRandom,pageFreeze,pageBench,NAMED};')(require,'/home/user/sideout-rest/tests');process.argv=save;
function probe(){
 const MN=60000;
 /* independent: >max in a row: a team rested if gap>=length of the match just played, or a whole organizer pause (>=15 or len) lies in the gap */
 window.runs=(ev,ms,strict)=>{const out=[];const PZ=[];for(let d=0;d<ev.days;d++)(((ev.dayCfg||[])[d]||{}).pauses||[]).forEach(z=>{if(z&&z.start<z.end)PZ.push([at(dayTs(ev,d),z.start),at(dayTs(ev,d),z.end)])});
  ev.divs.forEach(d=>d.teams.forEach(t=>{const l=ms.filter(m=>m.stage==='pool'&&(m.home===t||m.away===t)).sort((a,b)=>a.start-b.start);let run=[l[0]];
   for(let i=1;i<=l.length;i++){let j=false;if(i<l.length){const e=mEnd(l[i-1]),g=l[i].start-e;j=g<mLen(l[i-1])&&!PZ.some(p=>p[0]>=e&&p[1]<=l[i].start&&p[1]-e>=Math.min(15*MN,mLen(l[i-1])));}
    if(j)run.push(l[i]);else{if(run.length>2)out.push({t,times:run.map(m=>hm(m.start)+'-'+hm(mEnd(m))+m.court.slice(5)),gaps:run.slice(1).map((m,k)=>(m.start-mEnd(run[k]))/MN)});run=[l[i]];}}}));return out;};
 window.sg=(ev)=>S.matches.filter(m=>m.ev===ev.id).map(m=>[m.home,m.away,m.label,m.start,m.court,m.ref].join()).sort().join(';').replace(/\b[tu]\w{6,}/g,x=>x);
 window.one=(spec,o)=>{BENCH.make.x=0;const ev=BENCH.make(spec);try{ if(o.pre)new Function('ev',o.pre)(ev);
   const t0=performance.now();buildEvent(ev);const t=performance.now()-t0;const ms=()=>S.matches.filter(m=>m.ev===ev.id);
   const r={ms:Math.round(t),v:ev.report.v,run:runs(ev,ms()),hard:schedViolations(ev,ms()).map(v=>v.rule),thirds:thirdsInRow(ev,ms()).length,end:hm(Math.max(...ms().map(mEnd))),late:Math.max(0,(Math.max(...ms().map(mEnd))-lastClosing(ev))/6e4),alts:(ev.report.alts||[]).map(a=>a.kind),build:BUILD};
   const s1=sg(ev);if(o.det){buildEvent(ev);r.det=sg(ev)===s1;}
   r.fp=ms().map(m=>[ev.divs.findIndex(d=>d.id===m.div),m.pool,m.label,m.start,m.court].join()).sort().join(';');
   const pool=ms().filter(m=>m.stage==='pool');
   r.off=[...new Set(pool.filter(m=>pool.every(x=>true)&&(m.start-dayOpens(ev,dayIndex(ev,m.start)))%(slotMin(ev)*6e4)).map(m=>hm(m.start)))].length;
   if(o.post)r.post=new Function('ev','r',o.post)(ev,r);
   return r;}finally{BENCH.clean(ev);BUILD=null;}};
}
(async()=>{const {chromium}=require('playwright');const b=await chromium.launch(),c=await b.newContext();await c.addInitScript(X.pageFreeze);const p=await c.newPage();const errs=[];p.on('pageerror',e=>errs.push(String(e)));
 await p.goto('file://'+ROOT+'/index.html');await p.waitForTimeout(500);await p.evaluate(`(${X.pageBench.toString()})()`);await p.evaluate(`(${probe.toString()})()`);
 const run=(s,o)=>p.evaluate(([s,o])=>{try{return one(s,o||{})}catch(e){return {err:String(e.stack||e).slice(0,500)}}},[s,o]);
 await require(path.resolve(process.argv[2]))({X,run,p});if(errs.length)console.log('ERRS',errs.slice(0,5));await b.close();})();
