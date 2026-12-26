/* Sideout · js/utils.js
   Small helpers used everywhere: DOM lookup, escaping, clamping, ids.
   Plain scripts loaded in order by index.html: everything declared at the top level is shared by all the files. */
/* ============ Utilities ============ */
const DAY = 864e5,
  MIN = 6e4,
  HOUR = 36e5;
const $ = s => document.querySelector(s);
/* Is something being typed or picked (a text, number, time field, a list) inside `within`? A switch or a radio is not typing:
   it keeps the focus after a tap on Chrome, and waiting for it to lose the focus held the capacity status on « Working out… ». */
const inField = (within = document) => {
  const a = document.activeElement;
  return !!(a && a.matches && a.matches('input:not([type=checkbox]):not([type=radio]),textarea,select') && within.contains(a));
};
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
/* 18.124 (Rayan: « le style de C1 »): the chips of mockup C1, the same on every screen. chip: one square chip; kind '' is a grey fact,
   'po' a lime playoff round, 'nb' the navy count, 'good' / 'warn' / 'bad' a state. chipRow: a wrapping row of them; each item is text
   already escaped, or [text, kind]; empty items are skipped and a row with none gives ''. cls 'inl': the row sits inside a line of text. */
const chip = (txt, kind = '') => `<span class="chip sq ${kind}">${txt}</span>`;
const chipRow = (items, cls = '') => {
  const l = items.filter(x => (Array.isArray(x) ? x[0] : x));
  return l.length ? `<span class="chips ${cls}">${l.map(x => (Array.isArray(x) ? chip(...x) : chip(x))).join('')}</span>` : '';
};
const uid = () => Math.random().toString(36).slice(2, 9);
const pad = n => String(n).padStart(2, '0');
/* midnight and at are asked hundreds of thousands of times per schedule build (every court hour, pause and start time): each
   remembers its last answers, since making a Date is what took the time (a third of the pools being retimed). */
const DAY_SPAN = { from: 0, to: -1 };
const midnight = t => {
  if (t >= DAY_SPAN.from && t < DAY_SPAN.to) return DAY_SPAN.from;
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  const from = d.getTime();
  d.setDate(d.getDate() + 1);
  DAY_SPAN.from = from;
  DAY_SPAN.to = d.getTime();
  return from;
};
const AT_MEMO = new Map();
const at = (dayTs, hhmm) => {
  const k = dayTs + ' ' + hhmm;
  let v = AT_MEMO.get(k);
  if (v !== undefined) return v;
  const [h, m] = String(hhmm).split(':').map(Number);
  const d = new Date(dayTs);
  d.setHours(h || 0, m || 0, 0, 0);
  v = d.getTime();
  if (AT_MEMO.size > 5000) AT_MEMO.clear();
  AT_MEMO.set(k, v);
  return v;
};
const hm = t => {
  const d = new Date(t);
  return pad(d.getHours()) + ':' + pad(d.getMinutes());
};
function rng(seed) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/* A list in a drawn order (Fisher and Yates), R: the draw, rng(seed). The same draw gives the same order in every browser; never
   sort with a drawn comparison: its result depends on how the browser sorts, and changed even within one page (18.157). */
function shuffled(list, R) {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(R() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
const store = {
  get(k) {
    try {
      return localStorage.getItem(k);
    } catch (e) {
      return null;
    }
  },
  set(k, v) {
    try {
      localStorage.setItem(k, v);
    } catch (e) {}
  }
};
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
