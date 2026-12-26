'use strict';
const { open, page, shot, overflow, PHONE, PC } = require('./shoot.js');
module.exports = {
  base: async b => {
    const p = await open(b, PHONE, '');
    await shot(p, 'work/base-regles'); await page(p, 'schedule'); await shot(p, 'work/base-horaire');
    console.log(JSON.stringify(await overflow(p)), p.errs);
    await p.evaluate(() => window.scrollTo(0, document.body.scrollHeight)); await p.waitForTimeout(300); await shot(p, 'work/base-horaire-bas');
    const d = await open(b, PC, ''); await shot(d, 'work/base-pc'); console.log(d.errs);
  }
};
