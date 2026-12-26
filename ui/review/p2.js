const { chromium } = require('playwright'); const LL=require('./libl.js');
(async()=>{const b=await chromium.launch();
const go=async(o,setup,name,dark)=>{const r=await LL.open(b,o);await r.p.evaluate(setup);await r.p.waitForTimeout(6000);const y=await r.p.evaluate(()=>{const g=document.querySelector('.gbar')||document.querySelector('.lgw');return g.getBoundingClientRect().top+scrollY-20});await r.p.evaluate(()=>document.querySelectorAll('.top,.jbar,#toast').forEach(e=>e.style.visibility='hidden'));await r.p.screenshot({path:'shots/'+name,fullPage:true,clip:{x:0,y,width:o.w,height:560}});
const jy=await r.p.evaluate(()=>{const j=document.querySelector('.jg');return j&&j.closest('.lgw').getBoundingClientRect().top+scrollY-10});if(jy)await r.p.screenshot({path:'shots/j'+name,fullPage:true,clip:{x:0,y:jy,width:o.w,height:560}});await r.ctx.close()};
const s=()=>{ui.op='schedule';S.gridZoom='full';ui.schedView='grid';go('organize')};
await go({w:360,dark:true,cats:LL.CATS6,courts:12},s,'q1.png');
await go({w:390,cats:LL.CATS6,courts:6},s,'q2.png');
await go({w:390,cats:LL.CATS3,courts:5},s,'q3.png');
await go({w:360,dark:true,cats:LL.CATS3},s,'q4.png');
await b.close()})()
