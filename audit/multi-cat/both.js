window.__dbg = ev => { const ms = S.matches.filter(m=>m.ev===ev.id); const n = Math.max(...ev.dayCfg.map(c=>c.courts));
const ms2 = ms.map(m => Object.assign({}, m, {court: courtName(n - courtNo(m.court))}));
const a = objective(ev, ms), b = objective(ev, ms2);
return 'alts=' + JSON.stringify((ev.report.alts||[]).map(a=>({k:a.kind,end:hm(a.m.end),late:a.m.late,strays:a.m.strays,ch:a.m.changes,noRef:a.m.noRef,poolChg:a.m.poolChg}))) + ' pureMirror cmp=' + objCmp(b.v, a.v) + ' hard=' + schedViolations(ev, ms2).length; };
