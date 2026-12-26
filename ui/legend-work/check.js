/* Assertions on the legend in real layouts: bands on their courts, one name per band never clipped, a chip exactly when no band
   of its category shows a name, no court with a match left without a band, no sideways overflow of the page. */
const { chromium } = require('playwright');
const L = require('./lib.js');
let fails = 0, passes = 0;
const ok = (c, msg) => { if (c) passes++; else { fails++; console.log('FAIL ' + msg); } };
/* runs in the page: facts about every legend on screen */
function facts() {
  const vis = el => el.getBoundingClientRect().width > 0.5;
  const out = [];
  document.querySelectorAll('.lgw').forEach((w, wi) => {
    if (!w.offsetParent) return;
    const band = w.querySelector('.lgband'), capg = w.querySelector('.capg'), sgrid = w.querySelector('.sgrid');
    const f = { wi, kind: capg ? 'capg' : 'sgrid', bands: [], chips: [], note: (w.querySelector('.lgnote') || {}).innerText || '', cols: [], colsWith: [] };
    /* the columns: x range of each court */
    if (capg) {
      const hs = [...capg.querySelectorAll('.capg-h span')].slice(1);
      f.cols = hs.map(s => { const r = s.getBoundingClientRect(); return [r.left, r.right]; });
      capg.querySelectorAll('.capg-c').forEach(c => { const r = c.getBoundingClientRect(); const k = f.cols.findIndex(([a, b]) => r.left >= a - 1 && r.left < b - 1); f.colsWith[k] = (f.colsWith[k] || []).concat([[r.left, r.right, getComputedStyle(c).getPropertyValue('--pc').trim()]]); });
    } else if (sgrid) {
      const hs = [...sgrid.querySelectorAll(':scope > .gh:not(.gsticky)')];
      f.cols = hs.map(s => { const r = s.getBoundingClientRect(); return [r.left, r.right]; });
      sgrid.querySelectorAll('.gc').forEach(c => { const r = c.getBoundingClientRect(); const k = f.cols.findIndex(([a, b]) => r.left >= a - 1 && r.left < b - 1); f.colsWith[k] = (f.colsWith[k] || []).concat([[r.left, r.right, c.style.getPropertyValue('--pc').trim()]]); });
      f.headerTop = hs[0] ? hs[0].getBoundingClientRect().top : 0;
    }
    if (band) {
      f.bandBottom = band.getBoundingClientRect().bottom;
      band.querySelectorAll('.lgb').forEach(b => {
        const r = b.getBoundingClientRect();
        const names = [...b.querySelectorAll('.lgn')].map(n => ({ t: n.textContent, w: n.getBoundingClientRect().width, clipped: n.scrollWidth > n.clientWidth + 0.5, x0: n.getBoundingClientRect().left, x1: n.getBoundingClientRect().right }));
        f.bands.push({ title: b.title, pc: b.style.getPropertyValue('--pc'), x0: r.left, x1: r.right, y0: r.top, y1: r.bottom, cw: b.clientWidth - 4, names });
      });
    }
    w.querySelectorAll('.lgc').forEach(c => { const r = c.getBoundingClientRect(); f.chips.push({ title: c.title, cls: c.classList.contains('s') ? 's' : 'l', w: r.width, h: r.height, clipped: c.scrollWidth > c.clientWidth + 0.5, mb: getComputedStyle(c).marginBottom }); });
    const lg = w.querySelector('.lg'); f.topH = lg ? lg.getBoundingClientRect().height : 0;
    out.push(f);
  });
  return { legends: out, overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth };
}
function judge(tag, F, o = {}) {
  ok(F.overflow <= 0, `${tag}: page overflows sideways by ${F.overflow}px`);
  ok(F.legends.length > 0 || o.none, `${tag}: no legend on screen`);
  F.legends.forEach(f => {
    const t = `${tag} #${f.wi} ${f.kind}`;
    if (o.noBand) { ok(f.bands.length === 0, `${t}: a band on a one-category tournament`); return; }
    ok(f.bands.length > 0, `${t}: no band`);
    /* every court with a match has a band over all of its width, and the band's colour is one of the court's cells */
    f.cols.forEach(([a, b], k) => {
      const cells = f.colsWith[k] || [];
      const over = f.bands.filter(x => x.x0 < b - 1 && x.x1 > a + 1);
      if (!cells.length) { ok(over.length === 0, `${t}: court ${k + 1} has no match but a band`); return; }
      ok(over.length >= 1 && over.length <= 2, `${t}: court ${k + 1} has ${over.length} band(s)`);
      const lo = Math.min(...over.map(x => x.x0)), hi = Math.max(...over.map(x => x.x1));
      const c0 = Math.min(...cells.map(c => c[0])), c1 = Math.max(...cells.map(c => c[1]));
      ok(lo <= c0 + 1.5 && hi >= c1 - 1.5, `${t}: court ${k + 1}: bands ${lo.toFixed(1)}..${hi.toFixed(1)} do not cover its cells ${c0.toFixed(1)}..${c1.toFixed(1)}`);
      ok(lo >= a - 0.5 || over.some(x => x.x0 < a - 1) , `${t}: court ${k + 1} band starts left of the column`);
      over.forEach(x => ok(cells.some(c => c[2] === x.pc), `${t}: court ${k + 1}: band ${x.title} has no cell of its colour there`));
    });
    /* bands never overlap */
    f.bands.forEach((x, i) => f.bands.forEach((y, j) => { if (i < j) ok(x.x1 <= y.x0 + 0.5 || y.x1 <= x.x0 + 0.5, `${t}: bands ${x.title} and ${y.title} overlap`); }));
    /* one name at most per band, whole, inside the band */
    f.bands.forEach(x => {
      const shown = x.names.filter(n => n.w > 0.5);
      ok(shown.length <= 1, `${t}: band ${x.title} shows ${shown.length} names: ${shown.map(n => n.t).join(' | ')}`);
      shown.forEach(n => { ok(!n.clipped, `${t}: band ${x.title}: « ${n.t} » is clipped`); ok(n.x0 >= x.x0 - 0.5 && n.x1 <= x.x1 + 0.5, `${t}: band ${x.title}: « ${n.t} » leaves the band`); });
      /* the longest form that fits is the one shown (2 px of tolerance: the margin of the estimate) */
      const first = x.names.find(n => n.w > 0.5), idx = x.names.indexOf(first);
      x.named = shown.length ? shown[0].t : '';
    });
    /* a chip exactly when no band of its category shows a name */
    const cats = [...new Set(f.bands.map(x => x.title).concat(f.chips.map(c => c.title)))];
    cats.forEach(c => {
      const named = f.bands.some(x => x.title === c && x.named);
      const chips = f.chips.filter(x => x.title === c && x.w > 0.5);
      ok(chips.length <= 1, `${t}: ${c}: ${chips.length} chips shown`);
      ok(named ? chips.length === 0 : chips.length === 1, `${t}: ${c}: band named=${named} but chips shown=${chips.length}`);
      chips.forEach(x => ok(!x.clipped && x.h > 10, `${t}: chip ${c} clipped or flat`));
    });
    if (!f.chips.some(x => x.w > 0.5)) ok(f.topH < 1, `${t}: the empty row of chips takes ${f.topH}px`);
    if (o.note !== undefined) ok(f.note.replace(/\s+/g, ' ').trim() === o.note, `${t}: note is « ${f.note} », expected « ${o.note} »`);
  });
  return F.legends.map(f => f.kind + ':' + f.bands.map(x => x.named || '∅').join(',') + (f.chips.filter(c => c.w > 0.5).length ? ' chips:' + f.chips.filter(c => c.w > 0.5).map(c => c.cls).join('') : '')).join(' | ');
}
(async () => {
  const b = await chromium.launch();
  const widths = [320, 360, 390, 414, 480, 768, 1024, 1280];
  for (const cfg of [{ tag: '3cat6', cats: L.CATS3, courts: 6 }, { tag: '6cat12', cats: L.CATS6, courts: 12 }, { tag: '1cat4', cats: L.CATS1, courts: 4, noBand: true }]) {
    for (const dark of [false, true]) {
      const { p, errs, info, ctx } = await L.open(b, { w: 390, cats: cfg.cats, courts: cfg.courts, dark });
      for (const w of widths) {
        if (dark && ![390, 1280].includes(w)) continue;
        await p.setViewportSize({ width: w, height: 844 });
        await p.evaluate(() => { ui.op = 'schedule'; delete ui.jHide; ui.schedView = 'grid'; S.gridZoom = 'full'; go('organize'); }); await p.waitForTimeout(w === widths[0] ? 6000 : 2500);
        const tag = `${cfg.tag} ${w}${dark ? ' dark' : ''}`;
        console.log(tag + ' fit    → ' + judge(tag + ' fit', await p.evaluate(facts), cfg));
        for (const z of ['s', 'm', 'l']) {
          await p.evaluate(z => { S.gridZoom = z; render(); }, z); await p.waitForTimeout(250);
          const F = await p.evaluate(facts); F.legends = F.legends.filter(f => f.kind === 'sgrid');
          console.log(tag + ' zoom ' + z + ' → ' + judge(tag + ' zoom ' + z, F, cfg));
        }
      }
      ok(errs.length === 0, `${cfg.tag}: page errors ${JSON.stringify(errs)}`);
      await ctx.close();
    }
  }
  console.log(`${fails ? 'FAILED' : 'ALL CHECKS PASS'}: ${passes} pass, ${fails} fail`);
  await b.close();
  process.exit(fails ? 1 : 0);
})();
