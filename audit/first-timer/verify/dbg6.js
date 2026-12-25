/* keeps the matches of every schedule completed; prints the grid of those whose pool grid has the fewest rows */
const os = window.schedFrom; window.__s = [];
window.schedFrom = function (ev, divs, slots, best, renumber) {
  const ms = os(ev, divs, slots, best, renumber);
  const p = ms.filter(m => m.stage === 'pool');
  window.__s.push({ ms: ms.map(m => Object.assign({}, m)), poolEnd: Math.max(...p.map(mEnd)), end: Math.max(...ms.map(mEnd)), off: p.filter(m => new Date(m.start).getMinutes() % 60).length, tape: best.tape ? JSON.stringify(Object.assign({}, best.tape, {order: 0})) : 'pools' });
  return ms;
};
window.__dbg = ev => {
  const l = window.__s.slice(-(window.__last || 80));
  const want = l.filter(x => window.__want ? window.__want(x) : x.off === 0).sort((a, b) => a.poolEnd - b.poolEnd || a.end - b.end).slice(0, window.__n || 2);
  const nC = Math.max(...ev.dayCfg.map(c => c.courts));
  return want.map(x => { const ms = x.ms, T = [...new Set(ms.map(m => m.start))].sort((a, b) => a - b);
    const o = objective(ev, ms, 0);
    return 'poolEnd=' + hm(x.poolEnd) + ' end=' + hm(x.end) + ' ' + x.tape + ' v=' + JSON.stringify(o.v) + ' viol=' + JSON.stringify(schedViolations(ev, ms)) + '\n' + T.map(t => hm(t) + ' ' + Array.from({ length: nC }, (_, c) => { const m = ms.find(y => y.start === t && courtNo(y.court) === c + 1);
      return (m ? (m.stage === 'pool' ? 'P' + m.pool.slice(-1) : m.label) + (noRefM(m) ? '!' : '') : '').padEnd(6); }).join('|')).join('\n'); }).join('\n\n');
};
