/* Sideout · js/organizer.js
   The organizer side: create a tournament, categories and capacity, courts and times, pools, playoffs, schedule page.
   Plain scripts loaded in order by index.html: everything declared at the top level is shared by all the files. */
/* ============ Organizer: create in one short form, then manage in 3 phases ============
   Phase 1 · Registration (info, divisions, teams)  →  Phase 2 · Pools & schedule (format, pools, schedule & referees)
   →  Phase 3 · Playoffs (brackets, start, scores, announcements). Every row opens one simple screen. */
const CHEVR =
  '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>';
const CHECK =
  '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg>';
/* 18.56 (Rayan: « what is this even supposed to be? vertical text? »): a long hint beside the − / + became a column one word wide;
   the hint now goes under the label and the stepper, across the whole row. */
const stp = (key, v, label, hint, unit) =>
  `<div class="srow2 stprow"><b class="grow">${label}</b><div class="stp"><button data-act="stp" data-k="${key}` +
  `" data-v="-1" aria-label="−">−</button>` +
  `${typeof v === 'number' ? `<span class="stpbox"><input class="stpin num" type="text" inputmode="numeric" data-stpk="${key}" value="${v}` + `" aria-label="${esc(label)}">${unit ? `<span class="unit">${unit}</span>` : ''}</span>` : `<b class="num">${v}</b>`}` +
  `<button data-act="stp" data-k="${key}" data-v="1" aria-label="+">+</button></div>${explain(hint, 'stph')}` +
  `</div>`;
/* Rayan (18.104): an explanation longer than about a line folds behind « Plus d'infos », like « Avancé » does for settings:
   the page shows the settings, the paragraph opens on demand. A short hint, a state or a warning stays in sight. */
const INFO_LEN = 80;
const moreInfo = (text, cls = '') =>
  `<details class="info ${cls}"><summary>${T('More info')}</summary><span class="hint">${text}</span></details>`;
const explain = (text, cls = '') =>
  !text ? '' : text.replace(/<[^>]*>/g, '').length > INFO_LEN ? moreInfo(text, cls) : `<span class="hint ${cls}">${text}</span>`;
/* Rayan (18.88): every settings card folds; a folded card still shows its main choice in one line, and stays folded on the next visit (ui.shut) */
const foldHead = (key, title, sub = '', cls = '') =>
    `<details class="card fold ${cls}" data-fold="${key}" ${ui.shut[key] ? '' : 'open'}><summary>` +
    `${title}${sub ? `<span class="fsub">${sub}</span>` : ''}</summary><div class="stack">`,
  FOLD_END = '</div></details>'; /* foldHead … FOLD_END: a card built in several steps */
const fold = (key, title, body, sub = '', cls = '') => foldHead(key, title, sub, cls) + body + FOLD_END;
/* 18.131 (Rayan chose option B, « Je préfère B »): inside a category card every group of settings is the same accordion, closed at
   first, its main choice on the right. Opened, the toggle listener (views.js) sets ui.shut[key] to false, so it stays open. Ends with FOLD_END. */
const accHead = (key, title, sub = '') =>
  `<details class="fold acc" data-fold="${key}" ${ui.shut[key] === false ? 'open' : ''}><summary><b>${title}</b>` +
  `${sub ? `<span class="fsub">${sub}</span>` : ''}</summary><div class="stack">`;
/* Rayan (18.88): a choice whose labels are too long for a segmented row is a list of radio cards, like the capacity options */
const pick = (act, opts, cur) =>
  `<div class="stack" style="gap:6px">` +
  `${opts.map(([v, l, h]) => `<button class="rcard ${cur === v ? 'on' : ''}" data-act="${act}" data-v="${v}" aria-pressed="${cur === v}">` + `<span class="rdot"></span><span class="grow"><b>${l}</b>${h ? `<span class="tm2">${h}</span>` : ''}</span>` + `</button>`).join('')}` +
  `</div>`;
const tog = (act, on, label, hint, extra = '') => {
  const long =
    hint &&
    hint.replace(/<[^>]*>/g, '').length > INFO_LEN; /* a summary inside the label would flip the switch: the long one goes under it */
  return (
    `<label class="switch srow2"><span class="grow"><b>${label}</b>` +
    `${hint && !long ? `<span class="hint" style="display:block">${hint}</span>` : ''}</span>` +
    `<input type="checkbox" data-act="${act}" ${extra} ${on ? 'checked' : ''}><span class="sw" aria-hidden="true">` +
    `</span></label>${long ? moreInfo(hint, 'swinfo') : ''}`
  );
};
const orow = (page, title, sub, done) =>
  `<button class="orow" data-act="opage" data-v="${page}"><span class="ok ${done ? 'on' : ''}">` +
  `${done ? CHECK : ''}</span><span class="grow"><b>${title}</b><span class="tm2">${sub}</span></span>${CHEVR}` +
  `</button>`;
function evState(ev) {
  const today = midnight(Date.now());
  if (isFinished(ev)) return ['', T('Finished')];
  if (isLiveEv(ev)) return ['live', T('LIVE')];
  if (lastDay(ev) < today) return ['', T('Finished')];
  if (ev.started) return ['acc', T('Started')];
  if (ev.listed === false) return ['', T('Hidden')];
  return ev.regOpen ? ['good', T('Open')] : ['warn', T('Closed')];
}
function orgRow(e) {
  const st = evState(e),
    n = e.divs.reduce((s, x) => s + x.teams.length, 0),
    max = e.divs.reduce((s, x) => s + x.max, 0),
    types = [...new Set(e.divs.map(x => x.type))]; /* 18.124: one C1 chip per format */
  /* registration open: the pill shows how full it is, like the players' list */
  const pill =
    st[0] === 'good' && e.listed !== false
      ? n >= max
        ? `<span class="spot bad">${T('Full')}</span>`
        : `<span class="spot cap ${max - n <= 2 ? 'warn' : 'good'}" style="--p:` +
          `${Math.round((n / Math.max(1, max)) * 100)}%">${T('{0}/{1} teams', n, max)}</span>`
      : `<span class="spot ${st[0]}">${st[1]}</span>`;
  return (
    `<button class="trow ${lastDay(e) < midnight(Date.now()) ? 'is-past' : ''}" data-act="openConsole" data-ev="` +
    `${e.id}">${timeBlock(e.start, isLiveEv(e) ? 'is-live' : '')}
   <span class="tb"><span class="tn2">` +
    `${esc(e.name)}</span><span class="tm2">` +
    `${chipRow(types.map(esc), 'inl')}${esc(e.city || e.venue || '—')}</span></span>${pill}` +
    `</button>`
  );
}

function vOrganize() {
  if (!orgOn())
    return (
      `<div class="evtop"><button class="back" data-go="me" aria-label="${T('Back')}">${CHEV}</button></div>` +
      `<div class="card empty">${T('Turn on organizer mode in your profile to create and manage tournaments.')}` +
      `</div>`
    );
  const ev = evById(ui.orgEv);
  if (!ev || !isAdmin(ev.org)) return orgListHtml();
  if (SUPER) SUPER_EV.add(ev.id); /* a platform admin opened it as organizer: his changes to it are saved (runsEv) */
  if (ui.op === 'cat') ui.op = 'cats'; /* 18.117: a category's page became « More options » of its card on Category formats */
  const page = ui.op || 'home';
  /* .oscrim: the dimmed page behind the menu open on a phone, a tap on it closes the menu (orgMenu) */
  const wrap = body =>
    `<div class="oshell">${orgSide(ev, page)}<div class="oscrim" data-act="omenu"></div>` +
    `<div class="omain">${body}${redoBar(ev)}</div></div>`;
  const si = PREP.findIndex(x => x[0] === page),
    step = si >= 0 ? T('Step {0} of {1}', PREP[si][3], PREP_SECS) : '';
  if (page !== 'home')
    return wrap(
      `<div class="evtop sub"><button class="back" data-act="oback" aria-label="${T('Back')}">${CHEV}</button>${menuBtn()}` +
        `<span class="muted small ocrumb"><span class="ocr-n">${esc(ev.name)}</span>` +
        `${step ? `<span class="ocr-d"> · </span><span>${step}</span>` : ''}</span></div>` +
        (si >= 0 ? capStrip(ev) : '') +
        (
          {
            info: pInfo,
            cats: pCats,
            courts: pCourts,
            rules: pRules,
            cap: pCap,
            divs: e => pDivs(e),
            teams: e =>
              pageHead(
                T('Teams and waiting list'),
                T(
                  'Late: the team plays and referees only after the time you set. Absent: the team is removed and the schedule is adjusted with as few changes as possible.'
                )
              ) +
              teamsHtml(e) +
              faOrgHtml(e),
            absent: e => pageHead(T('Absences and late arrivals')) + absentHtml(e),
            pools: e => pPools(e),
            schedule: pSchedule,
            playoffs: e => pPlayoffs(e),
            scores: pScores,
            announce: pAnnounce
          }[page] || (() => '')
        )(ev) +
        (si >= 0 ? stepNext(ev, si) : '')
    );
  return wrap(manageHome(ev));
}
/* Rayan, 26 Dec. 2026, on his phone on « Règles de l'horaire »: « in pc we had a sidebar on the left to see everything, how to
   incorporate this here? »; of three prototypes he chose « Bouton Menu + tiroir ». Under 980 px the side menu, the same orgSide (only
   its styles change, index.html), is a drawer over the dimmed page, opened by « Menu » beside « ‹ ». A link tapped in it (onClick),
   the dimmed page, the ✕, Escape and the back gesture (navBack) close it. The keyboard goes into the drawer when it opens, on the
   page shown, and back to « Menu » when it closes. */
const menuBtn = () =>
  `<button class="btn omenu" data-act="omenu" data-v="open" aria-expanded="false" aria-controls="oside">` +
  `${ic('menu', 20)}<span>${T('Menu')}</span></button>`;
function orgMenu(open) {
  if (ui.omenu === open) return;
  ui.omenu = open;
  if (open) navArm();
  else navAfterClose();
  orgMenuShow();
  /* the drawer scrolls to the page shown; the page behind stays where it was when « Menu » gets the focus back */
  (open ? $('.oside [aria-current]') || $('.os-close') : $('.omenu'))?.focus({ preventScroll: !open });
}
/* The page shows what ui.omenu says: vOrganize draws the menu closed, and this sets it open in place, after each redraw (render) and
   at each tap. Not a redraw of its own: at a quarter of a computer's speed one took 0.3 s and more on « Category formats », and the
   drawer must follow the finger. Behind the open drawer the page and the top bar take no tap and no keyboard focus. */
function orgMenuShow() {
  const shell = $('.oshell'),
    open = !!shell && ui.omenu;
  $('.top').inert = open;
  if (!shell) return;
  shell.classList.toggle('menu', open);
  if (open) shell.classList.add('slide'); /* from now on it slides, closing included (index.html) */
  $('.omain').inert = open;
  $('.omenu').setAttribute('aria-expanded', open);
}
/* a phone turned on its side, a window made wider: from 980 px the side menu is in the page again, nothing is left to close by hand */
matchMedia('(min-width:980px)').addEventListener('change', () => {
  orgMenu(false);
  $('.oshell')?.classList.remove('slide');
});
/* 18.108 (Rayan: « les sous-sections en dessous de leur section à gauche »): under the page open in the side menu, a link to each
   section of that page. The sections are read from the page as drawn (its top-level folded cards and its titles), so a section added
   to a page shows up here without a list to keep in step. SUB is the empty box orgSide leaves; orgSubNav fills it after each render. */
const SUB = '<div class="os-sub"></div>';
const orgSecs = () => {
  const main = document.querySelector('.omain');
  if (!main) return [];
  return [...main.querySelectorAll('details.fold, h2')].filter(e => !e.parentElement.closest('details.fold'));
};
/* a card's title is its h2, else the first words of its summary (not the count, button or choice drawn after them) */
const secTitle = e => {
  const h = e.tagName === 'H2' ? e : e.querySelector(':scope > summary h2') || e.querySelector(':scope > summary');
  if (!h) return '';
  const w = document.createTreeWalker(h, NodeFilter.SHOW_TEXT, { acceptNode: n => (n.textContent.trim() ? 1 : 3) });
  return h.tagName === 'H2' ? h.textContent.trim() : (w.nextNode()?.textContent || '').trim();
};
function orgSubNav() {
  const box = document.querySelector('.oside .os-sub');
  if (!box) return;
  const items = orgSecs()
    .map((e, i) => [i, secTitle(e)])
    .filter(x => x[1]);
  /* one section is the page itself: no list */
  box.innerHTML =
    items.length < 2 ? '' : items.map(([i, t]) => `<button class="os-s" data-act="osec" data-i="${i}">${esc(t)}</button>`).join('');
}
/* Side menu: every link has an icon and dark text; section titles have neither, so a title never looks like a link. A section that
   would hold a single link has no title. */
function orgSide(ev, page) {
  const it = (k, i, l, r, cls = '') =>
    `<button class="os-i ${cls} ${page === k ? 'on' : ''}" data-act="opage" data-v="${k}" ` +
    `${page === k ? 'aria-current="page"' : ''}>${ic(i, 18)}<span class="os-l">${l}</span>` +
    `${r ? `<span class="os-r num">${r}</span>` : ''}</button>${page === k ? SUB : ''}`;
  const grp = l => `<div class="os-g">${l}</div>`;
  const total = ev.divs.reduce((n, d) => n + d.teams.length, 0),
    max = ev.divs.reduce((n, d) => n + d.max, 0);
  return (
    `<aside class="oside" id="oside"><button class="os-back" data-act="backFromConsole">${CHEV}<span>${T('My tournaments')}` +
    `</span></button><button class="os-close" data-act="omenu" aria-label="${T('Close')}">${ic('x', 20)}</button>` +
    `<div class="os-ev"><span class="lbl">${T('Organizing')}</span><b>${esc(ev.name)}</b>` +
    `<span class="tm2">${fRange(ev.start, lastDay(ev))}</span></div>
   <nav aria-label="${T('Sections')}">` +
    `${it('home', 'dash', T('Overview'))}
   ` +
    `${grp(T('Preparation'))}${PREP.map(([k, icon, l, sec], i) => {
      /* a section of one page shows as that page, numbered; section 2 is a title over its pages (18.116) */
      const lone = PREP.filter(x => x[3] === sec).length === 1,
        label = lone ? sec + '. ' + T(l) : T(l),
        title = !lone && PREP.findIndex(x => x[3] === sec) === i ? grp(sec + '. ' + T(PREP_SEC2)) : '';
      return (
        title +
        (k === 'cats'
          ? it(k, icon, label, ev.divs.length, lone ? '' : 'in') +
            `<button class="os-i add in2" data-act="addDiv">${ic('plus', 16)}<span class="os-l">${T('Add a category')}</span></button>`
          : it(k, icon, label, k === 'teams' && max ? total + '/' + max : stepState(ev, k) === 'warn' ? '!' : '', lone ? '' : 'in'))
      );
    }).join('')}` +
    `
   ${grp(T('Tournament day'))}${ev.started ? it('scores', 'score', T('Scores')) + it('announce', 'mega', T('Announcements')) : `<span class="os-x">${T('Opens when you start the tournament.')}</span>`}` +
    `</nav>
   <button class="os-i pub" data-go="ev" data-id="${ev.id}"><span class="os-l">${T('Public page')}` +
    ` ↗</span></button></aside>`
  );
}
function orgAllList(all, today) {
  const up = all.filter(e => lastDay(e) >= today),
    past = all.filter(e => lastDay(e) < today),
    on = !!ui.showPastOrg && past.length > 0;
  if (!up.length && !past.length) return `<div class="card empty">${T('No tournaments here.')}</div>`;
  return (
    `<div class="tlist">${pastBlock(past, on, 'showPastOrg', orgRow)}${up.length ? `${on ? `<div class="tdiv up">${T('Upcoming')}</div>` : ''}${up.map(orgRow).join('')}` : ''}` +
    `</div>`
  );
}
function orgListHtml() {
  const f = ui.ofilter || 'all',
    today = midnight(Date.now());
  const all = S.events.filter(e => isAdmin(e.org)).sort((a, b) => a.start - b.start);
  const list = all.filter(e =>
    f === 'all'
      ? lastDay(e) >= today
      : f === 'live'
        ? evState(e)[0] === 'live'
        : f === 'draft'
          ? e.listed === false && lastDay(e) >= today
          : lastDay(e) < today
  );
  return (
    `<div class="evtop"><button class="back" data-go="home" aria-label="${T('Back')}">${CHEV}</button></div><h1>` +
    `${T('My tournaments')}</h1>
   <div class="fchips">` +
    `${[
      ['all', T('All')],
      ['live', T('Live')],
      ['draft', T('Hidden ones')],
      ['past', T('Past')]
    ]
      .map(([k, l]) => `<button class="fchip ${f === k ? 'on' : ''}" data-act="ofilter" data-v="${k}">${l}</button>`)
      .join('')}` +
    `</div>
   ${f === 'all' ? orgAllList(all, today) : list.length ? `<div class="tlist">${list.map(orgRow).join('')}</div>` : `<div class="card empty">${T('No tournaments here.')}</div>`}` +
    `
   <button class="btn primary big" data-act="newEv">+ ${T('New tournament')}</button>
   ` +
    `${
      (S.templates || []).filter(t => myOrgs().some(o => o.id === t.org)).length
        ? `<h2 class="sh">${T('Templates')}</h2><div class="tlist">` +
          `${S.templates
            .filter(t => myOrgs().some(o => o.id === t.org))
            .map(
              t =>
                `<div class="orow" style="cursor:default"><span class="grow"><b>${esc(t.name)}</b><span class="tm2">` +
                `${t.data.divs.map(x => esc(x.name)).join(' · ')}</span></span><button class="btn sm ` +
                `${(S.tplDefault || {})[t.org] === t.id ? 'primary' : 'ghost'}" data-act="tplDefault" data-v="${t.id}" title="` +
                `${T('Start every new tournament from this template')}">` +
                `${(S.tplDefault || {})[t.org] === t.id ? '★ ' + T('Default') : '☆ ' + T('Default')}</button>` +
                `<button class="btn sm primary" data-act="useTpl" data-v="${t.id}">${T('Use')}</button>` +
                `<button class="btn sm ghost danger" data-act="rmTpl" data-v="${t.id}" aria-label="${T('Delete')}">✕</button>` +
                `</div>`
            )
            .join('')}` +
          `</div>`
        : ''
    }`
  );
}
function manageHome(ev) {
  const st = evState(ev),
    total = ev.divs.reduce((n, d) => n + d.teams.length, 0),
    max = ev.divs.reduce((n, d) => n + d.max, 0),
    wait = ev.divs.reduce((n, d) => n + d.wait.length, 0);
  const has = S.matches.some(m => m.ev === ev.id),
    missing = S.matches.filter(m => m.ev === ev.id && noRefM(m)).length;
  const d0 = ev.divs[0],
    pools = ev.divs.map(d => d.pools.length).reduce((a, b) => a + b, 0);
  const paidOf = ev.divs.filter(d => d.price > 0).flatMap(d => d.teams),
    evMs = S.matches.filter(m => m.ev === ev.id),
    lastEnd = evMs.length ? Math.max(...evMs.map(mEnd)) : 0;
  let h =
    `<div class="evtop"><button class="back" data-act="backFromConsole" aria-label="${T('Back')}">${CHEV}</button>${menuBtn()}` +
    `<button class="btn sm" data-go="ev" data-id="${ev.id}">${T('Public page')}</button>` +
    `</div>
   <div class="evhead"><span class="spot ${st[0]}" style="align-self:flex-start">${st[1]}</span><h1>` +
    `${esc(ev.name)}</h1><span class="muted small">${fRange(ev.start, lastDay(ev))} · ` +
    `${esc(ev.venue || T('No venue yet'))}${ev.city && !normTxt(ev.venue).includes(normTxt(ev.city)) ? ', ' + esc(ev.city) : ''}` +
    `</span></div>`;
  h += capStrip(ev); /* 18.68: under the title, the status bar of the other pages */
  h +=
    `<section class="sboard wide"><div><b class="lime num">${total}/${max}</b><span>${T('teams registered')}` +
    `</span></div>${paidOf.length ? `<div><b class="num">${paidOf.filter(t => team(t).paid).length}/${paidOf.length}</b><span>${T('teams paid')}` + `</span></div>` : ''}` +
    `<div><b class="num">${pools || '–'}</b><span>${pools === 1 ? T('pool') : T('pools')}</span></div>` +
    `${has ? `<div><b class="num">${evMs.length}</b><span>${T('matches on {0} courts', ev.courts.length)}</span></div>` + `<div>` + `<b class="num">${fTime(lastEnd)}</b><span>${T('last match ends')}</span></div>` : ''}` +
    `</section>`;
  if (missing)
    h +=
      `<div class="banner bad"><span class="grow">` +
      `${missing === 1 ? T('1 match has no referee.') : T('{0} matches have no referee.', missing)}</span>` +
      `<button class="btn sm primary" data-act="fillRefs">${T('Auto-assign')}</button></div>`;
  if (has) {
    const o = overHours(ev);
    if (o)
      h +=
        `<div class="banner bad"><span class="grow">` +
        `${T('The schedule ends at {0}, after closing time ({1}).', overEnd(o), fTime(o.close))}</span>` +
        `<button class="btn sm" data-act="opage" data-v="schedule">${T('See')}</button></div>`;
  }
  const stepT = (n, t) => `<span class="stepn">${n}</span>${t}`; /* 18.68: the steps of PREP, numbered as in the side menu */
  const done6 = PREP.filter(x => stepState(ev, x[0]) === 'done').length;
  if (!ev.started)
    h +=
      `<div class="stepbar"><span class="grow small"><b>${T('Preparation')}</b> · ` +
      `${T('{0} steps of {1}', done6, PREP.length)}</span><span class="stepmeter"><i style="width:` +
      `${Math.round((done6 / PREP.length) * 100)}%"></i></span></div>`;
  const sect = (title, body, done) =>
    `<section class="phase ${done ? 'done' : ''}"><div class="ph-h"><span class="grow"><b>${title}</b></span>` +
    `${done ? `<span class="spot good">${T('Ready')}</span>` : ''}</div><div class="ph-b">${body}</div></section>`; /* "Tournoi · Terminé" read as a finished tournament (Muse, 18.47) */
  const crow = d => {
    const n = Math.min(mainSeats(d), d.teams.length || d.max),
      np = d.pools.length;
    return (
      `<button class="orow" data-act="ocat" data-d="${d.id}"><span class="ok ${np ? 'on' : ''}">${np ? CHECK : ''}` +
      `</span><span class="grow"><span class="c1top"><b>${esc(d.name)}</b>${chipRow([[teamsOf(ev, d.teams.length, d.max), 'nb']])}</span>` +
      /* 18.124: C1, the count as a badge, the pools and the bracket as chips */
      chipRow([
        np ? (np === 1 ? T('1 pool') : T('{0} pools', np)) : T('Not drawn yet'),
        [d.poMode === 'overall' ? T('Top {0} overall', n) : T('{0} teams to the main bracket', n), 'po']
      ]) +
      `</span>` +
      `${CHEVR}</button>`
    );
  };
  const c0 = dayCfg(ev, 0),
    nPz = (c0.pauses || []).length;
  /* Rayan, 15 Dec. 2026: what an organizer does once the tournament runs, in one place at the top, each with the tool that moves as few
     matches as possible; before the start the one « Rebuild schedule » button is all there is */
  const tool = (act, attr, title, sub) =>
    `<button class="orow tool" data-act="${act}" ${attr}><span class="grow"><b>${title}</b><span class="tm2">` +
    `${sub}</span></span>${CHEVR}</button>`;
  if (has && ev.started && !isFinished(ev))
    h +=
      `<section class="phase"><div class="ph-h"><span class="grow"><b>${T('During the tournament')}</b></span></div>` +
      `<div class="ph-b">
    ` +
      `${tool('opage', 'data-v="teams"', T('A team will not come'), T('Tap « Absent » beside it: the schedule adjusts and moves as few matches as possible.'))}` +
      `
    ${tool('opage', 'data-v="schedule"', T('A team forfeits a match'), T('Open the match in the schedule, then « Forfeit »: the other team wins.'))}` +
      `
    ${ev.divs
      .filter(d => d.teams.length >= 2)
      .map(d =>
        tool(
          'ocat',
          `data-d="${d.id}" data-more="1"`,
          T('Redo the schedule of {0}', esc(d.name)),
          T('After a change to this category: the other categories do not move.')
        )
      )
      .join('')}` +
      `
    ${explain(T('Another setting changed? The « Adjust the schedule » button appears at the bottom: only the matches it touches move.'), 'ph-note')}` +
      `</div></section>`;
  h += `<div class="phases">`;
  const sInfo = sect(
    stepT(1, T('Tournament')),
    [
      orow(
        'info',
        T('Details and registration'),
        `${fDate(ev.start)}${ev.days > 1 ? ' · ' + T('{0} days', ev.days) : ''} · ${esc(ev.venue || T('No venue yet'))}`,
        !!ev.venue
      ),
      `<div class="ph-act">` +
        `${ev.listed === false ? `<button class="btn primary" data-act="openReg">${T('Publish and open registration')}</button>` : ev.autoListed && !ev.regOpen && !ev.started ? `<button class="btn primary" data-act="openReg">${T('Open registration')}</button>` : ev.started ? `<span class="hint">${T('Registration closed when the tournament started.')}</span>` : `<button class="btn" data-act="shareReg" data-ev="${ev.id}">${T('Copy registration link')}</button>` + `<button class="btn" data-act="toggleReg">${ev.regOpen ? T('Close registration') : T('Reopen registration')}` + `</button>`}` +
        `</div>`
    ].join(''),
    ev.listed !== false && !!ev.venue
  );
  /* 18.116: section 2 holds every page that changes the schedule, in the order of the side menu, then the schedule itself */
  const cst = capReady(ev) && capStatus(ev),
    capRow = !capShown(ev)
      ? ''
      : orow(
          'cap',
          T('Capacity'),
          cst && !cst.wait && !cst.none
            ? cst.far
              ? T('Far too many matches for the day')
              : cst.over
                ? T('The final would end at {0}, {1} after closing time', fTime(cst.end), capDur(cst.over))
                : T('Final over at {0}', fTime(cst.end))
            : T('Guaranteed matches, consolation, what fits in the day'),
          stepState(ev, 'cap') === 'done' && !!cst && !cst.wait
        );
  const sPlan = sect(
    stepT(2, T('Schedule and capacity')),
    orow(
      'courts',
      T('Days and courts'),
      chipRow([
        T('{0} courts', c0.courts || ev.courts.length),
        `${fTime(at(dayTs(ev, 0), c0.start))} – ${fTime(at(dayTs(ev, 0), c0.end))}`,
        nPz ? (nPz === 1 ? T('1 pause') : T('{0} pauses', nPz)) : ''
      ]),
      true
    ) +
      orow(
        'cats',
        T('Category formats'),
        ev.divs.length === 1 ? T('1 category') : T('{0} categories', ev.divs.length),
        ev.divs.length > 0
      ) +
      ev.divs.map(crow).join('') +
      `<div class="ph-act"><button class="btn" data-act="addDiv">+ ${T('Add a category')}</button></div>` +
      orow('rules', T('Schedule rules'), chipRow([T('{0} matches in a row max', maxPlay(ev))]), true) +
      capRow +
      `<div class="ph-act"><button class="btn primary" data-act="build" ` +
      `${ev.divs.some(d => d.teams.length >= 2) ? '' : 'disabled'}>` +
      `${has ? T('Rebuild schedule') : T('Generate schedule')}</button>` +
      `<button class="btn" data-act="opage" data-v="schedule" ${has ? '' : 'disabled'}>${T('See the schedule')}` +
      `</button>${has ? `<span class="hint">${T('{0} matches · {1} courts', evMs.length, ev.courts.length)}</span>` : ''}` +
      `${!has && total < 2 ? `<span class="hint">${T('Add teams, or generate test teams in one tap.')}</span>` : ''}</div>`,
    has && !missing && !stale(ev)
  );
  const sTeams = sect(
    stepT(3, T('Teams')),
    orow(
      'teams',
      T('Teams and waiting list'),
      chipRow([
        [teamsOf(ev, total, max), 'nb'],
        wait ? T('{0} waiting', wait) : '',
        paidOf.length ? T('{0}/{1} paid', paidOf.filter(t => team(t).paid).length, paidOf.length) : ''
      ]),
      total >= 2
    ),
    total >= 2
  );
  const sDay = sect(
    T('Tournament day'),
    [
      ...champList(ev).map(
        ([d, t, c]) =>
          `<div class="orow" style="cursor:default"><span class="ok on" style="background:#e0a400;border-color:#e0a400">` +
          `${ic('trophy', 13)}</span><span class="grow"><b>${tl(t)}</b><span class="tm2">` +
          `${c ? T('Consolation champion') : T('Champion')}${ev.divs.length > 1 ? ' · ' + esc(d.name) : ''}</span></span>` +
          `</div>`
      ),
      ...(ev.started
        ? [
            orow(
              'scores',
              T('Scores'),
              T('{0}/{1} played', S.matches.filter(m => m.ev === ev.id && played(m)).length, S.matches.filter(m => m.ev === ev.id).length) +
                (() => {
                  const n = S.matches.filter(m => m.ev === ev.id && m.live && !played(m)).length;
                  return n ? ' · ' + T('{0} live', n) : '';
                })(),
              false
            ),
            orow('announce', T('Announcements'), T('Message every player'), false)
          ]
        : []),
      `<div class="ph-act">` +
        `${isFinished(ev) ? `<span class="hint">${T('The tournament is finished.')}</span><button class="btn" data-act="reopenEv">` + `${T('Reopen the tournament')}</button>` : ev.started ? `<button class="btn primary" data-go="ev" data-id="${ev.id}" data-tabto="live">${T('Live courts')}</button>` + `<button class="btn" data-act="finishEv">${T('End the tournament')}</button>` + `<button class="btn ghost" data-act="unstart">${T('Back to configuration')}</button>` : `<button class="btn primary" data-act="start" ${total >= 2 ? '' : 'disabled'}>${T('Start the tournament')}` + `</button>${explain(T('Creates the pools and playoffs, publishes the schedule and locks rosters. Settings stay editable.'))}`}` +
        `</div>`
    ].join(''),
    ev.started
  );
  h += sInfo + sPlan + sTeams + sDay;
  h += `</div>`;
  h +=
    `<div class="row"><button class="btn" data-act="dupEv">${T('Duplicate this tournament')}</button>` +
    `<button class="btn" data-act="saveTpl">${T('Save as a template')}</button>` +
    `<button class="btn ghost danger rm-ev" data-act="rmEv" data-v="${ev.id}">` +
    `${ic('trash', 15)}${T('Delete the tournament')}</button></div>`;
  return h;
}
/* 18.68 (Rayan chose mockup A with the status bar of B: « en ordre, la capacité devrait être plus tôt »). The organizer prepares a
   tournament in numbered steps, each using the ones before it. [page, icon, title, section].
   18.116 (Rayan, 18 Dec. 2026: « tout ce qui affecterait l'horaire serait dans la même section que l'horaire »): three sections.
   1 Details and registration; 2 Schedule and capacity, every page that changes the schedule, beside the schedule itself; 3 Teams.
   The pages follow each other in this order (« Next step »); the crumb and the side menu count the sections. */
const PREP = [
  ['info', 'info', 'Details and registration', 1],
  ['courts', 'clock', 'Days and courts', 2],
  ['cats', 'cat', 'Category formats', 2],
  ['rules', 'whistle', 'Schedule rules', 2],
  ['cap', 'users', 'Capacity', 2],
  ['schedule', 'cal', 'Schedule', 2],
  ['teams', 'users', 'Teams', 3]
];
const PREP_SECS = 3,
  PREP_SEC2 = 'Schedule and capacity'; /* the title of section 2, the only one holding several pages */
function stepState(ev, k) {
  const has = S.matches.some(m => m.ev === ev.id);
  if (k === 'info') return ev.venue ? 'done' : '';
  if (k === 'courts' || k === 'rules') return 'done';
  if (k === 'cats') return ev.divs.length ? 'done' : '';
  if (k === 'cap') {
    if (!ev.divs.length || !capReady(ev)) return '';
    const s = capStatus(ev);
    return s && s.wait ? '' : s && (s.far || s.over) ? 'warn' : 'done';
  }
  if (k === 'teams') return ev.divs.reduce((n, d) => n + d.teams.length, 0) >= 2 ? 'done' : '';
  return has ? (stale(ev) ? 'warn' : 'done') : '';
}
/* 18.119 (Rayan: « on modifie les catégories et après on montre la capacité »): the preparation goes in order, formats, rules, then
   capacity. 18.135 (Rayan: « je veux que capacité soit dans cet écran »): the next step is always a page, the capacity one included. */
const stepNext = (ev, si) => {
  const n = PREP[si + 1];
  if (!n) return '';
  return `<button class="btn primary stepnext" data-act="opage" data-v="${n[0]}">${T('Next step: {0}', T(n[2]))} ›</button>`;
};
/* The status bar (mockup B): on every page of the preparation, what the day holds now. With a schedule built and up to date, its real
   end; else the trial of the capacity card with the current maximums (capProbe), worked out after the page is drawn, once per change. */
const CAPST = { key: '', val: null, t: 0 };
/* the settings that change what fits (review of 18.68: the name or the venue typed on the Details page started a trial at each key) */
function capStatusKey(ev) {
  if (!capSrc(ev.id) || !ev.divs.length) return '';
  const st = settingsOf(ev);
  ['name', 'venue', 'city', 'online', 'pay', 'etTo', 'surface', 'teamNames'].forEach(k => delete st[k]);
  return ev.id + '|' + JSON.stringify(st) + '|' + ev.divs.map(d => d.gender + ':' + Math.max(d.max, d.teams.length)).join();
} /* the gender sets the net */
function capStatusNow(ev) {
  const key = capStatusKey(ev);
  if (!key) return null;
  if (CAPST.key === key && CAPST.val) return CAPST.val;
  const src = capSrc(ev.id),
    cur = ev.divs.map(d => Math.max(d.max, d.teams.length)),
    d = capProbe(src.mk, cur, true);
  let v;
  if (!d) v = { none: true, cur };
  else if (d.pool > d.room * 1.3) v = { far: true, pool: d.pool, room: Math.floor(d.room), cur };
  else {
    let r = capProbe(src.mk, cur);
    /* issue #8 (Duo, 18.70): with « Whichever ends first », 8 + 8 teams ended at 19:00 while 20 + 20 ended at 18:00, because the
       way chosen for an earlier maximum stayed on the categories. The trial also tries the other way for the categories whose
       pools follow the promise, and keeps the earlier end; takeWay applies it when the organizer generates or opens registration. */
    const way = otherWay(ev);
    if (r && way && !S.matches.some(m => m.ev === ev.id)) {
      const r2 = capProbe(src.mk, cur, false, way);
      /* 18.153: of two ways that end together, the one without a third match in a row (Rayan: « ça ne devrait JAMAIS ARRIVER ») */
      if (r2 && (r2.end < r.end || (r2.end === r.end && r2.thirds < r.thirds))) r = Object.assign(r2, { way });
    }
    v = r ? Object.assign(r, { cur }) : { none: true, cur };
  }
  CAPST.key = key;
  CAPST.val = v;
  return v;
}
function takeWay(ev) {
  const v = capStatusNow(ev);
  if (!v || !v.way || ev.started || S.matches.some(m => m.ev === ev.id)) return;
  const names = ev.divs.filter((d, i) => v.way[i] && d.minMode !== v.way[i]).map(d => d.name);
  if (!names.length) return;
  setWay(ev, v.way);
  CAPST.key = '';
  toast(waySay(names));
}
function capStatus(ev) {
  const key = capStatusKey(ev);
  if (!key) return null;
  if (CAPST.key === key && CAPST.val) return CAPST.val;
  clearTimeout(CAPST.t);
  const go = () => {
    if (capStatusKey(ev) !== key) return;
    if (inField()) {
      CAPST.t = setTimeout(go, 700);
      return;
    } /* never while something is typed or picked: wait until the field is left */
    capStatusNow(ev);
    if (ui.orgEv === ev.id && $('.oshell')) render();
  }; /* render: the strip, the step list and the side menu show it */
  CAPST.t = setTimeout(go, 700); /* after the last change, never while a time is typed */
  return { wait: true };
}
/* Rayan (18.86): the capacity card, its status bar and its row on the overview show in the same states, and the Courts page
   holds the fair-schedule and referee cards in the others */
const capShown = ev => !ev.started && ev.divs.length > 0;
/* 18.129 (Rayan, 19 Dec. 2026: « il ne faut pas faire ce calcul de capacité avant d'avoir confirmé tous les réglages du tournoi »):
   the capacity is worked out and shown (status bar, step mark, overview row) only once the organizer reached it, the last step of
   the settings (ev.capSeen, set by capSeen when its window or its page opens), or once the tournament has a schedule. */
const capReady = ev => !!ev.capSeen || S.matches.some(m => m.ev === ev.id);
/* 18.136 (Rayan: « on ne sait même pas combien d'équipes vont s'inscrire… ne le mets pas avant qu'on ait choisi »): the teams over
   the maximum show once the maximums were chosen (the capacity reached, capReady); before, only the teams already there, if any. */
const teamsOf = (ev, n, max) => (capReady(ev) ? T('{0}/{1} teams', n, max) : n ? T(n === 1 ? '1 team' : '{0} teams', n) : '');
/* The organizer reached the capacity (its window or its page): from now on it is worked out and shown. */
function capSeen(ev) {
  if (!ev || ev.capSeen) return;
  ev.capSeen = true;
  save();
}
/* Before test teams or a schedule: a tournament whose capacity was never reached opens the Capacity page first (its option sets
   maximums that fit the day), so the settings the app proposes give a schedule without a problem. True when it opened. 18.135: the
   page, no longer a window (the click handler keeps the step for « back »). */
function capFirst(ev) {
  if (!capShown(ev) || capReady(ev)) return false;
  capSeen(ev);
  ui.op = 'cap';
  ui.anim = 'page';
  render();
  window.scrollTo(0, 0);
  return true;
}
/* 18.140 (Rayan: « ça ne devrait pas charger en même temps »): on the Capacity page, the strip waits, its room kept, until the
   options below are all found; capDraw then shows it (.capin fades it in). */
const capStripWaits = ev => ui.op === 'cap' && (!ui.cap || ui.cap.key !== ev.id || ui.cap.run);
function capStrip(ev) {
  if (!capShown(ev) || !capReady(ev)) return '';
  const hold = `<div id="capStrip" class="capstrip hold" aria-hidden="true">&nbsp;</div>`;
  if (capStripWaits(ev)) return hold;
  const ms = S.matches.filter(m => m.ev === ev.id),
    built = ms.length && !stale(ev),
    close = at(dayTs(ev, ev.days - 1), dayCfg(ev, ev.days - 1).end);
  const cur = ev.divs.map(d => Math.max(d.max, d.teams.length)),
    who = cur.every(x => x === cur[0])
      ? cur.length === 1
        ? T('{0} teams', cur[0])
        : T('{0} teams per category', cur[0])
      : T(
          '{0} teams',
          cur.reduce((a, x) => a + x, 0)
        );
  let cls = '',
    txt;
  if (built) {
    const end = Math.max(...ms.map(mEnd)),
      o = overHours(ev);
    cls = o ? 'bad' : 'good';
    txt = o
      ? T('The schedule ends at {0}, after closing time ({1}).', overEnd(o), fTime(close))
      : T('Schedule: final over at {0}', fTime(end));
  } else {
    const s = capStatus(ev);
    if (!s || s.none) return '';
    if (s.wait) {
      if (ui.op === 'cap') return hold; /* its own trial is still going: no second loading bar on the Capacity page (18.140) */
      cls = 'wait';
      txt = loading(T('Working out what fits in the day…'));
    } else if (s.far) {
      cls = 'bad';
      txt = T('{0}: far too many matches for the day', who);
    } else if (s.over) {
      cls = 'bad';
      txt = T('{0}: the final would end at {1}, {2} after closing time', who, fTime(s.end), capDur(s.over));
    } else {
      cls = 'good';
      txt = T('{0} · final over at {1}', who, fTime(s.end));
    }
  }
  return (
    `<button id="capStrip" class="capstrip ${cls}" data-act="capFix"><span class="grow">${txt}</span><b>` +
    `${cls === 'bad' ? T('Fix') : T('Capacity')} ›</b></button>`
  );
}
/* The capacity: how many teams fit in the day, with the options that fit. 18.81 put it at the end of the Categories step; 18.116 gives it
   its own page again in section 2, after the rules it tries its options with (Schedule rules). */
/* The ways the promised matches can be given (ev.minWay), as the Rules page offers them and as its folded card sums them up. */
const minWays = ev => [
  ['', T('Whichever ends first')],
  ['po', T('{0} in pools + 1 playoff match', minOf(ev) - 1)],
  ['pool', T('{0} in pools', minOf(ev))]
];
/* The guaranteed matches and how they are given. 18.123 (Rayan: « Ça devrait être dans règle d'horaire »): at the top of the
   Schedule rules, set before the capacity tries its options with them; no longer on the Capacity page nor in its window. */
const capPromise = ev =>
  `${stp('ev:minGames', minOf(ev) || 2, T('Number of matches'), minOf(ev) ? T('Each team plays at least this many matches: its pool matches, plus one playoff match when every team goes to a bracket.') : T('Off: at 2, the pools are not set by a number of guaranteed matches. Raise it to 3 or more to turn it on.'))}` +
  `
      ${
        minOf(ev)
          ? `<span class="lbl">${T('How they are guaranteed')}</span>` +
            `${pick('minWay', minWays(ev), minWayOf(ev))}${(() => {
              /* Duo (18.71): the way picked here looked ignored by a category whose pools were chosen on its own page */ const own =
                ev.divs.filter(ownPools);
              return own.length
                ? `<span class="hint">${T('{0}: pools chosen on the category page, this choice does not apply.', own.map(d => esc(d.name)).join(', '))}` +
                    `</span>`
                : '';
            })()}`
          : ''
      }` +
  `
      ${ev.divs.length > 1 ? `<details><summary class="small">${T('Advanced: another number for one category')}</summary>` + `<div class="stack" style="margin-top:8px">` + `${ev.divs.map(d => stp('div:' + d.id + ':minOwn', minOf(ev, d) || 2, esc(d.name))).join('')}</div></details>` : ''}` +
  '';
/* 18.153 (Rayan, 26 Dec. 2026, on his phone: « Where's the arrow in matchs garantis to collapse and expand? »): the card of the
   guaranteed matches folds like the other cards of the Rules page; folded, it shows the number and the way chosen. */
const promiseFold = ev =>
  fold(
    'rules:min',
    `<span class="sh">${T('Guaranteed matches per team')}</span>`,
    capPromise(ev),
    chipRow(minOf(ev) ? [T('{0} matches guaranteed', minOf(ev)), minWays(ev).find(w => w[0] === minWayOf(ev))[1]] : [T('Off')])
  );
function pCap(ev) {
  if (!capShown(ev))
    return (
      pageHead(T('Capacity')) +
      `<div class="card empty">${ev.started ? T('The tournament has started: the maximums no longer change the schedule.') : T('Add a category first.')}</div>`
    );
  setTimeout(() => {
    if (ui.op === 'cap' && $('#capBox')) capKick(ev.id);
  }, 0); /* keeps .bg: right after creation the maximums still fit the day by themselves (issue #6) */
  const nC = courtsOf(ev),
    c0 = dayCfg(ev, 0);
  const open = ev.regOpen
    ? `<button class="btn" data-act="shareReg" data-ev="${ev.id}">${T('Copy registration link')}</button>`
    : `<button class="btn" data-act="openReg">${T(ev.listed === false ? 'Publish and open registration' : 'Open registration')}</button>`;
  return (
    pageHead(T('Capacity'), T('How many teams fit in the day, with the courts, the times and the categories of this tournament.')) +
    chgBanner(ev) /* 18.135: the change just applied, at the top */ +
    `<div id="capSec" class="stack">` +
    `
    <section class="card stack"><span class="sh">${T('Courts, times and pauses')}` +
    `</span>
      <div class="row"><span class="grow small">${daysSum(ev)}</span>` +
    `<button class="btn ghost sm" data-act="daysModal">${T('Change')}</button></div></section>` +
    `${fold(
      'cap:opts',
      `<span class="sh">${T('Options that fit')}</span>`,
      /* 18.123: the guaranteed matches are set in the Schedule rules; a link back to them */
      `<button class="btn ghost sm" style="align-self:flex-start" data-act="opage" data-v="rules">${T('Guaranteed matches per team')} ›</button>` +
        `<div id="capBox" class="necap">${ui.cap && ui.cap.key === ev.id ? capHtml() : ''}</div>`,
      minOf(ev) ? T('{0} matches guaranteed', minOf(ev)) : ''
    )}` +
    `
    <div class="row" style="gap:8px;flex-wrap:wrap">${open}</div></div>`
  );
}
const pageHead = (title, hint) => `<h1>${title}</h1>${explain(hint, 'headhint')}`;
function pInfo(ev) {
  return (
    pageHead(T('Details and registration')) +
    fold(
      'info',
      `<span class="sh">${T('Tournament')}</span>`,
      `
    <div class="field"><label for="ef-name">${T('Tournament name')}</label>` +
        `<input type="text" id="ef-name" data-evf="name" value="${esc(ev.name)}">` +
        `</div>
    <div class="grid2">
     <div class="field"><label for="ef-date">${T('First day')}</label>` +
        `<input type="date" id="ef-date" data-evf="date" min="${dIn(Date.now())}" value="${dIn(ev.start)}">` +
        `</div>
     <div class="field"><label for="ef-mail">${T('Contact email')}</label>` +
        `<input type="email" id="ef-mail" data-orgmail="${ev.org}" value="` +
        `${esc(S.orgs.find(o => o.id === ev.org)?.email || '')}" placeholder="` +
        `${esc(S.users[S.orgs.find(o => o.id === ev.org)?.admins?.[0]]?.email || 'info@club.ca')}"><span class="hint">` +
        `${T('Shown to players who tap the organizer’s name.')}</span></div>
     <div class="field">` +
        `<label for="ef-names">${T('Team names')}</label><select id="ef-names" data-evf="teamNames">` +
        `${optsOf(
          [
            ['name', T('Teams choose a name')],
            ['surnames', T('Players’ last names')]
          ],
          ev.teamNames || 'name'
        )}` +
        `</select></div>
     <div class="field"><label for="ef-reg">${T('Registration closes')}</label>` +
        `<input type="date" id="ef-reg" data-evf="regEnd" value="${dIn(ev.regEnd)}"></div>
     <div class="field" style="grid-column:1/-1">` /* 18.120 (Rayan): the full width, so the address suggestions can be read */ +
        `<label for="ef-venue">${T('Venue')}</label>` +
        `<input type="text" id="ef-venue" data-evf="venue" data-addr="ev" autocomplete="off" value="${esc(ev.venue)}` +
        `" placeholder="${T('Venue name or address')}"><div class="sugg" id="sg-ef-venue" hidden></div>` +
        `${ev.address ? `<span class="hint">${esc(ev.address)}</span>` : ''}</div>
    </div>
    ` +
        `${stp('ev:days', ev.days, T('Number of days'))}
    <div class="field"><label for="ef-pay">${T('Payment')}` +
        `</label><select id="ef-pay" data-evf="pay"><option value="etransfer" ` +
        `${payMode(ev) === 'etransfer' ? 'selected' : ''}>${T('Interac e-Transfer')}</option><option value="paypal" ` +
        `${payMode(ev) === 'paypal' ? 'selected' : ''}>${T('Online (your PayPal)')}</option><option value="door" ` +
        `${payMode(ev) === 'door' ? 'selected' : ''}>${T('At the door (Interac, cash)')}</option></select></div>
    ` +
        `${payMode(ev) === 'etransfer' ? `<div class="field"><label for="ef-et">${T('Email or phone number for the e-transfer')}</label>` + `<input type="text" id="ef-et" data-evf="etTo" value="${esc(ev.etTo || '')}` + `" placeholder="nom@exemple.com · 514 555-0123" autocomplete="off" inputmode="email" maxlength="120">` + `${(me() || {}).email && (ev.etTo || '').trim().toLowerCase() !== me().email.toLowerCase() ? `<button class="btn ghost sm" style="align-self:flex-start" data-act="etMine">` + `${T('Use my account email ({0})', esc(me().email))}</button>` : ''}${ev.etBad ? `<span class="hint" style="color:var(--bad)">${T('Enter an email address or a 10-digit phone number.')}` + `</span>` : `<span class="hint">${T('Teams see it when they register, with the amount to send.')}</span>`}` + `</div>` : ''}` +
        `
    ${tog('listedTog', ev.listed === false, T('Hide the tournament on the public page'), ev.listed === false ? T('Teams no longer find it on the first page of Sideout.') : T('Teams find your tournament on the first page of Sideout.'))}`,
      esc(ev.name)
    ) +
    `
   <div class="stack" style="gap:6px"><span class="sh">${T('How teams see it')}</span><div class="tlist">${tRow(ev, false)}</div></div>
   <button class="btn danger ghost" data-act="rmEv" data-v="${ev.id}">${ic('trash', 15)}${T('Delete the tournament')}</button>`
  );
}
/* the net height and the registration rules of a category (pDivs, and « Advanced » of its card on Category formats) */
const catNet = d =>
  stp('div:' + d.id + ':net', netCm(d), T('Net height (for the schedule)'), T('Used only to place matches on courts.'), 'cm');
const catReg = d =>
  `<label class="switch"><span class="grow"><b>${T('Require a minimum number of players to register')}</b>` +
  `<span class="hint" style="display:block">` +
  (d.minReq
    ? T('On: a team needs at least {0} players to register.', d.min)
    : T('Off: a team can register with a single player and add the others later.')) +
  `</span></span><input type="checkbox" data-act="divMinReq" data-d="${d.id}" ${d.minReq ? 'checked' : ''}><span class="sw" aria-hidden="true"></span></label>` +
  (d.minReq ? stp('div:' + d.id + ':min', d.min, T('Minimum players per team')) : '');
/* 18.131: the fee is apart, always in sight under Max teams in a category card (the money comes before the details) */
const catFee = d => stp('div:' + d.id + ':price', d.price, T('Fee per team'), T('0 = free'), '$');
function pDivs(ev) {
  return (
    pageHead(T('Divisions'), T('A division is a category with its own teams, pools and playoffs.')) +
    ev.divs
      .map(d => {
        const body =
          `
    <div class="sec-h"><label class="tedit"><input type="text" class="tinput" id="df-n-${d.id}" data-divf="` +
          `${d.id}:name" value="${esc(d.name)}" aria-label="${T('Name')}">${ic('pencil', 18)}</label>` +
          `${d.teams.length || d.wait.length ? '' : `<button class="btn ghost sm danger" data-act="rmDiv" data-d="${d.id}">${T('Remove')}</button>`}` +
          `</div>
    <span class="lbl">${T('Format')}</span><div class="seg">` +
          `${TYPES.map(x => `<button data-act="divSet" data-d="${d.id}" data-f="type" data-v="${x}" aria-pressed="${d.type === x}">${x}` + `</button>`).join('')}` +
          `</div>
    <span class="lbl">${T('Gender')}</span><div class="seg">` +
          `${GENDERS.map(x => `<button data-act="divSet" data-d="${d.id}" data-f="gender" data-v="${x}" aria-pressed="${d.gender === x}">` + `${T(x)}</button>`).join('')}` +
          `</div>
    <div class="field"><label for="df-lv-${d.id}">${T('Level')}</label><select id="df-lv-${d.id}` +
          `" data-divf="${d.id}:level">${optsOf(
            LEVELS.map(x => [x, T(x)]),
            d.level
          )}</select>` +
          `</div>
    ` +
          catNet(d) +
          (capReady(ev) ? stp('div:' + d.id + ':max', d.max, T('Max teams')) : '') /* 18.136: once the capacity chose it */ +
          catFee(d) +
          catReg(d);
        return `<section class="card stack">${body}</section>`;
      })
      .join('') +
    `<button class="btn" data-act="addDiv">+ ${T('Add a division')}</button>`
  );
}
/* The match format editors (rows per phase and their window) live in formats.js since 18.115. */
const ideaText = (c, G) => {
  const gs = [
    ...new Set(
      c.map(([, s]) => {
        const sp = specFor(s, G);
        return sp.games || (sp.cross ? s / 2 : s - 1);
      })
    )
  ].sort((a, b) => a - b);
  return (
    c
      .map(([k, s]) => {
        const sp = specFor(s, G);
        return (
          (k === 1 ? T('1 pool of {0}', s) : T('{0} pools of {1}', k, s)) +
          (sp.cross ? ' ' + (k === 1 ? T('crossed') : T('crossed (pl)')) : '')
        );
      })
      .join(' + ') +
    ' · ' +
    T('{0} games', gs.join('–'))
  );
};
function pPools(ev, only) {
  let h = only
    ? ''
    : pageHead(
        T('Pools'),
        T('Choose the pool formats that add up to your teams. Each pool has its own type and number of games. Drag a team (⠿) to move it.')
      );
  ev.divs
    .filter(d => !only || d.id === only)
    .forEach(d => {
      if (d.teams.length >= 2 && !poolsMatch(d)) makePools(d);
      const n = d.teams.length,
        plan = d.plan && d.plan.length ? d.plan : d.pools.map(p => ({ size: p.teams.length, cross: false, games: d.gamesPer || 0 }));
      const tot = plan.reduce((a, x) => a + (+x.size || 0), 0),
        cur = plan.map(x => x.size).join(',');
      const sizes = d.pools.length ? T('Pools of {0}', d.pools.map(p => p.teams.length).join('-')) : '';
      h += only
        ? accHead('pl:' + d.id, T('Pools'), sizes || T('After registration')) /* 18.131: an accordion of its category card */
        : foldHead(
            'pl:' + d.id,
            `<div class="sec-h"><h2>${esc(d.name)}</h2>${chip(T('{0} teams', n), 'nb')}</div>`,
            chipRow([esc(shortFmt(d.fmt)), sizes])
          );
      /* 18.55 (Rayan: « I want pool play to be games of 21 points, I can't change it »). The format of the pool matches was hidden until a
       category had 2 teams, so it could not be set before registration: it now comes first, teams or not. */
      if (!only)
        h +=
          `<div class="stack" style="gap:2px"><span class="sh">${T('Pool match format')}</span>${fmtRows(ev, d, 'pool')}` +
          `<span class="hint">${T('For every pool. Change one pool below if needed.')}</span></div>`; /* in a category card, its rows are at the top */
      if (n < 2) {
        h += `<div class="empty">${T('Add at least 2 teams to draw pools.')}</div>${FOLD_END}`;
        return;
      }
      const pk = x =>
        x.size +
        (x.cross ? 'x' : '') +
        ':' +
        (x.games && x.games !== (x.cross ? x.size / 2 : x.size - 1) ? x.games : 0); /* a full round robin counts as 0 either way */
      const gu = guarantee(d),
        curKey = plan.map(pk).join(',');
      const chips = (G, mode) =>
        planIdeas(n, G)
          .slice(0, 3)
          .map(c => {
            const specs = c.flatMap(([k, s]) => Array(k).fill(specFor(s, G))),
              key = specs.map(x => x.size + (x.cross ? 'x' : '') + ':' + (x.games || 0)).join(','),
              on = specs.map(pk).join(',') === curKey;
            return (
              `<button class="btn sm ${on ? ((d.minMode || 'pool') === mode ? 'primary' : 'curplan') : ''}" aria-pressed="` +
              `${on}" data-act="planSet" data-d="${d.id}" data-mode="${mode}" data-v="${key}">` +
              `${ideaText(c, G)}${mode === 'po' ? ' ' + T('+ 1 playoff') : ''}</button>`
            );
          })
          .join('');
      const M = minOf(ev, d) || 4,
        way = d.minMode === 'po' ? ['po', 'pool'] : ['pool', 'po'],
        ideas = way.map(w => chips(w === 'po' ? M - 1 : M, w)).join('');
      h +=
        `
     <span class="lbl">${T('Pool format')}</span>
     ` +
        `${ideas ? `${explain(T('Set by the guaranteed matches of the Capacity card. Pick another format here only if this category needs it.'))}` + `<div class="row" style="gap:6px;flex-wrap:wrap">${ideas}</div>` : ''}` +
        `
     <div class="plist">` +
        `${plan
          .map((x, i) => {
            const sz = +x.size || 0,
              other = x.cross ? halves(Array(sz).fill(0))[1].length : sz - 1,
              maxG = Math.max(1, other);
            return (
              `<div class="prow"><span class="chip acc">${T('Pool {0}', LET[i])}</span>
        <div class="stp">` +
              `<button data-act="planSize" data-d="${d.id}" data-i="${i}" data-v="-1" aria-label="${T('One team fewer')}` +
              `">−</button><span class="num pval">${sz}</span><button data-act="planSize" data-d="${d.id}" data-i="${i}` +
              `" data-v="1" aria-label="${T('One team more')}">+</button></div>
        <div class="seg">` +
              `<button data-act="planType" data-d="${d.id}" data-i="${i}" data-v="0" aria-pressed="${!x.cross && !x.swiss}">` +
              `${T('Normal')}</button><button data-act="planType" data-d="${d.id}" data-i="${i}" data-v="1" aria-pressed="` +
              `${!!x.cross}">${T('Cross pool')}</button><button data-act="planType" data-d="${d.id}" data-i="${i}` +
              `" data-v="2" aria-pressed="${!!x.swiss}">${T('Swiss')}</button></div>
        ` +
              `${plan.length > 1 ? `<button class="btn ghost sm prm" data-act="planRm" data-d="${d.id}" data-i="${i}" aria-label="` + `${T('Remove this pool')}">✕</button>` : ''}` +
              `<span class="pbreak"></span>
        <select data-planfmt="${d.id}:${i}" aria-label="${T('Match format')}">` +
              `${optsOf([['', T('General format')], ...PRESETS.filter(k => k !== d.fmt).map(k => [k, shortFmt(k)])], x.fmt && x.fmt !== d.fmt ? x.fmt : '')}` +
              `</select>
        ${
          x.swiss
            ? `<select data-planrounds="${d.id}:${i}" aria-label="${T('Rounds')}">${optsOf(
                Array.from({ length: Math.max(1, Math.min(8, sz - 1)) }, (_, k) => [
                  k + 1,
                  k === 0 ? T('1 round') : T('{0} rounds', k + 1)
                ]),
                Math.min(+x.rounds || 4, Math.max(1, sz - 1))
              )}</select>`
            : ''
        }` +
              `
        <select data-planf="${d.id}:${i}" aria-label="${T('Games per team')}" ${x.swiss ? 'hidden' : ''}>` +
              `${optsOf([[0, x.cross ? T('All of the other half ({0} games)', [7, 9].includes(sz) ? 4 : maxG) : T('Everyone ({0} games)', maxG)], ...Array.from({ length: Math.max(0, maxG - 1) }, (_, k) => [k + 1, k === 0 ? T('1 game') : T('{0} games', k + 1)]).filter(o => !(x.cross && [7, 9].includes(sz) && o[0] === 4)), ...(x.cross && sz === 6 ? [[4, T('{0} games', 4)]] : [])], x.games && x.games !== maxG ? x.games : 0)}` +
              `</select>
        ${(() => {
          const auto = scaleLen(catLen(ev, d), d.fmt, x.fmt || d.fmt),
            k = 'plen:' + d.id + ':' + i,
            open = x.startAt || (ui.pstart || {})[d.id + ':' + i];
          /* 18.60 (Rayan, video: « pourquoi le bouton est aussi bizarre »): the length was a bare number box that jumped while typing and the
             start an empty time box. The length is now the same − / + as everywhere (5 min steps, typing still works); the start is a button
             until it is used, then a time with ✕ to go back to the category's start. */
          return (
            `<span class="pstart"><span>${T('Length')}</span><span class="stp"><button data-act="stp" data-k="${k}` +
            `" data-v="-1" aria-label="−">−</button><span class="stpbox">` +
            `<input class="stpin num" type="text" inputmode="numeric" data-stpk="${k}" value="${x.len || auto}` +
            `" aria-label="${T('Pool {0}', LET[i])} · ${T('Length of a match')}"><span class="unit">min</span></span>` +
            `<button data-act="stp" data-k="${k}" data-v="1" aria-label="+">+</button></span></span>
          ` +
            `${open ? `<span class="pstart"><span>${T('Starts at')}</span><input type="time" data-planstart="${d.id}:${i}" value="` + `${x.startAt || ''}" aria-label="${T('Pool {0}', LET[i])} · ${T('Starts at')}">` + `<button class="btn ghost sm" data-act="pstartOff" data-d="${d.id}" data-i="${i}" aria-label="${T('Remove')}` + `">✕</button></span>` : `<button class="btn ghost sm" data-act="pstartOn" data-d="${d.id}" data-i="${i}">${T('+ Start time')}` + `</button>`}`
          );
        })()}` +
              `</div>`
            );
          })
          .join('')}` +
        `</div>
     <div class="row between"><button class="btn sm" data-act="planAdd" data-d="${d.id}">+ ` +
        `${T('Add a pool')}</button><span class="small ${tot === n ? 'good' : 'bad'}" style="font-weight:600">` +
        `${tot === n ? '✓ ' + T('{0} / {1} teams', tot, n) + (gu && isFinite(gu.low) ? ' · ' + (gu.everyoneInPlayoffs ? T('at least {0} games per team ({1} in pools + 1 playoff game, since every team goes to a bracket)', gu.low, gu.low - 1) : T('at least {0} games per team', gu.low)) : '') : tot < n ? T('{0} / {1} teams · {2} without a pool', tot, n, n - tot) : T('{0} / {1} teams · {2} spots too many', tot, n, tot - n)}` +
        `</span></div>
     ${(() => {
       const ps = d.pools.filter(p => p.teams.length);
       if (ps.length < 2) return '';
       const big = ps.reduce((x, p) => (p.teams.length > x.teams.length ? p : x)),
         small = ps.reduce((x, p) => (p.teams.length < x.teams.length ? p : x));
       return big.teams.length - small.teams.length >= 2
         ? `<div class="banner warn"><span class="grow small">` +
             `${T('Unbalanced pools: pool {0} has {1} teams, pool {2} has {3}. Teams will not play the same number of matches.', big.id, big.teams.length, small.id, small.teams.length)}` +
             `</span></div>`
         : '';
     })()}` +
        `
     <div class="stack" style="gap:8px">
      <button class="rcard ${d.drawMode !== 'random' ? 'on' : ''}` +
        `" data-act="draw" data-d="${d.id}" data-v="snake"><span class="rdot"></span><span class="grow"><b>` +
        `${T('Snake draft')}</b><span class="tm2">` +
        `${T('Zig-zag in the seeding order of the teams list (1→A, 2→B, 3→B, 4→A…) so every pool gets equal strength')}` +
        `</span></span></button>
      <button class="rcard ${d.drawMode === 'random' ? 'on' : ''}` +
        `" data-act="draw" data-d="${d.id}" data-v="random"><span class="rdot"></span><span class="grow"><b>` +
        `${T('Random draw')}</b><span class="tm2">${T('Teams are placed in pools at random')}</span></span>` +
        `</button>
     </div>
     ` +
        `${
          d.pools.length
            ? `<div class="pools">${d.pools
                .map((p, pi) => {
                  const sp = poolSpec(d, p),
                    ms = poolMatches(d, p),
                    pos = t => p.teams.indexOf(t) + 1,
                    cnt = {};
                  ms.forEach(([a, b]) => {
                    cnt[a] = (cnt[a] || 0) + 1;
                    cnt[b] = (cnt[b] || 0) + 1;
                  });
                  const g = [...new Set(p.teams.map(t => cnt[t] || 0))].sort((a, b) => a - b);
                  return (
                    `<div class="pool" data-pool="${p.id}" data-div="${d.id}"><div class="row between"><span class="chip acc">` +
                    `${T('Pool {0}', p.id)}${sp.cross ? ' · ' + T('Cross pool') : ''}${sp.swiss ? ' · ' + T('Swiss') : ''}</span>` +
                    `<span class="muted small">${T('{0} teams', p.teams.length)} · ` +
                    `${g.length === 1 ? (g[0] === 1 ? T('1 game each') : T('{0} games each', g[0])) : T('{0} games each', g.join('–'))}` +
                    `</span></div>
       ` +
                    `${p.teams.map(t => `<div class="pteam"><button class="pgrip" data-pgrip="${t}" data-div="${d.id}" aria-label="` + (`${T('Move to another pool')}" title="${T('Move to another pool')}">⠿</button><span class="num muted">` + `${pos(t)}`) + `</span><span class="grow">${tl(t)}</span>` + `${sp.cross ? `<span class="chip">${halves(p.teams)[0].includes(t) ? '1' : '2'}</span>` : ''}</div>`).join('')}` +
                    `
       ${sp.swiss ? `<div class="banner"><span class="grow small">` + `${T('Swiss: {0} rounds. Round 1 by seed (1 vs {1}…), then teams with the same record play each other, never twice the same team. The best match of each round goes to the lowest court.', swissRounds(d, p), Math.floor(p.teams.length / 2) + 1)}${p.teams.length % 2 ? ' ' + T('Odd number of teams: one team rests each round.') : ''}${Math.max(...ev.dayCfg.map(c => c.courts)) >= Math.floor(p.teams.length / 2) ? `<br><b>${T('With {0} courts, every team of this pool plays at the same time each round: no team of the pool can referee. With fewer courts the teams referee each other.', Math.max(...ev.dayCfg.map(c => c.courts)))}` + `</b>` : ''}` + `</span></div>` : ''}` +
                    `
       <details class="seqbox" ${sp.swiss ? 'hidden' : ''} data-seqbox="${d.id}:${pi}" ` +
                    `${(ui.seqOpen || {})[d.id + ':' + pi] ? 'open' : ''}><summary>` +
                    `${T('Match sequence ({0})', ms.length)}${sp.seq ? ' · ' + T('custom') : ''}` +
                    `</summary>
        <div class="seqlist" data-seqlist="${d.id}:${pi}">` +
                    `${ms
                      .map(
                        ([a, b], k) =>
                          `<div class="seqrow" data-k="${k}"><button class="sgrip" data-sgrip="${d.id}:${pi}:${k}" aria-label="` +
                          `${T('Drag to reorder')}" title="${T('Drag to reorder')}">⠿</button><span class="num muted sk">${k + 1}` +
                          `</span>
          <select data-seqf="${d.id}:${pi}:${k}:0" aria-label="${T('Team')}">` +
                          `${p.teams.map((t, x) => `<option value="${x + 1}" ${x + 1 === pos(a) ? 'selected' : ''}>${x + 1} · ${esc(tName(t))}</option>`).join('')}` +
                          `</select><span class="muted">${T('vs')}</span>
          <select data-seqf="${d.id}:${pi}:${k}:1" aria-label="` +
                          `${T('Team')}">${p.teams.map((t, x) => `<option value="${x + 1}" ${x + 1 === pos(b) ? 'selected' : ''}>${x + 1} · ${esc(tName(t))}</option>`).join('')}` +
                          (`</select>
          ` +
                            `${k ? `<button class="btn ghost sm" data-act="seqTop" data-d="${d.id}" data-i="${pi}" data-k="${k}" aria-label="` + `${T('Play this match first')}" title="${T('Play this match first')}">↑ 1</button>` : `<span class="seqsp"></span>`}`) +
                          `
          <button class="btn ghost sm" data-act="seqRm" data-d="${d.id}" data-i="${pi}" data-k="${k}` +
                          `" aria-label="${T('Remove')}">✕</button></div>`
                      )
                      .join('')}` +
                    `</div>
        ${sp.seq ? seqWarn(d, p, ms, ev) : ''}` +
                    `
        <button class="btn sm" data-act="seqAdd" data-d="${d.id}" data-i="${pi}">+ ${T('Add a match')}` +
                    `</button>
        ${sp.seq ? `<button class="btn ghost sm" data-act="seqReset" data-d="${d.id}" data-i="${pi}">` + `${T('Back to the automatic sequence')}</button>` : `${explain(T('Generated automatically. Drag (⠿) to change the order, change any match in its boxes: the schedule follows this order.'))}`}` +
                    `
       </details></div>`
                  );
                })
                .join('')}` +
              `</div>
       <button class="btn sm" data-act="redraw" data-d="${d.id}">${T('Draw again')}</button>`
            : ''
        }` +
        `
    ${FOLD_END}`;
    });
  return h;
}
/* 18.19: courts, times, pauses, rest and referees have their own page (« Courts, times and pauses »); a category's start time and preferred courts are on the category page. (Before: all in Configuration, as Chris had asked.) */
/* 18.124: as C1 chips */
const daysSum = ev =>
  chipRow([
    T('{0} courts', courtsOf(ev)),
    T('{0} min per match', slotMin(ev)),
    fTime(at(dayTs(ev, 0), dayCfg(ev, 0).start)) + ' – ' + fTime(at(dayTs(ev, 0), dayCfg(ev, 0).end))
  ]);
function schedSettings(ev) {
  return fold('days', `<span class="sh">${T('Days, courts and times')}</span>`, daysBody(ev), daysSum(ev));
}
/* Rayan (18.90): « Change » in the capacity card opens these settings in a window, so the capacity stays in view behind it */
function daysModal() {
  const ev = evById(ui.orgEv);
  if (ev) modal(`${head(T('Days, courts and times'))}<div id="daysm" class="stack">${daysBody(ev)}</div>`);
}
function daysBody(ev) {
  return (
    /* 18.115 (Rayan: « la durée des matchs de poule devrait être dans les réglages de poule »): the lengths of a match moved to the
       format window of each phase (formats.js); ev.slot stays the step of the grid and the length a category follows by default */
    `${ev.dayCfg
      .map(
        (c, i) =>
          `<div class="daycfg"><div class="dl"><b>${T('Day {0}', i + 1)}</b><div class="muted small">` +
          `${fDate(dayTs(ev, i))}</div></div>
      ` +
          `${
            c.byCourt
              ? `<div class="field cwsum"><label>${T('Hours')}</label><span class="num">${fTime(at(dayTs(ev, i), c.start))} – ` +
                `${fTime(at(dayTs(ev, i), c.end))}</span></div>`
              : `<div class="field"><label for="dc-s-${i}">${T('Start')}</label><input type="time" id="dc-s-${i}" data-dayf="` +
                `${i}:start" value="${c.start}"></div>
      <div class="field"><label for="dc-e-${i}">${T('End')}</label>` +
                `<input type="time" id="dc-e-${i}" data-dayf="${i}:end" value="${c.end}"></div>`
          }` +
          `
      <div class="field"><label>${T('Courts')}</label><div class="stp"><button data-act="stp" data-k="day:` +
          `${i}:courts" data-v="-1">−</button><input class="stpin num" type="text" inputmode="numeric" data-stpk="day:` +
          `${i}:courts" value="${c.courts}" aria-label="${T('Courts')}"><button data-act="stp" data-k="day:${i}` +
          `:courts" data-v="1">+</button></div></div></div>
      ` +
          `${tog('byCourtTog', !!c.byCourt, T('Different hours for each court'), c.byCourt ? T('Each court is only used during its own hours.') : T('Advanced. For gyms where courts open or close at different times.'), `data-day="${i}"`)}` +
          `
      ${c.byCourt ? `<div class="cwlist">` + `${c.byCourt.map((w, k) => `<div class="cwrow"><b>${esc(cName(courtName(k)))}</b><input type="time" id="cw-${i}-${k}-s" data-cwf="${i}:` + `${k}:start" value="${w.start}" aria-label="${esc(cName(courtName(k)))} · ${T('Start')}"><span class="muted">` + (`${T('to')}</span><input type="time" id="cw-${i}-${k}-e" data-cwf="${i}:${k}:end" value="${w.end}` + `" aria-label="`) + `${esc(cName(courtName(k)))} · ${T('End')}"></div>`).join('')}` + `</div>` : ''}` +
          `
      <div class="pzlist">` +
          `${(c.pauses || []).map((p, k) => `<div class="pzrow"><b>${T('Pause')}</b><input type="time" id="pz-${i}-${k}-s" data-pzf="${i}:${k}` + `:start" value="${p.start}" aria-label="${T('Pause')} · ${T('Start')}"><span class="muted">${T('to')}</span>` + (`<input type="time" id="pz-${i}-${k}-e" data-pzf="${i}:${k}:end" value="${p.end}" aria-label="${T('Pause')}` + ` · `) + `${T('End')}"><input type="text" id="pz-${i}-${k}-l" data-pzf="${i}:${k}:label" value="${esc(p.label || '')}` + `" maxlength="30" placeholder="${T('Name (optional)')}" aria-label="${T('Name (optional)')}">` + `<button class="btn ghost sm danger" data-act="pzDel" data-day="${i}" data-k="${k}">${T('Remove')}</button>` + `</div>`).join('')}` +
          `
      <div class="row" style="gap:10px"><button class="btn sm" data-act="pzAdd" data-day="${i}">+ ` +
          `${T('Add a pause')}</button>` +
          `${(c.pauses || []).length ? '' : `<span class="hint">${T('Lunch, a ceremony: no match on any court during a pause.')}</span>`}` +
          `</div></div>`
      )
      .join('')}` + '' /* the day of the playoffs moved to Schedule rules (18.116, pRules) */
  );
}
/* Rayan (18.86): the capacity tries its options with the fair-schedule and referee settings; since 18.116 they have their own page,
   Schedule rules (pRules), just before Capacity */
/* « Matchs sans arbitre permis » (Rayan, 17 Dec. 2026): the three choices of rules.noRefOk (noRefMax, js/sched/contract.js) */
const noRefOpts = () => [
  ['', T('None when possible'), T('Every match gets a referee when the free teams allow it.')],
  ['few', T('A few (up to {0})', NOREF_FEW), T('Up to {0} pool matches without a referee, to end earlier.', NOREF_FEW)],
  ['any', T('As many as needed'), T('The day ends as early as it can; some matches have no referee.')]
];
/* 18.153 (Rayan, 26 Dec. 2026: « Ajoute une option d'autoriser 3 matchs de suite, mais ça ne devrait JAMAIS ARRIVER »). The box is
   the setting rules.maxPlay itself (unchecked 2, checked 3: the click, row3 in click-org.js); it replaced the stepper « Max matches
   in a row ». A tournament that holds another number shows checked from 3 up and keeps its number until the box is clicked. */
const row3Tog = ev => {
  const on = thirdsAllowed(ev);
  const off = T('Off: a team never plays 3 matches in a row. After 2, it rests for one whole match.');
  const more = on ? maxPlay(ev) : ALLOWED_IN_ROW;
  const says = T('On: a team may play {0} matches in a row, only when the day would otherwise end after closing time.', more);
  return tog('row3', on, T('Allow 3 matches in a row'), off + ' ' + says);
};
function ruleCards(ev) {
  const R = ev.rules,
    /* 18.132 (Rayan: « Faut mettre ça par défaut et en premier »): « Each team takes 2 courts » first, and on in a new tournament */
    pair = [
      [
        1,
        T('Each team takes 2 courts'),
        T('One referee team covers 2 neighbouring courts of its category at once, so the other teams get a break.')
      ],
      [
        0,
        T('At most 2 matches, when teams run short'),
        T('Each match gets its own referee team; a team covers 2 courts only when there are not enough free teams.')
      ]
    ];
  return (
    fold(
      'rules:fair',
      `<span class="sh">${T('Fair schedule')}</span>`,
      `
    ${row3Tog(ev)}
    ${tog('allStart', allStart(ev), T('Every category starts at opening'), T('Off: a category with a short bracket may start later, so that every category ends its day about together.'))}`,
      chipRow([T('{0} matches in a row max', maxPlay(ev)), allStart(ev) && T('Every category starts at opening')])
    ) +
    fold(
      'rules:ref',
      `<span class="sh">${T('Referees')}</span>`,
      `
    ${refAdvice(ev)}
    <span class="lbl">${T('Referee teams')}</span>` +
        `${pick('refPair', pair, refPair(ev) ? 1 : 0)}
    ` +
        `${tog('refOther', refWide(ev), T('Referees from another pool'), T('A pool can play one more match at once, refereed by a free team of another pool or category. It fills a court only when such a team is free. Off: each pool referees itself.'))}` +
        `
    ${stp('rules:refCourts', refCap(ev), T('Courts one referee team covers at once'))}
    <span class="lbl">${T('Matches without a referee allowed')}</span>${pick('noRefOk', noRefOpts(), R.noRefOk || '')}
    ` +
        `${tog('refPrefTog', R.refPreferBreak, T('Give referee duty to teams with 2 breaks in a row'))}`,
      pair.find(o => o[0] === (refPair(ev) ? 1 : 0))[1]
    )
  );
}
/* Chris: when the rules cannot all hold at once, say which choice was made and what the other option costs, with a button to take it */
/* the background search for a later start found something (or finished): refresh the card in place, without a full render */
const delayRefresh = ev => () => {
  const el = document.getElementById('choices');
  if (el && evById(ui.orgEv) === ev) {
    const h = choicesCard(ev);
    if (h) el.outerHTML = h;
    else el.remove();
  }
  save();
};
/* « Choix faits pour cet horaire » as cards side by side (18.150, model A2 of the mockups, Rayan: « A2 est le mieux »): a card per
   schedule (the one kept first, then each other option of the report, otherOptions in build.js, once even when it is the best
   for several measures), a line per measure that is not 0 everywhere. A number better than the schedule kept is green, a worse one
   orange, an end after closing time red with ⚠. On a phone the cards scroll sideways. Each other option has its button
   (pickSched), except read only (ro: the Capacity page's example, 18.144, where the organizer chooses once the schedule is
   generated). 18.150: no card nor line for breaks in a row (Rayan: « 3 pauses n'est pas un problème »). */
const CHOICE_COLS = {
  end: 'Finish earlier',
  changes: 'Fewer category changes',
  strays: 'Categories grouped',
  noRef: 'More referees',
  prefOver: 'Preferred courts',
  rec: 'Recommended'
};
const CHOICE_ROWS = [
  ['end', 'End'],
  ['netChg', 'Net changes'],
  ['changes', 'Category changes'],
  ['strays', 'Off their courts'],
  ['noRef', 'Without referee'],
  ['prefOver', 'Off preferred courts']
];
/* The cards to show: the schedule kept (i -1), then each option once */
function choiceCols(r) {
  const seen = new Set(),
    cols = [{ m: r.me, head: r.picked ? T('Your choice') : T('Recommended'), i: -1 }];
  (r.alts || []).forEach((a, i) => {
    if (seen.has(a.sig)) return;
    seen.add(a.sig);
    cols.push({ m: a.m, head: T(a.rec ? 'Recommended' : CHOICE_COLS[a.kind]), i, rec: a.rec });
  });
  return cols;
}
/* r: the report ({ me, alts, picked }, and close on the Capacity page, where there is no tournament built: ev is null) */
function choicesTable(ev, r, ro) {
  const me = r.me,
    cols = choiceCols(r),
    close = ev ? lastClosing(ev) : r.close;
  const rows = CHOICE_ROWS.filter(([k]) => k === 'end' || cols.some(c => c.m[k]));
  if (cols.length < 2 && rows.length < 2) return '';
  const multi = cols.some(c => midnight(c.m.end - 1) !== midnight(me.end - 1)),
    late = c => close && c.m.end > close,
    val = (k, v) => (k !== 'end' ? v || 0 : multi ? T('{0} at {1}', fDate(v - 1), fTime(v)) : fTime(v));
  const line = (k, l, c) => {
    const d = (c.m[k] || 0) - (me[k] || 0),
      cls = k === 'end' && late(c) ? 'cbad' : c.i < 0 || !d ? '' : d < 0 ? 'cgood' : 'cworse';
    return `<div class="cv"><span>${T(l)}</span><b class="${cls}">${val(k, c.m[k])}${cls === 'cbad' ? ' ⚠' : ''}</b></div>`;
  };
  const foot = c =>
    ro
      ? ''
      : c.i < 0
        ? `<b class="ccur">✓ ${T('Current')}</b>`
        : `<button class="btn sm" data-act="pickSched" data-v="${c.i}">${c.rec ? T('Back') : T('Take')}</button>`;
  const card = c =>
    `<div class="copt${c.i < 0 ? ' kept' : ''}"><h3>${c.head}${c.i < 0 && !r.picked ? ' ✓' : ''}</h3>` +
    rows.map(([k, l]) => line(k, l, c)).join('') +
    foot(c) +
    `</div>`;
  return (
    `<p class="small muted" style="margin:0">${T('Each card is a possible schedule. In green: better than the one kept. In orange: worse.')}` +
    `${cols.length > 2 ? ' ' + T('Swipe to see the others.') : ''}</p>` +
    `<div class="copts">${cols.map(card).join('')}</div>` +
    (cols.some(late) ? `<span class="small muted">${T('⚠ in red: ends after closing time ({0}).', fTime(close))}</span>` : '') +
    (cols.length < 2 ? `<span class="small muted">${T('No other option tried does better without ending much later.')}</span>` : '')
  );
}
function choicesCard(ev) {
  const r = ev.report;
  if (!r || !r.me) return '';
  const me = r.me,
    alts = r.alts || [],
    div = id => esc((ev.divs.find(d => d.id === id) || {}).name || '');
  const diff = m => {
    const p = [];
    const multi = [m.end, me.end].some(t => midnight(t - 1) !== midnight(ev.date || me.end - 1)),
      ft = t => (multi ? T('{0} at {1}', fDate(t - 1), fTime(t)) : fTime(t));
    if (m.end !== me.end) p.push(T('last match ends at {0} instead of {1}', ft(m.end), ft(me.end)));
    if (m.changes !== me.changes)
      p.push(
        m.changes > me.changes
          ? m.changes - me.changes === 1
            ? T('1 more category change on a court')
            : T('{0} more category changes on courts', m.changes - me.changes)
          : me.changes - m.changes === 1
            ? T('1 fewer category change on a court')
            : T('{0} fewer category changes on courts', me.changes - m.changes)
      );
    if (m.noRef !== me.noRef) p.push(T('{0} matches without a referee instead of {1}', m.noRef, me.noRef));
    if (m.prefOver !== me.prefOver) p.push(T('{0} matches outside the preferred courts instead of {1}', m.prefOver, me.prefOver));
    /* 18.129: a report made before 18.129 has no strays */
    if ((m.strays || 0) !== (me.strays || 0))
      p.push(T("{0} pool matches away from their category's courts instead of {1}", m.strays || 0, me.strays || 0));
    return p.join(' · ');
  };
  const items = [];
  /* 18.143 (Rayan, 20 Dec. 2026: model A of the mockups, « d'un coup d'oeil »): the schedule kept and the other options side by
     side, one row per measure (choicesTable); where the categories change court, folded under it */
  const tab = choicesTable(ev, r);
  if (tab) items.push(tab);
  if (me.changes) {
    const ch = courtChanges(ev);
    items.push(
      `<details class="small"><summary>${T('Where the categories change court')}</summary>` +
        ch.map(c => T('{0}: {1} then {2} at {3}', cName(c.court), div(c.from), div(c.to), fTime(c.at))).join('<br>') +
        `</details>`
    );
  }
  /* 18.23 (Chris, 7 Dec.): a category whose first playoff round has more matches than it has courts ends its pools earlier */
  (r.pri || [])
    .filter(id => ev.divs.some(d => d.id === id))
    .forEach(id => {
      const pl = S.matches.filter(m => m.ev === ev.id && m.div === id && m.stage === 'pool');
      if (!pl.length) return;
      items.push(
        `<div class="stack" style="gap:4px"><b>` +
          `${T('{0} ends its pools earlier, at {1}', div(id), fTime(Math.max(...pl.map(mEnd))))}</b><span class="small">` +
          `${T('Its first playoff round has more matches than it has courts. It is played in waves on its own courts, and its pools end earlier so the day does not end later.')}` +
          `</span></div>`
      );
    });
  /* 18.126 (Chris, 18 Dec.): a category with a short bracket starts later, so that every category ends its day about together */
  (r.late || [])
    .filter(id => ev.divs.some(d => d.id === id))
    .forEach(id => {
      const pl = S.matches.filter(m => m.ev === ev.id && m.div === id && m.stage === 'pool');
      if (!pl.length) return;
      items.push(
        `<div class="stack" style="gap:4px"><b>` +
          `${T('{0} starts later, at {1}', div(id), fTime(Math.min(...pl.map(m => m.start))))}</b><span class="small">` +
          `${T('Its playoffs are short: it starts later and lends its courts to the others in the morning, so every category ends its day about together. To start every category at opening: Schedule rules, Fair schedule.')}` +
          `</span></div>`
      );
    });
  const hmT = x => (x ? x.replace(/^0/, '').replace(':', '\u00a0h\u00a0') : '');
  if (r.undo && ev.divs.some(d => d.id === r.undo.div))
    items.unshift(
      `<div class="stack" style="gap:6px;align-items:flex-start"><b>` +
        `${T('{0} now starts at {1} instead of {2}.', div(r.undo.div), hmT(r.undo.to), hmT(r.undo.from))}</b>` +
        `<span class="small">${T('Tell the teams of this category their new arrival time.')}</span>` +
        `<button class="btn sm" data-act="undoDelay">${T('Back to {0}', hmT(r.undo.from))}</button></div>`
    );
  (r.delays || []).forEach((p, i) =>
    items.unshift(
      `<div class="stack" style="gap:6px;align-items:flex-start"><b>` +
        `${T('Start {0} at {1} instead of {2}?', div(p.div), hmT(p.to), hmT(p.from))}</b><span class="small">` +
        `${diff(p.m)}${p.m.end === me.end ? ' · ' + T('same end time') : ''}</span><span class="small muted">` +
        `${T('The teams of this category arrive later. Nothing changes until you apply it.')}</span>` +
        `<button class="btn sm primary" data-act="delayDiv" data-v="${i}">${T('Apply')}</button></div>`
    )
  );
  /* 18.126 (Chris, 18 Dec.: « ça lag »): the search for a later start runs only when the organizer asks for it. It builds the
     schedule about fifteen times and the page waits meanwhile; the build itself already tries later starts (tapeBackward). */
  if (r.delayState === 'busy' && delayRun && delayRun.id === ev.id)
    items.push(loading(T('Sideout checks whether starting a category later would give a better schedule…')));
  else if (!r.delayState && delayTries(ev).length)
    items.push(
      `<div class="stack" style="gap:6px;align-items:flex-start"><b>${T('Would starting a category later give a better schedule?')}</b>` +
        `<span class="small muted">${T('Sideout tries a few later starts. The page may slow down for a moment.')}</span>` +
        `<button class="btn sm" data-act="findDelays">${T('Check')}</button></div>`
    );
  else if (r.delayState === 'done' && !(r.delays || []).length && delayTries(ev).length)
    items.push(`<span class="small muted">${T('No later start gives a better schedule.')}</span>`);
  if (!items.length) return '';
  return (
    `<section class="card stack" id="choices"><h2>${T('Choices made for this schedule')}</h2>` +
    `${explain(T("When the rules cannot all hold at once, Sideout keeps, in this order: the end before closing time, the earliest end of the day, each category's final as early as possible, the courts a category asked for, a referee for every match, each team then each category on the same courts. 3 breaks in a row are not a problem. In pools, never 3 matches in a row; start times and court hours always hold. In the playoffs, a team can play its quarterfinal, semifinal and final back to back."))}${items.join('<div style="border-top:1px solid var(--line)"></div>')}` +
    `</section>`
  );
}
/* two divisions that want the same courts */
function prefClash(ev) {
  const out = [],
    ds = ev.divs.filter(d => (d.prefCourts || []).length);
  ds.forEach((a, i) =>
    ds.slice(i + 1).forEach(b => {
      const both = a.prefCourts.filter(c => b.prefCourts.includes(c) && c < evCourts(ev));
      if (both.length) out.push({ a, b, courts: both });
    })
  );
  return out;
}
/* Preferred courts of a division (Chris: "courts 1 to 5 for the men"), typed as "1-5", "1, 3, 7" or "1 à 4"; kept 0-based. */
function parseCourts(txt) {
  const out = new Set();
  String(txt || '')
    .replace(/[–—]/g, '-')
    .replace(/\s*-\s*/g, '-')
    .replace(/\s+(à|a|to)\s+/gi, '-')
    .split(/[,;\s]+/)
    .forEach(part => {
      const m = /^(\d{1,2})(?:-(\d{1,2}))?$/.exec(part.trim());
      if (!m) return;
      let a = +m[1],
        b = m[2] ? +m[2] : a;
      if (a > b) [a, b] = [b, a];
      for (let k = Math.max(1, a); k <= b; k++) out.add(k - 1);
    });
  return [...out].sort((x, y) => x - y);
}
function fmtCourts(l) {
  const a = [...new Set(l || [])].sort((x, y) => x - y),
    out = [];
  for (let i = 0; i < a.length; ) {
    let j = i;
    while (j + 1 < a.length && a[j + 1] === a[j] + 1) j++;
    out.push(j > i ? a[i] + 1 + '-' + (a[j] + 1) : String(a[i] + 1));
    i = j + 1;
  }
  return out.join(', ');
}
const relayCard = (ev, d) =>
  !ev.started || !S.matches.some(m => m.ev === ev.id && m.div === d.id) || ev.finished
    ? ''
    : `<section class="card stack"><h2>${T('Redo the schedule of this category only')}</h2>` +
      `${explain(T('After a change to this category (pools, formats, lengths, a team that left). Its matches are placed again in the free court time; the other categories do not move. You see the result before accepting.'))}` +
      `<button class="btn" style="align-self:flex-start" data-act="relaySee" data-d="${d.id}">` +
      `${T('See the new schedule of {0}', esc(d.name))}</button></section>`;
/* A category's place in the schedule: its start time, in its card's « More options ».
   18.130 (Rayan: « Remove terrains prioritaire from the category option since it's right after »): its preferred courts are set
   only in « Preferred courts » (courtTable), right below the categories, which also warns when two categories want the same courts. */
function catSched(ev, d0) {
  const r1 = (d =>
    `<div class="divstart"><b>${T('Starts at')}</b><input type="time" id="ds-${d.id}" data-divf="${d.id}` +
    `:startAt" value="${startAtOf(d)}" aria-label="${esc(d.name)} · ${T('Start')}">` +
    `${d.startAt ? `<button class="btn ghost sm" data-act="divStartClear" data-d="${d.id}">${T('Clear')}</button>` : `<span class="muted small">${T('With the day')}</span>`}` +
    `</div>`)(d0);
  return (
    accHead('sc:' + d0.id, T('In the schedule'), d0.startAt ? `${T('Starts at')} ${d0.startAt}` : T('With the day')) +
    `${r1}${explain(T('Optional, day 1. A small division can start later: its teams neither play nor referee before that time, and it uses the courts that open later first.'))}${FOLD_END}`
  );
}
/* One page per category: everything that belongs to it, in the order an organizer sets it. */
/* 18.31: step 2 of a new tournament. Simulated as an organizer: after naming the event, the next question is "which categories, and
   how many teams can I take?". Both are answered on one page: the list on the left, what fits in the day on the right. */
/* 18.35 (Chris: "this button is broken, you should just click the courts"). The courts are shown and tapped; the same action serves
   the table of every category (rows = categories, columns = courts); 18.130: only there, no more chips in the category card. */
const courtsOf = ev => Math.max(1, ...ev.dayCfg.slice(0, ev.days).map(c => c.courts || 1));
const prefStale = ev =>
  !ev.started && ev.schedStale && S.matches.some(m => m.ev === ev.id)
    ? `<div class="banner warn"><span class="grow">${T('The schedule on screen was made before this change.')}` +
      `</span><button class="btn sm" data-act="build">${T('Regenerate the schedule')}</button></div>`
    : '';
/* 18.54 (Rayan, video: « je ne peux pas utiliser les terrains prioritaires »). On a phone the table showed two courts, had to be scrolled
   sideways and jumped back to court 1 after each tap. Each category now has a row of numbered courts that wraps: every court is in view. */
/* 18.59 (Rayan: two choices to limit the net changes). Shown under the preferred courts: the heights in use, then « limit » and « never »
   (one or the other). netAllow (js/sched/calendar.js) does the work; the report says when there were not enough courts to keep the nets apart. */
const netTxt = h => (LANG === 'en' ? h : h.replace('.', ',')) + '\u00a0m';
/* The two warnings of « Never change the net », worked out on the schedule as it is (netOff and netShort, js/sched/report.js):
   shown under the setting and at the top of the schedule page. */
function netWarnings(ev) {
  const out = netOff(ev);
  const short = netShort(ev);
  let h = '';
  if (out)
    h +=
      `<div class="banner warn">` +
      `${T('{0} matches are on a court of another net height: not enough courts to keep the nets apart.', out)}` +
      `</div>`;
  if (short)
    h +=
      `<div class="banner warn">` +
      `${T('Not enough courts: {0} net heights for {1} courts, so some courts change nets.', short.n, short.c)}` +
      `</div>`;
  return h;
}
/* 18.149, Rayan (« pause avant un changement de filet, si choix »): netPause, contract.js; pauseBeforeNets, build.js */
const pauseTog = ev =>
  tog(
    'netPause',
    netPause(ev),
    T('Pause before a net change'),
    T(
      'Time to change the net: the free moment of a court is moved right before its net change; ' +
        'otherwise what follows starts 10 min later. Never after closing time.'
    )
  );
function netCard(ev) {
  const H = {};
  ev.divs.forEach(d => {
    (H[netH(d)] = H[netH(d)] || []).push(esc(d.name));
  });
  const hs = Object.keys(H).sort((a, b) => b - a);
  const m = netMode(ev);
  if (hs.length < 2) return `<span class="hint">${T('All categories use the same net: nothing to separate.')}</span>`;
  return (
    `<span class="hint">${T('Nets: {0}', hs.map(h => netTxt(h) + ' (' + H[h].join(', ') + ')').join(' · '))}` +
    `</span>
    ${tog('netMode', m === 'few', T('Limit net changes'), T('A court changes net height as rarely as possible, even if the day ends a little later.'), 'data-v="few"')}` +
    `
    ${tog('netMode', m === 'never', T('Never change the net'), T('Each court keeps one net height all day: the courts are split between the net heights (over several days, by the day with the fewest courts).'), 'data-v="never"')}` +
    `
    ${m === 'never' ? '' : pauseTog(ev)}` +
    `
    ${netWarnings(ev)}`
  );
}
function courtTable(ev) {
  const nC = courtsOf(ev);
  const any = ev.divs.some(
    d => (d.prefCourts || []).length
  ); /* 18.57 (Rayan: « rajoute un bouton réinitialiser »): clears every category's courts at once */
  return fold(
    'prefc',
    `<div class="sec-h"><h2>${T('Preferred courts')}</h2>` +
      `${any && !ev.started ? `<button class="btn ghost sm" data-act="prefReset">${T('Reset')}</button>` : ''}</div>`,
    `${explain(T('Optional. Tap the courts each category should use first. An empty row means no request: the schedule decides.'))}` +
      `
    <div class="cpref">` +
      `${ev.divs.map((d, i) => `<div class="cprow"><b class="small">${esc(d.name)}</b><div class="cpchips">` + `${Array.from({ length: nC }, (_, c) => `<button style="--pc:${catHue(i)}" data-act="prefTog" data-d="${d.id}" data-c="${c}" aria-pressed="` + (`${(d.prefCourts || []).includes(c)}" aria-label="${esc(d.name)} · ${T('Court {0}', c + 1)}">${c + 1}` + `</button>`)).join('')}` + `</div></div>`).join('')}` +
      `</div>${netCard(ev)}${prefStale(ev)}${prefClash(ev)
        .map(
          x =>
            `<div class="banner warn"><span class="grow">` +
            `${T('{0} and {1} both want courts {2}. They will share them; give each its own courts to keep them apart.', esc(x.a.name), esc(x.b.name), fmtCourts(x.courts))}` +
            `</span></div>`
        )
        .join('')}`,
    any ? '' : T('Automatic')
  );
}
/* 18.117 (Rayan: « je préfère que les réglages sont tous au même endroit… on touche à la catégorie au même endroit »): what was the
   page of a category folds under its card. 18.131 (option B): one accordion per group, in order of importance (playoffs, match format,
   pools, its place in the schedule, then the rest under « Advanced »), « Redo the schedule of … » and the copy button after them. */
const catGroups = (ev, d) =>
  pPlayoffs(ev, d.id) +
  accHead('fm:' + d.id, T('Match format'), T('{0} min', catLen(ev, d))) +
  fmtRows(ev, d) +
  FOLD_END +
  pPools(ev, d.id) +
  catSched(ev, d) +
  accHead('adv:' + d.id, T('Advanced'), T('Net {0} cm', netCm(d))) +
  catNet(d) +
  catReg(d) +
  FOLD_END +
  relayCard(ev, d) +
  (ev.started || ev.divs.length < 2
    ? ''
    : `<button class="btn ghost copycat" data-act="copyCat" data-d="${d.id}">${T('Copy these settings to the other categories')}</button>`);
/* 18.131 (Rayan: « add a button … to copy settings to all other categories »): the settings of one category, by group, onto others.
   ui.copy = { from: div id, parts: { group: on }, to: { div id: on } }. Never copied: gender, level, format, name, Max teams, net, start,
   courts and the pools themselves (they depend on each category's teams). The registration minimum goes only to the same format. */
const COPY_PARTS = {
  fee: ['price'],
  po: ['poMode', 'advAll', 'consAll', 'third'],
  fmt: ['fmt', 'rfmt', 'srules', 'mlen', 'rdur'],
  pools: ['gamesPer', 'drawMode', 'tb', 'split'],
  reg: ['minReq', 'min']
};
const COPY_LABEL = { fee: 'Fee per team', po: 'Playoffs', fmt: 'Match format', pools: 'Pools', reg: 'Minimum players per team' };
function copyPop() {
  const ev = OEV0(),
    c = ui.copy,
    from = c && ev.divs.find(d => d.id === c.from);
  if (!from) return;
  const any = Object.values(c.parts).some(Boolean) && ev.divs.some(d => d !== from && c.to[d.id]);
  modal(
    `${head(T('Copy the settings of {0}', esc(from.name)))}<div class="stack">` +
      `<span class="sh">${T('What to copy')}</span>` +
      Object.keys(COPY_PARTS)
        .map(k =>
          tog(
            'copyPart',
            !!c.parts[k],
            T(COPY_LABEL[k]),
            k === 'reg' ? T('Only to the categories of the same format.') : '',
            `data-v="${k}"`
          )
        )
        .join('') +
      `<span class="sh">${T('To')}</span>` +
      ev.divs
        .filter(d => d !== from)
        .map(d => tog('copyTo', !!c.to[d.id], esc(d.name), '', `data-v="${d.id}"`))
        .join('') +
      `<div class="row"><button class="btn primary" data-act="copyGo" ${any ? '' : 'disabled'}>${T('Copy')}</button>` +
      `<button class="btn" data-act="close">${T('Cancel')}</button></div></div>`
  );
}
/* applies ui.copy; returns how many categories changed. The bracket sizes are fitted to each category's own team count. */
function copyCat(ev) {
  const c = ui.copy,
    from = ev.divs.find(d => d.id === c.from),
    dup = v => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
  const to = ev.divs.filter(d => d !== from && c.to[d.id]);
  to.forEach(d => {
    Object.keys(COPY_PARTS)
      .filter(k => c.parts[k] && (k !== 'reg' || d.type === from.type))
      .flatMap(k => COPY_PARTS[k])
      .forEach(k => (from[k] === undefined ? delete d[k] : (d[k] = dup(from[k]))));
    if (c.parts.po) {
      /* read through mainSeats and consSeats (js/sched/contract.js), as the pages should */
      const nT = d.teams.length || d.max,
        main = clamp(mainSeats(d), 2, Math.max(2, nT)),
        rest = nT - main;
      Object.assign(d, { advAll: main, consAll: rest < 2 || consSeats(d) < 2 ? 0 : clamp(consSeats(d), 2, rest) });
    }
  });
  if (to.length && S.matches.some(m => m.ev === ev.id)) {
    if (c.parts.fmt || c.parts.pools) ev.schedStale = true;
    if (c.parts.po) poChanged(ev);
  }
  return to.length;
}
/* 18.117: a category opens as its card on Category formats (overview, a new category), unfolded and brought to the top; more: brought
   to its « Redo the schedule of … » button instead (from the overview) */
function openCat(id, more) {
  ui.op = 'cats';
  ui.odiv = id;
  ui.anim = 'page';
  delete ui.shut['cat:' + id];
  render();
  const e = document.querySelector(`details[data-fold="cat:${id}"]`),
    m = more && document.querySelector(`[data-act="relaySee"][data-d="${id}"]`);
  if (m) m.scrollIntoView({ block: 'center' });
  else if (e) e.scrollIntoView({ block: 'start' });
  else window.scrollTo(0, 0);
}
function pCats(ev) {
  const row = d =>
    fold(
      'cat:' + d.id,
      `<span class="row between" style="gap:8px"><b class="grow">${esc(d.name)}` +
        /* 18.138 (Rayan): the name changed by hand, with the pencil (catRename) */
        (ev.started
          ? ''
          : ` <button class="btn ghost sm pen" data-act="catRename" data-d="${d.id}" ` +
            `aria-label="${T('Rename')}" title="${T('Rename')}">${ic('pencil', 14)}</button>`) +
        `</b>` +
        chipRow([[teamsOf(ev, d.teams.length, d.max), 'nb']]) /* 18.133: registered/max; 18.136: once chosen */ +
        `${d.teams.length || d.wait.length || ev.divs.length < 2 ? '' : `<button class="btn ghost sm danger rmcat" data-act="rmDiv" data-d="${d.id}">${T('Remove')}</button>`}` +
        `</span>`,
      `
    <div class="seg">` +
        `${GENDERS.map(x => `<button data-act="divSet" data-d="${d.id}" data-f="gender" data-v="${x}" aria-pressed="${d.gender === x}">` + `${T(x)}</button>`).join('')}` +
        `</div>
    <div class="nerow"><div class="field"><label for="cl-lv-${d.id}">${T('Level')}</label>` +
        `<select id="cl-lv-${d.id}" data-catf="${d.id}:level">` +
        /* 18.138: a name changed by hand shows « Custom »: no preset level, the tournament is not found by it */
        `${d.nameCustom ? `<option value="" ${d.level ? '' : 'selected'}>${T('Custom')}</option>` : ''}` +
        `${LEVELS.map(l => `<option value="${l}" ${d.level === l ? 'selected' : ''}>${T(l)}</option>`).join('')}` +
        `</select></div>
      <div class="field"><label for="cl-ty-${d.id}">${T('Format')}</label><select id="cl-ty-` +
        `${d.id}" data-catf="${d.id}:type" ${d.teams.length || ev.started ? 'disabled' : ''}>` +
        TYPES.map(x => {
          const lbl = d.nameCustom && d.type === x ? T('Custom') + ' (' + x + ')' : x;
          return `<option value="${x}" ${d.type === x ? 'selected' : ''}>${lbl}</option>`;
        }).join('') +
        `</select>` +
        `</div></div>
    ${capReady(ev) ? stp('div:' + d.id + ':max', d.max, T('Max teams')) : '' /* 18.136 (Rayan): not before the Capacity chose it */}` +
        `
    ${catFee(d)}` +
        catGroups(ev, d),
      fmtChips(ev, d),
      'catrow'
    ); /* 18.65 (Rayan: « ces 2 boutons font la même chose non? »): the scoring is changed right here.
     18.115: one row per phase (pools, then each playoff round), each opening its format window (formats.js).
     18.117: the rest of the category under « More options », its page is gone. 18.131: always in sight the identity, Max teams and
     the fee, then the accordions (catGroups) */
  return (
    pageHead(T('Category formats'), T('Every category of the tournament, its match format by phase and its courts.')) +
    (`<div class="stack">${ev.divs.map(row).join('')}${ev.started ? '' : `<button class="btn" data-act="addDiv">+ ${T('Add a category')}</button>`}` +
      `</div>
    ${ev.started ? '' : `<div style="margin-top:14px">${courtTable(ev)}</div>`}`)
  );
}
/* Rayan, 10 Dec.: a button that makes the schedule work again after a change on this page. Before the start the schedule is built
   again; once started, as little as possible moves (adjustPlan). */
/* adjustPlan answers a settings change; a team list changed once started still goes through the rebuild, as before */
/* Rayan (18.91): the « rebuild » call is a floating button on every organizer page, wherever the change was made. 18.137 (Rayan: « il
   faudrait que ça me montre le nouvel ACTUAL horaire »): it rebuilds at once and opens the real schedule, the change marked on it
   (chgBanner, chgWas). Once the tournament started, the adjustment keeps its own preview. */
/* Rayan (18.100, a playoff setting changed and the button was gone): a change that only touches the playoffs shows the same button;
   it rebuilds the playoffs alone, every pool match stays where it is */
const redoBar = ev => {
  if (isFinished(ev)) return '';
  if (poOnly(ev)) return `<button class="redofab" data-act="buildPo">${ic('cal', 18)}${T('Rebuild schedule')}</button>`;
  if (!stale(ev)) return '';
  const adj = ev.started && sig(ev) === ev.schedSig;
  return (
    `<button class="redofab" ${adj ? 'data-act="adjustSee"' : 'data-act="build" data-ok="1"'}>` +
    `${ic('cal', 18)}${adj ? T('Adjust the schedule') : T('Rebuild schedule')}</button>`
  );
};
/* The matches as the cells of a preview grid (category, court, start, end, pool, label), for the capacity example. */
const gridCells = (divs, ms) =>
  ms.map(m => ({
    di: divs.findIndex(d => d.id === m.div),
    c: courtNo(m.court) - 1,
    s: m.start,
    e: mEnd(m),
    pool: m.stage === 'pool' ? m.pool : '',
    label: m.label || ''
  }));
function pCourts(ev) {
  return (
    pageHead(T('Days and courts'), T('When and where matches are played: hours, courts and pauses (lunch, a ceremony).')) +
    schedSettings(ev)
  );
}
/* 18.116: the rules the schedule follows, set before the teams are counted (the capacity tries its options with them) */
function pRules(ev) {
  const po =
    ev.days > 1
      ? `<section class="card stack"><span class="sh">${T('Playoffs')}</span><div class="field"><label for="ef-po">${T('Playoffs start')}</label>` +
        `<select id="ef-po" data-evf="poDay">` +
        optsOf(
          [[0, T('Right after pool play')], ...Array.from({ length: ev.days - 1 }, (_, i) => [i + 1, T('Morning of day {0}', i + 2)])],
          ev.poDay
        ) +
        `</select></div></section>`
      : '';
  return (
    pageHead(T('Schedule rules'), T('Referees, matches in a row, the day of the playoffs: what changes the length of the day.')) +
    promiseFold(ev) /* 18.123: first, the matches each team is promised */ +
    ruleCards(ev) +
    po
  );
}
/* 18.153 (Rayan, 26 Dec. 2026: a third match in a row « ne devrait JAMAIS ARRIVER. Si ça arrive… l'option doit être cochée »).
   When the schedule does play a team 3 matches in a row (thirdRuns, js/sched/report.js), the Schedule page says so in one plain
   sentence: the organizer allowed it, so it is not one of the rule breaks above. */
function thirdsNote(ev) {
  const runs = thirdRuns(ev);
  if (!runs.length) return '';
  const teams = new Set(runs.map(x => x.t)).size;
  const most = Math.max(...runs.map(x => x.n));
  const say =
    teams === 1
      ? T('1 team plays {0} matches in a row, as you allowed in the schedule rules.', most)
      : T('{0} teams play up to {1} matches in a row, as you allowed in the schedule rules.', teams, most);
  return `<div class="banner">${say}</div>`;
}
/* 18.120 (Rayan: « montrer à quoi l'horaire ressemblerait… proposer de générer des fausses équipes pour tester »). Before anyone
   registers, one tap fills every category up to its maximum with test teams and builds the schedule: the page then shows it, with why it
   is the best one (justifyCard). Once there are test teams, the way to remove them all before the real teams register. */
function schedTest(ev) {
  const tests = ev.divs.reduce((n, d) => n + d.teams.concat(d.wait).filter(t => team(t).test).length, 0);
  if (tests)
    return (
      `<div class="banner"><span class="grow">${T('Schedule with {0} test teams. Remove them before the real teams register; the schedule is built again with them.', tests)}</span>` +
      `<button class="btn sm" data-act="rmTestAll">${T('Remove the test teams')}</button></div>`
    );
  if (ev.started || ev.divs.some(d => d.teams.length >= 2)) return '';
  /* issue #3 (Duo, 18.69): the button was greyed out with no reason */
  return (
    `<section class="card stack"><span class="sh">${T('Test the schedule')}</span>` +
    `<span class="hint">${T('No team has registered yet. Fill every category up to its maximum with test teams to see the schedule and why it is the best one.')}</span>` +
    `<button class="btn primary" data-act="testFill">${T('Fill with test teams and build the schedule')}</button>` +
    `<button class="btn ghost sm" style="align-self:flex-start" data-act="opage" data-v="teams">${T('Teams and waiting list')} ›</button></section>`
  );
}
function pSchedule(ev) {
  const link = (v, l) => `<button class="btn sm" data-act="opage" data-v="${v}">${l}</button>`;
  let h =
    pageHead(T('Schedule'), T('Each setting that changes the schedule has its page in this section.')) +
    `<div class="row" style="gap:8px">${link('courts', T('Days and courts'))}${link('rules', T('Schedule rules'))}` +
    `${capShown(ev) ? link('cap', T('Capacity')) : ''}</div>`;
  h += netWarnings(ev) + chgBanner(ev);
  h +=
    `<button class="btn primary big" data-act="build" ${ev.divs.some(d => d.teams.length >= 2) ? '' : 'disabled'}>` +
    `${S.matches.some(m => m.ev === ev.id) ? T('Rebuild schedule') : T('Generate schedule')}</button>`;
  h += schedTest(ev);
  if (S.matches.some(m => m.ev === ev.id) && !stale(ev))
    h += choicesCard(ev) + justifyCard(ev); /* « Pourquoi cet horaire » (js/justify.js) */
  if (S.matches.some(m => m.ev === ev.id)) {
    const issues = fairness(ev),
      missing = S.matches.filter(m => m.ev === ev.id && noRefM(m)).length;
    h += prefOut(ev)
      .map(
        x =>
          `<div class="banner warn"><span class="grow">` +
          `${x.n === 1 ? T('{0}: 1 match outside its preferred courts (court {1}), so the day ends earlier.', esc(x.d.name), fmtCourts(x.courts)) : T('{0}: {1} matches outside its preferred courts (courts {2}), so the day ends earlier.', esc(x.d.name), x.n, fmtCourts(x.courts))}` +
          `</span></div>`
      )
      .join('');
    h +=
      `<div class="banner ${missing ? 'bad' : 'good'}">` +
      `${missing ? (missing === 1 ? T('1 match has no referee.') : T('{0} matches have no referee.', missing)) : T('Every match has a referee.')}` +
      `</div>
     ${(() => {
       const other = issues,
         green = !issues.length && !overHours(ev); /* green only when every limit really holds (closing time has its own banner below) */
       /* 18.153: a third match in a row the organizer allowed is said once, in place of « all within limits » when nothing else is wrong */
       const thirds = thirdsNote(ev);
       if (other.length)
         return (
           `<div class="banner warn" style="flex-direction:column;align-items:flex-start"><b>` +
           `${T('{0} rule breaks', other.length)}</b>` +
           `${other
             .slice(0, 6)
             .map(x => `<span class="issue">${issueText(ev, x)}</span>`)
             .join('')}` +
           `</div>${thirds}`
         );
       if (thirds || !green) return thirds;
       return `<div class="banner good">${T('All teams within limits: max {0} matches in a row.', maxPlay(ev))}</div>`;
     })()}` +
      `
     ${(() => {
       const o = overHours(ev);
       return o
         ? `<div class="banner bad" style="flex-direction:column;align-items:flex-start"><b>` +
             `${o.n === 1 ? T('1 match goes past closing time') : T('{0} matches go past closing time', o.n)}</b>` +
             (`<span class="small">` +
               `${T('The gym closes at {0} but the last match ends at {1}. Add courts, shorten the matches, start earlier or send fewer teams to the playoffs.', fTime(o.close), overEnd(o))}`) +
             `</span>${ev.started ? '' : `<button class="btn sm" data-act="overFix" style="margin-top:6px">${T('Find how to make it fit')}</button>`}` +
             `</div>`
         : '';
     })()}` +
      `
     <section class="card stack"><div class="sec-h"><h2>${T('Full schedule')}</h2>` +
      `<div class="seg" style="flex:none"><button data-act="schedView" data-v="grid" aria-pressed="` +
      `${(ui.schedView || 'grid') === 'grid'}">${T('Grid')}</button>` +
      `<button data-act="schedView" data-v="list" aria-pressed="${ui.schedView === 'list'}">${T('List')}</button>` +
      `</div></div>
      ${ev.divs.length > 1 ? divFilter(ev) : ''}
      ` +
      `${
        (ui.schedView || 'grid') === 'grid'
          ? `${explain(T('Drag ⠿ to move a match (on a phone: tap ⠿, then tap the new cell). Dropping on a match swaps them. Tap a match to change its referee.'))}${gridHtml(ev, ui.schedDiv)}`
          : `<label class="check"><input type="checkbox" data-ui="onlyNoRef" ${ui.onlyNoRef ? 'checked' : ''}>` +
            `${T('Only matches without a referee')}</label>` +
            `${explain(T('Pick a referee team in each row to change it by hand. “Busy” means that team plays or refs at the same time.'))}${
              /* Rayan, 11 Dec.: the team chips of the grid in the list too, as on the public page (16.9) */ (() => {
                const t = hlTeamOf(ev, false);
                return teamLegend(ev, ui.schedDiv, t, true) + schedHtml(ev, true, ui.schedDiv, t && team(t) ? t : null);
              })()
            }`
      }` +
      `
      <div class="row"><button class="btn sm" data-act="exportSched">${ic('dl', 16)} ` +
      `${T('Export schedule (CSV)')}</button><button class="btn sm" data-act="print">${T('Print')}</button></div>` +
      `</section>`;
  }
  return h;
}
const bracketName = n => {
  let s = 2;
  while (s < n) s *= 2;
  const nm =
    s === 2 ? T('Final') : s === 4 ? T('Semifinals') : s === 8 ? T('Quarterfinals') : s === 16 ? T('Round of 16') : T('Round of {0}', s);
  return nm + (s > n ? ' · ' + T('{0} byes', s - n) : '');
};
/* How many teams go to the main bracket and to the consolation of a category: its − / + and its switch. 18.130 (Rayan, 19 Dec.
   2026: « on devrait mettre le nombre d'équipes qui passent aux playoffs ici… et les settings pour les consolations »): on its card
   on Category formats, under « Max teams »; the Brackets page shows them too. The Capacity page no longer has them. */
function poSeats(ev, d) {
  const ov = d.poMode === 'overall',
    nT = d.teams.length || d.max,
    mainN = Math.min(mainSeats(d), nT),
    consN = Math.min(consSeats(d), Math.max(0, nT - mainN)),
    qs = !ov && d.pools.length ? poQuotas(d) : null;
  /* which teams of each pool go there: « Pool A: the 2 first », or « the next 2 » for the consolation */
  const share = (q, next) =>
    d.pools
      .map((p, i) =>
        q[i]
          ? `${T('Pool {0}', p.id)} : ` +
            `${next ? (q[i] === 1 ? T('the next one') : T('the next {0}', q[i])) : q[i] === 1 ? T('the 1st') : T('the {0} first', q[i])}`
          : ''
      )
      .filter(Boolean)
      .join(' · ');
  return (
    `${stp('div:' + d.id + ':advAll', mainN, T('Teams in the main bracket'), ov ? T('Ranking: match points per game, then set difference and point difference per game.') : T('Shared between the pools by their size.'))}` +
    `<span class="hint">${T('Main bracket: {0} teams', mainN)} · ${bracketName(mainN)}${qs ? '<br>' + share(qs.qm) : ''}</span>` +
    `${tog('consTogAll', consN >= 2, T('Consolation bracket'), nT - mainN < 2 ? T('Off: every team is already in the main bracket.') : T('Off by default. Turn it on, then choose how many teams play in it.'), `data-d="${d.id}"`)}` +
    (consN >= 2
      ? stp('div:' + d.id + ':consAll', d.consAll, T('Teams in consolation')) +
        `<span class="hint">${T('Consolation: {0} teams', consN)}${qs ? '<br>' + share(qs.qc, true) : ''}</span>`
      : '')
  );
}
function pPlayoffs(ev, only) {
  let h = only ? '' : pageHead(T('Brackets'));
  ev.divs
    .filter(d => !only || d.id === only)
    .forEach(d => {
      const has = S.matches.some(m => m.ev === ev.id && m.div === d.id && m.stage !== 'pool'),
        ov = d.poMode === 'overall',
        nT = d.teams.length || d.max;
      const mainN = Math.min(mainSeats(d), nT),
        consN = Math.min(consSeats(d), Math.max(0, nT - mainN));
      h +=
        (only
          ? accHead(
              'bk:' + d.id,
              T('Playoffs'),
              T('{0} teams', mainN) + ' · ' + (consN >= 2 ? T('Consolation: {0} teams', consN) : T('No consolation'))
            ) + poSeats(ev, d) /* 18.131: an accordion of its category card, the bracket sizes first (the most asked) */
          : foldHead(
              'bk:' + d.id,
              `<h2>${esc(d.name)}</h2>`,
              (ov ? T('Overall ranking') : T('Best of each pool')) + ' · ' + T('Main bracket: {0} teams', mainN)
            )) +
        (`
     <div class="stack" style="gap:8px">
      <button class="rcard ${!ov ? 'on' : ''}` +
          `" data-act="poMode" data-d="${d.id}" data-v="pool"><span class="rdot"></span><span class="grow"><b>` +
          `${T('Best of each pool')}</b><span class="tm2">${T('The top teams of every pool go to the bracket')}</span>` +
          `</span></button>
      <button class="rcard ${ov ? 'on' : ''}" data-act="poMode" data-d="${d.id}` +
          `" data-v="overall"><span class="rdot"></span><span class="grow"><b>${T('Overall ranking')}</b>` +
          `<span class="tm2">${T('Every team ranked 1 to {0} across all pools; you take the top ones', nT)}</span></span>` +
          `</button>
     </div>
     ` +
          `${only ? '' : poSeats(ev, d) /* in a category's card: first, above */}` +
          `
     ${tog('thirdTog', thirdPlace(d), T('Match for 3rd place'), T('Between the two semifinal losers.'), `data-d="${d.id}"`)}` +
          `
     ${only ? '' : `<div class="stack" style="gap:2px"><span class="sh">${T('Playoff match format')}</span>${fmtRows(ev, d, 'po')}</div>`}
     ` +
          `${has ? `<div class="seg" style="align-self:flex-start"><button data-act="bracket" data-d="${d.id}` + `" data-v="main" aria-pressed="${bk(d) === 'main'}">${T('Main')}</button><button data-act="bracket" data-d="` + `${d.id}" data-v="cons" aria-pressed="${bk(d) === 'cons'}">${T('Consolation')}</button></div>` + `${bracketHtml(ev, d, bk(d))}` : `<span class="hint">${T('The brackets appear here once the schedule is generated.')}</span>`}` +
          `
     ${explain(T('Referees in the playoffs: a team with a bye referees the first round, then a team that has just been eliminated referees the next match. A team that cannot referee finds its own replacement.'))}` +
          `
    ${FOLD_END}`);
    });
  return h;
}

function pScores(ev) {
  const all = S.matches.filter(m => m.ev === ev.id).sort((a, b) => a.start - b.start),
    disp = all.filter(m => m.disputed);
  let h = pageHead(T('Scores'), T('Tap a match to enter, correct or forfeit its score.'));
  if (disp.length)
    h +=
      `<section class="card stack"><span class="lbl">${T('Disputed')}</span><div class="mcards">` +
      `${disp.map(m => mCard(m)).join('')}</div></section>`;
  return (
    h +
    `<section class="card stack">${all.length ? schedHtml(ev, false, '') : `<div class="empty">${T('No matches yet.')}</div>`}</section>`
  );
}

function pAnnounce(ev) {
  const sent = S.ann
    .filter(a => a.ev === ev.id)
    .slice()
    .reverse();
  return (
    pageHead(T('Announcements')) +
    (`<section class="card stack"><div class="field"><label for="ann">${T('Message to every player')}</label>` +
      `<textarea id="ann"></textarea></div><button class="btn primary" data-act="announce">${T('Send')}</button>` +
      `</section>
   ${sent.length ? `<section class="card stack"><h2>${T('Sent')}</h2>` + `${sent.map(a => `<div class="row between" style="align-items:flex-start;gap:8px"><div class="grow"><div>${esc(a.text)}</div>` + `<div class="muted small">${fDay(a.at)} ${fTime(a.at)}</div></div>` + `<button class="btn sm ghost danger" data-act="annDel" data-v="${a.at}">${T('Delete')}</button></div>`).join('')}` + `</section>` : ''}`)
  );
}
/* Create a tournament: one short form with sensible defaults. */
/* Starting values by type of game (Chris can adjust them). Pools at 2 sets on the points of the type, playoffs at best of 3 (+ 15).
   18.29 (Rayan): three types only, 6x6, 4x4 and 2x2. The RSEQ-style preset (2 sets to 25 and a tie-break to 15: fmt 'b3-25-15',
   slot 60) comes back later. 18.115: chosen by the categories picked (neBuild), no longer by a « Type of tournament ». */
const EV_PRESETS = [
  { id: 'indoor', surface: 'indoor', type: '6x6', fmt: 'f2-25', slot: 60 },
  { id: 'grass4', surface: 'beach', type: '4x4', fmt: 'f2-21', slot: 45 },
  { id: 'beach2', surface: 'beach', type: '2x2', fmt: 'f2-21', slot: 45 }
];
/* 18.115 (Rayan: « pas coché par défaut, tu cliques sur 2v2, 4v4, 6v6… recliquer désélectionne »): the categories of a new
   tournament, one row per gender and a button per type; ui.nev.picks holds 'gender|type' */
const NE_GENDERS = ['Coed', 'Men', 'Women'],
  NE_TYPES = ['2x2', '4x4', '6x6'];
const nePicked = d =>
  NE_GENDERS.flatMap(g =>
    NE_TYPES.filter(t => d.picks.includes(g + '|' + t)).map(t => ({ gender: g, type: t, level: 'Intermediate', max: 16 }))
  );
const neGrid = d =>
  `<span class="label">${T('Categories')}</span><div class="negrid">` +
  NE_GENDERS.map(
    g =>
      `<b class="small">${T(g)}</b><div class="seg">` +
      NE_TYPES.map(t => `<button data-act="nePick" data-v="${g}|${t}" aria-pressed="${d.picks.includes(g + '|' + t)}">${t}</button>`).join(
        ''
      ) +
      `</div>`
  ).join('') +
  `</div><span class="hint">${T('Tap each category of the tournament; tap again to remove it. Levels and team counts come at the next step.')}</span>`;
function newEvModal() {
  /* 18.25 (Chris, 1 Dec.: "the house template is the default"): the starred template, else the organization's only template */
  const mineT = (S.templates || []).filter(t => myOrgs().some(o => o.id === t.org));
  const defT =
    mineT.find(t => (S.tplDefault || {})[t.org] === t.id) ||
    (mineT.length === 1 && (S.tplDefault || {})[mineT[0].org] === undefined ? mineT[0] : null);
  if (!ui.nev && defT) {
    ui.nev = {
      from: 'tpl:' + defT.id,
      name: '',
      date: dIn(satAhead()),
      start: defT.data.dayCfg?.[0]?.start || '09:00',
      city: defT.data.city || '',
      venue: defT.data.venue || '',
      type: '6x6',
      gender: 'Coed',
      max: 16,
      days: defT.data.days || 1,
      naming: defT.data.teamNames || 'name'
    };
  }
  /* issue #5 (Rayan: no default « Montréal »): the city comes from the address picked in the suggestions, else stays empty */
  const d = (ui.nev = ui.nev || {
    from: '',
    name: '',
    date: dIn(satAhead()),
    start: '09:00',
    city: '',
    venue: '',
    type: '6x6',
    gender: 'Coed',
    max: 16,
    days: 1,
    naming: 'name'
  });
  const tpls = (S.templates || []).filter(t => myOrgs().some(o => o.id === t.org)),
    past = S.events.filter(e => isAdmin(e.org)).sort((a, b) => b.start - a.start),
    src = srcOf(d.from);
  /* 18.29 (Rayan: "an organizer who wants 3 categories, what does he do here?"): the categories are picked right here (neGrid) */
  d.picks = d.picks || [];
  d.cats = nePicked(d);
  d.courts = d.courts || 4;
  modal(
    `${head(T('New tournament'))}<i hidden data-guard="org"></i>
   ` +
      `${
        tpls.length || past.length
          ? `<div class="field"><label for="ne-from">${T('Start from')}</label><select id="ne-from"><option value="">` +
            `${T('A blank tournament')}</option>
     ` +
            `${tpls.length ? `<optgroup label="${T('Templates')}">` + `${tpls.map(t => `<option value="tpl:${t.id}" ${d.from === 'tpl:' + t.id ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}` + `</optgroup>` : ''}` +
            `
     ${past.length ? `<optgroup label="${T('Copy a tournament')}">` + `${past.map(e => `<option value="ev:${e.id}" ${d.from === 'ev:' + e.id ? 'selected' : ''}>${esc(e.name)} · ${fDate(e.start)}` + `</option>`).join('')}` + `</optgroup>` : ''}` +
            `</select>
     ${src ? `${explain(T('Copies the divisions, formats, rules, courts and times. Teams and schedule are not copied.'))}` : ''}` +
            `</div>`
          : ''
      }` +
      `
   <div class="field"><label for="ne-name">${T('Tournament name')}</label>` +
      `<input type="text" id="ne-name" value="${esc(d.name)}" placeholder="${T('Winter Classic')}">` +
      `</div>
   <div class="grid2"><div class="field"><label for="ne-date">${T('First day')}</label>` +
      `<input type="date" id="ne-date" min="${dIn(Date.now())}" value="${d.date}"></div><div class="field">` +
      `<label for="ne-start">${T('Start time')}</label><input type="time" id="ne-start" value="${d.start || '09:00'}` +
      `"></div></div>
   <div class="grid2"><div></div><div class="field"><label for="ne-end">${T('End time')}` +
      `</label><input type="time" id="ne-end" value="${d.end || '18:00'}"></div></div>
   <div class="field">` +
      `<label for="ne-venue">${T('Venue')}</label>` +
      `<input type="text" id="ne-venue" data-addr="ne" autocomplete="off" value="${esc(d.venue)}" placeholder="` +
      `${T('Venue name or address')}"><div class="sugg" id="sg-ne-venue" hidden></div>` +
      `${d.address ? `<span class="hint">${esc(d.address)}</span>` : ''}</div>
   <div class="srow2">` +
      `<span class="grow"><b>${T('Number of days')}</b></span><div class="stp">` +
      `<button data-act="neSet" data-f="days" data-v="-1">−</button>` +
      `<input class="stpin num" type="text" inputmode="numeric" id="ne-days" value="${d.days}" aria-label="` +
      `${T('Number of days')}"><button data-act="neSet" data-f="days" data-v="1">+</button></div></div>
   ` +
      `${src ? '' : `<div class="srow2"><span class="grow"><b>${T('Courts')}</b></span><div class="stp">` + `<button data-act="neSet" data-f="courts" data-v="-1">−</button>` + `<input class="stpin num" type="text" inputmode="numeric" id="ne-courts" value="${d.courts}" aria-label="` + `${T('Courts')}"><button data-act="neSet" data-f="courts" data-v="1">+</button></div></div>`}` +
      `
   ${
     src
       ? `<div class="banner">` +
         `${T(src.divs.length === 1 ? '1 division copied: {1}' : '{0} divisions copied: {1}', src.divs.length, src.divs.map(x => esc(x.name)).join(', '))}` +
         `</div>`
       : neGrid(d)
   }` +
      `
   <div id="neErr" class="banner bad" hidden></div>
   <button class="btn primary big" data-act="neCreate">` +
      `${T('Create the tournament')}</button>`
  );
  ui.cap = null;
}
/* the starting values of the type most picked; a tie goes to the bigger game (6x6, then 4x4) */
const nePreset = cats =>
  EV_PRESETS.reduce((best, p) => (cats.filter(c => c.type === p.type).length > cats.filter(c => c.type === best.type).length ? p : best));
/* The tournament the creation window would create (not saved): also used to work out how many teams fit in the day. */
function neBuild(d) {
  const [y, mo, dd] = d.date.split('-').map(Number),
    day = new Date(y, mo - 1, dd).getTime(),
    src = srcOf(d.from);
  const cats =
    d.cats && d.cats.length ? d.cats : [{ gender: d.gender || 'Coed', type: d.type || '6x6', level: 'Intermediate', max: d.max || 16 }];
  const base = src || {
    name: '',
    venue: '',
    city: d.city,
    days: 1,
    dayCfg: [{ start: d.start || '09:00', end: d.end > (d.start || '09:00') ? d.end : '18:00', courts: d.courts || 4 }],
    slot: 45,
    online: true,
    poDay: 0,
    rules: { ...DEF_RULES, refPair: true } /* 18.132: « each team takes 2 courts » by default (Rayan) */,
    divs: cats.map(c => {
      const six = c.type === '6x6',
        b = six ? 'b3-25-15' : 'b3-21-15';
      return {
        name: autoName(c),
        type: c.type,
        gender: c.gender,
        level: c.level,
        max: c.max,
        maxAuto: true,
        price: 0,
        min: 1,
        fmt: six ? 'b3-25-15' : 'f2-21',
        rfmt: { early: b, qf: b, sf: b, f: b, cons: b }
      };
    })
  };
  const ev = eventFrom(base, {
    org: (myOrgs()[0] || {}).id,
    name: d.name.trim(),
    date: day,
    city: d.city,
    venue: d.venue.trim(),
    days: d.days || 1
  });
  if (d.address) {
    ev.address = d.address;
    ev.geo = d.geo;
  }
  if (ev.poDay >= ev.days) ev.poDay = 0;
  if (ev.days > 1 && !ev.poDaySet) ev.poDay = 1;
  /* the preset of the type most picked; a category of another type keeps the length of its own type (18.115: 2x2 at 45 min beside
     6x6 at 60 min). A preset given (the tests and the bench) is applied as before 18.115, the same length for every category. */
  const given = EV_PRESETS.find(x => x.id === d.preset),
    pr = !src && (given || nePreset(cats));
  if (pr) {
    ev.slot = pr.slot;
    ev.surface = pr.surface;
    ev.divs.forEach(x => {
      const own = EV_PRESETS.find(p => p.type === x.type) || pr;
      x.fmt = own.fmt; /* 18.29: by the category's own format (a 4x4 category in a 2x2 tournament) */
      if (!given && own.slot !== pr.slot) x.mlen = own.slot;
    });
  }
  if (!src)
    ev.divs.forEach(x => {
      defaultRfmt(x);
      x.tb = NEW_TB.slice();
      x.name = autoName(x);
    });
  if (!src || d.naming) ev.teamNames = d.naming || ev.teamNames || 'name';
  if (src && d.start) {
    ev.dayCfg[0].start = d.start;
    syncDays(ev);
  }
  return ev;
}

/* 18.30 (Rayan: "4 courts from 9 to 9, 2 categories: how many teams at most?"). How many teams fit in the day, worked out with the
   real schedule generator on placeholder teams: a scratch tournament is built, measured, then removed (nothing is saved).
   out (18.141): an object that gets the scratch tournament, its matches and its teams, for « Pourquoi cet horaire » on the
   Capacity page (jCapCard, js/justify.js). */
function capProbe(mk, counts, dry, mode, out) {
  const ev = mk(),
    ids = [];
  ev.divs.forEach((d, i) => {
    d.teams = [];
    d.pools = [];
    d.wait = [];
    for (let k = 0; k < counts[i]; k++) {
      const id = 'cap' + ev.id + i + '_' + k;
      S.teams[id] = { id, name: '', ev: ev.id, div: d.id, captain: S.me, players: [], strength: 0.5, paid: true, at: 1 };
      ids.push(id);
      d.teams.push(id);
    }
  });
  try {
    return simulate({ events: S.events.concat(ev) }, () => {
      if (ev.divs.some(d => minOf(ev, d)))
        ev.divs.forEach((d, i) => {
          const md = Array.isArray(mode) ? mode[i] : mode;
          if (md) d.minMode = md;
          if (d.plan && !planOk(d)) {
            delete d.plan;
            delete d.planAuto;
          }
        }); /* pools chosen for another number of teams do not apply to this trial */
      try {
        syncDays(ev);
        const days = Array.from({ length: ev.days }, (_, i) => ({
          s: at(dayTs(ev, i), dayCfg(ev, i).start),
          e: at(dayTs(ev, i), dayCfg(ev, i).end),
          courts: dayCfg(ev, i).courts || 1
        }));
        const room =
          days.reduce((a, x) => a + (Math.max(0, x.e - x.s) / MIN) * x.courts, 0) / slotMin(ev); /* pool matches the courts can hold */
        if (dry) {
          ev.divs.forEach(d => makePools(d));
          return {
            pool: ev.divs.reduce((a, d) => a + d.pools.reduce((b, p) => b + poolMatches(d, p).length, 0), 0),
            room,
            slot: slotMin(ev),
            days
          };
        } else {
          buildEvent0(ev, undefined, null, true);
          const ms = S.matches.filter(m => m.ev === ev.id),
            closeT = days[days.length - 1].e,
            end = ms.length ? Math.max(...ms.map(mEnd)) : 0;
          /* 18.142: the schedule kept groups the categories; the one that ends earlier (« Finir plus tôt ») is said too, and
             decides whether the option fits in the day */
          const fast = ((ev.report && ev.report.alts) || []).find(a => a.kind === 'end'),
            early = fast && fast.m.end < end ? fast.m.end : 0;
          const res = {
            counts,
            end,
            closeT,
            early,
            over: Math.max(0, (early || end) - closeT),
            n: ms.length,
            days,
            mode: Array.isArray(mode) ? '' : mode || '',
            mins: ev.divs.map(d => minOf(ev, d)),
            idle: days.reduce(
              (a, x, di) => a + Math.max(0, x.courts - new Set(ms.filter(m => schedDay(ev, m.start) === di).map(m => m.court)).size),
              0
            ),
            gu: ev.divs.map(d => {
              const g = guarantee(d);
              return g && isFinite(g.low) ? [g.low, g.everyoneInPlayoffs ? 1 : 0, consSeats(d) > 1 ? 1 : 0] : [0, 0, 0];
            }),
            pools: ev.divs.map(d => d.pools.map(p => p.teams.length)),
            names: ev.divs.map(d => d.name),
            per: ev.divs.map(d => {
              const c = {};
              ms.forEach(m => {
                if (m.div === d.id && m.stage === 'pool') {
                  c[m.home] = (c[m.home] || 0) + 1;
                  c[m.away] = (c[m.away] || 0) + 1;
                }
              });
              const v = Object.values(c);
              return v.length ? [Math.min(...v), Math.max(...v)] : [0, 0];
            }),
            cells: gridCells(ev.divs, ms),
            /* 18.67 (Rayan: « ne plus proposer de terrain vide »): courts open on a pool day with no pool match at all */
            holes: days.reduce((a, x, di) => {
              const pl = ms.filter(m => m.stage === 'pool' && schedDay(ev, m.start) === di);
              return a + (pl.length >= x.courts ? Math.max(0, x.courts - new Set(pl.map(m => m.court)).size) : 0);
            }, 0) /* a day with fewer pool matches than courts (a few left over from the day before) is a playoff day (review of 18.67) */,
            noRef: ms.filter(m => m.stage === 'pool' && !m.ref).length,
            thirds: thirdsInRow(ev, ms).length,
            ro: refWide(ev),
            /* 18.144: what « Choix faits pour cet horaire » would show (choicesTable, read only on the Capacity page) */
            rep: ev.report && { me: ev.report.me, alts: ev.report.alts || [], picked: false, close: lastClosing(ev) }
          };
          if (out) Object.assign(out, { ev, ms: structuredClone(ms), teams: Object.fromEntries(ids.map(id => [id, S.teams[id]])) });
          return res;
        }
      } catch (e) {
        return null;
      }
    });
  } finally {
    ids.forEach(id => delete S.teams[id]);
  }
}
const capSrc = key =>
  key === 'ne'
    ? ui.nev && !srcOf(ui.nev.from)
      ? {
          mk: () => neBuild(ui.nev),
          min: 4,
          cur: ui.nev.cats.map(c => c.max),
          sig: JSON.stringify([ui.nev.courts, ui.nev.start, ui.nev.end, ui.nev.days, ui.nev.date, ui.nev.cats.map(c => c.type)])
        }
      : null
    : (() => {
        const ev = evById(key);
        if (!ev) return null;
        const st = settingsOf(ev);
        (st.divs || []).forEach(d => {
          delete d.max;
          delete d.name;
          delete d.level;
          delete d.gender;
          delete d.price;
        });
        return {
          mk: () => eventFrom(settingsOf(ev), { org: ev.org, name: ev.name, date: ev.date }),
          min: Math.max(0, ...ev.divs.map(d => minOf(ev, d))),
          way: minWayOf(ev),
          cur: ev.divs.map(d => d.max),
          sig: JSON.stringify(st)
        };
      })();
/* 18.118: an option is the same number of teams in every category, or a few more in one of them (plus: that category's index).
   The team counts tried are kept with each option (capProbe). */
const capCounts = (o, nC) => o.counts || Array(nC).fill(o.nPer);
/* The recommended option: the most teams that fit, so « more in one category » when one fits (18.129, Rayan, 19 Dec. 2026: « Ça
   optimise le profit de l'organisateur… met le recommandé en premier »), else the largest equal size. 'p' or an index of c.opts. */
const capRec = c => (c.plus && c.plus.length ? 'p' : 0);
/* the option on screen: the one the organizer picked (c.pick), else the recommended one; « more in one category » with the category
   the organizer chose */
const capOpt = c => {
  const k = c.pick == null ? capRec(c) : c.pick;
  return k === 'p' && c.plus && c.plus.length
    ? c.plus.find(x => x.plus === c.plusI) || c.plus[0]
    : c.opts[Math.min(+k || 0, c.opts.length - 1)];
};
/* the « Recommended » chip of an option card */
const capRecChip = (c, k) => (capRec(c) === k ? `<span class="chip rec">${T('Recommended')}</span>` : '');
/* of two schedules for the same teams: the one with no empty court, then the one that ends sooner */
const capBetter = (x, y) => (x.holes > 0) - (y.holes > 0) || x.end - y.end;
/* Started after each change: the options are searched in the background, one schedule per tick, so typing stays fluid.
   More teams nearly always means a later end, so the largest size that fits is found by halving (a few schedules), then the two sizes
   above it are tried too (11 teams in pools of 3-4-4 can fit where 12 does not, and 10 in 3-3-4 ends sooner than 9 in 4-5), then smaller ones. */
/* Do the maximums fit in the day? null when they do. Asked before registration opens: after that, the teams know the format. */
function capCheck(ev) {
  const s = capStatusNow(ev);
  return s && (s.far || s.over) ? s : null;
} /* 18.68: the same trial as the status bar, kept until the settings change */
function capKick(key) {
  const src = capSrc(key);
  if (!src) {
    ui.cap = null;
    return;
  }
  let c = ui.cap;
  const curKey = src.cur.join();
  if (c && c.key === key && c.sig === src.sig && !c.halted) {
    if (c.curKey === curKey) {
      capDraw();
      return;
    }
    c.cur = src.cur;
    c.curKey = curKey;
    c.curR = null;
    c.curDone = false;
    c.run = true;
    c.t0 = Date.now();
  } /* only the maximums changed: the options stay */ else {
    /* 18.54 (Rayan's video: a tap on « How they are guaranteed » emptied the card, then the options came back one by one and the page jumped).
     The options of the same tournament stay on screen, dimmed, until the new ones are all found, then they change at once. */
    const was = c && c.key === key ? (c.run ? c.was : c) : null;
    c = ui.cap = {
      key,
      sig: src.sig,
      cur: src.cur,
      curKey,
      opts: [],
      res: {},
      part: {},
      curR: null,
      run: true,
      pick: null /* nothing picked: the recommended option (capRec) */,
      todo: null,
      built: 0,
      was,
      t0: Date.now()
    };
  }
  c.min = src.min;
  capDraw();
  clearTimeout(capKick.t);
  const modes = src.min ? (src.way ? [src.way] : ['po', 'pool']) : [''],
    keeps = r => !!r && !r.over && r.gu.every((g, i) => g[0] >= r.mins[i]); /* fits in the day and keeps the promise in every category */
  /* One schedule tried with these team counts (one per category).
     18.67 (Rayan: « si une option laisse des terrains vides, active les arbitres d'une autre poule; et ne plus proposer de terrain
     vide »): an option with courts empty during the pools is tried again with referees from another pool, kept when it fills them
     without ending later. Not for a draft: « Use » could not carry the switch; not counted in the search budget (review of 18.67).
     18.118 (more: more teams in one category): also tried again when it does not fit (6/6/8 ended at 17:05, at 17:00 with them). */
  const trial = (s2, counts, md, more) => {
    const r = capProbe(s2.mk, counts, false, md),
      fits = keeps(r);
    if (key === 'ne' || (r && r.ro) || (fits ? !r.holes : !more)) return r;
    const r2 = capProbe(
      () => {
        const e = s2.mk();
        e.rules = Object.assign({}, e.rules, { refOther: true });
        return e;
      },
      counts,
      false,
      md
    );
    if (!fits) return r2;
    return keeps(r2) && r2.holes < r.holes && r2.end <= r.end && r2.noRef <= r.noRef ? r2 : r;
  };
  /* 18.118 (Rayan: « on a tellement d'espace… 2 équipes de plus dans une seule catégorie »). Once the equal sizes are known, each
     category is tried with 2 teams more than the best equal size (1 more when 2 do not fit), the others staying at that size. Each one
     that fits joins one more option, where the organizer chooses the category that gets the extra teams. One trial per tick. */
  const plusStep = s2 => {
    const best = c.opts[0];
    if (!c.plusL) {
      c.plus = [];
      c.plusL = c.cur.length > 1 && best && !capThin(c, best) ? c.cur.map((_, i) => [i, 2]) : [];
    }
    const t = c.plusL.shift();
    if (!t) return false;
    const [i, more] = t,
      counts = c.cur.map((_, j) => best.nPer + (j === i ? more : 0)),
      r = modes
        .map(md => trial(s2, counts, md, true))
        .filter(keeps)
        .sort(capBetter)[0];
    if (r) c.plus.push(Object.assign(r, { nPer: best.nPer, counts, plus: i }));
    else if (more === 2) c.plusL.unshift([i, 1]);
    return true;
  };
  const next = () => {
    const L = c.todo,
      fit = i => c.res[L[i]];
    if (!L.length || c.built >= 16 * modes.length) return null;
    const b = (c.bs = c.bs || { lo: 0, hi: L.length - 1, done: false });
    while (!b.done) {
      if (b.lo >= b.hi) {
        b.done = true;
        break;
      }
      const mid = (b.lo + b.hi) >> 1,
        r = fit(mid);
      if (r === undefined) return L[mid];
      if (r) b.hi = mid;
      else b.lo = mid + 1;
    }
    if (fit(b.lo) === undefined) return L[b.lo];
    for (const i of [b.lo - 1, b.lo - 2]) if (i >= 0 && fit(i) === undefined) return L[i];
    /* 18.61 (Test 5 with consolation: 6 teams found, but 8, 12 and 16 fit while 10 and 14 do not). What fits is not always "fewer is
       better": sizes that split into even pools are tried above the one found, larger and larger, until two in a row do not fit. */
    {
      let fails = 0;
      for (let i = b.lo - 1; i >= 0; i--) {
        const n = L[i];
        if (n % 4 && n % 5 && n % 6) continue;
        const v = fit(i);
        if (v === undefined) {
          if (fails >= 2) break;
          return n;
        }
        fails = v ? 0 : fails + 1;
      }
    }
    if (L.filter(n => c.res[n]).length >= 3) return null;
    for (let i = b.lo + 1; i < L.length; i++) if (fit(i) === undefined) return L[i];
    return null;
  };
  const step = () => {
    if (ui.cap !== c) return;
    if (!$('#capBox') && !c.bg) {
      c.halted = true;
      return;
    }
    /* left the page mid-search: the next visit starts it again */ const s2 = capSrc(key);
    if (!s2) return;
    if (s2.sig !== c.sig || s2.cur.join() !== c.curKey) {
      if (c.bg) {
        capKick(key);
        if (ui.cap) ui.cap.bg = true;
      }
      return;
    }
    /* 18.81: in the background even when the card is on screen (Categories) */ /* review of 18.74: the organizer edits Categories right after creating; the background search starts over instead of ending */ const nC =
      c.cur.length;
    if (!c.todo) {
      const d0 = capProbe(
        s2.mk,
        c.cur.map(() => 3),
        true
      );
      if (!d0) {
        c.run = false;
        c.was = null;
        capDraw();
        return;
      }
      c.info = d0;
      c.todo = [];
      for (let n = Math.min(40, Math.max(3, Math.floor(d0.room / nC))); n >= 3; n--) {
        const d = capProbe(
          s2.mk,
          c.cur.map(() => n),
          true,
          modes[0]
        );
        if (d && d.pool <= d.room) c.todo.push(n);
      }
    } else {
      const n = next();
      if (n !== null) {
        const tr = (c.part[n] = c.part[n] || []),
          md = modes[tr.length];
        const r = trial(
          s2,
          c.cur.map(() => n),
          md
        );
        c.built++;
        tr.push(keeps(r) ? Object.assign(r, { nPer: n }) : false);
        if (tr.length === modes.length) {
          c.res[n] = tr.filter(Boolean).sort(capBetter)[0] || false;
          const all = c.todo.filter(k => c.res[k]).map(k => c.res[k]),
            full = all.filter(x => !x.holes);
          c.opts = (full.length ? full : all).slice(0, 3);
        }
      } else if (plusStep(s2)) {
        /* one more trial with more teams in one category (18.118) */
      } else if (!c.curDone) {
        c.curDone = true;
        const same = c.opts.concat(c.plus || []).find(o => capCounts(o, nC).join() === c.curKey);
        /* 18.118 opened the card on the option the maximums already follow; 18.134 (Rayan: « Il faut que ça sélectionne
           automatiquement l'option recommandé, j'ai rien cliqué et ça a choisi pour moi la 2e option »): it stays on the
           recommended one (capRec) until the organizer picks */
        if (!same) {
          const ev0 = key === 'ne' ? null : evById(key),
            st = ev0 ? capStatusNow(ev0) : null; /* one trial of the current maximums, shared with the status bar (review of 18.68) */
          if (st) c.curR = st.none ? null : st;
          else {
            const d = capProbe(s2.mk, c.cur, true);
            if (d && d.pool > d.room * 1.3) c.curR = { far: true, pool: d.pool, room: Math.floor(d.room) };
            else c.curR = capProbe(s2.mk, c.cur);
          }
        }
      } else {
        c.run = false;
        c.was = null;
        const ev = key === 'ne' ? null : evById(key),
          best = c.opts[0];
        /* maximums nobody typed yet follow what fits in the day (the organizer sees it and can change them) */
        if (
          ev &&
          best &&
          !capThin(c, best) &&
          !ev.regOpen &&
          !ev.started &&
          ev.divs.every(d => d.maxAuto && !d.teams.length) &&
          ev.divs.some(d => d.max !== best.nPer)
        ) {
          /* 18.141: right after a change the app suggested, this follows from it: its banner stays and says it */
          const chg = ui.chg && ui.chg.key === ev.id && ui.chg.sig === jSig(ev) ? ui.chg : null;
          ev.divs.forEach(d => {
            d.max = best.nPer;
            if (best.mode) d.minMode = best.mode;
          });
          if (best.ro) ev.rules.refOther = true;
          if (chg) {
            chg.says.push(T('Team maximum set to {0} per category: what fits in the day.', best.nPer));
            chg.sig = jSig(ev);
          }
          c.auto = best.nPer;
          if (c.bg && !$('#capBox')) {
            renderSoon();
            toast(T('Team maximum set to {0} per category: what fits in the day. You can change it in Categories.', best.nPer));
            return;
          }
          render();
          return;
        } /* what is announced is what gets played: the switch too (review of 18.67) */
        capDraw();
        return;
      }
    }
    capDraw();
    capKick.t = setTimeout(step, c.bg && !$('#capBox') ? 120 : 0);
  }; /* in the background, leave room for typing between two trials */
  capKick.t = setTimeout(step, 300);
}
const capDur = ms => {
  const m = Math.round(ms / MIN);
  return m < 60 ? m + ' min' : Math.floor(m / 60) + ' h' + (m % 60 ? ' ' + pad(m % 60) : '');
};
/* 18.54 (Rayan: the header read « TER TER TER » on a phone): a column is too narrow for « Court 7 », so it shows the number alone.
   Rayan, 26 Dec. 2026 (« une légende partout où il y a un code de couleur »): the key this preview had under it (a square and a
   name per category, « 1, 2, 3 : terrains. A, B, C : poules ») gave way to the legend of every grid (js/legend.js): the numbers sit
   under the bands and the pools' letters are in the cells. */
function capGrid(r, names) {
  names = names && names.length === r.names.length ? names : r.names;
  const short = l => (LANG === 'fr' ? String(l).replace(/^SF/, 'DF') : String(l)),
    cats = names.map(name => ({ name }));
  return r.days
    .map((dy, di) => {
      const cells = r.cells.filter(x => x.s >= dy.s - 1 && (di === r.days.length - 1 || x.s < dy.s + DAY - (dy.s - midnight(dy.s))));
      /* the last day keeps what runs past midnight */ if (!cells.length) return '';
      const nC = Math.max(dy.courts, ...cells.map(x => x.c + 1)),
        t0 = dy.s,
        t1 = Math.max(dy.e, ...cells.map(x => x.e)),
        mins = (t1 - t0) / MIN,
        H = Math.round(Math.min(460, Math.max(240, mins * 0.56))),
        y = t => (((t - t0) / MIN) * H) / mins;
      const hrs = [];
      for (let t = Math.ceil(t0 / HOUR) * HOUR; t <= t1; t += HOUR) hrs.push(t);
      const LG = legendOf(cells, cats, { n: nC, gut: '46px', inset: 19, l: 0, r: 3 });
      return (
        `${r.days.length > 1 ? `<b class="small">${T('Day {0}', di + 1)}</b>` : ''}<div class="lgw">${LG.top}<div class="capg">` +
        `${LG.band}<div class="capg-h"><span></span>` +
        `${Array.from({ length: nC }, (_, i) => `<span title="${T('Court {0}', i + 1)}">${i + 1}</span>`).join('')}` +
        `</div>
      <div class="capg-b" style="height:${H + 16}px;--n:${nC}">` +
        `${hrs.map(t => `<i class="capg-l" style="top:${y(t).toFixed(1)}px"><em>${fTime(t)}</em></i>`).join('')}` +
        `
        ${t1 > dy.e ? `<i class="capg-l bad" style="top:${y(dy.e).toFixed(1)}px"></i>` : ''}
        ` +
        `${cells
          .map(x => {
            const h = Math.max(6, y(x.e) - y(x.s) - 2);
            return (
              `<b class="capg-c${x.pool ? '' : ' po'}" style="--pc:${catHue(x.di)};top:${y(x.s).toFixed(1)}px;height:` +
              `${h.toFixed(1)}px;left:calc(46px + ${x.c} * (100% - 46px) / ${nC});width:calc((100% - 46px) / ${nC}` +
              ` - 3px)" title="${esc(names[x.di])} · ${x.pool ? T('Pool {0}', x.pool) : esc(short(x.label))} · ${fTime(x.s)}` +
              `">${h >= 13 ? (x.pool ? esc(x.pool) : esc(short(x.label))) : ''}</b>`
            );
          })
          .join('')}` +
        `</div></div>${LG.bottom}</div>`
      );
    })
    .join('');
}
/* 18.54 (Rayan: « quand ça fait n'importe quoi comme ça, pourquoi pas juste dire impossible »). With a promise too high for the day, the best
   option was a tiny tournament with most courts empty. When the matches of the best option fill less than 40 % of the court time, the card
   says it is not possible and why, instead of showing that schedule; the maximums are not set from it. Not when the best option is the
   largest size the search tries (a big day simply not filled). */
const capThin = (c, r) =>
  !!(
    c.min &&
    r &&
    c.todo &&
    r.nPer < c.todo[0] &&
    r.cells.reduce((a, x) => a + x.e - x.s, 0) < 0.4 * r.days.reduce((a, d) => a + (d.e - d.s) * d.courts, 0)
  );
function capDraw() {
  const box = $('#capBox');
  if (!box || !ui.cap) return;
  const h = capHtml();
  morph(box, h); /* in place: an unchanged option card stays, a picked one animates (18.105) */
  const strip = $('#capStrip'),
    ev = evById(ui.cap.key);
  if (strip && ev && strip.classList.contains('hold') && !capStripWaits(ev)) {
    strip.outerHTML = capStrip(ev); /* the options are all found: the strip comes in (18.140) */
    $('#capStrip')?.classList.add('capin');
  }
}
function capHtml(c = ui.cap) {
  const w =
    c.run && c.was; /* while the options are worked out again: the old ones stay under the loading bar; an old « not possible » does not */
  if (w && w.opts.length && !capThin(w, w.opts[0]))
    return loading(T('Working out what fits in the day…'), c.t0) + `<div class="capwait" aria-busy="true" inert>${capHtml(w)}</div>`;
  const inf = c.info,
    o = capOpt(c),
    nC = c.cur.length,
    names = c.key === 'ne' ? null : ((evById(c.key) || {}).divs || []).map(d => d.name);
  const line = r => {
    const pl = r.pools.every(x => x.join() === r.pools[0].join()) ? r.pools[0] : null,
      mn = Math.min(...r.per.map(x => x[0])),
      mx = Math.max(...r.per.map(x => x[1]));
    return [
      pl
        ? pl.length === 1
          ? T('One pool of {0}', pl[0])
          : T(
              'Pools of {0}',
              pl
                .slice()
                .sort((a, b) => a - b)
                .join('-')
            )
        : '',
      r.gu.every(g => g[1])
        ? (mn === mx ? T('{0} pool matches + 1 playoff match', mn) : T('{0} to {1} pool matches + 1 playoff match', mn, mx)) +
          ' (' +
          (r.gu.some(g => g[2]) ? T('with consolation') : T('no consolation')) +
          ')'
        : mn === mx
          ? T('{0} pool matches per team', mn)
          : T('{0} to {1} pool matches per team', mn, mx),
      r.ro && !refWide(evById(c.key)) ? T('referees from another pool') : '',
      T('final over at {0}', fTime(r.end)),
      r.early ? T('or {0} to finish earlier, the categories less grouped', fTime(r.early)) : ''
    ]
      .filter(Boolean)
      .join(' · ');
  };
  const per = n => (nC === 1 ? T(n === 1 ? '1 team' : '{0} teams', n) : T('{0} teams per category', n));
  const catOf = (r, i) => esc((names || r.names)[i]),
    title = r => ('plus' in r ? T('{0} teams per category, {1} in {2}', r.nPer, r.counts[r.plus], catOf(r, r.plus)) : per(r.nPer));
  let h = inf
    ? `<div class="muted small">` +
      `${inf.days.map(d => `${d.courts === 1 ? T('1 court') : T('{0} courts', d.courts)} · ${fTime(d.s)} – ${fTime(d.e)}`).join(' / ')}` +
      ` · ${T('{0}-minute matches', inf.slot)}</div>`
    : '';
  const consOn =
    c.key !== 'ne' &&
    ((evById(c.key) || {}).divs || []).some(
      d => consSeats(d) > 1
    ); /* 18.61 (Test 5): the consolation was the real cause, the message blamed the guaranteed matches */
  if (!c.run && capThin(c, c.opts[0]))
    return (
      h +
      (`<div class="banner bad" style="flex-direction:column;align-items:flex-start"><span>` +
        `${consOn ? T('Not possible with the consolation brackets: the day only holds {0} teams per category. Turn the consolation off in Category formats (or make it smaller), lower the guaranteed matches, or add hours.', c.opts[0].nPer) : T('Not possible with {0} guaranteed matches: the day only holds {1} teams per category and most of the courts stay empty, because each team would play or referee almost all day. Lower the guaranteed matches, add hours or shorten the matches.', c.min, c.opts[0].nPer)}` +
        `</span>${c.key !== 'ne' ? `<button class="btn sm" data-act="capFit" style="margin-top:6px">${T('Find how to make it fit')}</button>` : ''}` +
        `</div>`)
    ); /* Rayan, 11 Dec.: the « how to make the day fit » button belongs under « not possible » too */
  if (!c.opts.length)
    h += c.run
      ? loading(T('Working out what fits in the day…'), c.t0) + skel(3)
      : `<div class="banner bad">` +
        `${c.min ? T('No number of teams gives every team {0} matches in this day. Lower the guaranteed matches, add courts or hours, or shorten the matches.', c.min) : T('Not even 3 teams per category fit in this day. Add courts or hours, or shorten the matches.')}` +
        `</div>`;
  else {
    h +=
      `<div class="stack" style="gap:6px">` +
      capPlusCard(c, o, title, line, catOf) /* the recommended one first (18.129) */ +
      `${c.opts.map((r, i) => `<button class="rcard ${o === r ? 'on' : ''}" data-act="capPick" data-i="${i}"><span class="rdot"></span>` + `<span class="grow">${capRecChip(c, i)}<b>${per(r.nPer)}</b><span class="tm2">${line(r)}</span></span></button>`).join('')}` +
      `</div>`;
    if (c.run) h += loading(T('Looking for other options…'), c.t0);
    /* 18.50 (Muse, audit 18.49: "Use 6" on a category with 10 teams said "Maximums updated" and changed nothing). Registered teams are
       never removed, so an option smaller than a category's teams cannot be used: say so instead of offering the button. */
    const counts = capCounts(o, nC),
      same = counts.join() === c.curKey,
      regd = Math.max(
        0,
        ...((c.key !== 'ne' && evById(c.key)) || { divs: [] }).divs.map((d, i) => (d.teams.length > counts[i] ? d.teams.length : 0))
      );
    const roOff =
      o.ro && c.key !== 'ne' && !refWide(evById(c.key)); /* 18.67: the option needs referees from another pool: the button turns them on */
    h +=
      same && !roOff
        ? `<div class="muted small">✓ ${T('The maximums match this option.')}</div>`
        : regd
          ? `<div class="muted small">${T('{0} teams are already registered in a category: this option is for fewer teams.', regd)}</div>`
          : `<button class="btn" data-act="capUse">` +
            `${(roOff && same) || 'plus' in o ? T('Use this option') : nC === 1 ? T('Use {0} as the maximum', o.nPer) : T('Use {0} per category', o.nPer)}` +
            `</button>`;
  }
  if (c.auto && c.cur.every(x => x === c.auto))
    h +=
      `<div class="banner">` +
      `${T('The maximums were set to {0} per category: that is what fits in your day. Change them if you want.', c.auto)}` +
      `</div>`;
  const cr = c.curR,
    curTxt = c.cur.join(' + ');
  if (cr && cr.far)
    h +=
      `<div class="banner bad">` +
      `${T('With the current maximums ({0}): far too many matches for the day ({1} pool matches for about {2} places).', curTxt, cr.pool, cr.room)}` +
      `</div>`;
  else if (cr)
    h += cr.over
      ? `<div class="banner bad" style="flex-direction:column;align-items:flex-start"><span>` +
        `${T('With the current maximums ({0}): the final would end at {1}, {2} after closing time.', curTxt, fTime(cr.end), capDur(cr.over))}` +
        `</span>${c.key !== 'ne' ? `<button class="btn sm" data-act="capFit" style="margin-top:6px">${T('Find how to make it fit')}</button>` : ''}` +
        `</div>`
      : `<div class="banner">${T('With the current maximums ({0}): final over at {1}.', curTxt, fTime(cr.end))}</div>`;
  return capFoot(h, o, title, names);
}
/* The end of the card: what the option leaves empty, and the example of the day it gives: « Pourquoi cet horaire » on it once it
   is built (18.141, jCapCard in js/justify.js), the plain grid meanwhile */
function capFoot(h, o, title, names) {
  if (o && o.idle)
    h +=
      `<div class="banner">` +
      `${o.idle === 1 ? T('1 court stays empty with this option: the referees are the limit, not the courts (a team cannot play and referee at the same time).') : T('{0} courts stay empty with this option: the referees are the limit, not the courts (a team cannot play and referee at the same time).', o.idle)}` +
      `</div>`;
  if (!o) return h;
  const lbl = `${T('Example of the day')} · ${title(o)}`,
    body = `${jCapCard(ui.cap, o) || capGrid(o, names)}${explain(T('Estimated with the real schedule generator and your playoff settings (brackets, consolation, formats). The real schedule depends on the teams registered.'))}`;
  /* 18.144 (Rayan: the comparison table « dans Capacité » too): the choices this example made, read only */
  const tab = o.rep ? choicesTable(null, o.rep, true) : '';
  return (
    h +
    `<span class="label" style="margin-top:4px">${lbl}</span>${body}` +
    (tab ? `<span class="label" style="margin-top:8px">${T('Choices made for this schedule')}</span>${tab}` : '')
  );
}
/* 18.118 (Rayan: « quand c'est inégal, il peut choisir la catégorie qui aura plus d'équipes »): the option with more teams in one
   category, then, once it is picked, the categories it can go to (each one tried, see plusStep in capKick). */
function capPlusCard(c, o, title, line, catOf) {
  const P = c.plus || [];
  if (!P.length) return '';
  const r = o && 'plus' in o ? o : P[0];
  return (
    `<button class="rcard ${r === o ? 'on' : ''}" data-act="capPick" data-i="p"><span class="rdot"></span>` +
    `<span class="grow">${capRecChip(c, 'p')}<b>${title(r)}</b><span class="tm2">${line(r)}</span></span></button>` +
    (r === o && P.length > 1
      ? `<span class="lbl">${T('Which category gets more teams?')}</span>` +
        pick(
          'capPlus',
          P.map(x => [x.plus, catOf(x, x.plus), T('{0} teams', x.counts[x.plus])]),
          o.plus
        )
      : '')
  );
}

/* 18.61: the « Make the day fit » window, drawn again after each schedule tried (see fitStart in js/tournament.js). */
/* Review of 18.61: rebuilding the window on every probe swallowed a tap on « Apply » that spanned a redraw. Between two probes that
   change nothing shown, only the progress line is updated. */
function fitDraw() {
  const f = ui.fit,
    res = fitResults(f),
    k = JSON.stringify([f.run, f.base && f.base.end, res.map(r => r.set.join() + '@' + r.end)]),
    el = $('#fitbox .loading');
  if (fitDraw.held && k !== f.drawn) f.later = true;
  if ((k === f.drawn || fitDraw.held) && el) {
    el.classList.toggle('on', Date.now() - f.at > 400);
    el.querySelector('span').textContent = T('Trying the changes an organizer would make ({0} of {1})…', f.done, f.total);
    return;
  }
  if (fitDraw.held) {
    f.later = true;
    return;
  }
  f.later = false;
  fitModal();
}
/* a finger or mouse button held on the window: a new result waits until it is lifted, so the tap it started still lands; what waited is
   drawn just after the click (review of 18.61: the last redraw, once the search ends, too) */
['pointerdown', 'pointerup', 'pointercancel'].forEach(t =>
  document.addEventListener(
    t,
    e => {
      fitDraw.held = t === 'pointerdown' && !!e.target.closest?.('#fitbox');
      if (!fitDraw.held && ui.fit && ui.fit.later)
        setTimeout(() => {
          if (ui.fit && ui.fit.later && $('#fitbox')) fitDraw();
        }, 60);
    },
    true
  )
);
function fitModal() {
  const f = ui.fit,
    ev = f && evById(f.key);
  if (!ev) return;
  const close = at(dayTs(ev, ev.days - 1), dayCfg(ev, ev.days - 1).end),
    base = f.base,
    res = fitResults(f),
    late = base && base.end > close ? base.end - close : 0;
  const card = (r, i) =>
    `<div class="fitopt${i ? '' : ' on'}"><div class="grow stack" style="gap:4px">` +
    `${i ? '' : `<span class="chip acc" style="align-self:flex-start">${T('Recommended')}</span>`}${r.set
      .flatMap(k => f.L[k].say().split(' · '))
      .map(t => `<span>${t}</span>`)
      .join('')}` +
    `<span class="muted small">${T('Ends at {0}', fTime(r.end))}</span></div><button class="btn sm ` +
    `${i ? '' : 'primary'}" data-act="fitApply" data-i="${i}">${T('Apply')}</button></div>`;
  const best = f.single.filter(r => base && r.end < base.end).sort((a, b) => a.end - b.end)[0];
  const lateTo = base ? Math.ceil(base.end / (5 * MIN)) * 5 * MIN : 0,
    lateOk = late && dIn(lateTo) === dIn(close); /* 18.135: never « close at 9:00 » the next morning, when the day runs past midnight */
  const h =
    `<div class="row between"><h2>${T('Make the day fit')}</h2><button class="btn ghost sm" data-act="close">` +
    `${T('Close')}</button></div><div id="fitbox" class="stack" style="gap:10px">
    ` +
    `${base ? `<p class="small muted" style="margin:0">` + `${late ? T('Now the day ends at {0}, {1} after closing time.', fTime(base.end), capDur(late)) : T('Now the day ends at {0}, before closing time.', fTime(base.end))}` + ` ${T('The changes that bother the teams the least come first. Each one was tried on your tournament.')}</p>` : ''}` +
    `
    ${f.run ? loading(T('Trying the changes an organizer would make ({0} of {1})…', f.done, f.total), f.at) : ''}` +
    `
    ${best && !f.run ? `<span class="small"><b>${T('Biggest gain alone:')}</b> ${f.L[best.set[0]].say()} (` + `${T('{0} earlier', capDur(base.end - best.end))})</span>` : ''}` +
    `
    ${res.length ? `<div class="stack" style="gap:8px">${res.map(card).join('')}</div>` : !f.run ? `<div class="banner warn">` + `${T('Nothing tried makes the day fit. Add a court or hours, or remove a category.')}` + `</div>` : ''}` +
    `
    ${!f.run && lateOk ? `<div class="fitopt"><span class="grow">${T('Close at {0} instead of {1}', fTime(lateTo), fTime(close))}` + `</span><button class="btn sm" data-act="fitApply" data-i="close">${T('Apply')}</button></div>` : ''}` +
    `</div>`;
  f.drawn = JSON.stringify([f.run, base && base.end, res.map(r => r.set.join() + '@' + r.end)]);
  modal(h);
}
/* Referee coverage: try 1 and 2 courts per referee team and recommend the smallest that leaves no match without a referee. */
const simCache = {};
function refMissing(ev, cap, known) {
  const key = [
    ev.id,
    cap,
    sig(ev),
    JSON.stringify([
      ev.dayCfg,
      ev.slot,
      ev.days,
      maxPlay(ev),
      ev.rules.maxBreak,
      refWide(ev),
      ev.poDay,
      ev.divs.map(d => [
        d.poolCount,
        d.poolSize,
        d.gamesPer,
        d.advAll,
        d.consAll,
        d.adv,
        d.cons,
        d.consAdv,
        d.poMode,
        d.advAll,
        d.consAll,
        d.pools.map(p => p.teams.join())
      ]),
      refPair(ev)
    ])
  ].join('|');
  if (key in simCache) return simCache[key];
  if (known !== undefined) {
    if (known === true) return null;
    return (simCache[key] = known);
  } /* true: only what is known; a number: what the real schedule just gave */
  /* the trial schedule must leave no trace: deep copies of the matches and the event are put back, and nothing is saved meanwhile */
  simRunning = true;
  try {
    return simulate({ ev, deep: true }, () => {
      ev.rules.refCourts = cap;
      buildEvent(ev, 3);
      return (simCache[key] = S.matches.filter(m => m.ev === ev.id && noRefM(m)).length);
    });
  } finally {
    simRunning = false;
  }
}
function refAdvice(ev) {
  if (!ev.divs.some(d => d.teams.length >= 2)) return '';
  /* « each team takes 2 courts » (JF, 12 Dec.): 2 courts is the least the organizer can choose, so 1 court is never recommended */
  const m1 = refPair(ev) ? 1 : refMissing(ev, 1, true);
  if (m1 === null) return '';
  const rec = m1 === 0 ? 1 : 2;
  if (!ev.rules.refSet && !S.matches.some(m => m.ev === ev.id) && ev.rules.refCourts !== rec) ev.rules.refCourts = rec; // start from the recommendation
  let m2 = m1 ? refMissing(ev, 2, true) : 0;
  if (m2 === null) m2 = 0;
  const cur = refCap(ev),
    txt =
      m1 === 0
        ? T('Recommended: each referee team covers 1 court at a time. There are enough free teams to referee every match.')
        : m2
          ? T(
              'Not enough free teams: even when a team referees 2 courts at once, {0} matches have no referee. Use fewer courts at the same time or assign them by hand.',
              m2
            )
          : T('Recommended: a referee team may cover 2 courts at once. With 1 court each, {0} matches would have no referee.', m1);
  const more =
    cur > rec ? ' ' + T('Are you sure? With {0} courts, one team referees several matches at once while other teams sit free.', cur) : '';
  return `<div class="banner ${m2 ? 'bad' : (m1 && cur === 1) || cur > rec ? 'warn' : 'good'}">${txt}${more}</div>`;
}
/* Create a tournament: blank, from a template, or copied from an earlier tournament. */
function srcOf(from) {
  if (!from) return null;
  const [k, id] = from.split(':');
  if (k === 'tpl') return (S.templates || []).find(t => t.id === id)?.data || null;
  const e = evById(id);
  return e ? settingsOf(e) : null;
}

/* Morning-of page: every team with the two actions an organizer needs when someone is late or missing. */
function absentHtml(ev) {
  const sched = S.matches.some(m => m.ev === ev.id);
  return (
    `${explain(T('Late: the team plays and referees only after the time you set. Absent: the team is removed and the schedule is adjusted with as few changes as possible.'))}` +
    ev.divs
      .map(
        d =>
          `<section class="card stack"><h2>${esc(d.name)}</h2><div class="list">` +
          `${d.teams.map(t => `<div class="row between abrow"><span class="grow">` + `${tl(t)}${team(t).notBefore ? ` <span class="chip warn">${T('from {0}', team(t).notBefore.replace(':', ' h '))}</span>` : ''}` + `</span><span class="row" style="gap:6px"><button class="btn sm" data-act="lateT" data-t="${t}">` + `${T('Arrives later')}</button>` + `${sched && !isFinished(ev) && S.matches.some(m => m.ev === ev.id && [m.home, m.away, m.ref].includes(t)) ? `<button class="btn sm danger" data-act="withdraw" data-t="${t}">${T('Absent')}</button>` : ''}` + `</span></div>`).join('') || `<span class="hint">${T('No teams yet.')}</span>`}` +
          `</div></section>`
      )
      .join('')
  );
}

/* Default date for a new tournament: the first Saturday at least four weeks away (time to fill the teams). */
function satAhead() {
  const d = new Date(midnight(Date.now()) + 28 * DAY + 12 * HOUR);
  d.setDate(d.getDate() + ((6 - d.getDay() + 7) % 7));
  return midnight(d.getTime());
}

/* A sequence edited by hand: played on the pool's own courts, which teams play too many in a row or wait 3 matches in a row? */
function seqWarn(d, p, ms, ev) {
  const k = Math.max(1, Math.floor(p.teams.length / 3)),
    at = {};
  ms.forEach(([a, b], i) => [a, b].forEach(t => (at[t] = at[t] || []).push(Math.floor(i / k))));
  const maxP = maxPlay(ev),
    out = [];
  p.teams.forEach(t => {
    const l = (at[t] || []).sort((x, y) => x - y);
    let run = 1,
      bad = '';
    for (let i = 1; i < l.length; i++) {
      if (l[i] === l[i - 1] + 1) {
        if (++run > maxP) bad = T('{0} matches in a row (max {1})', run, maxP);
      } else {
        run = 1;
      }
    }
    if (bad) out.push(`${esc(tName(t))} · ${bad}`);
  });
  return out.length
    ? `<div class="banner warn" style="flex-direction:column;align-items:flex-start"><b>` +
        `${T('This order breaks the rest rules:')}</b>${out.map(x => `<span class="small">${x}</span>`).join('')}` +
        `</div>`
    : '';
}
/* Teams page: the solo players of each category, with their number, and a team to put each one in (18.51). */
function faOrgHtml(ev) {
  if (ev.started) return '';
  faKick(ev);
  const fs = faFree(ev);
  if (!fs.length && !ev.regOpen) return '';
  return (
    `<section class="card stack"><h2>${T('Solo players')}</h2>` +
    `${explain(T('Players who signed up alone. Recruit one into a team of the same category: the player is notified.'))}` +
    `
   ${
     !fs.length
       ? `<div class="muted small">${T('No solo players yet.')}</div>`
       : ev.divs
           .map(d => {
             const L = fs.filter(f => f.div_id === d.id);
             if (!L.length) return '';
             return (
               `<div class="stack" style="gap:2px"><span class="lbl">${esc(d.name)}</span>` +
               `${L.map(f => faRow(ev, f, d.teams.length ? `<select id="fat-${f.user_id}" aria-label="${T('Recruit into')}">` + `${d.teams.map(t => `<option value="${t}">${esc(team(t).name)}</option>`).join('')}</select>` + `<button class="btn sm primary" data-act="faRec" data-ev="${ev.id}" data-u="${f.user_id}">${T('Recruit')}` + `</button>` : `<span class="muted small">${T('No team in this category yet.')}</span>`)).join('')}` +
               `</div>`
             );
           })
           .join('')
   }` +
    `</section>`
  );
}
