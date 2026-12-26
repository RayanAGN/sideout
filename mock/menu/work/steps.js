'use strict';
const { open, page, shot, overflow, PHONE, PC } = require('./shoot.js');
const st = p => p.evaluate(() => ({ op: ui.op, menu: !!ui.omenu, open: !!document.querySelector('.oshell.menu'), sw: document.documentElement.scrollWidth,
  toast: document.querySelector('#toast').hidden ? '' : document.querySelector('#toast').textContent }));
const hideToast = p => p.evaluate(() => { document.querySelector('#toast').hidden = true; });
const log = async (p, what) => console.log('  ' + what + ' ' + JSON.stringify(await st(p)) + (p.errs.length ? ' ERRORS ' + JSON.stringify(p.errs) : ''));
module.exports = {
  base: async b => {
    const p = await open(b, PHONE, '');
    await shot(p, 'work/base-regles'); await page(p, 'schedule'); await shot(p, 'work/base-horaire');
    console.log(JSON.stringify(await overflow(p)), p.errs);
    const d = await open(b, PC, ''); await shot(d, 'work/base-pc'); console.log(d.errs);
  },
  a: async b => {
    const p = await open(b, PHONE, 'a');
    await shot(p, 'a1-regles-ferme'); await log(p, 'closed');
    await p.tap('.omenu'); await p.waitForTimeout(600); await shot(p, 'a2-regles-ouvert'); await log(p, 'open after tap on Menu');
    await p.touchscreen.tap(370, 500); await p.waitForTimeout(500); await log(p, 'after tap on the dimmed page');
    await p.tap('.omenu'); await p.waitForTimeout(500); await p.tap('.os-close'); await p.waitForTimeout(500); await log(p, 'after tap on the cross');
    await p.tap('.omenu'); await p.waitForTimeout(500); await p.tap('.oside .os-i[data-v="schedule"]'); await p.waitForTimeout(900); await log(p, 'after tap on Horaire in the drawer');
    await shot(p, 'a3-horaire');
    await p.tap('.omenu'); await p.waitForTimeout(600); await shot(p, 'work/a-horaire-ouvert');
    await p.tap('.os-close'); await page(p, 'home'); await shot(p, 'work/a-accueil');
  },
  b: async b => {
    const p = await open(b, PHONE, 'b');
    await shot(p, 'b1-regles'); await log(p, 'rules');
    await p.evaluate(() => window.scrollTo(0, 700)); await p.waitForTimeout(400); await shot(p, 'b2-regles-defile'); 
    await p.evaluate(() => window.scrollTo(0, 0));
    await p.tap('.oband .utabs [data-v="schedule"]'); await p.waitForTimeout(900); await log(p, 'after tap on the Horaire tab'); await shot(p, 'b3-horaire');
    await p.tap('.oband .fchip[data-v="teams"]'); await p.waitForTimeout(900); await log(p, 'after tap on the Équipes pill'); await shot(p, 'b4-equipes');
    await p.tap('.oband .fchip.off'); await p.waitForTimeout(400); await log(p, 'after tap on a pale day pill'); await hideToast(p);
    await page(p, 'home'); await shot(p, 'work/b-accueil');
  },
  c: async b => {
    const p = await open(b, PHONE, 'c');
    await shot(p, 'c1-regles'); await log(p, 'rules');
    await p.tap('.obar .tab:nth-child(3)'); await p.waitForTimeout(900); await log(p, 'after tap on the Horaire tab'); await shot(p, 'c2-horaire');
    await p.evaluate(() => window.scrollTo(0, document.body.scrollHeight)); await p.waitForTimeout(400); await shot(p, 'c3-horaire-bas-de-page');
    await p.evaluate(() => window.scrollTo(0, 0));
    await p.tap('.obar .tab:nth-child(5)'); await p.waitForTimeout(700); await log(p, 'after tap on Plus'); await shot(p, 'c4-plus-ouvert');
    await p.tap('.oside .os-i[data-v="rules"]'); await p.waitForTimeout(900); await log(p, 'after tap on Règles in the sheet');
    await p.tap('.obar .tab:nth-child(4)'); await p.waitForTimeout(400); await log(p, 'after tap on Pointages before the start'); await shot(p, 'work/c-pointages-toast'); await hideToast(p);
    await page(p, 'home'); await shot(p, 'work/c-accueil');
  },
  pc: async b => {
    for (const m of ['a', 'b', 'c']) { const d = await open(b, PC, m); await shot(d, m + '9-pc-inchange'); await log(d, 'pc ' + m); }
  }
};
