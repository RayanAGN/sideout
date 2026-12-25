capStatusNow(ev); takeWay(ev);
ev.divs.forEach(d => { if (!poolsMatch(d)) makePools(d); ensurePlan(d); (d.plan||[]).forEach(r => { if (r.size===4) r.seq=[[1,4],[1,3],[2,4],[1,2],[3,4],[2,3]]; }); });
window.__dbg = ev => '\n' + ev.divs.map(d => d.pools.map(p => { const l = poolMatches(d, p); const pos = t => p.teams.indexOf(t) + 1;
  const ms = S.matches.filter(m => m.div === d.id && m.stage === 'pool' && m.pool === p.id);
  const when = ([a, b]) => { const m = ms.find(m => (m.home === a && m.away === b) || (m.home === b && m.away === a)); return m ? hm(m.start) + '@c' + courtNo(m.court) : '?'; };
  return d.name.slice(0, 5) + ' pool ' + p.id + ' q=' + poolQ(d, p) + ' fixed=' + poolOrd(d, p, l) + ' order: ' + l.map(x => pos(x[0]) + '-' + pos(x[1]) + ' ' + when(x)).join(', '); }).join('\n')).join('\n') + '\nlayout=' + ev.report.layout;
