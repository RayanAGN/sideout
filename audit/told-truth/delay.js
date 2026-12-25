// usage: node delay.js <name>  -- builds <name>.spec.json as gen.js does, then runs « Vérifier » (findDelays) and prints what it suggests
const path = require('path'), fs = require('fs');
const dir = '/tmp/claude-0/s/044065882602/scratchpad/audit';
const src = fs.readFileSync(dir + '/gen.js', 'utf8');
const fns = src.slice(src.indexOf('function pageFreeze(){'), src.indexOf('(async () => {'));
const { pageFreeze, pageRun } = new Function(fns + '; return { pageFreeze, pageRun };')();
const [name] = process.argv.slice(2);
const spec = JSON.parse(fs.readFileSync(dir + '/told-truth/' + name + '.spec.json', 'utf8'));
spec.code = (spec.code || '').replace(/window\.__dbg = [\s\S]*$/, '');
spec.opt = {};
(async () => {
  const { chromium } = require('playwright');
  const b = await chromium.launch(), ctx = await b.newContext(); await ctx.addInitScript(pageFreeze);
  const p = await ctx.newPage(); p.on('pageerror', e => console.log('PAGE ERROR ' + e.message));
  await p.goto('file://' + path.join('/home/user/sideout', 'index.html')); await p.waitForTimeout(500);
  const out = await p.evaluate(`(${pageRun.toString()})(${JSON.stringify(spec)})`);
  console.log(out.split('\n').filter(l => /^FORECAST|^END|^CAT/.test(l)).map(l => l.slice(0, 260)).join('\n'));
  const res = await p.evaluate(`new Promise(done => { const ev = S.events[S.events.length - 1]; const tries = delayTries(ev);
    const t0 = performance.now(); findDelays(ev, () => () => {}); const poll = () => { if (ev.report.delayState === 'done') {
      LANG = 'fr'; S.lang = 'fr'; const strip = h => String(h).replace(/<\\/(div|p|h3|h2|span|button|summary|details|b)>/g, ' | ').replace(/<[^>]+>/g, ' ').replace(/\\s+/g, ' ');
      const card = strip(choicesCard(ev)); const i = card.indexOf('Commencer'); 
      done('tries=' + JSON.stringify(tries.map(t => ev.divs.findIndex(d => d.id === t.div) + ':' + t.to)) + ' ms=' + Math.round(performance.now() - t0) + '\\nKEPT v=' + JSON.stringify(ev.report.v) + '\\nDELAYS=' + JSON.stringify((ev.report.delays || []).map(x => ({ cat: ev.divs.findIndex(d => d.id === x.div), from: x.from, to: x.to, end: hm(x.m.end), m: x.m, v: x.v }))) + '\\nCARD: ' + card.slice(0, 1500)); } else setTimeout(poll, 100); }; poll(); })`);
  console.log(res);
  await b.close();
})();
