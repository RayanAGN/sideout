// prints a "code" string for gen.js: after the build, rebuild with other draws and with the lite search, print each end
module.exports = `window.__dbg = ev => { const out = []; const endOf = () => { const ms = S.matches.filter(m => m.ev === ev.id); return hm(Math.max(...ms.map(mEnd))); };
  for (const lite of [false, true]) for (const s of [undefined, 1, 2, 3, 4, 5, 6, 7, 8]) { out.push((lite ? 'lite' : 'full') + ' seed ' + s + ': ' + simulate({}, () => { buildEvent0(ev, s, null, lite); return endOf(); })); }
  return out.join(' | '); };`;
