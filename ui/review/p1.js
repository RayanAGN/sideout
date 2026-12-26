const { chromium } = require('playwright'); const L = require('./libm.js');const fs=require('fs');
(async()=>{const b=await chromium.launch();
for(const [k,r] of [['new','menuonly'],['old','main'],['old2','main']]){const p=await L.open(b,L.PC,{root:__dirname+'/'+r,op:'schedule'});await p.waitForTimeout(5000);await p.screenshot({path:`shots/pp-${k}-schedule.png`,fullPage:true,animations:'disabled'});await L.page(p,'info');await p.waitForTimeout(500);await p.screenshot({path:`shots/pp-${k}-info.png`,fullPage:true,animations:'disabled'});await p.ctx.close();}
// deb chips + focus/typed + drawer over grid keyboard
const LL=require('./libl.js');
const r=await LL.open(b,{w:390,cats:LL.CATS3.map((c,i)=>({...c,name:['Débutants','Débutantes','Mixte'][i]}))});await r.p.evaluate(()=>{ui.op='schedule';S.gridZoom='full';go('organize')});await r.p.waitForTimeout(5000);
console.log('chips',await r.p.evaluate(()=>[...document.querySelectorAll('.lgc')].map(c=>c.textContent+' '+c.getBoundingClientRect().width+'x'+c.getBoundingClientRect().height)));
// 9 categories colours
const c9=await r.p.evaluate(()=>{const cats=Array.from({length:9},(_,i)=>({name:'Cat '+i}));return lgNames(cats).map(x=>x.color)});console.log(c9);
// typed field then menu
const p=r.p; await p.evaluate(()=>{ui.op='info';go('organize')});await p.waitForTimeout(700);
const f=p.locator('.omain input[type=text]').first();await f.scrollIntoViewIfNeeded();await f.fill('Nouveau nom tapé');await p.evaluate(()=>scrollTo(0,0));await p.waitForTimeout(100);await p.tap('.omenu');await p.waitForTimeout(900);console.log('typed',await p.evaluate(()=>[ui.omenu,evById(ui.orgEv).name,document.querySelector('.oside .os-ev b').textContent,document.activeElement.className,document.querySelector('.omain').inert]));
await p.keyboard.press('Escape');await p.waitForTimeout(400);
// scrolled page: can Menu be reached; opening from scrolled, scroll kept after closing by page x
// background capacity search while open
await p.evaluate(()=>{ui.op='cap';go('organize')});await p.waitForTimeout(150);await p.tap('.omenu');const s=[];for(let i=0;i<20;i++){await p.waitForTimeout(500);s.push(await p.evaluate(()=>[ui.omenu,document.querySelector('.oshell').classList.contains('menu'),document.querySelector('.omain').inert,document.querySelector('.oside').getBoundingClientRect().x].join()))}console.log('cap',[...new Set(s)]);
// capacity: anything un-inert that sits outside .omain
console.log('focusable outside',await p.evaluate(()=>[...document.querySelectorAll('button,a,input')].filter(e=>!e.closest('[inert]')&&!e.closest('.oside')&&e.getClientRects().length).map(e=>e.className+e.id)));
// double tap on a page item; visitor & player
await p.tap('.oside .os-back');await p.waitForTimeout(600);console.log('mytournaments',await p.evaluate(()=>[ui.route,ui.orgEv,ui.omenu,getComputedStyle(document.body).overflow,document.querySelector('.top').inert]));
console.log(r.errs);await b.close()})()
