// usage: node lite.js <name> -- after the real build: the same tournament built lite (what the capacity trial runs), and the trial itself again
const { execFileSync } = require('child_process'), fs = require('fs');
const dir = '/tmp/claude-0/s/044065882602/scratchpad/audit';
const [name] = process.argv.slice(2);
const spec = JSON.parse(fs.readFileSync(dir + '/told-truth/' + name + '.spec.json', 'utf8'));
spec.code = (spec.code || '').replace(/window\.__dbg = [\s\S]*$/, '') + `;window.__dbg = ev => { const end = () => hm(Math.max(...S.matches.filter(m => m.ev === ev.id).map(mEnd)));
 const full = end(), vf = JSON.stringify(ev.report.v);
 buildEvent0(ev, undefined, null, true); const lite = end(), vl = JSON.stringify(ev.report.v);
 buildEvent0(ev, undefined, null, false); const full2 = end();
 const src = capSrc(ev.id), cur = ev.divs.map(d => Math.max(d.max, d.teams.length)); let probe = '?';
 try { const keep = S.matches.slice(); const r = capProbe(src.mk, cur, false, ev.divs.map(d => d.minMode)); probe = r ? hm(r.end) + ' early=' + (r.early ? hm(r.early) : 0) + ' over=' + r.over / 60000 : 'null'; } catch (e) { probe = 'threw ' + e.message; }
 return 'full=' + full + ' v=' + vf + '\\nlite(real teams)=' + lite + ' v=' + vl + '\\nfull again=' + full2 + '\\ncapProbe(now, same ways)=' + probe; }`;
fs.writeFileSync(dir + '/told-truth/' + name + '.lite.json', JSON.stringify(spec));
const out = execFileSync('node', [dir + '/gen.js', '@' + dir + '/told-truth/' + name + '.lite.json'], { env: Object.assign({}, process.env, { TZ: 'America/Toronto' }), timeout: 170000, encoding: 'utf8', maxBuffer: 1 << 26 });
console.log(out.split('\n').filter(l => /^FORECAST|^END/.test(l)).join('\n') + '\n' + out.slice(out.indexOf('DEBUG')));
