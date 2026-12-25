/* FT-1 (b): after the build, swap the 11:00 PB match (c3) with the 11:15 PA match (c2), name the referees again, check the hard rules */
window.__dbg = ev => {
  const ms = S.matches.filter(m => m.ev === ev.id);
  const at_ = (h, c) => ms.find(m => hm(m.start) === h && courtNo(m.court) === c);
  const a = at_('11:00', 3), b = at_('11:15', 2);
  [a.court, b.court] = [b.court, a.court];
  ms.forEach(m => { m.ref = null; m.refSpec = null; m.refDouble = false; });
  const pools = ms.filter(m => m.stage === 'pool'), po = ms.filter(m => m.stage !== 'pool');
  assignRefs(ev, ms, pools, true); assignRefs(ev, ms, po, false);
  const o = objective(ev, ms, 0);
  return 'after swap: violations=' + JSON.stringify(schedViolations(ev, ms)) + ' noRef pool=' + pools.filter(noRefM).length + ' po=' + po.filter(noRefM).length + ' v=' + JSON.stringify(o.v) + '\n' +
    ms.filter(m => m.stage === 'pool').sort((x, y) => x.start - y.start || courtNo(x.court) - courtNo(y.court)).map(m => hm(m.start) + ' c' + courtNo(m.court) + ' P' + m.pool.slice(-1) + ' ' + tName(m.home).slice(-9) + ' v ' + tName(m.away).slice(-9) + ' ref=' + (m.ref ? tName(m.ref).slice(-9) : 'NONE')).join('\n');
};
