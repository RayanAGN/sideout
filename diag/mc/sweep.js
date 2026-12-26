/* scratch: multi-category default tournaments (6x6, 9:00-18:00, 60-minute slots) built with gen.js on a repo; for each, the end, and two
   cheap lower bounds: the court time (matches / courts) and the longest category alone on 12 courts (same way). */
const { execFile } = require('child_process'), fs = require('fs'), path = require('path');
const G = '/tmp/claude-0/s/044065882602/scratchpad/audit/gen.js';
const repo = process.argv[2], tag = process.argv[3], only = process.argv[4];
const out = path.join(__dirname, 'sw');
const SETS = [[8,8],[8,6],[8,4],[6,6],[10,8],[12,8],[8,5],[6,5],[12,6],[16,8],[9,6],[12,12],[10,10],[7,7],[8,7],[10,6],[12,10],
  [8,8,6],[8,6,5],[8,4,5],[6,6,6],[12,8,6],[10,8,5],[8,8,8],[16,12,8],[9,10,5],[6,5,4],[8,8,4],[12,8,4],[10,6,6],[8,6,6],[8,8,8,8],[8,6,5,4]];
const G3 = ['Men', 'Women', 'Coed', 'Men'];
const runs = [];
SETS.forEach(ns => { const M = ns.reduce((a, n) => a + 2.4 * n, 0);
  for (let c = 3; c <= 12; c++) { const r = M / (9 * c); if (r >= 0.62 && r <= 1.02) runs.push({ id: ns.join('+') + '@' + c, spec: { courts: c, cats: ns.map((n, i) => ({ gender: G3[i], type: '6x6', n })) } }); } });
const gen = (spec, r) => new Promise(res => execFile('node', [G, JSON.stringify(spec), '--repo', r], { env: Object.assign({}, process.env, { TZ: 'America/Toronto' }), maxBuffer: 1 << 24 }, (e, so) => res(so || String(e))));
const hm = s => { const m = /(\d\d):(\d\d)/.exec(s); const d = /d(\d) /.exec(s); return m ? (+m[1]) * 60 + +m[2] + (d ? (d[1] - 1) * 1440 : 0) : NaN; };
const parse = txt => { const o = { cats: [] };
  txt.split('\n').forEach(l => { let m;
    if ((m = /^END (.*?) closing/.exec(l))) o.end = hm(m[1]);
    if ((m = /^FORECAST.*?: (.*)$/.exec(l))) o.fc = m[1];
    if ((m = /^CAT (\w) .* n=(\d+) .*minMode=(\w*) pools=\[([\d,]*)\] poolMatches=(\d+) playoffMatches=(\d+) main=(\d+) cons=(\d+) first=\S+ poolsEnd=(\S+ ?\S*?) firstPlayoff=(\S+ ?\S*?) end=(\S+ ?\S*?) guar/.exec(l)))
      o.cats.push({ n: +m[2], way: m[3], pools: m[4], pm: +m[5], po: +m[6], main: +m[7], cons: +m[8], pe: hm(m[9]), fp: hm(m[10]), end: hm(m[11]) });
    if ((m = /^NO REFEREE: (\d+)/.exec(l))) o.noref = +m[1];
    if ((m = /^HARD RULES BROKEN: (.*)$/.exec(l))) o.hard = m[1];
    if ((m = /^REPORT layout=(\w+).* v=(\[[^\]]*\])/.exec(l))) { o.layout = m[1]; o.v = JSON.parse(m[2]); } });
  o.off = (txt.match(/^\s+(d\d )?\d\d:(?!00)\d\d /gm) || []).length; return o; };
(async () => {
  const todo = runs.filter(r => !only || r.id === only); const res = {}; let i = 0;
  const cache = {}; const alone = async (n, way) => { const k = n + way; if (cache[k]) return cache[k];
    return (cache[k] = gen({ courts: 12, cats: [{ gender: 'Men', type: '6x6', n }], code: `ev.minWay='${way}'; promiseChanged(ev);` }, repo).then(parse)); };
  const work = async () => { while (i < todo.length) { const r = todo[i++]; const f = path.join(out, tag + '-' + r.id + '.txt');
    let txt = fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : null; if (!txt) { txt = await gen(r.spec, repo); fs.writeFileSync(f, txt); }
    const o = parse(txt); const tot = o.cats.reduce((a, c) => a + c.pm + c.po, 0);
    const singles = await Promise.all(o.cats.map(c => alone(c.n, c.way || 'po')));
    o.cell = 540 + Math.ceil(tot / r.spec.courts) * 60; o.chain = Math.max(...singles.map(s => s.end)); o.lb = Math.max(o.cell, o.chain);
    o.sing = singles.map(s => s.cats[0].pe + '/' + s.end); res[r.id] = o; } };
  await Promise.all([work(), work(), work()]);
  const t = m => isNaN(m) ? '?' : String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
  console.log('id               end   LB    gap  cellLB chainLB ways        poolsEnd(multi | alone)            late noref off  forecast');
  todo.forEach(r => { const o = res[r.id]; console.log(r.id.padEnd(16), t(o.end), t(o.lb), String(o.end - o.lb).padStart(4), ' ' + t(o.cell), ' ' + t(o.chain), ' ', o.cats.map(c => c.way).join(',').padEnd(11),
    (o.cats.map(c => t(c.pe)).join(' ') + ' | ' + o.sing.map(s => t(+s.split('/')[0])).join(' ')).padEnd(36), String(o.v ? o.v[2] : '?').padStart(3), String(o.noref).padStart(4), String(o.off).padStart(4), ' ' + (o.fc || '').slice(0, 40), o.hard === 'none' ? '' : 'HARD ' + o.hard.slice(0, 60)); });
  fs.writeFileSync(path.join(out, tag + '.json'), JSON.stringify(res));
})();
