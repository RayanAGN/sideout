#!/usr/bin/env node
/* Scratch driver (not part of the app): builds Rayan's kind of tournament in demo mode and takes the legend screenshots.
   TZ=America/Toronto node shots.js [--legend 0,1,2,3] [--dark] [--cats 3|6] [--courts 6] [--only cap,grid,desk,pub] [--tag x] */
'use strict';
const path = require('path');
const argv = process.argv.slice(2), arg = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; }, has = k => argv.includes(k);
const ROOT = '/home/user/mk2', OUT = __dirname;
const LEG = arg('--legend', '1,2,3').split(','), ONLY = arg('--only', 'cap,why,grid,desk,pub').split(','), TAG = arg('--tag', '');
const DARK = has('--dark');

function pageFreeze() {
  const T0 = 1798812000000, D = Date; let s = 12345;
  class FD extends D { constructor(...a) { if (a.length) super(...a); else super(T0); } static now() { return T0; } }
  window.Date = FD;
  Math.random = () => { s |= 0; s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const NAMES = ['Les Smasheurs', 'Bloc Party', 'Service Compris', 'Les Manchettes', 'Filet Mignon', 'Attaque Éclair', 'Les Passeurs Fous', 'Zone 6',
  'Les Libéros', 'Contre-Attaque', 'Balle de Match', 'Les Aces', 'Tie-Break', 'Les Rotations', 'Les Volleyeurs du Nord', 'Smash Royal',
  'Les Mixés', 'Double Touche', 'Les Sans-Filet', 'Poteaux Roses', 'Les Six-Packs', 'Volley Bazar', 'Les Récups', 'Plongeon Final',
  'Les Dunes', 'Blocage Total', 'Les Flotteuses', 'Reines du Filet', 'Les Comètes', 'Team Manchette', 'Les Sauterelles', 'Haute Voltige',
  'Les Tornades', 'Set et Match', 'Les Faucons', 'Les Remparts', 'Vol Plané', 'Les Étoiles', 'Les Castors', 'Les Aurores', 'Les Boréales',
  'Les Draveurs', 'Les Voltigeurs', 'Les Harfangs', 'Les Lynx', 'Les Outardes', 'Les Carcajous', 'Les Bernaches'];

function pageRun(spec) {
  S.me = 'u1'; S.orgMode = { u1: true }; S.lang = 'fr'; LANG = 'fr'; S.theme = spec.dark ? 'dark' : 'light';
  const ev = neBuild({ from: '', name: 'Tournoi des Érables', date: '2027-01-09', start: '09:00', end: spec.end || '18:00', courts: spec.courts, days: 1, preset: '', city: 'Montréal', venue: 'Centre sportif', naming: 'name',
    cats: spec.cats.map(c => ({ gender: c.gender, type: c.type, level: c.level || 'Intermediate', max: c.n })) });
  ev.name = 'Tournoi des Érables';
  syncDays(ev); S.events.push(ev); ui.orgEv = ev.id; ev.capSeen = true;
  let k = 0;
  ev.divs.forEach((d, i) => { genTest(ev, d, spec.cats[i].n, 2); d.teams.forEach(t => { team(t).name = spec.names[k++ % spec.names.length]; }); });
  try { takeWay(ev); } catch (e) {}
  buildEvent(ev);
  ev.published = true;
  return { id: ev.id, cats: ev.divs.map(d => d.name + ' n=' + d.teams.length + ' pools=' + d.pools.length), end: fTime(Math.max(...S.matches.filter(m => m.ev === ev.id).map(mEnd))),
    courts: ev.divs.map(d => [...new Set(S.matches.filter(m => m.div === d.id && m.stage === 'pool').map(m => courtNo(m.court)))].sort((a, b) => a - b).join(',')) };
}

const CATS3 = [{ gender: 'Men', type: '4x4', n: 16 }, { gender: 'Coed', type: '4x4', n: 8 }, { gender: 'Women', type: '6x6', n: 8 }];
const CATS6 = [{ gender: 'Men', type: '4x4', n: 8 }, { gender: 'Coed', type: '4x4', n: 8 }, { gender: 'Women', type: '6x6', n: 6 },
  { gender: 'Men', type: '6x6', n: 8, level: 'Advanced' }, { gender: 'Coed', type: '6x6', n: 6, level: 'Recreational' }, { gender: 'Women', type: '4x4', n: 6, level: 'Advanced' }];

(async () => {
  const { chromium } = require('playwright');
  const b = await chromium.launch();
  const nCats = +arg('--cats', 3), courts = +arg('--courts', 6);
  const spec = { courts, cats: nCats === 6 ? CATS6 : CATS3, names: NAMES, dark: DARK, end: arg('--end', '18:00') };
  for (const L of LEG) {
    for (const dev of ['phone', 'desk']) {
      const phone = dev === 'phone';
      if (!phone && !ONLY.includes('desk')) continue;
      if (phone && !ONLY.some(x => ['cap', 'why', 'grid', 'pub'].includes(x))) continue;
      const ctx = await b.newContext(phone ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: DARK ? 'dark' : 'light' }
        : { viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1, colorScheme: DARK ? 'dark' : 'light' });
      await ctx.addInitScript(pageFreeze);
      const p = await ctx.newPage(); const errs = [];
      p.on('pageerror', e => errs.push(String(e.message || e).slice(0, 300)));
      await p.goto('file://' + path.join(ROOT, 'index.html') + (L !== '0' ? '?legend=' + L : '')); await p.waitForTimeout(600);
      const info = await p.evaluate(`(${pageRun.toString()})(${JSON.stringify(spec)})`);
      if (phone && L === LEG[0]) console.log(JSON.stringify(info));
      const name = s => path.join(OUT, `legend${L}-${s}${TAG ? '-' + TAG : ''}${DARK ? '-dark' : ''}.png`);
      const shot = async (sel, file, pad = 10, maxH = 1500) => {
        const el = await p.$(sel); if (!el) { console.log('MISSING ' + sel + ' for ' + file); return; }
        await el.scrollIntoViewIfNeeded(); await p.waitForTimeout(150);
        const box = await el.boundingBox(); const vp = p.viewportSize();
        /* clip in page coordinates: full page screenshot */
        const sy = await p.evaluate(() => window.scrollY);
        await p.screenshot({ path: file, fullPage: true, clip: { x: 0, y: Math.max(0, box.y + sy - pad), width: vp.width, height: Math.min(maxH, box.height + 2 * pad) } });
        console.log('wrote ' + path.basename(file));
      };
      const overflow = async label => { const o = await p.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth })); if (o.sw > o.cw) console.log('OVERFLOW ' + label + ' ' + JSON.stringify(o)); };
      if (phone) {
        if (ONLY.includes('why')) {
          await p.evaluate(() => { ui.op = 'schedule'; go('organize'); }); await p.waitForTimeout(6000);
          await overflow('why'); await shot('#jcard', name('1-pourquoi-telephone'), 8, 1300);
        }
        if (ONLY.includes('cap')) {
          await p.evaluate(() => { ui.op = 'cap'; go('organize'); }); await p.waitForTimeout(9000);
          await overflow('cap'); await shot('#capBox', name('2-capacite-telephone'), 8, 1500);
        }
        if (ONLY.includes('grid')) {
          await p.evaluate(() => { ui.op = 'schedule'; S.gridZoom = 'full'; ui.jHide = { [ui.orgEv]: true }; go('organize'); }); await p.waitForTimeout(800);
          await overflow('grid'); await shot('section.card:has(.gscroll)', name('3-horaire-organisateur-telephone'), 8, 1300);
        }
        if (ONLY.includes('pub')) {
          await p.evaluate(id => { S.orgMode = {}; ui.tab = ui.tab || {}; ui.tab[id] = 'schedule'; S.gridZoom = 'full'; go('ev', id); }, info.id); await p.waitForTimeout(800);
          await overflow('pub'); await shot('section.card:has(.gscroll)', name('5-horaire-joueurs-telephone'), 8, 1300);
        }
      } else {
        await p.evaluate(() => { ui.op = 'schedule'; S.gridZoom = 'full'; ui.jHide = { [ui.orgEv]: true }; go('organize'); }); await p.waitForTimeout(800);
        await overflow('desk'); await shot('section.card:has(.gscroll)', name('4-horaire-organisateur-ordinateur'), 10, 1400);
      }
      if (errs.length) console.log('PAGE ERRORS ' + JSON.stringify(errs.slice(0, 5)));
      await ctx.close();
    }
  }
  await b.close();
})();
