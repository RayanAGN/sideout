/* the schedules completed by the real build only (buildEvent): a line each, and the grid of the best on-grid ones */
const os = window.schedFrom, ob = window.buildEvent; window.__s = [];
window.buildEvent = function (ev, a, b) { window.__s = []; window.__real = true; return ob(ev, a, b); };
window.schedFrom = function (ev, divs, slots, best, renumber) {
  const ms = os(ev, divs, slots, best, renumber);
  const p = ms.filter(m => m.stage === 'pool');
  window.__s.push({ ms: ms.map(m => Object.assign({}, m)), rows: new Set(best.placed.map(x => x.s)).size, poolEnd: Math.max(...p.map(mEnd)), end: Math.max(...ms.map(mEnd)), off: p.filter(m => new Date(m.start).getMinutes() % 60).length,
    tape: best.tape ? 'T' + best.tape.T + Object.keys(best.tape).filter(k => best.tape[k] === true).join(',') : 'pools' });
  return ms;
};
window.__dbg = ev => {
  const l = window.__s; const nC = Math.max(...ev.dayCfg.map(c => c.courts));
  const sum = {}; l.forEach(x => { const o = objective(ev, x.ms, 0); x.v = o.v; const k = 'gridRows=' + x.rows + ' poolEnd=' + hm(x.poolEnd) + ' end=' + hm(x.end) + ' offBeat=' + (x.off ? 'yes' : 'no') + ' hard=' + o.v[0] + ' noRef=' + o.noRef; sum[k] = (sum[k] || 0) + 1; });
  const want = l.filter(x => x.off === 0 && x.v[0] === 0).sort((a, b) => objCmp(a.v, b.v)).slice(0, window.__n || 1);
  return l.length + ' schedules completed\n' + Object.keys(sum).sort().map(k => sum[k] + ' x ' + k).join('\n') + '\nbest on-grid:\n' + want.map(x => { const ms = x.ms, T = [...new Set(ms.map(m => m.start))].sort((a, b) => a - b);
    return 'poolEnd=' + hm(x.poolEnd) + ' end=' + hm(x.end) + ' ' + x.tape + ' v=' + JSON.stringify(x.v) + '\n' + T.map(t => hm(t) + ' ' + Array.from({ length: nC }, (_, c) => { const m = ms.find(y => y.start === t && courtNo(y.court) === c + 1);
      return (m ? (m.stage === 'pool' ? 'P' + m.pool.slice(-1) : m.label) + (noRefM(m) ? '!' : '') : '').padEnd(6); }).join('|')).join('\n'); }).join('\n\n');
};
