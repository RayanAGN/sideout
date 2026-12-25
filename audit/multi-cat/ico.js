{ const orig = inCourtOrder, oobj = objective, ocu = courtUnits; let inside = false; const log = [];
window.courtUnits = function(day, courts, rank){ const u = ocu(day, courts, rank); if (inside) log.push({units: u.map(x => ({courts: x.courts.map(c=>c+1), first: x.first, at: x.at}))}); return u; };
window.objective = function(ev, ms, more){ const o = oobj(ev, ms, more); if (inside) log.push({v: o.v, apart: o.apart, strays: o.strays, pref: o.pref}); return o; };
window.inCourtOrder = function(ev, divs, slots, r, ms){ inside = true; const out = orig(ev, divs, slots, r, ms); inside = false; log.push({kept: out === ms ? 'AS IT WAS' : 'RENUMBERED', layout: r.kind || (r.tape ? 'tape' : 'pools')}); return out; };
window.__dbg = ev => JSON.stringify(log); }
