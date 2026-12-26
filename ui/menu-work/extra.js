const L = require('./lib.js'); const j = JSON.stringify;
(async () => { const { chromium } = require('playwright'); const b = await chromium.launch();
  /* phone: scrolled page keeps its place through open / close; no focus ring after a touch close */
  let p = await L.open(b, L.PHONE);
  await p.evaluate(() => scrollTo(0, 700)); await p.waitForTimeout(200);
  const y0 = await p.evaluate(() => scrollY);
  await p.evaluate(() => document.querySelector('.omenu').click()); await p.waitForTimeout(500);
  const y1 = await p.evaluate(() => scrollY); await L.shot(p, 'menu-14-page-defilee-ouvert');
  await p.touchscreen.tap(370, 500); await p.waitForTimeout(500);
  const y2 = await p.evaluate(() => scrollY);
  console.log((y0 === 700 && y1 === 700 && y2 === 700 ? 'PASS' : 'FAIL') + ' page scrolled to 700: same place while open and after closing', y0, y1, y2);
  /* real taps only, on a fresh page, scrolled a little (Menu half under the top bar): no jump, no focus ring left by a finger */
  await p.ctx.close(); p = await L.open(b, L.PHONE);
  await p.evaluate(() => scrollTo(0, 30)); await p.waitForTimeout(200);
  await p.touchscreen.tap(125, 90); await p.waitForTimeout(500);
  const o1 = await p.evaluate(() => ({ omenu: ui.omenu, y: scrollY, ring: document.activeElement.matches(':focus-visible'), focus: document.activeElement.className }));
  await p.touchscreen.tap(370, 500); await p.waitForTimeout(500);
  const r = await p.evaluate(() => ({ omenu: ui.omenu, y: scrollY, ring: document.activeElement.matches(':focus-visible'), focus: document.activeElement.className }));
  console.log((o1.omenu && o1.y === 30 && !o1.ring && !r.omenu && r.y === 30 && !r.ring && /omenu/.test(r.focus) ? 'PASS' : 'FAIL') + ' real taps, page scrolled by 30: no jump on open or close, no focus ring drawn for a finger', j(o1), j(r));
  /* landscape phone */
  await p.setViewportSize({ width: 844, height: 390 }); await p.waitForTimeout(300); await p.evaluate(() => scrollTo(0, 0)); await p.tap('.omenu'); await p.waitForTimeout(500);
  const d = await p.evaluate(() => { const o = document.querySelector('.oside'); o.scrollTop = 1e5; const q = document.querySelector('.os-i.pub').getBoundingClientRect(); return { h: o.clientHeight, sh: o.scrollHeight, pubBottom: Math.round(q.bottom), vh: innerHeight }; });
  console.log((d.pubBottom <= d.vh ? 'PASS' : 'FAIL') + ' phone on its side (844 x 390): the drawer scrolls to « Page publique »', j(d)); await L.shot(p, 'menu-15-paysage-ouvert-bas');
  await p.ctx.close();
  /* a narrow window on a computer (classic scrollbar): does the page behind move when the drawer opens */
  p = await L.open(b, Object.assign({}, L.PC, { viewport: { width: 768, height: 800 } }));
  const m0 = await p.evaluate(() => ({ x: document.querySelector('.omain h1').getBoundingClientRect().x, cw: document.documentElement.clientWidth }));
  await p.click('.omenu'); await p.waitForTimeout(500);
  const m1 = await p.evaluate(() => ({ x: document.querySelector('.omain h1').getBoundingClientRect().x, cw: document.documentElement.clientWidth }));
  console.log('INFO narrow computer window 768: title x and page width before / while open', j(m0), j(m1));
  await p.keyboard.press('Escape'); await p.ctx.close();
  await b.close(); })();
