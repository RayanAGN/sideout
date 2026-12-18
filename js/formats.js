/* Sideout · js/formats.js
   The match format of each category, in one place (18.115, Rayan's option B of 18 Dec. 2026: « une ligne par phase; toucher
   une ligne ouvre son format »). Before 18.115 the pool format had three editors (Categories, Pools, and the length on Courts)
   and the playoffs a fourth (the path of rounds): they are now the same rows and the same window everywhere.

   For:      the organizer. A category shows one row per phase: its pools, then each playoff round, each with its match format
             and the length of a match. A tap on a row opens the same window for every phase: sets, points per set, points of
             the last set, length of a match, then the rules of a set. It works the same before and during the tournament; a
             round with a played match shows « Played » and cannot be changed (its other matches keep the format already played).
   Offers:   fmtRows (the rows of one category: all, only its pools or only its playoffs), fmtChips (the summary of a
             folded category), fmtSheet (the window of the phase in ui.fsheet, redrawn by render() after each + / −), and the
             round helpers the setters use (actions.js): kindOf, RSHAPES, roundsOf, roundsDone, roundName, setRound.
   Inside:   1. PHASES   kindOf, RSHAPES / RSHAPE_L (the shapes of a match), roundsOf, roundsDone, roundName, setRound
             2. RANGÉES  fmtRow, fmtRows, fmtChips
             3. FENÊTRE  fmtBlock (the four steppers), fmtRules (win by 2, point cap), fmtMore (« Tiebreakers »:
                         1–1, tie breakers, forfeits),
                         fmtSheet
   Uses:     model.js (F, shortFmt, rFmt, roundMin, mainSeats, consSeats, played, TBN, ALL_TB), contract.js (catLen, thirdPlace),
             organizer.js (stp, tog), views.js (modal, head, esc, ic, optsOf, evById).
   Does not: change a setting. The + / − go through stepField (actions.js), the switches and lists through click-org.js, like
             every other setting of the organizer. */

/* ============ 1. PHASES: the shapes of a match and the playoff rounds of a category ============ */

/* The shape of a match: f1 / f2 / f3 = 1, 2 or 3 sets all played; b3 / b5 = best of 3 or 5. The + / − of « Sets » walks this list. */
const RSHAPES = ['f1', 'f2', 'b3', 'f3', 'b5'],
  RSHAPE_L = { f1: '1 set', f2: '2 sets', b3: 'Best of 3', f3: '3 sets', b5: 'Best of 5' };
const kindOf = f => (f.kind === 'f' ? 'f' + Math.min(f.n, 3) : f.n >= 5 ? 'b5' : 'b3');
/* the rounds of the schedule, or of the settings while the schedule is out of date (review of 18.63: a bracket made smaller) */
function roundsOf(ev, d) {
  const ms = S.matches.filter(m => m.ev === ev.id && m.div === d.id && m.stage !== 'pool');
  if (ms.length && !ev.schedStale && !ev.poStale) {
    const have = new Set(ms.map(m => rKey(m.stage, m.label)));
    return ['early', 'qf', 'sf', 'f', 'cons'].filter(k => have.has(k));
  }
  const nT = d.teams.length || d.max,
    main = Math.min(mainSeats(d), nT);
  let P = 2;
  while (P < main) P *= 2;
  const L = [];
  if (main >= 2) {
    if (P >= 16) L.push('early');
    if (P >= 8) L.push('qf');
    if (P >= 4) L.push('sf');
    L.push('f');
  }
  if (Math.min(consSeats(d), Math.max(0, nT - main)) >= 2) L.push('cons');
  return L;
}
const roundsDone = (ev, d) =>
  new Set(S.matches.filter(m => m.ev === ev.id && m.div === d.id && m.stage !== 'pool' && played(m)).map(m => rKey(m.stage, m.label)));
const roundName = (d, k) =>
  ({
    early: T('Round of 16 and earlier'),
    qf: T('Quarterfinals'),
    sf: T('Semifinals'),
    f: thirdPlace(d) ? T('Final and 3rd place') : T('Final'),
    cons: T('Consolation bracket')
  })[k];
/* One round changed (18.62): it and the next unplayed rounds that had the same value follow, so « 21 points » set on the quarterfinals
   reaches the final; it stops at the first round set otherwise. The consolation is its own bracket: it follows only a change of the
   first round of the main bracket. */
function setRound(ev, d, k, put, get) {
  const all = roundsOf(ev, d),
    L = all.filter(x => x !== 'cons'),
    done = roundsDone(ev, d),
    old = get(k);
  if (k === 'cons') {
    put(k);
    return;
  }
  for (let i = L.indexOf(k); i >= 0 && i < L.length; i++) {
    const kk = L[i];
    if (kk !== k && (done.has(kk) || get(kk) !== old)) break;
    put(kk);
  }
  if (k === L[0] && all.includes('cons') && !done.has('cons') && get('cons') === old) put('cons');
}

/* ============ 2. RANGÉES: one row per phase ============ */

/* One phase: its name, its format and length; a tap opens fmtSheet. « Same as before » (issue #11, Duo 18.70) needs the same format
   and the same length as the round before. */
function fmtRow(ev, d, k, prev, done) {
  const pool = k === 'pool',
    fk = pool ? d.fmt : rFmt(d, k),
    len = pool ? catLen(ev, d) : roundMin(d, k),
    same = prev && rFmt(d, prev) === fk && roundMin(d, prev) === len,
    chip = done ? T('Played') : same ? T('Same as before') : '';
  const inner =
    `<span class="grow fname"><b>${pool ? T('Pools') : roundName(d, k)}</b>${chip ? `<span class="chip">${chip}</span>` : ''}</span>` +
    `<span class="muted small num">${esc(shortFmt(fk))} · ${T('{0} min', len)}</span>`;
  return done
    ? `<div class="fline done" data-k="${k}">${inner}</div>`
    : `<button class="fline" data-act="fmtOpen" data-d="${d.id}" data-k="${k}">${inner}` +
        `<span class="fchev" aria-hidden="true">›</span></button>`;
}
/* which: 'all' (Categories), 'pool' (the Pools section of a category), 'po' (its Playoffs section) */
function fmtRows(ev, d, which = 'all') {
  const L = which === 'pool' ? [] : roundsOf(ev, d),
    done = roundsDone(ev, d);
  return (
    `<div class="flines">${which === 'po' ? '' : fmtRow(ev, d, 'pool')}` +
    `${L.map((k, i) => fmtRow(ev, d, k, i ? L[i - 1] : null, done.has(k))).join('')}</div>` +
    (which === 'po' && !L.length ? `<span class="hint">${T('No bracket in this category.')}</span>` : '')
  );
}
/* 18.122 (Rayan, mockup C1): folded, a category shows one chip per piece of its format: sets and points, length of a match, then one
   chip per playoff round */
const fmtChips = (ev, d) =>
  `<span class="chips">` +
  `<span class="chip sq">${esc(shortFmt(d.fmt))}</span><span class="chip sq">${T('{0} min', catLen(ev, d))}</span>` +
  roundsOf(ev, d)
    .map(k => `<span class="chip sq po">${roundName(d, k)}</span>`)
    .join('') +
  `</span>`;

/* ============ 3. FENÊTRE: the format of one phase ============ */

/* The same four steppers for the pools (keys fmt:<div>:… and div:<div>:mlen) and for a round (keys rf:<div>:<round>:…) */
const fmtBlock = (f, key, len, lenKey, lenHint) =>
  stp(key + 'shape', T(RSHAPE_L[kindOf(f)]), T('Sets')) +
  stp(key + 'pts', f.pts, T('Points per set')) +
  (f.n > 1 ? stp(key + 'last', f.last, f.bestOf ? T('Points in the tiebreak set') : T('Points in the last set')) : '') +
  stp(lenKey, len, T('Length of a match'), lenHint, 'min');
/* win by 2 and the point cap: one setting for every match of the category */
function fmtRules(d) {
  const cap = d.srules.cap,
    on = `data-d="${d.id}"`;
  return (
    tog('by2', d.srules.by2 !== false, T('Must win by 2'), T('Deuce rule'), on) +
    tog('capTog', !!cap, T('Point cap'), cap ? T('First team to {0} wins the set', cap) : T('No cap'), on) +
    (cap ? stp('cap:' + d.id, cap, T('Cap at')) : '')
  );
}
/* the ranking of the pools: a 1–1 result, the tie breakers in order, forfeit points.
   18.117 (Rayan: « Tiebreaker au lieu de plus d'options »): titled « Tiebreakers » */
function fmtMore(ev, d) {
  const btn = (act, i, v, on, label, body, cls = '') =>
    `<button class="btn sm ghost ${cls}" data-act="${act}" data-d="${d.id}" data-i="${i}" ${v == null ? '' : `data-v="${v}"`} ` +
    `${on ? '' : 'disabled'} aria-label="${label}">${body}</button>`;
  const rest = ALL_TB.filter(k => !d.tb.includes(k));
  return (
    `<details class="card"><summary class="small" style="cursor:pointer;font-weight:600">${T('Tiebreakers')}</summary>` +
    `<div class="stack" style="margin-top:12px"><div class="field"><label for="df-sp-${d.id}">${T('Split result (1–1)')}</label>` +
    `<select id="df-sp-${d.id}" data-divf="${d.id}:split">${optsOf(
      [
        ['points', T('Win to the team with more points (default)')],
        ['tie', T('Counts as a tie')]
      ],
      d.split
    )}</select></div>` +
    `<span class="label">${T('Tie breakers, in order')}</span><ol class="tbl">` +
    d.tb
      .map(
        (k, i) =>
          `<li><span class="n num">${i + 1}</span><span class="tbn">${T(TBN[k])}</span><span class="tbc">` +
          btn('tbMove', i, -1, i > 0, T('Move up'), ic('up', 16)) +
          btn('tbMove', i, 1, i < d.tb.length - 1, T('Move down'), ic('down', 16)) +
          btn('tbRm', i, null, d.tb.length > 1, T('Remove'), '✕', 'danger') +
          `</span></li>`
      )
      .join('') +
    `</ol>` +
    (rest.length
      ? `<div class="row" style="gap:6px">` +
        rest.map(k => `<button class="btn sm" data-act="tbAdd" data-d="${d.id}" data-v="${k}">+ ${T(TBN[k])}</button>`).join('') +
        `</div>`
      : '') +
    tog(
      'forfeitPtsTog',
      !!ev.rules.forfeitPts,
      T('Count forfeit points in the point difference'),
      T(
        'Off: a forfeit counts as a win and in the sets, but its points (e.g. 21–0) do not change the point difference. ' +
          'Applies to the whole tournament.'
      )
    ) +
    `</div></details>`
  );
}
/* The window of one phase (ui.fsheet = { d, k }); render() draws it again after each change while it is open (#fmtsm) */
function fmtSheet() {
  const ev = evById(ui.orgEv),
    x = ui.fsheet || {},
    d = ev && ev.divs.find(v => v.id === x.d);
  if (!d) return;
  const pool = x.k === 'pool';
  if (!pool && roundsDone(ev, d).has(x.k)) {
    close();
    return;
  } /* scored on another phone meanwhile: the round can no longer change */
  const body = pool
    ? fmtBlock(
        F(d.fmt),
        `fmt:${d.id}:`,
        catLen(ev, d),
        `div:${d.id}:mlen`,
        T('For every pool of this category. A pool with another format gets a length in proportion, and each pool can also have its own.')
      )
    : fmtBlock(
        F(rFmt(d, x.k)),
        `rf:${d.id}:${x.k}:`,
        roundMin(d, x.k),
        `rf:${d.id}:${x.k}:len`,
        T('Used to place this round in the schedule.')
      ) + `<span class="hint">${T('A change also goes to the next rounds that had the same format.')}</span>`;
  modal(
    `${head(esc(d.name) + ' · ' + (pool ? T('Pools') : roundName(d, x.k)))}<div id="fmtsm" class="stack">${body}${fmtRules(d)}` +
      `${pool ? fmtMore(ev, d) : ''}</div><button class="btn primary big" data-act="close">${T('Done')}</button>`
  );
}
