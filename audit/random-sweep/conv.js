// converts a bench random scenario into a gen.js spec (same fields B.make applies), printed as JSON
const { genRandom, NAMED } = require('/home/user/sideout/tests/stress.js');
const id = process.argv[2]; const s = /^r1-/.test(id) ? genRandom(1, +id.slice(3)) : NAMED.find(x => x.id === id);
const ev = JSON.parse(JSON.stringify(s.ev));
const spec = { preset: ev.preset, courts: ev.courts, start: ev.start, end: ev.end, days: ev.days,
  cats: s.cats.map(c => ({ gender: c.gender, type: c.type, level: c.level, n: c.n, set: Object.assign({}, c.set, c.plan ? { plan: c.plan.map(r => Object.assign({ size: 0, cross: false, games: 0 }, r)), planAuto: !!c.planAuto } : {}) })),
  ev: { rules: ev.rules, dayCfg: ev.dayCfg } };
['slot', 'b3Min', 'minGames', 'minWay', 'netMode', 'poDay'].forEach(k => { if (ev[k] !== undefined) spec.ev[k] = ev[k]; });
const late = []; s.cats.forEach((c, i) => (c.late || []).forEach(l => late.push([i].concat(l))));
if (late.length) spec.code = JSON.stringify(late) + ".forEach(([i,k,nb,lr])=>{const T0=S.teams[ev.divs[i].teams[k]]; if(T0){T0.notBefore=nb;T0.lateRefs=!!lr;}})";
const man = []; s.cats.forEach((c, i) => { if (c.pools) man.push([i, c.pools, !!c.manual]); });
if (man.length) spec.code = (spec.code ? spec.code + ';' : '') + JSON.stringify(man) + ".forEach(([i,pl,mn])=>{const d=ev.divs[i]; d.pools=pl.map((l,k)=>({id:'ABCDEFGHIJKLMNOPQRSTUVWXYZ'[k],teams:l.map(x=>d.teams[x]).filter(Boolean)})); if(mn){d.manual=true; syncPlan(d);}})";
console.log(JSON.stringify(spec));
