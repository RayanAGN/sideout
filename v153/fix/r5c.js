/* finding 5 after the fix: box checked never ends later than unchecked, over several draws of the teams */
module.exports=async({X,run,p})=>{
 const specs=[{cats:[{gender:'Men',type:'6x6',n:8},{gender:'Women',type:'6x6',n:4},{gender:'Coed',type:'6x6',n:5}],courts:5},{courts:3,cats:[{gender:'Men',type:'6x6',n:8}]},{courts:6,cats:[{gender:'Men',type:'6x6',n:8},{gender:'Women',type:'6x6',n:8}]},{courts:4,cats:[{gender:'Men',type:'6x6',n:9}]}];
 let bad=0,n=0;
 for(const sp of specs)for(let sd=1;sd<=8;sd++){const o=await p.evaluate(([sp,sd])=>{const o={};for(const mp of [2,3]){__reseed(sd);CAPST.key='';const ev=neBuild({from:'',name:'A',date:'2027-01-09',start:'09:00',end:'18:00',courts:sp.courts,days:1,preset:'',city:'',venue:'',naming:'name',cats:sp.cats.map(c=>({gender:c.gender,type:c.type,level:'Intermediate',max:c.n}))});ev.rules=Object.assign({},DEF_RULES,ev.rules||{});ev.rules.maxPlay=mp;syncDays(ev);S.events.push(ev);ui.orgEv=ev.id;ev.capSeen=true;ev.divs.forEach((d,i)=>genTest(ev,d,sp.cats[i].n,2));
  const v=capStatusNow(ev);takeWay(ev);const t0=performance.now();generate(ev);const ms=S.matches.filter(m=>m.ev===ev.id);o[mp]={cap:v&&hm(v.end),end:hm(Math.max(...ms.map(mEnd))),e:Math.max(...ms.map(mEnd)),thirds:thirdsInRow(ev,ms).length,hard:schedViolations(ev,ms).length,ms:Math.round(performance.now()-t0),way:ev.divs.map(d=>d.minMode||'').join()};S.events=S.events.filter(x=>x!==ev);S.matches=S.matches.filter(m=>m.ev!==ev.id)}return o},[sp,sd]);
  n++;const later=o[3].e>o[2].e;if(later)bad++;console.log(JSON.stringify(sp.cats.map(c=>c.n)),sp.courts,'draw',sd,later?'CHECKED IS LATER':'',JSON.stringify(o).replace(/"e":\d+,/g,''));}
 console.log('draws',n,'checked later than unchecked',bad);
};
