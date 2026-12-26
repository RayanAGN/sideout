/* What differs in the HTML of the organizer pages: the published code against the worktree, with the five additions taken out. */
'use strict';
const L = require('./lib.js');
const strip = h => h
  .replace(/<button class="btn omenu" data-act="omenu" data-v="open" aria-expanded="false" aria-controls="oside">.*?<\/button>/g, '')
  .replace('<div class="oscrim" data-act="omenu"></div>', '')
  .replace(/<button class="os-close" data-act="omenu" aria-label="Fermer">.*?<\/button>/, '')
  .replace('<aside class="oside" id="oside">', '<aside class="oside">')
  .replace(/<span class="muted small ocrumb"><span class="ocr-n">(.*?)<\/span>(?:<span class="ocr-d"> · <\/span><span>(.*?)<\/span>)?<\/span>/, (m, n, s) => `<span class="muted small">${n}${s ? ' · ' + s : ''}</span>`);
(async () => { const { chromium } = require('playwright'); const b = await chromium.launch(); let bad = 0; const out = [];
  for (const o of [{}, { started: true }]) { const got = {};
    for (const [k, root] of [['head', L.HEAD], ['new', L.ROOT]]) { const p = await L.open(b, L.PC, Object.assign({ root }, o)); got[k] = {};
      for (const op of ['home', 'info', 'courts', 'cats', 'rules', 'cap', 'teams', 'schedule', 'scores', 'announce', 'absent', 'pools', 'playoffs']) { await L.page(p, op); got[k][op] = await p.evaluate(() => document.querySelector('#app').innerHTML); }
      await p.ctx.close(); }
    for (const op of Object.keys(got.head)) { const same = got.head[op] === got.new[op], eq = got.head[op] === strip(got.new[op]); if (!eq || same) bad++; out.push(op + (eq ? '' : ' DIFFERS')); } }
  console.log((bad ? 'FAIL ' : 'PASS ') + '26 organizer pages (13, before and after the start): the HTML equals the published one once « Menu », the dimmed layer, the ✕, id="oside" and the spans of the crumb are taken out: ' + out.join(' '));
  await b.close(); })();
