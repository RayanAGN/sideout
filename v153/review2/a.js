const { load, tournament } = require('/home/user/v154/tests/unit/load.js');
const app = load('js/tournament.js');
const show=(d,l)=>console.log(l, JSON.stringify({advAll:d.advAll,consAll:d.consAll,advPut:d.advPut,advWant:d.advWant,consWant:d.consWant,plan:d.pools.map(p=>p.teams.length), mode:d.minMode, low:(app.guarantee(d)||{}).low}));
// 1) promise toggled off after smaller main: consolation the organizer never had
let ev = tournament(app, { courts: 4, set:{minGames:4}, cats:[{n:10,set:{advAll:8,minMode:'po'}}] });
let d=ev.divs[0]; show(d,'start'); app.makePools(d); app.coverAll; show(d,'made');
if(d.advPut==null) app.coverAll(d); show(d,'covered');
const sm=app.smallerMain(d); console.log(sm); app.applySmallerMain(d,sm); show(d,'applied');
ev.minGames=2; app.makePools(d); app.uncoverAll(d); show(d,'promise off (organizer had consAll 0)');
// 2) organizer-chosen pools: promise broken
ev = tournament(app, { courts: 4, set:{minGames:4}, cats:[{n:8,pools:[[1,2,3,4],[5,6,7,8]],set:{advAll:8,poolCount:2}}] });
d=ev.divs[0]; show(d,'own pools'); const s2=app.smallerMain(d); console.log(s2); app.applySmallerMain(d,s2); show(d,'applied (promise 4)');
// singular
for (const [n,adv,put] of [[5,5,null],[7,5,5],[3,3,null]]) { ev=tournament(app,{cats:[{n,set:Object.assign({advAll:adv},put?{advPut:put}:{})}]}); console.log(n,adv,put,JSON.stringify(app.smallerMain(ev.divs[0]))); }
