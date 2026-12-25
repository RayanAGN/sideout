#!/usr/bin/env node
/* hand.js <spec.json> <hand.json> : builds the spec with gen.js, then (in the page, through gen.js's __dbg hook) re-times the
   pool matches as hand.json says, places the playoffs again and names the referees with the app's own functions, and prints
   the hard rules and the judge's vector of both. hand.json: { "<cat index>": [["HH:MM", court, seedA, seedB], ...] } */
const fs = require('fs'), cp = require('child_process');
const spec = JSON.parse(fs.readFileSync(process.argv[2], 'utf8')), hand = JSON.parse(fs.readFileSync(process.argv[3], 'utf8'));
const dbg = function (ev) {
  const HAND = __HAND__;
  const ms0 = S.matches.filter(m => m.ev === ev.id);
  const vec = ms => { const o = objective(ev, ms); return OBJ_KEYS.map(k => k + '=' + (Math.round((o[k] || 0) * 100) / 100)).join(' '); };
  const out = ['GENERATED  ' + vec(ms0)];
  const day0 = dayTs(ev, 0);
  const POOL = HAND.pool || (HAND.po ? {} : HAND), PO = HAND.po || [];
  Object.keys(POOL).forEach(ci => {
    const d = ev.divs[+ci], left = ms0.filter(m => m.div === d.id && m.stage === 'pool');
    POOL[ci].forEach(([hm, c, a, b]) => {
      const A = d.teams[a - 1], B = d.teams[b - 1];
      const m = left.find(x => (x.home === A && x.away === B) || (x.home === B && x.away === A));
      if (!m) { out.push('NO SUCH PAIR ' + a + '-' + b); return; }
      left.splice(left.indexOf(m), 1);
      const [h, mi] = hm.split(':').map(Number);
      m.start = day0 + (h * 60 + mi) * 60000; m.court = courtName(c - 1); m.ref = null; m.refSpec = null; m.refDouble = false;
    });
    if (left.length) out.push('PAIRS NOT IN THE HAND TABLE: ' + left.length);
  });
  let ms;
  if (Object.keys(POOL).length) {
    S.matches.filter(m => m.ev === ev.id && m.stage === 'pool').forEach(m => { m.ref = null; m.refSpec = null; });
    rebuildPlayoffs(ev);
    ms = S.matches.filter(m => m.ev === ev.id);
    assignRefs(ev, ms, ms.filter(m => m.stage === 'pool' && !m.ref), true);
  }
  PO.forEach(([ci, stage, label, t, c]) => {
    const d = ev.divs[ci], m = S.matches.find(x => x.ev === ev.id && x.div === d.id && x.stage === stage && x.label === label);
    if (!m) { out.push('NO SUCH PLAYOFF MATCH ' + label); return; }
    const [h, mi] = t.split(':').map(Number);
    m.start = day0 + (h * 60 + mi) * 60000; m.court = courtName(c - 1); m.ref = null; m.refSpec = null;
  });
  if (PO.length) fillMissingRefs(ev);
  ms = S.matches.filter(m => m.ev === ev.id).sort((a, b) => a.start - b.start || courtNo(a.court) - courtNo(b.court));
  out.push('HAND       ' + vec(ms));
  out.push('HAND hard rules: ' + JSON.stringify(schedViolations(ev, ms).slice(0, 8)));
  const L = 'ABCDEFGH', nC = Math.max(...ev.dayCfg.map(c => c.courts)), T = [...new Set(ms.map(m => m.start))].sort((a, b) => a - b);
  const lab = m => L[ev.divs.findIndex(d => d.id === m.div)] + ':' + (m.stage === 'pool' ? 'P' + m.pool : (m.stage === 'cons' ? 'c' : '') + m.label) + (noRefM(m) ? '!' : '');
  T.forEach(t => out.push(hm(t).padStart(7) + ' ' + Array.from({ length: nC }, (_, c) => { const m = ms.find(x => x.start === t && courtNo(x.court) === c + 1);
    return (m ? lab(m) : ms.some(x => courtNo(x.court) === c + 1 && x.start < t && mEnd(x) > t) ? '..' : '').padEnd(9); }).join('|')));
  ms.filter(m => m.stage === 'pool').forEach(m => out.push('  ' + hm(m.start) + ' c' + courtNo(m.court) + ' ' + tName(m.home) + ' v ' + tName(m.away) + ' ref=' + (m.ref ? tName(m.ref) : 'NONE')));
  out.push('HAND end ' + hm(Math.max(...ms.map(mEnd))) + ' noRef=' + ms.filter(noRefM).length);
  return '\n' + out.join('\n');
};
spec.code = (spec.code || '') + ';window.__dbg = ' + dbg.toString().replace('__HAND__', JSON.stringify(hand)) + ';';
const r = cp.spawnSync('node', ['/tmp/claude-0/s/044065882602/scratchpad/audit/gen.js', JSON.stringify(spec)], { env: Object.assign({}, process.env, { TZ: 'America/Toronto' }), encoding: 'utf8', timeout: 170000 });
const o = r.stdout + r.stderr; console.log(o.slice(o.indexOf('DEBUG') >= 0 ? o.indexOf('DEBUG') : 0));
