const { chromium } = require('playwright');
module.exports = async function(fn, root='/home/user/v154', arg){
  const b = await chromium.launch(); const p = await b.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(String(e).slice(0,200)));
  await p.goto('file://'+root+'/index.html'); await p.waitForTimeout(600);
  await p.evaluate(()=>{ S.me='u1'; S.orgMode={u1:true}; S.lang='en'; LANG='en';
    window.MK=(cats,o={})=>{ const ev=neBuild(Object.assign({from:'',name:'r'+Math.random(),date:'2027-03-06',start:'09:00',end:'18:00',courts:4,days:1,preset:'',city:'',venue:'',naming:'name',cats:cats.map(c=>Object.assign({type:'6x6',level:'Intermediate',gender:'Men'},c))},o));
      syncDays(ev); S.events.push(ev); ui.orgEv=ev.id; ev.capSeen=true; ev.divs.forEach((d,i)=>{ if(cats[i].max) genTest(ev,d,cats[i].max,i+1) }); return ev; };
    window.MS=ev=>S.matches.filter(m=>m.ev===ev.id); window.END=ev=>hm(Math.max(...MS(ev).map(mEnd)));
    window.ST=d=>({advAll:d.advAll,consAll:d.consAll,advPut:d.advPut,advWant:d.advWant,consWant:d.consWant,pools:d.pools.map(p=>p.teams.length),mode:d.minMode,low:(guarantee(d)||{}).low});
  });
  const out = await p.evaluate(fn, arg); console.log(JSON.stringify(out,null,1)); if(errs.length) console.log(errs); await b.close();
};
