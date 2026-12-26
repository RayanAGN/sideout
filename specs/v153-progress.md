# v153 progress (branch rest-rule, /home/user/sideout-rest)

Base: 130be22 (wip: rest = one whole match or a pause). Structure green, 135 unit tests (134 pass, 1 todo) at the start.

## Done (committed)
- A ledger.js: IN_ROW_GAP comment rewritten, restedAt comment (18.153), thirdsInRow(ev, ms), busyBook(ev, ms, max) holds the maximum
  (rowAfter(t, s, e) no longer takes it), rowAfter walks the NEAREST neighbour (bug with matches of different lengths), tests.
- B objective.js: OBJ_KEYS term 'thirds' after lateN; objective() (thirdsInRow), quickScore (gridThirds on the slot grid); tests.
- C contract.js: IDEAL_IN_ROW, idealInRow(ev), inRowAim(ev) (BUILD.inRow); place-pools.js and reserveSwiss read inRowAim;
  retimeInOrder's book made with inRowAim; build.js: searchSchedules (steps 1-3), lastResort, buildEvent0 searches a second time with
  BUILD.inRow = maxPlay only when lastResort; each full entry keeps inRow, keepSchedule makes the kept one again the same way;
  groupedOf and otherOptions never take more thirds than the best / the kept.
- H unit tests: ledger (2), objective (2), build (3: unchecked, checked+fits, checked+too full).

## Left
D debt line (CLAUDE.md), E report + page sentence, F checkbox, G fold, H stress scenarios, report.js old vectors guard, justify.js k,
I docs, checks (pages, regression --ui, selftest, named bench compare, ten tournaments).

## Decisions where the spec was silent (or contradicts itself)
- IDEAL_IN_ROW lives in contract.js (layer 0), not ledger.js as A says: C needs it in a reader of contract.js and a file may only
  use the files above it.
- busyBook(ev, ms, max = maxPlay(ev)): the book holds the maximum; the pools of a build pass inRowAim, the tools keep the hard rule.
  So the ledger itself never reads the build's memory.
- thirds stays AFTER lateN as B says. Consequence seen on default tournament 9 (10 courts M16+W12+C8, box checked): same 60 minutes
  after closing, 3 -> 2 matches after closing, 4 third matches in a row used. The lead's sentence « only when the day would
  otherwise end later after closing time » would want thirds BEFORE lateN. Reported, not changed.
- lastResort looks at bestOf(full) of the first search (groupedOf never ends later after closing than the best).

## NOTE FROM THE LEAD (14:50 UTC): your remark on « thirds after lateN » is right
The specification's section B is corrected: the term goes right after lateMin and BEFORE lateN (a third match in a row only when it
cuts the minutes after closing time). Move it, with its tests and docs.
