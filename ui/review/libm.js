/* Scratch tool (not part of the app): the organizer's phone menu in /home/user/ui, demo mode, fictional data. */
'use strict';
const path = require('path');
const ROOT = process.env.ROOT || '/tmp/claude-0/s/044065882602/scratchpad/ui/review/snap', HEAD = path.join(__dirname, 'head'), OUT = '/tmp/claude-0/s/044065882602/scratchpad/ui/review/shots';
const NAMES = ['Les Smasheurs', 'Bloc Party', 'Filet Mignon', 'Les Manchettes', 'Service Compris', 'As de Sable', 'Les Volleyeurs du Nord', 'Passe-Partout',
  'Les Attaquants', 'Contre-Attaque', 'Zone 6', 'Les Libéros', 'Smash Académie', 'Les Passeurs', 'Rotation Express', 'Les Réceptionneurs',
  'Les Bloqueuses', 'Touche Finale', 'Les Dynamos', 'Point de Match', 'Les Étoiles du Filet', 'Service Gagnant', 'Les Panthères', 'Manchette Dorée'];
function pageFreeze(){
  const T0 = 1798812000000, D = Date; let s = 12345;
  class FD extends D { constructor(...a){ if (a.length) super(...a); else super(T0); } static now(){ return T0; } }
  window.Date = FD; Math.random = () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
function pageSetup(names, o){
  S.me = 'u1'; S.orgMode = { u1: true }; S.lang = o.lang || 'fr'; LANG = S.lang; S.theme = o.theme || 'light'; S.pushNo = true;
  const ev = neBuild({ from: '', name: o.name || 'Classique du Printemps', date: '2027-01-09', start: '09:00', end: '18:00', courts: 6, days: 1, preset: '',
    city: 'Montréal', venue: 'Centre sportif Laurier', naming: 'name',
    cats: [{ gender: 'Men', type: '4x4', level: 'Intermediate', max: 8 }, { gender: 'Coed', type: '4x4', level: 'Intermediate', max: 8 },
      { gender: 'Women', type: '6x6', level: 'Intermediate', max: 8 }] });
  syncDays(ev); S.events.push(ev); ui.orgEv = ev.id; ev.capSeen = true;
  let k = 0;
  ev.divs.forEach(d => { genTest(ev, d, 8, 2); d.teams.forEach(t => { team(t).name = names[k++ % names.length]; }); });
  try { takeWay(ev); } catch (e) {}
  buildEvent(ev); document.querySelector('#toast').hidden = true;
  if (o.started) ev.started = true;
  ui.op = o.op || 'rules'; go('organize');
  return ev.divs.map(d => d.name).join(' | ') + ' · matches ' + S.matches.filter(m => m.ev === ev.id).length;
}
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: 'light', locale: 'fr-CA' };
const SMALL = Object.assign({}, PHONE, { viewport: { width: 360, height: 740 } });
const PC = { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, colorScheme: 'light', locale: 'fr-CA' };
async function open(b, opt, o = {}){
  const ctx = await b.newContext(opt); await ctx.addInitScript(pageFreeze);
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push(String(e.message || e).slice(0, 300)));
  p.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text().slice(0, 200)); });
  await p.goto('file://' + path.join(o.root || ROOT, 'index.html')); await p.waitForTimeout(600);
  await p.evaluate(`(${pageSetup.toString()})(${JSON.stringify(NAMES)}, ${JSON.stringify(o)})`);
  await p.waitForTimeout(900);
  p.errs = errs; p.ctx = ctx;
  return p;
}
const page = (p, op) => p.evaluate(o => { ui.op = o; go('organize'); window.scrollTo(0, 0); }, op).then(() => p.waitForTimeout(900));
const shot = (p, name) => p.screenshot({ path: path.join(OUT, name + '.png') }).then(() => console.log('  shot ' + path.join(OUT, name + '.png')));
/* what the drawer looks like to the page: state, place, focus, what is out of reach */
const st = p => p.evaluate(() => { const d = document.querySelector('.oside'), r = d.getBoundingClientRect(), cs = getComputedStyle(d), ae = document.activeElement,
  b = document.querySelector('.omenu');
  return { op: ui.op, omenu: ui.omenu, cls: !!document.querySelector('.oshell.menu'), x: Math.round(r.x), w: Math.round(r.width), h: Math.round(r.height),
    vis: cs.visibility, exp: b && b.getAttribute('aria-expanded'), focus: ae ? (ae.className || ae.tagName) + (ae.closest('.oside') ? ' (in drawer)' : '') : '',
    mainInert: document.querySelector('.omain').inert, topInert: document.querySelector('.top').inert, bodyOv: getComputedStyle(document.body).overflow,
    sy: Math.round(scrollY), sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }; });
module.exports = { open, page, shot, st, PHONE, SMALL, PC, OUT, ROOT, HEAD };
