/* Sideout · js/views.js
   What players and visitors see: rendering, tournament page, standings, profile, and the modal windows.
   Plain scripts loaded in order by index.html: everything declared at the top level is shared by all the files. */
/* ============ Rendering ============ */
const ICON = {
  dash: '<rect x="4" y="4" width="7" height="9" rx="1.5"/><rect x="13" y="4" width="7" height="5" rx="1.5"/><rect x="13" y="11" width="7" height="9" rx="1.5"/><rect x="4" y="15" width="7" height="5" rx="1.5"/>',
  info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5M12 8h.01"/>',
  cat: '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/><circle cx="16.5" cy="7.5" r="3.5"/><path d="M4 20l3.5-7 3.5 7z"/>',
  users:
    '<circle cx="9" cy="8" r="3.2"/><path d="M3 20c.5-3.5 3-5.5 6-5.5s5.5 2 6 5.5M16 5.2a3.2 3.2 0 0 1 0 5.7M17.5 14.900c2 .7 3.2 2.5 3.5 5.100"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  cal: '<rect x="4" y="5.5" width="16" height="15" rx="2"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>',
  score: '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M12 6v12M7.5 10v4M15.5 10h2v2h-2v2h2"/>',
  mega: '<path d="M4 10v4h3l7 4V6l-7 4zM17.5 9.5a4 4 0 0 1 0 5M8 14v4"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  pencil: '<path d="M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/>',
  home: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4M7 14h4M7 17h7"/>',
  tourney: '<path d="M4 4h4v5h5M4 20h4v-5h5M13 9v6M13 12h4M17 9h3v6h-3z"/>',
  org: '<path d="M4 6h16M4 12h16M4 18h10"/><circle cx="18" cy="18" r="2.5"/>',
  bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 21h4"/>',
  player: '<circle cx="12" cy="8" r="3.5"/><path d="M5 20c.6-3.8 3.4-6 7-6s6.4 2.2 7 6"/>',
  whistle: '<circle cx="9" cy="14" r="5"/><path d="M13 11l8-4M9 14h.01"/>',
  up: '<path d="M6 15l6-6 6 6"/>',
  down: '<path d="M6 9l6 6 6-6"/>',
  dl: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
  trophy: '<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>'
};
const ic = (k, s = 22) =>
  `<svg width="${s}" height="${s}` +
  `" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">` +
  `${ICON[k]}</svg>`;

/* 17.7 Back gesture (Android swipe, browser back) = the previous step inside the app, not leaving it.
   Each step (page, organizer page) is kept on a small stack; one extra history entry catches the back gesture.
   An open sheet closes first. With nothing left to go back to, the gesture leaves the app as usual. */
const NAV = { stack: [], armed: false, eat: false, before: null, done: false };
const navSnap = () => ({
  route: ui.route,
  id: ui.id,
  orgEv: ui.orgEv || null,
  op: ui.op || 'home',
  backTo: ui.backTo || null,
  y: window.scrollY
});
const navSame = (a, b) =>
  a.route === b.route && a.id === b.id && (a.route !== 'organize' || (a.orgEv === b.orgEv && (!a.orgEv || a.op === b.op)));
function navArm() {
  if (NAV.armed) return;
  try {
    history.pushState({ sideout: 1 }, '', location.href);
    NAV.armed = true;
  } catch (e) {}
}
/* Call with the state from before a navigation: it is kept on the stack (once), so « back » returns to it. */
function navStep(before) {
  NAV.done = true; /* this click's step is kept: the click listener does not keep it again (18.121) */
  const now = navSnap(),
    top = NAV.stack[NAV.stack.length - 1];
  if (navSame(before, now)) return;
  /* 18.134 (Rayan's video: Rules › Schedule › Rules, then « ‹ » opened Category formats): a step forward to the page on top of the
     stack used to pop it as if it were « back », which lost the page left. Only « back » (navPop) takes a step off. */
  if (!top || !navSame(top, before)) {
    NAV.stack.push(before);
    if (NAV.stack.length > 40) NAV.stack.shift();
  }
  if (NAV.stack.length) navArm();
  else navTrim();
}
/* 18.59 (Rayan: « quand on reload la page, il faut que ça revienne où c'était, pas au menu principal »). The hash only knows the route,
   so a reload of an organizer page opened the tournament list. The page on screen (tournament, organizer page, category, tabs) and
   the scroll are kept for the tab (sessionStorage: a reload, not a new visit) and put back at start when the route is the same. */
const VIEW_KEY = 'sideout.view';
function viewSave() {
  try {
    sessionStorage.setItem(
      VIEW_KEY,
      JSON.stringify({ route: ui.route, id: ui.id, orgEv: ui.orgEv, op: ui.op, odiv: ui.odiv, tab: ui.tab, y: Math.round(window.scrollY) })
    );
  } catch (e) {}
}
function viewRestore() {
  let v = null;
  try {
    v = JSON.parse(sessionStorage.getItem(VIEW_KEY) || 'null');
  } catch (e) {}
  if (!v || v.route !== ui.route || (v.route === 'ev' && v.id !== ui.id)) return 0;
  if (v.tab && typeof v.tab === 'object') Object.assign(ui.tab, v.tab);
  if (v.route === 'ev' && !evById(v.id)) return 0;
  if (v.route === 'organize' && v.orgEv) {
    if (!evById(v.orgEv)) return 0;
    ui.orgEv = v.orgEv;
    ui.op = v.op || 'home';
    ui.odiv = v.odiv || null;
  } /* a tournament gone (or not loaded yet): the list, from the top */
  return +v.y || 0;
}
window.addEventListener('pagehide', viewSave);
const navHash = () => '#' + (ui.route === 'ev' ? 'ev-' + ui.id : ui.route);
/* Drop the extra history entry when nothing is left to go back to (so the next back gesture is not wasted). */
function navTrim() {
  if (NAV.armed && !NAV.stack.length && !$('#modal').innerHTML) {
    NAV.eat = true;
    NAV.armed = false;
    history.back();
  }
}
function navBack() {
  NAV.armed = false;
  if (NAV.eat) {
    NAV.eat = false;
    history.replaceState(null, '', navHash());
    return;
  }
  if ($('#modal').innerHTML) {
    if (ui.modalGuard && ui.modalDirty && !$('.guardbar')) {
      navArm();
      leaveModal();
      return;
    }
    close();
    if (NAV.stack.length) navArm();
    return;
  } /* a 2nd back while asked: leave (review of 18.74: no stacked entries) */
  if (ui.omenu) {
    /* the organizer's menu open on a phone closes first, as a window does (Rayan, 26 Dec. 2026) */
    orgMenu(false);
    if (NAV.stack.length) navArm();
    return;
  }
  navPop();
}
/* Back to the step before (the back gesture, and the « ‹ » of the organizer pages since 18.121). false: nothing to go back to. */
function navPop() {
  NAV.done = true;
  const s = NAV.stack.pop();
  if (!s) return false;
  ui.anim = 'page';
  ui.route = s.route;
  ui.id = s.id;
  ui.orgEv = s.orgEv;
  ui.op = s.op;
  ui.backTo = s.backTo;
  const h = s.route === 'ev' ? 'ev-' + s.id : s.route;
  history.replaceState(null, '', '#' + h);
  render();
  window.scrollTo(0, s.y || 0);
  if (NAV.stack.length) navArm();
  else navTrim();
  return true;
}
/* A sheet closed with its own button while nothing else is on the stack: drop the extra entry so the next back gesture is not wasted. */
function navAfterClose() {
  setTimeout(navTrim, 0);
}
function go(route, id) {
  const before = NAV.before || navSnap();
  NAV.before = null;
  ui.anim = 'page';
  ui.route = route;
  ui.id = id || null;
  const h = route === 'ev' ? 'ev-' + id : route;
  if (location.hash.slice(1) !== h) history.replaceState(null, '', '#' + h);
  render();
  window.scrollTo(0, 0);
  navStep(before);
}
/* Team names are links to the team's schedule everywhere. */
const tl = (id, cls = '') =>
  id && S.teams[id]
    ? `<span class="tl ${cls}" data-act="team" data-t="${id}">${tdot(id)}${esc(tName(id))}</span>`
    : `<span class="${cls}">${esc(tName(id))}</span>`;
const side = (m, k, cls = '') =>
  m[k] ? tl(m[k], cls) : `<span class="muted ${cls}">${esc(slotLabel(m[k === 'home' ? 'hs' : 'as'], m))}</span>`;
const refHtml = m =>
  m.ref && !refBad(m)
    ? tl(m.ref)
    : m.refSpec && !m.ref
      ? `<span class="muted">${T('TBD')} · ${esc(slotLabel(m.refSpec, m))}</span>`
      : `<span class="chip bad">${T('No referee')}</span>`;
const refText = m =>
  m.ref && !refBad(m) ? tName(m.ref) : m.refSpec && !m.ref ? T('TBD') + ' · ' + slotLabel(m.refSpec, m) : T('No referee');

/* ---------- Home: my schedule ---------- */
function confirmer(m) {
  if (m.status !== 'posted') return false;
  const by = m.postedTeam,
    other = by === m.home ? m.away : by === m.away ? m.home : null;
  return other ? onTeam(other) : false;
}
function mRow(m, showEv, pov) {
  const ev = evById(m.ev),
    r = res(m),
    role = pov ? (m.ref === pov ? 'ref' : null) : myRole(m);
  const cls = t => ((pov ? t === pov : onTeam(t)) ? 'me ' : '') + (played(m) && r.winner === t ? 'win' : '');
  let right = '';
  const wl =
    pov && played(m) && (m.home === pov || m.away === pov)
      ? r.winner === pov
        ? `<b class="wl w">${T('W')}</b> `
        : r.winner
          ? `<b class="wl l">${T('L')}</b> `
          : `<b class="wl">${T('T')}</b> `
      : '';
  if (played(m))
    right =
      `<div class="num">${wl}${r.hw}–${r.aw}</div><div class="ct num">${setsText(m.sets)}</div>` +
      `${m.status === 'posted' ? `<span class="chip warn">${T('To confirm')}</span>` : ''}`;
  else if (m.live) right = `<span class="live">${T('LIVE')}</span><div class="ct num">${setsText(m.live)}</div>`;
  else if (role === 'ref') right = `<span class="chip warn">${pov ? T('Ref') : T('You ref')}</span>`;
  const tag = `<span class="ct">${showEv ? esc(ev.name) + ' · ' : ''}${stageLabel(m)} · ${T('Ref')}: ${refHtml(m)}</span>`;
  return (
    `<button class="mrow ${chgWas(m) ? 'chg' : chgDim(m) ? 'chgoff' : ''}" data-act="match" data-id="${m.id}"><div><div class="tm num">` +
    `${fTime(m.start)}</div><div class="ct">${esc(cName(m.court))}</div>${chgWas(m) ? chgTag(chgWas(m)) : ''}</div>
   <div class="teams">` +
    `${side(m, 'home', cls(m.home))}${side(m, 'away', cls(m.away))}${tag}</div><div class="score">${right}</div>` +
    `</button>`
  );
}

/* ---------- Tournaments (public discovery) ---------- */
const CITY = {
  'Montréal': [45.5017, -73.5673],
  'Laval': [45.6066, -73.7124],
  'Longueuil': [45.5312, -73.5181],
  'Québec': [46.8139, -71.208],
  'Sherbrooke': [45.4042, -71.8929],
  'Gatineau': [45.4765, -75.7013],
  'Trois-Rivières': [46.343, -72.543],
  'Saint-Jean-sur-Richelieu': [45.3071, -73.2626],
  'Ottawa': [45.4215, -75.6972],
  'Toronto': [43.6532, -79.3832]
};
function km(a, b) {
  if (!CITY[a] || !CITY[b]) return 0;
  const [la1, lo1] = CITY[a],
    [la2, lo2] = CITY[b],
    r = Math.PI / 180,
    x = Math.sin(((la2 - la1) * r) / 2) ** 2 + Math.cos(la1 * r) * Math.cos(la2 * r) * Math.sin(((lo2 - lo1) * r) / 2) ** 2;
  return Math.round(12742 * Math.asin(Math.sqrt(x)));
}
const publicEvents = () => S.events.filter(e => e.listed !== false && lastDay(e) >= midnight(Date.now())).sort((a, b) => a.start - b.start);
/* ---------- Tournament page ---------- */
const divFilter = ev =>
  (ui.schedDiv && !ev.divs.some(d => d.id === ui.schedDiv) && (ui.schedDiv = ''), 0) ||
  `<div class="field" style="max-width:320px"><label for="sd">${T('Division')}</label>` +
    `<select id="sd" data-ui="schedDiv"><option value="">${T('All divisions')}</option>` +
    `${ev.divs.map(d => `<option value="${d.id}" ${ui.schedDiv === d.id ? 'selected' : ''}>${esc(d.name)}</option>`).join('')}` +
    `</select></div>`;
const pauseText = p => `${p.label || T('Pause')} · ${fTime(p.s)} – ${fTime(p.e)}`;
function schedHtml(ev, editable, divId, only) {
  if (divId && !ev.divs.some(d => d.id === divId)) divId = '';
  /* only = one team: the matches it plays, referees, or may still play (bracket) */
  const role = m =>
    !only
      ? ''
      : m.home === only || m.away === only
        ? 'play'
        : m.ref === only
          ? 'ref'
          : (!m.home || !m.away) && m.stage !== 'pool' && maybeIn(m).has(only)
            ? 'maybe'
            : '';
  const maybeAt = only
    ? S.matches
        .filter(m => m.ev === ev.id && role(m) === 'maybe')
        .map(m => m.start)
        .sort((a, b) => a - b)[0]
    : null; /* bracket matches it may play: one line, not every possible match */
  const ms = S.matches
    .filter(
      m =>
        m.ev === ev.id &&
        (!divId || m.div === divId) &&
        (!editable || !ui.onlyNoRef || noRefM(m)) &&
        (!only || (role(m) && role(m) !== 'maybe'))
    )
    .sort((a, b) => a.start - b.start || a.court.localeCompare(b.court, undefined, { numeric: true }));
  if (!ms.length && !maybeAt)
    return (
      `<div class="empty">${ui.onlyNoRef && editable ? (only ? T('This team has no match without a referee.') : T('Every match has a referee.')) : only ? T('No match for this team.') : T('No matches yet.')}` +
      `</div>`
    );
  let h = '',
    ld = null,
    lt = null;
  ms.forEach(m => {
    const dd = midnight(m.start);
    if (dd !== ld) {
      if (lt !== null) h += `</div>`;
      ld = dd;
      lt = null;
      h += `<div class="dayh">${ev.days > 1 ? T('Day {0}', dayIndex(ev, m.start) + 1) + ' · ' : ''}${fDate(m.start)}</div>`;
    }
    if (m.start !== lt) {
      if (lt !== null) {
        h += `</div>`;
        const pz = pausesOn(ev, dayIndex(ev, m.start)).filter(p => p.s >= lt && p.e <= m.start);
        pz.forEach(p => {
          h += `<div class="pzband">${esc(pauseText(p))}</div>`;
        });
      }
      lt = m.start;
      const r = role(m);
      h +=
        `<div class="sloth num">` +
        `${fTime(m.start)}${r === 'ref' ? ` · <span class="chip warn">${T('Refereeing')}</span>` : ''}</div>` +
        `<div class="mcards">`;
    }
    h += editable ? mCardEd(m) : mCard(m);
  });
  if (lt !== null) h += `</div>`;
  if (maybeAt)
    h +=
      `<div class="banner"><span class="grow">` +
      `${T('Playoffs: from {0} if it qualifies. Its matches appear here once the pools are over.', fDay(maybeAt) + ' ' + fTime(maybeAt))}` +
      `</span></div>`;
  /* Rayan, 26 Dec. 2026 (« une légende partout où il y a un code de couleur »): the organizer's cards carry the colour of their
     category; a list has no courts across, so the legend of the grids comes as its chips (js/legend.js) */
  const key = editable ? legendOf(gridCells(ev.divs, ms), ev.divs, { list: true }).top : '';
  return `${key}<div class="sched">${h}</div>`;
}

/* Teams that cannot take this match's referee duty: playing at that time, or already refereeing as many courts as one team may cover. */
function busyAt(m) {
  const set = new Set(),
    same = S.matches.filter(x => x.ev === m.ev && x.id !== m.id && overlap(x, m)),
    cap = refCap(evById(m.ev)),
    n = {};
  same.forEach(x => {
    [x.home, x.away].forEach(t => t && set.add(t));
    if (x.ref) n[x.ref] = (n[x.ref] || 0) + 1;
  });
  Object.entries(n).forEach(([t, k]) => {
    if (k >= cap) set.add(t);
  });
  [m.home, m.away].forEach(t => t && set.add(t));
  return set;
}
/* Teams that play at this time on any court (another match of the same slot). */
const playsNow = m =>
  new Set(
    S.matches
      .filter(x => x.ev === m.ev && x.id !== m.id && overlap(x, m))
      .flatMap(x => [x.home, x.away])
      .filter(Boolean)
  );
function refSelect(m) {
  const d = divOf(m),
    busy = busyAt(m),
    auto = m.refSpec && !m.refManual;
  const opts = [`<option value="">${T('— No referee —')}</option>`];
  if (m.refSpec)
    opts.push(
      `<option value="spec" ${auto ? 'selected' : ''}>` +
        `${esc(slotLabel(m.refSpec, m))}${m.ref ? ' = ' + esc(tName(m.ref)) : ''} (${T('auto')})</option>`
    );
  const maybe = maybeIn(m),
    sure = new Set([m.home, m.away].filter(Boolean)),
    now = playsNow(m); /* plays this match, or another match at the same time */
  [...d.teams]
    .sort((a, b) => tName(a).localeCompare(tName(b)))
    .forEach(t =>
      opts.push(
        `<option value="${t}" ${!auto && m.ref === t ? 'selected' : ''} ` +
          `${sure.has(t) || now.has(t) || maybe.has(t) ? 'disabled' : ''}>` +
          `${esc(tName(t))}${sure.has(t) ? ' · ' + T('plays this match') : now.has(t) ? ' · ' + T('plays at this time') : maybe.has(t) ? ' · ' + T('may play this match') : busy.has(t) && m.ref !== t ? ' · ' + T('busy') : ''}` +
          `</option>`
      )
    );
  /* 18.46 (Muse, audit 18.42: a match showed "No referee" under a banner saying every match has one). After an absence a free
     team of another category can referee (Rayan: "if needed, the referees can come from the other categories"), but this list only
     knew the match's own category, so it showed nothing selected. The referee in place is always listed; for a pool match, the
     free teams of the other categories are offered too (in the playoffs the referees stay in the category). */
  const ev = evById(m.ev),
    mine = new Set(d.teams),
    others = ev.divs
      .filter(x => x.id !== d.id)
      .flatMap(x => x.teams)
      .filter(t => (m.stage === 'pool' && !now.has(t)) || (!auto && m.ref === t));
  if (others.length)
    opts.push(
      `<optgroup label="${T('Other categories')}">` +
        `${others
          .sort((a, b) => tName(a).localeCompare(tName(b)))
          .map(
            t =>
              `<option value="${t}" ${!auto && m.ref === t ? 'selected' : ''}>` +
              `${esc(tName(t))}${busy.has(t) && m.ref !== t ? ' · ' + T('busy') : ''}</option>`
          )
          .join('')}` +
        `</optgroup>`
    );
  if (!auto && m.ref && !mine.has(m.ref) && !others.includes(m.ref) && S.teams[m.ref])
    opts.push(`<option value="${m.ref}" selected>${esc(tName(m.ref))}</option>`);
  return (
    `<select data-ref="${m.id}" aria-label="${T('Referee')}" ${noRefM(m) ? 'style="border-color:var(--bad)"' : ''}` +
    `>${opts.join('')}</select>`
  );
}
function teamSub(t) {
  const T0 = team(t),
    ev = evById(T0.ev),
    div = ev.divs.find(d => d.id === T0.div),
    pool = div.pools.find(p => p.teams.includes(t));
  let place = '';
  if (pool && canSeeSched(ev)) {
    const st = table(poolGames(T0.ev, div.id, pool.id), pool.teams, div),
      i = st.findIndex(r => r.t === t),
      r = st[i];
    if (r) place = ` · ${r.w}–${r.l}${r.tie ? '–' + r.tie : ''}${r.mp ? ' · ' + ord(i + 1) : ''}`;
  }
  return (
    `<span class="muted small num">` +
    `${ui.route === 'ev' && ui.id === ev.id ? '' : esc(ev.name) + ' · '}${esc(div.name)}${pool ? ' · ' + T('Pool {0}', pool.id) : ''}${place}` +
    `</span>`
  );
}

function teamStrip(t) {
  const T0 = team(t),
    ev = evById(T0.ev),
    div = ev.divs.find(d => d.id === T0.div),
    pool = div && div.pools.find(p => p.teams.includes(t));
  if (!pool || !canSeeSched(ev)) return '';
  const st = table(poolGames(T0.ev, div.id, pool.id), pool.teams, div),
    i = st.findIndex(r => r.t === t),
    r = st[i];
  if (!r) return '';
  const pd = r.pw - r.pl;
  return (
    `<section class="sboard"><div><b class="lime">${r.mp ? ord(i + 1) : '–'}</b><span>${T('in Pool {0}', pool.id)}` +
    `</span></div><div><b class="num">${r.w}–${r.l}${r.tie ? '–' + r.tie : ''}</b><span>${T('matches')}</span>` +
    `</div><div><b class="num">${pd > 0 ? '+' : ''}${pd}</b><span>${T('points')}</span></div></section>`
  );
}
/* One match of a team, seen from that team: the time first, then who and where, then how it went. */
function myRow(m, t, next) {
  const r = res(m),
    ref = m.ref === t && m.home !== t && m.away !== t,
    ok = m.home === t ? 'away' : 'home',
    done = played(m);
  const nm = k => (m[k] ? esc(tName(m[k])) : esc(slotLabel(m[k === 'home' ? 'hs' : 'as'], m)));
  const opp = m[ok] ? tdot(m[ok]) + esc(tName(m[ok])) : `<i>${esc(slotLabel(m[ok === 'home' ? 'hs' : 'as'], m))}</i>`;
  const tag =
    done && !ref
      ? r.winner === t
        ? ['won', T('Won')]
        : r.winner
          ? ['lost', T('Lost')]
          : ['', T('Tie')]
      : m.live
        ? ['live', T('LIVE')]
        : next
          ? ['next', T('Next')]
          : ref
            ? ['', T('Ref')]
            : ['', ''];
  const sub = [
    esc(cName(m.court)),
    esc(mTag(m, false)),
    ref ? `${nm('home')} ${T('vs')} ${nm('away')}` : '',
    ref && m.stage !== 'pool' && !done ? T('Cannot referee? Your team finds its own replacement.') : '',
    done ? setsText(m.sets) : m.live ? setsText(m.live) : next ? until(m.start) : '',
    m.status === 'posted' ? T('To confirm') : ''
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    `<button class="trw ${next ? 'next' : ''}" data-act="match" data-id="${m.id}"><span class="trw-t num">` +
    `${fTime(m.start)}</span><span class="grow"><b>` +
    `${ref ? T('Referee duty') : `<span class="vsw">${T('vs')}</span>` + opp}</b><span class="tm2">${sub}</span>` +
    `</span>${tag[1] ? `<span class="trw-r ${tag[0]}">${tag[1]}</span>` : ''}</button>`
  );
}
function teamSched(t, cards) {
  const T0 = team(t),
    ev = evById(T0.ev);
  if (!canSeeSched(ev)) return `<div class="empty">${T('The schedule appears here when the organizer starts the tournament.')}</div>`;
  const ms = S.matches.filter(m => m.ev === T0.ev && (m.home === t || m.away === t || m.ref === t)).sort((a, b) => a.start - b.start);
  const pending =
    !ms.some(m => m.stage !== 'pool' && (m.home === t || m.away === t)) &&
    S.matches.some(m => m.ev === T0.ev && m.div === T0.div && m.stage !== 'pool' && !played(m));
  const nx = cards ? ms.find(m => !played(m) && m.start + 30 * MIN > Date.now()) : null;
  let h = '',
    ld = null;
  ms.forEach(m => {
    const dd = midnight(m.start);
    if (dd !== ld) {
      ld = dd;
      h += `<div class="dayh">${fDay(m.start)}</div>`;
    }
    h += cards ? myRow(m, t, m === nx) : mRow(m, false, t);
  });
  if (cards)
    return (
      (h || `<div class="empty">${T('No matches yet.')}</div>`) +
      (pending
        ? `<div class="trw" style="cursor:default"><span class="trw-t">${T('Then')}</span><span class="grow">` +
          `<span class="muted">${T('Playoffs · set after pools')}</span></span></div>`
        : '')
    );
  return (
    (h || `<div class="empty">${T('No matches yet.')}</div>`) +
    (pending
      ? `<div class="mrow" style="cursor:default"><div class="ct">${T('Then')}</div><div class="teams">` +
        `<span class="muted">${T('Playoffs · set after pools')}</span></div><div></div></div>`
      : '')
  );
}
function teamModal(t) {
  const T0 = team(t);
  if (!T0) return;
  modal(
    `${head(esc(T0.name) + (T0.test ? ` <span class="chip">${T('Test')}</span>` : ''))}${teamSub(t)}` +
      /* 18.111 (Rayan: « je suis perdu sur cet écran »). The players in a short wrapped list, then the team's matches as on « My team »:
         from the team's side (« vs » the opponent, referee duties marked, the next match flagged), each row opening its match. */
      `
   <div class="tplay"><span class="lbl">${T('Players')} · ${T0.players.length}</span>` +
      `<div class="tplay-w">${T0.players.map(pl).join('')}</div></div>
   <div class="mylist">${teamSched(t, true)}` +
      `</div>
   ${isAdmin(evById(T0.ev)?.org) && !isFinished(evById(T0.ev)) && S.matches.some(m => m.ev === T0.ev && [m.home, m.away, m.ref].includes(t)) ? `<button class="btn danger" data-act="withdraw" data-t="${t}">${T('This team is absent')}</button>` : ''}` +
      `
   ${canSeeSched(evById(T0.ev)) && S.matches.some(m => m.home === t || m.away === t || m.ref === t) ? `<button class="btn" data-act="teamCal" data-t="${t}">` + `${ic('dl', 18)}${T('Download this team’s calendar (.ics)')}</button>` : ''}`
  );
}
function bracketHtml(ev, div, stage) {
  const ms = S.matches.filter(m => m.ev === ev.id && m.div === div.id && m.stage === stage);
  if (!ms.length) return `<div class="empty">${T('No consolation bracket.')}</div>`;
  const rounds = [...new Set(ms.map(m => m.round))].sort((a, b) => a - b);
  const cnt = r => ms.filter(m => m.round === r).length;
  return (
    `<div class="bracket">` +
    `${rounds
      .map(
        (r, ri) =>
          `<div class="bround ${ri && cnt(rounds[ri - 1]) === 2 * cnt(r) ? 'link' : ''}">` +
          `${ms
            .filter(m => m.round === r)
            .sort((a, b) => +(/\d+$/.exec(a.label) || [0])[0] - +(/\d+$/.exec(b.label) || [0])[0])
            .map(m => {
              return (
                `<div class="bcell">` +
                mCard(
                  m,
                  `<b>${esc((m.stage === 'cons' ? T('Consolation') + ' · ' : '') + lab(m.label))}</b><span class="muted">` +
                    `${ev.days > 1 ? fDay(m.start) + ' ' : ''}${fTime(m.start)} · ${esc(cName(m.court))}</span>`
                ) +
                `</div>`
              );
            })
            .join('')}` +
          `</div>`
      )
      .join('')}` +
    `</div>`
  );
}
/* Live courts: scoreboard cards. Order on every card: court + status, phase · time, the two teams with set scores,
   referee, main action, then a footer with the next match and the last result (editable by the allowed people). */
function lcTeam(m, k, sets, lead) {
  const t = m[k],
    idx = k === 'home' ? 0 : 1;
  const name = t
    ? `${tdot(t)}<span class="lc-n tl" data-act="team" data-t="${t}">${esc(tName(t))}</span>`
    : `<i class="tdot" style="background:var(--line)"></i><span class="lc-n tbd">` +
      `${esc(slotLabel(m[k === 'home' ? 'hs' : 'as'], m))}</span>`;
  return (
    `<div class="lc-row ${lead === idx ? 'lead' : ''}">${name}<span class="lc-sets num">` +
    `${(sets || []).map((st, si) => `<b class="${st[idx] > st[1 - idx] && si < sets.length - (m.live && !played(m) ? 1 : 0) ? 'won' : ''}">` + `${st[idx]}</b>`).join('')}` +
    `</span></div>`
  );
}
function liveHtml(ev) {
  const now = Date.now(),
    today = midnight(now),
    ms = S.matches.filter(m => m.ev === ev.id && midnight(m.start) === today);
  const slotLen = slotMin(ev) * MIN,
    shouldBeDone = ms.filter(m => mEnd(m) <= now && m.home && m.away).length,
    done = ms.filter(played).length,
    behind = shouldBeDone - done;
  const courts = [...new Set(ms.map(m => m.court))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  const lateN = courts.filter(c => {
    const cur = ms
      .filter(m => m.court === c)
      .sort((a, b) => a.start - b.start)
      .find(m => !played(m));
    return cur && !cur.live && cur.start <= now - 5 * MIN && cur.home && cur.away;
  }).length;
  const mineOf = m => onTeam(m.home) || onTeam(m.away) || onTeam(m.ref);
  const myM = ms.filter(m => !played(m) && mineOf(m)).sort((x, y) => x.start - y.start)[0],
    myCourt = myM ? myM.court : null;
  let h =
    `<section class="lv"><div class="lv-h"><h2 class="sh">${T('All courts')}</h2><span class="small num"><b>` +
    `${done}/${ms.length}</b> ${T('played')} · ` +
    `${behind > 1 ? `<b class="badt">${T('{0} behind schedule', behind)}</b>` : lateN ? `<b class="badt">${lateN === 1 ? T('1 court running late') : T('{0} courts running late', lateN)}</b>` : T('on time')}` +
    `</span></div>`;
  const nm = (m, k) =>
    m[k]
      ? `<span>${tdot(m[k])}<span>${esc(tName(m[k]))}</span></span>`
      : `<span><i class="tdot" style="background:var(--line)"></i><span><i>` +
        `${esc(slotLabel(m[k === 'home' ? 'hs' : 'as'], m))}</i></span></span>`;
  courts.forEach(c => {
    const cm = ms.filter(m => m.court === c).sort((x, y) => x.start - y.start),
      cur = cm.find(m => !played(m)),
      last = cm.filter(played).slice(-1)[0],
      shown = cur || last;
    const num = /^Court (\d+)$/.exec(c || ''),
      late = cur && !cur.live && cur.start <= now - 5 * MIN && cur.home && cur.away;
    let sc = '– –',
      st = ['', ''];
    if (cur && cur.live) {
      const sets = cur.live,
        l = sets[sets.length - 1];
      sc = l ? l[0] + '–' + l[1] : '0–0';
      st = ['good', T('Set {0}', Math.max(1, sets.length))];
    } else if (late) st = ['bad', T('Late · {0} min', Math.round((now - cur.start) / MIN))];
    else if (cur) st = ['', T('Next · {0}', fTime(cur.start))];
    else if (last) {
      const r = res(last);
      sc = r.hw + '–' + r.aw;
      st = ['', T('Done')];
    }
    const mine = c === myCourt,
      due = cur && canScore(cur),
      canEd = last && canScore(last) && canEditScore(last);
    const you = !mine
      ? ''
      : `<span class="lv-you"><span class="yours">${T('Your court')}</span>` +
        `${myM === cur && cur.live && !onTeam(myM.ref) ? T('You are playing here now') : onTeam(myM.home) || onTeam(myM.away) ? T('You play next here · {0}', fTime(myM.start)) : T('You referee next here · {0}', fTime(myM.start))}` +
        `</span>`;
    const row = m =>
      `<button class="lc-li ${m === cur ? 'cur' : ''} ${played(m) ? 'done' : ''}" data-act="match" data-id="${m.id}` +
      `"><span class="num lc-t">${fTime(m.start)}</span><span class="lc-mt">` +
      `${m.home ? tl(m.home) : `<i>${esc(slotLabel(m.hs, m))}</i>`} ${T('vs')} ` +
      `${m.away ? tl(m.away) : `<i>${esc(slotLabel(m.as, m))}</i>`}</span><span class="num lc-s">` +
      `${played(m) ? setsText(m.sets) : m === cur ? (m.live ? T('LIVE') : T('Now')) : ''}</span></button>`;
    const act = due
      ? `<button class="btn ${cur.live ? 'primary' : 'lime'} lc-act" data-act="score" data-id="${cur.id}">` +
        `${cur.live ? T('Keep score') : T('Enter score')}</button>`
      : canEd
        ? `<button class="btn lc-act" data-act="score" data-id="${last.id}">${T('Edit score')}</button>`
        : '';
    const open = ui.openCourt === c;
    h +=
      `<details class="lvr ${mine ? 'mine' : ''} ${num ? '' : 'named'}" ${open ? 'open' : ''} data-court="${esc(c)}` +
      `"><summary>${you}${num ? `<span class="lv-c num">${T('C{0}', num[1])}</span>` : ''}<span class="lv-tm">` +
      `${num ? '' : `<span class="lv-cn">${esc(c)}</span>`}${shown ? nm(shown, 'home') + nm(shown, 'away') : `<span><span class="muted">${T('No more matches on this court today.')}</span></span>`}` +
      `</span><span class="lv-sc"><b class="num">${sc}</b><span class="${st[0]}">${st[1]}</span></span>` +
      `</summary>
      <div class="lv-more">` +
      `${cur ? `<div class="lc-ph">${esc(mTag(cur))} · ${T('planned at {0}', fTime(cur.start))}</div><div class="lc-ref">` + `${ic('whistle', 13)} ${refHtml(cur)}</div>` : ''}${act}${cm.length ? `<div class="lc-list">${cm.map(row).join('')}</div>` : ''}` +
      `</div></details>`;
  });
  return h + `</section>`;
}

/* ---------- Standings table: shows the ranking order and what separated each team from the one above ---------- */

function standTable(st, div, pool) {
  const pi = pool ? div.pools.indexOf(pool) : -1,
    showT = div.split === 'tie' || st.some(r => r.tie),
    sg = v => (v > 0 ? '+' : '') + v,
    q = div.poMode === 'overall' || pi < 0 ? 0 : poQuotas(div).qm[pi] || 0;
  return (
    `<table class="stand2"><thead><tr><th class="c-n">#</th><th class="c-t">${T('Team')}</th><th title="` +
    `${esc(T('Wins – losses'))}">${T('W–L')}</th><th title="${esc(T('Sets won – lost'))}">${T('Sets')}</th>` +
    `<th title="${esc(T('Point difference'))}">${T('Pts ±')}</th></tr></thead><tbody>
   ` +
    `${st.map((r, i) => `<tr class="tap ${onTeam(r.t) ? 'mine' : ''} ${i < q ? 'q' : ''}" data-act="team" data-t="${r.t}">` + `<td class="c-n num">${i + 1}</td><td class="c-t">${tdot(r.t)} ${esc(tName(r.t))}</td><td class="num">${r.w}–` + `${r.l}${showT && r.tie ? '–' + r.tie : ''}</td><td class="num">${r.sw}–${r.sl}</td><td class="num">` + `${r.mp ? sg(r.pw - r.pl) : '—'}</td></tr>`).join('')}` +
    `
   </tbody></table>${q ? `<span class="hint"><i class="qkey"></i> ${T('Goes to the main bracket')}</span>` : ''}`
  );
}
/* The tie-break, shown as the actual calculation (like MyTeamClick): first calculation = first criterion. */
const TBX = {
  owp: 'Strength of the opponents faced (their win %)',
  setPct: 'Ratio of sets (won ÷ played), all teams of the pool',
  h2hSets: 'Ratio of sets (won ÷ played), only between the tied teams',
  h2hPts: 'Ratio of points (for ÷ against), only between the tied teams',
  pointRatio: 'Ratio of points (for ÷ against), all teams of the pool',
  setRatio: 'Ratio of sets (won ÷ lost), all teams of the pool',
  pts: 'Match points (win 2, tie 1)',
  wins: 'Matches won',
  setDiff: 'Set difference (won − lost)',
  pointDiff: 'Point difference (for − against)',
  h2h: 'Wins between the tied teams',
  name: 'Alphabetical order'
};
function tbExplain(evId, divId, poolId) {
  const ev = evById(evId),
    d = ev.divs.find(x => x.id === divId),
    p = d.pools.find(x => x.id === poolId),
    ms = poolGames(ev.id, d.id, p.id),
    log = [];
  const num = x => (Number.isInteger(x) ? String(x) : x.toFixed(3).replace(/0+$/, '').replace(/\.$/, ''));
  let body;
  if (!ms.some(played))
    body =
      `<p class="muted" style="margin:0">` +
      `${T('No match played yet. The ranking will follow these calculations, in this order:')}</p><ol class="tbx-l">` +
      `${d.tb.map(k => `<li>${T(TBX[k] || TBN[k])}</li>`).join('')}</ol>`;
  else {
    table(ms, p.teams, d, log);
    body = log
      .map(x => {
        const pad = `style="margin-left:${Math.min(x.depth, 4) * 14}px"`;
        if (x.tie)
          return (
            `<div class="tbx-tie" ${pad}>` +
            `${T('{0} teams are tied at {1}', x.tie, x.val.d !== undefined ? num(x.val.v) : num(x.val.v))}</div>`
          );
        if (x.na)
          return (
            `<div class="tbx-step" ${pad}><div class="tbx-h">${T(TBX[x.k])}</div><div class="tbx-na">` +
            `${T('Not applicable: the tied teams did not all play each other.')}</div></div>`
          );
        return (
          `<div class="tbx-step" ${pad}><div class="tbx-h">${T(TBX[x.k] || x.k)}</div>` +
          `${x.rows.map(r => `<div class="tbx-r"><span>${esc(tName(r.t))}</span><b class="num">` + `${r.d !== undefined ? (r.d ? `${r.n} / ${r.d} = ${num(r.v)}` : `${r.n} / ${r.d} = —`) : r.v !== undefined ? num(r.v) : ''}` + `</b></div>`).join('')}` +
          `</div>`
        );
      })
      .join('');
  }
  modal(
    `${head(T('Tie-break · Pool {0}', p.id))}<span class="muted small">${esc(d.name)} · ` +
      `${T('Each calculation breaks the ties left by the one before.')}</span><div class="tbx">${body}</div>` +
      `<button class="btn primary" data-act="close">${T('OK')}</button>`
  );
}

/* ---------- Shared building blocks: info tiles, player links, team rosters ---------- */
/* Small calendar square: weekday, day, month (same look as the tournament list). */
/* 17.5 (option D): the tile shows the start time instead of the month when the list is already grouped by month; otherwise the month on top. */
const shortTime = t => {
  const d = new Date(t);
  return LANG === 'fr' ? d.getHours() + ' h' + (d.getMinutes() ? ' ' + pad(d.getMinutes()) : '') : d.getHours() + ':' + pad(d.getMinutes());
};
const timeBlock = (ts, cls = '', grouped = false) => {
  const d = new Date(ts);
  return (
    `<span class="dt ${cls}"><span class="wd">` +
    `${grouped ? WDS[LANG][d.getDay()].replace('.', '') : MO[LANG][d.getMonth()].replace('.', '')}</span>` +
    `<span class="d num">${d.getDate()}</span><span class="h">${shortTime(ts)}</span></span>`
  );
};
const dateBlock = (ts, cls = '') => {
  const d = new Date(ts);
  return (
    `<span class="dt ${cls}"><span class="wd">${WDS[LANG][d.getDay()].replace('.', '')}</span><span class="d num">` +
    `${d.getDate()}</span><span class="m">${MO[LANG][d.getMonth()].replace('.', '')}</span></span>`
  );
};
/* Info tiles: label above value; a date square sits to the right of its label so the tile stays as short as the others. */
const tiles = pairs =>
  `<div class="tiles">${pairs
    .filter(Boolean)
    .map(([l, v]) =>
      /class="dt/.test(v)
        ? `<div class="tile side"><span class="lbl">${l}</span>${v}</div>`
        : `<div class="tile"><span class="lbl">${l}</span><b>${v}</b></div>`
    )
    .join('')}</div>`;
/* One name per match format everywhere (same words as the format choices). */
function shortFmt(key) {
  const f = F(key),
    pts = f.n > 1 && f.last !== f.pts ? f.pts + ' / ' + f.last : f.pts;
  const kind =
    f.n === 1 ? T('1 set only') : f.kind === 'f' ? T('{0} sets', f.n) : f.n === 3 ? T('2 sets + tiebreak') : T('Best of {0}', f.n);
  return kind + ' · ' + T('{0} pts', pts);
}

const pl = u =>
  isFav(u)
    ? `<button class="pl fav" data-act="player" data-u="${u}" title="${T('In your favorites')}">` +
      `<span class="star" aria-hidden="true">★</span>${esc(S.users[u]?.name || '?')}</button>`
    : `<button class="pl" data-act="player" data-u="${u}">${esc(S.users[u]?.name || '?')}</button>`;
/* Favorites (people you know, or know are good) registered in a tournament: shown with a star everywhere. */
const favIn = (ev, d) => {
  const set = new Set(S.favs[S.me] || []);
  if (!set.size) return [];
  return [
    ...new Set(
      (d ? [d] : ev.divs)
        .flatMap(x => x.teams)
        .flatMap(t => team(t)?.players || [])
        .filter(u => set.has(u))
    )
  ];
};
const favBadge = n =>
  n ? `<span class="favn" title="${n === 1 ? T('1 of your favorites plays') : T('{0} of your favorites play', n)}">★ ${n}</span>` : '';
const rosterRows = (ids, ev, d) =>
  ids
    .map((t, i) => {
      const T0 = team(t),
        mine = onTeam(t) && ev;
      let st = '';
      if (mine) {
        const w = d.wait.indexOf(t);
        const more = w >= 0 ? T('waiting list #{0}', w + 1) : T0.paid ? '' : T('unpaid');
        st =
          (more ? `<span class="rst ${w >= 0 || !T0.paid ? 'warn' : ''}">${more}</span>` : '') +
          ((w < 0 && !T0.paid && d.price && (ev.online || (payMode(ev) === 'etransfer' && ev.etTo))) || (ev.regOpen && !ev.started)
            ? `<span class="row" style="gap:6px">` +
              `${w < 0 && !T0.paid && ev.online && d.price ? `<button class="btn sm primary" data-act="paypal" data-t="${t}">${T('Pay {0} $', d.price)}</button>` : ''}${w < 0 && !T0.paid && d.price && payMode(ev) === 'etransfer' && ev.etTo ? `<button class="btn sm primary" data-act="payInfo" data-t="${t}">${T('How to pay')}</button>` : ''}${ev.regOpen && !ev.started ? `<button class="btn sm" data-act="editTeam" data-t="${t}">${T('Roster')}</button>` : ''}` +
              `</span>`
            : '');
      }
      return (
        `<div class="rrow ${mine ? 'mine' : ''}"><div class="rleft"><span class="yrow">` +
        `<button class="rteam" data-act="team" data-t="${t}">${tdot(t)} ${i + 1}. ${esc(T0.name)} ` +
        `${favBadge(T0.players.filter(isFav).length)}</button>` +
        `${mine ? `<span class="yours">${T('Your team')}</span>` : ''}</span>${st}</div><div class="rplayers">` +
        `${T0.players.map(pl).join('')}</div></div>`
      );
    })
    .join('');
const isFav = u => (S.favs[S.me] || []).includes(u);
function playerModal(u) {
  const x = S.users[u];
  if (!x) return;
  const teams = Object.values(S.teams)
    .filter(t => t.players.includes(u) && evById(t.ev) && evById(t.ev).divs.some(d => d.teams.includes(t.id) || d.wait.includes(t.id)))
    .sort((a, b) => evById(a.ev).start - evById(b.ev).start);
  const ini = (x.first[0] || '') + (x.last[0] || '');
  modal(
    `${head('')}
   <div class="pcard"><span class="pav">${esc(ini)}</span><div><h2>${esc(x.name)}</h2>` +
      `<span class="muted small">${esc(T(x.level || 'Intermediate'))}</span></div></div>
   ` +
      `${u !== S.me ? `<button class="btn ${isFav(u) ? '' : 'primary'}" data-act="fav" data-u="${u}">` + `${isFav(u) ? '★ ' + T('In your favorites · remove') : '☆ ' + T('Add to favorites')}</button>` + `<span class="hint">${T('Favorites appear first when you add players to a team.')}</span>` : ''}` +
      `
   ${teams.length ? `<span class="lbl">${T('Teams')}</span><div class="tlist">` + `${teams.map(t => `<button class="orow" data-act="team" data-t="${t.id}"><span class="grow"><b>${esc(t.name)}</b>` + `<span class="tm2">${esc(evById(t.ev).name)} · ${fDate(evById(t.ev).start)}</span></span>${CHEVR}</button>`).join('')}` + `</div>` : ''}`
  );
}
/* ---------- Categories on the Info tab: name + count, tap to open the team list (no repeated info) ---------- */
function divCard(ev, d) {
  const left = d.max - d.teams.length,
    mine = d.teams.concat(d.wait).filter(onTeam),
    os = (ui.openDiv || {})[d.id],
    open = os === undefined ? mine.length > 0 : !!os;
  const count =
    left <= 0
      ? chip(d.wait.length ? T('Full · {0} waiting', d.wait.length) : T('Full'), 'bad')
      : chip(T('{0}/{1} teams', d.teams.length, d.max), left <= 2 ? 'warn' : 'nb'); /* 18.124: C1 badge */
  const same = d.fmt === d.rfmt.f;
  let h =
    `<section class="dcard ${open ? 'open' : ''} ${mine.length ? 'mine' : ''} ` +
    `${open && ui.justOpen === d.id ? 'just' : ''}"><button class="dhead" data-act="divOpen" data-d="${d.id}` +
    `" data-o="${open ? 1 : 0}" aria-expanded="${open}">
    <span class="grow"><span class="yrow">` +
    `<b class="dname">${esc(d.name)} ${favBadge(favIn(ev, d).length)}</b>` +
    `${mine.length ? `<span class="yours">${T('Your category')}</span>` : ''}</span>` +
    chipRow([esc(d.type), esc(shortFmt(d.fmt)), d.price ? T('{0} $ / team', d.price) : '']) +
    `</span>
    ${count}` +
    `<span class="chev">${CHEVR}</span></button>`;
  if (open) {
    h += `<div class="dbody">
     ${tiles([
       d.price ? [T('Fee'), T('{0} $ / team', d.price) + ' · ' + payLabel(ev)] : null,
       ...(same
         ? [[T('Format'), shortFmt(d.fmt)]]
         : [
             [T('Pools'), shortFmt(d.fmt)],
             [T('Playoffs'), shortFmt(d.rfmt.f)]
           ])
     ])}
     ${d.teams.length ? `<div class="roster">${rosterRows(d.teams, ev, d)}</div>` : `<span class="hint">${T('No teams yet.')}</span>`}
     ${d.wait.length ? `<span class="lbl">${T('Waiting list')}</span><div class="roster">${rosterRows(d.wait, ev, d)}</div>` : ''}
    </div>`;
  }
  return h + `</section>`;
}

/* Match card (schedule and brackets): header line, two team rows with set scores (winner bold), referee line. */
function mCard(m, head) {
  const r = res(m),
    done = played(m),
    sets = done ? m.sets : m.live || [],
    lead = done ? (r.winner === m.home ? 0 : r.winner === m.away ? 1 : -1) : -1;
  const stage = mTag(m);
  const pill = done
    ? `<span class="spot ${m.forfeit ? 'ff' : m.status === 'posted' ? 'ff' : ''}">` +
      `${m.forfeit ? T('Forfeit') : m.status === 'posted' ? T('To confirm') : T('Finished')}</span>`
    : m.live
      ? `<span class="spot live">${T('LIVE')}</span>`
      : '';
  const mine = onTeam(m.home) || onTeam(m.away) || onTeam(m.ref);
  return `<button class="mc ${mine ? 'mine' : ''}" data-act="match" data-id="${m.id}">
    <span class="mc-h">${head || `<b>${esc(cName(m.court))}</b><span class="muted">${esc(stage)}</span>`}${pill}</span>
    <span class="lc-board">${lcTeam(m, 'home', sets, lead)}${lcTeam(m, 'away', sets, lead)}</span>
    <span class="lc-ref">${ic('whistle', 13)} ${refHtml(m)}</span></button>`;
}

/* Organizer list: same match card, with the referee picker and Move in the bottom row. */
function mCardEd(m) {
  const r = res(m),
    done = played(m),
    sets = done ? m.sets : m.live || [],
    lead = done ? (r.winner === m.home ? 0 : r.winner === m.away ? 1 : -1) : -1,
    dv = divOf(m),
    ev = evById(m.ev);
  const stage = mTag(m);
  return (
    `<div class="mc ed ${noRefM(m) ? 'noref' : ''}" style="--pc:` +
    `${m.stage === 'pool' ? poolColor(dv, m.pool) : catHue(divIdx(dv))}` +
    `">
    <button class="mc-h" data-act="match" data-id="${m.id}"><b>${esc(cName(m.court))}</b>` +
    `<span class="muted">${esc(stage)}</span>` +
    `${done ? `<span class="spot ${m.forfeit || m.status === 'posted' ? 'ff' : ''}">` + `${m.forfeit ? T('Forfeit') : m.status === 'posted' ? T('To confirm') : T('Finished')}</span>` : ''}` +
    `</button>
    <button class="lc-board" data-act="match" data-id="${m.id}">` +
    `${lcTeam(m, 'home', sets, lead)}${lcTeam(m, 'away', sets, lead)}</button>
    <div class="mc-f">` +
    `${ic('whistle', 14)}${refSelect(m)}${done ? '' : `<button class="btn sm" data-act="move" data-id="${m.id}">${T('Move')}</button>`}` +
    `</div></div>`
  );
}

/* Organizer sheet: contact email (mailto) and its tournaments, upcoming first. */
function orgModal(id) {
  const o = S.orgs.find(x => x.id === id);
  if (!o) return;
  const mail = o.email || S.users[o.admins?.[0]]?.email || '',
    up = publicEvents().filter(e => e.org === id),
    past = S.events.filter(e => e.org === id && isFinished(e)).length;
  modal(
    `${head(esc(o.name))}<span class="muted small">` +
      `${up.length === 1 ? T('1 upcoming tournament') : T('{0} upcoming tournaments', up.length)}${past ? ' · ' + (past === 1 ? T('1 past') : T('{0} past', past)) : ''}` +
      `</span>
   ${mail ? `<a class="btn primary" href="mailto:${esc(mail)}">` + `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">` + `<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/></svg>${esc(mail)}</a>` : `<span class="hint">${T('No contact email yet.')}</span>`}` +
      `
   ${up.length ? `<span class="lbl">${T('Upcoming tournaments')}</span><div class="tlist">` + `${up.map(e => (ui.route === 'ev' && e.id === ui.id ? tRow(e, false).replace('<span class="tn2">', `<span class="tn2"><span class="herepill">${T('This tournament')}</span> `) : tRow(e, false))).join('')}` + `</div>` : ''}`
  );
}

/* All organizers, searchable: pick one to filter the tournaments, or open its sheet (contact email). */
function orgList(q) {
  const n = normTxt(q || ''),
    up = o => publicEvents().filter(e => e.org === o.id).length;
  return (
    S.orgs
      .filter(o => !n || normTxt(o.name).includes(n))
      .sort((a, b) => up(b) - up(a) || a.name.localeCompare(b.name))
      .map(o => {
        const k = up(o);
        return (
          `<div class="orow ${ui.disc.org === o.id ? 'sel' : ''}"><button class="orpick" data-act="orgSet" data-o="` +
          `${o.id}"><span class="pav sm">` +
          `${esc(
            o.name
              .split(/\s+/)
              .map(w => w[0])
              .join('')
              .slice(0, 2)
              .toUpperCase()
          )}` +
          `</span><span class="grow"><b>${esc(o.name)}</b><span class="tm2">` +
          `${k === 1 ? T('1 upcoming tournament') : T('{0} upcoming tournaments', k)}</span></span></button>` +
          `<button class="btn ghost sm" data-act="org" data-o="${o.id}">${T('Profile')} ›</button></div>`
        );
      })
      .join('') || `<span class="hint">${T('No organizer found.')}</span>`
  );
}
function orgPicker() {
  modal(
    `${head(T('Organizers'))}<input type="search" id="org-q" autocomplete="off" placeholder="` +
      `${T('Search a club or an organizer…')}">
   <div class="tlist" id="org-list">${orgList('')}</div>` +
      `${ui.disc.org ? `<button class="btn" data-act="orgSet" data-o="">${T('All organizers')}</button>` : ''}`
  );
}
document.addEventListener('input', e => {
  if (e.target.id !== 'org-q') return;
  const box = $('#org-list');
  if (box) box.innerHTML = orgList(e.target.value);
});

/* Division picker on the same row as the Grid / List switch (no label, no empty header). */
const divSelect = ev =>
  (ui.schedDiv && !ev.divs.some(d => d.id === ui.schedDiv) && (ui.schedDiv = ''), 0) ||
  `<select id="sd" data-ui="schedDiv" aria-label="${T('Division')}"><option value="">${T('All divisions')}` +
    `</option>${ev.divs.map(d => `<option value="${d.id}" ${ui.schedDiv === d.id ? 'selected' : ''}>${esc(d.name)}</option>`).join('')}` +
    `</select>`;

/* ---------- Organize (console) ----------
   Order: configure (any time, never locked) → registration → start (creates pools + playoffs, publishes, locks rosters) → game day. */
function stage(ev) {
  if (ev.started) return 3;
  if (ev.listed === false) return 0;
  if (ev.regOpen) return 1;
  return 2;
}
const dIn = t => {
  const d = new Date(t);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
const optsOf = (arr, v) =>
  arr.map(([k, l]) => `<option value="${esc(k)}" ${String(k) === String(v) ? 'selected' : ''}>${esc(l)}</option>`).join('');
const numIn = (id, attr, v, min, max) =>
  `<input type="number" id="${id}" ${attr} value="${v}" min="${min}" max="${max}" inputmode="numeric">`;
/* Payment. ev.online = PayPal; otherwise ev.pay says « etransfer » (Interac, to ev.etTo: the organizer's email or phone) or the door. */
const payMode = ev => (ev.online ? 'paypal' : ev.pay === 'etransfer' ? 'etransfer' : 'door');
const etOk = v =>
  /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) ||
  (/^[\d\s().+-]+$/.test(v) && v.replace(/\D/g, '').length >= 10 && v.replace(/\D/g, '').length <= 11);
const payLabel = ev =>
  ({ paypal: T('Online (PayPal)'), etransfer: T('Interac e-Transfer'), door: T('At the door (Interac, cash)') })[payMode(ev)];
/* Organizer: who has paid and who has not, one tap to mark a team. The teams still to pay come first; the paid ones stay folded away. */
function payCard(ev) {
  const rows = ev.divs.filter(d => d.price > 0).flatMap(d => d.teams.map(t => ({ t, d })));
  if (!rows.length) return '';
  const due = rows.filter(x => !team(x.t).paid),
    ok = rows.filter(x => team(x.t).paid),
    sum = a => a.reduce((n, x) => n + x.d.price, 0),
    multi = ev.divs.length > 1,
    et = payMode(ev) === 'etransfer';
  const line = (x, paid) => {
    const tm = team(x.t),
      cap = S.users[tm.captain]?.name || '';
    return (
      `<div class="payrow"><span class="grow"><b>${esc(tm.name)}</b>` +
      `${tm.test ? ` <span class="chip">${T('Test')}</span>` : ''}<span class="muted small">` +
      `${[multi ? esc(x.d.name) : '', esc(cap), x.d.price + ' $'].filter(Boolean).join(' · ')}</span></span>` +
      `${paid ? `<button class="btn sm paidbtn" data-act="paid" data-t="${x.t}" aria-label="${esc(tm.name)}: ${T('paid')}. ` + `${T('Undo')}"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">` + `<path d="M5 12l5 5 9-10"/></svg>${T('Paid')}</button>` : `<button class="btn sm primary" data-act="paid" data-t="${x.t}">${T('Mark paid')}</button>`}` +
      `</div>`
    );
  };
  return (
    `<section class="card stack" id="paycard"><div class="sec-h"><h2>${T('Payments')}</h2>` +
    `<span class="muted small num">${T('{0}/{1} paid', ok.length, rows.length)} · ` +
    `${T('{0} $ received of {1} $', sum(ok), sum(rows))}</span>` +
    `</div>
   <div class="paybar" role="img" aria-label="${T('{0}/{1} paid', ok.length, rows.length)}">` +
    `<i style="width:${Math.round((ok.length / rows.length) * 100)}%"></i></div>
   ` +
    `${
      et
        ? ev.etTo
          ? `<div class="row between"><span class="small">` +
            `${T('Teams pay by Interac e-Transfer to {0}', '<b>' + esc(ev.etTo) + '</b>')}</span>` +
            `<button class="btn sm" data-act="payCfg">${T('Change')}</button></div>`
          : `<div class="banner bad row between"><span>` +
            `${T('Add your e-transfer email or phone number so teams know where to pay.')}</span>` +
            `<button class="btn sm primary" data-act="payCfg">${T('Add it')}</button></div>`
        : ''
    }` +
    `
   ${due.length ? `<div class="paylist"><div class="tdiv">${T('Unpaid teams')}<span class="num">${due.length}</span></div>` + `${due.map(x => line(x, false)).join('')}</div>` : `<div class="banner good">${T('Every team has paid.')}</div>`}` +
    `
   ${ok.length ? `<div class="paylist"><button class="tdiv tog ${ui.payPaid ? 'on' : ''}" data-act="payPaid" aria-expanded="` + `${!!ui.payPaid}">${T('Paid teams')}<span class="num">${ok.length}</span><span class="tg">` + (`${ui.payPaid ? T('Hide') : T('Show')}</span></button>` + `${ui.payPaid ? ok.map(x => line(x, true)).join('') : ''}`) + `</div>` : ''}` +
    `
   ${due.length ? `<div class="row"><button class="btn" data-act="emailsDue">${T('Copy emails of unpaid teams')}</button></div>` : ''}` +
    `
  </section>`
  );
}
/* Player: where to send the e-transfer, right after registering and from the team row while unpaid. */
function payModal(tid) {
  const tm = team(tid),
    ev = tm && evById(tm.ev),
    d = ev && ev.divs.find(x => x.id === tm.div);
  if (!d || payMode(ev) !== 'etransfer' || !ev.etTo) return;
  modal(`${head(T('Pay by Interac e-Transfer'))}<div id="paysheet" class="stack" style="gap:10px">
   ${tiles([
     [T('Amount'), d.price + ' $'],
     [T('Send to'), esc(ev.etTo)],
     [T('Message'), esc(tm.name)]
   ])}
   <button class="btn primary" data-act="copyEt" data-v="${esc(ev.etTo)}">${T('Copy the address')}</button>
   <span class="hint">${T('The organizer marks your team as paid when the transfer arrives.')}</span></div>`);
}
function teamsHtml(ev) {
  let h = payCard(ev);
  ev.divs.forEach(d => {
    const paid = d.teams.filter(t => team(t).paid).length,
      tests = d.teams.concat(d.wait).filter(t => team(t).test).length;
    h += fold(
      'tm:' + d.id,
      `<div class="sec-h"><h2>${esc(d.name)}</h2>${chip(T('{0}/{1} teams', d.teams.length, d.max), 'nb')}</div>`,
      `
     <div class="row"><span class="small">${T('Spots')}</span><button class="btn sm" data-act="max" data-d="` +
        `${d.id}" data-v="-1" aria-label="${T('One fewer spot')}" ` +
        `${d.max <= Math.max(2, d.teams.length) ? 'disabled' : ''}>−</button>` +
        `<input class="stpin num" type="text" inputmode="numeric" data-stpk="div:${d.id}:max" value="${d.max}` +
        `" aria-label="${T('Spots')}"><button class="btn sm" data-act="max" data-d="${d.id}" data-v="1" aria-label="` +
        `${T('One more spot')}">+</button></div>
     <div class="card stack" style="background:var(--soft)"><b>` +
        `${T('Fictitious teams for testing')}` +
        `</b>
      <div class="row" style="align-items:flex-end">
       <div class="field" style="width:110px">` +
        `<label for="gt-n-${d.id}">${T('Teams')}</label>` +
        `${numIn('gt-n-' + d.id, '', d.max > d.teams.length ? d.max - d.teams.length : '', 1, 64)}` +
        `</div>
       <div class="field" style="width:110px"><label for="gt-p-${d.id}">${T('Players each')}</label>` +
        `${numIn('gt-p-' + d.id, '', Math.max(d.min, +d.type[0] || 6), 1, 15)}` +
        `</div>
       <button class="btn primary" data-act="genTest" data-d="${d.id}" ` +
        `${d.teams.length >= d.max ? 'disabled' : ''}>${T('Generate')}</button>
       ` +
        `${tests ? `<button class="btn danger" data-act="rmTest" data-d="${d.id}">${T('Remove {0} test teams', tests)}</button>` : ''}` +
        `
      </div><span class="hint">` +
        `${d.teams.length >= d.max ? T('This division is full ({0}/{0}). Add spots to generate more test teams.', d.max) : T('Fills the division up to its capacity ({0} spots left). Test teams are marked “Test” and can be removed at any time.', d.max - d.teams.length)}` +
        `</span></div>
     ${
       d.teams.length
         ? `${explain(T('The order is the seeding (1 = strongest): drag ⠿ to change it. Snake draft and brackets start from this order.'))}` +
           `
      ${d.teams.length > 1 ? `<div class="row" style="gap:8px;flex-wrap:wrap;align-items:center">` + `<button class="btn sm" data-act="seedAuto" data-d="${d.id}">${T('Automatic seeding')}</button>` + (`<span class="small muted">` + `${T('From the results of your past tournaments. You can still change it by hand.')}`) + `</span></div>` : ''}` +
           `<div class="scroll"><table class="seedt" data-seedt="${d.id}"><thead><tr><th title="${T('Seed')}">#</th>` +
           `<th style="text-align:left">${T('Team')}</th><th>${T('Players')}</th><th>${T('Paid')}</th>` +
           `<th style="text-align:left">${T('Note')}</th><th></th></tr></thead><tbody>
     ` +
           `${d.teams.map((t, si) => `<tr data-t="${t}"><td class="seedc"><button class="tgrip" data-tgrip="${d.id}:${t}" aria-label="` + `${T('Drag to change the seed')}" title="${T('Drag to change the seed')}">⠿</button><b class="num">${si + 1}` + `</b></td><td class="tn">` + `${tl(t)}${team(t).notBefore ? ` <span class="chip warn">${T('from {0}', team(t).notBefore.replace(':', ' h '))}</span>` : ''}${team(t).test ? ` <span class="chip">${T('Test')}</span>` : ''}${(pr => (pr ? `<span class="seedpast">` + `${T('{0} of {1} · {2}', ord(pr.last.place), pr.last.n, esc(pr.last.ev.name))}${pr.last.d.level ? ' · ' + esc(T(pr.last.d.level)) : ''}` + `</span>` : ''))(seedRating(ev, d, t))}` + `</td><td>${team(t).players.length}${d.minReq && team(t).players.length < d.min ? ` <span class="chip warn">${T('min {0}', d.min)}</span>` : ''}` + `</td><td>${d.price ? `<button class="chip ${team(t).paid ? 'good' : 'bad'}` + `" style="border:0;cursor:pointer" data-act="paid" data-t="${t}">${team(t).paid ? T('paid') : T('unpaid')}` + `</button>` : `<span class="chip">${T('Free')}</span>`}` + `</td><td style="text-align:left;min-width:140px"><input type="text" data-note="${t}" value="` + `${esc(team(t).note)}" placeholder="${T('Note')}" aria-label="${T('Payment note')}` + `" style="min-height:32px;padding:4px 8px"></td><td style="white-space:nowrap">` + `<button class="btn sm" data-act="lateT" data-t="${t}">${T('Arrives later')}` + `</button> <button class="btn sm" data-act="editTeam" data-t="${t}">${T('Roster')}` + `</button> <button class="btn sm danger" data-act="withdraw" data-t="${t}" data-d="${d.id}">` + `${S.matches.some(m => m.ev === ev.id && [m.home, m.away, m.ref].includes(t)) ? T('Absent') : T('Remove')}` + `</button></td></tr>`).join('')}` +
           `
     </tbody></table></div>`
         : `<div class="empty">${T('No teams yet.')}</div>`
     }` +
        `
     <h3>${T('Waiting list')} <span class="muted small num">${d.wait.length}</span></h3>
     ` +
        `${
          d.wait.length
            ? d.wait
                .map(
                  (t, i) =>
                    `<div class="row between"><span><span class="num muted">${i + 1}.</span> ${tl(t)}</span><span class="row">` +
                    `<button class="btn sm" data-act="promote" data-t="${t}" data-d="${d.id}">${T('Add now')}</button></span>` +
                    `</div>`
                )
                .join('')
            : `${explain(T('When the category is full, new teams join this list. When a spot opens, the first team takes it at once and its captain gets an email.'))}`
        }` +
        `
    `,
      /* 18.124: folded, the paid and waiting teams as C1 chips */
      chipRow([d.price ? T('{0} paid', paid) : '', d.wait.length ? T('{0} waiting', d.wait.length) : ''])
    );
  });
  if (ev.divs.some(d => d.teams.length))
    h +=
      `<div class="row"><button class="btn" data-act="emails">${T('Copy player emails')}</button>` +
      `<button class="btn" data-act="exportTeams">${ic('dl', 16)} ${T('Export teams (CSV)')}</button></div>`;
  return h;
}
/* ---------- Me ---------- */
/* ============ Modals ============ */
/* Opening a sheet focuses its first control only with a mouse or keyboard (never on a phone, so the keyboard does not pop up).
   Redrawing an open sheet (after + / −, a choice, adding a player) keeps the scroll position and only keeps focus in a field the person was typing in. */
const finePointer = () => {
  try {
    return matchMedia('(pointer: fine)').matches;
  } catch (e) {
    return false;
  }
};
/* 18.45 (Rayan: "when I click a button, the options close completely"). A redraw rebuilds the page, and a folded section
   ("More options") came back closed after any click inside it. The sections of the same page (or the same window) keep the state
   the person left them in: each one is known by its title and its rank among the sections with that title.
   18.54 (Rayan, video of the capacity card: "it keeps pulling me back to the start of the bar"). A row that scrolls sideways (the
   choice "How they are guaranteed" on a phone, filters, tabs, the schedule grid) came back scrolled to its start after a tap. Each one
   keeps its position, known by its kind and its rank on the page, and a choice row shows the option that is now chosen. */
const SIDEWAYS = ['seg', 'fchips', 'utabs', 'scroll', 'bracket', 'gscroll'];
/* Rayan (18.105, « des clics smooth, comme une application haut de gamme »): a render of the same page updates it in place instead of
   rebuilding it, so the elements stay and their CSS transitions play (a switch slides, a choice fades in, a pressed button springs back).
   The result must serialize exactly like the new HTML: if anything differs, the page is rebuilt the plain way. */
function morph(root, html) {
  const t = document.createElement('template');
  t.innerHTML = html;
  const want = t.innerHTML; /* read first: the patch moves new nodes out of the template */
  morphKids(root, t.content);
  if (root.innerHTML !== want) root.innerHTML = html;
}
function morphKids(a, b) {
  const an = [...a.childNodes],
    bn = [...b.childNodes];
  bn.forEach((n, i) => {
    if (!an[i]) a.appendChild(n);
    else if (!morphNode(an[i], n)) a.replaceChild(n, an[i]);
  });
  an.slice(bn.length).forEach(o => o.remove());
}
function morphNode(o, n) {
  if (o.nodeType !== n.nodeType || o.nodeName !== n.nodeName) return false;
  if (o.nodeType !== 1) {
    if (o.data !== n.data) {
      rollNum(o, n.data);
      o.data = n.data;
    }
    return true;
  }
  const sig = el => [...el.attributes].map(x => x.name + '=' + x.value).join('\n');
  if (sig(o) !== sig(n)) {
    if (o.tagName === 'INPUT' && o.closest('.stp,.stepper') && o.getAttribute('value') !== n.getAttribute('value'))
      rollInput(o, n.getAttribute('value'));
    /* rewritten in the new order, so the page serializes like the new HTML; an unchanged class or style does not restart anything */
    [...o.attributes].forEach(x => o.removeAttribute(x.name));
    [...n.attributes].forEach(x => o.setAttribute(x.name, x.value));
  }
  morphKids(o, n);
  if (o.tagName === 'INPUT') {
    if (o.type === 'checkbox' || o.type === 'radio') o.checked = n.checked;
    else if (o !== document.activeElement && o.value !== n.value) o.value = n.value;
  } else if ((o.tagName === 'SELECT' || o.tagName === 'TEXTAREA') && o !== document.activeElement && o.value !== n.value) o.value = n.value;
  return true;
}
/* A score or count that changes in place rolls: up when it grows, down when it shrinks (18.106). Run after the check in morph(),
   which compares the plain HTML, and left without a trace (the inline position is removed at the end). */
function rollNum(t, v) {
  const el = t.parentElement;
  if (!el || !el.classList.contains('num') || !/^\d{1,3}$/.test(t.data.trim()) || !/^\d{1,3}$/.test(v.trim()) || reduceMotion()) return;
  const up = +v > +t.data;
  requestAnimationFrame(() => {
    el.style.position = 'relative'; /* top moves an inline score, where a transform would not */
    el.animate(
      [
        { top: up ? '.5em' : '-.5em', opacity: 0 },
        { top: '0', opacity: 1 }
      ],
      { duration: 260, easing: 'cubic-bezier(.2,0,0,1)' }
    ).onfinish = () => {
      el.style.removeProperty('position');
      if (!el.getAttribute('style')) el.removeAttribute('style');
    };
  });
}
/* The number in a − / + box (a setting or a set's score) rolls the same way and flashes (18.105, 18.106) */
function rollInput(o, v) {
  const up = +v > +o.getAttribute('value');
  requestAnimationFrame(() => {
    o.classList.add('bump');
    setTimeout(() => o.classList.remove('bump'), 260);
    if (!reduceMotion())
      o.animate(
        [
          { transform: `translateY(${up ? 7 : -7}px)`, opacity: 0.2 },
          { transform: 'none', opacity: 1 }
        ],
        {
          duration: 240,
          easing: 'cubic-bezier(.2,0,0,1)'
        }
      );
  });
}
const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
/* Teams and matches that change place slide there (18.106, « FLIP »): the seeding and standings rows, a pool's match sequence, the matches
   of the schedule grid. Positions are read before and after the update, keyed by team or match, and each moved one is played back. */
const FLIP = [
  ['tr[data-t]', e => e.dataset.t],
  /* a sequence row's data-k is its place, so it is known by its two teams */
  [
    '.seqrow',
    e => (e.closest('[data-seqbox]')?.dataset.seqbox || '') + ':' + [...e.querySelectorAll('select')].map(x => x.value).join('-')
  ],
  ['.gc', e => e.querySelector('.gbody')?.dataset.id]
];
function flipRects(root) {
  const m = new Map(),
    twice = new Set();
  FLIP.forEach(([sel, key], i) =>
    root.querySelectorAll(sel).forEach(e => {
      const k = key(e);
      if (!k) return;
      if (m.has(i + '|' + k)) twice.add(i + '|' + k);
      m.set(i + '|' + k, [e, e.getBoundingClientRect()]);
    })
  );
  twice.forEach(k => m.delete(k)); /* the same team in two tables: no way to tell which one moved */
  return m;
}
function flipPlay(before, root) {
  if (!before.size || reduceMotion()) return;
  flipRects(root).forEach(([e, r], k) => {
    const b = before.get(k)?.[1];
    if (!b) return;
    const dx = b.left - r.left,
      dy = b.top - r.top;
    if ((Math.abs(dx) < 1 && Math.abs(dy) < 1) || Math.abs(dy) > innerHeight) return;
    e.animate([{ transform: `translate(${dx}px,${dy}px)` }, { transform: 'none' }], { duration: 340, easing: 'cubic-bezier(.2,0,0,1)' });
  });
}
function keepView(root, where, swap, fresh) {
  const folds = () => {
    const n = {};
    return [...root.querySelectorAll('details')].map(d => {
      const t = (d.querySelector('summary')?.textContent || '').trim().slice(0, 60),
        k = d.dataset.fold || t + '|' + (n[t] = (n[t] || 0) + 1);
      return [k, d];
    });
  }; /* data-fold: a fold whose title changes as it is edited (18.62, the playoff rounds) */
  const rows = () => SIDEWAYS.flatMap(c => [...root.getElementsByClassName(c)].map((el, i) => [c + '|' + i, el]));
  const same = !fresh && keepView.at.get(root) === where;
  const was = same ? new Map(folds().map(([k, d]) => [k, d.open])) : null,
    x = same
      ? new Map(
          rows()
            .filter(([, el]) => el.scrollLeft)
            .map(([k, el]) => [k, el.scrollLeft])
        )
      : null;
  const t = keepView.tap,
    tapped =
      same && t && Date.now() - t.at < 2000
        ? (rows().find(([, el]) => el === t.el) || [])[0]
        : null; /* only the row just tapped follows its new choice */
  swap();
  keepView.at.set(root, where);
  if (was)
    folds().forEach(([k, d]) => {
      if (was.has(k) && d.open !== was.get(k)) d.open = was.get(k);
    });
  if (x)
    rows().forEach(([k, el]) => {
      if (x.has(k)) el.scrollLeft = x.get(k);
      const on = k === tapped && el.scrollWidth > el.clientWidth && el.querySelector('[aria-pressed="true"]');
      if (on) {
        const l = on.getBoundingClientRect().left - el.getBoundingClientRect().left + el.scrollLeft,
          r = l + on.offsetWidth;
        if (l < el.scrollLeft) el.scrollLeft = l - 8;
        else if (r > el.scrollLeft + el.clientWidth) el.scrollLeft = r - el.clientWidth + 8;
      }
    });
}
keepView.at = new Map();
document.addEventListener(
  'toggle',
  e => {
    const d = e.target;
    if (d.classList?.contains('fold')) ui.shut[d.dataset.fold] = !d.open;
  },
  true
); /* toggle does not bubble: caught on the way down (18.88, fold) */
document.addEventListener(
  'pointerdown',
  e => {
    const el = e.target.closest?.('.seg');
    keepView.tap = el ? { el, at: Date.now() } : null;
  },
  true
);
function modal(html) {
  const box = $('#modal'),
    wasOpen = !!box.innerHTML;
  if (!wasOpen) {
    ui.modalAt = Date.now();
    navArm();
    ui.modalDirty = false;
  }
  ui.modalGuard = (/data-guard="(\w+)"/.exec(html) || [])[1] || '';
  /* a form marked data-guard asks before closing (leaveModal) */ const sc = box.querySelector('.sheet')?.scrollTop || 0,
    ae = document.activeElement;
  const typing =
    wasOpen &&
    ae &&
    box.contains(ae) &&
    (ae.id || ae.dataset.stpk) &&
    (ae.tagName === 'TEXTAREA' || (ae.tagName === 'INPUT' && !['checkbox', 'radio', 'button'].includes(ae.type)));
  const title =
    (/<h2[^>]*>(.*?)<\/h2>/.exec(html) || [])[1] || ''; /* the same window redrawn keeps its folded sections; another window starts fresh */
  keepView(
    box,
    title,
    () => {
      const h =
        `<div class="scrim${wasOpen ? '' : ' enter'}" data-act="closeScrim">` +
        `<div class="sheet" role="dialog" aria-modal="true" tabindex="-1">${html}</div></div>`;
      if (wasOpen) morph(box, h);
      else box.innerHTML = h;
    },
    !wasOpen
  );
  const sheet = box.querySelector('.sheet');
  if (wasOpen) {
    sheet.scrollTop = sc;
    if (typing) {
      const el = ae.id ? document.getElementById(ae.id) : box.querySelector(`[data-stpk="${ae.dataset.stpk}"]`);
      /* a stepper field has no id (review of 18.90) */ if (el) el.focus({ preventScroll: true });
    } else sheet.focus({ preventScroll: true });
    return;
  }
  const f = finePointer() && box.querySelector('input,select,textarea,button.primary');
  if (f) f.focus();
  else sheet.focus({ preventScroll: true });
}
const close = () => {
  ui.modalGuard = '';
  ui.modalDirty = false;
  navAfterClose();
  const hadDraft = !!ui.draft;
  if (ui.draft && $('#s00')) {
    pushLive();
    readDraft();
    if (ui.draft.sets.some(s => s[0] !== '' || s[1] !== '')) (ui.drafts = ui.drafts || {})[ui.draft.id] = ui.draft.sets.map(s => s.slice());
  }
  ui.draft = null;
  const sc = $('#modal .scrim');
  if (sc && !reduceMotion()) {
    const g = document.createElement('div');
    g.className = 'modal-ghost';
    g.setAttribute('aria-hidden', 'true');
    sc.classList.remove('enter');
    sc.classList.add('leave');
    sc.querySelectorAll('[id],[data-act]').forEach(x => {
      x.removeAttribute('id');
      x.removeAttribute('data-act');
    });
    sc.removeAttribute('data-act');
    g.appendChild(sc);
    document.body.appendChild(g);
    setTimeout(() => g.remove(), 200);
  }
  $('#modal').innerHTML = '';
  if (hadDraft)
    setTimeout(() => {
      if (!$('#modal').innerHTML) render();
    }, 0);
};
/* 18.56: the one loading look (see .loading in index.html): a sweeping bar and a short line, shown after 0.4 s. */
/* since: when the wait began. A part of the page redrawn during a long wait shows the bar at once, its sweep where it was (review 18.56). */
const loading = (txt, since) =>
  `<div class="loading${since && Date.now() - since > 400 ? ' on' : ''}" role="status" style="--ph:` +
  `${-(Date.now() % 1150) / 1000}s"><div class="loadbar"></div>` +
  `${txt ? `<span class="muted small">${txt}</span>` : ''}</div>`;
const skel = n => `<div class="stack" style="gap:6px" aria-hidden="true">${'<div class="skel"></div>'.repeat(n)}</div>`;
function toast(t, undo, busy) {
  const el = $('#toast');
  el.textContent = t;
  el.classList.toggle('busy', !!busy);
  if (busy) el.insertAdjacentHTML('beforeend', '<div class="loadbar"></div>');
  if (undo) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'toast-act';
    b.textContent = T('Undo');
    b.onclick = () => {
      clearTimeout(toast.t);
      el.hidden = true;
      undo();
    };
    el.append(b);
  }
  el.hidden = false;
  el.classList.remove('pop');
  void el.offsetWidth;
  el.classList.add('pop');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => (el.hidden = true), undo ? DEL_UNDO : 2800);
}

/* 18.5 (Muse: no way to delete a test tournament once it was published): any tournament can be deleted, from its home or its configuration.
   The confirmation says what is lost; the server copy is only deleted after a few seconds, so "Undo" in the message brings it all back. */
const DEL_UNDO = 7000;
let delPend = null;
function delMsg(ev) {
  const real = ev.divs
      .flatMap(d => d.teams.concat(d.wait || []))
      .map(team)
      .filter(t => t && !t.test),
    paid = ev.online && real.some(t => t.paid);
  const out = [T('Delete «\u00a0{0}\u00a0»?', esc(ev.name))];
  if (ev.started && !isFinished(ev)) out.push(T('The tournament is under way: its schedule and scores will be lost.'));
  else if (S.matches.some(m => m.ev === ev.id && played(m))) out.push(T('Its schedule and results will be lost.'));
  if (real.length)
    out.push(
      real.length === 1
        ? T('The registered team will no longer see it.')
        : T('The {0} registered teams will no longer see it.', real.length)
    );
  else if (ev.listed !== false) out.push(T('It disappears from the public tournaments page.'));
  if (paid) out.push(T('Refund the teams that paid online first: Sideout does not do it.'));
  return out.join(' ');
}
function rmTournament(id) {
  flushDel();
  const ev = evById(id);
  if (!ev) return;
  const snap = { ev, at: S.events.indexOf(ev), matches: S.matches.filter(m => m.ev === id), ann: S.ann.filter(x => x.ev === id) };
  S.events = S.events.filter(e => e !== ev);
  S.matches = S.matches.filter(m => m.ev !== id);
  S.ann = S.ann.filter(x => x.ev !== id);
  delPend = { id, snap, t: setTimeout(flushDel, DEL_UNDO) };
  ui.orgEv = null;
  ui.op = 'home';
  go('organize');
  window.scrollTo(0, 0);
  toast(T('Tournament deleted'), undoDel);
}
function flushDel() {
  if (!delPend) return;
  const p = delPend;
  delPend = null;
  clearTimeout(p.t);
  if (LIVE) cloudDelete(p.id);
}
function undoDel() {
  if (!delPend) return;
  const { snap } = delPend;
  clearTimeout(delPend.t);
  delPend = null;
  if (!evById(snap.ev.id)) {
    S.events.splice(Math.min(snap.at, S.events.length), 0, snap.ev);
    S.matches = S.matches.concat(snap.matches);
    S.ann = S.ann.concat(snap.ann);
  }
  ui.orgEv = snap.ev.id;
  ui.op = 'home';
  go('organize');
  toast(T('Tournament restored'));
}
addEventListener('pagehide', flushDel);
const head = t =>
  `<div class="row between"><h2>${t}</h2><button class="btn ghost" data-act="close" aria-label="${T('Close')}">` +
  `${T('Close')}</button></div>`;
/* Rayan (10 Dec., video: a tap beside « New tournament » closed it and the typing was gone): a form that is only kept once sent asks
   before it closes (Close, a tap beside it, Escape, the back gesture). The question sits at the top of the form, so nothing typed is lost. */
function leaveModal() {
  if (!ui.modalGuard || !ui.modalDirty) {
    close();
    return;
  }
  const sheet = $('#modal .sheet');
  if (!sheet) {
    close();
    return;
  }
  if (!sheet.querySelector('.guardbar')) {
    const b = document.createElement('div');
    b.className = 'banner warn guardbar';
    b.setAttribute('role', 'alert');
    b.innerHTML =
      `<span class="grow">${ui.modalGuard === 'org' ? T('Leave without finishing? What you entered will be lost.') : T('Leave without finishing? What you typed will be lost.')}` +
      `</span><button class="btn sm danger" data-act="guardLeave">${T('Leave')}</button>` +
      `<button class="btn sm" data-act="guardStay">${T('Stay')}</button>`;
    sheet.prepend(b);
  }
  sheet.scrollTop = 0;
  sheet.querySelector('[data-act=guardStay]').focus();
}
function ask(text, okLabel, fn, danger, cancelLabel) {
  ui.onOk = fn;
  ui.askS = S;
  modal(
    `${head(T('Confirm'))}<p style="margin:0">${text}</p><div class="row"><button class="btn ` +
      `${danger ? 'danger' : 'primary'}" data-act="okAsk">${okLabel}</button><button class="btn" data-act="close">` +
      `${cancelLabel || T('Cancel')}</button></div>`
  );
}

function matchModal(id) {
  syncBrackets();
  const m = S.matches.find(x => x.id === id);
  if (!m) return;
  const ev = evById(m.ev),
    r = res(m);
  const hn = m.home ? tName(m.home) : slotLabel(m.hs, m),
    an = m.away ? tName(m.away) : slotLabel(m.as, m);
  const roster = t => (t ? team(t).players.map(pl).join('') : '');
  modal(
    `${head(side(m, 'home') + ' ' + T('vs') + ' ' + side(m, 'away'))}
   <span class="kind tourney">` +
      `${esc(ev.name)} · ${esc(stageLabel(m))}</span>
   ` +
      `${tiles([
        [T('When'), fDay(m.start) + ' · ' + fTime(m.start) + ' – ' + fTime(mEnd(m)) + ' (' + T('{0} min', Math.round(mLen(m) / MIN)) + ')'],
        [T('Court'), esc(cName(m.court))],
        [T('Referee'), refHtml(m)],
        [T('Format'), shortFmt(m.fmt)]
      ])}` +
      `
   ${orgView(ev) ? `<div class="field"><label>${T('Referee team')}</label>${refSelect(m)}</div>` : ''}
   ` +
      `${played(m) ? `<div class="card" style="background:var(--soft)"><div class="row between"><b>${side(m, 'home')}</b>` + `<b class="num" style="font-size:22px">${r.hw}</b></div><div class="row between"><b>${side(m, 'away')}</b>` + `<b class="num" style="font-size:22px">${r.aw}</b></div><div class="muted small num">${setsText(m.sets)} · ` + `${m.status === 'confirmed' ? T('Confirmed') : T('Awaiting confirmation')}${r.winner && r.hw === r.aw ? ' · ' + T('{0} wins on points ({1}–{2})', esc(tName(r.winner)), r.hp, r.ap) : r.tie ? ' · ' + T('Tie') : ''}` + `</div></div>` : ''}` +
      `
   ${m.live && !played(m) ? `<div class="banner warn"><span class="live">${T('LIVE')}</span><span class="num"><b>${setsText(m.live)}</b>` + `</span></div>` : ''}` +
      `
   ${m.disputed ? `<div class="banner bad">${T('Disputed')}: ${esc(m.disputed)}</div>` : ''}` +
      `
   <div class="row">
    ` +
      `${
        m.stage !== 'pool'
          ? (() => {
              const nx = S.matches.find(y => y.ev === m.ev && y.refSpec === 'L:' + m.id);
              return nx
                ? `<div class="banner warn"><span class="grow"><b>${T('The loser referees the next match')}</b><br>` +
                    `<span class="small">${esc(mTag(nx))} · ${fDay(nx.start)} ${fTime(nx.start)} · ${esc(cName(nx.court))}</span>` +
                    `</span></div>`
                : '';
            })()
          : ''
      }` +
      `
    ${canScore(m) && (!played(m) || canEditScore(m)) ? `<button class="btn primary" data-act="score" data-id="${m.id}">` + `${played(m) ? T('Edit score') : T('Enter score')}</button>` : !played(m) && m.home && m.away && !canScore(m) ? `<span class="hint">${T('Only the two teams, the referee team or the organizer can enter this score.')}` + `</span>` : ''}` +
      `
    ${confirmer(m) ? `<button class="btn primary" data-act="confirm" data-id="${m.id}">${T('Confirm score')}</button>` + `<button class="btn" data-act="dispute" data-id="${m.id}">${T('Dispute')}</button>` : ''}` +
      `
    ${orgView(ev) ? `<button class="btn" data-act="move" data-id="${m.id}">${T('Move')}</button>` : ''}` +
      `
   </div>
   ${m.home && m.away && m.start > Date.now() ? `<div class="stack" style="gap:6px"><span class="label">${T('Teams')}</span><div class="roster">` + `<div class="rrow"><button class="rteam" data-act="team" data-t="${m.home}">${esc(hn)}</button>` + `<div class="rplayers">${roster(m.home)}</div></div><div class="rrow">` + `<button class="rteam" data-act="team" data-t="${m.away}">${esc(an)}</button><div class="rplayers">` + `${roster(m.away)}</div></div></div></div>` : ''}` +
      `
   ${m.log.length ? `<div class="stack" style="gap:4px"><span class="label">${T('History')}</span><div class="log">` + `${m.log.map(l => `<span>${esc(logLine(l))}</span>`).join('')}</div></div>` : ''}`
  );
}
/* Score entry starts from: an unsent draft for this match, else the score already entered, else the live score. */
function scoreModal(id) {
  const m = S.matches.find(x => x.id === id),
    f = F(m.fmt),
    kept = (ui.drafts || {})[id],
    init = (kept || (m.sets.length ? m.sets : m.live || [])).map(s => s.slice());
  ui.draft = { id, sets: Array.from({ length: f.n }, (_, i) => init[i] || ['', '']) };
  drawScore();
}
function drawScore() {
  const d = ui.draft,
    m = S.matches.find(x => x.id === d.id),
    f = F(m.fmt),
    toFor = i => f.to[Math.min(i, f.to.length - 1)];
  const prev = m.sets || [],
    who = [...m.log].reverse().find(l => l.k && /^entered|^changed/.test(l.k));
  modal(
    `${head(played(m) ? T('Edit score') : T('Enter score'))}<span class="muted small">${esc(shortFmt(m.fmt))}` +
      `</span>
   ${prev.length ? `<div class="banner"><span class="grow"><span class="lbl">${T('Current score')}</span><br><b class="num">` + (`${setsText(prev)}</b>` + `${who ? ` · ${esc(S.users[who.who]?.name || '')}, ${fDay(who.at)} ${fTime(who.at)}` : ''}`) + `</span></div>` : ''}` +
      `
   <div class="setrow"><span></span><b style="text-align:center">${tdot(m.home)} ${esc(tName(m.home))}</b>` +
      `<b style="text-align:center">${tdot(m.away)} ${esc(tName(m.away))}</b></div>
   ` +
      `${d.sets
        .map(
          (s, i) =>
            `<div class="setrow"><div><b>${T('Set {0}', i + 1)}</b><div class="row" style="gap:3px;margin-top:3px">` +
            `<button class="btn sm" style="padding:2px 6px;min-height:24px;font-size:11px" data-act="quick" data-i="${i}` +
            `" data-side="0" title="${esc(T('{0} wins this set at {1}', tName(m.home), toFor(i)))}">` +
            `${tdot(m.home)}${toFor(i)}</button>` +
            `<button class="btn sm" style="padding:2px 6px;min-height:24px;font-size:11px" data-act="quick" data-i="${i}` +
            `" data-side="1" title="${esc(T('{0} wins this set at {1}', tName(m.away), toFor(i)))}">` +
            `${tdot(m.away)}${toFor(i)}</button></div></div>
     ` +
            `${[0, 1].map(k => `<div class="stepper"><button data-act="step" data-i="${i}" data-k="${k}` + (`" data-v="-1" aria-label="−">−</button><input type="number" inputmode="numeric" id="s${i}${k}" data-set="` + `${i}`) + `" data-k="${k}" value="${s[k]}" class="${prev[i] && String(prev[i][k]) !== String(s[k]) ? 'chg' : ''}` + (`" aria-label="${T('Set {0}', i + 1)} ${esc(tName(k ? m.away : m.home))}"><button data-act="step" data-i="` + `${i}`) + `" data-k="${k}" data-v="1" aria-label="+">+</button>` + `${prev[i] && String(prev[i][k]) !== String(s[k]) ? `<span class="was num">${T('was {0}', prev[i][k])}</span>` : ''}` + `</div>`).join('')}` +
            `</div>`
        )
        .join('')}` +
      `
   ${f.fixed && f.n % 2 === 0 && m.stage === 'pool' ? `<span class="hint">${divOf(m)?.split === 'tie' ? T('A split counts as a tie for both teams.') : T('If the sets are split, the team with more total points gets the win.')}` + `</span>` : ''}` +
      `
   <div id="scoreErr" class="banner bad" hidden></div>
   ` +
      `${m.start <= Date.now() && !played(m) ? `${explain(T('Each point you add with + or − is shown live right away. When the match is over, tap “Finish the match”.'))}` : ''}` +
      `
   <button class="btn primary" data-act="submitScore">` +
      `${m.start <= Date.now() && !played(m) ? T('Finish the match') : T('Submit score')}</button>
   ` +
      `${played(m) ? '' : isAdmin(evById(m.ev).org) ? `<div class="row" style="gap:6px">` + `${['home', 'away'].map(k => `<button class="btn sm ghost danger" data-act="forfeitT" data-t="${m[k]}">` + `${T('Forfeit by {0}', esc(tName(m[k])))}</button>`).join('')}` + `</div>` : onTeam(m.home) || onTeam(m.away) ? `<button class="btn ghost danger" data-act="forfeit">${T('Forfeit')}</button>` : ''}`
  );
}
function faModal(evId) {
  const ev = evById(evId),
    mine = faMine(ev),
    divs = ev.divs;
  modal(
    `${head(T('Solo player'))}<i hidden data-guard="player"></i><p class="muted small" style="margin:0">` +
      `${T('Teams in this category can recruit you to complete their roster. A captain sees your phone number only once he recruits you. The organizers see it too.')}` +
      `</p>
   ${divs.length > 1 ? `<label class="lbl" for="fa-div">${T('Category')}</label><select id="fa-div">` + `${divs.map(d => `<option value="${d.id}" ${(mine ? mine.div_id : divs[0].id) === d.id ? 'selected' : ''}>${esc(d.name)}` + `</option>`).join('')}` + `</select>` : `<input type="hidden" id="fa-div" value="${divs[0].id}">`}` +
      `
   <label class="lbl" for="fa-phone">${T('Phone number')}</label>` +
      `<input type="tel" id="fa-phone" inputmode="tel" autocomplete="tel" value="` +
      `${esc(fmtPhone(mine ? mine.phone : S.faPhone || ''))}` +
      `" placeholder="(xxx) - xxx - xxxx" data-phone>
   <span class="hint">` +
      `${T('Required: the captain who recruits you will call or text you.')}` +
      `</span>
   <label class="lbl" for="fa-note">${T('Position, level (optional)')}</label>` +
      `<input id="fa-note" maxlength="140" value="${esc(mine ? mine.note : '')}"><span class="hint">` +
      `${T('Every captain of the category reads this. Do not put your number here.')}` +
      `</span>
   <div id="faErr" class="banner bad" hidden>` +
      `</div>
   <button class="btn primary" data-act="faJoin" data-ev="${ev.id}">${T('Sign up as a solo player')}` +
      `</button>`
  );
}
/* The tournament page, for a player: sign up alone, or, for a captain, the solo players of the category (18.51). */
function faBox(ev) {
  if (!faOpen(ev) || isGuest() || isAdmin(ev.org) || !ev.divs.length) return '';
  faKick(ev);
  const myT = ev.divs.flatMap(d => d.teams.concat(d.wait || [])).find(onTeam);
  if (!myT) {
    const f = faMine(ev),
      dn = f && (ev.divs.find(d => d.id === f.div_id) || {}).name;
    return f
      ? `<div class="banner good"><span class="grow">` +
          `${T('You are listed as a solo player in {0}. A captain sees your number once he recruits you.', esc(dn || ''))}` +
          `</span><button class="btn sm" data-act="faOpen" data-ev="${ev.id}">${T('Edit')}</button>` +
          `<button class="btn sm ghost" data-act="faLeave" data-ev="${ev.id}">${T('Leave the list')}</button></div>`
      : `<button class="btn" data-act="faOpen" data-ev="${ev.id}">${T('Looking for a team? Sign up as a solo player')}</button>`;
  }
  const t = S.teams[myT];
  if (t.captain !== S.me) return '';
  const fs = faFree(ev).filter(f => f.div_id === t.div && f.user_id !== S.me),
    mineR = faList(ev).filter(f => f.team_id === myT);
  if (!fs.length && !mineR.length) return '';
  return (
    `<section class="card stack"><h2>` +
    `${T('Solo players · {0}', esc((ev.divs.find(d => d.id === t.div) || {}).name || ''))}</h2>` +
    `${mineR.length ? `<span class="lbl">${T('Recruited by your team')}</span>${mineR.map(f => faRow(ev, f, '')).join('')}` : ''}${fs.length ? `<span class="hint">${T('Their number is shown once you recruit them.')}</span>` : ''}${fs.map(f => faRow(ev, f, `<button class="btn sm primary" data-act="faRec" data-ev="${ev.id}" data-u="${f.user_id}" data-t="${myT}">` + `${T('Recruit')}</button>`)).join('')}` +
    `</section>`
  );
}
const faRow = (ev, f, act) =>
  `<div class="row" style="gap:10px;align-items:center;flex-wrap:wrap;padding:6px 0;border-top:1px solid var(--line)">` +
  `<span class="grow"><b>${esc(f.name || T('Player'))}</b>` +
  `${f.note ? `<span class="hint" style="display:block">${esc(f.note)}</span>` : ''}</span>` +
  `${f.phone ? `<a class="btn sm ghost" href="tel:${esc(f.phone.replace(/[^0-9+]/g, ''))}">${esc(fmtPhone(f.phone))}</a>` : ''}${act}` +
  `</div>`;
function registerModal(evId, editT) {
  const ev = evById(evId),
    favs = (S.favs[S.me] || []).map(u => S.users[u]).filter(Boolean),
    t = editT ? team(editT) : null;
  ui.reg =
    ui.reg && ui.reg.ev === evId && ui.reg.edit === (editT || null)
      ? ui.reg
      : {
          ev: evId,
          edit: editT || null,
          div: t ? t.div : (ev.divs.find(d => d.teams.length < d.max) || ev.divs[0]).id,
          name: t ? t.name : '',
          players: t ? t.players.slice() : [S.me]
        };
  const R = ui.reg,
    div = ev.divs.find(d => d.id === R.div),
    full = div.teams.length >= div.max,
    admin = isAdmin(ev.org);
  modal(
    `${head(editT ? T('Edit roster') : T('Register a team'))}<i hidden data-guard="player"></i>` +
      `<span class="muted small">${esc(ev.name)}</span>
   ` +
      `${
        !editT
          ? `<div class="field"><label>${T('Division')}</label><div class="stack" style="gap:6px">` +
            `${ev.divs
              .map(d => {
                const s = divStatus(d),
                  dfull = d.teams.length >= d.max;
                return (
                  `<label class="row card" style="padding:10px;cursor:pointer;` +
                  `${d.id === R.div ? 'border-color:var(--accent)' : ''}"><input type="radio" name="rdiv" value="${d.id}" ` +
                  `${d.id === R.div ? 'checked' : ''} data-act="rdiv"><span class="grow">` +
                  /* 18.124: C1, the name with its count, then the format, the fee and the state */
                  `<span class="c1top"><b>${esc(d.name)}</b>${chip(T('{0}/{1} teams', d.teams.length, d.max), 'nb')}</span>` +
                  chipRow([esc(d.type), d.price ? T('{0} $ / team', d.price) : '', [dfull ? T('Full · waiting list') : s.txt, s.cls]]) +
                  `</span></label>`
                );
              })
              .join('')}` +
            `</div></div>`
          : ''
      }` +
      `
   ${full && !editT ? `<div class="banner warn">` + `${T('{0} is full. Register anyway to join the waiting list (#{1}). If a spot opens, your team takes it automatically and you get an email.', esc(div.name), div.wait.length + 1)}` + `</div>` : ''}` +
      `
   <div class="field"><label>` +
      `${div.minReq ? T('Players · {0} of {1} min', R.players.length, div.min) : T('Players · {0}', R.players.length)}` +
      `</label><div class="row" style="gap:6px">` +
      `${R.players.map(p => `<span class="chip acc">` + `${esc(S.users[p].name)}${S.users[p].invite ? ' · ' + T('guest') : ''}${p !== S.me || admin ? ` <button data-act="rmP" data-v="${p}` + `" style="border:0;background:none;cursor:pointer;color:inherit" aria-label="${T('Remove')}">×</button>` : ''}` + `</span>`).join('')}` +
      `</div></div>
   ${
     favs.filter(f => !R.players.includes(f.id)).length
       ? `<div class="field"><label>${T('Favorite players')}</label><div class="row" style="gap:6px">${favs
           .filter(f => !R.players.includes(f.id))
           .map(f => `<button class="btn sm" data-act="addFav" data-v="${f.id}">★ ${esc(f.name)}</button>`)
           .join('')}</div></div>`
       : ''
   }` +
      `
   <div class="field"><label for="rg-q">${T('Add a player')}</label>` +
      `<input type="search" id="rg-q" autocomplete="off" placeholder="${T('Name or email')}">` +
      `<div class="pres" id="rg-res"></div><span class="hint">` +
      `${T('Search a player by name, add an email, or create a guest without an email.')}</span></div>
   ` +
      `${ev.teamNames === 'surnames' ? `<div class="field"><label>${T('Team name')}</label><b>` + `${esc(R.players.map(surOf).filter(Boolean).slice(0, 3).join(' / ') || '—')}</b><span class="hint">` + `${T('This tournament uses the players’ last names.')}</span></div>` : `<div class="row" style="align-items:flex-end"><div class="field grow"><label for="rg-name">${T('Team name')}` + `</label><input type="text" id="rg-name" value="${esc(R.name)}" placeholder="${T('Team name')}"></div>` + `<button class="btn" data-act="surnames">${T('Use names')}</button></div>`}` +
      `
   <div id="regErr" class="banner bad" hidden></div>
   <button class="btn primary" data-act="submitReg">` +
      `${editT ? T('Save') : full ? T('Join the waiting list') : !div.price ? T('Register') : ev.online ? T('Register · pay {0} $ by PayPal', div.price) : payMode(ev) === 'etransfer' ? T('Register · {0} $ by e-transfer', div.price) : T('Register · {0} $ to the organizer', div.price)}` +
      `</button>
   ${editT && t.captain === S.me && ev.regOpen && !ev.started && !S.matches.some(m => m.ev === ev.id && [m.home, m.away, m.ref].includes(editT)) ? `<button class="btn ghost danger" data-act="cancelReg" data-t="${editT}">` + `${T('Withdraw my team from the tournament')}</button>` : ''}`
  );
}
function moveModal(id) {
  const m = S.matches.find(x => x.id === id),
    ev = evById(m.ev),
    d = new Date(m.start);
  const local = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  modal(
    `${head(T('Move match'))}<span>${side(m, 'home')} ${T('vs')} ${side(m, 'away')}</span>
   <div class="grid2">` +
      `<div class="field"><label for="mv-t">${T('Date and time')}</label>` +
      `<input type="datetime-local" id="mv-t" value="${local}"></div><div class="field"><label for="mv-c">` +
      `${T('Court')}</label><select id="mv-c">` +
      `${ev.courts.map(c => `<option value="${c}" ${c === m.court ? 'selected' : ''}>${esc(cName(c))}</option>`).join('')}` +
      `</select></div></div>
   <div id="mvErr" class="banner warn" hidden>` +
      `</div>
   <button class="btn primary" data-act="doMove" data-id="${m.id}">${T('Save and notify both teams')}` +
      `</button>`
  );
  moveWarn();
}
/* Conflicts are shown as soon as the time or court changes, before saving. */
function moveIssues(m, t, c) {
  const ev = evById(m.ev),
    out = [];
  const clash = S.matches.find(x => x.id !== m.id && x.ev === m.ev && x.court === c && x.start < t + mLen(m) && t < mEnd(x));
  const busy = S.matches.find(
    x => x.id !== m.id && x.ev === m.ev && x.start === t && [x.home, x.away, x.ref].some(z => z && [m.home, m.away, m.ref].includes(z))
  );
  if (clash)
    out.push(
      T(
        '{0} already has {1} vs {2} at {3}.',
        esc(cName(c)),
        esc(clash.home ? tName(clash.home) : slotLabel(clash.hs, clash)),
        esc(clash.away ? tName(clash.away) : slotLabel(clash.as, clash)),
        fTime(clash.start)
      )
    );
  if (t && t !== m.start) out.push(...newIssues(ev, [[m, t, c]]).map(esc));
  [m.home, m.away].forEach(x => {
    if (x && t && tooEarly(x, t)) out.push(esc(T('{0} asked not to play before {1}.', tName(x), team(x).notBefore.replace(':', ' h '))));
  });
  {
    const pz = t && pauseHit(ev, t, mLen(m));
    if (pz) out.push(esc(T('Pause from {0} to {1}: no match can be played then.', fTime(pz.s), fTime(pz.e))));
  }
  if (!courtOpen(ev, t, c)) out.push(T('{0} is closed at {1}.', esc(cName(c)), fTime(t)));
  if (busy) out.push(T('A team is already playing or refereeing at {0}.', fTime(busy.start)));
  if (m.stage === 'pool') {
    const first = S.matches
      .filter(x => x.ev === m.ev && x.div === m.div && x.stage !== 'pool')
      .reduce((a, x) => Math.min(a, x.start), Infinity);
    if (t >= first) out.push(T('The playoffs of this division start at {0}: the bracket would wait for this match.', fTime(first)));
  }
  return out;
}
function moveWarn() {
  const b = $('[data-act=doMove]'),
    el = $('#mvErr');
  if (!b || !el) return;
  const m = S.matches.find(x => x.id === b.dataset.id),
    t = new Date($('#mv-t').value).getTime();
  const iss = t ? moveIssues(m, t, $('#mv-c').value) : [];
  el.innerHTML = iss.join('<br>');
  el.hidden = !iss.length;
}
/* Calendar. With real data and an account: a personal feed the player's calendar subscribes to, so matches follow schedule changes on their own.
   The links are real <a> elements, fetched before they are shown: a link opened after a wait would be blocked as a pop-up. */
let calFeed = null,
  calFeedErr = false;
async function calFeedLoad() {
  calFeedErr = false;
  try {
    const c = await loadSb(),
      { data, error } = await c.rpc('cal_token');
    if (error || !/^[0-9a-f]{64}$/.test(data || '')) throw error || new Error('token');
    calFeed = SB_URL.replace(/^https:\/\//, '') + '/functions/v1/cal/' + LANG + '/' + data + '.ics';
  } catch (e) {
    console.warn('calendar feed', e);
    calFeedErr = true;
  }
  if ($('#calsync')) calModal();
}
function calModal() {
  const n = myMatches().length,
    sync = LIVE && !isGuest();
  if (sync && !calFeed && !calFeedErr) calFeedLoad();
  const feed = !sync
    ? `<span class="hint">${T('Automatic sync works with real data. In the demo, download the file.')}</span>`
    : calFeed
      ? `<a class="btn primary" target="_blank" rel="noopener" href="https://calendar.google.com/calendar/render?cid=webcal://` +
        `${calFeed}">${ic('cal', 18)}${T('Sync with Google Calendar')}</a>
       <div class="row" style="gap:8px">` +
        `<a class="btn grow" href="webcal://${calFeed}">${T('Apple Calendar')}</a>` +
        `<button class="btn grow" data-act="copyFeed">${T('Copy the link')}</button></div>
       <span class="hint">` +
        `${T('Your matches and referee duties follow schedule changes on their own. Google Calendar can take a few hours to show a change. Outlook: copy the link, then « Add calendar » › « Subscribe from web ».')}` +
        `</span>`
      : calFeedErr
        ? `<span class="hint" style="color:var(--bad)">` +
          `${T('Could not prepare the calendar link. Check your connection.')}</span>` +
          `<button class="btn" data-act="calRetry">${T('Try again')}</button>`
        : `<button class="btn primary" disabled>${T('One moment…')}</button>`;
  modal(`${head(T('Add to calendar'))}<div id="calsync" class="stack" style="gap:10px">${feed}</div>
   <div class="tdiv" style="margin:6px -2px 0;border-radius:8px;border:0">${T('One-time file, without updates')}</div>
   <span class="muted small">${T('{0} matches, referee duty included. Download the file again after a schedule change.', n)}</span>
   <button class="btn" data-act="dlIcs">${ic('dl', 18)}${T('Download .ics file')}</button>
   <button class="btn" data-act="copyIcs">${T('Copy calendar text')}</button>`);
}
function notesModal() {
  const ns = S.notes.filter(n => n.to === S.me || n.to === '*');
  modal(
    `${head(T('Notifications'))}<div class="list">` +
      `${ns.map(n => `<button class="mrow" style="grid-template-columns:10px 1fr;${n.read ? '' : 'font-weight:600'}` + `" data-act="openNote" data-id="${n.id}"><span class="sdot ${n.read ? 'idle' : 'bad'}` + (`" style="width:8px;height:8px"></span><div class="teams"><span style="white-space:normal">` + `${esc(noteText(n))}`) + `</span><span class="ct">${fDay(n.at)} ${fTime(n.at)}</span></div></button>`).join('') || `<div class="empty">${T('Nothing new.')}</div>`}` +
      `</div>`
  );
  ns.forEach(n => (n.read = true));
  save();
  if (LIVE) cloudReadAll();
}

/* Player search in the registration form: known players by name, an email, or a guest without email. */
const normTxt = x => (x || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
function playerResults(q) {
  const R = ui.reg;
  if (!R) return '';
  const n = normTxt(q);
  if (n.length < 2) return '';
  const words = n.split(/\s+/),
    isMail = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(q.trim());
  const found = Object.values(S.users)
    .filter(u => !u.guest && !R.players.includes(u.id) && words.every(w => normTxt(u.name).includes(w) || normTxt(u.email).startsWith(w)))
    .sort((a, b) => isFav(b.id) - isFav(a.id) || a.name.localeCompare(b.name));
  const shown = found.slice(0, ui.rgAll ? 60 : 6),
    more = found.length - shown.length;
  let h =
    (shown.length ? `<span class="lbl rg-lbl">${T('Sideout players')}</span>` : '') +
    shown
      .map(
        u =>
          `<button class="pr" data-act="addFav" data-v="${u.id}"><span class="grow"><b>` +
          `${isFav(u.id) ? '★ ' : ''}${esc(u.name)}</b>${u.invite ? `<span class="hint"> · ${T('guest')}</span>` : ''}` +
          `</span><span class="btn sm">${T('Add')}</span></button>`
      )
      .join('') +
    (more > 0
      ? `<button class="btn ghost sm rg-more" data-act="rgMore">` +
        `${more === 1 ? T('Show 1 more player') : T('Show {0} more players', more)}</button>`
      : '');
  if (isMail && !found.some(u => (u.email || '').toLowerCase() === q.trim().toLowerCase()))
    h +=
      `<button class="pr" data-act="addEmail"><span class="grow">${T('Add {0}', `<b>${esc(q.trim())}</b>`)}</span>` +
      `<span class="btn sm">${T('Add')}</span></button>`;
  if (!isMail && /[a-zà-ÿ]/i.test(q))
    h +=
      `<span class="lbl rg-lbl">${T('Not in the list?')}</span><button class="pr guest" data-act="addGuest">` +
      `<span class="grow">${T('Create the guest {0}', `<b>${esc(q.trim())}</b>`)}` +
      `<span class="hint" style="display:block">${T('No email needed. The organizer sees it as a guest.')}</span>` +
      `</span><span class="btn sm">+ ${T('Guest')}</span></button>`;
  return h || `<span class="hint">${T('No player found.')}</span>`;
}
document.addEventListener('input', e => {
  if (e.target.id !== 'rg-q') return;
  ui.rgAll = false;
  searchProfiles(e.target.value);
  const box = $('#rg-res');
  if (box) box.innerHTML = playerResults(e.target.value);
});

/* ============ v7 interface: one app, the tournament list is the first page ============ */
const MOF = {
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
  fr: ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'],
  es: ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
};
const CHEV =
  '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>';

function render() {
  LANG = okLang(S.lang);
  document.documentElement.lang = LANG;
  if (S.theme === 'light' || S.theme === 'dark') document.documentElement.dataset.theme = S.theme;
  else delete document.documentElement.dataset.theme;
  /* index.html, color-scheme: the browser must not darken a page that has its own themes */
  const cs = document.querySelector('meta[name="color-scheme"]');
  if (cs) cs.content = S.theme === 'light' || S.theme === 'dark' ? S.theme : 'light dark';
  migrateAuth();
  /* a schedule made before 18.101 kept no copy of the settings it read: take it as up to date, so the Rebuild button can follow
     the next change (model.js stale, poOnly) */
  S.events.forEach(ev => {
    if (ev.schedSet == null && S.matches.some(m => m.ev === ev.id)) markBuilt(ev);
    regExpire(ev);
  });
  syncSwiss(notifyTeams);
  S.events.forEach(ev =>
    ev.divs.forEach(d => {
      if (!d.rfmtAuto) return;
      const pts = (F(d.fmt).to || [21])[0],
        want = 'b3-' + pts + '-15';
      if (d.rfmt.f !== want || d.rfmt.early !== 'f1-25') {
        defaultRfmt(d);
        applyFormats(ev, d);
      }
    })
  );
  S.events.forEach(ev => {
    const f = isFinished(ev);
    if (ev._fin === false && f && runsEv(ev)) setTimeout(() => finishedNotice(ev), 50);
    ev._fin = f;
  });
  syncBrackets();
  promoteAll();
  if (ui.route === 'tournaments') ui.route = 'home';
  document.body.dataset.skin = S.skin || 'navy';
  const unread = S.notes.filter(n => (n.to === S.me || n.to === '*') && !n.read).length;
  $('#bell').innerHTML = ic('bell') + (unread ? `<span class="dot num">${unread}</span>` : '');
  $('#bell').setAttribute('aria-label', T('Notifications'));
  if (isGuest()) $('#avatar').innerHTML = ic('player', 20);
  else $('#avatar').innerHTML = avatarHtml(me());
  $('#avatar').setAttribute('aria-label', T('My profile'));
  $('#subhead').innerHTML = '';
  const v = { home: vHome, organize: vOrganize, me: vMe, ev: vEvent }[ui.route] || vHome;
  /* 18.34 (Chris: "the cursor keeps going back to the start: you type Ceg, then ep, and you get epCeg"). The page is redrawn from the
     saved data and the focus was given back without the cursor. Keep the field's text and cursor exactly as they were. */
  const ae = document.activeElement,
    fid = ae?.id,
    onMenu = ae?.matches('.omenu');
  let fk = null;
  if (ae && ae.closest && ae.closest('#app') && /^(INPUT|TEXTAREA)$/.test(ae.tagName) && ae.type !== 'checkbox' && ae.type !== 'radio') {
    const dk = ['stpk', 'evf', 'divf', 'dayf', 'pzf', 'rulef', 'cwf', 'catf'].find(k => ae.dataset[k]);
    fk = { type: ae.type, val: ae.value, sel: null, q: fid ? null : dk ? `[data-${dk}="${CSS.escape(ae.dataset[dk])}"]` : null };
    try {
      if (ae.selectionStart != null) fk.sel = [ae.selectionStart, ae.selectionEnd, ae.selectionDirection || 'none'];
    } catch (e) {}
  }
  render.busy = true;
  try {
    keepView($('#app'), [ui.route, ui.id, ui.route === 'ev' ? ui.tab[ui.id] : '', ui.orgEv, ui.op, ui.odiv].join('|'), () => {
      const app = $('#app'),
        at = [ui.route, ui.id, ui.route === 'ev' ? ui.tab[ui.id] : '', ui.orgEv, ui.op, ui.odiv].join('|');
      /* the organizer's phone menu (orgMenu) is open on the page it was opened from only: any other page, reached by a link, the
         address or a notification, is drawn with it closed */
      if (render.where !== at) ui.omenu = false;
      const same = render.where === at && !ui.anim,
        was = same ? flipRects(app) : null;
      if (same) morph(app, v());
      else app.innerHTML = v();
      /* the sections of the page under its entry of the side menu (18.108) and the menu open on a phone (orgMenu), put back before
         anything measures the page: measured without them, the open menu jumped back to its top and slid in again */
      if (ui.route === 'organize') orgSubNav();
      orgMenuShow();
      /* a page opened from the phone menu: the focus the menu gave back to « Menu » goes to the button of the new page, else the
         keyboard and the screen reader start again from the top of the document */
      if (onMenu) $('.omenu')?.focus({ preventScroll: true });
      if (same) flipPlay(was, app);
      render.where = at;
    });
  } finally {
    render.busy = false;
  }
  setTimeout(pwResetGuard, 0);
  if (!showPushBar.at) {
    showPushBar.at = 1;
    setTimeout(() => {
      showPushBar.at = 0;
      showPushBar();
    }, 1500);
  }
  if ($('#daysm')) daysModal(); /* the courts window (18.90) follows each + / − and typed time */
  if ($('#fmtsm')) fmtSheet(); /* the format window of a phase (18.115) follows each + / − */
  const app = $('#app'),
    an = ui.anim;
  ui.anim = null;
  if (an && render.ready && !reduceMotion()) {
    app.classList.remove('page-in', 'tab-in');
    void app.offsetWidth;
    app.classList.add(an === 'tab' ? 'tab-in' : 'page-in');
    clearTimeout(render.at);
    render.at = setTimeout(() => app.classList.remove('page-in', 'tab-in'), 700);
  }
  render.ready = true;
  if ((fid || (fk && fk.q)) && !$('#modal').innerHTML) {
    const el = fid ? document.getElementById(fid) : document.querySelector(fk.q);
    if (el) {
      render.refocus = true;
      try {
        if (el !== document.activeElement) el.focus({ preventScroll: true });
        if (fk && el.type === fk.type) {
          if (fk.type !== 'time' && fk.type !== 'date' && el.value !== fk.val) el.value = fk.val;
          if (fk.sel)
            try {
              el.setSelectionRange(fk.sel[0], fk.sel[1], fk.sel[2]);
            } catch (e) {}
        }
      } finally {
        render.refocus = false;
      }
    }
  }
  save();
  viewSave();
}
function fromHash() {
  const h = location.hash.slice(1);
  if (h.startsWith('reg-') && evById(h.slice(4))) {
    ui.route = 'ev';
    ui.id = h.slice(4);
    ui.tab[ui.id] = 'divisions';
    history.replaceState(null, '', '#ev-' + ui.id);
    if (evById(ui.id).regOpen)
      setTimeout(() => {
        ui.reg = null;
        registerModal(ui.id);
      }, 0);
  } else if (h.startsWith('ev-') && evById(h.slice(3))) {
    ui.route = 'ev';
    ui.id = h.slice(3);
  } else if (['organize', 'me'].includes(h)) ui.route = h;
  else ui.route = 'home';
}

/* ---------- One tournament = one compact row ---------- */
function myStatus(e) {
  if (isFinished(e)) return ['', T('Finished')];
  if (isLiveEv(e)) return ['live', T('LIVE')];
  for (const d of e.divs) {
    const t = d.teams.concat(d.wait).find(onTeam);
    if (!t) continue;
    const w = d.wait.indexOf(t);
    if (w >= 0) return ['warn', T('Waiting list #{0}', w + 1)];
    return team(t).paid ? ['good', T('Registered')] : ['warn', T('Unpaid')];
  }
  if (faMineIds().includes(e.id)) return ['good', T('Solo player')];
  return ['', ''];
}
function tRow(e, mine, grouped) {
  const d = new Date(e.start),
    left = spotsLeft(e),
    nowD = midnight(Date.now()),
    live = isLiveEv(e);
  const past = isFinished(e) || lastDay(e) < nowD,
    nT = e.divs.reduce((a, x) => a + x.teams.length, 0),
    cap = e.divs.reduce((a, x) => a + x.max, 0);
  /* open registration: how many teams are in (the pill fills up as the tournament fills up) instead of spots left */
  const st = mine
    ? myStatus(e)
    : live
      ? ['live', T('LIVE')]
      : past
        ? ['', T('Finished')]
        : e.started
          ? ['', T('Schedule out')]
          : !e.regOpen
            ? ['', T('Closed')]
            : left === 0
              ? ['bad', T('Full')]
              : ['cap ' + (left <= 2 ? 'warn' : 'good'), T('{0}/{1} teams', nT, cap), Math.round((nT / Math.max(1, cap)) * 100)];
  const types = [...new Set(e.divs.map(x => x.type))] /* 18.124: one C1 chip per format, the city stays text */,
    lv = [...new Set(e.divs.map(x => T(x.level)))].join(', ');
  return (
    `<button class="trow ${past ? 'is-past' : ''}" data-go="ev" data-id="${e.id}">
   ` +
    `${timeBlock(e.start, live ? 'is-live' : '', grouped)}
   <span class="tb"><span class="tn2">${esc(e.name)} ` +
    `${favBadge(favIn(e).length)}</span><span class="tm2">` +
    `${chipRow(types.map(esc), 'inl')}${esc(e.city || e.venue || '')}` +
    `</span></span>
   ${st[1] ? `<span class="spot ${st[0]}"${st[2] !== undefined ? ` style="--p:${st[2]}%"` : ''}>${st[1]}</span>` : '<span></span>'}` +
    `</button>`
  );
}

/* ---------- First page ---------- */
function vHome() {
  const D = ui.disc,
    now = Date.now(),
    today = midnight(now);
  let h = '';
  // things that need the player now
  const all = myMatches(),
    strip = [];
  all
    .filter(m => m.status === 'scheduled' && m.start + 50 * MIN < now && m.start > now - 2 * DAY && m.home && m.away)
    .forEach(m =>
      strip.push(
        `<div class="banner warn"><span class="grow"><b>${T('Score needed:')}</b> ${tl(m.home)} ${T('vs')} ` +
          `${tl(m.away)}</span><button class="btn sm primary" data-act="score" data-id="${m.id}">${T('Enter score')}` +
          `</button></div>`
      )
    );
  S.matches
    .filter(confirmer)
    .forEach(m =>
      strip.push(
        `<div class="banner"><span class="grow"><b>${T('Confirm score:')}</b> ${tl(m.home)} ${setsText(m.sets)} ` +
          `${tl(m.away)}</span><button class="btn sm primary" data-act="confirm" data-id="${m.id}">${T('Confirm')}` +
          `</button><button class="btn sm" data-act="dispute" data-id="${m.id}">${T('Dispute')}</button></div>`
      )
    );
  if (strip.length) h += `<div class="stack" style="gap:8px">${strip.join('')}</div>`;
  const next = all.find(m => !played(m) && m.start + 60 * MIN > now && m.start < now + 24 * HOUR);
  if (next) h += nextStrip(next);
  // my tournaments
  faKickMine();
  const mine = S.events.filter(e => lastDay(e) >= today && inMine(e)).sort((a, b) => a.start - b.start);
  const orgN = S.events.filter(e => lastDay(e) >= today && isAdmin(e.org)).length;
  if (mine.length || pastMine().length) h += myTourSection(mine, '');
  if (orgOn()) {
    const nx = S.events.filter(e => isAdmin(e.org) && lastDay(e) >= today && !isFinished(e)).sort((a, b) => a.start - b.start)[0];
    const nxT = nx ? nx.divs.reduce((a, x) => a + x.teams.length, 0) : 0,
      nxM = nx ? nx.divs.reduce((a, x) => a + x.max, 0) : 0;
    h +=
      `<section class="orgcard"><div class="oc-main"><span class="lbl">${T('Organizer')}</span><b class="oc-n">` +
      `${orgN === 1 ? T('1 tournament') : T('{0} tournaments', orgN)}</b>
      </div>
      <div class="oc-act">` +
      `<button class="btn" data-act="orgList">${T('Manage')} ›</button>` +
      `<button class="btn primary" data-act="newEv">+ ${T('Create')}</button></div></section>`;
  }
  // all upcoming tournaments
  const pub = publicEvents().filter(e => !mine.includes(e));
  const list = pub.filter(e => {
    if (S.loc && (S.radius ?? 250) > 0) {
      const k = evKm(e);
      if (k != null && k > (S.radius ?? 250)) return false;
    }
    if (D.org && e.org !== D.org) return false;
    if (D.days !== 'any' && e.date > today + Number(D.days) * DAY) return false;
    if (D.q && !(e.name + ' ' + e.city + ' ' + e.venue + ' ' + orgName(e.org)).toLowerCase().includes(D.q.toLowerCase())) return false;
    if (D.level && !e.divs.some(d => d.level === D.level)) return false;
    if (D.type && !e.divs.some(d => d.type === D.type)) return false;
    if (D.gender && !e.divs.some(d => d.gender === D.gender)) return false;
    if (D.spots && !(e.regOpen && spotsLeft(e) > 0)) return false;
    return true;
  });
  const cities = [
    ...new Set(
      publicEvents()
        .map(e => e.city)
        .filter(Boolean)
    )
  ].sort((a, b) => a.localeCompare(b));
  const chip = (key, label, opts) =>
    `<label class="fchip ${D[key] && D[key] !== 'any' ? 'on' : ''}"><select data-disc="${key}" aria-label="` +
    `${label}">${opts.map(([k, l]) => `<option value="${esc(k)}" ${String(D[key]) === String(k) ? 'selected' : ''}>${esc(l)}</option>`).join('')}` +
    `</select></label>`;
  const distOn = !!(S.loc && (S.radius ?? 250) > 0);
  const filtered = distOn || D.org || D.days !== 'any' || D.level || D.type || D.gender || D.spots || D.q;
  const nF = [distOn, D.org, D.days !== 'any', D.level, D.type, D.gender, D.spots, D.q].filter(Boolean).length,
    fOpen = !!ui.fOpen;
  h +=
    `<section class="stack" style="gap:8px"><div class="shrow"><h2 class="sh">` +
    `${distOn && !S.loc.gps ? T('Upcoming near {0}', esc(S.loc.name)) : T('Upcoming tournaments')}</h2>` +
    `<button class="flink ${nF ? 'on' : ''}" data-act="fToggle" aria-expanded="${fOpen}">` +
    `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true">` +
    `<path d="M4 7h16M7 12h10M10 17h4"/></svg>${T('Filters')}${nF ? ' · ' + nF : ''}</button>` +
    `</div>
   <div class="fchips" ${fOpen ? '' : 'hidden'}>
    ` +
    `${filtered ? `<button class="fchip reset" data-act="clearDisc" aria-label="${T('Clear filters')}">` + `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true">` + `<path d="M6 6l12 12M18 6L6 18"/></svg>${T('Reset')}</button>` : ''}` +
    `
    <button class="fchip qchip ${ui.qOpen || D.q ? 'on' : ''}" data-act="qOpen" aria-label="${T('Search')}">` +
    `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true">` +
    `<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg></button>
    <button class="fchip ` +
    `${D.org ? 'on' : ''}" data-act="orgPick">${D.org ? esc(orgName(D.org)) : T('Organizer')}` +
    ` <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true">` +
    `<path d="M6 9l6 6 6-6"/></svg></button>
    <button class="fchip ${S.loc && (S.radius ?? 250) > 0 ? 'on' : ''}` +
    `" data-act="distance">` +
    `${S.loc ? ((S.radius ?? 250) > 0 ? T('≤ {0} km', S.radius ?? 250) : T('Any distance')) : T('Distance')}` +
    `</button>
    ${chip('days', T('Date'), [
      ['any', T('Date')],
      ['30', T('Next 30 days')],
      ['90', T('Next 3 months')],
      ['180', T('Next 6 months')]
    ])}` +
    `
    ${chip('level', T('Level'), [['', T('Level')], ...LEVELS.map(l => [l, T(l)])])}
    ` +
    `${chip('type', T('Format'), [['', T('Format')], ...TYPES.map(l => [l, l])])}
    ` +
    `${chip('gender', T('Category'), [['', T('Category')], ...GENDERS.map(g => [g, T(g)])])}` +
    `
    <button class="fchip ${D.spots ? 'on' : ''}" data-act="spots">${T('Spots left')}</button>
   </div>`;
  if (fOpen && (ui.qOpen || D.q))
    h +=
      `<div class="search insec">` +
      `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true">` +
      `<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>` +
      `<input type="search" id="d-q" data-disc="q" value="${esc(D.q)}" placeholder="` +
      `${T('Search a tournament, a city…')}" aria-label="${T('Search')}" enterkeyhint="search">` +
      `<button class="qx" data-act="qClose" aria-label="${T('Close')}">` +
      `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true">` +
      `<path d="M6 6l12 12M18 6L6 18"/></svg></button></div>`;
  h += `<div id="hres" style="display:contents">`;
  if (!list.length)
    h +=
      `<div class="card empty">${T('No tournaments match.')}<br>` +
      `<button class="btn" style="margin-top:10px" data-act="clearDisc">${T('Clear filters')}</button></div>`;
  else {
    let lm = null,
      rows = '';
    list.forEach(e => {
      const k = new Date(e.start).getFullYear() * 12 + new Date(e.start).getMonth();
      if (k !== lm) {
        if (rows) h += `<div class="tlist">${rows}</div>`;
        rows = '';
        lm = k;
        const d = new Date(e.start);
        h += `<div class="mh">${MOF[LANG][d.getMonth()]} ${d.getFullYear()}</div>`;
      }
      rows += tRow(e, false, true);
    });
    h += `<div class="tlist">${rows}</div>`;
    if (filtered) h += `<button class="btn ghost sm" style="align-self:center" data-act="clearDisc">${T('Clear filters')}</button>`;
  }
  if (!orgOn()) h += `<button class="btn ghost sm orgstart" data-act="orgStart">${T('You organize tournaments? Create one')} ›</button>`;
  return h + `</div></section>`;
}
/* Distance filter: the player's position (GPS or a searched city / postal code) and a radius they choose (250 km by default). */
const evPos = e => (e.geo && e.geo.length === 2 ? [e.geo[1], e.geo[0]] : CITY[e.city] || null);
function evKm(e) {
  const p = evPos(e);
  if (!p || !S.loc) return null;
  const r = Math.PI / 180,
    [la1, lo1] = [S.loc.lat, S.loc.lon],
    [la2, lo2] = p;
  const x = Math.sin(((la2 - la1) * r) / 2) ** 2 + Math.cos(la1 * r) * Math.cos(la2 * r) * Math.sin(((lo2 - lo1) * r) / 2) ** 2;
  return Math.round(6371 * 2 * Math.asin(Math.sqrt(x)));
}
function distModal() {
  const R = S.radius ?? 250,
    pre = [25, 50, 100, 250, 500];
  modal(
    `${head(T('Distance'))}
   <div class="stack" style="gap:8px"><span class="lbl">${T('Around')}</span>
    ` +
      `${S.loc ? `<div class="banner good"><span class="grow"><b>${esc(S.loc.name)}</b></span></div>` : `<span class="hint">${T('Choose where you are to see the tournaments near you.')}</span>`}` +
      `
    <button class="btn" data-act="myLoc">📍 ${T('Use my location')}</button>
    <div class="field">` +
      `<label for="loc-q">${T('Or a city or postal code')}</label>` +
      `<input type="text" id="loc-q" data-addr="loc" autocomplete="off" placeholder="` +
      `${T('e.g. Sherbrooke or J4B 1A1')}"><div class="sugg" id="sg-loc-q" hidden></div></div>` +
      `</div>
   <div class="stack" style="gap:8px"><span class="lbl">${T('Radius')}</span>
    <div class="seg">` +
      `${pre.map(k => `<button data-act="radius" data-v="${k}" aria-pressed="${R === k}">${k} km</button>`).join('')}` +
      `</div>
    <div class="srow2"><span class="grow"><b>${T('Custom radius')}</b></span><span class="radin">` +
      `<input class="num" type="text" inputmode="numeric" id="rad-in" value="${R > 0 ? R : ''}" aria-label="` +
      `${T('Custom radius')}"><span class="muted">km</span></span>` +
      `</div>
    <button class="btn ghost sm" data-act="radius" data-v="0" style="align-self:flex-start">` +
      `${T('No distance limit')}</button></div>
   <button class="btn primary" data-act="close">${T('Done')}` +
      `</button>`
  );
}
function myLoc() {
  if (!navigator.geolocation) {
    toast(T('Location is not available on this device.'));
    return;
  }
  toast(T('Finding your location…'));
  navigator.geolocation.getCurrentPosition(
    async pos => {
      const lat = pos.coords.latitude,
        lon = pos.coords.longitude;
      let name = T('My location');
      try {
        const r = await fetch(`https://photon.komoot.io/reverse?lat=${lat}&lon=${lon}&lang=fr`);
        const j = await r.json(),
          p = j.features?.[0]?.properties;
        if (p) name = p.city || p.town || p.village || p.county || name;
      } catch (e) {}
      setLoc({ name, lat, lon, gps: true });
    },
    () => toast(T('Location refused. Type a city or postal code instead.')),
    { timeout: 10000, maximumAge: 600000 }
  );
}
function nextStrip(m) {
  const ev = evById(m.ev),
    role = myRole(m),
    started = Date.now() >= m.start,
    sets = m.live || [],
    cur = sets[sets.length - 1];
  return (
    `<section class="nextc">
   <button class="nx-top" data-act="match" data-id="${m.id}` +
    `">
    <span class="nx-eb"><span>${role === 'ref' ? T('Next: referee duty') : T('Up next')} · ` +
    `${esc(mTag(m, false))}</span>` +
    `${m.live ? `<span class="nx-in"><i class="nx-dot"></i>${T('LIVE')}</span>` : `<span class="nx-in">${until(m.start)}</span>`}` +
    `</span>
    <span class="nx-board"><b class="nx-t">${side(m, 'home')}</b><span class="nx-mid">` +
    `<span class="nx-time num">${m.live && cur ? cur[0] + '–' + cur[1] : fTime(m.start)}</span>` +
    `<span class="nx-court">${esc(cName(m.court))}</span></span><b class="nx-t r">${side(m, 'away')}</b>` +
    `</span>
    <span class="nx-sub">${esc(ev.name)} · ${fDay(m.start)}${m.live ? ' ' + fTime(m.start) : ''} · ` +
    `${T('Referee')}: ${refHtml(m)}</span>
   </button>
   ` +
    `${started && canScore(m) && !played(m) ? `<button class="btn lime nx-btn" data-act="score" data-id="${m.id}">` + `${m.live ? T('Keep score') : T('Enter score')}</button>` : ''}` +
    `
  </section>`
  );
}

/* ---------- Tournament page ---------- */
function vEvent() {
  const ev = evById(ui.id);
  if (!ev) return vHome();
  const today = midnight(Date.now()),
    hasSched = S.matches.some(m => m.ev === ev.id),
    see = canSeeSched(ev) && hasSched;
  const live = isLiveEv(ev),
    admin = isAdmin(ev.org) && orgOn();
  const mine = ev.divs.flatMap(d => d.teams).filter(onTeam);
  const tabs = [
    ...(mine.length && see ? [['myteam', mine.length > 1 ? T('My teams') : T('My team')]] : []),
    ['divisions', T('Info')],
    ...(live ? [['live', T('Live')]] : []),
    ['schedule', T('Schedule')],
    ['standings', T('Pools')],
    ['playoffs', T('Playoffs')]
  ];
  let tab = ui.tab[ev.id] || (mine.length && see ? 'myteam' : live ? 'live' : see ? 'schedule' : 'divisions');
  if (!tabs.some(t => t[0] === tab)) tab = tabs[0][0];
  const ann = S.ann.filter(a => a.ev === ev.id).slice(-1)[0];
  const inAny = ev.divs.some(d => d.teams.concat(d.wait).some(onTeam)),
    allFull = ev.divs.every(d => d.teams.length >= d.max);
  let h =
    `<div class="evtop"><button class="back" data-go="home" aria-label="${T('Back')}">${CHEV}</button>` +
    `<span class="row" style="gap:10px;flex-wrap:nowrap">` +
    `${live ? `<span class="live">${T('LIVE')}</span>` : ''}${admin ? `<button class="btn sm" data-act="openConsole" data-ev="${ev.id}">${T('Manage')}</button>` : ''}` +
    `</span></div>
   <div class="evhead">
    <h1>${esc(ev.name)}</h1>
    <span class="muted small">` +
    `${fRange(ev.start, lastDay(ev))} · ${fTime(ev.start)}${ev.venue ? ' · ' + esc(ev.venue) : ''}` +
    `</span>
   </div>`;
  let info =
    (ann
      ? `<div class="banner ann"><span class="label">${T('Announcement')} · ${fDay(ann.at)} ${fTime(ann.at)}</span>` +
        `<span>${esc(ann.text)}</span></div>`
      : '') +
    `<section class="card">` +
    tiles([
      [
        T('Venue'),
        `<a href="https://www.google.com/maps/search/?api=1&query=` +
          `${encodeURIComponent(ev.address || ev.venue + ', ' + ev.city)}" target="_blank" rel="noopener">` +
          `${esc(ev.venue)}&nbsp;↗</a>` +
          `${ev.city && !normTxt(ev.venue).includes(normTxt(ev.city)) ? `<span class="sub">${esc(ev.city)}</span>` : ''}`
      ],
      [T('Organizer'), `<button class="orglink" data-act="org" data-o="${ev.org}">${esc(orgName(ev.org))}&nbsp;›</button>`],
      [T('Teams'), ev.divs.reduce((n, d) => n + d.teams.length, 0) + ' / ' + ev.divs.reduce((n, d) => n + d.max, 0)],
      ev.started || !ev.regOpen ? [T('Registration'), T('Closed')] : [T('Registration closes'), dateBlock(ev.regEnd, 'sm')]
    ]) +
    `</section>`;
  const favs = favIn(ev);
  if (favs.length)
    info +=
      `<section class="card stack" style="gap:8px"><span class="lbl">★ ${T('Your favorites in this tournament')} (` +
      `${favs.length})</span><div class="favsum">` +
      `${favs
        .map(u => {
          const t = ev.divs.flatMap(x => x.teams).find(x => team(x).players.includes(u));
          return `<span>${pl(u)} <span class="muted small">· ${tl(t)}</span></span>`;
        })
        .join('')}` +
      `</div></section>`;
  const champs = champList(ev);
  if (champs.length)
    h +=
      `<div class="champ">${ic('trophy', 26)}<div class="stack" style="gap:6px">` +
      `${champs.map(([d, t, c]) => `<div><span class="lbl">` + (`${c ? T('Consolation champion') : T('Champion')}${ev.divs.length > 1 ? ' · ' + esc(d.name) : ''}</span><br>` + `<b>`) + `${tl(t)}</b></div>`).join('')}` +
      `</div></div>`;
  if (ev.regOpen && !inAny)
    h +=
      `<button class="btn primary big" data-act="register" data-ev="${ev.id}">` +
      `${allFull ? T('Join the waiting list') : T('Register a team')}</button>` +
      `${allFull ? `<span class="hint" style="text-align:center">` + `${T('Full. When a spot opens, the next team on the waiting list takes it automatically.')}</span>` : ''}`;
  else if (ev.regOpen && inAny) {
    const myT = ev.divs.flatMap(d => d.teams.concat(d.wait)).find(onTeam);
    if (myT)
      h +=
        `<div class="banner good"><span class="grow">${T('You are registered with {0}.', tl(myT))}` +
        ` <span class="hint" style="display:block">${T('One team per player per tournament.')}</span></span>` +
        `<button class="btn sm" data-act="editTeam" data-t="${myT}">${T('Manage my team')}</button></div>`;
  }
  h += faBox(ev);
  if (admin && !ev.started && hasSched)
    h += `<div class="banner"><span class="grow">${T('Draft: players see the schedule once you start the tournament.')}</span></div>`;
  h +=
    `<nav class="utabs" aria-label="${T('Sections')}">` +
    `${tabs.map(([k, l]) => `<button data-act="evtab" data-v="${k}" aria-pressed="${tab === k}">${l}</button>`).join('')}` +
    `</nav>`;
  const notYet = `<div class="card empty">${T('The schedule appears here when the organizer starts the tournament.')}</div>`;
  if (tab === 'myteam')
    mine.forEach(t => {
      h +=
        teamStrip(t) +
        (`<section class="stack" style="gap:8px"><div class="sec-h" style="align-items:center"><h2 class="sh">${tl(t)}` +
          `</h2><button class="btn ghost sm" data-act="teamCal" data-t="${t}">${ic('dl', 16)} .ics</button></div>` +
          `${teamSub(t)}<div class="mylist">${teamSched(t, true)}</div></section>`);
    });
  if (tab === 'schedule')
    h += see
      ? `<section class="card stack"><div class="schedbar">${ev.divs.length > 1 ? divSelect(ev) : ''}<div class="seg">` +
        `<button data-act="pubView" data-v="grid" aria-pressed="${(ui.pubView || 'grid') === 'grid'}">${T('Grid')}` +
        `</button><button data-act="pubView" data-v="list" aria-pressed="${ui.pubView === 'list'}">${T('List')}` +
        `</button></div></div>` +
        `${
          (ui.pubView || 'grid') === 'grid'
            ? gridHtml(ev, ui.schedDiv, true)
            : (() => {
                const t = hlTeamOf(ev, true);
                return teamLegend(ev, ui.schedDiv, t, true) + schedHtml(ev, false, ui.schedDiv, t && team(t) ? t : null);
              })()
        }` +
        `</section>`
      : notYet;
  if (tab === 'standings') {
    if (!see) h += `<div class="card empty">${T('Pools and standings appear here when the organizer starts the tournament.')}</div>`;
    else
      ev.divs.forEach(div => {
        h += `<section class="card stack"><h2>${esc(div.name)}</h2>`;
        if (!div.pools.length) h += `<div class="empty">${T('Not drawn yet.')}</div>`;
        div.pools.forEach(p => {
          const st = table(poolGames(ev.id, div.id, p.id), p.teams, div);
          h +=
            `<div class="stack" style="gap:6px"><div class="poolh"><h3>` +
            `${T('Pool {0}', p.id)}${poolDone(ev.id, p.id, div.id) ? ` <span class="chip good">${T('Final standings')}</span>` : ''}` +
            `</h3><button class="tbbtn" data-act="tbExplain" data-ev="${ev.id}" data-d="${div.id}" data-p="${p.id}">` +
            `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true">` +
            `<path d="M4 6h16M7 12h10M10 18h4"/></svg>${T('Tie-break')}</button></div>${standTable(st, div, p)}</div>`;
        });
        h += `</section>`;
      });
  }
  if (tab === 'playoffs') {
    if (see)
      h +=
        `<div class="banner"><span class="grow small">` +
        `${T('Rule: the team that loses a playoff match referees the match shown on its match sheet. Teams with a bye referee in the first round.')}` +
        `</span></div>`;
    if (!see) h += `<div class="card empty">${T('The playoff bracket appears here when the organizer starts the tournament.')}</div>`;
    else
      ev.divs.forEach(div => {
        const has = S.matches.some(m => m.ev === ev.id && m.div === div.id && m.stage !== 'pool');
        h +=
          `<section class="card stack"><div class="sec-h brh"><h2>${esc(div.name)}</h2>` +
          `<div class="seg" style="flex:none"><button data-act="bracket" data-d="${div.id}" data-v="main" aria-pressed="` +
          `${bk(div) === 'main'}">${T('Main')}</button><button data-act="bracket" data-d="${div.id}` +
          `" data-v="cons" aria-pressed="${bk(div) === 'cons'}">${T('Consolation')}</button></div></div>
       ` +
          `${has ? bracketHtml(ev, div, bk(div)) : `<div class="empty">${T('Not drawn yet.')}</div>`}</section>`;
      });
  }
  if (tab === 'divisions')
    h +=
      info +
      (`<section class="stack" style="gap:10px"><h2 class="sh">` +
        `${ev.divs.length === 1 ? T('1 category') : T('{0} categories', ev.divs.length)}</h2>` +
        `${ev.divs.map(d => divCard(ev, d)).join('')}</section>`);
  if (tab === 'live') h += liveHtml(ev);
  return h;
}

function finishedNotice(ev) {
  if ($('#modal').innerHTML) return;
  const ch = champList(ev);
  modal(
    `${head(T('Tournament finished'))}<p style="margin:0">` +
      `${T('The last score is in: {0} now shows as finished and the champions are announced.', esc(ev.name))}</p>
   ` +
      `${ch.map(([d, c, cons]) => `<div class="banner good"><span class="grow"><span class="lbl">` + `${cons ? T('Consolation champion') : T('Champion')} · ${esc(d.name)}</span><br><b>${tl(c)}</b></span></div>`).join('')}` +
      `
   <span class="hint">${T('Need to fix something? Reopen it from the organizer page.')}</span>` +
      `<button class="btn primary" data-act="close">${T('OK')}</button>`
  );
}
const bk = div => (ui.bracketD || {})[div.id] || 'main';
/* ---------- Profile ---------- */
function vMe() {
  const skins = [
    ['navy', '#14315c', 'Navy'],
    ['graphite', '#2a2e35', 'Graphite'],
    ['plum', '#47233f', 'Plum'],
    ['sky', '#0b5f8f', 'Sky'],
    ['teal', '#0e5450', 'Teal']
  ];
  const demo = ['u1', 'u2', 'u3', 'u4', 'u5', 'u6', 'u7', 'u90', 'u91'].filter(u => S.users[u]);
  const desc = {
    u1: T('Captain, Sand Storm · organizer'),
    u2: T('Captain, Last Rally'),
    u3: T('New player, no team yet'),
    u4: T('Organizer'),
    u5: T('Player'),
    u6: T('Player'),
    u7: T('Player'),
    u90: T('Player'),
    u91: T('Player')
  };
  const orgEvs = S.events.filter(e => isAdmin(e.org) && lastDay(e) >= midnight(Date.now()) - 7 * DAY).sort((a, b) => a.start - b.start);
  return (
    `<div class="evtop"><button class="back" data-go="home" aria-label="${T('Back')}">${CHEV}</button></div>
   ` +
    `${
      isGuest()
        ? `<h1>${T('Profile')}</h1><section class="card stack signin"><h2>${T('Sign in to Sideout')}</h2>` +
          `<span class="muted">${T('Register your team, enter scores, save your favorite players and organize tournaments.')}` +
          `</span><button class="btn primary" data-act="signIn">${T('Sign in or create an account')}</button>` +
          `<span class="hint">${T('With Google, or with your email and a password.')}</span></section>`
        : `<div class="mehead">${me().pic ? avatarHtml(me(), 'mepic') : ''}<div class="grow"><h1>${esc(me().name)}</h1>` +
          `<span class="muted small">` +
          `${esc(me().phone || me().email)}${me().via === 'google' ? ' · ' + T('Google account') : ''}</span></div>` +
          `</div>`
    }` +
    `
   <section class="card stack"><label class="switch"><span class="grow"><b>${T('Organizer mode')}</b>` +
    `<span class="hint" style="display:block">${T('Shows the buttons to create and manage tournaments.')}</span>` +
    `</span><input type="checkbox" id="orgmode" data-act="orgMode" ${orgOn() ? 'checked' : ''}>` +
    `<span class="sw" aria-hidden="true"></span></label></section>
   ` +
    `${
      orgOn()
        ? `<section class="stack" style="gap:8px"><div class="sec-h"><h2 class="sh">${T('Tournaments I organize')}</h2>` +
          `<button class="btn sm primary" data-act="newEv">${T('Create a tournament')}</button></div>
     ` +
          `${orgEvs.length ? `<div class="tlist">${orgEvs.map(orgRow).join('')}</div>` : `<div class="card empty">${T('No tournaments yet.')}</div>`}` +
          `
     <button class="btn ghost sm" style="align-self:center" data-act="orgList">` +
          `${T('All my tournaments, hidden and past')} ›</button></section>`
        : ''
    }` +
    `
   ${isGuest() ? '' : myProfileLists()}
   ` +
    `${
      (S.favs[S.me] || []).length
        ? `<section class="stack" style="gap:8px"><h2 class="sh">${T('Favorite players')}</h2><div class="tlist">` +
          `${(S.favs[S.me] || [])
            .filter(x => S.users[x])
            .map(
              x =>
                `<button class="orow" data-act="player" data-u="${x}"><span class="pav sm">` +
                `${esc((S.users[x].first[0] || '') + (S.users[x].last[0] || ''))}</span><span class="grow"><b>` +
                `${esc(S.users[x].name)}</b><span class="tm2">${esc(T(S.users[x].level || 'Intermediate'))}</span></span>` +
                `<span style="color:#e0a400">★</span></button>`
            )
            .join('')}` +
          `</div></section>`
        : ''
    }` +
    `
   <section class="card stack"><h2>${T('Display')}</h2><div class="seg">` +
    `${[
      ['light', T('Light')],
      ['dark', T('Night')],
      ['auto', T('Phone setting')]
    ]
      .map(([k, l]) => `<button data-act="theme" data-v="${k}" aria-pressed="${(S.theme || 'auto') === k}">${l}</button>`)
      .join('')}` +
    `</div></section>
   <section class="card stack"><h2>${T('Language')}</h2><div class="seg">` +
    `<button data-act="lang" data-v="fr" aria-pressed="${LANG === 'fr'}">Français</button>` +
    `<button data-act="lang" data-v="en" aria-pressed="${LANG === 'en'}">English</button>` +
    `<button data-act="lang" data-v="es" aria-pressed="${LANG === 'es'}">Español</button></div>` +
    `</section>
   <section class="card stack"><h2>${T('Calendar')}</h2><button class="btn" data-act="cal">` +
    `${T('Add my matches to my calendar')}</button></section>
   <section class="card stack"><h2>` +
    `${T('Colour theme')}</h2><div class="row">` +
    `${skins.map(([k, c, l]) => `<button class="swatch" style="background:${c}" data-act="skin" data-v="${k}" aria-pressed="` + `${(S.skin || 'navy') === k}" aria-label="${l}" title="${l}"></button>`).join('')}` +
    `</div></section>
   ${installCard()}
   ${pushCard()}
   ${window.LIVE_SITE ? '' : dataCard()}
   ` +
    `${
      LIVE
        ? ''
        : `<section class="card stack"><h2>${T('Demo: switch person')}</h2><span class="hint">` +
          `${T('To present the app, pick who you are. Each person can register one team per tournament.')}` +
          `</span>
    <div class="stack" style="gap:6px">` +
          `${demo.map(u => `<button class="btn person" data-act="as" data-v="${u}" ${u === S.me ? 'disabled' : ''}><span>` + `${esc(S.users[u].name)}</span><span class="muted small">${desc[u]}</span></button>`).join('')}` +
          `</div>
    <button class="btn danger ghost" data-act="reset">${T('Reset demo data')}</button></section>`
    }` +
    `
   ${/* Rayan, 11 Dec.: sign out at the very bottom, under every setting */ isGuest() ? '' : `<button class="btn ghost danger" style="align-self:center" data-act="signOut">${T('Sign out')}</button>`}` +
    `
   <p class="appver">Sideout · ${T('Version')} <b class="num">${APP_VERSION}</b> · ` +
    `${fDate(new Date(APP_DATE + 'T12:00').getTime())}</p>`
  );
}

/* Signed-in profile: the player's upcoming tournaments and teams (same data as the home page). */
function myProfileLists() {
  const today = midnight(Date.now());
  faKickMine();
  const evs = S.events.filter(e => lastDay(e) >= today && inMine(e)).sort((a, b) => a.start - b.start);
  const teams = evs.flatMap(e =>
    e.divs.flatMap(d =>
      d.teams
        .concat(d.wait)
        .filter(onTeam)
        .map(t => ({ e, d, t, wait: d.wait.includes(t) }))
    )
  );
  return (
    `${myTourSection(evs, `<div class="card empty">${T('No upcoming tournament yet.')} <button class="btn sm" data-go="home">` + `${T('Find a tournament')}</button></div>`)}` +
    `
   ${teams.length ? `<section class="stack" style="gap:8px"><h2 class="sh">${T('My teams')}</h2><div class="tlist">` + `${teams.map(({ e, d, t, wait }) => `<button class="orow" data-go="ev" data-id="${e.id}" data-tabto="myteam">${tdot(t)}<span class="grow"><b>` + (`${esc(tName(t))}</b><span class="tm2">${esc(e.name)} · ` + `${esc(d.name)}${wait ? ' · ' + T('Waiting list') : ''}`) + `</span></span><span aria-hidden="true">›</span></button>`).join('')}` + `</div></section>` : ''}`
  );
}

/* Past tournaments the player played in: hidden behind a small button, most recent first. */
function pastMine() {
  const today = midnight(Date.now());
  return S.events.filter(e => lastDay(e) < today && e.divs.some(d => d.teams.some(onTeam))).sort((a, b) => b.start - a.start);
}
/* « My tournaments » with a quiet switch in its header: upcoming (default) or past. No extra button in the page. */
/* Past tournaments are hidden by default. The toggle row sits where they appear: on top, oldest first. */
function pastBlock(past, on, act, rowFn) {
  if (!past.length) return '';
  return (
    `<button class="tdiv tog ${on ? 'on' : ''}" data-act="${act}" data-v="${on ? 0 : 1}" aria-expanded="${on}">` +
    `${HIST_ICON}${on ? T('Past') : T('Show past tournaments')}<span class="num">${past.length}</span>` +
    `<span class="tg">${on ? T('Hide') : ''}</span></button>${on ? past.map(rowFn).join('') : ''}`
  );
}
/* « Show past tournaments »: the whole bar opens every past tournament, in place, oldest first. Once open, an on/off switch
   chip (off by default, same look as the filter chips) sits at the right of the bar and keeps only the tournaments the player played in. */
const playedIn = e => e.divs.some(d => d.teams.some(onTeam));
function pastAll() {
  const today = midnight(Date.now());
  return S.events.filter(e => lastDay(e) < today && (e.listed !== false || playedIn(e))).sort((a, b) => a.start - b.start);
}
function myTourSection(upcoming, emptyHtml) {
  const all = pastAll(),
    on = !!ui.showPast && all.length > 0,
    mineOnly = on && !!ui.pastMine && !isGuest();
  const past = mineOnly ? all.filter(playedIn) : all;
  const bar = !all.length
    ? ''
    : !on
      ? `<button class="tdiv tog" data-act="showPast" data-v="1" aria-expanded="false">${HIST_ICON}${T('Show past tournaments')}</button>`
      : `<div class="tdiv tog pastbar">` +
        `<button class="pb-main" data-act="showPast" data-v="0" aria-expanded="true" aria-label="${T('Hide')}">` +
        `${HIST_ICON}${T('Past')}<span class="num">${past.length}</span>` +
        `<svg class="chev" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">` +
        `<path d="M6 15l6-6 6 6"/></svg></button>` +
        `${isGuest() ? '' : `<button class="fchip minechip ${mineOnly ? 'on' : ''}" aria-pressed="${mineOnly}" data-act="pastMine">` + `${mineOnly ? '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg>' : ''}${T('My tournaments')}` + `</button>`}` +
        `</div>${past.length ? past.map(e => tRow(e, playedIn(e))).join('') : `<div class="tnone">${T('You have not played a past tournament yet.')}</div>`}`;
  const up = upcoming.length
    ? `${on ? `<div class="tdiv up">${T('Upcoming')}</div>` : ''}${upcoming.map(e => tRow(e, true)).join('')}`
    : '';
  const empty = upcoming.length ? '' : emptyHtml || (all.length ? '' : `<div class="card empty">${T('No upcoming tournament yet.')}</div>`);
  return (
    `<section class="stack" style="gap:8px"><h2 class="sh">${T('My tournaments')}</h2>` +
    `${bar || up ? `<div class="tlist">${bar}${up}</div>` : ''}${empty}</section>`
  );
}
const HIST_ICON =
  '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l3 2"/></svg>';
