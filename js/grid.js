/* Sideout · js/grid.js
   The schedule grid: drawing, the rules for moving a match by hand, drag and drop.
   Plain scripts loaded in order by index.html: everything declared at the top level is shared by all the files. */
/* ============ Schedule grid: times down, courts across; team colors; drag & drop ============ */

const TEAM_COL = [
  '#2f6fde',
  '#e0752d',
  '#1a9d5a',
  '#c2417e',
  '#0e98b6',
  '#c9a114',
  '#7b5bd6',
  '#d24a4a',
  '#4f8a2b',
  '#8c6a48',
  '#e05fb0',
  '#3aa39a',
  '#9a9a2a',
  '#5a7fa8',
  '#d48a1e',
  '#6c6c80'
];
const divIdx = d => {
  const e = S.events.find(x => x.divs.includes(d));
  return e ? Math.max(0, e.divs.indexOf(d)) : 0;
};
const poolColor = (d, pid) => {
  const [h, s] = DIV_HUE[divIdx(d) % DIV_HUE.length],
    n = Math.max(1, d.pools.length),
    i = Math.max(
      0,
      d.pools.findIndex(p => p.id === pid)
    );
  return `hsl(${h} ${s}% ${n === 1 ? 46 : Math.round(30 + (i * 36) / (n - 1))}%)`;
};
/* 18.25: the shade of a cell. The colour alone was washed out by the light background (every pool of a category looked the same):
   each pool now has its own strength of the category's colour, pool A the lightest, and the playoffs the strongest. */
const poolTint = (d, pid) => {
  const n = Math.max(1, d.pools.length),
    i = Math.max(
      0,
      d.pools.findIndex(p => p.id === pid)
    );
  return n === 1 ? 26 : Math.round(14 + i * Math.min(12, 30 / (n - 1)));
};
const cellTint = (d, m) => `--pc:${catHue(divIdx(d))};--pt:${m.stage === 'pool' ? poolTint(d, m.pool) : 54}%`;
const teamColor = t => {
  const T0 = team(t);
  if (!T0) return 'var(--muted)';
  const d = evById(T0.ev)?.divs.find(x => x.id === T0.div);
  const i = d ? d.teams.concat(d.wait).indexOf(t) : 0;
  return TEAM_COL[Math.max(0, i) % TEAM_COL.length];
};
const tdot = t => `<i class="tdot" style="background:${teamColor(t)}"></i>`;
/* 18.111 (Rayan: « cliquer sur le match au lieu de cliquer sur les équipes »): a team name on a card is plain text, so a tap anywhere on
   the card opens the match. A team's matches are one tap away in the legend above the grid, and its sheet from the match. */
function gTeam(m, k) {
  const t = m[k];
  return t
    ? `<span class="gt">${tdot(t)}<span>${esc(tName(t))}</span></span>`
    : `<span class="gt muted"><i class="tdot" style="background:var(--line)"></i>` +
        `${esc(slotLabel(m[k === 'home' ? 'hs' : 'as'], m))}</span>`;
}
/* legend: tap a team to see its matches (grid: highlighted; list: only its matches) */
function hlTeamOf(ev, ro) {
  const mineT = ev.divs.flatMap(d => d.teams).find(onTeam);
  return ui.hlTeam === undefined || (ui.hlTeam && team(ui.hlTeam)?.ev !== ev.id) ? (ro ? mineT : null) : ui.hlTeam;
}
function teamLegend(ev, divId, hlT, list) {
  const divs = ev.divs.filter(d => (!divId || d.id === divId) && d.teams.length);
  return (
    `<div class="glegend">` +
    `${divs.map(d => `${ev.divs.length > 1 ? `<span class="lbl">${esc(d.name)}</span>` : ''}<div class="gchips">` + `${d.teams.map(t => `<button class="gchip ${hlT === t ? 'on' : ''}" data-act="hlTeam" data-t="${t}">${tdot(t)}${esc(tName(t))}` + `</button>`).join('')}` + `</div>`).join('')}` +
    `
    ${hlT && team(hlT) ? `<span class="hint">${list ? T('Schedule of {0}: its matches and its referee duties.', esc(tName(hlT))) : T('{0}: solid outline = plays, dashed = referees.', esc(tName(hlT)))}` + ` <button class="btn ghost sm" data-act="hlTeam" data-t="">${T('Show all')}</button></span>` : `<span class="hint">${list ? T('Tap a team to see only its schedule.') : T('Tap a team to highlight its matches.')}` + `</span>`}` +
    `</div>`
  );
}
function gridHtml(ev, divId, ro) {
  /* circled in red: the matches past closing time. 18.129 (Rayan, 19 Dec. 2026: « 3 pauses de suite n'est pas un problème »): the
     teams with 3 breaks in a row are no longer circled (18.150: nor counted anywhere). */
  const over = ro ? null : overHours(ev);
  if (divId && !ev.divs.some(d => d.id === divId)) divId = '';
  const all = S.matches.filter(m => m.ev === ev.id && (!divId || m.div === divId)),
    slots = slotsOf(ev);
  const mineT = ev.divs.flatMap(d => d.teams).find(onTeam),
    hlT = ui.hlTeam === undefined || (ui.hlTeam && team(ui.hlTeam)?.ev !== ev.id) ? (ro ? mineT : null) : ui.hlTeam;
  let h = teamLegend(ev, divId, hlT, false);
  if (!ro && ui.undo && ui.undo.ev === ev.id)
    h +=
      `<div class="banner good"><span class="grow">${esc(ui.undo.msg)}</span>` +
      `<button class="btn sm" data-act="undoMove">${T('Undo')}</button></div>`;
  if (!ro) h += orderBanner(ev);
  for (let d = 0; d < ev.days; d++) {
    const day = dayTs(ev, d),
      dm = all.filter(m => schedDay(ev, m.start) === d),
      C = Math.max(dayCfg(ev, d).courts, ...dm.map(m => courtNo(m.court)));
    const lastM = dm.reduce((x, m) => Math.max(x, m.start), -Infinity),
      extra = slotMin(ev) * MIN;
    const firstM = dm.reduce((x, m) => Math.min(x, m.start), Infinity),
      pzAt = new Map(
        pausesOn(ev, d)
          .filter(p => p.s > firstM && p.s <= lastM && !dm.some(m => m.start === p.s))
          .map(p => [p.s, p])
      );
    const times = (
      ro
        ? [...new Set([...dm.map(m => m.start), ...pzAt.keys()])]
        : [
            ...new Set([
              ...slots.filter(s => s.day === d && !s.over && s.t <= lastM + extra).map(s => s.t),
              ...dm.map(m => m.start),
              ...pzAt.keys()
            ])
          ]
    ).sort((a, b) => a - b);
    if (!times.length) continue;
    const at2 = {};
    dm.forEach(m => (at2[m.start + '|' + m.court] = m));
    /* 18.62 (Rayan: « sur téléphone, je ne comprends absolument rien de qui joue où »; « une vue complète, large, medium ou small »). Four sizes:
       every court on the screen, or columns of 96 / 150 / 190 px that scroll sideways with the team names readable. Kept for next time. */
    const Z = ['full', 's', 'm', 'l'].includes(S.gridZoom) ? S.gridZoom : C <= 4 ? 'full' : 'm',
      fit = Z === 'full',
      colW = { s: 96, m: 150, l: 190 }[Z];
    /* 18.110 (Rayan: « pourquoi les matchs de poule changent de durée ? »). The grid had one row per start time, so a 30-min match
       looked short on one row and long when another category's start time (11 h 05) cut it in two. Now the grid is drawn to the
       time: one grid row per 5 minutes, every match as tall as it lasts, a gap as tall as it is. The rows are as small as they can be
       while the shortest match keeps room for its two teams (and, off « All courts », its category and referee). */
    const U = 5 * MIN,
      t0 = times[0],
      tEnd = Math.max(times[times.length - 1] + extra, ...dm.map(mEnd), ...[...pzAt.values()].map(p => p.e)),
      gut = fit ? '44px' : 'var(--gtw, 58px)',
      /* Rayan, 26 Dec. 2026 (« je sais pas c'est quelle couleur par catégorie »): the legend of the day's matches on screen, its
         band as the grid's first row so that it scrolls sideways with the courts (js/legend.js) */
      LG = legendOf(gridCells(ev.divs, dm), ev.divs, { n: C, gut, colW, inset: 2, l: fit ? 3 : 5, r: fit ? 2 : 4, shades: true }),
      /* the grid line at time t: line 1 is above the court names, and under the legend's band when there is one */
      line = t => Math.round((t - t0) / U) + 2 + LG.row,
      shortest = Math.min(slotMin(ev), ...dm.map(m => (mEnd(m) - m.start) / MIN)),
      rowPx = Math.min(fit ? 20 : 32, Math.max(fit ? 6 : 10, Math.ceil((fit ? 56 : 116) / Math.max(1, shortest / 5)))),
      nRows = Math.max(1, line(tEnd) - line(t0)),
      next = t => times.find(x => x > t) ?? t + extra,
      busy = (c, t) => dm.some(m => courtNo(m.court) === c && m.start < t && mEnd(m) > t);
    /* 18.148 (Rayan: an even time scale, « les heures sautées gardent leur place »): the hours down the side at a regular step on
       the clock (every 30 min, every hour when the rows are small), whatever the matches' start times; the time of each match is
       on its card's place in the scale. Before: a label at each start time, unevenly spaced. */
    const step = rowPx * 6 >= 24 ? 30 * MIN : 60 * MIN,
      dayAt = midnight(t0),
      labels = [];
    for (let t = dayAt + Math.ceil((t0 - dayAt) / step) * step; t < tEnd; t += step) labels.push(t);
    if (!labels.length || labels[0] - t0 >= 15 * MIN) labels.unshift(t0); /* the first start, when the clock's step comes late */
    let g =
      `<div class="gbar"><div class="dayh" style="flex:1">` +
      `${ev.days > 1 ? T('Day {0}', d + 1) + ' · ' : ''}${fDate(day)}</div>` +
      `${fit ? '' : `<button class="btn sm" data-act="gscroll" data-d="${d}" data-v="-1" aria-label="${T('Previous courts')}` + (`">‹</button><button class="btn sm" data-act="gscroll" data-d="${d}" data-v="1" aria-label="` + `${T('Next courts')}`) + `">›</button>`}` +
      `</div>
      <div class="seg gzoom" role="group" aria-label="${T('Size')}">` +
      `${[
        ['full', T('All courts')],
        ['s', T('Small')],
        ['m', T('Medium')],
        ['l', T('Large')]
      ]
        .map(([v, l]) => `<button data-act="gridZoom" data-v="${v}" aria-pressed="${Z === v}">${l}</button>`)
        .join('')}` +
      `</div>${fit && C > 4 ? `<span class="hint">${T('1, 2, 3: courts.')}</span>` : ''}<div class="lgw">${LG.top}<div class="gscroll ` +
      `${fit ? 'fit' : 'z-' + Z} ${ro ? 'ro' : ''}" id="gs-${d}"` +
      `${colW ? ` style="--gcw:${colW}px;--gcx:${colW}px;--gtw:48px"` : ''}>` +
      `<div class="sgrid" style="grid-template-rows:${LG.row ? 'auto ' : ''}auto repeat(${nRows}, ${rowPx}px)` +
      `;grid-template-columns:${gut} repeat(${C}, ` +
      `${fit ? 'minmax(0, 1fr)' : 'minmax(var(--gcw, 158px), var(--gcx, 1fr))'})">` +
      /* the corner keeps the hours' column covered while the band scrolls sideways under it */
      `${LG.row ? LG.band + '<div class="gh gsticky lgcorner"></div>' : ''}<div class="gh gsticky"></div>`;
    for (let c = 1; c <= C; c++)
      g +=
        `<div class="gh" title="${esc(cName(courtName(c - 1)))}">${fit && C > 4 ? c : esc(cName(courtName(c - 1)))}` +
        `</div>`; /* every court on a phone: the number only (« TER TER TER ») */
    labels.forEach(t => (g += `<div class="gtime gsticky num" style="grid-row:${line(t)} / span 3;grid-column:1">${fTime(t)}</div>`));
    times.forEach(t => {
      if (pzAt.has(t)) {
        const pz = pzAt.get(t);
        g +=
          `<div class="gpause" data-msg="` +
          `${esc(T('Pause from {0} to {1}: no match can be played then.', fTime(pz.s), fTime(pz.e)))}` +
          `" style="grid-row:${line(t)} / ${Math.max(line(t) + 2, line(pz.e))};grid-column:2 / span ${C}">` +
          `<span>${esc(pauseText(pz))}</span></div>`;
        return;
      }
      for (let c = 1; c <= C; c++) {
        if (busy(c, t)) continue; /* a match that started earlier is still on this court */
        const m = at2[t + '|Court ' + c],
          key = `${t}|Court ${c}`,
          /* a match: as tall as it lasts; a free place to drop one: down to the next start time */
          pos = `grid-row:${line(t)} / ${Math.max(line(t) + 1, line(m ? mEnd(m) : next(t)))};grid-column:${c + 1}`;
        if (!m) {
          g += courtOpen(ev, t, courtName(c - 1))
            ? `<div class="gcell empty" style="${pos}" data-cell="${key}"></div>`
            : `<div class="gcell empty closed" style="${pos}" data-cell="${key}">${ro ? '' : T('Closed')}</div>`;
          continue;
        }
        const dv = divOf(m),
          r = res(m),
          plays = hlT && (m.home === hlT || m.away === hlT),
          refs = hlT && m.ref === hlT;
        const cls = [
          'gc',
          over && over.ids.has(m.id) ? 'brk' : '',
          noRefM(m) ? 'noref' : '',
          played(m) ? 'done' : '',
          hlT ? (plays ? 'hl' : refs ? 'hlref' : 'dim') : '',
          ro ? '' : chgWas(m) ? 'chg' : chgDim(m) ? 'chgoff' : '' /* 18.137: what a rebuild changed (chgBanner) */
        ].join(' ');
        g +=
          `<div class="gcell" style="${pos}" data-cell="${key}"><div class="${cls}" data-mid="${m.id}" style="` +
          `${cellTint(dv, m)}">
          ` +
          `${played(m) || ro ? '' : `<button class="grip" data-grip="${m.id}" aria-label="${T('Move')}" title="${T('Move')}">⠿</button>`}` +
          `
          <button class="gbody" data-act="match" data-id="${m.id}">${!ro && chgWas(m) ? chgTag(chgWas(m)) : ''}` +
          `${gTeam(m, 'home')}${gTeam(m, 'away')}` +
          `
          <span class="gmeta">` +
          `${esc(mTag(m, !divId))}${m.dur && m.stage !== 'pool' ? ' · ' + T('{0} min', m.dur) : ''}${played(m) ? ` · <b class="num">${r.hw}–${r.aw}</b>${m.forfeit ? ' · ' + T('Forfeit') : ''}` : m.live ? ` · <span class="live">${T('LIVE')}</span> <b class="num">${setsText(m.live)}</b>` : ''}` +
          `</span>
          <span class="gmeta">${ic('whistle', 12)} ` +
          `${m.ref && !refBad(m) ? tdot(m.ref) + esc(tName(m.ref)) : m.refSpec && !m.ref ? esc(T('TBD') + ' · ' + slotLabel(m.refSpec, m)) : `<b class="bad">${T('No referee')}</b>`}` +
          `</span></button></div></div>`;
      }
    });
    h += g + `</div></div>${LG.bottom}</div>`;
  }
  return h;
}

/* ---------- Placing a match: rules ---------- */
function placeErrors(m, t, court) {
  /* 18.27: playoff matches have their own lengths and start between the rows of the pools. A move is now judged on the real time
     each match takes: the court must be free for the whole match (or hold exactly one match that starts at that time: they swap),
     a team cannot be in two matches that overlap, and a playoff match starts after the match it follows has ended. */
  const ev = evById(m.ev),
    L = x => mLen(x),
    all = S.matches.filter(x => x.ev === m.ev),
    hit = (a0, la, b0, lb) => a0 < b0 + lb && b0 < a0 + la;
  const onCourt = all.filter(x => x.id !== m.id && x.court === court && hit(t, L(m), x.start, L(x))),
    other = onCourt.length === 1 && onCourt[0].start === t ? onCourt[0] : null;
  const plan = new Map([[m.id, t]]),
    where = new Map([[m.id, court]]);
  if (other) {
    plan.set(other.id, m.start);
    where.set(other.id, m.court);
  }
  const when = x => (plan.has(x.id) ? plan.get(x.id) : x.start),
    at2 = x => (where.has(x.id) ? where.get(x.id) : x.court),
    errs = [],
    order = []; /* 18.125: the order of a bracket, never a reason to refuse a move (see the playoffs below) */
  {
    const NA = netAllow(ev),
      ok = NA && NA[m.div],
      cn = courtNo(court) - 1;
    const oc = other && NA && NA[other.div],
      om = courtNo(m.court) - 1;
    if ((ok && !ok.has(cn)) || (oc && !oc.has(om)))
      errs.push(
        T(
          '{0} uses another net height: this tournament keeps one net per court (Preferred courts).',
          cName(ok && !ok.has(cn) ? court : m.court)
        )
      );
  } /* 18.59 'never' mode */
  if (!other && onCourt.length)
    errs.push(
      T(
        '{0} is taken from {1} to {2}: pick a free time or drop exactly on a match to swap.',
        cName(court),
        fTime(Math.min(...onCourt.map(x => x.start))),
        fTime(Math.max(...onCourt.map(x => x.start + L(x))))
      )
    );
  if (other) {
    const blk = all.filter(x => x.id !== m.id && x.id !== other.id && x.court === m.court && hit(m.start, L(other), x.start, L(x)));
    if (blk.length)
      errs.push(
        T(
          '{0} is longer than the place it would take on {1}: move it on its own.',
          other.label ? lab(other.label) : T('The other match'),
          cName(m.court)
        )
      );
  }
  if (played(m)) errs.push(T('This match is already played.'));
  {
    const pz = pauseHit(ev, t, mLen(m));
    if (pz) errs.push(T('Pause from {0} to {1}: no match can be played then.', fTime(pz.s), fTime(pz.e)));
  }
  if (!courtOpen(ev, t, court)) errs.push(T('{0} is closed at {1}.', cName(court), fTime(t)));
  if (other && played(other)) errs.push(T('{0} vs {1} is already played there; pick another cell.', tName(other.home), tName(other.away)));
  /* 18.27: a bracket seat ("best 3rd", "winner of quarter 1") belongs to its category: the same seat name in another category is another team.
     Moves of playoff matches were refused for that reason ("already plays at ...") whenever two categories had playoffs at the same time. */
  const ids = x => [x.home, x.away].filter(Boolean).concat([x.hs, x.as].filter(Boolean).map(k => x.div + '|' + k)),
    seat = k => k.split('|').pop();
  [m, other].filter(Boolean).forEach(x => {
    const tt = when(x);
    S.matches
      .filter(y => y.ev === x.ev && y !== x && hit(tt, L(x), when(y), L(y)))
      .forEach(y => {
        const clash = ids(x).find(k => ids(y).includes(k));
        if (clash)
          errs.push(
            T('{0} already plays at {1} ({2}).', team(clash) ? tName(clash) : slotLabel(seat(clash)), fTime(when(y)), cName(at2(y)))
          );
      });
    if (x.swiss) {
      const sib = S.matches.filter(y => y.ev === x.ev && y.div === x.div && y.pool === x.pool && y.swiss && y !== x);
      const prev = sib.filter(y => y.swiss < x.swiss).reduce((a, y) => Math.max(a, when(y)), -Infinity),
        next = sib.filter(y => y.swiss > x.swiss).reduce((a, y) => Math.min(a, when(y)), Infinity);
      if (tt <= prev) errs.push(T('Swiss round {0} must come after round {1} ({2}).', x.swiss, x.swiss - 1, fTime(prev)));
      if (tt >= next) errs.push(T('Swiss round {0} must come before round {1} ({2}).', x.swiss, x.swiss + 1, fTime(next)));
    }
    if (x.stage === 'pool') {
      const first = S.matches
        .filter(y => y.ev === x.ev && y.div === x.div && y.stage !== 'pool')
        .reduce((a, y) => Math.min(a, when(y)), Infinity);
      if (tt >= first) errs.push(T('The playoffs of {0} start at {1}; a pool match must be earlier.', divOf(x).name, fTime(first)));
    } else {
      /* 18.125 (Chris: « déplacer des finales c'est l'enfer… ça devrait te laisser le faire, mais t'avertir sur le côté »): a playoff
         match may be put before the match it waits for, so a bracket can be moved one match at a time; the grid then says what is
         out of order (orderBanner) until it is put right. Only a team or a court twice at once, a pause or closed court refuse. */
      const lastPool = S.matches
        .filter(y => y.ev === x.ev && y.div === x.div && y.stage === 'pool')
        .reduce((a, y) => Math.max(a, when(y) + L(y)), -Infinity);
      if (tt < lastPool) order.push(T('A playoff match must come after the last pool match ({0}).', fTime(lastPool)));
      [x.hs, x.as]
        .filter(s => s && /^[WL]:/.test(s))
        .forEach(s => {
          const src = S.matches.find(y => y.id === s.slice(2));
          if (src && when(src) + L(src) > tt)
            order.push(T('{0} must come after {1} ({2}).', lab(x.label), lab(src.label), fTime(when(src) + L(src))));
        });
      S.matches
        .filter(y => y.ev === x.ev && ([y.hs, y.as].includes('W:' + x.id) || [y.hs, y.as].includes('L:' + x.id)))
        .forEach(y => {
          if (when(y) < tt + L(x)) order.push(T('{0} must come before {1} ({2}).', lab(x.label), lab(y.label), fTime(when(y))));
        });
    }
  });
  return { errs: [...new Set(errs)], order: [...new Set(order)], other };
}
/* 18.125: the playoff matches out of order after moves by hand, said above the grid until they are put right. The facts are the hard
   rules of the schedule (schedViolations, ledger.js), so the grid and the generator never disagree on what « in order » is. */
const ORDER_RULES = {
  DEP_ORDER: 'starts before the match it waits for ends',
  PO_BEFORE_POOLS: 'starts before the end of the pools',
  REF_EARLY: 'its referee is not known yet at that time'
};
function orderBanner(ev) {
  const byId = new Map(S.matches.map(m => [m.id, m])),
    seen = new Set(),
    lines = schedViolations(
      ev,
      S.matches.filter(m => m.ev === ev.id)
    )
      .filter(v => ORDER_RULES[v.rule])
      .flatMap(v => v.ids.map(id => [byId.get(id), v.rule]))
      .filter(([m, r]) => m && !seen.has(m.id + r) && seen.add(m.id + r))
      .sort(([a], [b]) => a.start - b.start);
  if (!lines.length) return '';
  const n = new Set(lines.map(([m]) => m.id)).size;
  return (
    `<div class="banner warn" style="flex-direction:column;align-items:flex-start"><b>` +
    `${n === 1 ? T('1 playoff match is out of order') : T('{0} playoff matches are out of order', n)}</b>` +
    lines
      .slice(0, 8)
      .map(([m, r]) => `<span class="issue">${esc(mTag(m))} · ${fTime(m.start)}, ${esc(cName(m.court))} · ${T(ORDER_RULES[r])}</span>`)
      .join('') +
    `<span class="small">${T('Move them by hand, or generate the schedule again.')}</span></div>`
  );
}
/* Rule breaks (matches in a row, referee load) that a move would ADD, checked before anything is saved. */
function issueText(ev, x) {
  const R = ev.rules,
    m = x.m && S.matches.find(y => y.id === x.m),
    who = x.t ? tName(x.t) : '';
  if (x.kind === 'porun') return (m ? mTag(m) + ' · ' : '') + T('the winner plays {0} matches in a row (max {1})', x.n, R.maxPlay);
  if (x.kind === 'refcoi')
    return (m ? mTag(m) + ' · ' : '') + T('{0} referees the match that decides its next opponent', who || slotLabel(m && m.refSpec, m));
  return (
    who +
    ' · ' +
    (x.kind === 'play'
      ? T('{0} matches in a row (max {1})', x.n, R.maxPlay)
      : x.kind === 'refplay'
        ? T('referees while playing at {0}', fTime(x.at))
        : T('referees {0} courts at {1} (max {2})', x.n, fTime(x.at), refCap(ev)))
  );
}
function newIssues(ev, moves) {
  const key = x => x.t + '|' + x.kind + '|' + (x.at || ''),
    ok = x => x.kind !== 'refplay',
    before = new Set(fairness(ev).filter(ok).map(key));
  const keep = moves.map(([x]) => [x, x.start, x.court]);
  moves.forEach(([x, t, c]) => {
    x.start = t;
    x.court = c;
  });
  let after;
  try {
    after = fairness(ev).filter(ok);
  } finally {
    keep.forEach(([x, s, c]) => {
      x.start = s;
      x.court = c;
    });
  }
  return [...new Set(after.filter(x => !before.has(key(x))).map(x => issueText(ev, x)))];
}
function applyPlace(m, t, court, other) {
  const ev = evById(m.ev),
    was = [[m.id, m.start, m.court, m.ref, m.refSpec]],
    from = `${fTime(m.start)}, ${cName(m.court)}`;
  if (other) {
    was.push([other.id, other.start, other.court, other.ref, other.refSpec]);
    other.start = m.start;
    other.court = m.court;
  }
  m.start = t;
  m.court = court;
  m.log.push({ at: Date.now(), who: S.me, k: 'moved the match from {0}', a: [from] });
  // a referee who now plays (or is over capacity) at the new time is replaced automatically
  let reref = 0;
  [m, other].filter(Boolean).forEach(x => {
    if (x.ref && busyAt(x).has(x.ref) && !x.refSpec) {
      x.ref = null;
      reref++;
    }
  });
  if (reref) fillMissingRefs(ev);
  if (ev.started)
    [m, other]
      .filter(Boolean)
      .forEach(x =>
        notifyTeams(
          [x.home, x.away, x.ref],
          'Schedule modified: {0} vs {1} moved from {2} to {3}.',
          [
            tName(x.home),
            tName(x.away),
            x === m ? from : `${fTime(was[1][1])}, ${cName(was[1][2])}`,
            `${fDay(x.start)} ${fTime(x.start)}, ${cName(x.court)}`
          ],
          '#ev-' + ev.id
        )
      );
  const what = (m.home ? tName(m.home) : slotLabel(m.hs, m)) + ' ' + T('vs') + ' ' + (m.away ? tName(m.away) : slotLabel(m.as, m));
  ui.undo = {
    ev: ev.id,
    was,
    msg:
      (other
        ? T(
            'Swapped: {0} ↔ {1}',
            what,
            (other.home ? tName(other.home) : slotLabel(other.hs, other)) +
              ' ' +
              T('vs') +
              ' ' +
              (other.away ? tName(other.away) : slotLabel(other.as, other))
          )
        : T('Moved: {0} → {1}', what, `${fTime(t)}, ${cName(court)}`)) + (reref ? ' · ' + T('referee reassigned') : '')
  };
}

/* Rayan (18.89): the move toast has its own « Undo », for a match dropped by mistake (the banner above the grid is often out of sight) */
function undoMove() {
  const u = ui.undo;
  if (!u) return;
  u.was.forEach(([id, st, c, rf, rs]) => {
    const x = S.matches.find(y => y.id === id);
    if (x) {
      x.start = st;
      x.court = c;
      x.ref = rf;
      x.refSpec = rs;
    }
  });
  ui.undo = null;
  toast(T('Move undone'));
  render();
}
/* ---------- Drag & drop (mouse and touch). A refused drop keeps the match in your hand. ---------- */
const dnd = { m: null, ghost: null, held: false, x: 0, y: 0, startX: 0, startY: 0, moved: false, over: null, eat: false, raf: 0 };
function dndStart(id, e) {
  const card = document.querySelector(`.gc[data-mid="${id}"]`);
  if (!card) return;
  dnd.m = S.matches.find(x => x.id === id);
  dnd.held = false;
  dnd.moved = false;
  dnd.startX = e.clientX;
  dnd.startY = e.clientY;
  const r = card.getBoundingClientRect(),
    g = card.cloneNode(true);
  g.classList.add('ghost');
  g.style.width = r.width + 'px';
  g.style.height = r.height + 'px';
  document.body.appendChild(g);
  dnd.ghost = g;
  dnd.dx = e.clientX - r.left;
  dnd.dy = e.clientY - r.top;
  card.classList.add('lifted');
  dndMarks(dnd.m);
  dndPos(e.clientX, e.clientY);
  document.body.classList.add('dragging');
}
/* 18.109 (Rayan: « quand je déplace un match, highlight les matchs où les 2 équipes jouent, et les places où il pourrait aller »).
   While a match is held, the other matches of its two teams are ringed (.mate) and every place it may be dropped is tinted (.can):
   the same test as the drop itself (placeErrors), run once when the drag starts so moving the finger costs nothing. dndEnd clears both. */
function dndMarks(m) {
  const ids = [m.home, m.away].filter(Boolean),
    byId = new Map(S.matches.map(x => [x.id, x]));
  document.querySelectorAll('.gc[data-mid]').forEach(c => {
    const x = byId.get(c.dataset.mid);
    if (x && x.id !== m.id && ids.some(t => x.home === t || x.away === t)) c.classList.add('mate');
  });
  document.querySelectorAll('[data-cell]').forEach(cell => {
    const [t, court] = cell.dataset.cell.split('|');
    if (!(+t === m.start && court === m.court) && !placeErrors(m, +t, court).errs.length) cell.classList.add('can');
  });
}
function dndPos(x, y) {
  dnd.x = x;
  dnd.y = y;
  if (!dnd.ghost) return;
  dnd.ghost.style.transform = `translate(${x - (dnd.dx || 20)}px, ${y - (dnd.dy || 20)}px)`;
  const el = document.elementFromPoint(x, y),
    cell = el && el.closest('[data-cell]');
  if (dnd.over && dnd.over !== cell) dnd.over.classList.remove('over');
  if (cell) {
    cell.classList.add('over');
  }
  dnd.over = cell;
}
function dndAuto() {
  if (!dnd.m || dnd.held) return;
  const sc = dnd.over?.closest('.gscroll') || document.querySelector('.gscroll'),
    E = 40;
  if (dnd.y < E + 60) window.scrollBy(0, -12);
  else if (dnd.y > innerHeight - E) window.scrollBy(0, 12);
  if (sc) {
    const r = sc.getBoundingClientRect();
    if (dnd.x < r.left + E) sc.scrollLeft -= 12;
    else if (dnd.x > r.right - E) sc.scrollLeft += 12;
  }
  dnd.raf = requestAnimationFrame(dndAuto);
}
function dndEnd() {
  cancelAnimationFrame(dnd.raf);
  dnd.ghost?.remove();
  dnd.ghost = null;
  dnd.over?.classList.remove('over');
  dnd.over = null;
  dnd.m = null;
  dnd.held = false;
  document.body.classList.remove('dragging', 'holding');
  $('#holdbar')?.remove();
  document.querySelectorAll('.gc.lifted').forEach(x => x.classList.remove('lifted'));
  document.querySelectorAll('.gc.mate, [data-cell].can').forEach(x => x.classList.remove('mate', 'can'));
}
function dndHold(msg) {
  dnd.held = true;
  cancelAnimationFrame(dnd.raf);
  document.body.classList.add('holding');
  let bar = $('#holdbar');
  if (!bar) {
    bar = document.createElement('div');
    bar.id = 'holdbar';
    document.body.appendChild(bar);
  }
  const m = dnd.m,
    what = (m.home ? tName(m.home) : slotLabel(m.hs, m)) + ' ' + T('vs') + ' ' + (m.away ? tName(m.away) : slotLabel(m.as, m));
  bar.innerHTML =
    `${msg ? `<div class="hb-err">${esc(msg)}</div>` : ''}<div class="hb-row"><span class="grow"><b>${esc(what)}` +
    `</b><br><span class="small">${T('Tap the cell where you want to put it.')}</span></span>` +
    `<button class="btn sm" data-act="dndCancel">${T('Cancel')}</button></div>`;
  if (dnd.ghost && matchMedia('(pointer: coarse)').matches) dnd.ghost.style.opacity = '.0';
}
function dndDrop(cell) {
  const [t, court] = cell.dataset.cell.split('|'),
    m = dnd.m,
    ts = +t;
  if (ts === m.start && court === m.court) {
    dndEnd();
    return;
  }
  const { errs, other } = placeErrors(m, ts, court);
  if (errs.length) {
    toast(errs[0]);
    dndHold(errs[0]);
    return;
  }
  const soft = newIssues(
    evById(m.ev),
    other
      ? [
          [m, ts, court],
          [other, m.start, m.court]
        ]
      : [[m, ts, court]]
  );
  [
    [m, ts],
    [other, m.start]
  ].forEach(
    ([x, tt]) =>
      x &&
      [x.home, x.away].forEach(t => {
        if (t && tooEarly(t, tt)) soft.push(T('{0} asked not to play before {1}.', tName(t), team(t).notBefore.replace(':', ' h ')));
      })
  );
  dndEnd();
  if (soft.length) {
    ask(
      `<b>${soft.length === 1 ? T('This move creates 1 rule break:') : T('This move creates {0} rule breaks:', soft.length)}` +
        `</b><br>${soft.map(x => '• ' + esc(x)).join('<br>')}`,
      T('Move anyway'),
      () => {
        applyPlace(m, ts, court, other);
        toast(ui.undo.msg, undoMove);
        render();
      },
      false,
      T('Cancel')
    );
    return;
  }
  applyPlace(m, ts, court, other);
  toast(ui.undo.msg, undoMove);
  render();
}
document.addEventListener(
  'pointerdown',
  e => {
    if (!dnd.held) dnd.eat = 0;
    const g = e.target.closest('[data-grip]');
    if (g && !dnd.m) {
      e.preventDefault();
      dndStart(g.dataset.grip, e);
      dnd.raf = requestAnimationFrame(dndAuto);
      try {
        g.releasePointerCapture?.(e.pointerId);
      } catch (_) {}
      return;
    }
    if (dnd.m && dnd.held && !e.target.closest('#holdbar')) {
      e.preventDefault();
      dnd.eat = Date.now();
      const cell = e.target.closest('[data-cell]'),
        pz = e.target.closest('.gpause');
      if (cell) {
        dndPos(e.clientX, e.clientY);
        dndDrop(cell);
      } else if (pz) toast(pz.dataset.msg);
    }
  },
  { passive: false }
);
document.addEventListener('pointermove', e => {
  if (!dnd.m) return;
  if (!dnd.held && Math.hypot(e.clientX - dnd.startX, e.clientY - dnd.startY) > 6) dnd.moved = true;
  if (dnd.held && e.pointerType !== 'mouse') return;
  dndPos(e.clientX, e.clientY);
});
document.addEventListener('pointerup', e => {
  if (!dnd.m || dnd.held) return;
  dnd.eat = Date.now();
  if (!dnd.moved) {
    dndHold('');
    return;
  } // a tap on ⠿ picks the match up
  const el = document.elementFromPoint(e.clientX, e.clientY),
    cell = el && el.closest('[data-cell]');
  const pz = el && el.closest('.gpause');
  if (pz) toast(pz.dataset.msg);
  if (cell) dndDrop(cell);
  else dndHold(pz ? pz.dataset.msg : T('Drop it on a cell of the schedule.'));
});
document.addEventListener(
  'click',
  e => {
    if (dnd.eat && Date.now() - dnd.eat < 400) {
      dnd.eat = 0;
      if (!e.target.closest('#holdbar')) {
        e.stopPropagation();
        e.preventDefault();
      }
    }
  },
  true
);
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && dnd.m) {
    dndEnd();
    toast(T('Move cancelled'));
  }
});
