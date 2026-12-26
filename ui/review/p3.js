const { chromium } = require('playwright'); const L=require('./libm.js');
(async()=>{const b=await chromium.launch();const p=await L.open(b,L.PHONE,{started:true});
console.log(await p.evaluate(()=>['Masculin (Avancés)','Mixte "Récréatif"','Les Intermédiaires, samedi','Compétitif/Élite','M18-Compétition','12345678 ans'].map(lgAbbr)));
await p.setViewportSize({width:1024,height:768});await p.waitForTimeout(400);
console.log('rotate',await p.evaluate(()=>new Promise(r=>{window.__x=[];const f=()=>{const o=document.querySelector('.oside'),c=getComputedStyle(o);__x.push([innerWidth,c.position,c.visibility,Math.round(o.getBoundingClientRect().x)].join());__x.length<40?requestAnimationFrame(f):r()};f()}).then(()=>1)&&1));
const q=p.evaluate(()=>new Promise(r=>{const x=[];const f=()=>{const o=document.querySelector('.oside'),c=getComputedStyle(o);const s=[innerWidth,c.position,c.visibility,Math.round(o.getBoundingClientRect().x)].join();if(x.at(-1)!==s)x.push(s);(window.__n=(window.__n||0)+1)<60?requestAnimationFrame(f):r(x)};f()}));
await p.setViewportSize({width:768,height:1024});console.log(await q);
await p.setViewportSize({width:390,height:844});await p.waitForTimeout(500);
console.log('scrim cursor',await p.evaluate(()=>[getComputedStyle(document.querySelector('.oscrim')).cursor,document.querySelector('.oscrim').tagName]));
// Menu far when scrolled
console.log(await p.evaluate(()=>{ui.op='schedule';render();return document.documentElement.scrollHeight}));
// player pages
await p.evaluate(()=>{S.orgMode={};go('ev',ui.orgEv)});console.log(await p.evaluate(()=>!!document.querySelector('.omenu,.oside,.oscrim')));console.log(p.errs);await b.close()})()
