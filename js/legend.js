/* Sideout · js/legend.js
   The colour of each category, and the legend that says which colour is which category.
   Plain scripts loaded in order by index.html: everything declared at the top level is shared by all the files.

   Rayan, 26 Dec. 2026, on the small grid of « Pourquoi cet horaire » (red on courts 1-2, blue on 3-4, yellow on 5-6): « Visuellement,
   je sais pas c'est quelle couleur par catégorie, peux-tu rajouter une légende partout où il y a un code de couleur comme ceci ? Dans
   tous les horaires ». Of the three legends he was shown he chose « Bandeau au-dessus des terrains ».

   For:      ONE legend for every grid that colours its matches by category. Above the court numbers, a band per category over the
             courts where it plays its pool matches, its name inside (the longest form that fits: « Masculin 4×4 Intermédiaire »,
             « Masc. 4×4 Int. », « Masc. »). A court two categories really share is cut in two colours. A band with no room for a
             name stays as a colour and its category gets a chip (colour + name) above the grid; a list of matches, which has no
             courts across, gets the chips alone. Under a grid that shows both, two swatches: « Poules », « Éliminatoires ».
   Offers:   catHue(i), THE colour of the category of rank i; legendOf(cells, cats, geo) → { top, band, bottom, row }.
             DIV_HUE, the hue and strength behind catHue: grid.js makes the shade of each pool from it.
   Uses:     utils.js (esc), lang.js (T), model.js (divShort: the words that tell a category from the others).
   Used by:  jGrid (justify.js: « Pourquoi cet horaire », on the Schedule page and on the Capacity example), capGrid (organizer.js:
             the plain capacity preview), gridHtml (grid.js: the organizer's grid, the players' and the visitors'), schedHtml
             (views.js: the organizer's list); catHue also by the cells of those grids and the « Terrains prioritaires » chips.
   Does not: know how a grid is drawn. A grid gives its cells ({ di: the category's rank, c: the court from 0, s, e, pool, label },
             as gridCells makes them) and its geometry, and puts the pieces above itself, right above its court numbers and under
             itself. It measures nothing on the page: the HTML is the same on every machine (tests/regression.py --ui compares it). */

/* Chris: one color per division (red, blue, yellow, green…), a different shade for each of its pools, playoffs in the division's color. */
const DIV_HUE = [
  [0, 72],
  [214, 70],
  [44, 88],
  [140, 55],
  [275, 52],
  [22, 85],
  [186, 65],
  [330, 62],
  /* from the 9th category (review of the legend, 26 Dec. 2026): the first colour came back, and one band colour meant two categories.
     Each of these was picked as far as possible from all the others, in the pale and the strong cells, light and dark theme: no pair
     is closer than two of the eight above already are. After the 16th they start again */
  [240, 90],
  [300, 90],
  [90, 90],
  [54, 25],
  [270, 90],
  [354, 25],
  [60, 90],
  [168, 90]
];
/* written once (it was in capGrid, courtTable, jGrid and the cells of the big grid): the legend must show the very colour of the cells */
const catHue = i => {
  const [h, s] = DIV_HUE[i % DIV_HUE.length];
  return `hsl(${h} ${s}% 45%)`;
};

/* ============ 1. Which category each court belongs to ============ */

/* From this share of a court's pool time, the second category of a court shares it: the band over that court is cut in two colours.
   The lead's number (26 Dec. 2026: the first sketch left a shared court without any name); nobody else asked for it. */
const LG_SHARE = 1 / 3;

/* The category that plays the most pool time on one court, and the second one when it really shares it: [owner, second], -1 for
   none. A court with no pool match takes its playoff matches the same way, so that no court with a match is left without a band. */
function courtPair(on) {
  const counted = on.some(x => x.pool) ? on.filter(x => x.pool) : on;
  const time = new Map();
  counted.forEach(x => time.set(x.di, (time.get(x.di) || 0) + x.e - x.s));
  const rank = [...time].sort((p, q) => q[1] - p[1] || p[0] - q[0]);
  const all = rank.reduce((a, r) => a + r[1], 0);
  return [rank.length ? rank[0][0] : -1, rank[1] && rank[1][1] >= LG_SHARE * all ? rank[1][0] : -1];
}
/* The category of each half of each court, from the left: [court 1 left, court 1 right, court 2 left…]. A court has one owner (both
   halves) or two; of the two, each goes on the side of the neighbour court it also plays on, so that its band runs on unbroken. */
function courtHalves(cells, n) {
  const pairs = Array.from({ length: n }, (_, c) => courtPair(cells.filter(x => x.c === c)));
  const out = [];
  pairs.forEach(([a, b], c) => {
    if (b < 0) return out.push(a, a);
    const left = c ? out[out.length - 1] : -1,
      next = pairs[c + 1] || [];
    const secondFirst = left === b || (left !== a && next.includes(a) && !next.includes(b));
    return secondFirst ? out.push(b, a) : out.push(a, b);
  });
  return out;
}
/* The bands: the neighbouring halves of one category, [{ i: its rank, h0: the first half, k: how many halves }]. A category whose
   courts are apart gets one band per group. */
function bandRuns(halves) {
  const runs = [];
  halves.forEach((i, h) => {
    const last = runs[runs.length - 1];
    if (i < 0) return;
    if (last && last.i === i && last.h0 + last.k === h) last.k++;
    else runs.push({ i, h0: h, k: 1 });
  });
  return runs;
}

/* ============ 2. The names, and the room each one takes ============ */

/* « Masculin 4×4 Intermédiaire » → « Masc. 4×4 Int. »: a word of more than 6 letters keeps its first letters, cut on a consonant
   and closed by a period (never a name cut without one). Works on a name the organizer typed, in any of the three languages: a word
   is letters and digits, so « Masculin (Avancés) » keeps its closing sign, and the period of a word already shortened is not doubled. */
const LG_VOWELS = /[aeiouyàâäéèêëîïôöùûü]+$/i;
const lgWord = w => (w.length > 6 && !/\d/.test(w) ? (w.slice(0, 4).replace(LG_VOWELS, '') || w.slice(0, 4)) + '.' : w);
const lgAbbr = name => String(name || '').replace(/[\p{L}\p{M}\d'’]+\.?/gu, lgWord);

/* The three forms of each category's name, the longest first, without the ones that repeat the form before: the full name, the
   same with its long words shortened, and the words that tell it from the others (divShort, as on the match cards) shortened.
   A shortened form that two categories share is dropped (« Débutants » and « Débutantes » would both read « Déb. »): two bands of
   different colours never carry one name. */
function lgNames(cats) {
  const all = cats.map(d => [String(d.name || ''), lgAbbr(d.name), lgAbbr(divShort({ divs: cats }, d))]);
  return all.map((own, i) => {
    const alone = s => !all.some((other, j) => j !== i && other.includes(s));
    const forms = own.filter((s, k) => !k || (s !== own[k - 1] && alone(s)));
    return { full: own[0], short: alone(own[1]) ? own[1] : own[0], forms, color: catHue(i) };
  });
}

/* The width of each character of the app's font (Inter Bold, from the space to « ~ », in hundredths of its size), measured once.
   The legend chooses a name by its width without drawing it; a canvas would give other numbers on a machine with other fonts. */
const LG_EM =
  '2434566566996834383856683447343968446365686465596665343568686856997567747361597675295972579477' +
  '786578666667747599747467383938494837596459646040646328285928926362646441573763608659615847384768';
/* the room a text needs (px) at a font size: accents count as their letter, the « x » of « 4x4 » as the « × » the font draws there,
   a character outside the table as a full square, and 2 px of margin for a browser that draws the font a little wider */
function lgPx(text, size) {
  const drawn = text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/(\d)x(?=\d)/g, '$1×');
  let em = 0;
  for (const ch of drawn) {
    const k = 2 * (ch.charCodeAt(0) - 32);
    em += ch === '×' ? 68 : k >= 0 && k < LG_EM.length ? +LG_EM.slice(k, k + 2) : 100;
  }
  return Math.ceil((em * size) / 100) + 2;
}

/* ============ 3. The pieces ============ */

/* the font sizes of index.html (.lgb, .lg) and the padding of a band around its name, on both sides together (.lgb) */
const LG_BAND_PX = 11,
  LG_CHIP_PX = 12,
  LG_BAND_PAD = { fit: 4, scroll: 12 };

/* The names of a band: every form is written, and the styles show the longest that fits the band's width (index.html, .lgn: --a is
   the room the form needs, --b the room of the longer form before it). The first is the full name: it is the one read aloud. */
const lgForms = f =>
  f.forms
    .map((s, k) => {
      const prev = k ? `;--b:${lgPx(f.forms[k - 1], LG_BAND_PX)}px` : '';
      return `<span class="lgn"${k ? ' aria-hidden="true"' : ''} style="--a:${lgPx(s, LG_BAND_PX)}px${prev}">${esc(s)}</span>`;
    })
    .join('');

/* the px a band stands inside its halves: a cell's own inset at the edge of a court, 1 px where a court is cut in two */
const lgEdges = (r, geo) => [r.h0 % 2 ? 1 : geo.l, (r.h0 + r.k) % 2 ? 1 : geo.r];

/* The row of bands, on the grid's own columns cut in halves: the hours' column (geo.gut), then two halves per court, of a fixed
   width when the grid scrolls sideways (geo.colW px per court), else sharing the width left. */
function lgBand(runs, names, geo) {
  const one = r => {
    const f = names[r.i],
      [l, right] = lgEdges(r, geo);
    return (
      `<b class="lgb" title="${esc(f.full)}" style="--pc:${f.color};grid-column:${r.h0 + 2} / span ${r.k};` +
      `margin:0 ${right}px 0 ${l}px">${lgForms(f)}</b>`
    );
  };
  return (
    `<div class="lgband${geo.colW ? ' lgfix' : ''}" role="group" aria-label="${T('Colours of the categories')}" ` +
    `style="grid-template-columns:${geo.gut} repeat(${2 * geo.n}, ${geo.colW ? geo.colW / 2 + 'px' : 'minmax(0, 1fr)'})">` +
    `${runs.map(one).join('')}</div>`
  );
}

/* When a category needs its chip: Infinity = always (it has no band, or none wide enough on a grid of fixed columns), 0 = never,
   else the width of the legend (px) under which none of its bands has room for its shortest name (geo.inset: what the grid's frame
   takes of that width before its columns). Rayan's 12 courts on a phone: every band is too narrow, the chips give the names. */
function lgNeed(runs, f, geo) {
  const name = lgPx(f.forms[f.forms.length - 1], LG_BAND_PX);
  const lost = r => name + LG_BAND_PAD[geo.colW ? 'scroll' : 'fit'] + lgEdges(r, geo).reduce((a, v) => a + v, 0);
  if (!runs.length) return Infinity;
  if (geo.colW) return runs.some(r => (r.k * geo.colW) / 2 >= lost(r)) ? 0 : Infinity;
  return Math.ceil(geo.inset + parseFloat(geo.gut) + Math.min(...runs.map(r => (lost(r) * 2 * geo.n) / r.k))) + 1;
}

/* The chips: colour + name, in full when every chip fits on one line (--lw: the width of that line), else with the long words
   shortened and the row wraps (index.html, .lgc). hidden: the bands already say these names to a screen reader. */
function lgChips(list) {
  const lineW = list.reduce((a, x) => a + lgPx(x.f.full, LG_CHIP_PX) + 28, 0),
    two = list.some(x => x.f.short !== x.f.full);
  const chip = (x, cls, text) =>
    `<span class="lgc ${cls}" title="${esc(x.f.full)}"${cls === 's' || x.hidden ? ' aria-hidden="true"' : ''} ` +
    `style="--pc:${x.f.color}${x.need < Infinity ? `;--need:${x.need}px` : ''}"><i></i>${esc(text)}</span>`;
  return (
    `<div class="lgchips" style="--lw:${two ? lineW : 0}px">` +
    `${list.map(x => chip(x, 'l', x.f.full) + (two ? chip(x, 's', x.f.short) : '')).join('')}</div>`
  );
}

/* « Poules », « Éliminatoires » beside a pale and a strong swatch (never « pâle » and « foncé » in words: in the dark theme the pool
   cells are the darker ones), only under a grid that shows both. shades: the grid gives each pool of a category its own strength
   of the colour, and at its small sizes does not write the pool in the cell: the note then says so, beside a swatch of that range. */
function lgNote(cells, shades) {
  const pool = cells.filter(x => x.pool),
    playoffs = cells.length > pool.length;
  const many = shades && new Set(pool.map(x => x.di + '|' + x.pool)).size > new Set(pool.map(x => x.di)).size;
  if (!pool.length || !(playoffs || many)) return '';
  return (
    `<div class="lgnote"><span><i class="${many ? 'r' : 'p'}"></i>${many ? T('Pools: one shade per pool') : T('Pools')}</span>` +
    `${playoffs ? `<span><i class="d"></i>${T('Playoffs')}</span>` : ''}</div>`
  );
}

const lgGroup = h => `<div class="lg" role="group" aria-label="${T('Colours of the categories')}">${h}</div>`;

/* THE legend of a grid. cells: its matches; cats: the tournament's categories by rank ({ name }); geo: { n: courts, gut: the hours'
   column (a CSS length), inset: px the grid's frame takes of the legend's width, l and r: px a cell stands inside its column, colW:
   px of a court when the columns are fixed, shades: a strength of the colour per pool, list: no courts across (a list of matches) }.
   Gives top (chips, above the grid), band (the first row of the grid, above its court numbers), bottom (the note, under the grid)
   and row (1 when there is a band: a grid made of rows counts one more). A tournament of one category has no colour to tell apart:
   no band and no chip, only the note. */
function legendOf(cells, cats, geo) {
  const out = { top: '', band: '', bottom: '', row: 0 };
  const shown = cells.filter(x => cats[x.di]);
  if (!shown.length) return out;
  if (!geo.list) out.bottom = lgNote(shown, geo.shades);
  if (cats.length < 2) return out;
  const names = lgNames(cats),
    used = [...new Set(shown.map(x => x.di))].sort((a, b) => a - b);
  if (geo.list) {
    out.top = lgGroup(lgChips(used.map(i => ({ f: names[i], need: Infinity }))));
    return out;
  }
  const runs = bandRuns(courtHalves(shown, geo.n));
  const mine = i => runs.filter(r => r.i === i);
  /* the chips in the order of the bands, from the left; a category without a band last */
  const place = i => (mine(i)[0] || { h0: 2 * geo.n }).h0;
  const loose = used
    .map(i => ({ f: names[i], need: lgNeed(mine(i), names[i], geo), hidden: mine(i).length > 0, at: place(i) }))
    .filter(x => x.need)
    .sort((a, b) => a.at - b.at);
  out.band = lgBand(runs, names, geo);
  out.row = 1;
  if (loose.length) out.top = lgGroup(lgChips(loose));
  return out;
}
