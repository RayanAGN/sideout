#!/usr/bin/env node
/* Scratch driver (not part of the app): builds Rayan's kind of tournament in demo mode and takes the legend screenshots.
   TZ=America/Toronto node shots.js [--legend 0,1,2,3] [--dark] [--cats 3|6] [--courts 6] [--only cap,grid,desk,pub] [--tag x] */
'use strict';
const path = require('path');
const argv = process.argv.slice(2), arg = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; }, has = k => argv.includes(k);
const ROOT = '/home/user/mk2', OUT = __dirname;
const LEG = arg('--legend', '1,2,3').split(','), ONLY = arg('--only', 'cap,why,grid,desk,pub').split(','), TAG = arg('--tag', '');
const DARK = has('--dark'), ZOOM = arg('--zoom', 'full'), TAP = arg('--tapcat', ''), VIEW = arg('--view', 'grid');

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
      if (!phone && !ONLY.includes('desk') && !ONLY.includes('whydesk')) continue;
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
      const shot = async (sel, file, pad = 10, maxH = 1500, end = false) => {
        const box = await p.evaluate(sel => { const el = document.querySelector(sel); if (!el) return null; const r = el.getBoundingClientRect(); return { y: r.top + window.scrollY, h: r.height }; }, sel);
        if (!box) { console.log('MISSING ' + sel + ' for ' + file); return; }
        await p.evaluate(() => { window.scrollTo(0, 0); const t = document.querySelector('#toast'); if (t) t.style.display = 'none'; const j = document.querySelector('.jbar'); if (j) j.style.display = 'none'; }); await p.waitForTimeout(100);
        const vp = p.viewportSize(), h = Math.min(maxH, box.h + 2 * pad), mx = await p.evaluate(() => { if (window.innerWidth < 700) return { x: 0, w: window.innerWidth }; const r = (document.querySelector('section.card:has(.gscroll)') || document.querySelector('main')).getBoundingClientRect(); return { x: Math.max(0, r.left - 12), w: Math.min(r.width + 24, window.innerWidth) }; });
        await p.screenshot({ path: file, fullPage: true, clip: { x: mx.x, y: Math.max(0, end ? box.y + box.h + pad - h : box.y - pad), width: mx.w, height: h } });
        console.log('wrote ' + path.basename(file) + ' h=' + Math.round(box.h));
      };
      const jShot = async file => {
        await p.evaluate(() => { const a = document.querySelector('#jcard'), b = document.querySelector('#jcard .jcols'); const w = document.createElement('div'); w.id = 'shotbox';
          const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect(); w.style.cssText = `position:absolute;left:0;width:1px;top:${ra.top + window.scrollY}px;height:${rb.bottom - ra.top + 150}px;pointer-events:none`; document.body.appendChild(w); });
        await shot('#shotbox', file, 8, 1400);
        await p.evaluate(() => document.querySelector('#shotbox').remove());
      };
      /* the grid with what is right above and under it: from the day's header to the end of the legend */
      const gridShot = async (file, maxH) => {
        if (VIEW === 'list') { await p.evaluate(() => { const a = document.querySelector('.lg') || document.querySelector('.sched'); const w = document.createElement('div'); w.id = 'shotbox'; const ra = a.getBoundingClientRect();
          w.style.cssText = `position:absolute;left:0;width:1px;top:${ra.top + window.scrollY - 60}px;height:700px;pointer-events:none`; document.body.appendChild(w); }); await shot('#shotbox', file, 0, 700); await p.evaluate(() => document.querySelector('#shotbox').remove()); return; }
        await p.evaluate(() => { const a = document.querySelector('.gbar'), b = document.querySelector('.lgwrap') || document.querySelector('.gscroll'); const w = document.createElement('div'); w.id = 'shotbox';
          const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect(); w.style.cssText = `position:absolute;left:0;width:1px;top:${ra.top + window.scrollY}px;height:${rb.bottom - ra.top}px;pointer-events:none`; document.body.appendChild(w); });
        await shot('#shotbox', file, 14, maxH, L === '3');
        await p.evaluate(() => document.querySelector('#shotbox').remove());
      };
      const overflow = async label => { const o = await p.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth })); if (o.sw > o.cw) console.log('OVERFLOW ' + label + ' ' + JSON.stringify(o)); };
      if (phone) {
        if (ONLY.includes('why')) {
          await p.evaluate(() => { ui.op = 'schedule'; go('organize'); }); await p.waitForTimeout(6000);
          if (has('--tick')) { await p.click('#jcard .jopt input'); await p.waitForTimeout(5000); if (has('--tabnew')) { await p.click('.jtabs button >> nth=1'); await p.waitForTimeout(300); } }
          await overflow('why'); await jShot(name('1-pourquoi-telephone'));
        }
        if (ONLY.includes('cap')) {
          await p.evaluate(() => { ui.op = 'cap'; go('organize'); }); await p.waitForTimeout(9000);
          await overflow('cap'); await jShot(name('2-capacite-telephone'));
        }
        if (ONLY.includes('grid')) {
          await p.evaluate(([Z, V]) => { ui.op = 'schedule'; S.gridZoom = Z; ui.schedView = V; ui.jHide = { [ui.orgEv]: true }; go('organize'); }, [ZOOM, VIEW]); await p.waitForTimeout(800);
        if (TAP && L === '3') { await p.click(`.lgrow >> nth=${TAP}`); await p.waitForTimeout(500); }
          await overflow('grid'); await gridShot(name('3-horaire-organisateur-telephone'), 900);
        }
        if (ONLY.includes('pub')) {
          await p.evaluate(([id, Z]) => { startEv(evById(id)); S.orgMode = {}; ui.tab = ui.tab || {}; ui.tab[id] = 'schedule'; S.gridZoom = Z; ui.schedDiv = ''; go('ev', id); }, [info.id, ZOOM]); await p.waitForTimeout(800);
          await overflow('pub'); await gridShot(name('5-horaire-joueurs-telephone'), 900);
        }
      } else {
        if (ONLY.includes('whydesk')) { await p.evaluate(() => { ui.op = 'schedule'; go('organize'); }); await p.waitForTimeout(6000); if (has('--tick')) { await p.click('#jcard .jopt input'); await p.waitForTimeout(5000); } await jShot(name('1-pourquoi-ordinateur')); }
        if (!ONLY.includes('desk')) { await ctx.close(); continue; }
        await p.evaluate(([Z, V]) => { ui.op = 'schedule'; S.gridZoom = Z; ui.schedView = V; ui.jHide = { [ui.orgEv]: true }; go('organize'); }, [ZOOM, VIEW]); await p.waitForTimeout(800);
        if (TAP && L === '3') { await p.click(`.lgrow >> nth=${TAP}`); await p.waitForTimeout(500); }
        await overflow('desk'); await gridShot(name('4-horaire-organisateur-ordinateur'), 900);
      }
      if (errs.length) console.log('PAGE ERRORS ' + JSON.stringify(errs.slice(0, 5)));
      await ctx.close();
    }
  }
  await b.close();
})();
