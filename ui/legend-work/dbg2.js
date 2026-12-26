const { chromium } = require('playwright');
const L = require('./lib.js');
(async () => {
  const b = await chromium.launch();
  const { p, errs } = await L.open(b, { w: 390, cats: L.CATS6, courts: 12 });
  await p.evaluate(() => { ui.op = 'schedule'; ui.jHide = { [ui.orgEv]: true }; S.gridZoom = 'm'; go('organize'); }); await p.waitForTimeout(900);
  const f = () => p.evaluate(() => { const n = document.querySelector('.lgb .lgn'), s = document.querySelector('.gscroll'), cs = getComputedStyle(n); const r = n.getBoundingClientRect(), rb = n.parentElement.getBoundingClientRect(), rs = s.getBoundingClientRect();
    return { pos: cs.position, left: cs.left, disp: cs.display, n: [r.left, r.right], band: [rb.left, rb.right], sc: [rs.left, rs.right], sl: s.scrollLeft, gtw: cs.getPropertyValue('--gtw'), ovs: [n.parentElement, n.parentElement.parentElement, n.parentElement.parentElement.parentElement].map(e => e.className + ':' + getComputedStyle(e).overflowX + '/' + getComputedStyle(e).contain) }; });
  console.log(JSON.stringify(await f()));
  await p.evaluate(() => { document.querySelector('.gscroll').scrollLeft = 205; }); await p.waitForTimeout(300);
  console.log(JSON.stringify(await f()));
  await b.close();
})();
