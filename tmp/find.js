const {load,tournament}=require('/home/user/v153/tests/unit/load.js'); const app=load('js/sched/edits.js');
const mine=ev=>app.run('S.matches').filter(m=>m.ev===ev.id), E=ev=>app.hm(Math.max(...mine(ev).map(app.mEnd)));
const t0=Date.now();
const g=[[3,[8]],[4,[9]],[2,[6]],[2,[5]],[3,[7]],[4,[8,4]],[5,[8,5]],[3,[5,4]],[3,[9]],[2,[4]],[6,[8,8]]];
for(const [c,ns] of g) for(const slot of [60]) for(const end of ['17:00','16:00']) { if(Date.now()-t0>70000)break;
 const r=[2,3].map(mp=>{const ev=tournament(app,{courts:c,slot,end,rules:{maxPlay:mp},set:{minGames:4},cats:ns.map((n,i)=>({gender:['Men','Women'][i],type:'6x6',n}))});app.buildEvent(ev);const off=mine(ev).filter(m=>m.stage==='pool'&&(m.start-new Date(m.start).setMinutes(0,0,0))).length;return E(ev)+' t'+app.thirdsInRow(ev,mine(ev)).length+' off'+off});
 console.log(c,ns.join('+'),end,r.join(' | '));}
