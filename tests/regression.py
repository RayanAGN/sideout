#!/usr/bin/env python3
"""Sideout regression checks.

    python3 tests/regression.py            compare with tests/golden.json
    python3 tests/regression.py --update   record the current behaviour as the reference
    python3 tests/regression.py --ui       also compare the HTML of every organizer page (strict: any text change shows)

The app runs in demo mode from index.html (no server). The clock and the random numbers are fixed, so the same code
always gives the same schedules and the same pages. Needs: pip install playwright && playwright install chromium
"""
import asyncio, hashlib, json, pathlib, sys
from playwright.async_api import async_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
GOLDEN = ROOT / 'tests' / 'golden.json'
FIX = ROOT / 'tests' / 'fixtures'
md5 = lambda s: hashlib.md5(s.encode()).hexdigest()[:12]

FREEZE = """(() => { const T0 = 1798812000000, D = Date; class FD extends D { constructor(...a){ if (a.length) super(...a); else super(T0); } static now(){ return T0; } }
  window.Date = FD; let s = 12345; Math.random = () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; })()"""

HELPERS = """() => { S.me = 'u1'; S.orgMode = { u1: true }; S.lang = 'fr'; LANG = 'fr';
  window.RT = {
    load(json){ const ev = JSON.parse(json); ev.org = (myOrgs()[0] || {}).id; S.events.push(ev);
      ev.divs.forEach(d => d.teams.forEach((t, i) => { S.teams[t] = { id: t, name: d.name.split(' ')[0].slice(0, 3) + (i + 1), ev: ev.id, div: d.id, captain: 'u1', players: [], strength: .5, paid: true, at: 1 }; }));
      ui.orgEv = ev.id; return ev; },
    sig(ev, list){ const ms = list || S.matches.filter(m => m.ev === ev.id), di = {}, ti = {}, byId = {}; ev.divs.forEach((d, i) => { di[d.id] = i; d.teams.forEach((t, k) => { ti[t] = i + '.' + k; }); });
      S.matches.concat(list || []).forEach(m => { byId[m.id] = m; }); const day0 = at(dayTs(ev, 0), dayCfg(ev, 0).start), seat = x => !x ? '' : /^[WL]:/.test(x) ? x[0] + ':' + ((byId[x.slice(2)] || {}).label || '?') : x;
      return ms.map(m => [di[m.div], m.stage, m.pool || '', m.label || '', ti[m.home] || seat(m.hs), ti[m.away] || seat(m.as), ti[m.ref] || '', Math.round((m.start - day0) / 60000), m.court, mLen(m) / 60000].join(',')).sort().join(';'); },
    stats(ev){ const ms = S.matches.filter(m => m.ev === ev.id), ov = (a, b) => a.start < mEnd(b) && b.start < mEnd(a), day0 = at(dayTs(ev, 0), dayCfg(ev, 0).start);
      return { matches: ms.length, courtClash: ms.filter(a => ms.some(b => a !== b && a.court === b.court && ov(a, b))).length,
        teamClash: ms.filter(a => ms.some(b => a !== b && ov(a, b) && [a.home, a.away].filter(Boolean).some(t => [b.home, b.away, b.ref].includes(t)))).length,
        poolNoRef: ms.filter(m => m.stage === 'pool' && !m.ref).length, endMin: Math.round((Math.max(...ms.map(mEnd)) - day0) / 60000) }; } }; }"""

SCREENS = """() => { const r = {}, app = () => document.querySelector('#app').innerHTML, M = () => document.querySelector('#modal').innerHTML;
  const shot = (k, f) => { try { f(); r[k] = (app() + '|' + M()).split(APP_VERSION).join('VERSION'); } catch (e) { r[k] = 'error: ' + e.message; } close(); };
  shot('home', () => go('home')); shot('me', () => go('me'));
  S.events.forEach((ev, i) => {
    ['divisions', 'schedule', 'standings', 'playoffs', 'live', 'myteam'].forEach(t => shot('ev' + i + '/' + t, () => { ui.tab[ev.id] = t; go('ev', ev.id); }));
    if (!isAdmin(ev.org)) return; ui.orgEv = ev.id; ui.odiv = ev.divs[0].id;
    ['home', 'info', 'courts', 'cats', 'cat', 'rules', 'cap', 'teams', 'schedule', 'scores', 'announce'].forEach(op => shot('org' + i + '/' + op, () => { ui.op = op; go('organize'); }));
  });
  const ev = S.events.find(e => S.matches.some(m => m.ev === e.id)), m = S.matches.find(x => x.ev === ev.id), t = ev.divs[0].teams[0];
  [['authModal', []], ['notesModal', []], ['newEvModal', []], ['calModal', [ev]], ['matchModal', [m.id]], ['scoreModal', [m.id]], ['teamModal', [t]],
   ['registerModal', [ev.id]], ['orgModal', [ev.org]], ['payModal', [ev.id]]].forEach(([f, a]) => shot('modal/' + f, () => window[f](...a)));
  return r; }"""

async def page_for(pw):
    b = await pw.chromium.launch(); pg = await b.new_page(viewport={'width': 1280, 'height': 900}); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)[:300])); await pg.add_init_script(FREEZE)
    await pg.goto('file://' + str(ROOT / 'index.html')); await pg.wait_for_timeout(700); await pg.evaluate(HELPERS)
    return b, pg, errs

async def run(ui):
    out = {}
    async with async_playwright() as pw:
        # 1. the app starts and every page of the demo data draws
        b, pg, errs = await page_for(pw)
        out['version'] = await pg.evaluate('APP_VERSION')
        out['pages'] = await pg.evaluate("""() => { const r = {}, ev = S.events.find(e => isAdmin(e.org) && !e.started) || S.events.find(e => isAdmin(e.org)); ui.orgEv = ev.id; ui.odiv = ev.divs[0].id;
          ['home','info','courts','cats','cat','rules','cap','teams','schedule','scores','announce'].forEach(op => { try { ui.op = op; go('organize'); r['organize/' + op] = document.querySelector('#app').innerText.length > 50 ? 'ok' : 'empty'; } catch (e) { r['organize/' + op] = 'error: ' + e.message; } });
          ['home','me'].forEach(v => { try { go(v); r[v] = document.querySelector('#app').innerText.length > 20 ? 'ok' : 'empty'; } catch (e) { r[v] = 'error: ' + e.message; } }); return r; }""")
        if ui:
            # every screen of the demo data, as a player and as an organizer (before and after the start), and every window that opens
            # with no choice to make first: the net under the page cleanup (any change of HTML shows)
            shots = await pg.evaluate(SCREENS); out['screens'] = {k: md5(v) for k, v in shots.items()}
            out['screenErrors'] = {k: v[:120] for k, v in shots.items() if v.startswith('error:') or len(v) < 200}
        out['bootErrors'] = errs[:]; await b.close()
        # 18.153 (Rayan, 26 Dec. 2026: « Oublie pas de rajouter l'option des 3 matchs de suite pour faire marcher l'horaire pour les modifications »; review of the box): on a day
        # too full (8 teams, 3 courts) « Why this schedule » offers « Allow 3 matches in a row » with its gain, « Appliquer » checks the box and the day ends earlier, « Annuler »
        # puts the box and the schedule back, and the box ticked by hand then « Generate » gives the same day; the option shows even with none of its reasons on screen (16 teams, 6 courts)
        b, pg, errs = await page_for(pw)   # its own page: the test teams it makes would shift the random numbers of the steps above
        out['allow3'] = await pg.evaluate("""() => { const mk = (n, courts) => { const ev = neBuild({ from: '', name: 'allow3', date: '2027-03-06', start: '09:00', end: '17:00', courts, days: 1, preset: '', city: '', venue: '', naming: 'name',
              cats: [{ gender: 'Men', type: '6x6', level: 'Intermediate', max: n }] }); syncDays(ev); S.events.push(ev); ui.orgEv = ev.id; ev.capSeen = true; genTest(ev, ev.divs[0], n, 2); takeWay(ev); generate(ev); return ev; };
          const ms = ev => S.matches.filter(m => m.ev === ev.id), end = ev => hm(Math.max(...ms(ev).map(mEnd))), drop = ev => { S.events = S.events.filter(x => x !== ev); S.matches = S.matches.filter(m => m.ev !== ev.id); ui.jx = ui.chg = null; };
          const offered = ev => { ui.jx = null; const x = jState(ev); x.opts.forEach(o => { x.res[o.id] = jTry(ev, [o.id], x.opts); }); return { shown: justifyCard(ev).includes(T('Allow 3 matches in a row')), gain: jGain(x.base, x.res.maxPlay) / 60000 }; };
          const ev = mk(8, 3), r = { before: end(ev) }; Object.assign(r, offered(ev)); r.untouched = end(ev) === r.before && !thirdsAllowed(ev);
          ui.jx.on = ['maxPlay']; jApply(ev); Object.assign(r, { after: end(ev), box: thirdsAllowed(ev), thirds: thirdsInRow(ev, ms(ev)).length, hard: schedViolations(ev, ms(ev)).length, banner: !!ui.chg });
          chgUndo(ev); Object.assign(r, { undone: end(ev), boxUndone: thirdsAllowed(ev) });
          ev.rules.maxPlay = ALLOWED_IN_ROW; ev.schedStale = true; takeWay(ev); generate(ev); r.byHand = end(ev); drop(ev);
          const big = mk(16, 6); r.noReason = offered(big); r.noReason.kinds = J_KINDS.filter(k => ui.jx.days.some(d => d && d.gaps.some(g => g.kind === k))); drop(big); return r; }""")
        out['allow3']['errors'] = errs[:]; await b.close()
        # 18.154 (Rayan, 3 categories of 8 on 6 courts with the app's own settings): no window about the playoffs after « Generate »;
        # « Why this schedule » offers one round less in the main brackets, with its real end, and keeps the promised matches
        b, pg, errs = await page_for(pw)
        out['smallerMain'] = await pg.evaluate("""async () => { const ev = neBuild({ from: '', name: 'main', date: '2027-03-06', start: '09:00', end: '18:00', courts: 6, days: 1, preset: '', city: '', venue: '', naming: 'name',
              cats: ['Coed', 'Men', 'Women'].map(gender => ({ gender, type: '4x4', level: 'Intermediate', max: 8 })) }); syncDays(ev); S.events.push(ev); ui.orgEv = ev.id; ev.capSeen = true; ev.divs.forEach((d, i) => genTest(ev, d, 8, i + 1));
          const ms = () => S.matches.filter(m => m.ev === ev.id), end = () => hm(Math.max(...ms().map(mEnd))), low = () => Math.min(...ev.divs.map(d => guarantee(d).low));
          ui.op = 'schedule'; go('organize'); document.querySelector('[data-act="build"]').click(); await new Promise(r => setTimeout(r, 6000));
          const r = { before: end(), promised: low(), asked: /manquent de terrains|lack courts/.test(document.body.textContent) };
          const x = jState(ev), o = x.opts.find(y => y.id === 'main:all'); if (!o) return r; x.res[o.id] = jTry(ev, [o.id], x.opts); r.gain = jGain(x.base, x.res[o.id]) / 60000;
          x.on = [o.id]; jApply(ev); Object.assign(r, { after: end(), kept: low(), main: ev.divs.map(mainSeats), cons: ev.divs.map(consSeats), hard: schedViolations(ev, ms()).length }); chgUndo(ev); r.undone = [end(), ...ev.divs.map(mainSeats)];
          const one = neBuild({ from: '', name: 'main10', date: '2027-03-06', start: '09:00', end: '17:00', courts: 4, days: 1, preset: '', city: '', venue: '', naming: 'name', cats: [{ gender: 'Men', type: '6x6', level: 'Intermediate', max: 10 }] });
          syncDays(one); S.events.push(one); ui.orgEv = one.id; one.capSeen = true; genTest(one, one.divs[0], 10, 1); takeWay(one); generate(one); ui.jx = null; const y = jState(one), q = y.opts.find(z => z.id.startsWith('main:'));
          y.res[q.id] = jTry(one, [q.id], y.opts); r.shown = jUseful(y, q) && justifyCard(one).includes(q.say); return r; }""")
        out['smallerMain']['errors'] = errs[:]; await b.close()
        # 2. schedules of the fixtures
        out['schedule'] = {}
        for f in sorted(FIX.glob('*.json')):
            b, pg, errs = await page_for(pw)
            r = await pg.evaluate("([j]) => { const ev = RT.load(j); buildEvent(ev); return Object.assign(RT.stats(ev), { sig: RT.sig(ev) }); }", [f.read_text()])
            r['sig'] = md5(r['sig']); r['errors'] = errs[:]; out['schedule'][f.stem] = r
            if f.stem == 'big-10-courts':
                # the pages are always drawn (drawing a page settles a few things, so the checks below see the same state with or without --ui);
                # their HTML is compared only with --ui
                pages = await pg.evaluate("""() => { const ev = OEV0(), r = {}; ui.odiv = ev.divs[0].id; ['home','info','courts','cats','cat','rules','cap','teams','schedule'].forEach(op => { ui.op = op; go('organize'); r[op] = document.querySelector('#app').innerHTML; }); return r; }""")
                if ui: out['ui'] = {k: md5(v) for k, v in pages.items()}
                # 3. one category redone, the others frozen
                out['redoCategory'] = await pg.evaluate("""() => { const ev = OEV0(), d = ev.divs[0], others = () => RT.sig(ev, S.matches.filter(m => m.ev === ev.id && m.div !== d.id)), before = others();
                  d.plan[2].games = 5; const p = relayApply(ev, d); return Object.assign(RT.stats(ev), { placed: p.n, othersUntouched: others() === before, sig: RT.sig(ev) }); }""")
                out['redoCategory']['sig'] = md5(out['redoCategory']['sig'])
                # 4. an absent team: adjust, then the 3-set option on another pool
                out['absent'] = await pg.evaluate("""() => { const ev = OEV0(), d = ev.divs[2], pool = d.pools[2], X = pool.teams[5]; absentTeam(ev, d, X);
                  const left = ev.divs[2].pools[2].teams, games = left.map(t => S.matches.filter(m => m.ev === ev.id && m.stage === 'pool' && (m.home === t || m.away === t)).length);
                  return Object.assign(RT.stats(ev), { gamesPerTeam: [...new Set(games)].sort().join('/'), sig: RT.sig(ev) }); }""")
                out['absent']['sig'] = md5(out['absent']['sig'])
                # a pool in 3 sets is only offered when it fits in the pool's own court time: with one court per referee team a pool
                # of 5 has its court for ten rounds (with two it plays on two courts at once and the 3 sets no longer fit). The
                # tournament is built that way for this step only (simulate puts everything back), in the first pool that offers it.
                out['absent3Sets'] = await pg.evaluate("""() => { const ev = OEV0(); return simulate({ ev, deep: true }, () => {
                  ev.rules.refCourts = 1; buildEvent(ev); let p = null, where = '';
                  for (let i = 0; i < ev.divs.length && !p; i++) for (let j = 0; j < ev.divs[i].pools.length && !p; j++) {
                    const X = ev.divs[i].pools[j].teams[4]; if (!X || !absent3Plan(ev, ev.divs[i], X, false)) continue;
                    p = absent3Plan(ev, ev.divs[i], X, true); where = (i + 1) + '/' + (j + 1); }
                  return p ? Object.assign(RT.stats(ev), { where, format: p.key, minutes: p.L, placed: p.placed.length, sig: RT.sig(ev) }) : { offered: false }; }); }""")
                if 'sig' in out['absent3Sets']: out['absent3Sets']['sig'] = md5(out['absent3Sets']['sig'])
                # 4b. (18.81, Rayan) started, then a longer pool match and one court less: what is under way stays, the rest adjusts
                out['adjustStarted'] = await pg.evaluate("""() => { const ev = OEV0(), all = () => S.matches.filter(m => m.ev === ev.id), ms = all().sort((a, b) => a.start - b.start), cut = ms[Math.floor(ms.length / 3)].start;
                  ms.forEach(m => { if (m.start < cut) m.live = [[1, 0]]; }); const fz = () => RT.sig(ev, all().filter(m => m.live)), before = fz(); ev.started = true;
                  stepField('ev:slot', 2); ev.dayCfg.forEach((c, i) => stepField('day:' + i + ':courts', -1)); const p = adjustApply(ev), num = c => +String(c).replace(/\\D/g, '') || 0;
                  const over = all().filter(m => !m.live && num(m.court) > dayCfg(ev, schedDay(ev, m.start)).courts).length, r = Object.assign(RT.stats(ev), { n: p.n, moved: p.moved, frozenUntouched: fz() === before, overCourts: over, sig: RT.sig(ev) });
                  all().forEach(m => { delete m.live; }); return r; }""")
                out['adjustStarted']['sig'] = md5(out['adjustStarted']['sig'])
            await b.close()
        # 5. capacity: what fits in 4 courts from 9:00 to 21:00
        b, pg, errs = await page_for(pw)
        out['capacity'] = await pg.evaluate("""() => { ui.nev = { name: 'cap', date: '2027-03-06', start: '09:00', end: '21:00', days: 1, courts: 4, venue: '', city: '', preset: 'indoor', type: '6x6', genders: ['Coed', 'Men'],
            cats: ['Coed', 'Men'].map(g => ({ gender: g, level: 'Intermediate', type: '6x6', max: 16 })) };
          const r = {}; [9, 10, 11, 12].forEach(n => { r[n] = {}; ['po', 'pool'].forEach(mode => { const p = capProbe(() => neBuild(ui.nev), [n, n], false, mode); r[n][mode] = p ? [Math.round((p.end - p.closeT) / 60000), Math.min(...p.gu.map(g => g[0]))] : null; }); }); return r; }""")   # per way of keeping the promise: [minutes after closing, matches every team is sure to play]
        # issue #8 (18.70): « Whichever ends first » keeps the earlier of the two ways for the current maximums, and takeWay applies it
        out['wayFirst'] = await pg.evaluate("""() => { const d = { from: '', name: 'way', date: '2027-03-06', start: '09:00', end: '18:00', courts: 10, days: 1, preset: 'indoor', city: '', venue: '', naming: 'name',
            cats: ['Coed', 'Men'].map(g => ({ gender: g, type: '4x4', level: 'Intermediate', max: 8 })) };
          const ev = neBuild(d); ev.slot = 45; ev.minWay = ''; ev.divs.forEach(x => { x.minMode = 'pool'; x.maxAuto = false; }); S.events.push(ev);
          const forced = capProbe(capSrc(ev.id).mk, [8, 8], false, 'pool');
          CAPST.key = ''; const v = capStatusNow(ev), before = ev.divs.map(x => x.minMode); takeWay(ev); const after = ev.divs.map(x => x.minMode);
          S.events = S.events.filter(x => x !== ev); return { end: v && v.end ? fTime(v.end) : null, poolEnd: forced ? fTime(forced.end) : null, earlier: !!(v && forced && v.end < forced.end), way: v && v.way || null, before, after }; }""")
        # issue #11 (18.70): the « Same as before » chip of a round also needs the same length as the round before
        out['sameChip'] = await pg.evaluate("""() => { const ev = neBuild({ from: '', name: 'chip', date: '2027-03-06', start: '09:00', end: '18:00', courts: 4, days: 1, preset: 'indoor', city: '', venue: '', naming: 'name',
            cats: [{ gender: 'Coed', type: '4x4', level: 'Intermediate', max: 8 }] }); const d = ev.divs[0]; d.advAll = 4; S.events.push(ev);
          d.rfmt = Object.assign({}, d.rfmt, { f: d.rfmt.sf }); d.rdur = Object.assign({}, d.rdur, { f: roundMin(d, 'sf') });
          const chips = () => { const box = document.createElement('div'); box.innerHTML = fmtRows(ev, d, 'po'); return Object.fromEntries([...box.querySelectorAll('button.fline[data-k]')].map(x => [x.dataset.k, /Comme la précédente|Same as before/.test(x.textContent)])); };
          const same = chips(); d.rdur.f = roundMin(d, 'sf') + 5; const longer = chips();
          S.events = S.events.filter(x => x !== ev); return { same, longer }; }""")
        # review of 18.73: a category with pools chosen on its page keeps them (promiseChanged) and is named under the way (18.123: on Schedule rules)
        out['ownPools'] = await pg.evaluate("""() => { const ev = neBuild({ from: '', name: 'own', date: '2027-03-06', start: '09:00', end: '18:00', courts: 4, days: 1, preset: 'indoor', city: '', venue: '', naming: 'name',
            cats: ['Coed', 'Men'].map(g => ({ gender: g, type: '4x4', level: 'Intermediate', max: 8 })) }); S.events.push(ev); const [a, b] = ev.divs;
          a.plan = [{ size: 4, games: 0, cross: false, seq: null }, { size: 4, games: 0, cross: false, seq: null }]; delete a.planAuto; a.minMode = 'po'; ev.minWay = 'pool'; promiseChanged(ev);
          ui.orgEv = ev.id; const html = pRules(ev); S.events = S.events.filter(x => x !== ev);
          return { own: [ownPools(a), ownPools(b)], keptMode: a.minMode, named: html.includes(esc(a.name) + ' : ') || html.includes(esc(a.name) + ':'), otherNamed: html.includes(esc(b.name) + ' : ') }; }""")
        # issue #6 (Rayan: always): a blank tournament fits its maximums in the background right after creation, even if edited meanwhile
        await pg.evaluate("""() => { const ev = neBuild({ from: '', name: 'bg', date: '2027-03-06', start: '09:00', end: '18:00', courts: 4, days: 1, preset: 'indoor', city: '', venue: '', naming: 'name',
            cats: ['Coed', 'Men'].map(g => ({ gender: g, type: '4x4', level: 'Intermediate', max: 16 })) }); S.events.push(ev); ui.orgEv = ev.id; ui.op = 'cap'; go('organize');
          capKick(ev.id); ui.cap.bg = true; window.BGEV = ev; }""")
        await pg.wait_for_timeout(800); await pg.evaluate("() => { BGEV.name = 'bg edited'; }")
        for _ in range(60):
            await pg.wait_for_timeout(500)
            if await pg.evaluate("() => BGEV.divs.every(d => d.max !== 16)"): break
        out['bgMax'] = await pg.evaluate("() => { const r = { max: BGEV.divs.map(d => d.max), bg: !!(ui.cap && ui.cap.bg) }; S.events = S.events.filter(x => x !== BGEV); return r; }")
        # Rayan (10 Dec.): a half-filled form asks before closing (leaveModal), an untouched one closes at once
        out['leaveGuard'] = await pg.evaluate("""() => { ui.nev = null; newEvModal(); const r = {}; leaveModal(); r.untouched = !$('#modal').innerHTML;
          ui.nev = null; newEvModal(); const n = $('#ne-name'); n.value = 'Half done'; n.dispatchEvent(new Event('input', { bubbles: true })); leaveModal();
          r.asked = !!$('.guardbar'); r.kept = $('#ne-name') && $('#ne-name').value; $('[data-act=guardStay]').click(); r.stayGone = !$('.guardbar'); r.stillOpen = !!$('#modal').innerHTML;
          close(); r.flags = [ui.modalGuard, ui.modalDirty]; return r; }""")
        out['capacityErrors'] = errs[:]; await b.close()
        # 6. a last day that runs past midnight: every match is in the grid (18.41: the matches after midnight were left out)
        b, pg, errs = await page_for(pw)
        out['pastMidnight'] = await pg.evaluate("""() => { S.me = 'u1'; S.orgMode = { u1: true }; const G = ['Coed', 'Men', 'Women'];
          ui.nev = { name: 'late', date: '2027-03-06', start: '09:00', end: '21:00', days: 1, courts: 4, venue: '', city: '', preset: 'indoor', type: '6x6', genders: G, cats: G.map(g => ({ gender: g, level: 'Intermediate', type: '6x6', max: 16 })) };
          const ev = neBuild(ui.nev); S.events.push(ev); ui.nev = null;
          [5, 8, 7].forEach((n, i) => { const d = ev.divs[i]; d.teams = []; d.pools = []; for (let k = 0; k < n; k++){ const id = 'pm' + i + '_' + k; S.teams[id] = { id, name: 'P' + i + '.' + k, ev: ev.id, div: d.id, captain: S.me, players: [], strength: .5, paid: true, at: 1 }; d.teams.push(id); } makePools(d); });
          ev.divs[0].plan = [{ size: 5, cross: false, games: 0, fmt: 'f3-25-15' }]; ev.divs[1].plan = [{ size: 8, cross: false, games: 4 }]; ev.divs[2].plan = [{ size: 7, cross: false, games: 4 }];
          syncDays(ev); buildEvent(ev); ui.orgEv = ev.id; ui.op = 'schedule'; go('organize');
          const ms = S.matches.filter(m => m.ev === ev.id), day0 = at(dayTs(ev, 0), dayCfg(ev, 0).start);
          return { matches: ms.length, afterMidnight: ms.filter(m => m.start >= day0 - (day0 - midnight(day0)) + DAY).length, inGrid: document.querySelectorAll('#app .gbody[data-id]').length }; }""")
        # 7. a time typed on the keyboard at human pace is saved as typed (18.41: "1030" became 03:00, then 00:00)
        await pg.evaluate("() => { ui.op = 'courts'; go('organize'); }"); await pg.wait_for_timeout(300)
        await pg.click('#dc-s-0'); await pg.wait_for_timeout(150)
        for k in '1030a': await pg.keyboard.press(k); await pg.wait_for_timeout(450)
        await pg.keyboard.press('Tab'); await pg.wait_for_timeout(200)
        stored_on_tab = await pg.evaluate("() => JSON.parse(localStorage.getItem(KEY)).events.find(e => e.id === ui.orgEv).dayCfg[0].start")   # Tab keeps the focus in the field: nothing redraws, so this is what a reload would show
        await pg.mouse.click(5, 300); await pg.wait_for_timeout(700)
        out['typedTime'] = await pg.evaluate("() => ({ typed: '10:30 AM', saved: evById(ui.orgEv).dayCfg[0].start, shown: (document.querySelector('#dc-s-0') || {}).value, stored: JSON.parse(localStorage.getItem(KEY)).events.find(e => e.id === ui.orgEv).dayCfg[0].start })")
        out['typedTime']['storedOnTab'] = stored_on_tab   # 18.50: a time typed then Tab was lost on reload
        out['lateErrors'] = errs[:]; await b.close()
        # 8. guaranteed matches (18.42): the capacity card only offers what gives every team 4 matches, and the real schedule of the
        #    option it picked ends when the card said and keeps the promise
        b, pg, errs = await page_for(pw)
        await pg.evaluate("""() => { S.me = 'u1'; S.orgMode = { u1: true }; const G = ['Coed', 'Men'];
          ui.nev = { name: 'promise', date: '2027-03-06', start: '09:00', end: '18:00', days: 1, courts: 4, venue: '', city: '', preset: 'indoor', type: '6x6', genders: G, cats: G.map(g => ({ gender: g, level: 'Intermediate', type: '6x6', max: 16 })) };
          const ev = neBuild(ui.nev); S.events.push(ev); ui.nev = null; ui.orgEv = ev.id; ui.op = 'cap'; go('organize'); }""")   # 18.116: the capacity has its own page
        # up to 3 minutes: the search runs in the background, and a slow machine (GitHub's) needed more than the 30 s first allowed
        # The search runs twice: the first one sets the maximums to what fits, which starts a second one a few milliseconds later
        # with an empty list. A look that fell between the two read no option (1 run in 10 on a busy machine, 14 Dec. 2026), so the
        # search counts as finished only when two looks in a row say so.
        calm = 0
        for _ in range(720):
            await pg.wait_for_timeout(250)
            calm = calm + 1 if await pg.evaluate("() => !!ui.cap && !ui.cap.run && !!ui.cap.opts.length") else 0
            if calm >= 2: break
        out['guaranteed'] = await pg.evaluate("""() => { const ev = evById(ui.orgEv), c = ui.cap, day0 = at(dayTs(ev, 0), dayCfg(ev, 0).start), mins = t => Math.round((t - day0) / 60000);
          const r = { promise: ev.minGames, options: c.opts.map(o => [o.nPer, o.mode, mins(o.end), Math.min(...o.gu.map(g => g[0]))]), maximums: ev.divs.map(d => d.max) };
          ev.divs.forEach((d, i) => { for (let k = 0; k < d.max; k++){ const id = 'gm' + i + '_' + k; S.teams[id] = { id, name: 'G' + i + '.' + k, ev: ev.id, div: d.id, captain: S.me, players: [], strength: .5, paid: true, at: 1 }; d.teams.push(id); } });
          buildEvent(ev); const ms = S.matches.filter(m => m.ev === ev.id);
          return Object.assign(r, { pools: ev.divs.map(d => d.pools.map(p => p.teams.length)), realEnd: mins(Math.max(...ms.map(mEnd))), realSure: Math.min(...ev.divs.map(d => guarantee(d).low)), stats: RT.stats(ev) }); }""")
        # 9. the score window (18.48): the quick button writes the winner's points only, and a set with one side empty is refused
        out['scoreEntry'] = await pg.evaluate("""() => { const ev = evById(ui.orgEv); ev.date = at(midnight(Date.now()), '00:00'); syncDays(ev); startEv(ev);
          const m = S.matches.filter(x => x.ev === ev.id && x.home).sort((a, b) => a.start - b.start)[0]; scoreModal(m.id);
          const q = (i, sd) => document.querySelector('[data-act="quick"][data-i="' + i + '"][data-side="' + sd + '"]').click(), v = () => [0, 1].map(i => [document.querySelector('#s' + i + '0').value, document.querySelector('#s' + i + '1').value].join('-')).join(' ');
          const r = {}; q(0, 0); r.quickOnEmpty = v(); document.querySelector('[data-act="submitScore"]').click(); r.halfSetRefused = !played(m) && document.querySelector('#scoreErr').hidden === false;
          document.querySelector('#s01').value = '20'; document.querySelector('#s11').value = '24'; q(1, 0); r.pastTheTarget = v(); document.querySelector('[data-act="submitScore"]').click(); r.saved = setsText(m.sets); return r; }""")
        out['guaranteedErrors'] = errs[:]; await b.close()
        # 11. a captain withdraws his team while registration is open (18.78, Rayan): the first waiting team takes the spot at once (18.79), organizers are told
        b, pg, errs = await page_for(pw)
        out['withdraw'] = await pg.evaluate("""async () => { const ev = neBuild({ from: '', name: 'wd', date: '2027-03-06', start: '09:00', end: '18:00', courts: 4, days: 1, preset: 'indoor', city: '', venue: '', naming: 'name',
            cats: [{ gender: 'Coed', type: '4x4', level: 'Intermediate', max: 1 }] }); ev.org = 'o1'; ev.regOpen = true; ev.regEnd = Date.now() + 30 * DAY; S.events.push(ev); const d = ev.divs[0];
          S.teams.wa = { id: 'wa', name: 'Mine', ev: ev.id, div: d.id, captain: 'u3', players: ['u3', 'u6'], strength: .5, paid: true, at: 1 };
          S.teams.wb = { id: 'wb', name: 'Waiting', ev: ev.id, div: d.id, captain: 'u5', players: ['u5'], strength: .5, paid: true, at: 2 }; d.teams = ['wa']; d.wait = ['wb'];
          const shown = who => { S.me = who; ui.reg = null; registerModal(ev.id, 'wa'); const v = !!document.querySelector('[data-act=cancelReg]'); close(); return v; };
          const r = { captain: shown('u3'), player: shown('u6') }; ev.regOpen = false; r.closed = shown('u3'); ev.regOpen = true; S.me = 'u3';
          const n0 = S.notes.length; await withdrawTeam(ev, 'wa');
          r.after = { teams: d.teams, wait: d.wait, card: !!S.teams.wa, notes: S.notes.slice(0, S.notes.length - n0).map(n => n.to + ':' + n.k).sort() };
          try { await withdrawTeam(ev, 'wa'); r.again = 'ok'; } catch (e) { r.again = e.message; }
          S.me = 'u5'; S.matches.push({ id: 'mwd', ev: ev.id, div: d.id, home: 'wb', away: null, ref: null, start: Date.now(), court: 'Court 1', stage: 'pool', sets: [], log: [] });
          try { await withdrawTeam(ev, 'wb'); r.scheduled = 'ok'; } catch (e) { r.scheduled = e.message; } S.matches = S.matches.filter(m => m.id !== 'mwd'); return r; }""")
        # 12. « Never change the net » (15 Dec. 2026): a match moved by hand to a court of another net height is counted on the schedule
        #     as it is and said at the top of the schedule page (the count was read from a field the builder no longer writes)
        out['netWarning'] = await pg.evaluate("""() => { S.me = 'u1'; const ev = neBuild({ from: '', name: 'nets', date: '2027-03-06', start: '09:00', end: '18:00', courts: 4, days: 1, preset: 'indoor', city: '', venue: '', naming: 'name',
            cats: ['Men', 'Women'].map(g => ({ gender: g, type: '2x2', level: 'Intermediate', max: 6 })) }); ev.org = (myOrgs()[0] || {}).id; S.events.push(ev);
          ev.divs.forEach((d, i) => { for (let k = 0; k < 6; k++){ const id = 'nw' + i + '_' + k; S.teams[id] = { id, name: 'N' + i + '.' + k, ev: ev.id, div: d.id, captain: S.me, players: [], strength: .5, paid: true, at: 1 }; d.teams.push(id); } });
          ev.netMode = 'never'; buildEvent(ev); const ms = S.matches.filter(m => m.ev === ev.id), r = { asBuilt: netOff(ev) };
          ms.find(m => m.div === ev.divs[0].id).court = ms.find(m => m.div === ev.divs[1].id).court; r.afterMove = netOff(ev);
          ui.orgEv = ev.id; ui.op = 'schedule'; go('organize'); r.said = document.querySelector('#app').innerHTML.includes(T('{0} matches are on a court of another net height: not enough courts to keep the nets apart.', 1));
          return r; }""")
        # 13. the courts one referee team covers (15 Dec. 2026): with « each team takes 2 courts » the number kept is the number shown
        #     and used, and the stepper cannot go below 2 (it showed 2 while 1 was kept, and its minus button did nothing)
        out['refCourts'] = await pg.evaluate("""() => { const ev = evById(ui.orgEv), tap = (act, v, k) => { const b = document.createElement('button'); b.dataset.act = act; b.dataset.v = v; if (k) b.dataset.k = k; document.querySelector('#app').appendChild(b); b.click(); };
          const now = () => [ev.rules.refCourts, refCap(ev)], r = {}; ev.rules.refCourts = 1; ev.rules.refPair = false; r.one = now();
          tap('refPair', '1'); r.pairOn = now(); tap('stp', '-1', 'rules:refCourts'); r.minus = now(); tap('stp', '1', 'rules:refCourts'); r.plus = now();
          /* with the switch on, the card never recommends 1 court (the stepper cannot reach it) and keeps the number it uses */
          refMissing(ev, 1); const adv = refAdvice(ev);
          r.advice = [adv.includes(T('Recommended: each referee team covers 1 court at a time. There are enough free teams to referee every match.')), ev.rules.refCourts === refCap(ev)];
          tap('refPair', '0'); r.pairOff = now(); return r; }""")
        out['withdrawErrors'] = errs[:]; await b.close()
        # 10. real-data mode, signed in, no server reachable (18.76, #21): the first page draws and the start still tries the server
        b = await pw.chromium.launch(); pg = await b.new_page(viewport={'width': 800, 'height': 812}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)[:300])); await pg.add_init_script(FREEZE)
        await pg.route('**/*', lambda r: r.continue_() if r.request.url.startswith('file:') else r.abort())
        await pg.goto('file://' + str(ROOT / 'index.html')); await pg.wait_for_timeout(300)
        await pg.evaluate("localStorage.setItem('sideout-mode', 'live')"); await pg.reload(); await pg.wait_for_timeout(400)
        await pg.evaluate("() => { S.me = 'u-live'; S.users['u-live'] = { id: 'u-live', name: 'Live', first: 'Live', last: '' }; save(); }")
        await pg.reload(); await pg.wait_for_timeout(1200)
        out['liveBoot'] = { 'drawn': len(await pg.inner_text('main')) > 0, 'errors': errs[:] }
        # a first drawing that throws (here a broken saved copy) must not keep the start from reaching for the server (its "could not reach" toast)
        await pg.evaluate("() => { const o = JSON.parse(localStorage.getItem(KEY)); o.notes = 'broken'; localStorage.setItem(KEY, JSON.stringify(o)); }")
        await pg.reload(); await pg.wait_for_timeout(1200)
        out['liveBoot']['serverTriedAfterThrow'] = await pg.evaluate("() => document.body.innerText.includes(T('Could not reach the Sideout server. Check your connection.'))"); await b.close()
    return out

def main():
    ui = '--ui' in sys.argv; out = asyncio.run(run(ui))
    if '--update' in sys.argv or not GOLDEN.exists():
        keep = json.loads(GOLDEN.read_text()) if GOLDEN.exists() else {}
        for k in ('ui', 'screens', 'screenErrors'):
            if not ui and k in keep: out[k] = keep[k]
        GOLDEN.write_text(json.dumps(out, indent=1, ensure_ascii=False) + '\n'); print('reference recorded for version', out['version']); return 0
    gold = json.loads(GOLDEN.read_text()); bad = []
    for k in sorted(set(gold) | set(out)):
        if k == 'version' or (k in ('ui', 'screens', 'screenErrors') and not ui): continue
        if gold.get(k) != out.get(k): bad.append(k)
    for k in bad:
        if k == 'screens': print('DIFFERENT: screens', sorted(x for x in set(gold.get(k) or {}) | set(out.get(k) or {}) if (gold.get(k) or {}).get(x) != (out.get(k) or {}).get(x))); continue
        print('DIFFERENT:', k, '\n  reference:', json.dumps(gold.get(k), ensure_ascii=False)[:600], '\n  now:      ', json.dumps(out.get(k), ensure_ascii=False)[:600])
    g = out['guaranteed']
    hard = [k for k in ('bootErrors', 'capacityErrors', 'lateErrors', 'guaranteedErrors', 'withdrawErrors') if out.get(k)] + (['scoreEntry'] if out['scoreEntry']['quickOnEmpty'] != '25- -' or not out['scoreEntry']['halfSetRefused'] else []) + (['guaranteed'] if not g['options'] or g['realSure'] < g['promise'] or g['realEnd'] != g['options'][0][2] or any(o[3] < g['promise'] for o in g['options']) or g['stats']['courtClash'] or g['stats']['teamClash'] else []) + (['leaveGuard'] if out['leaveGuard'] != {'untouched': True, 'asked': True, 'kept': 'Half done', 'stayGone': True, 'stillOpen': True, 'flags': ['', False]} else []) + (['bgMax'] if 16 in out['bgMax']['max'] else []) + (['withdraw'] if not out['withdraw']['captain'] or out['withdraw']['player'] or out['withdraw']['closed'] or out['withdraw']['after']['teams'] != ['wb'] or out['withdraw']['after']['wait'] or out['withdraw']['after']['card'] or out['withdraw']['again'] != 'not your team' or out['withdraw']['scheduled'] != 'schedule' else []) + (['liveBoot'] if out['liveBoot'] != {'drawn': True, 'errors': [], 'serverTriedAfterThrow': True} else []) + (['ownPools'] if out['ownPools']['own'] != [True, False] or out['ownPools']['keptMode'] != 'po' or not out['ownPools']['named'] or out['ownPools']['otherNamed'] else []) + (['sameChip'] if not out['sameChip']['same'].get('f') or out['sameChip']['longer'].get('f') else []) + (['wayFirst'] if not out['wayFirst']['way'] or not out['wayFirst']['earlier'] or out['wayFirst']['before'] != ['pool', 'pool'] or out['wayFirst']['after'] != out['wayFirst']['way'] else []) + (['allow3'] if not (lambda a: a['shown'] and a['gain'] > 0 and a['untouched'] and a['after'] < a['before'] and a['box'] and a['thirds'] and not a['hard'] and a['banner'] and a['undone'] == a['before'] and not a['boxUndone'] and a['byHand'] == a['after'] and a['noReason']['shown'] and a['noReason']['gain'] > 0 and not a['errors'])(out['allow3']) else []) + (['smallerMain'] if not (lambda a: not a['asked'] and a['gain'] > 0 and a['shown'] and a['after'] < a['before'] and a['kept'] >= a['promised'] and a['main'] == [4] * 3 and a['cons'] == [4] * 3 and not a['hard'] and a['undone'] == [a['before'], 8, 8, 8] and not a['errors'])(out['smallerMain']) else []) + (['pastMidnight'] if out['pastMidnight']['inGrid'] != out['pastMidnight']['matches'] else []) + (['typedTime'] if out['typedTime']['saved'] != '10:30' or out['typedTime']['stored'] != '10:30' or out['typedTime']['storedOnTab'] != '10:30' else []) + [k for k in ('adjustStarted',) if out.get(k) and (out[k]['courtClash'] or out[k]['teamClash'] or not out[k]['frozenUntouched'] or out[k]['overCourts'])] + [n for n, s in out['schedule'].items() if s['courtClash'] or s['teamClash'] or s['errors']] + [k for k, v in out['pages'].items() if v != 'ok']
    for k in hard: print('BROKEN:', k)
    print('version', out['version'], '|', 'all identical to the reference' if not bad else f'{len(bad)} difference(s)', '|', 'no error' if not hard else f'{len(hard)} error(s)')
    return 1 if bad or hard else 0

if __name__ == '__main__': sys.exit(main())
