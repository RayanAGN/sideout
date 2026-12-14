/* Sideout · js/utils.js
   Small helpers used everywhere: DOM lookup, escaping, clamping, ids.
   Plain scripts loaded in order by index.html: everything declared at the top level is shared by all the files. */
/* ============ Utilities ============ */
const DAY = 864e5, MIN = 6e4, HOUR = 36e5;
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid = () => Math.random().toString(36).slice(2, 9);
const pad = n => String(n).padStart(2, '0');
const midnight = t => { const d = new Date(t); d.setHours(0,0,0,0); return d.getTime(); };
const at = (dayTs, hhmm) => { const [h, m] = String(hhmm).split(':').map(Number); const d = new Date(dayTs); d.setHours(h || 0, m || 0, 0, 0); return d.getTime(); };
const hm = t => { const d = new Date(t); return pad(d.getHours()) + ':' + pad(d.getMinutes()); };
function rng(seed){ return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const store = { get(k){ try { return localStorage.getItem(k); } catch(e){ return null; } }, set(k, v){ try { localStorage.setItem(k, v); } catch(e){} } };
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
