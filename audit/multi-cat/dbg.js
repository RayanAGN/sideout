window.__dbg = ev => JSON.stringify((ev.report.alts||[]).map(a=>({k:a.kind,end:hm(a.m.end),late:a.m.late,strays:a.m.strays,ch:a.m.changes,noRef:a.m.noRef,poolChg:a.m.poolChg})))
