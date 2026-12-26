/* Every point of section 1 of the specification, checked on the real page with real taps and keys. Prints one line per check. */
'use strict';
const L = require('./lib.js');
let bad = 0;
const ok = (name, cond, detail) => { if (!cond) bad++; console.log((cond ? 'PASS ' : 'FAIL ') + name + (detail ? '  ' + detail : '')); };
const j = JSON.stringify;
const wait = (p, ms = 500) => p.waitForTimeout(ms);
const tree = async p => { const c = await p.context().newCDPSession(p); const { nodes } = await c.send('Accessibility.getFullAXTree'); await c.detach();
  return nodes.filter(n => !n.ignored && n.name && n.name.value).map(n => n.role.value + ':' + n.name.value); };
(async () => { const { chromium } = require('playwright'); const b = await chromium.launch();
  /* ---- phone 390 x 844, light ---- */
  let p = await L.open(b, L.PHONE), s = await L.st(p);
  ok('closed: drawer off screen and hidden, Menu says collapsed', s.vis === 'hidden' && s.x + s.w <= 0 && s.exp === 'false' && !s.mainInert && !s.topInert && s.bodyOv === 'visible', j(s));
  ok('aria-controls names the drawer', await p.evaluate(() => document.getElementById(document.querySelector('.omenu').getAttribute('aria-controls')) === document.querySelector('.oside')));
  let t = await tree(p);
  ok('closed: a screen reader gets the Menu button and nothing of the drawer', t.includes('button:Menu') && !t.some(x => /Vue d’ensemble|Mes tournois|Page publique/.test(x)), t.filter(x => /^button:/.test(x)).slice(0, 4).join(' | '));
  await p.evaluate(() => { const r0 = render; window.__n = 0; render = function () { window.__n++; return r0.apply(this, arguments); }; Object.assign(render, r0); });
  await p.tap('.omenu'); await wait(p); s = await L.st(p);
  ok('opening redraws nothing (the drawer follows the finger)', await p.evaluate(() => window.__n) === 0, 'render() calls: ' + await p.evaluate(() => window.__n));
  ok('tap on Menu: drawer open at the left, page behind out of reach, focus on the page shown', s.omenu && s.vis === 'visible' && s.x === 0 && s.exp === 'true' && s.mainInert && s.topInert && s.bodyOv === 'hidden' && /os-i.*on.*in drawer/.test(s.focus), j(s));
  t = await tree(p);
  ok('open: a screen reader gets the drawer and nothing of the page behind', t.some(x => /button:.*Vue d’ensemble/.test(x)) && t.includes('button:Fermer') && !t.some(x => /Matchs garantis|Notifications|Plus d’infos/.test(x)), t.filter(x => /^button:/.test(x)).length + ' buttons');
  /* the page behind does not scroll: a finger dragged up on the dimmed page, then on the drawer */
  const c = await p.context().newCDPSession(p);
  await c.send('Input.synthesizeScrollGesture', { x: 360, y: 600, yDistance: -400, gestureSourceType: 'touch' }); await wait(p, 300);
  const y1 = await p.evaluate(() => scrollY);
  await c.send('Input.synthesizeScrollGesture', { x: 150, y: 600, yDistance: -400, gestureSourceType: 'touch' }); await wait(p, 300);
  const y2 = await p.evaluate(() => scrollY);
  ok('open: a drag on the dimmed page or on the drawer does not scroll the page behind', y1 === 0 && y2 === 0 && (await L.st(p)).omenu, 'scrollY ' + y1 + ', ' + y2);
  await p.touchscreen.tap(370, 500); await wait(p); s = await L.st(p);
  ok('tap on the dimmed page closes, focus back on Menu, same page', !s.omenu && s.vis === 'hidden' && s.op === 'rules' && /omenu/.test(s.focus) && !s.mainInert && !s.topInert && s.bodyOv === 'visible', j(s));
  await p.tap('.omenu'); await wait(p); await p.tap('.os-close'); await wait(p); s = await L.st(p);
  ok('the cross closes, focus back on Menu', !s.omenu && s.vis === 'hidden' && /omenu/.test(s.focus), j(s));
  await p.tap('.omenu'); await wait(p); await p.keyboard.press('Escape'); await wait(p); s = await L.st(p);
  ok('Escape closes, focus back on Menu', !s.omenu && s.vis === 'hidden' && /omenu/.test(s.focus), j(s));
  await p.tap('.omenu'); await wait(p); await p.evaluate(() => history.back()); await wait(p); s = await L.st(p);
  ok('the back gesture closes the drawer and stays on the page', !s.omenu && s.vis === 'hidden' && s.op === 'rules' && /omenu/.test(s.focus), j(s));
  /* the keyboard: Enter on Menu, Tab stays in the drawer */
  await p.focus('.omenu'); await p.keyboard.press('Enter'); await wait(p);
  const tabs = []; for (let i = 0; i < 16; i++) { await p.keyboard.press('Tab'); tabs.push(await p.evaluate(() => { const a = document.activeElement; return a.closest('.oside') ? 'in' : a.tagName; })); }
  ok('keyboard: Enter on Menu opens, 16 Tabs never land on the page behind or the top bar', (await L.st(p)).omenu && tabs.every(x => x === 'in' || x === 'BODY'), tabs.join(' '));
  await p.keyboard.press('Escape'); await wait(p);
  /* a page tapped */
  await p.evaluate(() => { window.__n = 0; });
  await p.tap('.omenu'); await wait(p); await p.tap('.oside .os-i[data-v="schedule"]'); await wait(p, 900); s = await L.st(p);
  ok('open, then a page tapped: one redraw in all', await p.evaluate(() => window.__n) === 1, 'render() calls: ' + await p.evaluate(() => window.__n));
  ok('a page tapped in the drawer closes it and opens the page', !s.omenu && s.vis === 'hidden' && s.op === 'schedule' && !s.mainInert && !s.topInert, j(s));
  await L.shot(p, 'menu-03-horaire');
  await p.evaluate(() => history.back()); await wait(p, 900); s = await L.st(p);
  ok('then the back gesture returns to the page before (Rules), drawer closed', s.op === 'rules' && !s.omenu, j(s));
  await L.page(p, 'schedule');
  /* taller than the screen: scrolls, Page publique reachable; a redraw keeps it open, in place, without animation */
  await p.tap('.omenu'); await wait(p);
  let d = await p.evaluate(() => { const o = document.querySelector('.oside'); window.__o = o; o.scrollTop = 1e5; const r = document.querySelector('.os-i.pub').getBoundingClientRect();
    return { sh: o.scrollHeight, ch: o.clientHeight, top: o.scrollTop, pubBottom: Math.round(r.bottom), vh: innerHeight }; });
  ok('Schedule page: the drawer is taller than the screen, scrolls, and « Page publique » comes into sight', d.sh > d.ch && d.top > 0 && d.pubBottom <= d.vh, j(d));
  await wait(p, 200); await L.shot(p, 'menu-04-horaire-ouvert-bas');
  const r = await p.evaluate(() => { const o = document.querySelector('.oside'), top = o.scrollTop; render(); const n = document.querySelector('.oside');
    const anim = document.getAnimations().filter(a => n.contains(a.effect.target) || a.effect.target.classList.contains('oscrim')).length;
    return { same: n === window.__o, top0: top, top1: n.scrollTop, x: n.getBoundingClientRect().x, anim, omenu: ui.omenu, focusIn: !!document.activeElement.closest('.oside'),
      flip: document.querySelectorAll('.gc').length, exp: document.querySelector('.omenu').getAttribute('aria-expanded'), mainInert: document.querySelector('.omain').inert, topInert: document.querySelector('.top').inert }; });
  ok('a redraw while open: same element, still open, same scroll, focus kept, page still out of reach, nothing animates',
    r.same && r.omenu && r.top0 === r.top1 && r.top0 > 0 && r.x === 0 && r.anim === 0 && r.focusIn && r.exp === 'true' && r.mainInert && r.topInert, j(r));
  const r2 = await p.evaluate(() => { ui.anim = 'page'; render(); const n = document.querySelector('.oside');
    return { rebuilt: n !== window.__o, x: n.getBoundingClientRect().x, vis: getComputedStyle(n).visibility, omenu: ui.omenu,
      anim: document.getAnimations().filter(a => a.effect.target === n || a.effect.target.classList.contains('oscrim')).length }; });
  ok('a redraw that rebuilds the page while open: drawn open at once, no slide', r2.rebuilt && r2.omenu && r2.x === 0 && r2.vis === 'visible' && r2.anim === 0, j(r2));
  /* a sub-section tapped: closes and scrolls the page to it */
  await p.evaluate(() => { document.querySelector('.oside').scrollTop = 0; });
  const sec = await p.evaluate(() => [...document.querySelectorAll('.os-s')].map(x => x.textContent));
  await p.tap('.os-s:nth-child(2)'); await wait(p, 1200); s = await L.st(p);
  ok('a sub-section tapped closes the drawer and scrolls the page to it', !s.omenu && s.vis === 'hidden' && s.op === 'schedule' && s.sy > 0, sec.length + ' sub-sections, scrollY ' + s.sy);
  /* opened while the page is still arriving: the drawer is on the screen, not in the page */
  await L.page(p, 'rules'); await p.evaluate(() => { document.querySelector('[data-act=opage][data-v=cats]').click(); document.querySelector('.omenu').click(); });
  d = await p.evaluate(() => { const r = document.querySelector('.oside').getBoundingClientRect(); return { y: r.y, h: r.height, vh: innerHeight, pageIn: document.querySelector('#app').classList.contains('page-in') }; });
  ok('opened during the page animation: the drawer fills the screen height from the top', d.y === 0 && d.h === d.vh, j(d));
  await p.keyboard.press('Escape'); await wait(p);
  /* « Add a category » in the drawer */
  await L.page(p, 'rules'); await p.tap('.omenu'); await wait(p); await p.tap('.oside [data-act=addDiv]'); await wait(p, 900); s = await L.st(p);
  ok('« Ajouter une catégorie » in the drawer closes it and adds the category', !s.omenu && await p.evaluate(() => evById(ui.orgEv).divs.length === 4), j({ op: s.op, omenu: s.omenu }));
  await p.evaluate(() => { const ev = evById(ui.orgEv); ev.divs.pop(); render(); });
  /* the address changes under the open drawer (a notification, a link): the next organizer page is drawn closed */
  await L.page(p, 'rules'); await p.tap('.omenu'); await wait(p);
  await p.evaluate(() => { location.hash = '#home'; }); await wait(p, 600);
  const h1 = await p.evaluate(() => ({ route: ui.route, omenu: ui.omenu, topInert: document.querySelector('.top').inert, ov: getComputedStyle(document.body).overflow }));
  ok('the address changed while open: the other page is usable, the menu is closed', h1.route === 'home' && !h1.omenu && !h1.topInert && h1.ov === 'visible', j(h1));
  ok('no page error (phone)', !p.errs.length, j(p.errs)); await p.ctx.close();

  /* ---- overview ---- */
  p = await L.open(b, L.PHONE, { op: 'home' }); await L.shot(p, 'menu-05-vue-densemble');
  d = await p.evaluate(() => { const g = s => document.querySelector(s).getBoundingClientRect(); return { back: g('.omain>.evtop .back').right, menu: [g('.omenu').left, g('.omenu').right], pub: g('.omain>.evtop .btn.sm').left }; });
  ok('overview: ‹, Menu and « Page publique » in one row, apart', d.menu[0] - d.back >= 8 && d.pub - d.menu[1] >= 8, j(d));
  await p.ctx.close();

  /* ---- 360 px, dark, started, long name ---- */
  p = await L.open(b, L.SMALL, { theme: 'dark', started: true, name: 'Tournoi provincial des Laurentides 2027' });
  d = await p.evaluate(() => { const g = s => document.querySelector(s).getBoundingClientRect(), n = document.querySelector('.ocr-n');
    return { menuRight: Math.round(g('.omenu').right), crumbLeft: Math.round(g('.ocrumb').left), nameLeft: Math.round(g('.ocr-n').left), cut: n.scrollWidth > n.clientWidth, ell: getComputedStyle(n).textOverflow,
      rowH: Math.round(g('.omain>.evtop').height), sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, theme: document.documentElement.dataset.theme }; });
  ok('360 px, long name: cut with « … », 8 px or more from the buttons, no sideways overflow', d.cut && d.ell === 'ellipsis' && d.nameLeft - d.menuRight >= 8 && d.sw === d.cw, j(d));
  await L.shot(p, 'menu-06-360-sombre-demarre-ferme');
  await p.tap('.omenu'); await wait(p); s = await L.st(p);
  d = await p.evaluate(() => { const o = document.querySelector('.oside'); return { sh: o.scrollHeight, ch: o.clientHeight, scores: !!o.querySelector('[data-v=scores]'), announce: !!o.querySelector('[data-v=announce]'), w: o.getBoundingClientRect().width }; });
  ok('360 px, dark, started: drawer open with Scores and Announcements, a strip of the page left to tap', s.omenu && s.x === 0 && d.scores && d.announce && d.w <= 360 - 44, j(d));
  await L.shot(p, 'menu-07-360-sombre-demarre-ouvert');
  await p.evaluate(() => { const o = document.querySelector('.oside'); o.scrollTop = 1e5; }); await wait(p, 200);
  d = await p.evaluate(() => { const r = document.querySelector('.os-i.pub').getBoundingClientRect(); return { pubBottom: Math.round(r.bottom), vh: innerHeight }; });
  ok('360 x 740: « Page publique » reachable at the bottom of the drawer', d.pubBottom <= d.vh, j(d));
  await L.shot(p, 'menu-08-360-sombre-demarre-ouvert-bas');
  await p.tap('.oside .os-i[data-v="scores"]'); await wait(p, 900); s = await L.st(p);
  ok('started: « Pointages » tapped in the drawer opens it', s.op === 'scores' && !s.omenu, j({ op: s.op }));
  await L.shot(p, 'menu-09-360-sombre-pointages');
  ok('no page error (360 dark)', !p.errs.length, j(p.errs)); await p.ctx.close();

  /* ---- 390 dark closed/open, Spanish ---- */
  p = await L.open(b, L.PHONE, { theme: 'dark' }); await p.tap('.omenu'); await wait(p); await L.shot(p, 'menu-10-390-sombre-ouvert'); await p.ctx.close();
  p = await L.open(b, L.PHONE, { lang: 'es' });
  ok('Spanish: the button reads « Menú »', (await p.textContent('.omenu')).trim() === 'Menú');
  await L.shot(p, 'menu-11-espagnol-ferme'); await p.ctx.close();

  /* ---- reduced motion ---- */
  p = await L.open(b, Object.assign({}, L.PHONE, { reducedMotion: 'reduce' }));
  d = await p.evaluate(() => { document.querySelector('.omenu').click(); const o = document.querySelector('.oside'), c = document.querySelector('.oscrim');
    return { dur: getComputedStyle(o).transitionDuration, x: o.getBoundingClientRect().x, scrim: getComputedStyle(c).opacity, durScrim: getComputedStyle(c).transitionDuration, anim: document.getAnimations().length };
  });
  ok('prefers-reduced-motion: the drawer is in place at once, no transition', /^0s(, 0s)*$/.test(d.dur) && d.x === 0 && d.scrim === '1' && d.anim === 0, j(d));
  d = await p.evaluate(() => { document.querySelector('.os-close').click(); const o = document.querySelector('.oside'); return { vis: getComputedStyle(o).visibility, x: o.getBoundingClientRect().x }; });
  ok('prefers-reduced-motion: closed at once', d.vis === 'hidden' && d.x < 0, j(d)); await p.ctx.close();
  /* with motion: it slides (the transition runs) */
  p = await L.open(b, L.PHONE);
  d = await p.evaluate(() => { document.querySelector('.omenu').click(); const o = document.querySelector('.oside'); return { x0: o.getBoundingClientRect().x, tr: document.getAnimations().filter(a => a.effect.target === o).map(a => a.transitionProperty) }; });
  await wait(p); const x1 = await p.evaluate(() => document.querySelector('.oside').getBoundingClientRect().x);
  ok('with motion: the drawer slides in (a transform transition runs, then it rests at 0)', d.x0 < 0 && d.tr.includes('transform') && x1 === 0, j(d) + ' then x ' + x1);

  /* ---- widths: the limit, a tablet, the window made wider while open ---- */
  for (const [w, want] of [[979, true], [980, false], [768, true]]) {
    await p.setViewportSize({ width: w, height: 800 }); await wait(p, 300);
    d = await p.evaluate(() => { const m = document.querySelector('.omenu'), o = document.querySelector('.oside'); return { menu: getComputedStyle(m).display !== 'none', side: getComputedStyle(o).position, vis: getComputedStyle(o).visibility, omenu: ui.omenu }; });
    ok(w + ' px wide: ' + (want ? 'Menu button, drawer' : 'no Menu button, side menu in the page, drawer state closed'), d.menu === want && (want ? d.side === 'fixed' : d.side === 'sticky' && d.vis === 'visible' && !d.omenu), j(d));
    if (w === 979) { await p.evaluate(() => { if (!ui.omenu) document.querySelector('.omenu').click(); }); await wait(p); ok('979 px: opens', (await L.st(p)).omenu); }
    if (w === 980) { s = await L.st(p); ok('window widened while open: page and top bar usable again', !s.mainInert && !s.topInert && s.bodyOv === 'visible', j({ mainInert: s.mainInert, topInert: s.topInert })); }
    if (w === 768) await L.shot(p, 'menu-12-tablette-768');
  }
  ok('no page error (widths)', !p.errs.length, j(p.errs)); await p.ctx.close();
  await b.close();
  console.log(bad ? bad + ' CHECK(S) FAILED' : 'ALL CHECKS PASS');
})();
