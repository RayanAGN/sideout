const { chromium } = require('playwright'); const G = require('./legend-work/lib.js');
(async()=>{const b=await chromium.launch();
const mk=(n)=>Array.from({length:n},(_,i)=>({gender:['Men','Coed','Women'][i%3],type:['4x4','6x6'][((i/3)|0)%2],level:['Intermediate','Advanced','Recreational'][((i/6)|0)%3],n:4,name:i==0?'Masculin (Avancés)':i>8?'Catégorie '+(i+1):''}));
for(const [n,dark,w] of [[16,false,1280],[16,true,1280],[9,true,390]]){const {ctx,p,errs}=await G.open(b,{w,cats:mk(n),courts:n,dark,h:900});await p.evaluate(()=>{ui.op='schedule';ui.schedView='grid';S.gridZoom='full';go('organize')});await p.waitForTimeout(4000);const e=await p.$('.lgw');await e.screenshot({path:`r2-${n}-${dark?'d':'l'}-${w}.png`});console.log(n,dark,errs,await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth));await ctx.close();}
/* F7 */
const {ctx,p}=await G.open(b,{w:390,cats:G.CATS3,courts:5});await p.evaluate(()=>{ui.op='schedule';ui.schedView='grid';S.gridZoom='full';go('organize')});await p.waitForTimeout(3000);
console.log('F7',JSON.stringify(await p.evaluate(()=>{const ev=evById(ui.orgEv);return [0,1,2,3,4].map(c=>ev.divs.map(d=>S.matches.filter(m=>m.div===d.id&&m.stage==='pool'&&courtNo(m.court)-1===c).reduce((a,m)=>a+(mEnd(m)-m.t)/6e4,0)))})));
await (await p.$('.lgw')).screenshot({path:'r2-f7.png'});await ctx.close();await b.close()})()
