const { open, page, PC } = require('./shoot.js'); const fs = require('fs'), path = require('path');
const rects = p => p.evaluate(() => [...document.querySelectorAll('body *')].filter(e => e.getClientRects().length).map(e => { const r = e.getBoundingClientRect();
  return e.tagName + '.' + (typeof e.className === 'string' ? e.className : '') + '@' + [r.x, r.y, r.width, r.height].map(v => Math.round(v * 10) / 10).join(','); }));
(async () => { const { chromium } = require('playwright'); const b = await chromium.launch(); const got = {};
  for (const m of ['', '', 'a', 'b', 'c']) { const p = await open(b, PC, m); const k = (m || 'base') + (m === '' && got.base ? '2' : ''); got[k] = {};
    for (const op of ['home', 'rules', 'schedule', 'teams']) { await page(p, op); got[k][op] = await rects(p); }
    got[k].png = await p.screenshot(); await p.ctx.close(); }
  console.log('two runs of the unchanged page give the same PNG bytes: ' + got.base.png.equals(got.base2.png));
  for (const m of ['base2', 'a', 'b', 'c']) for (const op of ['home', 'rules', 'schedule', 'teams']) { const A = got.base[op], B = got[m][op];
    const norm = l => l.map(s => s.replace(/ocrumb|ocr-n|ocr-d/g, '').replace(/\s+@/, '@'));
    const extra = B.filter(s => !A.includes(s)), gone = A.filter(s => !B.includes(s));
    console.log(m, op, 'visible elements', A.length, B.length, 'only with the menu:', JSON.stringify(extra.slice(0, 6)), 'only without:', JSON.stringify(gone.slice(0, 6))); }
  await b.close(); })();
