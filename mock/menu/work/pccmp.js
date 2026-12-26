const { open, shot, PC, PHONE } = require('./shoot.js'); const fs = require('fs'), path = require('path');
(async () => { const { chromium } = require('playwright'); const b = await chromium.launch();
  const d = await open(b, PC, ''); await shot(d, 'work/base-pc');
  const base = fs.readFileSync(path.join(__dirname, 'base-pc.png'));
  for (const m of ['a', 'b', 'c']) console.log('pc ' + m + ' same bytes as no-menu baseline: ' + base.equals(fs.readFileSync(path.join(__dirname, '..', m + '9-pc-inchange.png'))));
  /* the same page drawn by the published code (git stash is not used: a second checkout of HEAD) */
  await b.close(); })();
