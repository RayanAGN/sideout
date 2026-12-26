const {load,tournament}=require('/home/user/v153/tests/unit/load.js'); const app=load('js/sched/edits.js');
const mine=ev=>app.run('S.matches').filter(m=>m.ev===ev.id), E=ev=>app.hm(Math.max(...mine(ev).map(app.mEnd)));
const o={courts:3,slot:45,end:'14:00',set:{minGames:0},cats:[{gender:'Men',type:'6x6',n:8},{gender:'Women',type:'6x6',n:5}]};
for(const mp of [2,3]){const ev=tournament(app,Object.assign({},o,{rules:{maxPlay:mp}}));app.buildEvent(ev);const a=[E(ev),app.thirdsInRow(ev,mine(ev)).length,app.thirdsInRow(ev,mine(ev)).map(m=>m.div)];app.relayApply(ev,ev.divs[0]);console.log(mp,'build',a,'redo',E(ev),app.thirdsInRow(ev,mine(ev)).map(m=>m.div))}
