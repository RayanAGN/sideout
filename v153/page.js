/* Opens the Rules page of a fresh tournament in demo mode (phone width), clicks the new box and folds the cards. */
const path = require('path');
const ROOT = '/home/user/sideout-rest', OUT = '/tmp/claude-0/s/044065882602/scratchpad/v153/shots';
(async () => {
  const { chromium } = require('playwright');
  const b = await chromium.launch(), ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e.message || e).slice(0, 300)));
  await p.goto('file://' + path.join(ROOT, 'index.html')); await p.waitForTimeout(500);
  const lang = process.argv[2] || 'fr';
  await p.evaluate(lang => {
    S.me = 'u1'; S.orgMode = { u1: true }; S.lang = lang; LANG = lang;
    const ev = neBuild({ from: '', name: 'Tournoi fictif', date: '2027-01-09', start: '09:00', end: '18:00', courts: 3, days: 1, preset: '', city: '', venue: '', naming: 'name',
      cats: [{ gender: 'Men', type: '6x6', level: 'Intermediate', max: 8 }] });
    syncDays(ev); S.events.push(ev); ui.orgEv = ev.id; ev.capSeen = true;
    genTest(ev, ev.divs[0], 8, 2);
    window.EV = ev; ui.op = 'rules'; go('organize');
  }, lang);
  await p.waitForTimeout(300);
  const state = () => p.evaluate(() => ({ op: ui.op, maxPlay: EV.rules.maxPlay, stale: !!EV.schedStale, shut: JSON.stringify(ui.shut),
    folds: [...document.querySelectorAll('details.card.fold')].map(d => d.dataset.fold + (d.open ? ':open' : ':shut') + ' sub=' + ((d.querySelector('.fsub') || {}).textContent || '')),
    box: (document.querySelector('input[data-act="row3"]') || {}).checked, stepper: !!document.querySelector('[data-k="rules:maxPlay"]') }));
  console.log('1 first visit', JSON.stringify(await state()));
  await p.screenshot({ path: OUT + '/rules-open-' + lang + '.png', fullPage: true });
  /* a schedule exists, then the box is clicked */
  await p.evaluate(() => { capStatusNow(EV); takeWay(EV); buildEvent(EV); render(); });
  await p.click('input[data-act="row3"] + .sw');
  await p.waitForTimeout(300);
  console.log('2 box clicked', JSON.stringify(await state()));
  await p.click('details[data-fold="rules:min"] > summary'); await p.waitForTimeout(400);
  await p.click('details[data-fold="rules:fair"] > summary'); await p.waitForTimeout(400);
  console.log('3 both folded', JSON.stringify(await state()));
  await p.evaluate(() => render()); await p.waitForTimeout(300);
  console.log('4 after a redraw', JSON.stringify(await state()));
  await p.screenshot({ path: OUT + '/rules-folded-' + lang + '.png', fullPage: true });
  await p.click('details[data-fold="rules:fair"] > summary'); await p.waitForTimeout(400);
  await p.click('input[data-act="row3"] + .sw'); await p.waitForTimeout(300);
  console.log('5 box unchecked', JSON.stringify(await state()));
  /* the schedule page with thirds allowed and used */
  await p.evaluate(() => {
    const ev = neBuild({ from: '', name: 'Tournoi fictif 2', date: '2027-01-09', start: '09:00', end: '18:00', courts: 3, days: 1, preset: '', city: '', venue: '', naming: 'name',
      cats: [{ gender: 'Men', type: '6x6', level: 'Intermediate', max: 8 }] });
    syncDays(ev); S.events.push(ev); ui.orgEv = ev.id; ev.capSeen = true; genTest(ev, ev.divs[0], 8, 2); window.EV = ev;
    EV.rules.maxPlay = 3; capStatusNow(EV); takeWay(EV); buildEvent(EV); ui.op = 'schedule'; go('organize'); });
  await p.waitForTimeout(500);
  console.log('6 schedule page', JSON.stringify(await p.evaluate(() => ({ thirds: thirdRuns(EV).length, v: EV.report.v, banners: [...document.querySelectorAll('.banner')].map(x => x.className + ': ' + x.textContent.slice(0, 120)) }))));
  await p.screenshot({ path: OUT + '/schedule-' + lang + '.png', fullPage: false });
  if (errs.length) console.log('PAGE ERRORS: ' + JSON.stringify(errs.slice(0, 5)));
  await b.close();
})();
