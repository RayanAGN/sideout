/* 1218b: Women A (category index 2) replayed by hand: the pool of 5 on court 9 in Chris's order (1-2 last), the pool of 6 on court 10 in Chris's order,
   the last two matches of the 6 together at 16:00 on courts 9 and 10. Everything else untouched. */
const d = ev.divs[2], A = d.pools[0], B = d.pools[1];
const pm = ms.filter(m => m.div === d.id && m.stage === 'pool');
const show = tag => { const o = objective(ev, ms); const viol = schedViolations(ev, ms);
  P(tag + ' v=' + JSON.stringify(o.v) + ' [' + OBJ_KEYS.join(',') + '] hardRules=' + JSON.stringify(viol.map(x => x.rule)) + ' breaks=' + o.breaks + ' teamChg=' + o.teamChg + ' noRef=' + o.noRef +
    ' womenA poolsEnd=' + tm(Math.max(...pm.map(mEnd)))); return o; };
show('BEFORE');
const slots = [...new Set(pm.map(m => m.start))].sort((a, b) => a - b);
P('slots ' + slots.map(tm).join(' '));
const cOf = n => ms.find(m => courtNo(m.court) === n).court;
const find = (p, a, b) => pm.find(m => m.pool === p.id && [m.home, m.away].includes(p.teams[a - 1]) && [m.home, m.away].includes(p.teams[b - 1]));
const SA = [[2,5],[1,4],[3,5],[2,4],[1,3],[4,5],[2,3],[1,5],[3,4],[1,2]];
const SB = [[1,2],[6,3],[3,4],[2,5],[6,5],[1,4],[1,3],[6,2],[2,3],[4,5],[1,5],[4,6]];
const s11 = slots.length >= 11 ? slots : slots.concat([]);
SA.forEach(([a, b], i) => { const m = find(A, a, b); m.start = slots[0] + i * 45 * 60000; m.court = cOf(9); });
SB.forEach(([a, b], i) => { const m = find(B, a, b); m.start = slots[0] + Math.min(i, 10) * 45 * 60000; m.court = i === 10 ? cOf(9) : cOf(10); });
pm.forEach(m => { m.ref = null; m.refSpec = null; delete m.refDouble; });
numberRounds(pm.slice());
assignRefs(ev, ms, pm, true);
ms.sort((a, b) => a.start - b.start || courtNo(a.court) - courtNo(b.court));
show('AFTER ');
pm.sort((a, b) => a.start - b.start || courtNo(a.court) - courtNo(b.court)).forEach(m => P('  ' + tm(m.start) + ' c' + courtNo(m.court) + ' P' + m.pool + ' ' + tName(m.home) + ' v ' + tName(m.away) + ' ref=' + (m.ref ? tName(m.ref) : 'NONE')));
