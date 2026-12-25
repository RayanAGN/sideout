window.regroup = function(){ return null; }; window.tighten = function(){ return null; };
window.__dbg = ev => { const out = []; ev.divs.forEach(d => d.pools.forEach(p => { const l = poolMatches(d, p); if (!poolOrd(d, p, l)) return; const n = p.teams.length;
  const order = l.map(([a, b]) => [a, b].sort().join());
  const played = S.matches.filter(m => m.div === d.id && m.stage === 'pool' && m.pool === p.id).sort((x, y) => x.start - y.start);
  const at = played.map(m => order.indexOf([m.home, m.away].sort().join()));
  let bad = 0; at.forEach((k, i) => { if (i && !(played[i].start === played[i - 1].start || k > Math.max(...at.slice(0, i).filter((_, j) => played[j].start < played[i].start)))) bad++; });
  const last = at[at.length - 1];
  out.push(d.name.split(' ')[0] + ' ' + p.id + '(' + n + (poolSpec(d, p).seq ? ',typed' : '') + ') ' + (bad ? 'OUT OF ORDER ' + JSON.stringify(played.map((m, i) => hm(m.start) + ':#' + (at[i] + 1))) : 'ok')); }));
  return 'layout=' + ev.report.layout + ' | ' + out.join(' | '); };
