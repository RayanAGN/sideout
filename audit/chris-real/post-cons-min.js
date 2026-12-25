/* 10 teams, 6 to the main bracket, 4 to the consolation, 3 courts: the consolation semi-finals moved by hand to 13:45 and 14:45 on court 3, the consolation final to 15:45 on court 1 */
const D = ev.divs[0];
const show = tag => { const o = objective(ev, ms); P(tag + ' v=' + JSON.stringify(o.v) + ' hardRules=' + JSON.stringify(schedViolations(ev, ms).map(x => x.rule)) + ' noRef=' + o.noRef + ' END=' + tm(Math.max(...ms.map(mEnd)))); };
const po = ms.filter(m => m.div === D.id && m.stage !== 'pool');
const dump = tag => po.slice().sort((x, y) => x.start - y.start || courtNo(x.court) - courtNo(y.court)).forEach(m => P('  ' + tag + ' ' + (m.stage === 'cons' ? 'c' : '') + m.label + ' ' + tm(m.start) + '-' + tm(mEnd(m)) + ' ' + m.court + ' ' + (m.home || m.hs) + ' v ' + (m.away || m.as) + ' ref=' + (m.refSpec || m.ref)));
P('[' + OBJ_KEYS.join(',') + ']'); show('BEFORE');
const day = new Date(ms[0].start); const at2 = s => { const x = new Date(day); x.setHours(+s.slice(0, 2), +s.slice(3), 0, 0); return x.getTime(); };
const csf = po.filter(m => m.stage === 'cons' && /^SF/.test(m.label)).sort((x, y) => x.start - y.start), cf = po.find(m => m.stage === 'cons' && m.label === 'F');
csf[0].start = at2('13:45'); csf[0].court = 'Court 3'; csf[1].start = at2('14:45'); csf[1].court = 'Court 3'; cf.start = at2('15:45'); cf.court = 'Court 1';
po.forEach(m => { m.ref = null; m.refSpec = null; delete m.refDouble; delete m.refCoi; }); assignRefs(ev, ms, po, false);
dump('now'); show('AFTER ');
