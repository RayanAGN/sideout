/* Sideout · js/actions.js
   Calendar export, organizer helpers, every click and typed value (the big switch on data-act), and the start of the app.
   Plain scripts loaded in order by index.html: everything declared at the top level is shared by all the files. */
/* ============ Calendar (.ics) ============ */
function ics(ms, name) {
  const z = t => {
    const d = new Date(t);
    return (
      d.getUTCFullYear() + pad(d.getUTCMonth() + 1) + pad(d.getUTCDate()) + 'T' + pad(d.getUTCHours()) + pad(d.getUTCMinutes()) + '00Z'
    );
  };
  const e = s =>
    String(s)
      .replace(/\\/g, '\\\\')
      .replace(/[,;]/g, c => '\\' + c)
      .replace(/\n/g, '\\n');
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Sideout//Tournaments//' + LANG.toUpperCase(),
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:' + e(name)
  ];
  ms.forEach(m => {
    const ev = evById(m.ev),
      reff = name && m.ref && (onTeam(m.ref) || ms.pov === m.ref);
    lines.push(
      'BEGIN:VEVENT',
      'UID:' + m.id + '@sideout',
      'DTSTAMP:' + z(Date.now()),
      'DTSTART:' + z(m.start),
      'DTEND:' + z(mEnd(m)),
      'SUMMARY:' +
        e(
          (reff ? T('Ref') + ': ' : '') +
            (m.home ? tName(m.home) : slotLabel(m.hs, m)) +
            ' ' +
            T('vs') +
            ' ' +
            (m.away ? tName(m.away) : slotLabel(m.as, m)) +
            ' · ' +
            cName(m.court)
        ),
      'LOCATION:' + e([ev.venue, ev.city].filter(Boolean).join(', ')),
      'DESCRIPTION:' + e(ev.name + ' · ' + stageLabel(m) + ' · ' + T('Referee') + ': ' + refText(m)),
      'END:VEVENT'
    );
  });
  lines.push('END:VCALENDAR');
  return lines.join('\r\n') + '\r\n';
}
function download(filename, text, type, msg) {
  try {
    const b = new Blob([text], { type: type || 'text/calendar;charset=utf-8' }),
      u = URL.createObjectURL(b),
      a = document.createElement('a');
    a.href = u;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(u), 5000);
    toast(msg || T('Calendar file downloaded.'));
  } catch (err) {
    copy(text, T('Copied.'));
  }
}
const teamIcs = t => {
  const ms = S.matches.filter(m => m.ev === team(t).ev && (m.home === t || m.away === t || m.ref === t)).sort((a, b) => a.start - b.start);
  ms.pov = t;
  return ics(ms, tName(t));
};
async function copy(text, msg) {
  try {
    await navigator.clipboard.writeText(text);
    toast(msg);
  } catch (e) {
    modal(`${head(T('Copy this'))}<textarea readonly style="min-height:160px">${esc(text)}</textarea>`);
    $('#modal textarea').select();
  }
}
function notifyTeams(ids, k, a, go) {
  const seen = new Set();
  ids.filter(Boolean).forEach(t =>
    (team(t)?.players || []).forEach(p => {
      if (!seen.has(p)) {
        seen.add(p);
        note(p, k, a, go);
      }
    })
  );
}

/* ============ Organizer helpers ============ */
function genTest(ev, div, n, p) {
  const R = rng(Date.now() % 1e9),
    pick = a => a[Math.floor(R() * a.length)];
  const start = div.teams.concat(div.wait).filter(t => team(t).test).length;
  for (let i = 0; i < n; i++) {
    const ps = Array.from({ length: p }, () => addUser(pick(FIRST), pick(LAST), { test: true }));
    const k = start + i,
      di = Math.max(0, ev.divs.indexOf(div)),
      tag = (div.name || T('Test')).split(/\s+/)[0];
    const usedN = new Set(ev.divs.flatMap(x => x.teams.concat(x.wait)).map(t => tName(t).split(' · ')[1] || ''));
    let ni = (k + di * 7) % TESTN.length,
      tries = 0;
    while (usedN.has(TESTN[ni]) && tries++ < TESTN.length) ni = (ni + 1) % TESTN.length;
    const id = addTeam(tag + ' ' + pad(k + 1) + ' · ' + TESTN[ni], ev.id, div.id, ps, {
      test: true,
      paid: !div.price,
      method: '—',
      strength: R()
    });
    div.teams.push(id);
  }
}
/* 18.120: every category filled up to its maximum with test teams, to see the schedule before anyone registers (Schedule page) */
function testFill(ev) {
  ev.divs.forEach(d => {
    const n = d.max - d.teams.length;
    if (n > 0) genTest(ev, d, n, clamp(d.min || 2, 1, 15));
  });
}
function rmTest(ev, div) {
  const ids = div.teams.concat(div.wait).filter(t => team(t).test);
  ids.forEach(t => {
    team(t).players.forEach(p => {
      if (S.users[p]?.test) delete S.users[p];
    });
    delete S.teams[t];
  });
  div.teams = div.teams.filter(t => S.teams[t]);
  div.wait = div.wait.filter(t => S.teams[t]);
  const bad = m => [m.home, m.away, m.ref].some(t => t && !S.teams[t]);
  if (S.matches.some(m => m.ev === ev.id && bad(m))) {
    S.matches = S.matches.filter(m => m.ev !== ev.id);
    ev.divs.forEach(d => (d.pools = []));
    if (!S.matches.some(m => m.ev === ev.id)) ev.started = false;
  }
  return ids.length;
}
function startEv(ev) {
  if (!ev.divs.some(d => d.teams.length >= 2)) {
    toast(T('A division needs at least 2 teams. Add teams or generate test teams.'));
    return;
  }
  takeWay(ev); /* issue #8: a start with no schedule yet builds it here */
  if (!S.matches.some(m => m.ev === ev.id) || stale(ev)) buildEvent(ev);
  else if (ev.poStale) rebuildPlayoffs(ev);
  ev.started = true;
  ev.published = true;
  ev.startedAt = Date.now();
  ev.regOpen = false;
  if (ev.listed === false) ev.listed = true;
  notifyTeams(
    ev.divs.flatMap(d => d.teams),
    '{0}: pools are out. See when and where you play.',
    [ev.name],
    '#ev-' + ev.id
  );
  ui.orgTab = 'schedule';
  toast(T('Tournament started. Schedule published, rosters locked.'));
  render();
}

/* ============ Events ============ */
/* A match-format editor edits the pool format or the playoff format. On a category page both are on screen, so the slot comes from the box the control sits in. */
/* 18.121 (Rayan's video: Rules › « Capacity » in the status bar, then « ‹ » opened the overview). A click that changes the page without
   keeping the step itself (capFix, openCat…) is kept here, so « back » always returns to the screen before. */
document.addEventListener('click', e => {
  const before = (NAV.before = navSnap());
  NAV.done = false;
  try {
    onClick(e);
  } finally {
    NAV.before = null;
    if (!NAV.done && !navSame(before, navSnap())) navStep(before);
  }
});
function onClick(e) {
  if (!e.target.closest('#stalebar') && checkStale()) {
    e.preventDefault();
    e.stopPropagation();
    return;
  }
  const g = e.target.closest('[data-go]');
  const a0 = e.target.closest('[data-act]');
  /* a link tapped in the organizer's menu open on a phone closes it first, whatever it does next (Rayan, 26 Dec. 2026) */
  if (ui.omenu && (g || a0) && e.target.closest('.oside')) orgMenu(false);
  if (g && !(a0 && g.contains(a0))) {
    /* a button inside the row wins; the sheet's backdrop (closeScrim) does not */ const id = g.dataset.id;
    if (g.dataset.tabto && id) ui.tab[id] = g.dataset.tabto;
    close();
    if (g.dataset.go === 'organize') S.mode = 'org';
    go(g.dataset.go, id);
    return;
  }
  const a = e.target.closest('[data-act]');
  if (!a) return;
  const act = a.dataset.act,
    id = a.dataset.id;
  if (act === 'closeScrim' && e.target !== a) return;
  if (a.tagName === 'SELECT' || (a.tagName === 'INPUT' && act !== 'rdiv' && a.type !== 'checkbox')) return;
  if (authAct(act, a)) return;
  if (act === 'install') {
    doInstall();
    return;
  }
  if (act === 'installLater') {
    S.instLater = Date.now();
    save();
    hideInstallBar();
    toast(T('You can install it any time from your profile.'));
    return;
  }
  if (needAccount(a)) return;
  superHook(act);
  liveHook(act, a);
  const m = id ? S.matches.find(x => x.id === id) : null;
  const OEV = () => evById(ui.orgEv),
    ODIV = () => OEV().divs.find(x => x.id === a.dataset.d);
  for (const f of [clickCommon, clickPlayer, clickOrg, clickSched])
    if (f(e, g, a0, a, act, id, m, OEV, ODIV) !== false) return; /* the buttons, by screen: js/click-*.js */
}
const OEV0 = () => evById(ui.orgEv);
function readNe() {
  const d = ui.nev;
  if (!d) return;
  const dy = parseInt($('#ne-days')?.value, 10);
  if (dy) d.days = clamp(dy, 1, 7);
  const ct = parseInt($('#ne-courts')?.value, 10);
  if (ct) d.courts = clamp(ct, 1, 30);
  d.name = $('#ne-name')?.value ?? d.name;
  d.date = $('#ne-date')?.value || d.date;
  d.start = $('#ne-start')?.value || d.start || '09:00';
  d.end = $('#ne-end')?.value || d.end || '18:00';
  d.city = $('#ne-city')?.value || d.city;
  d.venue = $('#ne-venue')?.value ?? d.venue;
}
/* 18.46 (Rayan: "it should be in Capacity that we decide between 3 pool matches + 1 and 4 pool matches"): the pools nobody chose
   follow the number, the way and one category's own number set in the capacity card. "Whichever ends first" leaves each category's
   way to the option the card picked (capUse, or the automatic maximums). */
function promiseChanged(ev) {
  ev.divs.forEach(d => {
    if (ownPools(d)) return;
    if (ev.minWay) d.minMode = ev.minWay;
    if (d.teams.length >= 2) makePools(d);
  });
}
/* The capacity option picked becomes the maximums: the same number in every category, or a few more in the one the organizer chose
   (18.118). Registered teams are never removed; the way the option keeps the promise, and the referees from another pool it needs,
   come with it (what was announced is what gets played: review of 18.49 and 18.67). */
function capApply(c, o) {
  const counts = capCounts(o, c.cur.length);
  if (c.key === 'ne') {
    readNe();
    ui.nev.cats.forEach((x, i) => {
      x.max = counts[i];
    });
    newEvModal();
    return;
  }
  const ev = evById(c.key);
  ev.divs.forEach((d, i) => {
    d.max = Math.max(counts[i], d.teams.length);
    d.maxAuto = false;
    if (o.mode) d.minMode = o.mode;
  });
  if (o.ro) ev.rules.refOther = true;
  promiseChanged(ev);
  if (S.matches.some(m => m.ev === ev.id)) ev.schedStale = true;
  return 'plus' in o
    ? T('Maximums updated: {0} teams per category, {1} in {2}.', o.nPer, counts[o.plus], ev.divs[o.plus].name) +
        (o.ro ? ' ' + T('Referees from another pool are on.') : '')
    : o.ro
      ? T('Maximums updated: {0} teams per category. Referees from another pool are on.', o.nPer)
      : T('Maximums updated: {0} teams per category.', o.nPer);
}
/* 18.138: a category's name set by hand (the pencil, or the name field of the Divisions page). Empty or the preset name: back to the
   preset name and level. Another name: the level becomes « Custom » (none, kept in levelWas), so the tournament is no longer found
   by the preset category, as the warning says. */
function catNameSet(d, v) {
  const preset = autoName(Object.assign({}, d, { level: d.levelWas || d.level }));
  if (!v || v === preset) {
    if (d.nameCustom && d.levelWas && !d.level) d.level = d.levelWas;
    d.nameCustom = false;
    delete d.levelWas;
    d.name = autoName(d);
    return;
  }
  if (!d.nameCustom) {
    d.levelWas = d.level;
    d.level = '';
  }
  d.nameCustom = true;
  d.name = v;
}
/* ============ A change the app suggested, and its undo ============ */
/* 18.135 (Rayan: « mettre le texte qui décrit le changement en haut… de quel horaire à quel horaire… un bouton Undo change »). A change
   the app suggested (« Use this option » on the Capacity page, « Apply » in « Make the day fit ») is kept with what was there before:
   the page shows it at the top with the end of the day before and after, and « Undo change » puts the settings and the schedule back.
   Also « Appliquer » in « Pourquoi cet horaire » (js/justify.js, 18.141). It goes once anything else changes, since the undo
   would then put back more than this change.
   chgBefore: before the change. chgKeep: after it. chgBanner: the banner. chgUndo: the undo. */
/* The end of the day now: the schedule's real end when it is built and up to date, else the capacity trial (capStatusNow when sure is
   asked for, capStatus otherwise: worked out after the page is drawn, null meanwhile). */
function dayEndNow(ev, sure) {
  const ms = S.matches.filter(m => m.ev === ev.id);
  if (ms.length && !stale(ev)) return Math.max(...ms.map(mEnd));
  const s = sure ? capStatusNow(ev) : capStatus(ev);
  return s && s.end && !s.wait ? s.end : null;
}
const chgBefore = ev => ({
  restore: evSnap(ev),
  old: structuredClone(S.matches.filter(m => m.ev === ev.id)),
  from: dayEndNow(ev, true)
});
/* 18.137: which match is which across a rebuild: its category, phase, pool or round, and its two teams (an occurrence number when the
   same two teams meet twice). chgDiff keeps, for each match that changed time or court, where it was (chgWas reads it on the grid and
   the list), and counts the referees that changed. */
function chgKeys(ms) {
  const n = {};
  return ms.map(m => {
    const k = [m.div, m.stage, m.pool ?? '', m.label || '', [m.home || '', m.away || ''].sort().join('/')].join('|');
    n[k] = (n[k] || 0) + 1;
    return k + '#' + n[k];
  });
}
function chgDiff(ev, was) {
  const old = new Map(chgKeys(was.old).map((k, i) => [k, was.old[i]])),
    now = S.matches.filter(m => m.ev === ev.id),
    moved = {};
  let refs = 0;
  chgKeys(now).forEach((k, i) => {
    const m = now[i],
      o = old.get(k);
    if (!o || o.start !== m.start || o.court !== m.court) moved[m.id] = o ? { start: o.start, court: o.court } : {};
    else if (o.ref !== m.ref) refs++;
  });
  return Object.assign(was, { moved, refs });
}
/* what the banner says after a rebuild: the reasons kept since the last one (« Arrives later », ui.why), then what moved */
function chgSays(ev, was) {
  const why = ui.why && ui.why.key === ev.id ? ui.why.says : [],
    n = Object.keys(was.moved).length;
  ui.why = null;
  return [
    ...why,
    n ? (n === 1 ? T('1 match changed time or court') : T('{0} matches changed time or court', n)) : T('No match changed time or court'),
    was.refs ? (was.refs === 1 ? T('1 referee changed') : T('{0} referees changed', was.refs)) : ''
  ];
}
/* where a match was before the rebuild, or null: on the grid and the list, the match is marked « Changed » with its old place struck */
const chgWas = m => {
  const u = ui.chg;
  return u && u.moved && u.key === m.ev ? u.moved[m.id] || null : null;
};
const chgDim = m => !!(ui.chg && ui.chg.only && ui.chg.moved && ui.chg.key === m.ev && !ui.chg.moved[m.id]);
const chgTag = o => `<span class="chgtag">${T('Changed')}${o.start ? ` <s>${fTime(o.start)} · ${esc(cName(o.court))}</s>` : ''}</span>`;
function chgKeep(ev, was, says, title) {
  ui.chg = Object.assign(was, { key: ev.id, says: says.filter(Boolean), sig: jSig(ev), title });
}
function chgUndo(ev) {
  const u = ui.chg;
  if (!u || u.key !== ev.id) return;
  u.restore();
  S.matches = S.matches.filter(m => m.ev !== ev.id).concat(u.old);
  ui.chg = null;
  CAPST.key = '';
  save();
  toast(T('Back to the previous settings and schedule.'));
  render();
}
function chgBanner(ev) {
  const u = ui.chg;
  if (!u || u.key !== ev.id) return '';
  if (u.sig !== jSig(ev)) {
    ui.chg = null;
    return '';
  }
  const to = dayEndNow(ev),
    end =
      u.from && to && u.from === to
        ? `<span class="chgend"><span class="muted">${T('End of the day unchanged')}</span> <b>${fTime(to)}</b></span>`
        : u.from && to
          ? `<span class="chgend"><span class="muted">${T('End of the day')}</span> <s>${fTime(u.from)}</s> → <b>${fTime(to)}</b></span>`
          : to
            ? `<span class="chgend"><span class="muted">${T('End of the day')}</span> <b>${fTime(to)}</b></span>`
            : u.from
              ? loading(T('Working out what fits in the day…'))
              : '';
  return (
    `<div class="banner good chgdone"><div class="grow stack" style="gap:4px"><b>${u.title || T('Change applied')}</b>` +
    u.says.map(s => `<span class="small">${s}</span>`).join('') +
    end +
    `</div><div class="stack" style="gap:6px">` +
    (u.moved && Object.keys(u.moved).length
      ? `<button class="btn sm ghost" data-act="chgOnly">${u.only ? T('Show all matches') : T('Show only the changes')}</button>`
      : '') +
    `<button class="btn sm" data-act="chgUndo">${T('Undo change')}</button></div></div>`
  );
}
/* 18.81: once started, every match keeps the length it had until « Adjust the schedule » gives the ones to come their new length */
const pinLen = ev => {
  if (ev.started)
    S.matches.forEach(m => {
      if (m.ev === ev.id && !m.dur) m.dur = slotMin(ev);
    });
};
/* + / − on the points of a format (pools or a round): [points per set, points of the last set]. A last set on the same points as
   the others follows them (18.115: « 2 sets to 25 » at − became « 2 sets to 24, last to 25 ») */
const stepPts = (f, part, dv) => {
  const pts = part === 'pts' ? clamp(f.pts + dv, 5, 50) : f.pts,
    last = part === 'last' ? clamp(f.last + dv, 5, 50) : f.last === f.pts ? pts : f.last;
  return [pts, f.n > 1 ? last : pts];
};
/* Another shape of match for the pools of a category (f1 / f2 / b3 / f3 / b5). 18.36: the length follows the format (Chris: "the time
   must also follow the length of the games"); a schedule already made is marked out of date. */
function setPoolKind(ev, d, k) {
  const f = F(d.fmt),
    last = f.last !== f.pts ? f.last : 15;
  const key =
    { f1: fkey('f', 1, f.pts), f2: fkey('f', 2, f.pts), f3: fkey('f', 3, f.pts, last) }[k] || fkey('b', k === 'b5' ? 5 : 3, f.pts, last);
  if (key !== d.fmt) {
    const was = catLen(ev, d),
      now = scaleLen(was, d.fmt, key);
    if (now !== was || d.mlen) {
      d.mlen = now;
      toast(T('Length of a match: {0} min. Change it below if needed.', now));
    }
    if (S.matches.some(m => m.ev === ev.id)) ev.schedStale = true;
  }
  d.fmt = key;
  applyFormats(ev, d);
}
/* +/− buttons on organizer screens. */
function stepField(k, dv, exact) {
  const ev = OEV0();
  if (!ev) return;
  const p = k.split(':'),
    structural = () => {
      if (S.matches.some(m => m.ev === ev.id)) ev.schedStale = true;
    };
  if (p[0] === 'ev') {
    if (p[1] === 'days') {
      ev.days = clamp(ev.days + dv, 1, 7);
      syncDays(ev);
      if (ev.poDay >= ev.days) ev.poDay = 0;
      if (ev.days > 1 && !ev.poDaySet) ev.poDay = 1;
    }
    if (p[1] === 'slot') {
      pinLen(ev);
      ev.slot = clamp(ev.slot + dv * (exact ? 1 : 5), 10, 120);
    }
    if (p[1] === 'b3Min') {
      ev.b3Min = clamp(b3Shown(ev) + dv * (exact ? 1 : 5), 15, 180);
      poChanged(ev);
    }
    if (p[1] === 'minGames') {
      ev.minGames = clamp((minOf(ev) || 2) + dv, 2, 6);
      promiseChanged(ev);
    }
    structural();
    return;
  }
  if (p[0] === 'day') {
    const c = ev.dayCfg[+p[1]];
    c.courts = clamp(c.courts + dv, 1, 20);
    syncDays(ev);
    structural();
    return;
  }
  if (p[0] === 'rules') {
    const f = p[1];
    /* courts per referee team: one step from the number shown, which is the one the generator uses (refCap,
       js/sched/contract.js); never below 2 while each team takes 2 courts */
    if (f === 'refCourts') {
      ev.rules.refSet = true;
      ev.rules.refCourts = clamp(refCap(ev) + dv, ev.rules.refPair ? 2 : 1, 3);
    } else ev.rules[f] = clamp((+ev.rules[f] || 1) + dv, 1, 6);
    structural();
    return;
  }
  const d = ev.divs.find(x => x.id === p[1]);
  if (!d) return;
  if (p[0] === 'div' && p[2] === 'minOwn') {
    const v = clamp((minOf(ev, d) || 2) + dv, 2, 6);
    if (v === (minOf(ev) || 2)) delete d.minOwn;
    else d.minOwn = v;
    promiseChanged(ev);
    structural();
    return;
  }
  if (p[0] === 'div') {
    const f = p[2];
    if (f === 'net') {
      const h = (clamp(netCm(d) + dv, 150, 260) / 100).toFixed(2);
      if (h === netAuto(d)) delete d.net; /* the usual height stays automatic: it follows the gender if that changes */
      else d.net = h;
      structural();
      return;
    }
    if (f === 'max') {
      d.maxAuto = false;
      const lo = Math.max(2, d.teams.length);
      if (d.max + dv < lo) toast(T('{0} teams are already registered.', d.teams.length));
      d.max = clamp(d.max + dv, lo, 128);
      if (dv > 0) promoteNext(ev, d);
    }
    if (f === 'advAll') {
      const all = d.teams.length || d.max;
      d.advAll = clamp(Math.min(mainSeats(d), all) + dv, 2, Math.max(2, all));
      poChanged(ev);
    } /* issue #2 (18.69): once the maximum dropped below it, a tap on − changed nothing visible */
    if (f === 'consAll') {
      const rest = (d.teams.length || d.max) - mainSeats(d);
      if (dv > 0 && rest >= 2 && consSeats(d) >= rest) toast(T('The consolation already takes every team left outside the main bracket.'));
      d.consAll = rest < 2 ? 0 : clamp(consSeats(d) + dv, 2, rest);
      poChanged(ev);
    } /* Duo (18.70): + at the limit did nothing, with no word */
    if (f === 'min') d.min = clamp(d.min + dv, 1, 20);
    if (f === 'mlen') {
      d.mlen = clamp(catLen(ev, d) + dv * (exact ? 1 : 5), 5, 240);
      structural();
    }
    if (f === 'price') d.price = clamp(d.price + dv * (exact ? 1 : 5), 0, 9999);
    if (f === 'poolSize') {
      const cur = d.poolCount > 0 && d.pools.length ? Math.max(...d.pools.map(p => p.teams.length)) : d.poolSize || 4;
      d.poolSize = clamp(cur + dv, 2, Math.max(2, Math.min(16, d.teams.length || 16)));
      d.poolCount = 0;
      makePools(d);
      structural();
    }
    if (f === 'poolCount') {
      const auto = Math.max(1, Math.round(d.teams.length / (d.poolSize || 4)));
      d.poolCount = clamp((d.poolCount || auto) + dv, 1, Math.max(1, Math.floor(d.teams.length / 2)));
      makePools(d);
      structural();
    }
    return;
  }
  if (p[0] === 'plen') {
    const P = ensurePlan(d),
      x = P[+p[2]];
    if (!x) return;
    const auto = scaleLen(catLen(ev, d), d.fmt, x.fmt || d.fmt),
      v = (+x.len || auto) + dv * (exact ? 1 : 5),
      n = clamp(v, 5, 240);
    if ((exact && v < 5) || n === auto) delete x.len;
    else x.len = n;
    structural();
    return;
  } /* emptied, or back at the category's length: follows the category again (review 18.60) */ /* a pool's own match length (18.60: a stepper) */
  if (p[0] === 'fmt') {
    /* the pools of a category (fmtSheet, formats.js): Sets walks RSHAPES like a round; the last set is kept from 2 sets up, like a
       round (before 18.115 the « last set » of 3 sets all played went back to the points of a set) */
    const f = F(d.fmt);
    if (p[2] === 'shape') {
      setPoolKind(ev, d, RSHAPES[clamp(RSHAPES.indexOf(kindOf(f)) + Math.sign(dv), 0, RSHAPES.length - 1)]);
      return;
    }
    const [pts, last] = stepPts(f, p[2], dv);
    d.fmt = fkey(f.kind, f.n, pts, last);
    applyFormats(ev, d);
    if (d.srules.cap && d.srules.cap <= pts) d.srules.cap = pts + 5;
    return;
  }
  if (p[0] === 'rf') {
    const k = p[2],
      part = p[3],
      f = F(rFmt(d, k));
    if (roundsDone(ev, d).has(k)) return;
    d.rfmt = d.rfmt || {};
    d.rfmtAuto = false; /* a playoff round (18.63, formats.js); not one already played, even if scored meanwhile on another phone */
    if (part === 'len') {
      const auto = kk => {
        const o = (d.rdur || {})[kk];
        if (d.rdur) delete d.rdur[kk];
        const a = roundMin(d, kk);
        if (o != null) d.rdur[kk] = o;
        return a;
      };
      const v = clamp(roundMin(d, k) + dv * (exact ? 1 : 5), 5, 240);
      setRound(
        ev,
        d,
        k,
        kk => {
          d.rdur = d.rdur || {};
          if (v === auto(kk)) delete d.rdur[kk];
          else d.rdur[kk] = v;
        },
        kk => rFmt(d, kk) + '|' + roundMin(d, kk)
      );
      poChanged(ev);
      return;
    }
    let key;
    if (part === 'shape') {
      const s = RSHAPES[clamp(RSHAPES.indexOf(kindOf(f)) + Math.sign(dv), 0, RSHAPES.length - 1)];
      key = fkey(s[0], +s[1], f.pts, f.last !== f.pts ? f.last : 15);
    } else {
      key = fkey(f.kind, f.n, ...stepPts(f, part, dv));
    }
    setRound(
      ev,
      d,
      k,
      kk => {
        d.rfmt[kk] = key;
        if (part === 'shape' && d.rdur) delete d.rdur[kk];
      },
      kk => rFmt(d, kk)
    ); /* another number of sets: a length typed for the old one no longer fits */
    applyFormats(ev, d);
    poChanged(ev);
    return;
  }
  if (p[0] === 'cap') {
    const f = F(d.fmt);
    d.srules.cap = clamp(d.srules.cap + dv, f.pts + 1, 60);
  }
}
/* While a match is being played, the score typed in the sheet is the live score everyone sees. */
function pushLive() {
  if (!ui.draft) return;
  readDraft();
  const m = S.matches.find(x => x.id === ui.draft.id);
  if (!m || played(m)) return; /* also a match that starts a bit early: typing a score means it is being played */
  const sets = ui.draft.sets.filter(s => s[0] !== '' || s[1] !== '').map(s => [Number(s[0]) || 0, Number(s[1]) || 0]);
  if (!sets.length) return;
  m.live = sets;
  save();
  if (LIVE && sbc && !isGuest() && !isAdmin(evById(m.ev)?.org)) liveScorePush(m);
}
/* (514) - xxx - xxxx while typing (18.62). Erasing a « ) » or a « - » erases the digit before it, otherwise the mask would put it back.
   A number that starts with « + » (outside North America) is left as typed. The cursor stays after the same digit when editing inside. */
function phoneMask(t, e) {
  if (t.value.trim().startsWith('+')) {
    t._digits = 0;
    return;
  }
  const v = t.value,
    at = t.selectionStart ?? v.length,
    before = v.slice(0, at).replace(/\D/g, '').length,
    n = v.replace(/\D/g, '').length,
    was = t._digits || 0;
  let d = v.replace(/\D/g, ''),
    keep = before;
  if (e.inputType === 'deleteContentBackward' && n === was && before) {
    d = d.slice(0, before - 1) + d.slice(before);
    keep = before - 1;
  }
  t.value = fmtPhone(d);
  t._digits = t.value.replace(/\D/g, '').length;
  let pos = 0,
    seen = 0;
  while (pos < t.value.length && seen < keep) {
    if (/\d/.test(t.value[pos])) seen++;
    pos++;
  }
  if (document.activeElement === t) t.setSelectionRange(pos, pos);
}
function readDraft() {
  if (!ui.draft) return;
  ui.draft.sets.forEach((s, i) =>
    [0, 1].forEach(k => {
      const el = $('#s' + i + k);
      if (el) s[k] = el.value === '' ? '' : Number(el.value);
    })
  );
}
const cap = s => (s ? s[0].toUpperCase() + s.slice(1) : '');
document.addEventListener('input', e => {
  const t = e.target;
  if (t.dataset && t.dataset.phone !== undefined) {
    phoneMask(t, e);
    const er = $('#faErr');
    if (er) er.hidden = true;
    return;
  } /* Muse (18.71): « at least 10 digits » stayed after the number was fixed */
  if (t.dataset && t.dataset.set !== undefined) {
    const er = $('#scoreErr');
    if (er) er.hidden = true;
  } /* 18.50 (Muse): the refusal stayed after the missing points were typed */
  if (t.dataset.set !== undefined && ui.draft) {
    const m = S.matches.find(x => x.id === ui.draft.id),
      pv = m?.sets?.[+t.dataset.set];
    if (pv) t.classList.toggle('chg', String(pv[+t.dataset.k]) !== t.value);
    clearTimeout(ui.liveT);
    ui.liveT = setTimeout(pushLive, 500);
  } /* typed points are live too, not only the +/− buttons */
  if (t.id === 'd-q') {
    ui.disc.q = t.value;
    if (ui.route === 'home') {
      /* refresh results only, so the field keeps focus and the keyboard stays open */
      const tmp = document.createElement('div');
      tmp.innerHTML = vHome();
      const fc = $('#app .fchips'),
        nf = tmp.querySelector('.fchips'),
        hr = $('#hres'),
        nr = tmp.querySelector('#hres');
      if (fc && nf) fc.innerHTML = nf.innerHTML;
      if (hr && nr) hr.innerHTML = nr.innerHTML;
    }
  } else if (t.dataset.disc && t.tagName === 'INPUT' && t.type !== 'checkbox') {
    ui.disc[t.dataset.disc] = t.value;
    if (ui.route === 'home') $('#app').innerHTML = vHome();
  }
  if (t.dataset.note) {
    team(t.dataset.note).note = t.value;
    save();
  }
  if (
    (t.dataset.evf || t.dataset.divf || t.dataset.dayf || t.dataset.pzf || t.dataset.rulef) &&
    t.tagName === 'INPUT' &&
    t.type !== 'checkbox'
  ) {
    setField(t);
    save();
  }
});
document.addEventListener('change', e => {
  const t = e.target;
  if (!t.dataset || !t.dataset.catf) return;
  const ev = OEV0();
  if (!ev) return;
  const [id, f] = t.dataset.catf.split(':'),
    d = ev.divs.find(x => x.id === id);
  if (!d) return;
  d[f] = t.value;
  if (f === 'type' && !d.teams.length) {
    d.fmt = d.type === '6x6' ? 'f2-25' : 'f2-21';
    defaultRfmt(d);
  }
  if (!d.nameCustom) d.name = autoName(d); /* 18.138: a name changed by hand stays */
  if (S.matches.some(m => m.ev === ev.id)) ev.schedStale = true;
  save();
  render();
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.dataset.seqf) {
    const [did, i, k, side] = t.dataset.seqf.split(':'),
      ev = OEV0(),
      d = ev.divs.find(x => x.id === did),
      p = d.pools[+i],
      P = ensurePlan(d);
    if (!p || !P[+i]) return;
    const pos = x => p.teams.indexOf(x) + 1,
      L = P[+i].seq && P[+i].seq.length ? P[+i].seq.map(x => x.slice()) : poolMatches(d, p).map(([x, y]) => [pos(x), pos(y)]);
    L[+k][+side] = +t.value;
    if (L[+k][0] === L[+k][1]) toast(T('Pick two different teams.'));
    else if (L.some(([u, v], j) => j !== +k && ((u === L[+k][0] && v === L[+k][1]) || (u === L[+k][1] && v === L[+k][0]))))
      toast(T('These two teams already play each other in this pool.'));
    P[+i].seq = L;
    (ui.seqOpen = ui.seqOpen || {})[did + ':' + i] = true;
    if (S.matches.some(m => m.ev === ev.id)) ev.schedStale = true;
    render();
    return;
  }
  if (t.dataset.orgmail) {
    const o = S.orgs.find(x => x.id === t.dataset.orgmail);
    if (o) {
      o.email = t.value.trim();
      save();
      toast(T('Saved.'));
    }
    return;
  }
  if (t.dataset.planrounds) {
    const [did, i] = t.dataset.planrounds.split(':'),
      ev = OEV0(),
      d = ev.divs.find(x => x.id === did),
      P = ensurePlan(d);
    P[+i].rounds = +t.value || 4;
    if (S.matches.some(m => m.ev === ev.id)) ev.schedStale = true;
    render();
    return;
  }
  if (t.dataset.planstart) {
    const [did, i] = t.dataset.planstart.split(':'),
      ev = OEV0(),
      d = ev.divs.find(x => x.id === did),
      P = ensurePlan(d);
    P[+i].startAt = /^\d{1,2}:\d{2}$/.test(t.value) ? t.value : undefined;
    if (S.matches.some(m => m.ev === ev.id)) ev.schedStale = true;
    toast(
      P[+i].startAt
        ? T('Pool {0} starts at {1}.', LET[+i], P[+i].startAt.replace(/^0/, '').replace(':', ' h '))
        : T('Pool {0} starts with its category.', LET[+i])
    );
    render();
    return;
  }
  if (t.dataset.planfmt) {
    const [did, i] = t.dataset.planfmt.split(':'),
      ev = OEV0(),
      d = ev.divs.find(x => x.id === did),
      P = ensurePlan(d);
    P[+i].fmt = t.value || undefined;
    applyFormats(ev, d);
    if (S.matches.some(m => m.ev === ev.id)) ev.schedStale = true;
    render();
    return;
  }
  if (t.dataset.planf) {
    const [did, i] = t.dataset.planf.split(':'),
      ev = OEV0(),
      d = ev.divs.find(x => x.id === did),
      P = ensurePlan(d);
    P[+i].games = +t.value || 0;
    P[+i].seq = null;
    if (S.matches.some(m => m.ev === ev.id)) ev.schedStale = true;
    render();
    return;
  }
  if (t.dataset.move) {
    const [did, tid] = t.dataset.move.split(':');
    movePoolTeam(did, tid, t.value);
    return;
  }
  if (t.id === 'org-ev') {
    ui.orgEv = t.value;
    render();
    return;
  }
  if (t.dataset.stpk) {
    const dv = (parseInt(t.value, 10) || 0) - (parseInt(t.defaultValue, 10) || 0);
    t.defaultValue = t.value;
    if (dv) stepField(t.dataset.stpk, dv, true);
    clearTimeout(ptr.t);
    ptr.t = setTimeout(render, 350);
    return;
  }
  if (t.id === 'rad-in') {
    const v = parseInt(t.value, 10);
    if (v > 0) {
      S.radius = clamp(v, 1, 5000);
      setTimeout(() => {
        render();
        if ($('#rad-in')) distModal();
      }, 0);
    }
    return;
  }
  if (t.id === 'ne-from') {
    readNe();
    const d = ui.nev;
    d.from = t.value;
    const src = srcOf(d.from);
    if (src) {
      d.city = src.city || d.city;
      d.venue = src.venue || '';
      d.days = src.days || 1;
      if (t.value.startsWith('ev:')) d.name = src.name + ' ' + T('(copy)');
      else if (src.name && !d.name) d.name = src.name;
    }
    newEvModal();
    return;
  }
  if (t.id === 'mv-t' || t.id === 'mv-c') {
    moveWarn();
    return;
  }
  if (t.id === 'd-q') return;
  if (t.dataset.disc) {
    ui.disc[t.dataset.disc] = t.type === 'checkbox' ? t.checked : t.value;
    render();
    return;
  }
  if (t.dataset.ui) {
    ui[t.dataset.ui] = t.type === 'checkbox' ? t.checked : t.value;
    render();
    return;
  }
  if (t.dataset.ref) {
    const m = S.matches.find(x => x.id === t.dataset.ref);
    if (!m) return;
    if (t.value === 'spec') {
      m.refManual = false;
      syncBrackets();
    } else {
      if (t.value && (t.value === m.home || t.value === m.away)) {
        toast(T('{0} plays this match: pick another team.', tName(t.value)));
        t.value = m.ref || '';
        return;
      }
      if (t.value && maybeIn(m).has(t.value)) {
        toast(T('{0} may still play this match: pick another team.', tName(t.value)));
        t.value = m.ref || '';
        return;
      }
      if (t.value && playsNow(m).has(t.value)) {
        toast(T('{0} plays another match at this time: pick another team.', tName(t.value)));
        t.value = m.ref || '';
        return;
      }
      m.ref = t.value || null;
      m.refSpec = null;
      m.refManual = true;
      m.refCoi = false;
      m.refDouble = false;
    }
    m.log.push({ at: Date.now(), who: S.me, k: 'set the referee to {0}', a: [refText(m)] });
    const clash = m.ref && busyAt(m).has(m.ref);
    if (evById(m.ev).started && m.ref)
      notifyTeams(
        [m.ref],
        'Referee duty: {0} vs {1}, {2}.',
        [tName(m.home) || slotLabel(m.hs, m), tName(m.away) || slotLabel(m.as, m), `${fDay(m.start)} ${fTime(m.start)}, ${cName(m.court)}`],
        '#ev-' + m.ev
      );
    toast(
      !m.ref
        ? T('Referee removed. This match is flagged.')
        : maybeIn(m).has(m.ref)
          ? T('{0} may play this match. If it does, another referee is chosen automatically.', tName(m.ref))
          : clash
            ? T('{0} also plays or refs at this time.', tName(m.ref))
            : T('Referee: {0}', tName(m.ref))
    );
    if ($('#modal').innerHTML) matchModal(m.id);
    render();
    return;
  }
  if (t.dataset.evf || t.dataset.divf || t.dataset.dayf || t.dataset.cwf || t.dataset.pzf || t.dataset.rulef) {
    setField(t);
    if (t.tagName === 'INPUT' && t.type !== 'checkbox') renderSoon();
    else render();
  }
});
/* A text/number field commits on blur; if that blur came from tapping a button, re-render after the tap so the tap is not lost. */
const ptr = { down: false, pending: false };
document.addEventListener(
  'pointerdown',
  () => {
    ptr.down = true;
  },
  true
);
document.addEventListener(
  'pointerup',
  () => {
    ptr.down = false;
    if (ptr.pending) {
      ptr.pending = false;
      setTimeout(render, 0);
    }
  },
  true
);
function setField(t) {
  const ev = evById(ui.orgEv);
  if (!ev) return;
  const structural = () => {
    if (S.matches.some(m => m.ev === ev.id)) ev.schedStale = true;
  };
  if (t.dataset.evf) {
    const f = t.dataset.evf,
      v = t.value;
    if (f === 'name' || f === 'venue' || f === 'city') ev[f] = v;
    if (f === 'date' && v && v < dIn(Date.now()) && v !== dIn(ev.date)) {
      t.value = dIn(ev.date);
      toast(T('The date is in the past. Choose today or a later day.'));
      return;
    }
    if (f === 'date' && v) {
      const [y, mo, d] = v.split('-').map(Number),
        nd = new Date(y, mo - 1, d).getTime(),
        shift = nd - ev.date;
      ev.date = nd;
      syncDays(ev);
      S.matches.filter(m => m.ev === ev.id).forEach(m => (m.start += shift));
    }
    if (f === 'days') {
      ev.days = clamp(+v || 1, 1, 7);
      syncDays(ev);
      if (ev.poDay >= ev.days) ev.poDay = 0;
      if (ev.days > 1 && !ev.poDaySet) ev.poDay = 1;
      structural();
    }
    if (f === 'slot') {
      pinLen(ev);
      ev.slot = clamp(+v || 30, 10, 120);
      structural();
    }
    if (f === 'poDay') {
      ev.poDay = +v || 0;
      ev.poDaySet = true;
      structural();
    }
    if (f === 'regEnd' && v) {
      const [y, mo, d] = v.split('-').map(Number);
      ev.regEnd = new Date(y, mo - 1, d, 23, 59).getTime();
      /* closed only because the old deadline passed (regExpire): a later deadline reopens it */
      if (ev.regShut && ev.regEnd > Date.now() && !ev.started) {
        ev.regOpen = true;
        delete ev.regShut;
        ev.divs.forEach(dv => promoteNext(ev, dv));
      }
    }
    if (f === 'pay') {
      ev.online = v === 'paypal';
      ev.pay = v === 'etransfer' ? 'etransfer' : 'door';
    }
    if (f === 'etTo') {
      const x = String(v || '')
        .trim()
        .slice(0, 120);
      ev.etBad = !!x && !etOk(x);
      if (!ev.etBad) ev.etTo = x;
    }
    if (f === 'teamNames') ev.teamNames = v;
    if (f === 'listed') ev.listed = t.checked;
  } else if (t.dataset.cwf) {
    const [i, k, f] = t.dataset.cwf.split(':'),
      c = ev.dayCfg[+i];
    if (!c || !c.byCourt || !c.byCourt[+k] || !/^\d{1,2}:\d{2}$/.test(t.value)) return;
    const w = c.byCourt[+k],
      old = w[f];
    w[f] = t.value;
    if (w.start >= w.end) {
      w[f] = old;
      t.value = old;
      toast(T('The end must be after the start.'));
      return;
    }
    syncDays(ev);
    structural();
  } else if (t.dataset.pzf) {
    const [i, k, f] = t.dataset.pzf.split(':'),
      c = ev.dayCfg[+i],
      p = c && (c.pauses || [])[+k];
    if (!p) return;
    if (f === 'label') {
      c.pauses = c.pauses.map((x, j) => (j === +k ? Object.assign({}, x, { label: t.value.slice(0, 30) }) : x));
      return;
    }
    if (!/^\d{1,2}:\d{2}$/.test(t.value)) return;
    const np = Object.assign({}, p, { [f]: t.value });
    if (np.start >= np.end) {
      t.value = p[f];
      toast(T('The end must be after the start.'));
      return;
    }
    c.pauses = c.pauses.map((x, j) => (j === +k ? np : x));
    structural();
  } else if (t.dataset.dayf) {
    const [i, f] = t.dataset.dayf.split(':'),
      c = ev.dayCfg[+i];
    if (!c) return;
    if (f === 'courts') c.courts = clamp(+t.value || 1, 1, 20);
    else if (/^\d{1,2}:\d{2}$/.test(t.value)) c[f] = t.value;
    syncDays(ev);
    structural();
  } else if (t.dataset.rulef) {
    const f = t.dataset.rulef;
    if (f === 'refCourts') ev.rules.refSet = true;
    ev.rules[f] = t.type === 'checkbox' ? t.checked : f === 'refCourts' ? clamp(+t.value || 1, 1, 3) : clamp(+t.value || 1, 1, 6);
    structural();
  } else {
    const [id, f] = t.dataset.divf.split(':'),
      d = ev.divs.find(x => x.id === id);
    if (!d) return;
    if (['max', 'price', 'min'].includes(f)) {
      d[f] = Math.max(f === 'price' ? 0 : 1, +t.value || 0);
      if (f === 'max') d.maxAuto = false;
    } else if (['poolCount', 'poolSize', 'gamesPer'].includes(f)) {
      d[f] = +t.value || 0;
      structural();
    } else if (f === 'startAt') {
      d.startAt = /^\d{1,2}:\d{2}$/.test(t.value) ? t.value : '';
      structural();
    } else if (f === 'prefCourts') {
      d.prefTxt = t.value;
      const l = parseCourts(t.value);
      if (l.join() !== (d.prefCourts || []).join()) {
        d.prefCourts = l;
        structural();
        const ev0 = OEV0();
        if (ev0 && !ev0.started && S.matches.some(m => m.ev === ev0.id))
          ask(
            T(
              'The schedule on screen was made before this change. Regenerate it now so {0} plays on the courts you asked for? Matches you moved by hand will be placed again.',
              esc(d.name)
            ),
            T('Regenerate now'),
            () => {
              buildEvent(ev0);
              toast(T('Schedule regenerated.'));
              render();
            },
            false,
            T('Later')
          );
      }
    } else if (f === 'name') catNameSet(d, t.value.trim());
    else {
      d[f] = t.value;
      if (f === 'level' && !d.nameCustom) d.name = autoName(d);
    }
    if (f === 'max') promoteNext(ev, d);
  }
}
document.addEventListener(
  'toggle',
  e => {
    const d = e.target;
    if (d.dataset?.court !== undefined) ui.openCourt = d.open ? d.dataset.court : ui.openCourt === d.dataset.court ? null : ui.openCourt;
  },
  true
);
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && $('#modal').innerHTML) leaveModal();
  else if (e.key === 'Escape') orgMenu(false);
  if (e.key === 'Enter' && e.target.id === 'rg-email') {
    e.preventDefault();
    $('[data-act=addEmail]').click();
  }
  if ((e.key === 'Enter' || e.key === ' ') && e.target.classList?.contains('tl')) {
    e.preventDefault();
    e.target.click();
  }
});
window.addEventListener('hashchange', () => {
  fromHash();
  render();
});
window.addEventListener('popstate', navBack);
/* the « leave without finishing? » question (leaveModal): typing, picking or tapping an option in a marked form makes it worth asking */
['input', 'change'].forEach(t =>
  document.addEventListener(
    t,
    e => {
      if (ui.modalGuard && $('#modal').contains(e.target)) ui.modalDirty = true;
    },
    true
  )
);
document.addEventListener(
  'click',
  e => {
    const a = e.target.closest?.('#modal .sheet [data-act]');
    if (ui.modalGuard && a && !['close', 'closeScrim', 'guardLeave', 'guardStay'].includes(a.dataset.act)) ui.modalDirty = true;
  },
  true
);
window.addEventListener('beforeunload', e => {
  if (ui.modalGuard && ui.modalDirty) {
    e.preventDefault();
    e.returnValue = '';
  }
}); /* closing or reloading the page */

/* ============ Boot ============ */
try {
  history.scrollRestoration = 'manual';
} catch (e) {}
load();
LANG = okLang(S.lang);
migrateAuth();
if (!S.appV || verNum(S.appV) < verNum(APP_VERSION)) save();
/* stamp the new version right away so older open tabs lock */ fromHash();
setTimeout(showInstallBar, 1200);
/* 18.76 (#21, own QA): the first drawing threw for a signed-in player, which also skipped cloudStart: the tab then lived on its
   local copy with no server at all (a solo sign-up failed before any request left). The server connection no longer depends on it. */
try {
  const y0 = viewRestore();
  render();
  if (y0) requestAnimationFrame(() => window.scrollTo(0, y0));
} catch (e) {
  console.error('first render', e);
} finally {
  cloudStart();
}
setInterval(() => {
  if (!$('#modal').innerHTML && !inField()) render();
}, 60000);
/* Installable on phones: the site root serves manifest.webmanifest, sw.js and the icons. */
if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol))
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });

/* A tool of js/sched/edits.js that would break a hard rule of the schedule changes nothing (keepRules) and returns the rules: the
   organizer is told, in words (Rayan, 13 Dec. 2026: never a schedule at fault without the organizer knowing). */
/* The words for each hard rule a tool would break (ledger.js, schedViolations; NET_NEVER: keepRules). A rule with no line here reads
   as « another rule », never as a wrong one. */
const RULE_WORDS = [
  [/^COURT_CLASH$/, 'two matches on one court at once'],
  [/^(TEAM_|REF_)/, 'a team in two places at once'],
  [/^MAX_IN_ROW$/, 'too many matches in a row'],
  [/^(COURT_CLOSED|LATE_|NO_COURT|PAUSE|BEFORE_DAY1)/, "a court's hours or a pause"],
  [/^(START_AT|NOT_BEFORE)$/, 'a start time'],
  [/^(BRACKET|PO_|SWISS_ORDER)/, 'the order of the matches'],
  [/^NET_NEVER$/, 'a court of another net height']
];
function refusedNote(r) {
  const words = code => T((RULE_WORDS.find(([re]) => re.test(code)) || [0, 'another rule'])[1]);
  toast(
    T(
      'Nothing was changed: the new schedule would break a rule ({0}). Generate the schedule again instead.',
      [...new Set(r.refused.map(words))].join(', ')
    )
  );
}

function doForfeit(mm, lose) {
  markForfeit(mm, lose);
  notifyTeams(
    [mm.home, mm.away].filter(x => x !== lose),
    '{0} forfeited your match. You win by default.',
    [tName(lose)],
    '#home'
  );
  close();
  toast(T('Forfeit recorded.'));
  render();
}

/* ============ Address suggestions (OpenStreetMap / Photon, free, no key) ============ */
const addr = { t: null, q: '', items: [] };
/* Tapping a number selects it, so what you type replaces it (also on phones, where the tap can undo a select made on focus). */
const selNum = e => {
  if (render.refocus) return;
  const t = e.target;
  if (t.classList?.contains('stpin')) {
    t.select();
    setTimeout(() => {
      if (document.activeElement === t) t.select();
    }, 0);
  }
};
/* 18.28 (Rayan): a click anywhere on a time or date field opens its picker, like its small icon does (typing the digits still works) */
let pickArm = null;
document.addEventListener(
  'pointerdown',
  e => {
    const i = e.target;
    pickArm = i && i.tagName === 'INPUT' && (i.type === 'time' || i.type === 'date') && document.activeElement === i ? i : null;
  },
  true
);
document.addEventListener('click', e => {
  const i = e.target;
  if (!i || i !== pickArm || i.disabled || i.readOnly || !i.showPicker) return;
  if (pk.el === i && pk.typed) return; /* 18.47: a click to correct what is being typed must not pop the picker over it */
  try {
    i.showPicker();
  } catch (err) {}
});
/* 18.41 (Muse, audit 18.38: "1030" typed in a time field gave 03:00, then 00:00). A time or a date is typed one part at a time and the
   browser reports a value after each part. Each one was saved and the page redrawn 350 ms later: the new field starts again on the
   hours, so the next digit replaced them. A typed value now counts once, when the field is left or on Enter; a value chosen in the
   picker (no key pressed) still counts at once. No delayed redraw runs while such a field has the focus (see renderSoon). */
const isPick = t => !!t && t.tagName === 'INPUT' && (t.type === 'time' || t.type === 'date');
const pk = { el: null, base: '', typed: false, done: false };
function pickCommit() {
  const t = pk.el;
  clearTimeout(pk.idle);
  if (!t || !pk.typed || !t.value) return;
  pk.typed = false;
  if (t.value === pk.base) return;
  /* 18.50 (Muse, audit 18.49: a time typed then Tab, Enter or a click elsewhere came back after a reload). Only "change" was sent,
     but the organizer fields are saved on "input": the value reached the screen and never the saved data. Both are sent now, then
     the tournament is saved at once (the redraw that usually saves waits while the field has the focus). */
  pk.base = t.value;
  pk.done = true;
  try {
    ['input', 'change'].forEach(k => t.dispatchEvent(new Event(k, { bubbles: true })));
  } finally {
    pk.done = false;
  }
  save();
}
document.addEventListener(
  'focusin',
  e => {
    const t = e.target;
    if (!isPick(t)) return;
    if (pk.el && pk.el !== t && !pk.el.isConnected && t.id && pk.el.id === t.id) {
      pk.el = t;
      return;
    } /* the same field after a redraw: what was typed is still to be saved */
    pk.el = t;
    pk.base = t.value;
    pk.typed = false;
  },
  true
);
/* 18.48 (Muse, audit 18.47: "a date typed then Tab is lost in silence"). Tab only moves to the field's own calendar button, so
   the field was never "left" and a reload lost the value. What was typed now also counts on Tab, 2 seconds after the last key,
   and when the page is closed or reloaded. The page is still not redrawn while the field has the focus. */
document.addEventListener(
  'keydown',
  e => {
    if (e.target !== pk.el) return;
    if (e.key === 'Enter' || e.key === 'Tab') pickCommit();
    else if (!['Escape', 'Shift', 'Control', 'Alt', 'Meta', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) {
      /* moving between the parts of the field is not typing (review, 18.49) */
      pk.typed = true;
      clearTimeout(pk.idle);
      pk.idle = setTimeout(pickCommit, 2000);
    }
  },
  true
);
window.addEventListener('pagehide', () => pickCommit());
['input', 'change'].forEach(k =>
  document.addEventListener(
    k,
    e => {
      const t = e.target;
      if (!isPick(t) || pk.done) return;
      if (t === pk.el && pk.typed) {
        e.stopImmediatePropagation();
        return;
      }
      if (t === pk.el) pk.base = t.value;
      pk.pickAt = Date.now();
    },
    true
  )
);
document.addEventListener(
  'focusout',
  e => {
    if (e.target !== pk.el || render.busy || !pk.el.isConnected) return;
    pickCommit();
    pk.el = null;
  },
  true
);
/* 18.47 (Muse, audit 18.42: "the clock picker closes and the field keeps the old time"): a value chosen in the picker comes in
   several steps (hour, minutes, AM/PM). The redraw also waits 1.5 s after the last one, in case the browser takes the focus away
   from the field while its picker is open: a redraw would replace the field and close the picker. */
function renderSoon() {
  clearTimeout(ptr.t);
  const go = () => {
    if (isPick(document.activeElement) || Date.now() - (pk.pickAt || 0) < 1500) {
      ptr.t = setTimeout(go, 250);
      return;
    }
    render();
  };
  ptr.t = setTimeout(go, 350);
}
document.addEventListener('focusin', selNum);
document.addEventListener('pointerup', e => {
  if (e.target.classList?.contains('stpin') && !e.target.dataset.sel) {
    e.target.dataset.sel = 1;
    selNum(e);
  }
});
document.addEventListener('focusout', e => {
  if (e.target.dataset?.sel) delete e.target.dataset.sel;
});
document.addEventListener('input', e => {
  const t = e.target;
  if (!t.dataset.addr) return;
  if (t.dataset.addr === 'ne' && ui.nev) {
    ui.nev.venue = t.value;
    ui.nev.address = '';
    ui.nev.geo = null;
  }
  if (t.dataset.addr === 'ev') {
    const ev = evById(ui.orgEv);
    if (ev) {
      ev.address = '';
      ev.geo = null;
    }
  }
  clearTimeout(addr.t);
  const q = t.value.trim(),
    box = $('#sg-' + t.id);
  if (q.length < 3) {
    if (box) box.hidden = true;
    return;
  }
  addr.t = setTimeout(() => findAddr(q, t.id), 300);
});
/* 18.65 (Rayan: « ça ne remplit plus les endroits »): the box stayed empty and silent whether nothing matched or the free address
   service (Photon) did not answer; it now says which, and gives up after 6 s. */
/* 18.69 (Rayan, screenshot: « Qu'est-ce qui a brisé? »). The free service of the suggestions as you type (Photon, komoot's public
   server) stopped answering on 10 December 2026, for others too. OpenStreetMap's own search (Nominatim) still answers, but its rules
   forbid suggestions as you type: it is asked once, when the organizer taps « Search this address ». After a failure the typing
   no longer waits on Photon for 2 minutes. */
const fromPhoton = j =>
  (j.features || [])
    .filter(f => !f.properties.countrycode || ['CA', 'US'].includes(f.properties.countrycode))
    .map(f => {
      const p = f.properties;
      const street = [p.housenumber, p.street].filter(Boolean).join(' '),
        city = p.city || p.town || p.village || p.locality || p.county || '';
      const name = p.name && p.name !== street ? p.name : street || city;
      return {
        name,
        city,
        line: [name !== street ? street : '', city, p.state].filter(Boolean).join(', '),
        full: [p.name !== street ? p.name : '', street, city, p.state, p.postcode].filter(Boolean).join(', '),
        geo: f.geometry?.coordinates
      };
    });
const fromOsm = j =>
  (Array.isArray(j) ? j : []).map(r => {
    const a = r.address || {};
    const street = [a.house_number, a.road].filter(Boolean).join(' '),
      city = a.city || a.town || a.village || a.municipality || a.county || '';
    const name = r.name && r.name !== street ? r.name : street || city || String(r.display_name || '').split(',')[0];
    return {
      name,
      city,
      line: [name !== street ? street : '', city, a.state].filter(Boolean).join(', '),
      full: [r.name && r.name !== street ? r.name : '', street, city, a.state, a.postcode].filter(Boolean).join(', '),
      geo: [+r.lon, +r.lat]
    };
  });
async function findAddr(q, id, osm) {
  if (!osm && addr.osmBusy) return; /* a search asked by tapping is running: typing does not bring the button back (review of 18.69) */
  addr.q = q;
  let items = [],
    down = false;
  const ck = (osm ? 'o:' : 'p:') + q;
  addr.cache = addr.cache || {};
  if (addr.cache[ck]) items = addr.cache[ck]; /* the same words twice: no second request */
  else if (!osm && Date.now() - (addr.down || 0) < 120000) down = true;
  else
    try {
      const ac = new AbortController(),
        to = setTimeout(() => ac.abort(), osm ? 10000 : 6000);
      const url = osm
        ? 'https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=5&countrycodes=ca,us&accept-language=fr&q=' +
          encodeURIComponent(q)
        : 'https://photon.komoot.io/api/?limit=5&lang=fr&lat=45.5&lon=-73.6&q=' + encodeURIComponent(q);
      let j;
      try {
        const r = await fetch(url, { signal: ac.signal });
        if (!r.ok) throw new Error(r.status);
        j = await r.json();
      } finally {
        clearTimeout(to);
      }
      items = osm ? fromOsm(j) : fromPhoton(j);
      if (!osm) addr.down = 0;
      addr.cache[ck] = items;
    } catch (e) {
      items = [];
      down = true;
      if (!osm) addr.down = Date.now();
    } finally {
      if (osm) addr.osmBusy = false;
    }
  items = items.filter((x, i, l) => l.findIndex(y => y.name === x.name && y.line === x.line) === i);
  if (addr.q !== q) return;
  addr.items = items;
  const box = $('#sg-' + id);
  if (!box) return;
  const h = items.length
    ? items
        .map(
          (x, i) =>
            `<button type="button" class="sg" data-act="pickAddr" data-i="${i}" data-for="${id}"><b>${esc(x.name)}</b>` +
            `<span>${esc(x.line)}</span></button>`
        )
        .join('') + `<div class="sgnone sgosmc">© ${T('OpenStreetMap contributors')}</div>`
    : osm
      ? `<div class="sgnone">` +
        `${down ? T('The address search does not answer either. Type the full address, it will be kept as typed.') : T('No address found. Try the street and the city.')}` +
        `</div>`
      : down
        ? `<div class="sgnone">${T('Suggestions as you type are not available right now.')}</div>` +
          `<button type="button" class="sg sgosm" data-act="addrOsm" data-for="${id}"><b>${T('Search this address')}</b>` +
          `</button>`
        : `<div class="sgnone">${T('No address found. Try the street and the city.')}</div>`;
  if (box.innerHTML !== h) box.innerHTML = h; /* the same message again: left in place, so a tap on its button is not lost */
  box.hidden =
    !osm &&
    document.activeElement !==
      document.getElementById(
        id
      ); /* left the field while the service answered: nothing pops up under it (a search asked by tapping shows its answer) */
}
/* 18.59 (Rayan, video): a tap anywhere else hides the address suggestions; closing the keyboard (no tap) leaves them, and coming back to
   the field shows them again. */
document.addEventListener(
  'pointerdown',
  e => {
    document.querySelectorAll('.sugg:not([hidden])').forEach(box => {
      const inp = document.getElementById(box.id.slice(3));
      if (!box.contains(e.target) && e.target !== inp) box.hidden = true;
    });
  },
  true
);
document.addEventListener('focusin', e => {
  const t = e.target;
  if (!t.dataset || !t.dataset.addr) return;
  const box = $('#sg-' + t.id);
  if (box && box.querySelector('.sg') && t.value.trim().length >= 3) box.hidden = false;
}); /* only real suggestions come back, not a « nothing found » line */
function pickAddr(i, id) {
  const x = addr.items[+i];
  if (!x) return;
  const city = Object.keys(CITY).find(c => c.localeCompare(x.city, 'fr', { sensitivity: 'base' }) === 0);
  if (id === 'loc-q') {
    if (x.geo) setLoc({ name: x.city || x.name, lat: x.geo[1], lon: x.geo[0] });
    return;
  }
  if (id === 'ne-venue') {
    readNe();
    Object.assign(ui.nev, { venue: x.name, address: x.full, geo: x.geo });
    if (city || x.city) ui.nev.city = city || x.city;
    newEvModal();
  } else {
    const ev = evById(ui.orgEv);
    ev.venue = x.name;
    ev.address = x.full;
    ev.geo = x.geo;
    if (city || x.city) ev.city = city || x.city;
    render();
  }
  toast(T('Address saved'));
}
function setLoc(l) {
  S.loc = l;
  close();
  toast(T('Tournaments within {0} km of {1}', S.radius ?? 250, l.name));
  render();
}

function movePoolTeam(did, tid, pid) {
  const ev = OEV0(),
    d = ev && ev.divs.find(x => x.id === did);
  if (!d) return;
  const to = d.pools.find(p => p.id === pid);
  if (!to || to.teams.includes(tid)) return;
  d.pools.forEach(p => (p.teams = p.teams.filter(x => x !== tid)));
  to.teams.push(tid);
  d.manual = true;
  syncPlan(d);
  if (S.matches.some(m => m.ev === ev.id)) ev.schedStale = true;
  toast(T('{0} moved to pool {1}', tName(tid), pid));
  render();
}
/* Pools: drag a team (⠿) onto another pool. A tap on ⠿ picks it up; then tap the pool. */
const pd = { t: null, d: null, ghost: null, held: false, moved: false, x0: 0, y0: 0, over: null };
function pdEnd() {
  cancelAnimationFrame(pd.raf);
  pd.ghost?.remove();
  pd.over?.classList.remove('over');
  document.querySelectorAll('.pteam.lifted').forEach(x => x.classList.remove('lifted'));
  document.body.classList.remove('pdrag');
  $('#holdbar')?.remove();
  Object.assign(pd, { t: null, d: null, ghost: null, held: false, moved: false, over: null });
}
function pdOver(x, y) {
  const el = document.elementFromPoint(x, y),
    pool = el && el.closest('.pool[data-pool]');
  if (pd.over && pd.over !== pool) pd.over.classList.remove('over');
  if (pool) pool.classList.add('over');
  pd.over = pool;
  return pool;
}
function pdDrop(pool) {
  const tid = pd.t,
    did = pd.d;
  pd.eat = Date.now();
  pdEnd();
  if (pool && pool.dataset.div === did) movePoolTeam(did, tid, pool.dataset.pool);
}
document.addEventListener(
  'pointerdown',
  e => {
    if (pd.held) {
      if (e.target.closest('#holdbar')) return;
      e.preventDefault();
      pdDrop(e.target.closest('.pool[data-pool]'));
      return;
    }
    const g = e.target.closest('[data-pgrip]');
    if (!g) return;
    e.preventDefault();
    const row = g.closest('.pteam'),
      r = row.getBoundingClientRect(),
      gh = row.cloneNode(true);
    gh.classList.add('pghost');
    gh.style.width = r.width + 'px';
    document.body.appendChild(gh);
    Object.assign(pd, {
      t: g.dataset.pgrip,
      d: g.dataset.div,
      ghost: gh,
      moved: false,
      x0: e.clientX,
      y0: e.clientY,
      dx: e.clientX - r.left,
      dy: e.clientY - r.top
    });
    row.classList.add('lifted');
    document.body.classList.add('pdrag');
    gh.style.transform = `translate(${r.left}px, ${r.top}px)`;
    try {
      g.releasePointerCapture?.(e.pointerId);
    } catch (_) {}
    pd.lx = e.clientX;
    pd.ly = e.clientY;
    const auto = () => {
      if (!pd.t || pd.held) return;
      if (pd.ly < 90) window.scrollBy(0, -14);
      else if (pd.ly > innerHeight - 70) window.scrollBy(0, 14);
      pdOver(pd.lx, pd.ly);
      pd.raf = requestAnimationFrame(auto);
    };
    pd.raf = requestAnimationFrame(auto);
  },
  { passive: false }
);
document.addEventListener('pointermove', e => {
  if (!pd.t || pd.held) return;
  pd.lx = e.clientX;
  pd.ly = e.clientY;
  if (Math.hypot(e.clientX - pd.x0, e.clientY - pd.y0) > 6) pd.moved = true;
  pd.ghost.style.transform = `translate(${e.clientX - pd.dx}px, ${e.clientY - pd.dy}px)`;
  pdOver(e.clientX, e.clientY);
});
document.addEventListener('pointerup', e => {
  if (!pd.t || pd.held) return;
  if (!pd.moved) {
    pd.held = true;
    pd.ghost.style.opacity = '0';
    const bar = document.createElement('div');
    bar.id = 'holdbar';
    bar.innerHTML =
      `<div class="hb-row"><span class="grow"><b>${esc(tName(pd.t))}</b><br><span class="small">` +
      `${T('Tap the pool where you want to put it.')}</span></span><button class="btn sm" data-act="pdCancel">` +
      `${T('Cancel')}</button></div>`;
    document.body.appendChild(bar);
    return;
  }
  pdDrop(pdOver(e.clientX, e.clientY));
});
document.addEventListener(
  'click',
  e => {
    if (pd.eat && Date.now() - pd.eat < 400) {
      pd.eat = 0;
      e.stopPropagation();
      e.preventDefault();
    }
  },
  true
);

/* Remember which sequence lists are open, so editing never closes them. */
/* 18.45 (Rayan: "it flashes at every click"). A section drawn open also fires "toggle", so its content faded in again at every
   redraw. Only a section the person has just opened (a click on its title) fades in. */
let foldClick = null;
document.addEventListener(
  'click',
  e => {
    const s = e.target.closest && e.target.closest('summary');
    foldClick = s ? s.parentElement : null;
    if (s)
      setTimeout(() => {
        if (foldClick === s.parentElement) foldClick = null;
      }, 300);
  },
  true
);
document.addEventListener(
  'toggle',
  e => {
    const b = e.target;
    if (b && b.tagName === 'DETAILS' && b.open && b === foldClick) {
      b.classList.add('just');
      setTimeout(() => b.classList.remove('just'), 400);
    }
    if (b && b.dataset && b.dataset.seqbox) (ui.seqOpen = ui.seqOpen || {})[b.dataset.seqbox] = b.open;
  },
  true
);
/* The two lists ordered by dragging a row (a pool's match order, the seeding below): the row under the finger (before its
   middle), or `none` past the last one; and the page scrolls when the finger nears the top or bottom edge. */
const rowUnder = (rows, y, none) => {
  const j = rows.findIndex(r => {
    const b = r.getBoundingClientRect();
    return y < b.top + b.height / 2;
  });
  return j < 0 ? none : j;
};
const edgeScroll = y => {
  if (y < 90) window.scrollBy(0, -12);
  else if (y > innerHeight - 70) window.scrollBy(0, 12);
};
/* Drag a match (⠿) up or down its sequence. */
const sq = { key: null, k: -1, row: null, y0: 0, over: -1 };
document.addEventListener(
  'pointerdown',
  e => {
    const g = e.target.closest('[data-sgrip]');
    if (!g) return;
    e.preventDefault();
    const [did, i, k] = g.dataset.sgrip.split(':');
    Object.assign(sq, { key: did + ':' + i, k: +k, row: g.closest('.seqrow'), y0: e.clientY, over: +k });
    sq.row.classList.add('lifted');
    document.body.classList.add('pdrag');
    try {
      g.releasePointerCapture?.(e.pointerId);
    } catch (_) {}
  },
  { passive: false }
);
document.addEventListener('pointermove', e => {
  if (!sq.key) return;
  const list = document.querySelector(`[data-seqlist="${sq.key}"]`);
  if (!list) return;
  const rows = [...list.querySelectorAll('.seqrow')];
  const over = rowUnder(rows, e.clientY, rows.length - 1);
  rows.forEach((r, j) => r.classList.toggle('dropbefore', j === over && over !== sq.k));
  sq.over = over;
  edgeScroll(e.clientY);
});
document.addEventListener('pointerup', () => {
  if (!sq.key) return;
  const { key, k, over } = sq;
  document.querySelectorAll('.seqrow').forEach(r => r.classList.remove('lifted', 'dropbefore'));
  document.body.classList.remove('pdrag');
  sq.key = null;
  if (over === k || over < 0) return;
  const [did, i] = key.split(':'),
    ev = OEV0(),
    d = ev.divs.find(x => x.id === did),
    p = d.pools[+i],
    P = ensurePlan(d);
  const pos = x => p.teams.indexOf(x) + 1,
    L = P[+i].seq && P[+i].seq.length ? P[+i].seq.map(x => x.slice()) : poolMatches(d, p).map(([x, y]) => [pos(x), pos(y)]);
  const [it] = L.splice(k, 1);
  L.splice(over > k ? over - 1 : over, 0, it);
  P[+i].seq = L;
  (ui.seqOpen = ui.seqOpen || {})[key] = true;
  if (S.matches.some(m => m.ev === ev.id)) ev.schedStale = true;
  render();
});

/* Seeding: drag a team (⠿) up or down the team list; the snake draft and the brackets follow this order. */
const sd = { did: null, t: null, over: -1 };
document.addEventListener(
  'pointerdown',
  e => {
    const g = e.target.closest('[data-tgrip]');
    if (!g) return;
    e.preventDefault();
    const [did, t] = g.dataset.tgrip.split(':');
    Object.assign(sd, { did, t, over: -1 });
    g.closest('tr').classList.add('lifted');
    document.body.classList.add('pdrag');
    try {
      g.releasePointerCapture?.(e.pointerId);
    } catch (_) {}
  },
  { passive: false }
);
document.addEventListener('pointermove', e => {
  if (!sd.did) return;
  const tb = document.querySelector(`[data-seedt="${sd.did}"] tbody`);
  if (!tb) return;
  const rows = [...tb.querySelectorAll('tr')];
  const over = rowUnder(rows, e.clientY, rows.length);
  rows.forEach((r, j) => r.classList.toggle('dropbefore', j === over));
  tb.classList.toggle('dropend', over === rows.length);
  sd.over = over;
  edgeScroll(e.clientY);
});
document.addEventListener('pointerup', () => {
  if (!sd.did) return;
  const { did, t, over } = sd;
  sd.did = null;
  document.body.classList.remove('pdrag');
  document.querySelectorAll('tr.lifted, tr.dropbefore').forEach(r => r.classList.remove('lifted', 'dropbefore'));
  document.querySelectorAll('tbody.dropend').forEach(x => x.classList.remove('dropend'));
  const ev = OEV0(),
    d = ev && ev.divs.find(x => x.id === did);
  if (!d || over < 0) return;
  const k = d.teams.indexOf(t);
  if (k < 0 || over === k || over === k + 1) return;
  d.teams.splice(k, 1);
  d.teams.splice(over > k ? over - 1 : over, 0, t);
  if (!d.manual && d.drawMode !== 'random') makePools(d);
  if (S.matches.some(m => m.ev === ev.id)) ev.schedStale = true;
  toast(T('{0} is now seed {1}.', tName(t), d.teams.indexOf(t) + 1));
  render();
});

/* Playoff settings changed: only the playoffs need rebuilding; the pool matches stay where they are. */
function poChanged(ev) {
  if (S.matches.some(m => m.ev === ev.id)) ev.poStale = true;
}
/* Chris: when the playoff first round lacks courts, suggest (pop-up) sending one team less in the division where it costs the least. */
function offerCut(ev) {
  const x = poShortage(ev);
  if (!x) return;
  const key = ev.id + ':' + ev.divs.map(d => mainSeats(d)).join(',');
  if ((ui.cutAsked || {})[key]) return;
  (ui.cutAsked = ui.cutAsked || {})[key] = true;
  const d = x.cut.d,
    pct = v => Math.round(v * 100) + ' %',
    n = Math.min(mainSeats(d), d.teams.length);
  setTimeout(
    () =>
      ask(
        (x.late === 1
          ? T(
              'The playoffs lack courts: {0} first-round matches for the {1} courts free at that time, so 1 starts later and everything after shifts.',
              x.matches,
              x.courts
            )
          : T(
              'The playoffs lack courts: {0} first-round matches for the {1} courts free at that time, so {2} start later and everything after shifts.',
              x.matches,
              x.courts,
              x.late
            )) +
          '<br><br>' +
          T(
            'Suggestion: send one team less to the playoffs in {0} ({1} of {2} teams go, {3}){4}. Do you want this for an optimized schedule?',
            `<b>${esc(d.name)}</b>`,
            n,
            d.teams.length,
            pct(x.cut.share),
            x.other ? T(', compared with {0} in {1}', pct(x.other.share), esc(x.other.d.name)) : ''
          ),
        T('Cut one team'),
        () => {
          d.advAll = n - 1;
          rebuildPlayoffs(ev);
          toast(T('{0}: {1} teams go to the playoffs. Playoffs updated.', d.name, n - 1));
          render();
          offerCut(ev);
        },
        false,
        T('Keep as is')
      ),
    60
  );
}
function doBuildPo(ev) {
  if (S.matches.some(m => m.ev === ev.id && m.stage !== 'pool' && played(m))) {
    toast(T('Playoff scores are already entered: rebuild the whole schedule instead.'));
    return;
  }
  rebuildPlayoffs(ev);
  if (ev.started)
    notifyTeams(
      ev.divs.flatMap(d => d.teams),
      'Schedule modified: {0}. Check your new times.',
      [ev.name],
      '#ev-' + ev.id
    );
  toast(T('Playoffs updated · pool matches unchanged'));
  render();
  offerCut(ev);
}
