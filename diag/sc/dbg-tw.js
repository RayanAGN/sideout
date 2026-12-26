(function(){
/* logs every call of tighten and regroup: the layout it was given, what it returns; and the full candidates list */
const ot = window.tighten, og = window.regroup, oc = window.completeLayout;
window.__tw = [];
const rows = r => new Set(r.placed.map(x => x.s)).size + 'r/' + (Math.max(...r.placed.map(x => x.s)) + 1);
const kind = r => r.tape ? 'tape T' + r.tape.T + (r.tape.soft ? ' soft' : '') + (r.tape.regroup ? ' regroup' : '') + (r.tape.tight ? ' tight' : '') : 'pools' + (r.tight ? ' tight' : '');
window.tighten = function (ev, divs, slots, r) { const g = ot(ev, divs, slots, r); window.__tw.push('tighten(' + kind(r) + ' ' + rows(r) + ') -> ' + (g ? rows(g) : 'null')); return g; };
window.regroup = function (ev, divs, slots, r) { const g = og(ev, divs, slots, r); window.__tw.push('regroup(' + kind(r) + ' ' + rows(r) + ') -> ' + (g ? rows(g) : 'null')); return g; };
window.completeLayout = function (ev, divs, slots, full, r) { const n = full.length; oc(ev, divs, slots, full, r); if (full.length > n) window.__tw.push('  #' + n + ' ' + kind(r) + ' ' + rows(r) + ' end=' + hm(full[n].m.end) + ' v=' + JSON.stringify(full[n].v)); };
const ob = window.buildEvent0; window.buildEvent0 = function (...a) { window.__tw = []; return ob(...a); };
window.__dbg = ev => window.__tw.filter(s => !s.startsWith('  #') || window.__all).join('\n');
})();
