#!/usr/bin/env node
/* Audit tool (scratch): builds ONE tournament as gen.js does (takeWay + buildEvent), applies ONE after-build tool of js/sched/edits.js
   and prints the grid before and after, with every match that moved.

   TZ=America/Toronto node tool.js '<json spec>' [--refs] [--teams] [--quiet]
   spec = the spec of gen.js + "tool": {
     "name": "relay" | "absent" | "absent3" | "adjust" | "po" | "fill" | "late",
     "now": "11:00"        the clock is set to that time of day 1: matches ended by then are played (home wins 25-20), those under way are
                           live, ev.started = true. Without it the tournament has not started.
     "cat": 0, "pool": 0, "seat": -1    which team (absent, absent3, late): category index, pool index, place in the pool (-1 = last)
     "code": "js"          run with ev, d (the category), S in scope right before the tool (the change the organizer made)
     "nb": "10:30", "lateRefs": true    (late) the team's « not before »
     "clear": "third" | "all" | "pools"  (fill) which referees are cleared before « complete the referees »
   } */
'use strict';
const path = require('path'), fs = require('fs');
const argv = process.argv.slice(2), has = k => argv.includes(k);
const ROOT = '/home/user/sideout';
const raw = argv.find(a => !a.startsWith('--'));
const spec = JSON.parse(raw.startsWith('@') ? fs.readFileSync(raw.slice(1), 'utf8') : raw);
spec.opt = { teams: has('--teams'), refs: has('--refs'), quiet: has('--quiet'), bench: has('--bench') };

function pageFreeze(){
  const T0 = 1798812000000, D = Date; let s = 12345; window.__now = T0;
  class FD extends D { constructor(...a){ if (a.length) super(...a); else super(window.__now); } static now(){ return window.__now; } }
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
  if (!spec.opt.bench) { try { takeWay(ev); } catch (e) { P('takeWay threw: ' + e.message); } }
  buildEvent(ev);
  const L = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const mine = () => S.matches.filter(m => m.ev === ev.id).sort((a, b) => a.start - b.start || courtNo(a.court) - courtNo(b.court));
  const short = t => { const n = tName(t) || ''; return (n.split(' · ')[0] || n).replace(/^(\S)\S*\s+/, '$1'); };
  const sd = (m, k) => m[k === 'h' ? 'home' : 'away'] ? short(m[k === 'h' ? 'home' : 'away']) : (m[k === 'h' ? 'hs' : 'as'] || '?');
  const lab = m => { const k = L[ev.divs.findIndex(d => d.id === m.div)]; const len = Math.round((mEnd(m) - m.start) / 60000);
    return k + ':' + (m.stage === 'pool' ? 'P' + (m.pool || '') + (m.swiss ? 's' + m.swiss : '') : m.stage === 'cons' ? 'c' + (m.label || '') : (m.label || '?')) + (noRefM(m) ? '!' : '') + (played(m) ? '*' : m.live ? '~' : '') + (len !== ev.slot ? '(' + len + ')' : ''); };
  const key = m => [m.div, m.stage, m.label || '', m.home || '', m.away || '', m.home ? '' : seatKey(m.hs), m.away ? '' : seatKey(m.as)].join('|');
  const seatKey = x => { if (!x) return ''; const r = /^([WL]):(.+)$/.exec(x); if (!r) return x; const f = S.matches.find(y => y.id === r[2]) || SNAPID[r[2]]; return r[1] + ':' + (f ? f.label : '?'); };
  const SNAPID = {};
  const snap = () => mine().map(m => { SNAPID[m.id] = { label: m.label }; return { id: m.id, key: key(m), lab: lab(m).replace(/[!*~]/g, ''), who: sd(m, 'h') + ' v ' + sd(m, 'a'), start: m.start, court: courtNo(m.court), len: mLen(m), ref: m.ref || m.refSpec || null, refN: m.ref ? short(m.ref) : m.refSpec ? seatKey(m.refSpec) : 'NONE', stage: m.stage, div: m.div }; });
  const grid = title => { const ms = mine(); const nC = Math.max(...ev.dayCfg.map(c => c.courts)), T = [...new Set(ms.map(m => m.start))].sort((a, b) => a - b);
    P(title + '  (' + ms.length + ' matches; * played, ~ live, ! no referee)');
    T.forEach(t => P(tm(t).padStart(9) + ' ' + Array.from({ length: nC }, (_, c) => { const m = ms.find(x => x.start === t && courtNo(x.court) === c + 1), busy = ms.some(x => courtNo(x.court) === c + 1 && x.start < t && mEnd(x) > t);
      return (m ? lab(m) : busy ? '..' : '').padEnd(12); }).join('|')));
    const end = ms.length ? Math.max(...ms.map(mEnd)) : 0;
    const viol = schedViolations(ev, ms);
    P('  END ' + tm(end) + ' closing ' + tm(lastClosing(ev)) + (end > lastClosing(ev) ? '  ** AFTER CLOSING by ' + Math.round((end - lastClosing(ev)) / 60000) + ' min **' : '') +
      ' | NO REFEREE ' + ms.filter(noRefM).length + ' (pool ' + ms.filter(m => noRefM(m) && m.stage === 'pool').length + ')' +
      ' | refDouble ' + ms.filter(m => m.ref && m.refDouble && !played(m)).length + ' | HARD RULES ' + (viol.length ? JSON.stringify(viol.slice(0, 8)) + (viol.length > 8 ? ' … ' + viol.length : '') : 'none'));
    ev.divs.forEach((d, i) => { const dm = ms.filter(m => m.div === d.id), pm = dm.filter(m => m.stage === 'pool'), po = dm.filter(m => m.stage !== 'pool');
      P('  CAT ' + L[i] + ' ' + d.name + ' n=' + d.teams.length + ' pools=[' + (d.pools || []).map(p => p.teams.length).join(',') + '] pool=' + pm.length + ' po=' + po.length + ' poolsEnd=' + (pm.length ? tm(Math.max(...pm.map(mEnd))) : '-') +
        ' firstPO=' + (po.length ? tm(Math.min(...po.map(m => m.start))) : '-') + ' end=' + (dm.length ? tm(Math.max(...dm.map(mEnd))) : '-') + ' courts=' + [...new Set(dm.map(m => courtNo(m.court)))].sort((a, b) => a - b).join(',')); });
    if (spec.opt.refs) ms.forEach(m => P('  REF ' + tm(m.start) + ' c' + courtNo(m.court) + ' ' + lab(m) + ' ' + sd(m, 'h') + ' v ' + sd(m, 'a') + ' ref=' + (m.ref ? short(m.ref) : m.refSpec || 'NONE')));
    if (spec.opt.teams) ev.divs.forEach((d, i) => d.teams.forEach(t => { const mm = ms.filter(m => m.home === t || m.away === t || m.ref === t);
      P('  TEAM ' + L[i] + ' ' + short(t) + ': ' + mm.map(m => tm(m.start) + (m.ref === t ? 'R' : 'P') + 'c' + courtNo(m.court)).join(' ')); }));
  };
  P('SETTINGS courts=' + ev.dayCfg.map(c => c.courts).join('/') + ' hours=' + ev.dayCfg.map(c => c.start + '-' + c.end).join(' , ') + ' slot=' + ev.slot + ' minWay=' + JSON.stringify(ev.minWay || '') + ' rules=' + JSON.stringify(ev.rules));
  const tl = spec.tool || {};
  /* the clock: the day has started */
  if (tl.now){ const t = at(dayTs(ev, tl.day || 0), tl.now); window.__now = t; ev.started = true;
    mine().forEach(m => { if (mEnd(m) <= t){ m.status = 'posted'; m.sets = [[25, 20]]; } else if (m.start < t) m.live = [[10, 8]]; }); }
  if (!spec.opt.quiet) grid('BEFORE');
  const A = snap();
  const d = ev.divs[tl.cat || 0];
  const pool = d.pools[tl.pool || 0], seat = tl.seat === undefined ? -1 : tl.seat;
  const X = pool ? pool.teams[seat < 0 ? pool.teams.length + seat : seat] : null;
  if (tl.code) new Function('ev', 'd', 'S', tl.code)(ev, d, S);
  let res = null, said = '';
  const j = o => JSON.stringify(o, (k, v) => (k === 'placed' || k === 'list' || k === 'pools' || k === 'plan') ? undefined : (k === 'm' && v && v.id) ? lab(v) + ' ' + tm(v.start) : v);
  try {
    if (tl.name === 'relay'){ const p = relayPlan(ev, d); said = 'relayPlan: ' + (p ? j({ n: p.n, nWas: p.nWas, moved: p.moved, anyPlayed: p.anyPlayed, frozen: p.frozen, poolEnd: tm(p.poolEnd), poolEndWas: tm(p.poolEndWas), end: tm(p.end), endWas: tm(p.endWas) }) : 'null'); res = relayApply(ev, d); }
    else if (tl.name === 'absent'){ said = 'absent team ' + short(X) + ' (cat ' + L[tl.cat || 0] + ' pool ' + pool.id + ')'; res = absentTeam(ev, d, X);
      if (res && res.changes) said += ' changes=' + res.changes.map(c => (c.cancel ? 'CANCEL ' : c.forfeit ? 'FORFEIT ' : 'STANDIN(' + c.how + ' ' + short(c.P) + ') ') + lab(c.m) + '@' + tm(c.m.start) + (c.lost ? ' lost=' + short(c.lost) : '') + (c.moved ? ' moved=' + short(c.moved) : '')).join('; ') + ' bracket=' + res.bracket + ' refsMoved=' + res.refsMoved + ' noRef=' + res.noRef.length + ' doubled=' + res.doubled.length; }
    else if (tl.name === 'absent3'){ said = 'absent (3 sets) team ' + short(X); const t = absent3Plan(ev, d, X, false); said += ' trial=' + (t ? j({ L: t.L, n: t.n, nWas: t.nWas, end: tm(t.end), endWas: tm(t.endWas), key: t.key }) : 'NOT OFFERED'); res = t ? absent3Plan(ev, ev.divs.find(x => x.id === d.id), X, true) : null; }
    else if (tl.name === 'adjust'){ syncDays(ev); const p = adjustPlan(ev); said = 'adjustPlan: ' + (p ? j({ n: p.n, moved: p.moved, frozen: p.frozen, end: tm(p.end), endWas: tm(p.endWas) }) : 'null'); res = adjustApply(ev, p); }
    else if (tl.name === 'po'){ rebuildPlayoffs(ev); res = { ok: true }; }
    else if (tl.name === 'fill'){ let cleared = 0; mine().filter(m => !played(m)).forEach((m, i) => { const hit = tl.clear === 'all' ? true : tl.clear === 'pools' ? m.stage === 'pool' : i % 3 === 1; if (hit && (m.ref || m.refSpec)){ m.ref = null; m.refSpec = null; cleared++; } });
      const n = fillMissingRefs(ev); res = { cleared, n }; }
    else if (tl.name === 'js'){ res = new Function('ev', 'd', 'X', 'S', 'tm', 'short', 'lab', tl.js)(ev, d, X, S, tm, short, lab); said = 'custom js'; }
    else if (tl.name === 'late'){ const T0 = S.teams[X]; T0.notBefore = tl.nb; T0.lateRefs = tl.lateRefs !== false; said = 'late team ' + short(X) + ' not before ' + tl.nb; res = lateRepair(ev, X); if (!res) said += ' -> lateRepair returned null (the page then asks for a new schedule)'; }
  } catch (e) { P('TOOL THREW: ' + String(e && e.stack || e).slice(0, 600)); }
  P('TOOL ' + (tl.name || '(none)') + ': ' + said);
  P('RESULT ' + (res ? j(res).slice(0, 700) : 'null'));
  grid('AFTER');
  const B = snap(), byKey = new Map(); A.forEach(a => { if (!byKey.has(a.key)) byKey.set(a.key, []); byKey.get(a.key).push(a); });
  let moved = 0, reref = 0, added = 0; const lines = [];
  B.forEach(b => { const l = byKey.get(b.key), a = l && l.shift(); if (!a){ added++; lines.push('  NEW   ' + b.lab + ' ' + b.who + ' -> ' + tm(b.start) + ' c' + b.court + ' (' + b.len / 60000 + ') ref=' + b.refN); return; }
    const mv = a.start !== b.start || a.court !== b.court || a.len !== b.len, rr = a.refN !== b.refN;
    if (mv){ moved++; lines.push('  MOVED ' + b.lab + ' ' + b.who + ': ' + tm(a.start) + ' c' + a.court + (a.len !== b.len ? ' (' + a.len / 60000 + ')' : '') + ' -> ' + tm(b.start) + ' c' + b.court + (a.len !== b.len ? ' (' + b.len / 60000 + ')' : '') + (rr ? '  ref ' + a.refN + ' -> ' + b.refN : '')); }
    else if (rr){ reref++; lines.push('  REF   ' + b.lab + ' ' + b.who + ' ' + tm(b.start) + ' c' + b.court + ': ' + a.refN + ' -> ' + b.refN); } });
  let gone = 0; byKey.forEach(l => l.forEach(a => { gone++; lines.push('  GONE  ' + a.lab + ' ' + a.who + ' was ' + tm(a.start) + ' c' + a.court); }));
  P('DIFF moved=' + moved + ' refOnly=' + reref + ' new=' + added + ' gone=' + gone + ' of ' + A.length + ' -> ' + B.length);
  lines.forEach(l => P(l));
  return out.join('\n');
}

(async () => {
  const { chromium } = require('playwright');
  const b = await chromium.launch(), ctx = await b.newContext(); await ctx.addInitScript(pageFreeze);
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e.message || e).slice(0, 300)));
  await p.goto('file://' + path.join(ROOT, 'index.html')); await p.waitForTimeout(500);
  try { console.log(await p.evaluate(`(${pageRun.toString()})(${JSON.stringify(spec)})`)); } catch (e) { console.log('THREW: ' + String(e.message || e).slice(0, 1500)); }
  if (errs.length) console.log('PAGE ERRORS: ' + JSON.stringify(errs.slice(0, 5)));
  await b.close();
})();
