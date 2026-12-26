# Colour legend for the schedule grids: notes

Sandbox: `/home/user/mk2` (18.152, nothing committed). Prototype switch: `index.html?legend=1`, `2` or `3`; without it
the pages are byte-for-byte what the untouched checkout gives (checked, see the end). Rayan chose **legend 2, « Bandeau
au-dessus des terrains »**; legends 1 and 3 are still in the diff and leave at ship time.

## 1. Inventory: every place that colours matches by category

| # | Where (18.152) | What is coloured by what | Explained today? |
|---|---|---|---|
| 1 | `jGrid`, `js/justify.js:434`: the small grid(s) of « Pourquoi cet horaire », on the Schedule page (`js/organizer.js:1743`) and on the Capacity example (`jCapCard`, `js/organizer.js:2738`); two grids side by side once a setting is ticked | cell = category colour (`jHue`); pale = pool (its letter), dark = playoffs (QF1, SF1, F) | **No, nothing.** This is the screen Rayan was looking at |
| 2 | `capGrid`, `js/organizer.js:2540`: the plain capacity preview (new-tournament window, and while the example builds) | same code of colours | Yes, its own key `.capg-k`: colour square + name, then « 1, 2, 3 : terrains. A, B, C : poules. Plus foncé : éliminatoires. » |
| 3 | `gridHtml`, `js/grid.js:98`: the organizer's schedule grid (`js/organizer.js:1796`) and the players' / visitors' grid (`js/views.js:2501`, read-only, once the tournament started) | cell = category hue, one shade per pool, playoffs strongest (`cellTint`) | No. `teamLegend` above lists the teams under each category's name, without the category's colour |
| 4 | `mCardEd`, `js/views.js:891`: the cards of the organizer's List view | left border + 10 % tint, by pool shade (`poolColor` / `divColor`) | Only in words on each card (« Masculin · Poule A »). The players' list (`mCard`) is not coloured |
| 5 | `courtTable`, `js/organizer.js:1484`: « Terrains prioritaires » chips | pressed chip in the category's colour | Self-explaining: the category's name is written at the start of its row. No legend needed |

Not concerned: the team dots (`TEAM_COL`, one colour per team, named by the team chips); « Choix faits » is a table; the
before / after of a change is drawn by the same `gridHtml`.

One helper serves 1 to 4: `legendOf(cells, cats, geo)` in the new `js/legend.js` returns `{ top, band, bottom, row }`
and each grid puts those pieces above itself, right above its court numbers, and under itself.

## 2. Legend 2 « Bandeau », exactly

### How the band is computed (`legendFacts`, `lgBand`, `lgBandNeed` in `js/legend.js`)

1. Input: the grid's own cells (`{ di category rank, c court, s start, e end, pool, label }`). Only the **pool** cells
   count (all cells when the grid has no pool match).
2. For each court, the pool minutes of each category on it. A court is « mainly » a category's when that category has
   **at least 60 %** of the pool minutes played on that court (`LG_OWN = 0.6`, my number, nobody asked for it).
3. A category's **block** = the courts it mainly owns, **only if they are side by side**. Otherwise no block.
4. One band per category that has a block, in a row placed just above the court numbers, on the same columns as the
   grid (hours' column + n courts), so it stays aligned at any width with no measuring of the page. On the big grid the
   band is a row of the grid itself, so it scrolls sideways with the courts (sizes « Petite / Moyenne / Grande ») and
   its name stays in sight while the block scrolls.
5. The name inside: three forms are written, CSS shows the longest that fits: full (« Masculin 4×4 Intermédiaire »),
   short (« Masc. 4×4 Int. »: a word over 6 letters keeps its first letters), tiny (the first words no other category
   starts with: « Masc. », or « Masc. 4×4 » beside « Masc. 6×6 »). Text widths come from a canvas `measureText`.
6. A band too narrow even for the tiny form is **not drawn** (no coloured bar without a name), and that category gets a
   **chip** (colour square + name) above the grid instead. Chips are also what a category without a block gets.
7. Under the grid, one discreet line: « Pâle : poules · Foncé : éliminatoires » (only when the grid has both).

Cost in height: one row of 20 px inside the grid's frame + one line of text under it; chips only when needed.

### What it does in each case (all seen in the screenshots named)

- **Clean blocks** (Rayan's own screen: `legend2-2-capacite-telephone.png`): « Masc. » over 1-2, « Mixte » over 3-4,
  « Fém. » over 5-6. Nothing else above the grid.
- **A court shared by two categories** (`legend2-1-pourquoi-telephone.png`, court 5): **no band over it.** The rule
  that produced it: on court 5 Mixte plays 5 pool matches and Féminin 3 longer ones, so neither reaches 60 % (Mixte is
  near 55 %, estimated from the picture, not computed), nobody « mainly » owns it, and the 60 % rule deliberately leaves
  a shared court blank. Side effect: « Mixte » covers only court 4 and « Fém. » only court 6, which reads as if they
  played nowhere else. **This is a defect of the prototype, see the fix below.**
- **A category with no clean block** (it owns no court, or its courts are apart): a chip above the grid, as in
  legend 1. Works by construction, but **no screenshot shows a grid with some bands and some chips together**: in every
  tournament I built, each category had a block.
- **12 courts, 6 categories:**
  - desktop (`legend2-4-…-ordinateur-12terrains-6categories.png`): six bands in one row, names readable; court 1 has
    no band (same shared-court gap);
  - phone, « Tous les terrains » and the small grid (`legend2-3-…-telephone-12terrains-6categories.png`,
    `legend2-1-…-12terrains-6categories.png`): a column is about 24 px wide, no name fits, so **every band disappears
    and legend 2 becomes legend 1**: six chips on three lines above the grid;
  - phone, « Moyenne » (`…-12terrains-6categories-moyenne.png`): columns are 150 px, the band shows the full name and
    scrolls with the courts.
- **List view** (`legend2-3-…-telephone-liste.png`): no courts to span, so chips above the cards, without the pale /
  dark line. To know: the chip has the category's base colour, the cards' borders are one shade per pool (dark red,
  red, light red for pools A, C, D), so chip and border are the same family, not the same colour.
- **Dark mode** (`legend2-1-pourquoi-telephone-dark.png`, `legend2-3-…-telephone-dark.png`): bands, underline and
  names read well. **The words are wrong there**: in dark mode the pool cells are the darker ones and the playoff cells
  the brighter ones, so « Foncé : éliminatoires » says the opposite of the screen. Simplest fix: drop the adjectives and
  keep the two swatches with « Poules » and « Éliminatoires » (the swatches already follow the theme).
- **Two grids side by side** (`legend2-1-pourquoi-ordinateur-avec-vos-choix.png`): each grid has its own bands, so one
  sees at once that the categories changed courts (« Mixte » over 1 on the right). Court 6 on the right has no band.
- **Players' grid** (`legend2-5-horaire-joueurs-telephone.png`): same as the organizer's.
- **One category only**: no band, only the pale / dark line.

### So that no court is ever left without a category name (not built, my proposal)

Replace « a block per category, 60 % » by « an owner per column »:

1. **Each court's owner = the category with the most pool minutes on it**, no threshold (playoff minutes when the
   court has no pool match). Every court that has a match gets an owner.
2. **Neighbouring courts with the same owner merge into one band.** A category whose courts are apart gets two bands
   instead of a chip. A chip remains only for a category that owns no court at all, or when none of its bands has room
   for its name (the 12-court phone case).
3. **A really shared court gets a split band**: when the second category has at least a third of the pool time there,
   the part of the band over that court is underlined half in each colour, and shows both names when the column is wide
   enough (desktop, « Moyenne »: « Mixte | Fém. »). On a 43 px phone column only the owner's name fits; the two-colour
   underline says « shared », and the second category is still named elsewhere in the same row.

On Rayan's screenshot this gives « Masc. 4×4 Int. » over 1-3, « Mixte » over 4-5 with court 5 underlined blue and
yellow, « Fém. » over 6. The third (like the 60 % before it) is a number nobody asked for: it gets a name and a comment.

## 3. To ship legend 2 alone, under the project's rules

- **Remove the switch**: `LEGEND_KIND`, the `?legend=` read, the kinds 1 and 3 of `legendOf`; the conditional
  `lgwrap` wrapper in `gridHtml` becomes plain; the header of `js/legend.js` loses « PROTOTYPE ».
- **Dead code of legend 3** (rule 4): `lgList`, the `legendDiv` case in `js/click-sched.js`, `geo.tap`, the fields
  `n`, `courts`, `final`, `end` of `legendFacts` and `n` of `legendCats`, the `cons` field I added to the cells in
  `gridCells` and `jSum`, the styles `.lgrows .lgrow .lgt .lgi`, and five texts in both dictionaries: « court {0} »,
  « courts {0} », « 1 team », « final at {0} », « ends at {0} ». The chips stay: they are legend 2's fallback.
- **The old key of `capGrid`** (`.capg-k` in `index.html`, its text « 1, 2, 3: courts. A, B, C: pools. Darker:
  playoffs. » in `js/lang-fr.js` and `js/lang.js`) leaves in the same commit. It also said « 1, 2, 3 : terrains.
  A, B, C : poules », which the band does not say: decide whether that sentence is still wanted.
- **One mechanism per job** (rule 5): the colour of a category is written five times (`catHue`, `jHue`, `capGrid`,
  `courtTable`, and `cellTint` / `divColor` in `js/grid.js`): keep one. `divShort` (`js/model.js:1359`) already
  shortens a category's name another way than `lgShort`: keep one, or say why two.
- **Texts** (rule 7): keep « Pale: pools », « Dark: playoffs » (or the two words without adjectives, see dark mode),
  « Colours of the categories »; French and Spanish are in place after « Upcoming ».
- **Checks** (rules 2, 3, 9): `tools/set_version.py`; `python3 tests/regression.py --update --ui` and commit
  `tests/golden.json` (the screens change on purpose); add `js/legend.js` to `tools/format.sh`, which lists its files
  one by one; `tests/pages.py` is at its baseline today (246 long lines, 27 long functions, 21 raw reads); an
  independent reviewer on another model before the push; a row for `js/legend.js` in the map of `CLAUDE.md` and one in
  « One mechanism per job ».
- **A new browser requirement**: the bands and chips adapt with CSS container units (`cqw`), which nothing else in the
  app uses. They need Safari 16 / Chrome 105 (2022). On an older phone the three names of a band would show together,
  clipped. Either accept it or wrap the styles in `@supports` with the chips as the fallback. Not tested.
- **To check on a real page load**: the name widths are measured with the Inter font; if the first drawing happens
  before the font is loaded, a name could be judged to fit when it does not (it would be clipped, not overflow).

## 4. Legends 1 and 3, for the record

- **1 « Pastilles »**: chips above every grid + the pale / dark line: 2 to 4 lines. Works identically everywhere,
  whatever the courts; says nothing about where a category plays. It is what legend 2 falls back to.
- **3 « Liste »**: under the grid, per category: colour bar, full name, « terrains 1-2 · 8 équipes · finale à
  16 h 30 »; a tap filters the big grid to that category. Most information, most lines (2 per category on a phone:
  12 lines with 6 categories), and on a phone it sits a screen and a half under the top of the big grid.

I would have shipped legend 2 with the chips as its fallback, for the reason Rayan gave: it is the only one read
without moving the eyes off the grid, and it costs one row.

## 5. What was and was not verified

- Demo mode, from files, headless Chromium (Playwright already installed), clock and random numbers frozen. **Not**
  a real phone, not Safari, not the server, not a signed-in account.
- Tournament: « Tournoi des Érables », 6 courts, 9 h-18 h, Masculin 4x4 Intermédiaire (16), Mixte 4x4 Intermédiaire
  (8), Féminin 6x6 Intermédiaire (8), fictional team names. **Deviation from the brief:** the app's own plan makes 4
  pools of 4 for 16 teams, not 2 (forcing 2 pools ended after midnight), the day ends at 21 h 15, and the categories
  share courts. The Capacity example (8 / 6 / 6 teams, blocks 1-2, 3-4, 5-6) is the one that matches Rayan's screen.
- No overflow at 390 px in any run (`scrollWidth` check), no page error.
- Without `?legend`: `python3 tests/regression.py --update --ui` records exactly the same reference file as the
  untouched checkout (compared with `cmp`, then the file was restored). Against the committed reference both give the
  same « 2 difference(s) », which the untouched sandbox already had. `node --check`, `tools/format.sh`,
  `tests/pages.py`, `tests/structure.py`: clean. The unit tests and the stress bench were not run (nothing in
  `js/sched` changed).
- Screenshots: every `legend2-*` file was opened after the last change of code. The `legend1-*` and `legend3-*`
  files were retaken with the final code but **not reopened** after the retake (their earlier versions were).
- Files here: the PNGs, `legend.diff` (the whole sandbox diff, the new `js/legend.js` included), `shots.js` and
  `all.sh` (the scripts that take every screenshot again).
