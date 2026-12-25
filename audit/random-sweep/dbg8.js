window.__dbg = function (ev) {
  const ms = S.matches.filter(m => m.ev === ev.id), pool = ms.filter(m => m.stage === 'pool');
  const vec = () => JSON.stringify(objective(ev, ms).v || objective(ev, ms));
  const before = vec(), day = new Date(ms[0].start);
  const at = (h, mi) => { const d = new Date(day); d.setHours(h, mi, 0, 0); return d.getTime(); };
  const seq = id => pool.filter(m => m.pool === id).sort((a, b) => a.start - b.start || courtNo(a.court) - courtNo(b.court));
  const A = seq('A'), B = seq('B');
  const put = (m, h, mi, c) => { m.start = at(h, mi); m.court = 'Court ' + c; };
  put(A[0], 9, 0, 1); put(A[1], 10, 0, 1); put(A[2], 10, 0, 2); put(A[3], 11, 15, 1); put(A[4], 11, 15, 2); put(A[5], 12, 15, 1);
  put(B[0], 9, 0, 3); put(B[1], 10, 0, 3); put(B[2], 11, 0, 3); put(B[3], 12, 15, 3); put(B[4], 12, 15, 2); put(B[5], 13, 15, 3);
  ms.forEach(m => { m.ref = null; m.refSpec = null; });
  assignRefs(ev, ms, pool, true); assignRefs(ev, ms, ms.filter(m => m.stage !== 'pool'), false);
  const nm = t => tName(t).replace(/^.*?(\d\d).*$/, '$1');
  return 'kept v=' + before + ' | by hand: viol=' + JSON.stringify(schedViolations(ev, ms)) + ' v=' + vec() + ' noRef=' + ms.filter(noRefM).length + ' pools: ' +
    pool.sort((a, b) => a.start - b.start || courtNo(a.court) - courtNo(b.court)).map(m => hm(m.start) + ' c' + courtNo(m.court) + ' ' + m.pool + ' ' + nm(m.home) + '-' + nm(m.away) + ' ref ' + (m.ref ? nm(m.ref) : 'NONE')).join(' | ');
};
