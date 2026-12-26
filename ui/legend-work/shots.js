/* Every screenshot of the legend (scratch, not part of the app). TZ=America/Toronto node shots.js [only-prefix…] */
const { chromium } = require('playwright');
const L = require('./lib.js');
const only = process.argv.slice(2);
const want = n => !only.length || only.some(o => n.startsWith(o));
const sched = async (p, o = {}) => { await p.evaluate(o => { ui.op = 'schedule'; if (o.hide) ui.jHide = { [ui.orgEv]: true }; else delete ui.jHide; S.gridZoom = o.zoom || 'full'; ui.schedView = o.view || 'grid'; ui.schedDiv = o.div || ''; go('organize'); }, o); await p.waitForTimeout(o.hide ? 900 : 6000); };
const gridShot = (p, file, o = {}) => L.shotBetween(p, '.gbar', '.gbar ~ .lgw', file, Object.assign({ maxH: 1000 }, o));
(async () => {
  const b = await chromium.launch();
  const run = async (name, o, f) => { if (!want(name)) return; const x = await L.open(b, o); try { await f(x.p, x.info, name + '.png'); } catch (e) { console.log('ERROR ' + name + ': ' + e.message); } if (x.errs.length) console.log('PAGE ERRORS ' + name + ' ' + JSON.stringify(x.errs.slice(0, 4))); await x.ctx.close(); };

  await run('legend-01-pourquoi-telephone', { w: 390 }, async (p, i, f) => { console.log(JSON.stringify(i)); await sched(p); await L.shotBetween(p, '#jcard', '#jcard .lgw', f, { below: 24 }); });
  await run('legend-02-pourquoi-telephone-sombre', { w: 390, dark: true }, async (p, i, f) => { await sched(p); await L.shotBetween(p, '#jcard', '#jcard .lgw', f, { below: 24 }); });
  await run('legend-03-pourquoi-360', { w: 360 }, async (p, i, f) => { await sched(p); await L.shotBetween(p, '#jcard', '#jcard .lgw', f, { below: 24 }); });
  await run('legend-04-capacite-telephone', { w: 390 }, async (p, i, f) => {
    await p.evaluate(() => { ui.op = 'cap'; go('organize'); });
    /* the plain preview shows while the example builds */
    for (let k = 0; k < 60; k++) { if (await p.evaluate(() => !!document.querySelector('.lgw > .capg:not(.jg)'))) { await L.shotBetween(p, '.lgw:has(> .capg:not(.jg))', '.lgw:has(> .capg:not(.jg))', 'legend-04b-capacite-apercu-simple-telephone.png', { above: 40, below: 20 }); break; } await p.waitForTimeout(100); }
    await p.waitForTimeout(9000);
    await L.shotBetween(p, '#jcard', '#jcard .lgw', f, { below: 24 });
  });
  await run('legend-05-horaire-organisateur-telephone', { w: 390 }, async (p, i, f) => { await sched(p, { hide: true }); await gridShot(p, f); await L.shotBetween(p, '.gbar ~ .lgw .lgnote', '.gbar ~ .lgw .lgnote', 'legend-05b-horaire-organisateur-telephone-bas.png', { above: 330, below: 90 }); });
  await run('legend-06-horaire-telephone-sombre', { w: 390, dark: true }, async (p, i, f) => { await sched(p, { hide: true }); await gridShot(p, f, { maxH: 700 }); await L.shotBetween(p, '.gbar ~ .lgw .lgnote', '.gbar ~ .lgw .lgnote', 'legend-06b-horaire-telephone-sombre-bas.png', { above: 330, below: 90 }); });
  await run('legend-07-12terrains-6categories-telephone', { w: 390, cats: L.CATS6, courts: 12 }, async (p, i, f) => {
    console.log(JSON.stringify(i));
    await sched(p); await L.shotBetween(p, '#jcard', '#jcard .lgw', 'legend-07a-12terrains-pourquoi-telephone.png', { below: 24 });
    await sched(p, { hide: true }); await gridShot(p, f, { maxH: 760 });
    await sched(p, { hide: true, zoom: 'm' }); await gridShot(p, 'legend-07c-12terrains-moyenne-telephone.png', { maxH: 620 });
    /* scrolled sideways: the band moves with the courts, its name stays in sight; a redraw keeps the place */
    await p.evaluate(() => { document.querySelector('.gscroll').scrollLeft = 205; }); await p.waitForTimeout(200);
    await gridShot(p, 'legend-07d-12terrains-moyenne-defilee.png', { maxH: 620 });
    const before = await p.evaluate(() => document.querySelector('.gscroll').scrollLeft);
    await p.evaluate(() => render()); await p.waitForTimeout(600);
    const after = await p.evaluate(() => document.querySelector('.gscroll').scrollLeft);
    console.log(`${before === after && before > 0 ? 'PASS' : 'FAIL'} sideways position kept across a redraw: ${before} -> ${after}`);
    await gridShot(p, 'legend-07e-12terrains-moyenne-defilee-apres-redessin.png', { maxH: 620 });
  });
  await run('legend-08-liste-telephone', { w: 390 }, async (p, i, f) => { await sched(p, { hide: true, view: 'list' }); await L.shotBetween(p, '.glegend', '.sched .mcards', f, { maxH: 900 }); });
  await run('legend-08b-liste-6categories-telephone', { w: 390, cats: L.CATS6, courts: 12 }, async (p, i, f) => { await sched(p, { hide: true, view: 'list' }); await L.shotBetween(p, '.lg', '.sched .mcards', f, { maxH: 560, above: 30 }); });
  await run('legend-09-horaire-ordinateur', { w: 1280 }, async (p, i, f) => { await sched(p, { hide: true }); await gridShot(p, f, { maxH: 620 }); });
  await run('legend-10-12terrains-6categories-ordinateur', { w: 1280, cats: L.CATS6, courts: 12 }, async (p, i, f) => { await sched(p, { hide: true }); await gridShot(p, f, { maxH: 620 }); await sched(p); await L.shotBetween(p, '#jcard', '#jcard .lgw', 'legend-10b-12terrains-pourquoi-ordinateur.png', { below: 24 }); });
  await run('legend-11-pourquoi-avec-vos-choix-ordinateur', { w: 1280 }, async (p, i, f) => { await sched(p); await p.click('#jcard .jopt input'); await p.waitForTimeout(6000); await L.shotBetween(p, '#jcard', '#jcard .jcols', f, { below: 10, maxH: 900 }); });
  await run('legend-12-horaire-joueurs-telephone', { w: 390 }, async (p, i, f) => {
    await p.evaluate(id => { startEv(evById(id)); S.orgMode = {}; ui.tab = ui.tab || {}; ui.tab[id] = 'schedule'; S.gridZoom = 'full'; ui.schedDiv = ''; go('ev', id); }, i.id); await p.waitForTimeout(900);
    await gridShot(p, f, { maxH: 760 });
  });
  await run('legend-13-deux-jours-telephone', { w: 390, days: 2, cats: [{ gender: 'Men', type: '4x4', n: 16 }, { gender: 'Coed', type: '4x4', n: 12 }, { gender: 'Women', type: '6x6', n: 12 }], courts: 4, end: '16:00' }, async (p, i, f) => {
    console.log(JSON.stringify(i));
    await sched(p); await L.shotBetween(p, '#jcard', '#jcard .jcol', f, { below: 10, maxH: 1700 });
    await sched(p, { hide: true }); await p.evaluate(() => { const g = document.querySelectorAll('.gbar'); if (g[1]) g[1].id = 'day2bar'; }); await L.shotBetween(p, '#day2bar', '#day2bar ~ .lgw ~ .lgw', 'legend-13b-deux-jours-grille-jour2.png', { maxH: 700 });
  });
  await run('legend-14-une-categorie-telephone', { w: 390, cats: L.CATS1, courts: 4 }, async (p, i, f) => { await sched(p); await L.shotBetween(p, '#jcard', '#jcard .lgw', f, { below: 24 }); await sched(p, { hide: true }); await gridShot(p, 'legend-14b-une-categorie-grille.png', { maxH: 500 }); await L.shotBetween(p, '.gbar ~ .lgw .lgnote', '.gbar ~ .lgw .lgnote', 'legend-14c-une-categorie-grille-bas.png', { above: 200, below: 60 }); });
  await run('legend-15-filtre-une-categorie-telephone', { w: 390 }, async (p, i, f) => { const d = await p.evaluate(() => OEV0().divs[1].id); await sched(p, { hide: true, div: d }); await gridShot(p, f, { maxH: 560, above: 70 }); });
  await run('legend-16-espagnol-telephone', { w: 390, lang: 'es' }, async (p, i, f) => { await sched(p, { hide: true }); await L.shotBetween(p, '.gbar ~ .lgw .lgnote', '.gbar ~ .lgw .lgnote', f, { above: 120, below: 40 }); });
  await run('legend-17-menu-tiroir-horaire', { w: 390 }, async (p, i, f) => {
    await sched(p, { hide: true });
    await p.evaluate(() => { const g = document.querySelector('.gbar'); window.scrollTo(0, g.getBoundingClientRect().top + scrollY - 140); }); await p.waitForTimeout(200);
    await p.screenshot({ path: L.OUT + '/legend-17a-horaire-menu-ferme.png' }); console.log('wrote legend-17a-horaire-menu-ferme.png');
    await p.evaluate(() => window.scrollTo(0, 0)); await p.click('button[data-act="omenu"]:not(.os-close):visible'); await p.waitForTimeout(500);
    await p.screenshot({ path: L.OUT + '/legend-17b-horaire-menu-ouvert.png' }); console.log('wrote legend-17b-horaire-menu-ouvert.png');
    await p.keyboard.press('Escape'); await p.waitForTimeout(400);
    console.log((await p.evaluate(() => !!document.querySelector('.sgrid .lgband') && !document.querySelector('.oshell.menu'))) ? 'PASS drawer closed, the band is still in the grid' : 'FAIL drawer / band');
  });
  await b.close();
})();
