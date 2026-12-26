/* the published code (git archive HEAD, in work/head) against the sandbox, at PC and phone sizes: where is every visible element */
const path = require('path'); const S = require('./shoot.js');
const rects = p => p.evaluate(() => [...document.querySelectorAll('body *')].filter(e => e.getClientRects().length && !/^ocr-/.test(e.className)).map(e => { const r = e.getBoundingClientRect();
  return e.tagName + '.' + (typeof e.className === 'string' ? e.className.replace(' ocrumb', '') : '') + '@' + [r.x, r.y, r.width, r.height].map(v => Math.round(v * 10) / 10).join(','); }));
(async () => { const { chromium } = require('playwright'); const b = await chromium.launch();
  for (const [name, opt] of [['pc', S.PC], ['phone', S.PHONE]]) { const got = {};
    for (const [k, root, m] of [['head', path.join(__dirname, 'head'), ''], ['none', '/home/user/mk1', ''], ['a', '/home/user/mk1', 'a'], ['b', '/home/user/mk1', 'b'], ['c', '/home/user/mk1', 'c']]) {
      if (name === 'phone' && m) continue;
      const p = await S.open(b, opt, m, root); got[k] = {};
      for (const op of ['home', 'rules', 'schedule', 'teams']) { await S.page(p, op); got[k][op] = await rects(p); }
      await p.ctx.close(); }
    for (const k of Object.keys(got)) if (k !== 'head') console.log(name, k, ['home', 'rules', 'schedule', 'teams'].map(op => { const A = got.head[op], B = got[k][op];
      return op + ': ' + A.length + ' elements, ' + B.filter(s => !A.includes(s)).length + ' moved or new, ' + A.filter(s => !B.includes(s)).length + ' gone'; }).join(' | ')); }
  await b.close(); })();
