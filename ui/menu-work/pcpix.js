/* the crumb of each PC page, published code against the worktree, as pixels (3 runs): is a difference steady or an accident of drawing */
const path = require('path'); const L = require('./lib.js');
(async () => { const { chromium } = require('playwright'); const b = await chromium.launch();
  for (let run = 1; run <= 3; run++) for (const [k, root] of [['head', L.HEAD], ['new', L.ROOT]]) {
    const p = await L.open(b, L.PC, { root });
    for (const op of ['rules', 'teams', 'schedule']) { await L.page(p, op); await p.evaluate(() => document.fonts.ready); await p.screenshot({ path: path.join(__dirname, `pix-${run}-${k}-${op}.png`) }); }
    await p.ctx.close(); }
  await b.close(); })();
