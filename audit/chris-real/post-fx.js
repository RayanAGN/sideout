/* bench fx-big-10-courts: at 17:25 the Coed semi-final of court 6 and the Women A semi-final of court 10 swap courts, so the two Women A semi-finals are side by side (6-7) */
const W = ev.divs[1], C = ev.divs[2];
const show = tag => { const o = objective(ev, ms); P(tag + ' v=' + JSON.stringify(o.v) + ' hardRules=' + JSON.stringify(schedViolations(ev, ms).map(x => x.rule)) + ' noRef=' + o.noRef + ' END=' + tm(Math.max(...ms.map(mEnd)))); };
P('[' + OBJ_KEYS.join(',') + ']'); show('BEFORE');
const sf = d => ms.filter(m => m.div === d.id && m.stage === 'main' && /^SF/.test(m.label));
const w10 = sf(W).find(m => m.court === 'Court 10'), c6 = sf(C).find(m => m.court === 'Court 6');
w10.court = 'Court 6'; c6.court = 'Court 10';
const redo = sf(W).concat(sf(C)); redo.forEach(m => { m.ref = null; m.refSpec = null; delete m.refDouble; delete m.refCoi; }); assignRefs(ev, ms, redo, false);
redo.forEach(m => P('  ' + tm(m.start) + ' ' + m.court + ' ' + (ev.divs.indexOf(ev.divs.find(d => d.id === m.div))) + ':' + m.label + ' ref=' + (m.refSpec || m.ref || 'NONE')));
show('AFTER ');
