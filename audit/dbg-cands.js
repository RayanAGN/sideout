/* spec.code: lists every schedule completed by the build: the pool grid's rows before retime, the pools' end after, the vector */
const oc = window.completeLayout, or = window.retimePools;
window.__c = [];
let pre = null;
window.retimePools = function (ev, divs, ms) {
  const p = ms.filter(m => m.stage === 'pool');
  pre = { rows: new Set(p.map(m => m.start)).size, courts: new Set(p.map(m => m.court)).size, gridEnd: Math.max(...p.map(m => m.start)) };
  const r = or(ev, divs, ms);
  pre.poolEnd = Math.max(...p.map(mEnd)); pre.off = p.filter(m => new Date(m.start).getMinutes() % 60).length;
  return r;
};
window.completeLayout = function (ev, divs, slots, full, r) {
  const n = full.length; oc(ev, divs, slots, full, r);
  if (full.length > n) window.__c.push({ i: n, kind: r.tape ? 'tape T' + r.tape.T + (r.tape.back ? ' back' : '') + (r.tape.regroup ? ' regroup' : '') + (r.tape.tight ? ' tight' : '') : 'pools', ...pre, v: full[n].v, m: full[n].m });
};
window.__dbg = ev => 'candidates (' + window.__c.length + ')\n' + window.__c.map(c => String(c.i).padStart(3) + ' ' + c.kind.padEnd(16) + ' rows=' + c.rows + ' courts=' + c.courts + ' gridLast=' + hm(c.gridEnd) + ' poolEnd=' + hm(c.poolEnd) +
  ' offBeat=' + c.off + ' end=' + hm(c.m.end) + ' v=' + JSON.stringify(c.v)).join('\n');
