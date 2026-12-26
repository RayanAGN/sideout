const L = require('./lib.js');
(async () => { const { chromium } = require('playwright'); const b = await chromium.launch();
  const p = await L.open(b, L.PHONE);
  console.log('closed', JSON.stringify(await L.st(p))); await L.shot(p, 'menu-01-regles-ferme');
  await p.tap('.omenu'); await p.waitForTimeout(600);
  console.log('open', JSON.stringify(await L.st(p))); await L.shot(p, 'menu-02-regles-ouvert');
  console.log(p.errs);
  await b.close(); })();
