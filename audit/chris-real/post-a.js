/* 1218a: one referee duty handed over by hand in the men's pools, from the team that referees 3 matches to the one that referees 1 */
const d = ev.divs[0];
const show = tag => { const o = objective(ev, ms); const n = {}; d.teams.forEach(t => (n[t] = 0)); ms.forEach(m => { if (m.stage === 'pool' && m.ref in n) n[m.ref]++; });
  P(tag + ' v=' + JSON.stringify(o.v) + ' hardRules=' + JSON.stringify(schedViolations(ev, ms).map(x => x.rule)) + ' noRef=' + o.noRef + ' men duties: ' + d.teams.map(t => /(\d+)/.exec(tName(t))[1] + ':' + n[t]).join(' ')); return n; };
P('[' + OBJ_KEYS.join(',') + ']'); const n = show('BEFORE');
const hi = d.teams.find(t => n[t] === 3), lo = d.teams.find(t => n[t] === 1);
P('  most: ' + tName(hi) + ', least: ' + tName(lo));
const busy = (t, m) => ms.some(x => x !== m && overlap(x, m) && [x.home, x.away, x.ref].includes(t));
const cand = ms.filter(m => m.stage === 'pool' && m.ref === hi && !busy(lo, m));
cand.forEach(m => P('  could hand over: ' + tm(m.start) + ' ' + m.court + ' P' + m.pool + ' ' + tName(m.home) + ' v ' + tName(m.away)));
const own = cand.find(m => d.pools.find(p => p.id === m.pool).teams.includes(lo)) || cand[0];
if (own) { own.ref = lo; delete own.refDouble; P('  handed over: ' + tm(own.start) + ' ' + own.court); show('AFTER '); }
