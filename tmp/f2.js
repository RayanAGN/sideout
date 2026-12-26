const {load,tournament}=require('/home/user/v153/tests/unit/load.js'); const app=load('js/sched/edits.js');
const mine=ev=>app.run('S.matches').filter(m=>m.ev===ev.id), E=ev=>app.hm(Math.max(...mine(ev).map(app.mEnd)));
const t0=Date.now();
for(const c of [3,4,5]) for(const [a,b] of [[8,5],[8,6],[6,8],[8,8],[7,5]]) for(const slot of [45,60]) {if(Date.now()-t0>50000)break;
 const r=[2,3].map(mp=>{const ev=tournament(app,{courts:c,slot,end:'14:00',rules:{maxPlay:mp},set:{minGames:0},cats:[{gender:'Men',type:'6x6',n:a},{gender:'Women',type:'6x6',n:b}]});app.buildEvent(ev);const x=app.relayApply(ev,ev.divs[0]);const m=mine(ev).filter(m=>m.div===ev.divs[0].id);return E(ev)+' t'+app.thirdsInRow(ev,mine(ev)).length+' men'+app.hm(Math.max(...m.map(app.mEnd)))+(x.refused?'REF':'')});console.log(c,a,b,slot,r.join(' | '))}
