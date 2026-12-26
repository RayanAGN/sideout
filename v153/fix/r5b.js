/* finding 5: which width of the quick search finds the schedule of the full one (way 'po', box on) */
module.exports=async({X,run,p})=>{
 const sp={cats:[{gender:'Men',type:'6x6',n:8},{gender:'Women',type:'6x6',n:4},{gender:'Coed',type:'6x6',n:5}],courts:5};
 for(const sd of [1,2,3,4,5,6,7,8,9,10])console.log(sd,JSON.stringify(await p.evaluate(([sp,sd])=>{const o={};for(const mp of [3]){__reseed(sd);CAPST.key='';const ev=neBuild({from:'',name:'A',date:'2027-01-09',start:'09:00',end:'18:00',courts:sp.courts,days:1,preset:'',city:'',venue:'',naming:'name',cats:sp.cats.map(c=>({gender:c.gender,type:c.type,level:'Intermediate',max:c.n}))});ev.rules=Object.assign({},DEF_RULES,ev.rules||{});ev.rules.maxPlay=mp;syncDays(ev);S.events.push(ev);ui.orgEv=ev.id;ev.capSeen=true;ev.divs.forEach((d,i)=>genTest(ev,d,sp.cats[i].n,2));
  ev.divs.forEach(d=>{d.minMode='po';makePools(d)});
  const keep=JSON.stringify(SEARCH);
  const tryIt=(name,mut,lite)=>{const S0=JSON.parse(keep);Object.assign(SEARCH,JSON.parse(keep));mut&&mut();const t0=performance.now();const r=simulate({ev},()=>{buildEvent0(ev,undefined,null,lite);const ms=S.matches.filter(m=>m.ev===ev.id);return hm(Math.max(...ms.map(mEnd)))+'t'+thirdsInRow(ev,ms).length});Object.assign(SEARCH,S0);return name+' '+r+' '+Math.round(performance.now()-t0)+'ms'};
  const res=[tryIt('full',null,false),tryIt('lite',null,true),
   tryIt('completed14',()=>{SEARCH.completed.lite=14},true),
   tryIt('tighten3',()=>{SEARCH.tighten.lite=3},true),
   tryIt('polished10',()=>{SEARCH.polished.lite=10},true),
   tryIt('orders',()=>{SEARCH.liteOrders=99;SEARCH.liteEvery=1},true),
   tryIt('regroup3',()=>{SEARCH.regroup.lite=3},true),
   tryIt('cleanest3',()=>{SEARCH.cleanest.lite=3;SEARCH.blocks.lite=4},true),
   tryIt('all',()=>{SEARCH.completed.lite=14;SEARCH.tighten.lite=3;SEARCH.polished.lite=10;SEARCH.liteOrders=99;SEARCH.liteEvery=1;SEARCH.regroup.lite=3;SEARCH.cleanest.lite=3;SEARCH.blocks.lite=4;SEARCH.waves.lite=6;SEARCH.later.lite=8},true)];
  o[mp]=res.join(' | ');S.events=S.events.filter(x=>x!==ev);S.matches=S.matches.filter(m=>m.ev!==ev.id)}return o},[sp,sd])));
};
