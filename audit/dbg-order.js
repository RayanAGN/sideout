/* spec.code: after the build, says for every pool with a fixed order whether its matches are played in that order */
window.__dbg = ev => ev.divs.map((d, di) => d.pools.map(p => {
  const gp = poolMatches(d, p), ord = poolOrd(d, p, gp);
  if (!ord) return 'ABCDEF'[di] + ':P' + p.id + ' free';
  const ms = S.matches.filter(m => m.ev === ev.id && m.div === d.id && m.pool === p.id && m.stage === 'pool');
  const t = gp.map(([h, a]) => { const m = ms.find(x => (x.home === h && x.away === a) || (x.home === a && x.away === h)); return m ? m.start : NaN; });
  const bad = t.some((x, i) => i && x < t[i - 1]);
  return 'ABCDEF'[di] + ':P' + p.id + ' ord ' + (bad ? 'BROKEN ' : 'kept ') + t.map(hm).join(' ');
}).join('\n')).join('\n');
