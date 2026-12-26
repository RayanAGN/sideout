const { open, page, PHONE } = require('./shoot.js');
(async () => { const { chromium } = require('playwright'); const b = await chromium.launch();
  for (const m of ['a', 'c']) for (const w of [390, 360]) { const p = await open(b, Object.assign({}, PHONE, { viewport: { width: w, height: w === 390 ? 844 : 740 } }), m);
    for (const op of ['rules', 'schedule', 'home']) { await page(p, op); await p.evaluate(() => { ui.omenu = true; render(); }); await p.waitForTimeout(400);
      console.log(m, w, op, JSON.stringify(await p.evaluate(() => { const o = document.querySelector('.oside'), r = o.getBoundingClientRect(); const bar = document.querySelector('.obar');
        return { top: r.top, h: r.height, scrollH: o.scrollHeight, sw: document.documentElement.scrollWidth, tabs: bar ? [...bar.querySelectorAll('.tab span')].map(s => s.scrollWidth + '/' + s.clientWidth).join(' ') : '', crumb: (document.querySelector('.ocrumb') || {}).offsetWidth,
          small: [...document.querySelectorAll('.oside button, .obar button, .omenu')].filter(e => e.offsetHeight && e.offsetHeight < 40).map(e => e.className + ':' + e.offsetHeight) }; })));
      await p.evaluate(() => { ui.omenu = false; render(); }); }
    await p.ctx.close(); }
  await b.close(); })();
