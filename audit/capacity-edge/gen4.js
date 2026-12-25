#!/usr/bin/env node
/* Audit tool (scratch, not part of the app): builds ONE tournament the way the « Générer l'horaire » button does
   (js/click-sched.js, case 'build': the capacity trial, takeWay, then buildEvent) and prints what an organizer would see.

   TZ=America/Toronto node gen.js '<json spec>' [--repo /home/user/sideout] [--teams] [--refs] [--json] [--bench]
   TZ=America/Toronto node gen.js @spec.json ...

   spec: { courts, start, end, days, preset ('indoor' | 'grass4' | 'beach2' | an EV_PRESETS id), date ('2027-01-09'),
           cats: [{ gender ('Men' | 'Women' | 'Coed'), type ('6x6' | '4x4' | '2x2'), level, n, set: {fields of the category} }],
           ev: { slot, b3Min, minGames, minWay, netMode, poDay, rules: {...}, dayCfg: [{courts,start,end,pauses,byCourt}] },
           code: 'js run with ev in scope, after the teams exist and before the build' }
   --bench: skip takeWay (what tests/stress.js builds). --teams: each team's day. --refs: the referee of every match.
   --json: the matches as JSON lines instead of the grid. */
'use strict';
const path = require('path'), fs = require('fs');
const argv = process.argv.slice(2), has = k => argv.includes(k), arg = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
const ROOT = arg('--repo', '/home/user/sideout');
const raw = argv.find(a => !a.startsWith('--') && a !== arg('--repo', ''));
if (!raw) { console.error('usage: gen.js <json spec | @file> [--teams] [--refs] [--json] [--bench] [--repo dir]'); process.exit(2); }
const spec = JSON.parse(raw.startsWith('@') ? fs.readFileSync(raw.slice(1), 'utf8') : raw);
spec.opt = { teams: has('--teams'), refs: has('--refs'), json: has('--json'), bench: has('--bench') };

function pageFreeze(){
  const T0 = 1798812000000, D = Date; let s = 12345 + (window.__salt || 0);
  class FD extends D { constructor(...a){ if (a.length) super(...a); else super(T0); } static now(){ return T0; } }
  window.Date = FD; Math.random = () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

function pageRun(spec){
  const out = [], P = s => out.push(s);
  S.me = 'u1'; S.orgMode = { u1: true }; S.lang = 'en'; LANG = 'en';
  const E = spec.ev || {};
  const ev = neBuild({ from: '', name: 'Audit', date: spec.date || '2027-01-09', start: spec.start || '09:00', end: spec.end || '18:00', courts: spec.courts || 6,
    days: spec.days || 1, preset: spec.preset || '', city: '', venue: '', naming: 'name',
    cats: spec.cats.map(c => ({ gender: c.gender || 'Coed', type: c.type || '6x6', level: c.level || 'Intermediate', max: Math.max(c.n, 2) })) });
  ['slot', 'b3Min', 'minGames', 'minWay', 'netMode'].forEach(k => { if (E[k] !== undefined) ev[k] = E[k]; });
  if (E.poDay !== undefined){ ev.poDay = E.poDay; ev.poDaySet = true; }
  ev.rules = Object.assign({}, DEF_RULES, ev.rules || {}, E.rules || {});
  (E.dayCfg || []).forEach((o, i) => { const c = ev.dayCfg[i]; if (!c) return; ['courts', 'start', 'end'].forEach(k => { if (o[k]) c[k] = o[k]; });
    if (o.pauses) c.pauses = JSON.parse(JSON.stringify(o.pauses)); if (o.byCourt) c.byCourt = JSON.parse(JSON.stringify(o.byCourt)); });
  syncDays(ev); S.events.push(ev); ui.orgEv = ev.id; ev.capSeen = true;
  ev.divs.forEach((d, i) => { const c = spec.cats[i]; const s = JSON.parse(JSON.stringify(c.set || {}));
    if (s.rfmt){ d.rfmt = Object.assign({}, d.rfmt, s.rfmt); delete s.rfmt; } Object.assign(d, s); genTest(ev, d, c.n, 2); });
  if (spec.code) new Function('ev', 'S', spec.code)(ev, S);
  const tm = t => { if (!isFinite(t)) return String(t); const d = dayIndex(ev, t); return (d > 0 ? 'd' + (d + 1) + ' ' : '') + hm(t); };
  /* the status bar's forecast, then the real button path */
  let fc = null; try { fc = capStatusNow(ev); } catch (e) { P('FORECAST threw: ' + e.message); }
  if (spec.fgrid) { try { const src = capSrc(ev.id), cur = ev.divs.map(d => Math.max(d.max, d.teams.length)), out = {};
      const r = capProbe(src.mk, cur, false, fc && fc.way ? fc.way : undefined, out);
      const fms = out.ms.slice().sort((a, b) => a.start - b.start || courtNo(a.court) - courtNo(b.court)), fe = out.ev;
      const L1 = 'ABCDEFGHJKLMNPQRSTUVWXYZ', nC = Math.max(...fe.dayCfg.map(c => c.courts)), TT = [...new Set(fms.map(m => m.start))].sort((a, b) => a - b);
      const lab1 = m => { const k = L1[fe.divs.findIndex(d => d.id === m.div)]; return k + ':' + (m.stage === 'pool' ? 'P' + (m.pool || '') : m.stage === 'cons' ? 'c' + (m.label || '') : (m.label || '?')) + (!m.ref && !m.refSpec ? '!' : ''); };
      P('FORECAST GRID end ' + hm(r.end) + ' (the schedule the capacity trial built, placeholder teams)');
      TT.forEach(t => P(('f ' + hm(t)).padStart(9) + ' ' + Array.from({ length: nC }, (_, c) => { const m = fms.find(x => x.start === t && courtNo(x.court) === c + 1), busy = fms.some(x => courtNo(x.court) === c + 1 && x.start < t && x.start + (x.dur || fe.slot) * 60000 > t);
        return (m ? lab1(m) : busy ? '..' : '').padEnd(11); }).join('|')));
      S.events.push(fe); Object.assign(S.teams, out.teams); const sv = S.matches; S.matches = S.matches.concat(out.ms);
      try { const v = schedViolations(fe, out.ms); P('FORECAST HARD RULES BROKEN: ' + (v.length ? JSON.stringify(v.slice(0, 8)) : 'none')); } catch (e) { P('fviol threw ' + e.message); }
      S.matches = sv; S.events = S.events.filter(x => x !== fe); Object.keys(out.teams).forEach(k => delete S.teams[k]);
    } catch (e) { P('fgrid threw ' + e.message); } }
  if (!spec.opt.bench) { try { takeWay(ev); } catch (e) { P('takeWay threw: ' + e.message); } }
  const t0 = performance.now(); buildEvent(ev); const ms0 = Math.round(performance.now() - t0);
  if (spec.seeds) { const endOf = () => { const x = S.matches.filter(m => m.ev === ev.id); return x.length ? tm(Math.max(...x.map(mEnd))) : '-'; };
    P('SEED ENDS full: ' + spec.seeds.map(sd => sd + '=' + simulate({ ev }, () => { buildEvent0(ev, sd, null, false); return endOf(); })).join(' ') +
      ' | lite: ' + spec.seeds.map(sd => sd + '=' + simulate({ ev }, () => { buildEvent0(ev, sd, null, true); return endOf(); })).join(' ') +
      ' | own seed lite: ' + simulate({ ev }, () => { buildEvent0(ev, undefined, null, true); return endOf(); })); }
  if (spec.post) { const all = S.matches.filter(m => m.ev === ev.id), L0 = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
    const day0 = dayTs(ev, 0);
    /* mv('C','QF1',court,'14:00'): move one playoff match by hand; its referee is dropped and named again below */
    const mv = (cat, label, court, hmS, stage) => { const d = ev.divs[L0.indexOf(cat)]; const m = all.find(x => x.div === d.id && x.stage !== 'pool' && (x.label || '') === label && (!stage || x.stage === stage));
      if (!m) throw new Error('no match ' + cat + ':' + label); const len = mEnd(m) - m.start; m.start = at(day0, hmS); if (m.end) m.end = m.start + len; m.court = courtName(court - 1); m.ref = null; m.refSpec = null; m.moved = 1; };
    /* pm('A',0,4,9,1,'08:30'): the pool match between seeds 4 and 9 of pool 0 of category A, by hand */
    const pm = (cat, pi, a, b, court, hmS) => { const d = ev.divs[L0.indexOf(cat)], p = d.pools[pi], ta = p.teams[a - 1], tb = p.teams[b - 1];
      const m = all.find(x => x.div === d.id && x.stage === 'pool' && ((x.home === ta && x.away === tb) || (x.home === tb && x.away === ta)));
      if (!m) throw new Error('no pool match ' + cat + pi + ':' + a + '-' + b); m.start = at(day0, hmS); m.court = courtName(court - 1); m.moved = 1; };
    new Function('ev', 'S', 'all', 'mv', 'at', 'pm', spec.post)(ev, S, all, mv, at, pm);
    const po = all.filter(m => m.stage !== 'pool'); all.forEach(m => { m.ref = null; m.refSpec = null; });
    try { assignRefs(ev, all, all.filter(m => m.stage === 'pool'), true); assignRefs(ev, all, po); } catch (e) { P('assignRefs threw ' + e.message); }
    try { P('HAND OBJECTIVE ' + JSON.stringify(objective(ev, all).v || objective(ev, all))); } catch (e) { P('objective threw ' + e.message); } }
  const ms = S.matches.filter(m => m.ev === ev.id).sort((a, b) => a.start - b.start || courtNo(a.court) - courtNo(b.court));
  const L = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  P('SETTINGS courts=' + ev.dayCfg.map(c => c.courts).join('/') + ' hours=' + ev.dayCfg.map(c => c.start + '-' + c.end).join(' , ') + ' slot=' + ev.slot + ' days=' + ev.days + ' poDay=' + ev.poDay +
    ' minGames=' + ev.minGames + ' minWay=' + JSON.stringify(ev.minWay || '') + ' netMode=' + JSON.stringify(ev.netMode || '') + ' rules=' + JSON.stringify(ev.rules) + ' build=' + ms0 + 'ms');
  P('FORECAST (status bar before Generate): ' + (fc ? (fc.none ? 'does not fit' : fc.far ? 'far from fitting' : 'end ' + tm(fc.end) + (fc.way ? ' way=' + JSON.stringify(fc.way) : '')) : 'none'));
  if (fc && !fc.none && !fc.far) P('FORECAST+ early=' + (fc.early ? tm(fc.early) : '-') + ' over=' + Math.round(fc.over / 60000) + 'min pools=' + JSON.stringify(fc.pools) + ' gu=' + JSON.stringify(fc.gu) + ' noRef=' + fc.noRef + ' holes=' + fc.holes + ' n=' + fc.n + ' altsF=' + JSON.stringify(((fc.rep||{}).alts||[]).map(a => [a.kind, tm(a.m.end)])));
  if (fc && fc.far) P('FORECAST+ far pool=' + fc.pool + ' room=' + fc.room);
  P('ALTS ' + JSON.stringify(((ev.report||{}).alts||[]).map(a => [a.kind, tm(a.m.end), a.m.late, a.m.noRef, a.m.poolChg])));
  try { ui.op='schedule'; const st = capStrip(ev); P('STRIP ' + String(st).replace(/<[^>]+>/g,' ').replace(/\s+/g,' ')); } catch(e) { P('strip threw ' + e.message); }
  ev.divs.forEach((d, i) => { const dm = ms.filter(m => m.div === d.id), pm = dm.filter(m => m.stage === 'pool'), po = dm.filter(m => m.stage !== 'pool');
    P('CAT ' + L[i] + ' ' + d.name + ' n=' + d.teams.length + ' fmt=' + d.fmt + ' minMode=' + (d.minMode || '') + ' pools=[' + (d.pools || []).map(p => p.teams.length).join(',') + ']' +
      ' poolMatches=' + pm.length + ' playoffMatches=' + po.length + ' main=' + mainSeats(d) + ' cons=' + consSeats(d) +
      ' first=' + (dm.length ? tm(dm[0].start) : '-') + ' poolsEnd=' + (pm.length ? tm(Math.max(...pm.map(mEnd))) : '-') +
      ' firstPlayoff=' + (po.length ? tm(Math.min(...po.map(m => m.start))) : '-') + ' end=' + (dm.length ? tm(Math.max(...dm.map(mEnd))) : '-') +
      ' guarantee=' + JSON.stringify(guarantee(d)) + ' courts=' + [...new Set(dm.map(m => courtNo(m.court)))].sort((a, b) => a - b).join(',')); });
  const end = ms.length ? Math.max(...ms.map(mEnd)) : 0;
  P('END ' + tm(end) + ' closing ' + tm(lastClosing(ev)) + (end > lastClosing(ev) ? '  ** AFTER CLOSING by ' + Math.round((end - lastClosing(ev)) / 60000) + ' min **' : ''));
  const lab = m => { const k = L[ev.divs.findIndex(d => d.id === m.div)]; const len = Math.round((mEnd(m) - m.start) / 60000);
    return k + ':' + (m.stage === 'pool' ? 'P' + (m.pool || '') + (m.swiss ? 's' + m.swiss : '') : m.stage === 'cons' ? 'c' + (m.label || '') : (m.label || '?')) + (noRefM(m) ? '!' : '') + (len !== ev.slot ? '(' + len + ')' : ''); };
  if (spec.opt.json) ms.forEach(m => P(JSON.stringify({ t: tm(m.start), e: tm(mEnd(m)), c: courtNo(m.court), cat: L[ev.divs.findIndex(d => d.id === m.div)], stage: m.stage, pool: m.pool, label: m.label, round: m.round,
    home: m.home ? tName(m.home) : m.hs, away: m.away ? tName(m.away) : m.as, ref: m.ref ? tName(m.ref) : m.refSpec || null })));
  else { const nC = Math.max(...ev.dayCfg.map(c => c.courts)), T = [...new Set(ms.map(m => m.start))].sort((a, b) => a - b);
    P('GRID (rows = start times, columns = courts 1..' + nC + '; cat:Ppool or playoff label; ! = no referee; (NN) = length when not the slot; .. = court busy)');
    T.forEach(t => P(tm(t).padStart(9) + ' ' + Array.from({ length: nC }, (_, c) => { const m = ms.find(x => x.start === t && courtNo(x.court) === c + 1), busy = ms.some(x => courtNo(x.court) === c + 1 && x.start < t && mEnd(x) > t);
      return (m ? lab(m) : busy ? '..' : '').padEnd(11); }).join('|'))); }
  if (spec.opt.refs) ms.forEach(m => P('REF ' + tm(m.start) + ' c' + courtNo(m.court) + ' ' + lab(m) + ' ' + (m.home ? tName(m.home) : m.hs) + ' v ' + (m.away ? tName(m.away) : m.as) + ' ref=' + (m.ref ? tName(m.ref) : m.refSpec || 'NONE')));
  if (spec.opt.teams) ev.divs.forEach((d, i) => d.teams.forEach(t => { const mine = ms.filter(m => m.home === t || m.away === t || m.ref === t);
    P('TEAM ' + L[i] + ' ' + tName(t) + ': ' + mine.map(m => tm(m.start) + (m.ref === t ? 'R' : 'P') + 'c' + courtNo(m.court)).join(' ')); }));
  const viol = schedViolations(ev, ms); P('HARD RULES BROKEN: ' + (viol.length ? JSON.stringify(viol.slice(0, 12)) + (viol.length > 12 ? ' … ' + viol.length + ' in all' : '') : 'none'));
  P('NO REFEREE: ' + ms.filter(noRefM).length + ' of ' + ms.length + ' matches' + (ms.some(noRefM) ? ' (pool ' + ms.filter(m => noRefM(m) && m.stage === 'pool').length + ')' : ''));
  try { P('FAIRNESS (warnings the organizer reads): ' + JSON.stringify(fairness(ev))); } catch (e) { P('fairness threw: ' + e.message); }
  try { P('PREF/NET: prefOut=' + JSON.stringify(prefOut(ev)) + ' netOff=' + JSON.stringify(netOff(ev))); } catch (e) { P('pref/net threw: ' + e.message); }
  const r = ev.report || {};
  P('REPORT layout=' + r.layout + ' picked=' + r.picked + ' v=' + JSON.stringify(r.v) + ' me=' + JSON.stringify(r.me) + ' late=' + JSON.stringify(r.late) + ' alts=' + (r.alts || []).length +
    ((r.alts || []).length ? ' ' + JSON.stringify((r.alts || []).map(a => ({ v: a.v, me: a.me })).slice(0, 4)) : ''));
  return out.join('\n');
}

(async () => {
  const { chromium } = require('playwright');
  const b = await chromium.launch(), ctx = await b.newContext(); await ctx.addInitScript('window.__salt = ' + (spec.salt || 0)); await ctx.addInitScript(pageFreeze);
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e.message || e).slice(0, 300)));
  await p.goto('file://' + path.join(ROOT, 'index.html')); await p.waitForTimeout(500);
  try { console.log(await p.evaluate(`(${pageRun.toString()})(${JSON.stringify(spec)})`)); } catch (e) { console.log('THREW: ' + String(e.message || e).slice(0, 1500)); }
  if (errs.length) console.log('PAGE ERRORS: ' + JSON.stringify(errs.slice(0, 5)));
  await b.close();
})();
