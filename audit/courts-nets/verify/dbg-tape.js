const oc = window.completeLayout; window.__c = [];
window.completeLayout = function (ev, divs, slots, full, r) {
  const n = full.length; oc(ev, divs, slots, full, r);
  if (full.length > n) { const t = r.tape ? Object.assign({}, r.tape) : null; if (t && t.pref) t.pref = Object.values(t.pref).map(x => x.join('')).join('/'); if (t) t.order = t.order.join('');
    window.__c.push({ i: n, tape: t ? JSON.stringify(t) : 'pools', v: full[n].v, rows: new Set(r.placed.map(p => p.s)).size }); }
};
window.__dbg = ev => 'candidates (' + window.__c.length + ')\n' + window.__c.map(c => String(c.i).padStart(3) + ' rows=' + c.rows + ' v=' + JSON.stringify(c.v) + ' ' + c.tape).join('\n');
