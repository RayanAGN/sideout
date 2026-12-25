const ob = window.buildEvent; window.buildEvent = function (ev, a, b) { window.__tlog = []; return ob(ev, a, b); };
window.__dbg = ev => (window.__tlog || []).join('\n');
