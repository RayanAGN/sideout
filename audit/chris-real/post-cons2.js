/* 1218a + consolations. Stage 1: Women A's 2nd quarter-final on its idle court 1 at 13:45, the rest of its bracket an hour earlier; the men's consolation QF to idle court 8.
   Stage 2: the men's consolation semi-finals at 16:45 on courts 1-2 (free then), their final at 17:45. */
const A = ev.divs[0], B = ev.divs[1];
const show = tag => { const o = objective(ev, ms); P(tag + ' v=' + JSON.stringify(o.v) + ' hardRules=' + JSON.stringify(schedViolations(ev, ms).map(x => x.rule)) + ' noRef=' + o.noRef + ' END=' + tm(Math.max(...ms.map(mEnd)))); };
const po = d => ms.filter(m => m.div === d.id && m.stage !== 'pool');
const dump = (tag, l) => l.slice().sort((x, y) => x.start - y.start).forEach(m => P('  ' + tag + ' ' + (m.stage === 'cons' ? 'c' : '') + m.label + ' ' + tm(m.start) + '-' + tm(mEnd(m)) + ' ' + m.court + ' ' + (m.home || m.hs) + ' v ' + (m.away || m.as) + ' ref=' + (m.refSpec || m.ref)));
P('[' + OBJ_KEYS.join(',') + ']'); dump('was B', po(B)); show('BEFORE ');
const day = new Date(ms[0].start); const at2 = s => { const x = new Date(day); x.setHours(+s.slice(0, 2), +s.slice(3), 0, 0); return x.getTime(); };
const put = (m, t, c) => { m.start = at2(t); m.court = 'Court ' + c; };
const b = po(B), g = (st, re) => b.filter(m => m.stage === st && re.test(m.label)).sort((x, y) => x.start - y.start || courtNo(x.court) - courtNo(y.court));
const [q1, q2] = g('main', /^QF/), [s1, s2] = g('main', /^SF/), [f] = g('main', /^F$/), [cf] = g('cons', /^F$/);
put(q2, '13:45', 1); put(s1, '14:45', 1); put(s2, '14:45', 2); put(f, '15:45', 2); put(cf, '15:45', 1);
const a = po(A), acq = a.find(m => m.stage === 'cons' && /^QF/.test(m.label)); put(acq, '14:30', 8);
const redo = l => { l.forEach(m => { m.ref = null; m.refSpec = null; delete m.refDouble; delete m.refCoi; }); assignRefs(ev, ms, l, false); };
redo(b.concat(a));
dump('now B', po(B)); show('STAGE 1');
const asf = a.filter(m => m.stage === 'cons' && /^SF/.test(m.label)), acf = a.find(m => m.stage === 'cons' && m.label === 'F');
put(asf[0], '16:45', 1); put(asf[1], '16:45', 2); put(acf, '17:45', 1);
redo(a);
dump('now A', a.filter(m => m.stage === 'cons' || m.label === 'F')); show('STAGE 2');
