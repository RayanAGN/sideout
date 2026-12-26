/* Scratch driver for the legend work (not part of the app). */
'use strict';
const path = require('path');
const ROOT = process.env.ROOT || '/tmp/claude-0/s/044065882602/scratchpad/ui/review/snap';
const OUT = '/tmp/claude-0/s/044065882602/scratchpad/ui/review/shots';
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
  S.me = 'u1'; S.orgMode = { u1: true }; S.lang = spec.lang || 'fr'; LANG = spec.lang || 'fr'; S.theme = spec.dark ? 'dark' : 'light';
  const ev = neBuild({ from: '', name: 'Tournoi des Érables', date: '2027-01-09', start: '09:00', end: spec.end || '18:00', courts: spec.courts, days: spec.days || 1, preset: '', city: 'Montréal', venue: 'Centre sportif', naming: 'name',
    cats: spec.cats.map(c => ({ gender: c.gender, type: c.type, level: c.level || 'Intermediate', max: c.n })) });
  ev.name = 'Tournoi des Érables';
  syncDays(ev); S.events.push(ev); ui.orgEv = ev.id; ev.capSeen = true;
  let k = 0;
  ev.divs.forEach((d, i) => { if (spec.cats[i].name) d.name = spec.cats[i].name; genTest(ev, d, spec.cats[i].n, 2); d.teams.forEach(t => { team(t).name = spec.names[k++ % spec.names.length]; }); });
  try { takeWay(ev); } catch (e) {}
  buildEvent(ev);
  ev.published = true;
  return { id: ev.id, cats: ev.divs.map(d => d.name + ' n=' + d.teams.length + ' pools=' + d.pools.length), end: fTime(Math.max(...S.matches.filter(m => m.ev === ev.id).map(mEnd))),
    courts: ev.divs.map(d => [...new Set(S.matches.filter(m => m.div === d.id && m.stage === 'pool').map(m => courtNo(m.court)))].sort((a, b) => a - b).join(',')) };
}
const CATS3 = [{ gender: 'Men', type: '4x4', n: 16 }, { gender: 'Coed', type: '4x4', n: 8 }, { gender: 'Women', type: '6x6', n: 8 }];
const CATS6 = [{ gender: 'Men', type: '4x4', n: 8 }, { gender: 'Coed', type: '4x4', n: 8 }, { gender: 'Women', type: '6x6', n: 6 },
  { gender: 'Men', type: '6x6', n: 8, level: 'Advanced' }, { gender: 'Coed', type: '6x6', n: 6, level: 'Recreational' }, { gender: 'Women', type: '4x4', n: 6, level: 'Advanced' }];
const CATS1 = [{ gender: 'Coed', type: '6x6', n: 12 }];
async function open(b, o) {
  const phone = o.w < 700;
  const ctx = await b.newContext(phone ? { viewport: { width: o.w, height: o.h || 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: o.dark ? 'dark' : 'light' }
    : { viewport: { width: o.w, height: o.h || 800 }, deviceScaleFactor: 1, colorScheme: o.dark ? 'dark' : 'light' });
  await ctx.addInitScript(pageFreeze);
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push(String(e.message || e).slice(0, 300)));
  p.on('console', m => { if (m.type() === 'error' && !/fonts\.g|ERR_|Failed to load resource/.test(m.text())) errs.push('console: ' + m.text().slice(0, 200)); });
  await p.goto('file://' + path.join(ROOT, 'index.html')); await p.waitForTimeout(600);
  const spec = { courts: o.courts || 6, cats: o.cats || CATS3, names: NAMES, dark: !!o.dark, end: o.end || '18:00', days: o.days || 1, lang: o.lang };
  const info = await p.evaluate(`(${pageRun.toString()})(${JSON.stringify(spec)})`);
  return { ctx, p, errs, info };
}
/* a screenshot from the top of element a to the bottom of element b (page coordinates), padded */
async function shotBetween(p, selA, selB, file, o = {}) {
  await p.evaluate(() => { window.scrollTo(0, 0); for (const s of ['#toast', '.jbar', '.redofab']) { const t = document.querySelector(s); if (t) t.style.display = 'none'; } });
  await p.waitForTimeout(120);
  const box = await p.evaluate(([a, b]) => { const A = document.querySelector(a), B = document.querySelector(b) || A; if (!A) return null; const ra = A.getBoundingClientRect(), rb = B.getBoundingClientRect();
    return { y: ra.top + scrollY, y2: rb.bottom + scrollY }; }, [selA, selB]);
  if (!box) { console.log('MISSING ' + selA + ' for ' + file); return; }
  const pad = o.pad === undefined ? 12 : o.pad, top = Math.max(0, box.y - pad - (o.above || 0)), h = Math.min(o.maxH || 1400, box.y2 - top + pad + (o.below || 0));
  const w = p.viewportSize().width;
  await p.screenshot({ path: path.join(OUT, file), fullPage: true, clip: { x: 0, y: top, width: w, height: h } });
  console.log('wrote ' + file + ' h=' + Math.round(h));
}
module.exports = { open, shotBetween, CATS3, CATS6, CATS1, OUT, ROOT, NAMES };
