require('./h.js')(()=>{ const ev=MK([{max:12}],{courts:4}); ev.minWay='po'; promiseChanged(ev); const d=ev.divs[0]; const r={before:ST(d)};
  const L=fitLevers(ev); const no=L.find(l=>l.g==='cons:0'&&l.cost===2), adv=L.find(l=>l.g==='adv:0'), four=L.find(l=>l.g==='cons:0'&&l.cost===1);
  r.says=[no&&no.say(), adv&&adv.say(), four&&four.say()]; const undo=evSnap(ev); no.apply(ev); r.noCons=ST(d); adv.apply(ev); r.noConsPlusMain=ST(d); undo();
  adv.apply(ev); no.apply(ev); r.mainThenNo=ST(d); undo(); return r; });
