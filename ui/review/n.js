const { chromium } = require('playwright'); const L = require('./libl.js');
(async()=>{const b=await chromium.launch(); const {ctx,p,info}=await L.open(b,{w:390,cats:L.CATS3});
console.log(await p.evaluate(()=>{const s=String(autoName);const levels=typeof LEVELS!=='undefined'?LEVELS:null;return [s.slice(0,500),JSON.stringify(levels)]}));
for(const lang of ['fr','es','en']) console.log(lang,await p.evaluate(l=>{LANG=l;S.lang=l;const o=[];const lv=[...document.querySelectorAll('x')];const g=['Men','Women','Coed'],ls=Array.isArray(window.LEVELS)?LEVELS:['Beginner','Recreational','Intermediate','Advanced','Competitive','Elite','Open'];const names=g.flatMap(x=>ls.map(y=>autoName({gender:x,type:'6x6',level:y})));const f=lgNames(names.map(name=>({name})));const m={};f.forEach(x=>(m[x.forms.at(-1)]??=[]).push(x.full));return [names.slice(0,8),Object.entries(m).filter(e=>e[1].length>1)]},lang));
// collision on page
for(const [k,ns] of [['deb',['Débutants','Débutantes','Mixte']]]){const r=await L.open(b,{w:390,cats:L.CATS3.map((c,i)=>({...c,name:ns[i]}))}); await r.p.evaluate(()=>{ui.op='schedule';S.gridZoom='full';go('organize')}); await r.p.waitForTimeout(5000); console.log(await r.p.evaluate(()=>[...document.querySelectorAll('.lgb')].map(b=>b.title+'=>'+[...b.children].filter(e=>e.getBoundingClientRect().width>1).map(e=>e.textContent)))); await r.p.locator('.jg').first().screenshot({path:'shots/deb.png'});
 // filter one category + empty schedule + list filter
 await r.p.evaluate(()=>{ui.schedDiv=evById(ui.orgEv).divs[1].id;ui.schedView='grid';render()}); console.log('filter',await r.p.evaluate(()=>[...document.querySelectorAll('#gs-0 .lgb')].map(b=>b.title+b.style.gridColumn)));
 const cs=await r.p.evaluate(()=>{S.gridZoom='full';ui.schedDiv='';render();const o=[];document.querySelectorAll('#gs-0 .lgb').forEach(b=>o.push([b.title,b.getBoundingClientRect().left,b.getBoundingClientRect().right]));const g=[...document.querySelectorAll('#gs-0 .gh:not(.gsticky)')].map(e=>[e.getBoundingClientRect().left,e.getBoundingClientRect().right]);const j=[...document.querySelectorAll('.jg')].map(x=>[[...x.querySelectorAll('.lgb')].map(b=>[b.getBoundingClientRect().left,b.getBoundingClientRect().right]),[...x.querySelectorAll('.capg-h span')].slice(1).map(b=>[b.getBoundingClientRect().left,b.getBoundingClientRect().right])]);return JSON.stringify([o,g,j])}); console.log(cs);
 // empty
 await r.p.evaluate(()=>{const id=ui.orgEv;S.matches=S.matches.filter(m=>m.ev!==id);render()}); await r.p.waitForTimeout(500); console.log('empty',await r.p.evaluate(()=>[document.querySelectorAll('.lg,.lgb,.lgnote').length]),r.errs);
 // before after
 }
const q=await L.open(b,{w:390,cats:L.CATS3}); await q.p.evaluate(()=>{ui.op='schedule';go('organize')}); await q.p.waitForTimeout(6000); const c=q.p.locator('#jcard .jopt input'); console.log('opts',await c.count()); if(await c.count()){await c.first().click(); await q.p.waitForTimeout(6000); console.log(await q.p.evaluate(()=>[...document.querySelectorAll('.jg')].map(x=>[x.getBoundingClientRect().width,x.querySelectorAll('.lgb').length]))); await q.p.locator('#jcard').screenshot({path:'shots/ba.png'});}
// jbar with drawer
await q.p.tap('.omenu').catch(e=>console.log(e.message)); await q.p.waitForTimeout(500); await q.p.screenshot({path:'shots/jbar-drawer.png'}); console.log(q.errs);
await b.close()})();
