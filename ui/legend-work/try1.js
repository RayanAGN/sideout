const { chromium } = require('playwright');
const L = require('./lib.js');
(async () => {
  const b = await chromium.launch();
  const { p, errs, info } = await L.open(b, { w: 390 });
  console.log(JSON.stringify(info));
  await p.evaluate(() => { ui.op = 'schedule'; go('organize'); }); await p.waitForTimeout(6000);
  await L.shotBetween(p, '#jcard', '#jcard .lgw', 't-why-390.png', { below: 20 });
  await p.evaluate(() => { ui.jHide = { [ui.orgEv]: true }; S.gridZoom = 'full'; render(); }); await p.waitForTimeout(500);
  await L.shotBetween(p, '.gbar', '.gbar ~ .lgw', 't-grid-390.png', { maxH: 1000 });
  console.log(await p.evaluate(() => document.querySelector('.sgrid .lgband')?.outerHTML.slice(0, 1500)));
  console.log('errs', JSON.stringify(errs));
  await b.close();
})();
