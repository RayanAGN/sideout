const { chromium } = require('playwright'); const L = require('./libm.js');
const log=(n,s)=>console.log(n, typeof s==='string'?s:JSON.stringify(s));
(async()=>{ const b=await chromium.launch();
 let p=await L.open(b,L.PHONE,{op:'rules'}); const w=ms=>p.waitForTimeout(ms);
 const hist=()=>p.evaluate(()=>({len:history.length,armed:NAV.armed,stack:NAV.stack.length,eat:NAV.eat}));
 log('T pools/playoffs', await p.evaluate(()=>[T('Pools'),T('Playoffs'),T('Close'),T('Colours of the categories')]));
 log('start',{...await L.st(p),...await hist()});
 for (const how of ['x','scrim','back','esc','same','link','sub','overview']) {
  await L.page(p,'rules'); await p.evaluate(()=>window.scrollTo(0,0));
  await p.tap('.omenu'); await w(400); const o=await L.st(p);
  if(how==='x') await p.tap('.os-close'); if(how==='scrim') await p.touchscreen.tap(380,400); if(how==='back') await p.evaluate(()=>history.back()); if(how==='esc') await p.keyboard.press('Escape');
  if(how==='same') await p.tap('.oside .os-i[aria-current]'); if(how==='link') await p.tap('.oside [data-act=opage][data-v=schedule]');
  if(how==='sub') await p.locator('.oside .os-s').last().tap(); if(how==='overview') await p.tap('.oside [data-act=opage][data-v=home]');
  await w(1200); log(how+' open', {vis:o.vis,focus:o.focus,ov:o.bodyOv,inert:o.mainInert}); log(how+' closed',{...await L.st(p),...await hist()});
 }
 // render while open x3
 await L.page(p,'cats'); await p.tap('.omenu'); await w(400); await p.evaluate(()=>{document.querySelector('.oside').scrollTop=150;}); 
 log('scroll set', await p.evaluate(()=>document.querySelector('.oside').scrollTop));
 for(let i=0;i<3;i++){await p.evaluate(()=>render()); await w(30);} log('render open',{...await L.st(p), top:await p.evaluate(()=>document.querySelector('.oside').scrollTop)});
 // render by update that changes data : new cat
 await p.evaluate(()=>{const e=evById(ui.orgEv); e.name='Autre nom';render();}); await w(100); log('render name',{...await L.st(p)});
 // tab order: tab out of the drawer
 let outs=[]; for(let i=0;i<40;i++){await p.keyboard.press('Tab'); const x=await p.evaluate(()=>{const a=document.activeElement; return a===document.body?'BODY':a.closest('.oside')?null:(a.className||a.id||a.tagName)}); if(x&&!outs.includes(x))outs.push(x);} log('tab outside',outs);
 // modal over open drawer
 await p.evaluate(()=>modal('<div>hello <button class="btn" data-act="close">ok</button></div>')); await w(300); log('modal',{...await L.st(p)}); await p.keyboard.press('Escape'); await w(300); log('esc1 modal html',await p.evaluate(()=>$('#modal').innerHTML.length)); log('st',await L.st(p)); await p.keyboard.press('Escape'); await w(400); log('esc2',{...await L.st(p),...await hist()});
 // resize
 await p.tap('.omenu'); await w(400); await p.setViewportSize({width:1024,height:800}); await w(300); log('1024',{...await L.st(p),...await hist()}); await p.setViewportSize({width:390,height:844}); await w(50); log('390 at50',await L.st(p)); await w(400); log('390',await L.st(p));
 // hash change while open
 await p.tap('.omenu'); await w(400); await p.evaluate(()=>{location.hash='home'}); await w(600); log('hash home', await p.evaluate(()=>({route:ui.route,om:ui.omenu,ov:getComputedStyle(document.body).overflow,top:document.querySelector('.top').inert,btn:!!document.querySelector('.omenu')}))); log('h',await hist());
 // typed field pending, then menu
 console.log('errs',p.errs); await p.ctx.close();
 // all pages, both states, sizes
 for(const o of [{},{started:true}]) for(const [n,V] of [['390',L.PHONE],['360',L.SMALL]]) { p=await L.open(b,V,{...o,theme:'dark',name:'Championnat provincial universitaire des Laurentides et de Lanaudière 2027'});
  for(const op of ['home','info','courts','rules','cats','cap','teams','brackets','schedule','scores','announce']) { await p.evaluate(o=>{ui.op=o;go('organize')},op); await p.waitForTimeout(250);
   const r=await p.evaluate(()=>{const m=document.querySelector('.omenu'),q=x=>{const e=document.querySelector(x);if(!e)return null;const r=e.getBoundingClientRect();return [Math.round(r.left),Math.round(r.right),Math.round(r.height)]};return {op:ui.op,m:q('.omenu'),n:q('.ocr-n'),step:q('.ocrumb'),over:document.documentElement.scrollWidth-innerWidth}}); log(n+(o.started?'S':''),r);} console.log(p.errs); await p.ctx.close(); }
 await b.close(); })();
