#!/usr/bin/env node
/* Scratch analyzer for the « referees » lens: runs gen.js with --refs --teams, prints its output (REF/TEAM lines hidden unless
   --raw), then referee statistics. usage: node ana.js '<spec>' [--raw] [--bench] [--quiet] */
'use strict';
const { execFileSync } = require('child_process');
const argv = process.argv.slice(2);
const spec = argv.find(a => !a.startsWith('--'));
const raw = argv.includes('--raw'), quiet = argv.includes('--quiet');
const args = ['/tmp/claude-0/s/044065882602/scratchpad/audit/gen.js', spec, '--refs', '--teams'];
if (argv.includes('--bench')) args.push('--bench');
const out = execFileSync('node', args, { env: Object.assign({}, process.env, { TZ: 'America/Toronto' }), encoding: 'utf8', maxBuffer: 1 << 26 });
const lines = out.split('\n');
const slot = +(/slot=(\d+)/.exec(lines.find(l => l.startsWith('SETTINGS')) || '') || [0, 60])[1];
const cap = (() => { const r = /rules=(\{.*?\}) build/.exec(lines.find(l => l.startsWith('SETTINGS')) || ''); const R = r ? JSON.parse(r[1]) : {}; return Math.max(R.refPair ? 2 : 1, Math.min(3, Math.max(1, +R.refCourts || 2))); })();
const tmin = s => { const m = /^(?:d(\d+) )?(\d\d):(\d\d)$/.exec(s); return ((m[1] ? +m[1] - 1 : 0) * 1440) + +m[2] * 60 + +m[3]; };
const hm = t => (t >= 1440 ? 'd' + (Math.floor(t / 1440) + 1) + ' ' : '') + String(Math.floor((t % 1440) / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0');
const teams = {}; /* name -> {cat, name} */
lines.filter(l => l.startsWith('TEAM ')).forEach(l => { const m = /^TEAM (\w) (.*?): /.exec(l) || /^TEAM (\w) (.*?):$/.exec(l); if (m) teams[m[1] + '|' + m[2]] = { cat: m[1], name: m[2] }; });
const ms = [];
lines.filter(l => l.startsWith('REF ')).forEach(l => {
  const m = /^REF ((?:d\d+ )?\d\d:\d\d) c(\d+) (\w):(\S+) (.*) v (.*) ref=(.*)$/.exec(l); if (!m) { console.log('UNPARSED ' + l); return; }
  let lab = m[4]; const noref = lab.includes('!'); lab = lab.replace('!', ''); const lm = /\((\d+)\)$/.exec(lab); const len = lm ? +lm[1] : slot; lab = lab.replace(/\(\d+\)$/, '');
  const pool = /^P/.test(lab); const cat = m[3];
  const key = n => (teams[cat + '|' + n] ? cat + '|' + n : null);
  const refName = m[7]; let ref = null, refCat = null;
  if (refName !== 'NONE') { const hit = Object.keys(teams).filter(k => teams[k].name === refName); ref = hit.find(k => k[0] === cat) || hit[0] || ('seat:' + refName); refCat = ref[0]; }
  ms.push({ t: tmin(m[1]), e: tmin(m[1]) + len, c: +m[2], cat, lab, pool, poolId: pool ? cat + lab : null, home: key(m[5]) || 'seat:' + m[5], away: key(m[6]) || 'seat:' + m[6], ref, noref, refName });
});
if (!quiet) lines.forEach(l => { if (raw || !(l.startsWith('REF ') || l.startsWith('TEAM '))) console.log(l); });
const P = s => console.log(s);
const short = k => (k || '').replace(/^(\w)\|(\w+) (\d+).*$/, '$1$3').replace(/^seat:/, '~');
const poolOf = {}; ms.filter(m => m.pool).forEach(m => { [m.home, m.away].forEach(t => { poolOf[t] = m.poolId; }); });
const cats = [...new Set(Object.values(teams).map(t => t.cat))].sort();
const ov = (a, b) => a.t < b.e && b.t < a.e;
const poSpan = {}; /* per category: when its bracket plays */
ms.filter(m => !m.pool).forEach(m => { const s = poSpan[m.cat] || (poSpan[m.cat] = { t: Infinity, e: -Infinity }); s.t = Math.min(s.t, m.t); s.e = Math.max(s.e, m.e); });
const plays = k => ms.filter(m => m.home === k || m.away === k), refs = k => ms.filter(m => m.ref === k);
P('--- ANALYSIS (cap=' + cap + ' courts per referee team, slot=' + slot + ') ---');
/* 1. duties per team */
cats.forEach(c => {
  const T = Object.keys(teams).filter(k => k[0] === c).sort();
  const row = T.map(k => { const r = refs(k); const waves = new Set(r.map(m => m.t)).size; const rp = r.filter(m => m.pool).length; return short(k) + ':' + r.length + (waves !== r.length ? '(' + waves + 'w)' : '') + (rp !== r.length ? '[pool ' + rp + ']' : ''); });
  const cnt = T.map(k => refs(k).filter(m => m.pool).length), w = T.map(k => new Set(refs(k).filter(m => m.pool).map(m => m.t)).size);
  P('DUTIES ' + c + ' pool-phase matches min/max=' + Math.min(...cnt) + '/' + Math.max(...cnt) + ' waves min/max=' + Math.min(...w) + '/' + Math.max(...w) + ' : ' + row.join(' '));
  const byPool = {}; T.forEach(k => { const p = poolOf[k] || '?'; (byPool[p] || (byPool[p] = [])).push(refs(k).filter(m => m.pool).length); });
  P('   per pool: ' + Object.keys(byPool).sort().map(p => p + '=' + byPool[p].join('/')).join('  '));
});
/* 2. matches without referee: who was free */
const busyAt = (k, m) => {
  const why = [];
  plays(k).forEach(x => { if (ov(x, m)) why.push('plays ' + hm(x.t) + ' c' + x.c); });
  refs(k).forEach(x => { if (x !== m && ov(x, m)) why.push('refs ' + hm(x.t) + ' c' + x.c); });
  const s = poSpan[k[0]]; if (s && m.t < s.e && s.t < m.e) { const mine = ms.filter(x => !x.pool && x.cat === k[0] && ov(x, m)); if (mine.length) why.push('bracket of ' + k[0] + ' plays'); }
  return why;
};
ms.filter(m => m.noref).forEach(m => {
  const free = Object.keys(teams).filter(k => !busyAt(k, m).length);
  const part = Object.keys(teams).filter(k => { const w = busyAt(k, m); return w.length && w.every(x => x.startsWith('refs')) ; }).filter(k => { const r = refs(k).filter(x => ov(x, m)); return r.every(x => x.t === m.t && Math.abs(x.c - m.c) <= cap - 1) && r.length < cap; });
  const own = free.filter(k => m.pool && poolOf[k] === m.poolId), cat = free.filter(k => k[0] === m.cat && !own.includes(k)), oth = free.filter(k => k[0] !== m.cat);
  P('NOREF ' + hm(m.t) + '-' + hm(m.e) + ' c' + m.c + ' ' + m.cat + ':' + m.lab + ' ' + short(m.home) + ' v ' + short(m.away) + ' | free: pool[' + own.map(short) + '] cat[' + cat.map(short) + '] other[' + oth.map(short) + ']' + (part.length ? ' | could add a court: ' + part.map(k => short(k) + '(refs c' + refs(k).filter(x => ov(x, m)).map(x => x.c) + ')') : '') + ((own.length || cat.length || oth.length || part.length) ? '   <<<<< FREE TEAM' : ''));
});
/* 3. per-team comfort */
let again = [], sand = [], outside = [], far = [], poolOther = [], wide = [];
Object.keys(teams).sort().forEach(k => {
  const pl = plays(k).sort((a, b) => a.t - b.t), rf = refs(k).sort((a, b) => a.t - b.t || a.c - b.c);
  const waves = [...new Set(rf.map(m => m.t))];
  waves.forEach(t => { const w = rf.filter(m => m.t === t); const cs = w.map(m => m.c); if (w.length > cap || Math.max(...cs) - Math.min(...cs) !== cs.length - 1) wide.push(short(k) + ' ' + hm(t) + ' c' + cs); });
  rf.forEach(r => { rf.forEach(o => { if (o !== r && o.t !== r.t && ov(o, r)) wide.push(short(k) + ' overlapping duties ' + hm(r.t) + ' c' + r.c + ' / ' + hm(o.t) + ' c' + o.c); }); });
  /* duties in a row: consecutive waves less than 15 min apart */
  let run = 1, best = 1, at = null;
  for (let i = 1; i < waves.length; i++) { const prevEnd = Math.max(...rf.filter(m => m.t === waves[i - 1]).map(m => m.e)); if (waves[i] - prevEnd < 15) { run++; if (run > best) { best = run; at = waves[i]; } } else run = 1; }
  if (best >= 2) again.push(short(k) + ' x' + best + ' until ' + hm(at));
  rf.forEach(r => {
    const before = pl.find(p => r.t - p.e >= 0 && r.t - p.e < 15), after = pl.find(p => p.t - r.e >= 0 && p.t - r.e < 15);
    if (before && before.c !== r.c) far.push(short(k) + ' plays c' + before.c + ' ' + hm(before.t) + ' then refs c' + r.c + ' ' + hm(r.t) + ' (dist ' + Math.abs(before.c - r.c) + ')');
    if (after && after.c !== r.c) far.push(short(k) + ' refs c' + r.c + ' ' + hm(r.t) + ' then plays c' + after.c + ' ' + hm(after.t) + ' (dist ' + Math.abs(after.c - r.c) + ')');
    if (before && after) sand.push(short(k) + ' P' + hm(before.t) + ' R' + hm(r.t) + ' P' + hm(after.t));
    const sameDay = pl.filter(p => Math.floor(p.t / 1440) === Math.floor(r.t / 1440) && p.pool === r.pool || true);
    if (pl.length && r.pool) { const dayPl = pl.filter(p => Math.floor(p.t / 1440) === Math.floor(r.t / 1440)); if (dayPl.length && r.e <= dayPl[0].t) outside.push(short(k) + ' refs ' + hm(r.t) + ' c' + r.c + ' before first match ' + hm(dayPl[0].t)); else if (dayPl.length && r.t >= dayPl[dayPl.length - 1].e) outside.push(short(k) + ' refs ' + hm(r.t) + ' c' + r.c + ' after last match ' + hm(dayPl[dayPl.length - 1].e)); else if (!dayPl.length) outside.push(short(k) + ' refs ' + hm(r.t) + ' c' + r.c + ' on a day it does not play'); }
  });
});
ms.filter(m => m.pool && m.ref && !m.ref.startsWith('seat:')).forEach(m => {
  if (poolOf[m.ref] !== m.poolId) { const freeOwn = Object.keys(teams).filter(k => poolOf[k] === m.poolId && k !== m.home && k !== m.away && !busyAt(k, m).length); poolOther.push(hm(m.t) + ' c' + m.c + ' ' + m.cat + ':' + m.lab + ' ref ' + short(m.ref) + (m.ref[0] !== m.cat ? ' (OTHER CATEGORY)' : ' (other pool)') + (freeOwn.length ? ' while own pool free: ' + freeOwn.map(short) : '')); }
});
P('REF NOT SIDE BY SIDE / OVER CAP: ' + (wide.length ? wide.join('; ') : 'none'));
P('DUTIES IN A ROW (>=2 waves): ' + (again.length ? again.join('; ') : 'none'));
P('PLAY-REF-PLAY (no pause): ' + (sand.length ? sand.join('; ') : 'none'));
P('REF RIGHT BEFORE/AFTER OWN MATCH ON ANOTHER COURT (' + far.length + '): ' + (far.length ? far.join('; ') : 'none'));
P('POOL DUTY BEFORE FIRST / AFTER LAST MATCH OF THE DAY (' + outside.length + '): ' + (outside.length ? outside.join('; ') : 'none'));
P('POOL MATCH REFEREED FROM OUTSIDE ITS POOL (' + poolOther.length + '): ' + (poolOther.length ? poolOther.join('; ') : 'none'));
/* playoffs */
const po = ms.filter(m => !m.pool);
P('PLAYOFF REFS: ' + po.map(m => hm(m.t) + ' c' + m.c + ' ' + m.cat + ':' + m.lab + '<-' + (m.ref ? short(m.ref) : 'NONE')).join(' | '));
/* longest stretch on duty (play or ref) without 15 min off */
const long = [];
Object.keys(teams).sort().forEach(k => { const all = plays(k).concat(refs(k)).sort((a, b) => a.t - b.t); let run = 0, start = null, bestN = 0, bestS = null, lastE = -1e9; const seenT = new Set();
  all.forEach(m => { if (seenT.has(m.t)) return; seenT.add(m.t); if (m.t - lastE < 15) run++; else { run = 1; start = m.t; } lastE = Math.max(lastE, m.e); if (run > bestN) { bestN = run; bestS = start; } });
  if (bestN >= 4) long.push(short(k) + ' ' + bestN + ' in a row from ' + hm(bestS)); });
P('BUSY (play or referee) 4+ slots in a row: ' + (long.length ? long.join('; ') : 'none'));
/* --why "12:00 c8": every team's state during that match */
const wi = argv.indexOf('--why');
if (wi >= 0) argv.slice(wi + 1).filter(a => !a.startsWith('--') && a !== spec).forEach(q => {
  const [tt, cc] = q.split(' c'); const m = ms.find(x => hm(x.t) === tt && x.c === +cc); if (!m) { P('WHY: no match ' + q); return; }
  P('WHY ' + q + ' ' + m.cat + ':' + m.lab + ' ' + short(m.home) + ' v ' + short(m.away) + ' ref=' + (m.ref ? short(m.ref) : 'NONE') + ' (' + hm(m.t) + '-' + hm(m.e) + ')');
  Object.keys(teams).sort().forEach(k => { const w = busyAt(k, m); const pl = plays(k).sort((a, b) => a.t - b.t); const prev = pl.filter(p => p.e <= m.t).pop(), next = pl.find(p => p.t >= m.e);
    P('   ' + short(k) + ' ' + (poolOf[k] || '') + (k === m.home || k === m.away ? ' PLAYS IT' : w.length ? ' busy: ' + w.join(', ') : ' FREE') + ' | duties ' + refs(k).length + ' | prev ' + (prev ? hm(prev.t) + ' c' + prev.c : '-') + ' next ' + (next ? hm(next.t) + ' c' + next.c : '-')); });
});
