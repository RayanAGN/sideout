const L = require('./lib.js');
(async () => { const { chromium } = require('playwright'); const b = await chromium.launch();
  const p = await L.open(b, L.PHONE); const c = await p.context().newCDPSession(p); await c.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  for (const op of ['rules', 'schedule', 'cats']) { await L.page(p, op);
    const t = await p.evaluate(() => { const a = []; for (let i = 0; i < 5; i++) { const t0 = performance.now(); render(); a.push(Math.round(performance.now() - t0)); } return a; });
    console.log(op, 'render() ms at 4x CPU slowdown, 24 teams:', t.join(' ')); }
  await b.close(); })();
