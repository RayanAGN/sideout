/* prints the grid of the candidates whose (tape JSON) matches window.__want (a regex source), in the last build */
const oc = window.completeLayout, os = window.schedFrom; window.__g = []; let last = null;
window.schedFrom = function (...a) { const ms = os(...a); last = ms; return ms; };
window.completeLayout = function (ev, divs, slots, full, r) {
  const n = full.length; if (n === 0) window.__g = []; oc(ev, divs, slots, full, r);
  if (full.length > n) { const t = r.tape ? Object.assign({}, r.tape) : null; if (t && t.pref) t.pref = Object.values(t.pref).map(x => x.join('')).join('/'); if (t) t.order = t.order.join('');
    const tj = t ? JSON.stringify(t) : 'pools';
    if (new RegExp(window.__want).test(tj + ' v=' + JSON.stringify(full[n].v))) window.__g.push({ i: n, tj, v: full[n].v, ms: last.map(m => ({ s: m.start, e: mEnd(m), c: courtNo(m.court), d: ev.divs.findIndex(d => d.id === m.div), st: m.stage, p: m.pool, l: m.label, nr: noRefM(m) })) }); }
};
window.__dbg = ev => window.__g.map(g => { const T = [...new Set(g.ms.map(m => m.s))].sort((a, b) => a - b), nC = Math.max(...g.ms.map(m => m.c));
  return '\nCAND ' + g.i + ' v=' + JSON.stringify(g.v) + ' ' + g.tj + '\n' + T.map(t => hm(t).padStart(7) + ' ' + Array.from({ length: nC }, (_, c) => { const m = g.ms.find(x => x.s === t && x.c === c + 1), busy = g.ms.some(x => x.c === c + 1 && x.s < t && x.e > t);
    return (m ? 'AB'[m.d] + ':' + (m.st === 'pool' ? 'P' + m.p : m.l) + (m.nr ? '!' : '') : busy ? '..' : '').padEnd(8); }).join('|')).join('\n'); }).join('\n');
