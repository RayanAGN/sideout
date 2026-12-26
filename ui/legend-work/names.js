const { chromium } = require('playwright'); const L = require('./lib.js');
(async()=>{const b=await chromium.launch();const r=await L.open(b,{w:390,cats:L.CATS3});
for(const ns of [['Débutants','Débutantes','Mixte'],['Masculin Intermédiaire','Masculin Interrégional'],['A','A'],['Masculin 4x4 Intermédiaire','Mixte 4x4 Intermédiaire','Féminin 6x6 Intermédiaire'],['','Masculin']])
 console.log(JSON.stringify(await r.p.evaluate(ns=>lgNames(ns.map(name=>({name}))).map(x=>[x.short,x.forms]),ns)));
await r.p.evaluate(()=>{const d=evById(ui.orgEv).divs;d[0].name='Débutants';d[1].name='Débutantes';ui.op='schedule';S.gridZoom='full';go('organize')});await r.p.waitForTimeout(5000);
console.log(await r.p.evaluate(()=>[...document.querySelectorAll('.lgb,.lgc')].filter(e=>e.getBoundingClientRect().width>1).map(b=>b.title+' => '+(b.children[0].tagName==='I'?'chip '+b.textContent:[...b.children].filter(e=>e.getBoundingClientRect().width>1).map(e=>e.textContent)))),r.errs);
await b.close()})()
