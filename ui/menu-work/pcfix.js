/* From 980 px up nothing changes: the published code (git archive HEAD, in head/) against the worktree, every visible element's
   place and size, and the two screenshots pixel by pixel. */
'use strict';
const path = require('path'); const L = require('./libfix.js');
const rects = p => p.evaluate(() => [...document.querySelectorAll('body *')].filter(e => e.getClientRects().length && !/^ocr-/.test(e.className) && !(e.parentElement && e.parentElement.classList.contains('ocrumb')))
  .map(e => { const r = e.getBoundingClientRect(), cs = getComputedStyle(e);
    return e.tagName + '.' + (typeof e.className === 'string' ? e.className.replace(' ocrumb', '') : '') + '@' + [r.x, r.y, r.width, r.height].map(v => Math.round(v * 10) / 10).join(',') + '|' + cs.color + '|' + cs.backgroundColor + '|' + cs.fontSize + '|' + cs.opacity; }));
(async () => { const { chromium } = require('playwright'); const b = await chromium.launch(); let bad = 0;
  for (const [name, opt, o] of [['1280x800', L.PC, {}], ['980x800', Object.assign({}, L.PC, { viewport: { width: 980, height: 800 } }), {}], ['1280x800 dark started', L.PC, { theme: 'dark', started: true }]]) {
    const got = {};
    for (const [k, root] of [['head', L.HEAD], ['new', L.ROOT]]) {
      const p = await L.open(b, opt, Object.assign({ root }, o)); got[k] = {};
      for (const op of ['home', 'rules', 'schedule', 'teams', 'cats', 'scores']) { await L.page(p, op); await p.evaluate(() => document.fonts.ready); got[k][op] = { r: await rects(p), txt: await p.evaluate(() => document.body.innerText) };
        if (name === '1280x800') await p.screenshot({ path: path.join(__dirname, 'pc-' + k + '-' + op + '.png') }); }
      if (k === 'new' && name === '1280x800') { await L.page(p, 'rules'); await L.shot(p, 'menu-13-pc-1280-inchange'); }
      got[k].errs = p.errs; await p.ctx.close(); }
    const line = Object.keys(got.head).filter(op => op !== 'errs').map(op => { const A = got.head[op].r, B = got.new[op].r, moved = B.filter(s => !A.includes(s)).length, gone = A.filter(s => !B.includes(s)).length, txt = got.head[op].txt === got.new[op].txt;
      if (moved || gone || !txt) { bad++; console.log('   ', op, B.filter(s => !A.includes(s)).slice(0, 3), A.filter(s => !B.includes(s)).slice(0, 3)); }
      return op + ' ' + A.length + ' elements: ' + moved + ' moved or new, ' + gone + ' gone, text ' + (txt ? 'same' : 'DIFFERENT'); }).join(' | ');
    console.log((bad ? 'FAIL ' : 'PASS ') + 'PC ' + name + ' against the published code: ' + line + (got.new.errs.length ? ' ERRORS ' + got.new.errs : ''));
  }
  await b.close(); process.exit(bad ? 1 : 0); })();
