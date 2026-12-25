// "code" for gen.js: after the build, print the grid of the schedule the quick (trial) search keeps, and both vectors
module.exports = `window.__dbg = ev => { const L = []; const r0 = JSON.stringify(ev.report.v) + ' alts=' + JSON.stringify((ev.report.alts||[]).map(a => [a.kind, a.m && hm(a.m.end)]));
  simulate({}, () => { buildEvent0(ev, undefined, null, true); const ms = S.matches.filter(m => m.ev === ev.id).sort((a, b) => a.start - b.start || courtNo(a.court) - courtNo(b.court));
    L.push('LITE v=' + JSON.stringify(ev.report.v) + ' layout=' + ev.report.layout + ' end=' + hm(Math.max(...ms.map(mEnd))) + ' broken=' + schedViolations(ev, ms).length + ' noRef=' + ms.filter(noRefM).length);
    const nC = Math.max(...ev.dayCfg.map(c => c.courts)); [...new Set(ms.map(m => m.start))].sort((a, b) => a - b).forEach(t => L.push(hm(t) + ' ' + Array.from({ length: nC }, (_, c) => { const m = ms.find(x => x.start === t && courtNo(x.court) === c + 1);
      return (m ? (m.stage === 'pool' ? 'P' + m.pool + (m.swiss ? 's' + m.swiss : '') : m.label) + (noRefM(m) ? '!' : '') : '').padEnd(8); }).join('|'))); });
  return 'FULL v=' + r0 + '\\n' + L.join('\\n'); };`;
