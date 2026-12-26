/* Reproduces each finding of the review, on the tree given by ROOT. */
const { chromium } = require('playwright'); const M = require('./menu-work/lib.js'), G = require('./legend-work/lib.js');
const root = process.env.ROOT || '/home/user/ui', j = JSON.stringify, tag = process.argv[2] || 'x';
(async () => { const b = await chromium.launch(); let p = await M.open(b, M.PHONE, { root, started: true }); const w = ms => p.waitForTimeout(ms);
  const foc = () => p.evaluate(() => { const a = document.activeElement; return a.tagName + '.' + a.className + (a.matches(':focus-visible') ? ' RING' : '') });
  console.log('F1 cursor', await p.evaluate(() => getComputedStyle(document.querySelector('.oscrim')).cursor));
  /* F5 the real bar element styles, over the open drawer */
  await p.evaluate(() => { for (const id of ['pushbar', 'instbar']) { const e = document.createElement('div'); e.id = id; e.innerHTML = '<span class="grow"><b>Activer les notifications ?</b><span>texte</span></span><button class="btn">Activer</button><button class="ix">x</button>'; document.body.append(e); } });
  const bar = () => p.evaluate(() => ['pushbar', 'instbar'].map(i => getComputedStyle(document.getElementById(i)).visibility));
  console.log('F5 closed', j(await bar())); await p.tap('.omenu'); await w(500);
  await p.evaluate(() => { document.querySelector('.oside').scrollTop = 1e5; }); await w(100);
  console.log('F5 open', j(await bar()), 'at Page publique:', await p.evaluate(() => { const r = document.querySelector('.os-i.pub').getBoundingClientRect(); const e = document.elementFromPoint(r.x + 40, r.y + r.height / 2); return e.closest('#pushbar,#instbar') ? 'the bar' : 'the link' }));
  await p.screenshot({ path: `repro-${tag}-bar.png` });
  await p.tap('.os-close'); await w(500); console.log('F5 closed again', j(await bar()), 'animations', await p.evaluate(() => document.getAnimations().map(a => a.animationName || a.transitionProperty)));
  await p.evaluate(() => { document.querySelector('#pushbar').remove(); document.querySelector('#instbar').remove(); });
  /* F6 */
  for (const v of ['schedule', 'home', 'home']) { await p.tap('.omenu'); await w(400); await p.tap(`.oside [data-v="${v}"]`); await w(900); console.log('F6 after a tap on', v, await foc(), 'y', await p.evaluate(() => scrollY)); }
  await p.focus('.omenu'); await p.keyboard.press('Enter'); await w(400); await p.focus('.oside [data-v="rules"]'); await p.keyboard.press('Enter'); await w(900); console.log('F6 by keyboard', await foc(), 'y', await p.evaluate(() => scrollY)); await p.screenshot({ path: `repro-${tag}-focus.png` });
  await p.tap('.omenu'); await w(400); await p.tap('.os-back'); await w(700); console.log('F6 My tournaments', await foc()); console.log('errs', p.errs); await p.ctx.close();
  /* F4: sampled at each frame across the 980 px limit */
  p = await M.open(b, M.PC, { root });
  const cross = async (from, to) => { await p.setViewportSize({ width: from, height: 800 }); await w(500);
    await p.evaluate(() => { window.__f = []; const t0 = performance.now(); const f = () => { const o = document.querySelector('.oside'), c = getComputedStyle(o); if (innerWidth < 980) __f.push(c.visibility[0] + Math.round(o.getBoundingClientRect().x)); if (performance.now() - t0 < 1200) requestAnimationFrame(f); }; requestAnimationFrame(f); });
    await p.setViewportSize({ width: to, height: 800 }); await w(1300); return p.evaluate(() => [...new Set(__f)].join(' ')); };
  console.log('F4 1024 > 768, never opened:', await cross(1024, 768));
  await p.click('.omenu'); await w(500); await p.click('.os-close'); await w(500);
  console.log('F4 768 (opened, closed) > 1024 > 768:', await cross(1024, 768));
  await p.click('.omenu'); await w(500); console.log('F4 open at 768 > 1024 > 768:', await cross(1024, 768));
  /* a real close still slides; with a redraw in the middle of it */
  const slide = red => p.evaluate(red => new Promise(z => { document.querySelector('.omenu').click(); setTimeout(() => { document.querySelector('.os-close').click(); const x = [], t0 = performance.now(); let done = !red; const f = () => { const o = document.querySelector('.oside'); x.push(getComputedStyle(o).visibility[0] + Math.round(o.getBoundingClientRect().x)); if (!done && performance.now() - t0 > 80) { done = true; render(); x.push('REDRAW'); } if (performance.now() - t0 < 500) requestAnimationFrame(f); else z(x.filter((v, i) => v !== x[i - 1]).join(' ')); }; requestAnimationFrame(f); }, 600); }), red);
  console.log('F4 real close slides:', await slide(false)); console.log('F4 with a redraw:', await slide(true)); console.log('errs', p.errs); await p.ctx.close();
  /* F2, F3 */
  const lv = ['Intermediate', 'Advanced', 'Recreational'], ty = ['4x4', '6x6', '4x4'];
  const C9 = Array.from({ length: 9 }, (_, i) => ({ gender: ['Men', 'Coed', 'Women'][i % 3], type: ty[(i / 3) | 0], level: lv[(i / 3) | 0], n: 4 }));
  let o = await G.open(b, { w: 390, cats: C9, courts: 9 });
  console.log('F2 cats', o.info.cats.length, await o.p.evaluate(() => { const ev = evById(ui.orgEv), c = lgNames(ev.divs).map(x => x.color); return JSON.stringify({ distinct: new Set(c).size, c }); }));
  console.log('F2 pool shades distinct', await o.p.evaluate(() => { const ev = evById(ui.orgEv); return new Set(ev.divs.map(d => poolColor(d, d.pools[0].id))).size; }));
  console.log('F3', j(await o.p.evaluate(() => ['Masculin (Avancés)', 'Mixte "Récréatif"', '<b>U18</b> & "Élite"', 'Masculin 4×4 Intermédiaire', 'Féminin 6x6 Intermédiaire-Avancé', 'Compét. Interméd.', "Coupe de l'Atlantique", 'Débutante·s', 'Juvénile/Cadette', 'Championnat « Printemps »'].map(lgAbbr))));
  for (const [view, f] of [['grid', 'grid'], ['list', 'list']]) { await o.p.evaluate(v => { ui.op = 'schedule'; ui.schedView = v; go('organize'); }, view); await o.p.waitForTimeout(1500); await o.p.screenshot({ path: `repro-${tag}-9cat-${f}.png`, fullPage: f === 'grid' }); }
  console.log('errs', o.errs); await o.ctx.close(); await b.close(); })();
