# Phone menu for the organizer pages: three working prototypes

Request (Rayan, on his phone, page « Règles de l'horaire »): « in pc we had a sidebar on the left to see everything, how to
incorporate this here? », then « Ça donnerait quoi visuellement dans l'app ? ».

All three are real code in the sandbox `/home/user/mk1` (published version 18.152, nothing committed, nothing pushed), picked by
the address: `index.html?menu=a`, `?menu=b`, `?menu=c`. Without `?menu=` the app is the published one. The whole change is
`menu.diff` in this folder: 167 lines added, 7 changed, in 7 files (`index.html` styles 59, `js/organizer.js` 84, `js/views.js` 13,
`js/click-org.js` 11, `js/actions.js` 2, two dictionary lines each in `js/lang-fr.js` and `js/lang.js`).

Screenshots: phone 390 x 844 at 2x, light theme, French, demo mode, a fictional tournament « Classique du Printemps » (3 categories
of 8 teams, 6 courts, schedule built). Every tap in them was a real tap on the real button (see `work/steps.js`).

## A. « Bouton Menu + tiroir » (a1, a2, a3)

- What it is: a « ☰ Menu » pill beside « ‹ ». It slides the PC side menu in from the left over the dimmed page. A page tapped in it
  closes it and opens that page; the dimmed page, the ✕ and the phone's back gesture close it.
- What it reuses: the menu itself. `orgSide` already draws `<aside class="oside">` on a phone, hidden by one CSS line; the prototype
  only changes that CSS under 980 px (fixed, slides in). So it is the same element as on the PC: same order, numbers, team count,
  « ! » on Capacité, « Ajouter une catégorie », the lime highlight of the current page, and the sub-sections of the page
  (`orgSubNav`, « Horaire équitable », « Arbitres »). Also reused: the clicks `opage`, `osec`, `backFromConsole`, `addDiv` unchanged,
  `.btn`, `ic()`, `navArm` / `navBack` for the back gesture, `T('Close')`. No second list of pages anywhere.
- Lines if shipped alone: about 50 (about 25 of JS, 20 of CSS, 2 icons, 1 text « Menu »).
- Drawbacks seen: nothing is visible until « Menu » is tapped, so every page is 2 taps away (today: back, then the row, also 2). The
  header row is tight: the tournament name and « Étape 2 sur 3 » go on two lines, and a long name is cut with « … » (checked at 360
  px with « Tournoi provincial des Laurentides 2027 »). On the Horaire page the menu is taller than the screen (its sub-sections)
  and scrolls; « Page publique » is then below the fold. A page tapped in the drawer redraws the screen, so the drawer disappears
  at once instead of sliding out.

## B. « Bande d'étapes » (b1 to b4)

- What it is: under the header, a row of pills, one per section of the side menu (« Vue d'ensemble », « 1 Infos et inscription ✓ »,
  « 2 Horaire et capacité ! », « 3 Équipes ✓ », then « Pointages » and « Annonces », pale until the tournament starts). Under it,
  only when the section has several pages, a row of tabs with those pages. The band stays under the top bar while the page scrolls
  (b2). The current pill and tab are brought into view.
- What it reuses: `PREP`, `PREP_SEC2` and `stepState` for the sections, numbers, ✓ and « ! »; `.fchips` / `.fchip` (the filter pills)
  and `.utabs` (the tabs of the public tournament page), both already in `SIDEWAYS` so a redraw keeps their sideways position;
  `.stepn` (the numbered circle of the overview), `CHECK`, the click `opage`. No new text at all.
- Note: the request said 5 steps (Infos, Terrains, Catégories, Équipes, Horaire). The published code has 3 numbered sections and 7
  pages (18.116), so the band follows the code: 3 numbered pills, the 5 pages of section 2 as the second row.
- Lines if shipped alone: about 58 (about 40 of JS: `orgBand`, `orgBandView`; 15 of CSS).
- Drawbacks seen: at 390 px only about two pills are visible, the others are cut at both edges and need a swipe, so it does not
  really « see everything ». It takes about 100 px of the screen for good (two rows, sticky) on top of the 60 px top bar. The second
  row repeats the three links the Horaire page already has (« Journées et terrains », « Règles de l'horaire », « Capacité », b3) and
  the crumb « Étape 2 sur 3 ». The sub-sections of a page are not in it. In the dark theme the navy step circle is hard to read.

## C. « Barre d'onglets en bas » (c1 to c4)

- What it is: a fixed bar with 5 entries, icon and word: Préparation (the overview, which lists the steps), Équipes, Horaire,
  Pointages (pale until the tournament starts; a tap says « S'ouvre quand vous démarrez le tournoi. »), Plus. « Plus » opens the PC
  side menu as a sheet from the bottom, above the bar. The page ends above the bar (c3: « Étape suivante » is clear of it); the
  toast, the floating « Refaire » button, the install bar and the bar of « Pourquoi cet horaire » move up by its height.
- What it reuses: `.tabs` / `.tab`, styles that are in `index.html` (lines 76 to 78) but that no script uses today; `orgSide` again
  for the sheet (same element and the same open / close code as A, sliding from the bottom); `ic()`, `opage`, and existing texts
  (Préparation, Équipes, Horaire, Pointages). One new text: « Plus ».
- Lines if shipped alone: about 78 (about 40 of JS, 33 of CSS, 2 icons, 1 text).
- Drawbacks seen: only Équipes and Horaire are really one tap away; the 5 other preparation pages still take 2 taps (Plus, then
  the page), exactly as in A, but the bar costs 58 px of the screen all the time. « Pointages » is a dead slot during the whole
  preparation. « Préparation » is lit for six different pages, so the bar does not say where you are. The sheet is not quite the PC
  menu: the tournament name and the sub-sections are hidden to keep it short. The players' side of the app has no bottom bar, so
  this is a new pattern in the app. Highest risk on a real phone: a fixed bottom bar and the on-screen keyboard.

## The PC is unchanged

`a9`, `b9`, `c9` (1280 x 800). Beyond looking at them: on Overview, Rules, Schedule and Teams, every visible element is at the same
place and has the same size as in the published code, with each of the three menus (`work/headcmp.js`, the published code taken
with `git archive HEAD`). The only difference is one extra `<span>` around « Étape 2 sur 3 » (same text, same place), which A needs.
Five runs of that comparison: four identical, one showed differences on Schedule and Teams that did not come back (the other
runs, same code, had none; I did not find the cause, a web font arriving late is my guess). The PNG files themselves are not
byte-identical from one run to the next: the letters' anti-aliasing differs by a few pixels even between two runs of unchanged code.

## To ship one under the project's rules

For whichever is kept:
- Remove the `MENU` switch, `html[data-menu]` in the styles and the two other options in the same commit (rule 4, no dead code).
- `ui.omenu` (A and C) is set on the fly; declare it in `ui` (`js/tournament.js`) and reset it when the console is opened.
- Not done: the Escape key, moving the keyboard focus into the open menu and keeping it there, a swipe to close.
- `python3 tests/regression.py --ui --update` on purpose (the HTML of the organizer pages changes) and commit `tests/golden.json`;
  one version; the independent review; a line in CLAUDE.md, « One mechanism per job »: how the organizer reaches a page on a phone.
- Checked in the sandbox: `python3 tests/regression.py` says « all identical to the reference » (schedules untouched),
  `python3 tests/pages.py` is back to its baseline (no new long line or long function), `tools/format.sh --check` passes,
  `node --check` on every file. Not run: `--ui` (it would differ, by design), the unit tests and the bench (no `js/sched` file touched).
- Texts: « Menu » (A) and « Plus » (C) are in French and Spanish, after « Upcoming » in both dictionaries. B adds none.

Per option:
- A: decide whether the two-line crumb is also wanted on the PC (today the PC keeps one line). The menu rows are 44 px on a phone,
  42 px on the PC: one value would be simpler.
- B: by rule 5 (one mechanism per job) the three links at the top of the Horaire page and the crumb « Étape 2 sur 3 » should leave,
  since the band does their job. `top:60px` and `margin:0 -16px` repeat the height of the top bar and the page padding by hand.
  A dark-theme pass for the step circle.
- C: the bar's height (58 px) is written in six rules: one CSS variable. `TAB_PREP` lists the preparation pages a second time: derive
  it from `PREP`. Check every other thing that sits at the bottom of the screen (`#holdbar` when a match is being moved, the stale
  bar). Decide the word for the first tab (the PC says « Vue d'ensemble », too long for a tab).

## Seen in passing, not caused by this work

On a phone, a long tournament name makes the existing crumb (« name · Étape 2 sur 3 ») wrap on two lines right against the « ‹ »
button, with no gap (`work/x-b-360-sombre-demarre.png`, 360 px wide; the published code does the same). A fixes it for itself; B and
C keep it.

## Which one I would ship

A. Rayan asked for the PC sidebar on the phone, and A is that sidebar, the same element, so it shows everything (sections, pages,
sub-sections, counts, warnings) and can never drift from the PC menu; it is the smallest change (about 50 lines, mostly CSS) and
takes no room on the screen while he works. B shows two pills at a time and costs 100 px for good; C gives one-tap access to two
pages only, costs 58 px for good, and still needs A's menu behind « Plus ».

## Not verified

- A real phone: touch, iOS Safari and its safe areas, the on-screen keyboard, an installed app. Everything here is headless
  Chromium at phone size.
- The server and a signed-in account: demo mode only.
- Dark theme, 360 px width, a started tournament and a long name were each looked at once (`work/x-*.png`), not polished.
- Spanish was not looked at on screen. Widths between 700 and 979 px (tablet) were not looked at.
- No independent review of the diff.

## Files

- `a1-regles-ferme.png`, `a2-regles-ouvert.png`, `a3-horaire.png`, `a9-pc-inchange.png`
- `b1-regles.png`, `b2-regles-defile.png`, `b3-horaire.png`, `b4-equipes.png`, `b9-pc-inchange.png`
- `c1-regles.png`, `c2-horaire.png`, `c3-horaire-bas-de-page.png`, `c4-plus-ouvert.png`, `c9-pc-inchange.png`
- `menu.diff`: the whole sandbox diff against 18.152.
- `work/`: the scripts that made the screenshots (`shoot.js`, `steps.js`), the checks (`headcmp.js`, `pclayout.js`, `measure.js`),
  the published app before the change (`base-*.png`) and the extra looks (`x-*.png`, `a-accueil.png`, `b-accueil.png`...).
