/* Sideout · js/utils.js
   Small helpers used everywhere: DOM lookup, escaping, clamping, ids.
   Plain scripts loaded in order by index.html: everything declared at the top level is shared by all the files. */
/* ============ Utilities ============ */
const DAY = 864e5, MIN = 6e4, HOUR = 36e5;
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid = () => Math.random().toString(36).slice(2, 9);
const pad = n => String(n).padStart(2, '0');
/* A schedule build asks these for the same few times hundreds of thousands of times (a fifth of a build on Chris's tournaments, Dec.
   2026): each answer is kept, as it depends only on the time (the local time zone does not change while the page is open); the store
   starts over beyond 20 000 entries. */
const memoT = f => { let m = new Map(); return t => { if (typeof t !== 'number') return f(t); let v = m.get(t); if (v === undefined){ if (m.size > 20000) m = new Map(); v = f(t); m.set(t, v); } return v; }; };
const midnight = memoT(t => { const d = new Date(t); d.setHours(0,0,0,0); return d.getTime(); });
const atMemo = new Map();
const at = (dayTs, hhmm) => { let m = atMemo.get(dayTs); if (!m){ if (atMemo.size > 2000) atMemo.clear(); atMemo.set(dayTs, m = new Map()); } let v = m.get(hhmm);
  if (v === undefined){ const [h, mn] = String(hhmm).split(':').map(Number), d = new Date(dayTs); d.setHours(h || 0, mn || 0, 0, 0); v = d.getTime(); m.set(hhmm, v); } return v; };
const hm = memoT(t => { const d = new Date(t); return pad(d.getHours()) + ':' + pad(d.getMinutes()); });
function rng(seed){ return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const store = { get(k){ try { return localStorage.getItem(k); } catch(e){ return null; } }, set(k, v){ try { localStorage.setItem(k, v); } catch(e){} } };
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
