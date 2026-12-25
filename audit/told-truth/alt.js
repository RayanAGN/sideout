// usage: node alt.js <name> [altIndex]  -- rebuilds <name>.spec.json, then picks the option and prints its grid and vector
const { execFileSync } = require('child_process'), fs = require('fs');
const dir = '/tmp/claude-0/s/044065882602/scratchpad/audit';
const [name, idx = '0'] = process.argv.slice(2);
const spec = JSON.parse(fs.readFileSync(dir + '/told-truth/' + name + '.spec.json', 'utf8'));
spec.code = (spec.code || '').replace(/window\.__dbg = [\s\S]*$/, '') + `;window.__dbg = ev => { const r0 = ev.report, a = r0.alts[${idx}]; const v0 = r0.v, m0 = r0.me; buildEvent0(ev, r0.base, a.sig);
 const ms = S.matches.filter(m => m.ev === ev.id).sort((x, y) => x.start - y.start || courtNo(x.court) - courtNo(y.court)); const L='ABCDEFGH';
 const nC = Math.max(...ev.dayCfg.map(c => c.courts)), T = [...new Set(ms.map(m => m.start))].sort((a, b) => a - b);
 const lab = m => L[ev.divs.findIndex(d => d.id === m.div)] + ':' + (m.stage === 'pool' ? 'P' + m.pool : m.label) + (noRefM(m) ? '!' : '');
 const tm = t => (dayIndex(ev,t)>0?'d'+(dayIndex(ev,t)+1)+' ':'')+hm(t);
 return 'KEYS ' + OBJ_KEYS.join(',') + '\\nKEPT v=' + JSON.stringify(v0) + ' me=' + JSON.stringify(m0) + '\\nALT[${idx}] kind=' + a.kind + ' v=' + JSON.stringify(ev.report.v) + ' me=' + JSON.stringify(ev.report.me) + ' objCmp(kept,alt)=' + objCmp(v0, ev.report.v) + '\\n' +
 T.map(t => tm(t).padStart(9) + ' ' + Array.from({ length: nC }, (_, c) => { const m = ms.find(x => x.start === t && courtNo(x.court) === c + 1), busy = ms.some(x => courtNo(x.court) === c + 1 && x.start < t && mEnd(x) > t); return (m ? lab(m) : busy ? '..' : '').padEnd(8); }).join('|')).join('\\n') + '\\nviol=' + JSON.stringify(schedViolations(ev, ms)) + ' noRef=' + ms.filter(noRefM).length; }`;
fs.writeFileSync(dir + '/told-truth/' + name + '.alt.json', JSON.stringify(spec));
const out = execFileSync('node', [dir + '/gen.js', '@' + dir + '/told-truth/' + name + '.alt.json'], { env: Object.assign({}, process.env, { TZ: 'America/Toronto' }), timeout: 170000, encoding: 'utf8', maxBuffer: 1 << 26 });
console.log(out.slice(out.indexOf('DEBUG')));
