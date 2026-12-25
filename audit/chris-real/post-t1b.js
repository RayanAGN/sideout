/* bench vrs-test1: the 15-minute late start on court 2 (11:45) removed by hand. Pools C and D of the men keep Chris's order (1-2, 3-4, 2-3); six matches re-timed
   on the same courts, then every men's playoff match 15 minutes earlier. */
const d = ev.divs[0];
const show = tag => { const o = objective(ev, ms); P(tag + ' v=' + JSON.stringify(o.v) + ' hardRules=' + JSON.stringify(schedViolations(ev, ms).map(x => x.rule)) + ' noRef=' + o.noRef + ' END=' + tm(Math.max(...ms.map(mEnd)))); };
P('[' + OBJ_KEYS.join(',') + ']'); show('BEFORE');
const day = new Date(ms[0].start); const at2 = s => { const x = new Date(day); x.setHours(+s.slice(0, 2), +s.slice(3), 0, 0); return x.getTime(); };
const nm = t => +/(\d+)/.exec(tName(t))[1];
const pm = ms.filter(m => m.div === d.id && m.stage === 'pool');
const find = (a, b) => pm.find(m => [nm(m.home), nm(m.away)].sort((x, y) => x - y).join() === [a, b].sort((x, y) => x - y).join());
const put = (a, b, t, c) => { const m = find(a, b); m.start = at2(t); m.court = 'Court ' + c; return m; };
const moved = [put(4, 7, '11:30', 2), put(3, 8, '12:15', 2), put(14, 17, '13:00', 2), put(13, 18, '13:45', 2), put(7, 14, '13:45', 10), put(8, 13, '14:30', 2)];
moved.forEach(m => { m.ref = null; }); assignRefs(ev, ms, moved, false);
const po = ms.filter(m => m.div === d.id && m.stage !== 'pool'); po.forEach(m => { m.start -= 15 * 60000; });
po.forEach(m => { m.ref = null; m.refSpec = null; delete m.refDouble; delete m.refCoi; }); assignRefs(ev, ms, po, false);
pm.filter(m => ['C', 'D'].includes(m.pool)).sort((x, y) => x.start - y.start).forEach(m => P('  ' + tm(m.start) + ' ' + m.court + ' P' + m.pool + ' ' + tName(m.home) + ' v ' + tName(m.away) + ' ref=' + (m.ref ? tName(m.ref) : 'NONE')));
P('  men pools end ' + tm(Math.max(...pm.map(mEnd))) + ', men final ' + tm(po.find(m => m.label === 'F').start));
show('AFTER ');
