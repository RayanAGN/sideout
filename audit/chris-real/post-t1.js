/* bench vrs-test1: Women A (category 1) semi-finals moved by hand to 14:30 on courts 3 and 4 (idle 14:30-15:30), the final to 16:40 on court 7 */
const d = ev.divs[1];
const show = tag => { const o = objective(ev, ms); P(tag + ' v=' + JSON.stringify(o.v) + ' [' + OBJ_KEYS.join(',') + '] hardRules=' + JSON.stringify(schedViolations(ev, ms).map(x => x.rule)) + ' noRef=' + o.noRef); };
const po = ms.filter(m => m.div === d.id && m.stage !== 'pool');
po.forEach(m => P('  was ' + m.label + ' ' + tm(m.start) + '-' + tm(mEnd(m)) + ' ' + m.court + ' ref=' + (m.refSpec || m.ref)));
show('BEFORE');
const at2 = hmm => { const x = new Date(po[0].start); x.setHours(+hmm.slice(0, 2), +hmm.slice(3), 0, 0); return x.getTime(); };
const sf = po.filter(m => /^SF/.test(m.label)), f = po.find(m => m.label === 'F');
sf[0].start = at2('14:30'); sf[0].court = 'Court 3'; sf[1].start = at2('14:30'); sf[1].court = 'Court 4'; f.start = at2('16:40'); f.court = 'Court 7';
po.forEach(m => { m.ref = null; m.refSpec = null; delete m.refDouble; delete m.refCoi; });
assignRefs(ev, ms, po, false);
po.forEach(m => P('  now ' + m.label + ' ' + tm(m.start) + '-' + tm(mEnd(m)) + ' ' + m.court + ' ref=' + (m.refSpec || m.ref)));
show('AFTER ');
