/* FT-2, 24 teams on 8 courts: three crossed pools of 8 in 6 rounds (the finder's solver), checked by the app */
window.__dbg = ev => {
  const ms = S.matches.filter(m => m.ev === ev.id), d = ev.divs[0];
  const R = [
    [['1-7', '8-6'], ['4-6', '8-2', '5-3'], ['4-7', '5-2', '1-3'], ['1-6', '8-7'], ['8-3', '4-2', '5-6'], ['5-7', '4-3', '1-2']],
    [['1-7', '8-2', '5-6'], ['4-6', '8-3', '5-7'], ['1-3', '4-2'], ['1-6', '5-2', '8-7'], ['5-3', '4-7', '8-6'], ['4-3', '1-2']],
    [['1-7', '4-6', '8-2'], ['5-3', '8-6'], ['4-7', '5-2', '1-3'], ['1-6', '4-2', '8-7'], ['8-3', '5-6'], ['5-7', '4-3', '1-2']]];
  const pm = ms.filter(m => m.stage === 'pool'), t0 = Math.min(...pm.map(m => m.start)), H = 3600000, seen = new Set();
  for (let r = 0; r < 6; r++) { let c = 0; R.forEach((P, pi) => P[r].forEach(k => { const p = d.pools[pi], [a, b] = k.split('-').map(x => p.teams[x - 1]);
    const m = pm.find(x => x.pool === p.id && ((x.home === a && x.away === b) || (x.home === b && x.away === a)));
    if (!m) throw new Error('no match ' + k + ' in pool ' + pi); seen.add(m); m.start = t0 + r * H; m.court = courtName(c++); })); }
  if (seen.size !== pm.length) return 'pairs differ: ' + seen.size + ' of ' + pm.length;
  const po = ms.filter(m => m.stage !== 'pool'); po.forEach(m => (m.start -= 15 * 60000));
  ms.forEach(m => { m.ref = null; m.refSpec = null; m.refDouble = false; });
  assignRefs(ev, ms, pm, true); assignRefs(ev, ms, po, false);
  const o = objective(ev, ms, 0), nC = 8, T = [...new Set(ms.map(m => m.start))].sort((a, b) => a - b);
  return 'violations=' + JSON.stringify(schedViolations(ev, ms)) + ' noRef=' + o.noRef + ' (pool ' + pm.filter(noRefM).length + ') end=' + hm(o.endAt) + ' v=' + JSON.stringify(o.v) + ' strays=' + o.strays + '\n' +
    T.map(t => hm(t) + ' ' + Array.from({ length: nC }, (_, c) => { const m = ms.find(y => y.start === t && courtNo(y.court) === c + 1); return (m ? (m.stage === 'pool' ? 'P' + 'ABC'[d.pools.findIndex(p => p.id === m.pool)] : m.label) + (noRefM(m) ? '!' : '') : '').padEnd(6); }).join('|')).join('\n');
};
