const path = require('path');
const ROOT = '/home/user/sideout-rest';
(async () => {
  const { chromium } = require('playwright');
  const b = await chromium.launch(), p = await (await b.newContext()).newPage();
  p.on('pageerror', e => console.log('PAGE ERROR', e.message));
  await p.goto('file://' + path.join(ROOT, 'index.html')); await p.waitForTimeout(500);
  const r = await p.evaluate(() => {
    S.me = 'u1'; S.orgMode = { u1: true };
    const mk = () => { const ev = neBuild({ from: '', name: 'Tournoi fictif', date: '2027-01-09', start: '09:00', end: '18:00', courts: 3, days: 1, preset: '', city: '', venue: '', naming: 'name',
      cats: [{ gender: 'Men', type: '6x6', level: 'Intermediate', max: 8 }] });
      syncDays(ev); S.events.push(ev); ui.orgEv = ev.id; genTest(ev, ev.divs[0], 8, 2); return ev; };
    const say = ev => ({ maxPlay: ev.rules.maxPlay, minWay: ev.minWay, plan: JSON.stringify(ev.divs[0].pools.map(p => p.teams.length)), adv: ev.divs[0].advAll, v: ev.report.v.slice(0, 5) });
    const out = {};
    let ev = mk(); ev.rules.maxPlay = 3; capStatusNow(ev); takeWay(ev); buildEvent(ev); out.checkedFromStart = say(ev);
    ev = mk(); capStatusNow(ev); takeWay(ev); buildEvent(ev); out.unchecked = say(ev);
    ev.rules.maxPlay = 3; capStatusNow(ev); takeWay(ev); buildEvent(ev); out.thenChecked = say(ev);
    return out;
  });
  console.log(JSON.stringify(r, null, 1));
  await b.close();
})();
