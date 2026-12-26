const path = require('path');
(async () => {
  const { chromium } = require('playwright');
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const p = await ctx.newPage(); p.on('pageerror', e => console.log('ERR', e.message)); p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') console.log('CONSOLE', m.text().slice(0, 300)); });
  await p.goto('file:///home/user/mk2/index.html'); await p.waitForTimeout(600);
  const r = await p.evaluate(process.argv[2]);
  console.log(JSON.stringify(r, null, 1));
  if (process.argv[3]) { await p.waitForTimeout(+process.argv[4] || 3000); await p.screenshot({ path: process.argv[3], fullPage: true }); }
  await b.close();
})();
