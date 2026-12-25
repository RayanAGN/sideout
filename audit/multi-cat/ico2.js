{ const orig = inCourtOrder, ocu = courtUnits; let inside = false, last = null; const log = [];
window.courtUnits = function(day, courts, rank){ const u = ocu(day, courts, rank); if (inside) last = { u, courts }; return u; };
window.inCourtOrder = function(ev, divs, slots, r, ms){ inside = true; last = null; const out = orig(ev, divs, slots, r, ms); inside = false;
  const e = { kept: out === ms ? 'AS IT WAS' : 'RENUMBERED' };
  if (last) { const order = last.u.slice().sort((x, y) => x.first - y.first || x.at - y.at).flatMap(u => u.courts); const to = Object.fromEntries(order.map((c, k) => [c, last.courts[k]]));
    e.proposed = order.map(c => c + 1).join(','); e.moved = order.some((c, k) => c !== last.courts[k]);
    if (e.moved && out === ms) { const pure = ms.map(m => Object.assign({}, m, { court: courtName(to[courtNo(m.court) - 1]) })); const a = objective(ev, ms), p = objective(ev, pure);
      e.pureRelabel = { cmp: objCmp(p.v, a.v), hard: schedViolations(ev, pure).length, apart: [a.apart, p.apart], strays: [a.strays, p.strays] }; } }
  log.push(e); return out; };
window.__dbg = ev => JSON.stringify(log[log.length - 1]) + ' calls=' + log.length; }
