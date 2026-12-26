# 18.153: a real rest after 2 matches in a row; « Autoriser 3 matchs de suite »; the guaranteed-matches card folds

## What the owner decided (Rayan, 26 Dec. 2026, his words, in order)
Asked whether a team that just played 2 matches in a row may play its third 15 minutes later or must sit out a whole match:
1. « Pourquoi il y aurait un 15 min de pause? Met 10 minutes de pause, mais idéalement ça n'arrive pas. Ajoute une option d'autoriser
   3 matchs de suite, mais ça ne devrait JAMAIS ARRIVER. Si ça arrive (ça veut dire que l'option est on, d'ailleurs, met là où tu penses
   que c'est le mieux par rapport au UI), l'option doit être cochée et met les back to back. »
2. Then, correcting himself: « Pas 10 minutes, juste met les back to back ».
3. About the Rules page on his phone (screenshot): « Where's the arrow in matchs garantis to collapse and expand? » (the card
   « Horaire équitable » under it has the chevron, « Matchs garantis par équipe » has none).
Earlier (23 Dec.): « 5 min, ce n'est pas du repos ». Standing: « Jamais après fermeture » comes right after the hard rules.

## How the lead reads it (binding for this change)
- No short pause is ever used as a rest: no 5, 10 or 15 minutes. After 2 pool matches in a row a team has rested only once it sat
  out ONE WHOLE MATCH (an empty slot of the grid), or when a pause the organizer set lies between. This is the hard rule
  « max matches in a row » itself. It is what branch rest-rule already implements in js/sched/ledger.js (restedAt, backToBack with
  the pauses, pausesOf, rightAfter, poolRuns(ev, ms), busyBook(ev, ms)): keep it, review it, finish it.
- New option « Autoriser 3 matchs de suite », off by default. It is the existing setting rules.maxPlay shown as a checkbox:
  unchecked = 2, checked = 3 (one mechanism per job: no second field). Checked: the generator may play a team 3 pool matches truly
  back to back, on the grid. « Ça ne devrait JAMAIS ARRIVER »: even checked, a third match in a row is a LAST RESORT, used only when
  the day would otherwise end later AFTER CLOSING TIME, never just to end earlier inside the hours.
- So one new term in the judge, right after the minutes after closing time (before the number of late matches and the end of the day): the number of
  pool matches that are a third (or later) match in a row. Rayan's order becomes: hard rules, after closing, « no third match in a
  row », the end of the day, the finals, ...
- The card « Matchs garantis par équipe » of the Rules page folds like the other cards of that page.

## The design to implement
Base: branch rest-rule in /home/user/sideout-rest = 18.152 + the hard rule « a rest is one whole match or a pause » (one commit,
unit tests green, structure green, the bench's own checker already on the same rule). /home/user/sideout is 18.152 (read-only).

A. js/sched/ledger.js: review what is there (the predicate, restedAt, the pause clause, rowAfter's jump, inRowSlots on the grid) for
   correctness and for agreement between the grid (inRowSlots) and real times (backToBack): a schedule the pool placers think legal
   must be legal for the hard rule. IN_ROW_GAP (15 minutes) now only says how short a stop may be and still be an organizer's
   pause that rests a team, and what « right after » means for a referee: rewrite its comment so, with Rayan's sentences.
   Add: IDEAL_IN_ROW = 2 (named, with Rayan's « ça ne devrait JAMAIS ARRIVER »; the ideal is maxPlay when the setting is lower)
   and one function that gives the pool matches of a schedule that are past the ideal in a run (each match once, not once per
   team), built on poolRuns. Read by the judge (B) and the report (E).
B. (CORRECTED by the lead, 26 Dec. 14:50 UTC, after the implementer's note on default tournament 9: with the term after lateN, 4
   third matches in a row were used to turn 3 matches after closing into 2 with the SAME 60 minutes after closing. Rayan: « ça ne
   devrait JAMAIS ARRIVER ». The term goes right after lateMin and BEFORE lateN: a third match in a row is used only when it cuts
   the minutes after closing time, never for the number of late matches. Whoever reads this after the first implementation moves it,
   with its tests and docs.)
   js/sched/objective.js: the new term in OBJ_KEYS after lateMin and before lateN, filled for a whole schedule (objective) and, as
   far as it can be told before the playoffs exist, for the quick vector (quickScore: on the slot grid, inRowSlots). Everything
   that lists or indexes the vector follows (objPlaced, objVec, the readers of report.v in the pages and in build.js
   otherOptions / groupedOf, the bench fingerprint and its --compare, docs). With maxPlay 2 the term is always 0.
C. The build (js/sched/build.js; contract.js for the reader and the build's memory; place-pools.js): the pool placers, tighten,
   regroup, polish, reserveSwiss and retimePools read « how many in a row the placers aim at now » through ONE reader of
   contract.js instead of maxPlay(ev): min(maxPlay, IDEAL_IN_ROW) the ideal way, maxPlay(ev) the allowed way (kept in BUILD, the
   build's memory). buildEvent0 builds the ideal way. Only when maxPlay(ev) is above the ideal AND the schedule it would keep ends
   after closing time (lateMin > 0), it builds the allowed way too and the judge chooses among everything completed (objCmp: fewer
   minutes after closing first, then fewer third matches in a row). With the box unchecked a build is exactly one pass, as today.
   Deterministic (same seed, same order). The hard rule and the tools of edits.js keep maxPlay(ev). Keep buildEvent0 readable as
   its numbered steps; no function over 80 lines; nothing kept on the tournament.
D. js/sched/edits.js, referees.js: no change beyond what the base already did. Add to the known debt of CLAUDE.md: with the box
   checked, the tools after the build (redo a category, adjust, an absent team) place by the hard rule, so a third match in a row
   is not yet a last resort for them.
E. js/sched/report.js fairness: one more list, the teams that play 3 matches in a row (team, day), so the page can say it; the
   page (js/organizer.js, where the other notes of a schedule are written) gets ONE plain sentence for it, not an alarm
   (the organizer allowed it): T('…') with French (vous) and Spanish.
F. The Rules page (js/organizer.js, fold 'rules:fair', the line stp('rules:maxPlay', …); the click in js/click-org.js or
   js/actions.js): the stepper becomes the checkbox built with the existing tog helper, label « Autoriser 3 matchs de suite »
   (English key 'Allow 3 matches in a row'): unchecked = maxPlay 2, checked = 3. A tournament whose data holds another number
   (1 or 4) shows checked from 3 up and keeps its number until the box is clicked. Explanation (explain / the tog hint), in the
   organizer's words: by default a team never plays more than 2 matches in a row and then rests for one whole match; checked, the
   schedule may play a team 3 matches in a row, only when the day would otherwise end after closing time. ev.schedStale when a
   schedule exists, as the stepper did. The fold's chips and every other text that shows « {0} matches in a row max » stay true.
   Remove what the stepper leaves behind (dictionary lines, stepField key) unless still used. The « fit levers » of
   js/organizer.js that read rules.maxPlay (search fitLevers, probeWith, near lines 2850 and 2948) must stay coherent: a lever
   that offers one more match in a row IS this checkbox (2 -> 3 only) and its sentence says so.
   The sentence under the old stepper (« Breaks are kept as short as possible: never 3 in a row… ») is stale since 18.150
   (Rayan, 21 Dec.: 3 breaks in a row are not a problem): rewrite or remove it, with its dictionary lines.
F2. ADDED by Rayan while this was being coded (26 Dec. 2026): « Oublie pas de rajouter l'option des 3 matchs de suite pour faire
   marcher l'horaire pour les modifications ». In « Pourquoi cet horaire » / the changes an organizer would make (the card that
   lists what makes the schedule fit, e.g. under « Les équipes se reposent … une équipe joue au plus 2 matchs de suite », with a
   checkbox per change, its new end and what it costs: fitLevers / probeWith in js/organizer.js), « Autoriser 3 matchs de suite »
   MUST be one of the changes offered whenever the box is unchecked and trying it ends the day earlier after closing time or
   inside the hours it could not reach: shown like the other changes (the new end, the gain, and its cost in the organizer's
   words: some teams play 3 matches in a row), applied by the same « Appliquer » path (before / after and « Annuler » as the
   other changes), and « Essayer tous les gains ensemble » includes it. If a lever for one more match in a row already exists,
   it becomes exactly this (2 -> 3 only, this label); if none exists, add it the way the other levers are made. One unit or
   regression check proves the lever appears on a day too full and applies.
G. Same page: the card « Matchs garantis par équipe » (search 'Guaranteed matches per team' near line 662) becomes a fold like
   'rules:fair' (the fold helper, a data-fold key, the chevron, chips that sum it up when closed: the number and the way chosen).
   keepView keeps it open or closed across redraws; open the first time, as the others are (check how they start).
   Every screen where that card is drawn (the Rules page, the creation steps « Étape 2 sur 3 ») gets the same card.
H. Tests, written first and seen failing where the base does not already cover them: tests/unit/ledger.test.js (the new count),
   objective.test.js (the place of the term: a schedule with a third match in a row loses to one without unless it ends less
   late after closing), build.test.js: (1) box unchecked: never 3 in a row, every team rests a whole match after 2, and no
   pool match starts off the grid because of a rest; (2) box checked on a day that fits: no third match in a row at all;
   (3) box checked on a day that does not fit: thirds are used, back to back on the grid, and the day ends less late than
   unchecked. Keep the folder around 60 s. tests/stress.js: one named scenario with the box checked on a day too full, one on a
   day that fits (genRandom already draws maxPlay). tests/regression.py covers the pages: run it with --ui and report what
   differs (the Rules page will, on purpose); do not update the reference.
I. Docs: CLAUDE.md (the paragraph of the owner's decisions; the rows « Max matches in a row », « Who is busy when », « Which of two
   schedules is better »; the path of a build; the list of named numbers; the recipes that name maxPlay; known debt: line 1 about
   « 3 breaks in a row » may be stale too, fix what you touch) and docs/horaire.md (French, vous).
J. Do NOT: bump the version, update tests/golden.json or tests/bench-baseline.json or tests/pages-baseline.json, push, touch main
   or the other worktrees. Commit on branch rest-rule only (several commits are fine). The lead runs the whole bench, the
   references and the deployment.

## Checks the implementer runs, and reports with their real output
python3 tests/structure.py ; TZ=America/Toronto node --test tests/unit/ ; for f in js/*.js js/sched/*.js; do node --check "$f"; done ;
tools/format.sh ; python3 tests/pages.py ; python3 tests/regression.py --ui ; TZ=America/Toronto node tests/stress.js --selftest
(REF_OVERCAP is already missed on 18.152: not yours, but say if you see why) ; a bench of the named scenarios only, at most 60 at a
time with --only (ids starting with a-, e-, n-, vrs-), --no-ops, compared with
/tmp/claude-0/s/044065882602/scratchpad/bench153r/bench-rest.json (the base: must be identical wherever maxPlay is 2 or less) ;
the ten default tournaments of /tmp/claude-0/s/044065882602/scratchpad/tmp/specs.txt through
TZ=America/Toronto node /tmp/claude-0/s/044065882602/scratchpad/audit/gen.js '<spec>' --repo /home/user/sideout-rest , once as they are and once
with "ev":{"rules":{"maxPlay":3}} : END, minutes after closing, thirds in a row, rows off the hour.
