const ok = window.keepSchedule;
window.keepSchedule = function (...a) { globalThis.__LOG = true; const r = ok(...a); globalThis.__LOG = false; return r; };
const oc = console.log; window.__l = [];
console.log = (...x) => { if (/^DBG/.test(String(x[0]))) window.__l.push(x.join(' ')); else oc(...x); };
window.__dbg = () => window.__l.join('\n');
