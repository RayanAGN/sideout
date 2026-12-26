# Two changes to the pages, chosen by Rayan on 26 Dec. 2026 from real screenshots (one commit each; the lead gives each its version)

Worktree: /home/user/ui (branch ui-phone, from main = 18.152). Do not touch any other checkout. No push, no version bump, no update
of tests/golden.json or tests/pages-baseline.json. Do not write a version number in a comment: name the request and its date
(« Rayan, 26 Dec. 2026: … »), the lead does not know yet which version each commit gets.

## 1. The organizer's menu on a phone: « Bouton Menu + tiroir » (his choice « A menu + tiroir »)
Rayan, on his phone, page « Règles de l'horaire »: « in pc we had a sidebar on the left to see everything, how to incorporate this
here? ». He saw three working prototypes and chose A.
- Prototype: /tmp/claude-0/s/044065882602/scratchpad/mock/menu/menu.diff (made in /home/user/mk1, holds A, B and C behind `?menu=`), its notes
  NOTES.md and the screenshots a1-regles-ferme.png, a2-regles-ouvert.png, a3-horaire.png in the same folder: what he approved.
- Ship ONLY A, without the `?menu=` switch and without anything of B and C. A « ☰ Menu » button beside the back button of the
  organizer pages; under 980 px it opens the SAME side menu as the PC (`orgSide`, the same element: only its CSS changes) as a drawer
  sliding in from the left over the dimmed page. A page tapped closes it and opens the page; the dimmed page, the ✕, the phone's
  back gesture and the Escape key close it. From 980 px up nothing changes (prove it).
- Finish what the prototype's notes list as missing: Escape, the keyboard focus (moves into the drawer when it opens, back to the
  button when it closes; `aria-expanded`, `aria-controls`, the drawer hidden from assistive technology while closed), the page behind
  does not scroll while it is open, the drawer scrolls when taller than the screen with « Page publique » reachable, a long
  tournament name in the header row (never against the buttons, cut with « … »), 360 px wide, the dark theme, a started tournament,
  `prefers-reduced-motion`. State on screen lives in `ui` (CLAUDE.md: never keep state on a page element), and a redraw (`render`,
  `morph`) while the drawer is open must not close or re-animate it by accident.
- One new text « Menu » through T() with French and Spanish (new lines right after the "Upcoming" entry of each dictionary).
- Its click goes in js/click-common.js or js/click-org.js with the other organizer buttons (one `case` per `data-act`).

## 2. A legend of the category colours on every coloured grid: « Bandeau au-dessus des terrains » (his choice « B bandeau »)
Rayan, on the small grid of « Pourquoi cet horaire » (red on courts 1-2, blue on 3-4, yellow on 5-6): « Visuellement, je sais pas
c'est quelle couleur par catégorie, peux-tu rajouter une légende partout où il y a un code de couleur comme ceci ? Dans tous les
horaires ». He saw three prototypes and chose the band: above the court numbers, a coloured band per category over the courts where
it plays its pool matches, its name inside.
- Prototype: /tmp/claude-0/s/044065882602/scratchpad/mock/legend/legend.diff (made in /home/user/mk2, holds legends 1, 2, 3 behind `?legend=`), its
  NOTES.md (the inventory of every grid coloured by category, and how the band is computed) and the screenshots legend2-*.png:
  what he approved is legend2-1-pourquoi-telephone.png. If NOTES.md or legend.diff is not there yet, the prototype's author is
  still writing: wait a few minutes, then read /home/user/mk2 directly (git diff there).
- Ship ONLY legend 2, without the switch and without anything of 1 and 3 that 2 does not use. ONE helper draws it, used by every
  grid of the inventory (the capacity card and « Pourquoi cet horaire » `capGrid`, the organizer's schedule grid in js/grid.js, the
  players' and visitors' schedule in js/views.js, the previews of other options and of a change before / after, each day of a
  tournament of several days).
- What the lead adds to the prototype (its screenshot left court 5, shared by two categories, without any name, and « Mixte » over
  one court only):
  * no court column is ever left without a band: a court belongs to the category that plays most of its pool matches there; adjacent
    courts of the same category make one band; a court two categories really share shows both colours (a band split in two), with
    both names when they fit;
  * a name is the category's full name when it fits, else a clear short form, and the full name is always reachable (title /
    aria-label); never a name cut in the middle of a word without « … » or a period;
  * the line « Pâle : poules · Foncé : éliminatoires » only on a grid that shows both; a view that is not a grid of courts (the
    list view) gets the same information as a row of chips (colour + name) from the same helper;
  * where a grid colours by POOL inside one category (poolColor), the legend says so instead (the pools' letters are already in
    the cells: check that it is enough and say what you decided);
  * 12 courts and 6 categories on a phone must stay readable (the band scrolls sideways with the grid, same position kept across
    a redraw: see `SIDEWAYS` / `keepView`); dark theme; print / export if the grid is printed.
- Texts through T() with French (« vous », « éliminatoires ») and Spanish.

## For both
House rules (CLAUDE.md): one mechanism per job, no dead code (no style, text or helper left from the prototypes), comments say why
and name the request, one statement per line, no line over 140 characters, `tools/format.sh` after a change (never on the
dictionaries), styles in index.html. js/sched is not touched: `python3 tests/regression.py` must say « all identical to the
reference » (the schedules do not change); `python3 tests/regression.py --ui` will differ on purpose: report what differs, the
lead records the new reference; `python3 tests/pages.py` must not get worse; `for f in js/*.js; do node --check "$f"; done`.
Proof: screenshots in /tmp/claude-0/s/044065882602/scratchpad/ui/shots/ (phone 390×844 at deviceScaleFactor 2 with isMobile and hasTouch, 360 px, desktop
1280×800, light and dark, French; demo mode through Playwright as /tmp/claude-0/s/044065882602/scratchpad/mock/menu/work/ and
/tmp/claude-0/s/044065882602/scratchpad/mock/legend/shots.js do; `require('playwright')` works from any directory, never install it). Open every screenshot
you cite. Fictional data only.

## Section 2, added by the lead after the prototype's author finished (26 Dec. 15:10 UTC): decisions on what its notes left open
Read /tmp/claude-0/s/044065882602/scratchpad/mock/legend/NOTES.md whole (inventory: jGrid js/justify.js, capGrid js/organizer.js, gridHtml js/grid.js, mCardEd
js/views.js; courtTable needs no legend; the helper `legendOf` in a new js/legend.js).
- The owner of a court is the category with the most pool minutes on it, no threshold (the prototype's `LG_OWN` 60 % leaves courts
  blank: it goes). Neighbouring courts with the same owner merge; a category whose courts are apart gets a band on each group; a
  court where the second category has at least a third of the pool time is split in both colours. A court with no pool match (only
  playoffs) takes the category of its playoff matches the same way. No court without a band.
- The note under or over the grid is two swatches with the words « Poules » and « Éliminatoires », never « Pâle / Foncé » (in the
  dark theme the pool cells are the darker ones).
- The old key `.capg-k` leaves with its text; the band replaces the colours' part. Its sentence « 1, 2, 3 : terrains. A, B, C :
  poules » is not kept: the court numbers sit under the band and the pools' letters are in the cells.
- CSS container units (`cqw`) are new to the app: keep them only with a fallback that stays readable where they are not supported
  (one name form shown, not three clipped ones); say in your answer what an older phone shows.
- 12 courts on a phone, where no name fits: the bands stay as colours and the row of chips (colour + name) gives the names; never
  bands that silently disappear.
- A new file js/legend.js is fine if it is the one helper: load it in index.html before the files that use it, add its row to the
  map of CLAUDE.md (« Map of the code » and « One mechanism per job »), and to tools/format.sh if that lists files. One place for
  the category's colour expression and one short-name function (`divShort` against the prototype's `lgShort`: keep one).
