capStatusNow(ev); takeWay(ev);
ev.divs.forEach(d => { if (!poolsMatch(d)) makePools(d); ensurePlan(d); (d.plan||[]).forEach(r => { if (r.size===4) r.seq=[[1,4],[2,3],[1,3],[2,4],[1,2],[3,4]]; }); });
window.__dbg = ev => JSON.stringify(ev.divs.map(d => ({plan: d.plan, minMode: d.minMode, own: typeof ownPools==='function' ? ownPools(d) : '?'})));
