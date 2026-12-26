/* finding 5: each way, lite and full, box off and on */
module.exports=async({X,run,p})=>{
 const sp={cats:[{gender:'Men',type:'6x6',n:8},{gender:'Women',type:'6x6',n:4},{gender:'Coed',type:'6x6',n:5}],courts:5};
 for(const sd of [1,2,3,4,5,6,7])console.log(sd,JSON.stringify(await p.evaluate(([sp,sd])=>{const o={};for(const mp of [2,3]){__reseed(sd);CAPST.key='';const ev=neBuild({from:'',name:'A',date:'2027-01-09',start:'09:00',end:'18:00',courts:sp.courts,days:1,preset:'',city:'',venue:'',naming:'name',cats:sp.cats.map(c=>({gender:c.gender,type:c.type,level:'Intermediate',max:c.n}))});ev.rules=Object.assign({},DEF_RULES,ev.rules||{});ev.rules.maxPlay=mp;syncDays(ev);S.events.push(ev);ui.orgEv=ev.id;ev.capSeen=true;ev.divs.forEach((d,i)=>genTest(ev,d,sp.cats[i].n,2));
  const modes0=ev.divs.map(d=>d.minMode||'');
  const res=[];
  for(const way of ['cur','other'])for(const lite of [true,false]){
    const r=simulate({ev,mutate:()=>{const undo=evSnap(ev);if(way==='other')ev.divs.forEach(d=>{d.minMode=d.minMode==='po'?'pool':'po';makePools(d)});return undo}},()=>{buildEvent0(ev,undefined,null,lite);const ms=S.matches.filter(m=>m.ev===ev.id);return hm(Math.max(...ms.map(mEnd)))+'t'+thirdsInRow(ev,ms).length});
    res.push(way+(lite?'L':'F')+' '+r);}
  const v=capStatusNow(ev);
  o[mp]={modes0,res:res.join(' | '),fc:v&&hm(v.end),way:v&&v.way};S.events=S.events.filter(x=>x!==ev);S.matches=S.matches.filter(m=>m.ev!==ev.id)}return o},[sp,sd])));
};
