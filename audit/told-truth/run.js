// usage: node run.js <name> '<spec json>' [flags]  -- adds the page texts (French) the organizer reads
const { execFileSync } = require('child_process'), fs = require('fs');
const [name, raw, ...flags] = process.argv.slice(2);
const spec = JSON.parse(raw);
const dbg = `window.__dbg = ev => { LANG='fr'; S.lang='fr'; ui.op='schedule';
  const strip = h => String(h).replace(/<summary>/g,' [fold] ').replace(/<\\/(div|p|h3|h2|span|button|summary|details|b)>/g,' | ').replace(/<[^>]+>/g,' ').replace(/&nbsp;/g,' ').replace(/(\\s*\\|\\s*)+/g,' | ').replace(/\\s+/g,' ');
  let out=''; try { out += 'STRIP: ' + strip(capStrip(ev)); } catch(e){ out += 'strip threw '+e.message; }
  try { const h = pSchedule(ev); const i = h.indexOf('data-act="schedView"'); out += '\\nPAGE: ' + strip(i>0? h.slice(0,i): h); } catch(e){ out += '\\npage threw '+e.message; }
  LANG='en'; S.lang='en'; return out; };`;
spec.code = (spec.code ? spec.code + ';' : '') + dbg;
const dir = '/tmp/claude-0/s/044065882602/scratchpad/audit';
fs.writeFileSync(dir + '/told-truth/' + name + '.spec.json', JSON.stringify(spec));
let out;
try { out = execFileSync('node', [dir + '/gen.js', '@' + dir + '/told-truth/' + name + '.spec.json', ...flags], { env: Object.assign({}, process.env, { TZ: 'America/Toronto' }), timeout: 170000, encoding: 'utf8', maxBuffer: 1 << 26 }); }
catch (e) { out = 'FAILED ' + e.message + (e.stdout || ''); }
out = out.replace(/PREF\/NET: prefOut=(\[.*\]) netOff=/, (_, j) => { try { return 'PREF/NET: prefOut=' + JSON.stringify(JSON.parse(j).map(x => ({ cat: x.d.name, n: x.n, courts: x.courts.map(c => c + 1) }))) + ' netOff='; } catch (e) { return _; } });
fs.writeFileSync(dir + '/told-truth/' + name + '.out', out);
console.log(out);
