/* spec.code: prints the whole schedule of the best candidate of the LAST build whose pool matches all start on the hour */
const oc = window.completeLayout;
window.__ob = null;
window.completeLayout = function (ev, divs, slots, full, r) {
  const n = full.length; oc(ev, divs, slots, full, r);
  if (full.length === n) return;
  const ms = schedFrom(ev, divs, slots, r);
  if (ms.some(m => m.stage === 'pool' && new Date(m.start).getMinutes())) return;
  if (!window.__ob || objCmp(full[n].v, window.__ob.v) < 0) window.__ob = { v: full[n].v, i: n, ms: ms.map(m => ({ t: m.start, e: mEnd(m), c: courtNo(m.court), d: divs.findIndex(d => d.id === m.div), st: m.stage, p: m.pool, l: m.label })) };
};
const ob = window.buildEvent0; window.buildEvent0 = function (...a) { window.__ob = null; return ob(...a); };
window.__dbg = ev => { const o = window.__ob; if (!o) return 'no on-beat candidate'; const T = [...new Set(o.ms.map(m => m.t))].sort((a, b) => a - b), nC = Math.max(...o.ms.map(m => m.c));
  return 'best on-beat candidate #' + o.i + ' v=' + JSON.stringify(o.v) + '\n' + T.map(t => hm(t).padStart(7) + ' ' + Array.from({ length: nC }, (_, c) => { const m = o.ms.find(x => x.t === t && x.c === c + 1);
    return (m ? 'ABCDEF'[m.d] + ':' + (m.st === 'pool' ? 'P' + m.p : (m.st === 'cons' ? 'c' : '') + m.l) : o.ms.some(x => x.c === c + 1 && x.t < t && x.e > t) ? '..' : '').padEnd(7); }).join('|')).join('\n'); };
