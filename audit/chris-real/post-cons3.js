/* 1218a + consolations: Women B's 2nd consolation semi-final (both teams known when the pools end, 15:15) moved by hand to 15:15 on court 8 (idle 13:45-16:15),
   its consolation final to 17:15 on court 6, beside the final on court 7. */
const D = ev.divs[3];
const show = tag => { const o = objective(ev, ms); P(tag + ' v=' + JSON.stringify(o.v) + ' hardRules=' + JSON.stringify(schedViolations(ev, ms).map(x => x.rule)) + ' noRef=' + o.noRef + ' END=' + tm(Math.max(...ms.map(mEnd)))); };
const po = ms.filter(m => m.div === D.id && m.stage !== 'pool');
const dump = tag => po.slice().sort((x, y) => x.start - y.start || courtNo(x.court) - courtNo(y.court)).forEach(m => P('  ' + tag + ' ' + (m.stage === 'cons' ? 'c' : '') + m.label + ' ' + tm(m.start) + '-' + tm(mEnd(m)) + ' ' + m.court + ' ' + (m.home || m.hs) + ' v ' + (m.away || m.as) + ' ref=' + (m.refSpec || m.ref)));
P('[' + OBJ_KEYS.join(',') + ']'); dump('was'); show('BEFORE');
const day = new Date(ms[0].start); const at2 = s => { const x = new Date(day); x.setHours(+s.slice(0, 2), +s.slice(3), 0, 0); return x.getTime(); };
const csf = po.filter(m => m.stage === 'cons' && /^SF/.test(m.label)).sort((x, y) => x.start - y.start), cf = po.find(m => m.stage === 'cons' && m.label === 'F');
csf[1].start = at2('15:15'); csf[1].court = 'Court 8'; cf.start = at2('17:15'); cf.court = 'Court 6';
po.forEach(m => { m.ref = null; m.refSpec = null; delete m.refDouble; delete m.refCoi; }); assignRefs(ev, ms, po, false);
dump('now'); show('AFTER ');
