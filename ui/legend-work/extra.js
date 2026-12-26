const { chromium } = require('playwright'); const L = require('./lib.js');
(async()=>{const b=await chromium.launch();
let r=await L.open(b,{w:390,cats:L.CATS3});
await r.p.evaluate(()=>{ui.op='cap';go('organize')});
const got=await r.p.evaluate(()=>new Promise(res=>{const t0=Date.now();const f=()=>{const g=document.querySelector('.lgw > .capg:not(.jg)');if(g){const c=g.parentNode.cloneNode(true);const w=document.createElement('div');w.id='keep';w.className='card';w.style.cssText='position:fixed;left:16px;right:16px;top:70px;z-index:9999;padding:16px;background:var(--surface)';w.append(c);document.body.append(w);res(true)}else if(Date.now()-t0>20000)res(false);else setTimeout(f,20)};f()}));
console.log('capGrid seen',got); if(got) await r.p.locator('#keep').screenshot({path:L.OUT+'/legend-04b-capacite-apercu-simple-telephone.png'});
console.log(r.errs);
r=await L.open(b,{w:390,days:2,cats:[{gender:'Men',type:'4x4',n:16},{gender:'Coed',type:'4x4',n:12},{gender:'Women',type:'6x6',n:12}],courts:4,end:'16:00'});
await r.p.evaluate(()=>{ui.op='schedule';ui.jHide={[ui.orgEv]:true};S.gridZoom='full';ui.schedView='grid';go('organize')});await r.p.waitForTimeout(1500);
await r.p.locator('.lgw:has(.sgrid)').nth(1).screenshot({path:L.OUT+'/legend-13b-deux-jours-grille-jour2.png'});console.log(r.errs);
await b.close()})()
