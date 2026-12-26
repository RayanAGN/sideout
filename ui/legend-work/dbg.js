const { chromium } = require('playwright');
const L = require('./lib.js');
(async () => {
  const b = await chromium.launch();
  const { p, errs } = await L.open(b, { w: 1280, cats: L.CATS6, courts: 12 });
  await p.evaluate(() => { ui.op = 'schedule'; ui.jHide = { [ui.orgEv]: true }; S.gridZoom = 's'; go('organize'); }); await p.waitForTimeout(800);
  console.log(JSON.stringify(await p.evaluate(() => {
    const g = document.querySelector('.sgrid'), cs = getComputedStyle(g);
    const hs = [...g.querySelectorAll(':scope > .gh')].map(h => [h.className, +h.getBoundingClientRect().left.toFixed(1), +h.getBoundingClientRect().width.toFixed(1)]);
    const band = g.querySelector('.lgband'), bs = [...band.querySelectorAll('.lgb')].map(h => [h.title.slice(0, 12), +h.getBoundingClientRect().left.toFixed(1), +h.getBoundingClientRect().width.toFixed(1)]);
    return { cols: cs.gridTemplateColumns, w: g.getBoundingClientRect().width, sc: g.parentElement.clientWidth, hs, bandCols: getComputedStyle(band).gridTemplateColumns, bandW: band.getBoundingClientRect().width, bs };
  })));
  await b.close();
})();
