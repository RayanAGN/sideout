/* spec.code: prints the pool grid (before retime) of every tightened candidate of the LAST build */
const oc = window.completeLayout;
window.__t = [];
window.completeLayout = function (ev, divs, slots, full, r) {
  if (r.tape && r.tape.tight) window.__t.push(r.placed.map(x => ({ s: x.s, c: x.c, d: divs.findIndex(d => d.id === x.div), p: x.pool, si: x.si })));
  return oc(ev, divs, slots, full, r);
};
const ob = window.buildEvent0; window.buildEvent0 = function (...a) { window.__t = []; return ob(...a); };
window.__dbg = ev => window.__t.map((pl, k) => { const R = Math.max(...pl.map(x => x.s)) + 1, nC = Math.max(...pl.map(x => x.c)) + 1;
  return 'tight ' + k + '\n' + Array.from({ length: R }, (_, s) => String(s).padStart(3) + ' ' + Array.from({ length: nC }, (_, c) => { const m = pl.find(x => x.s === s && x.c === c); return (m ? 'ABCDEF'[m.d] + m.p + (m.si ?? '') : '').padEnd(5); }).join('|')).join('\n'); }).join('\n');
