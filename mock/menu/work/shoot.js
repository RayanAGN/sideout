#!/usr/bin/env node
/* Scratch tool (not part of the app): screenshots of the three phone-menu prototypes in /home/user/mk1, demo mode.
   TZ=America/Toronto node shoot.js [base|a|b|c|pc ...] */
'use strict';
const path = require('path');
const ROOT = '/home/user/mk1', OUT = path.join(__dirname, '..');
const NAMES = ['Les Smasheurs', 'Bloc Party', 'Filet Mignon', 'Les Manchettes', 'Service Compris', 'As de Sable', 'Les Volleyeurs du Nord', 'Passe-Partout',
  'Les Attaquants', 'Contre-Attaque', 'Zone 6', 'Les Libéros', 'Smash Académie', 'Les Passeurs', 'Rotation Express', 'Les Réceptionneurs',
  'Les Bloqueuses', 'Touche Finale', 'Les Dynamos', 'Point de Match', 'Les Étoiles du Filet', 'Service Gagnant', 'Les Panthères', 'Manchette Dorée'];
function pageFreeze(){
  const T0 = 1798812000000, D = Date; let s = 12345;
  class FD extends D { constructor(...a){ if (a.length) super(...a); else super(T0); } static now(){ return T0; } }
  window.Date = FD; Math.random = () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
function pageSetup(names){
  S.me = 'u1'; S.orgMode = { u1: true }; S.lang = 'fr'; LANG = 'fr'; S.theme = 'light'; S.pushNo = true;
  const ev = neBuild({ from: '', name: 'Classique du Printemps', date: '2027-01-09', start: '09:00', end: '18:00', courts: 6, days: 1, preset: '',
    city: 'Montréal', venue: 'Centre sportif Laurier', naming: 'name',
    cats: [{ gender: 'Men', type: '4x4', level: 'Intermediate', max: 8 }, { gender: 'Coed', type: '4x4', level: 'Intermediate', max: 8 },
      { gender: 'Women', type: '6x6', level: 'Intermediate', max: 8 }] });
  syncDays(ev); S.events.push(ev); ui.orgEv = ev.id; ev.capSeen = true;
  let k = 0;
  ev.divs.forEach(d => { genTest(ev, d, 8, 2); d.teams.forEach(t => { team(t).name = names[k++ % names.length]; }); });
  try { takeWay(ev); } catch (e) {}
  buildEvent(ev); document.querySelector('#toast').hidden = true;
  ui.op = 'rules'; go('organize');
  return ev.divs.map(d => d.name).join(' | ') + ' · matches ' + S.matches.filter(m => m.ev === ev.id).length;
}
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: 'light', locale: 'fr-CA' };
const PC = { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, colorScheme: 'light', locale: 'fr-CA' };
async function open(b, opt, menu, root){
  const ctx = await b.newContext(opt); await ctx.addInitScript(pageFreeze);
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push(String(e.message || e).slice(0, 300)));
  await p.goto('file://' + path.join(root || ROOT, 'index.html') + (menu ? '?menu=' + menu : '')); await p.waitForTimeout(600);
  console.log((menu || 'base') + ': ' + await p.evaluate(`(${pageSetup.toString()})(${JSON.stringify(NAMES)})`));
  await p.waitForTimeout(900);
  p.errs = errs; p.ctx = ctx;
  return p;
}
const page = (p, op) => p.evaluate(o => { ui.op = o; go('organize'); window.scrollTo(0, 0); }, op).then(() => p.waitForTimeout(900));
const shot = (p, name) => p.screenshot({ path: path.join(OUT, name + '.png') }).then(() => console.log('  ' + name + '.png'));
const overflow = p => p.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
module.exports = { open, page, shot, overflow, PHONE, PC, OUT };
if (require.main === module) (async () => {
  const { chromium } = require('playwright');
  const b = await chromium.launch(); const want = process.argv.slice(2);
  const on = k => !want.length || want.includes(k);
  const steps = require('./steps.js');
  for (const k of Object.keys(steps)) if (on(k)) await steps[k](b);
  await b.close();
})();
