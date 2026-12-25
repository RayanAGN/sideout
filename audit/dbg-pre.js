/* spec.code: keeps the pool grid of the last schedule completed, as it was before retimePools moved it */
const o = window.retimePools;
window.retimePools = function (ev, divs, ms) {
  window.__pre = ms.filter(m => m.stage === 'pool').map(m => ({ s: m.start, c: courtNo(m.court), d: ev.divs.findIndex(x => x.id === m.div), p: m.pool }));
  return o(ev, divs, ms);
};
window.__dbg = ev => {
  const pre = window.__pre || [], T = [...new Set(pre.map(x => x.s))].sort((a, b) => a - b), nC = Math.max(...pre.map(x => x.c));
  return 'pool grid BEFORE retime\n' + T.map(t => hm(t).padStart(9) + ' ' + Array.from({ length: nC }, (_, c) => { const m = pre.find(x => x.s === t && x.c === c + 1); return (m ? 'ABCDEF'[m.d] + ':P' + m.p : '').padEnd(7); }).join('|')).join('\n');
};
