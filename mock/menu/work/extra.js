const S_ = require('./shoot.js');
(async () => { const { chromium } = require('playwright'); const b = await chromium.launch();
  const small = Object.assign({}, S_.PHONE, { viewport: { width: 360, height: 740 } });
  for (const m of ['a', 'b', 'c']) {
    const p = await S_.open(b, small, m);
    await p.evaluate(() => { S.theme = 'dark'; evById(ui.orgEv).started = true; evById(ui.orgEv).name = 'Tournoi provincial des Laurentides 2027'; render(); }); await p.waitForTimeout(500);
    if (m !== 'b') { await p.evaluate(() => { ui.omenu = true; render(); }); await p.waitForTimeout(500); }
    await S_.shot(p, 'work/x-' + m + '-360-sombre-demarre');
    if (m === 'a') { await p.evaluate(() => { ui.omenu = false; render(); }); await p.waitForTimeout(400); await S_.shot(p, 'work/x-a-360-sombre-ferme'); }
    console.log(m, JSON.stringify(await p.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }))), p.errs);
    await p.ctx.close(); }
  await b.close(); })();
