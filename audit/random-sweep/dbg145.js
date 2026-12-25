window.__dbg = function (ev) {
  const ms = S.matches.filter(m => m.ev === ev.id), pool = ms.filter(m => m.stage === 'pool');
  const t0 = Math.min(...pool.map(m => m.start)), L = 35 * 60000;
  const before = JSON.stringify(objective(ev, ms).v || objective(ev, ms));
  const perms = a => a.length < 2 ? [a] : a.flatMap((x, i) => perms(a.filter((_, j) => j !== i)).map(p => [x].concat(p)));
  const byPool = {}; pool.forEach(m => (byPool[m.pool] = byPool[m.pool] || []).push(m));
  const ids = Object.keys(byPool).sort();
  // each pool alone on one asked court (court 2 for A, court 3 for B), 6 matches back to back from 12:00, in its generated order of play
  // unless that order has a team 3 times in a row: then the first permutation that has none
  const okRow = l => { const run = {}; let ok = true; l.forEach((m, i) => { [m.home, m.away].forEach(t => { run[t] = (run[t] && run[t].i === i - 1) ? { i, n: run[t].n + 1 } : { i, n: 1 }; if (run[t].n > 2) ok = false; }); }); return ok; };
  ids.forEach((id, k) => { let l = byPool[id].slice().sort((a, b) => a.start - b.start); if (!okRow(l)) l = perms(l).find(okRow);
    l.forEach((m, i) => { m.start = t0 + i * L; m.court = 'Court ' + (k + 2); }); });
  ms.forEach(m => { m.ref = null; m.refSpec = null; });
  assignRefs(ev, ms, pool, true); assignRefs(ev, ms, ms.filter(m => m.stage !== 'pool'), false);
  const v = schedViolations(ev, ms);
  return 'kept v=' + before + ' | by hand (pool A on court 2, pool B on court 3, 12:00-15:30): viol=' + JSON.stringify(v) + ' v=' + JSON.stringify(objective(ev, ms).v || objective(ev, ms)) +
    ' noRef=' + ms.filter(noRefM).length + ' order=' + pool.sort((a, b) => a.start - b.start).map(m => hm(m.start) + '/' + m.court.slice(-1) + ':' + tName(m.home).slice(6, 8) + '-' + tName(m.away).slice(6, 8)).join(' ');
};
