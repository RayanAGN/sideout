require('./h.js')(()=>{ const r={};
  // 1 promise off after a smaller main
  let ev=MK([{max:10}],{courts:4}); ev.minWay='po'; promiseChanged(ev); let d=ev.divs[0];
  r.a_before=ST(d); const sm=smallerMain(d); r.sm=sm; applySmallerMain(d,sm); r.a_applied=ST(d); ev.minGames=2; promiseChanged(ev); r.a_promiseOff=ST(d);
  // control: promise off without the smaller main
  ev=MK([{max:10}],{courts:4}); ev.minWay='po'; promiseChanged(ev); ev.minGames=2; promiseChanged(ev); r.a_control=ST(ev.divs[0]);
  // 2 organizer-chosen pools, all 8 to the bracket, promise 4
  ev=MK([{max:8}],{}); d=ev.divs[0]; d.plan=[{size:4},{size:4}].map(x=>Object.assign({size:0,cross:false,games:0},x)); d.poolCount=2; d.advAll=8; d.consAll=0; delete d.advPut; delete d.advWant; makePools(d);
  r.own=ownPools(d); r.b_before=ST(d); const s2=smallerMain(d); r.s2=s2; ev.capSeen=true; generate(ev);
  const x=jState(ev); const o=x.opts.find(y=>y.id.startsWith('main:')); if(o){ x.res[o.id]=jTry(ev,[o.id],x.opts); r.b_gain=jGain(x.base,x.res[o.id])/60000; r.b_cost=o.cost(); r.b_say=o.say; x.on=[o.id]; jApply(ev); r.b_after=ST(d); }
  // 3 singular
  ev=MK([{max:5}],{}); d=ev.divs[0]; d.advAll=5; delete d.advPut; const o3=jSmallerMains(ev)[0]; r.singular=[smallerMain(d), o3&&o3.cost()]; S.lang=LANG='fr'; r.fr=o3&&o3.cost(); S.lang=LANG='en';
  ev=MK([{max:7}],{}); d=ev.divs[0]; d.advAll=d.advPut=5; d.consAll=2; const o4=jSmallerMains(ev)[0]; r.singular2=[smallerMain(d), o4&&o4.cost()];
  return r; });
