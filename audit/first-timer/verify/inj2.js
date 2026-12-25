/* FT-2: the finder's 6 rounds for two pools of 7 on 5 courts, written over the schedule kept, refereed by the app's assigner, judged by the app */
window.__dbg = ev => {
  const ms = S.matches.filter(m => m.ev === ev.id), d = ev.divs[0];
  const A = [['1-7', '2-5'], ['4-7', '3-6'], ['3-5', '1-6', '2-4'], ['2-7'], ['4-6', '5-7', '1-3'], ['5-6', '1-2', '3-4']];
  const B = [['1-7', '2-5', '3-6'], ['4-7', '5-6'], ['2-4', '1-3'], ['3-5', '1-6', '2-7'], ['4-6', '5-7'], ['1-2', '3-4']];
  const pm = ms.filter(m => m.stage === 'pool'), t0 = Math.min(...pm.map(m => m.start)), H = 3600000, seen = new Set();
  const put = (p, R, right) => R.forEach((row, r) => row.forEach((k, i) => { const [a, b] = k.split('-').map(x => p.teams[x - 1]);
    const m = pm.find(x => x.pool === p.id && ((x.home === a && x.away === b) || (x.home === b && x.away === a)));
    if (!m) throw new Error('no match ' + k); seen.add(m); m.start = t0 + r * H; m.court = courtName(right ? 4 - i : i); }));
  put(d.pools[0], A, false); put(d.pools[1], B, true);
  if (seen.size !== pm.length) return 'pairs differ: ' + seen.size + ' of ' + pm.length;
  const po = ms.filter(m => m.stage !== 'pool'); po.forEach(m => (m.start -= 15 * 60000));
  ms.forEach(m => { m.ref = null; m.refSpec = null; m.refDouble = false; });
  assignRefs(ev, ms, pm, true); assignRefs(ev, ms, po, false);
  const o = objective(ev, ms, 0), nC = 5, T = [...new Set(ms.map(m => m.start))].sort((a, b) => a - b);
  const n = {}; pm.forEach(m => m.ref && (n[m.ref] = (n[m.ref] || 0) + 1));
  return 'violations=' + JSON.stringify(schedViolations(ev, ms)) + ' noRef=' + o.noRef + ' end=' + hm(o.endAt) + ' v=' + JSON.stringify(o.v) + ' strays=' + o.strays + ' duties=' + JSON.stringify(Object.values(n)) + ' outOfPoolRefs=' + pm.filter(m => m.ref && !d.pools.find(p => p.id === m.pool).teams.includes(m.ref)).length + '\n' +
    T.map(t => hm(t) + ' ' + Array.from({ length: nC }, (_, c) => { const m = ms.find(y => y.start === t && courtNo(y.court) === c + 1); return (m ? (m.stage === 'pool' ? 'P' + (m.pool === d.pools[0].id ? 'A' : 'B') : m.label) + (noRefM(m) ? '!' : '') : '').padEnd(6); }).join('|')).join('\n');
};
