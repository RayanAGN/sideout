window.__dbg = ev => { const ms = S.matches.filter(m=>m.ev===ev.id); const n = Math.max(...ev.dayCfg.map(c=>c.courts));
const ms2 = ms.map(m => Object.assign({}, m, {court: courtName(n - courtNo(m.court))}));
const a = objective(ev, ms), b = objective(ev, ms2);
return JSON.stringify({cmp: objCmp(b.v, a.v), keys: OBJ_KEYS, a: a.v, b: b.v, hardB: schedViolations(ev, ms2).length, apart:[a.apart,b.apart], strays:[a.strays,b.strays]}); };
