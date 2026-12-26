(function(){
/* for every pool with a fixed order: are its matches played in that order, and is its last round (the trailing matches that share no team) played after every other match */
window.__dbg = ev => ev.divs.map((d, di) => d.pools.map(p => {
  const gp = poolMatches(d, p), ord = poolOrd(d, p, gp);
  if (!ord) return 'ABCDEF'[di] + ':P' + p.id + ' n=' + p.teams.length + ' free';
  const ms = S.matches.filter(m => m.ev === ev.id && m.div === d.id && m.pool === p.id && m.stage === 'pool');
  const t = gp.map(([h, a]) => { const m = ms.find(x => (x.home === h && x.away === a) || (x.home === a && x.away === h)); return m ? m.start : NaN; });
  const bad = t.some((x, i) => i && x < t[i - 1]);
  let tl = 0; const seen = new Set();
  for (let i = gp.length - 1; i >= 0; i--) { const [a, b] = gp[i]; if (seen.has(a) || seen.has(b)) break; seen.add(a); seen.add(b); tl++; }
  const body = t.slice(0, gp.length - tl), tail = t.slice(gp.length - tl);
  const lastKept = Math.min(...tail) > Math.max(...body), lastSoft = Math.min(...tail) >= Math.max(...body);
  return 'ABCDEF'[di] + ':P' + p.id + ' n=' + p.teams.length + (poolSpec(d, p).seq ? ' TYPED' : '') + ' order ' + (bad ? 'BROKEN' : 'kept') + ', last round (' + tl + ') ' + (lastKept ? 'kept' : lastSoft ? 'shares a round with other matches' : 'BROKEN') +
    ', rounds ' + new Set(t).size + ' | ' + t.map(hm).join(' ');
}).join('\n')).join('\n');
})();
