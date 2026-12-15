# Found in pass 0 (organisation), not fixed

Pass 0 changed no behaviour. What follows was seen while moving the code and is left exactly as it was, for the pass named.
Line numbers are those of `js/sched/` at the end of pass 0.

**This file is removed with the folder before the merge. Everything a later person needs from it is in `CLAUDE.md` (« Known
debt », « Testing », the recipes) or in the header of the file concerned; this list only keeps the trail of pass 0.**

## One setting read several ways

1. **Max matches in a row** was read three ways in `js/sched/`: `ev.rules.maxPlay || 2` (the placers and the hard rule),
   `Math.max(1, +(ev.rules || {}).maxPlay || 2)` in `placeFree` and `adjustPlan`, the raw `rules.maxPlay` in `fairness`.
   All of `js/sched/` now reads `maxPlay(ev)`, which keeps the guard of the two tools and the default of `DEF_RULES` (the
   same 2). These three reads were NOT the same for a tournament that is not the app's: no `ev.rules` (the placers threw,
   now 2), no number (`fairness` flagged nothing, now flags a run over 2), a text, 0 or a negative number. None of these
   reaches the app (`load()` and `mkEv` merge `DEF_RULES`, the stepper keeps 1 to 6), and the bench is identical; it is the
   one place where the program is not literally the one of before pass 0. Said in the comment of the reader. Left: the page
   files (`organizer.js`, `tournament.js`) still write `|| 2` themselves.
2. **The time slot**: `slotMin(ev)` everywhere in `js/sched/` (`mLen` included since the fix of pass 0). The page files still
   write `ev.slot || 30` about a dozen times (`organizer.js`, `actions.js`, `tournament.js`, `views.js`, `grid.js`).
2b. **Courts one referee team covers** (`refCap`, `contract.js`): without a number the reader answers 1, `DEF_RULES.refCourts`
   says 2, `load()` writes 2 and the stepper of `actions.js` starts from 2. A tournament of the app always holds a number,
   so the 1 is reached only by a tournament built by hand (the bench sets 1, 2 or 3 itself). Not changed: it would change
   schedules. Pass 1 settles which is right, with Rayan.
3. **Long breaks** (`ev.rules.maxBreak`): read by `maxBreak(ev)` in two places only (the urgency of `packTape`, the vector
   `objective`). `breakRuns`, `poolBreaks`, `breakTeams` and `fairness` count runs of 3 whatever the setting says.
4. **`ev.rules.refPreferBreak`** (« Give referee duty to teams with 2 breaks in a row ») is stored, shown as a switch and set by
   default, and read by nothing in the generator.
5. **`ev.rules.keepCourts`** is read by `objKeys` only (the vector that is logged, not the score that decides).
6. `d.startAt`, `d.advAll`, `d.consAll` are read raw in several files. `d.prefCourts`: every read of `js/sched/` goes
   through `prefOf` since the second fix of pass 0 (`prefOut`, `placeFree`, the `own` of `autoSplit`: the same answer for
   the sorted lists without doubles that the app writes), except the test « did any category ask for courts » of
   `autoSplit`, which a category whose courts were all removed still answers yes to: making it agree with `prefOf` changes
   the schedule of such a tournament (pass 4).
6b. **The closing rule** (« after closing, only the courts that close last keep going ») was written four times
   (`courtOpen`, `slotsOf`, `rulesCourtHours`, `fit0` of `placeBracket`); one helper now, `closesLast` (`calendar.js`).
   Three of the four copies read the raw `byCourt` list and the fourth the hours with their fallback: the same once the
   day went through `syncDays` (every tournament made, loaded or built), not for a day written by hand with holes in it,
   where the three found no last court at all.
6c. **Which brackets a category has** was written three times (`placePlayoffs`, `absentTeam`, `rulesBracketRounds`): one
   place now, `bracketsOf` and `consSeeds` (`brackets-model.js`).
6d. **« In a row » is counted four ways** (`rulesInRow`, `inRowSlots`, `placeFree`/`adjustPlan`, `fairness`); not merged,
   it changes schedules and warnings (around a pause, the slot grid and `fairness` say « in a row », the hard rule does
   not). `IN_ROW_GAP` names the 5 minutes. CLAUDE.md known debt 6.
6e. **The format of a playoff round** is worked out by `fmtForRound` and again by `roundMin`, which disagree for a
   quarter-final with no format of its own (played in the earlier rounds' format, timed with the final's). As found;
   CLAUDE.md known debt 5.

## Two mechanisms for one job

7. **Who is busy when**: `packPools`, `packTape`, `placeBracket`, `placeFree` and `adjustPlan` each build their own table of
   who plays and referees when. `ledger.js` checks the result afterwards; it is not what the placers ask (pass 3).
8. **The first referee of a pool match** is drawn inside `packPools` and inside `packTape`, by two copies of about the same
   code, and a third way by `placeFree` (`edits.js`: the first free team of the pool) for the matches it places after the
   build; `adjustPlan` takes a referee off with its own test of who is busy (pass 1, into `referees.js`).
8b. **Court hours after the build**: `placeFree` and `adjustPlan` never call `courtWin` or `courtOpen` (`calendar.js`). They
   read the day's start and the pauses; `placeFree` looks up to 24 hours after the start. A court that opens later or closes
   earlier than the day, and the closing time itself, are not respected by these two tools (`schedViolations` and
   `overHours` report it afterwards). Pass 3.
9. **Which try is better**: `schedScore` and `quickScore` now share one table of weights (`SCORE`), but `packPools`,
   `packTape`, `polish`, `placeBracket`, `placePlayoffs` and `pickBracketRef` each rank their own tries with numbers written
   in place (examples: `place-pools.js` `c += 1000`, `cur += 500`, `sc += 20`; `referees.js` `v.refs * 10`). These were
   NOT turned into named constants in pass 0: their reasons are in the comments around them when there is one, and naming
   them properly needs the pass that owns each file (1: objective and referees, 2: playoffs, 4: pools). The same holds for
   the plan ideas (`planIdeas`, `pools-model.js`: pools of 4 to 9, at most 8 pools, weights 10 and 3). What pass 0 did
   name: the width of the search (`SEARCH`, `build.js`: how many draws, layouts and retries) and the thresholds of the
   search for a later start (`DELAY_*`).
9b. **The order of the pairs.** A pool has a fixed order when the organizer typed one or when `autoPairs` finds one of
   Chris's (`SEQ_DEF`: 4 and 5 teams; `SEQ_4G`: 6, 7, 9 and the crossed 8 with 4 matches each); a pool of 3 has none.
   `packPools` keeps every fixed order strictly; `packTape` keeps a typed order strictly, Chris's strictly up to 4 teams,
   and sets `j.ord = false` above (the big matches for the end; `o.soft` follows his sequence more closely). An earlier
   version of this note and of the headers said « strictly only for pools of 3 and 4 », which was wrong for `packPools`
   (reviewer of pass 0); the headers of `pools-model.js` and `place-pools.js` and the map of CLAUDE.md now say the above.
9c. **Thresholds with no name** outside the placers' weights were named in the second fix of pass 0, each with what is
   known of its reason: `IN_ROW_GAP`, `CLASH_LOOK_BACK`, `SEAT_DEPTH`, `GRID_SLOTS`, `FMT_MIN`, `REF_PICK`, `PAUSE_HOPS`,
   `FIT_TRIES`, `REF_SPREAD_NONE`, `NOW_STEP`, `FREE_SPAN`, `SLOT_DEF`. For most, the reason was never recorded.
10. **A later start**: `delayGain` (`objective.js`) weighs a team with 3 breaks 60 where `SCORE.breaks` weighs a run 45 (they
    do not count the same thing: teams, runs). Left as found.
11. **Longer pools** are handled twice in a build: `retimePools` inside `schedFrom`, then `relayPlan`/`relayApply` at the end
    of `buildEvent` (the wrong-way call recorded in `tests/structure.py`). Already in CLAUDE.md's known debt.

## State and side effects

12. `schedFrom` writes `ev.divCourts` and `ev.courtNet` for **every** candidate it completes; `placeBracket` and
    `placePlayoffs` read them, and `placePlayoffs` writes `ev.courtNet` back. They are right at the end of a build only
    because the kept schedule is built once more last. Passing them as arguments changes the signature of the playoff
    placer and of `rebuildPlayoffs`: pass 2.
13. `absentTeam` (`edits.js`) records each forfeit through `doForfeit` of `js/actions.js`, which also notifies the teams,
    closes the dialog, shows a toast and redraws the page, from inside a tool of the generator (wrong-way call recorded).
14. `syncSwiss` is called by `render()` on every redraw of every page (`views.js`), guarded by `swissBusy`.
15. The trial builders of the pages are not in `js/sched/`: `capProbe`, `schedPreview`, `refMissing` (`organizer.js`),
    `probeWith`, `fitLevers`, `poShortage` (`tournament.js`). They all go through `simulate`, but each sets up its own trial.

15b. **What outlives a call, beyond the list pass 0 first wrote** (now at the top of `build.js`): `swissBusy` (`edits.js`), and
   two draws seeded by the clock, so not repeatable: the « random draw » of `makePools` (`rng(Date.now() % 1e9)`) and the
   referees of a bracket drawn again in `absentTeam` (`rng(Date.now() % 100000)`). `BUILD` is a variable of the whole
   generator that the placers read without being handed it: an argument in the passes that rework them.
15c. **Ten functions are longer than 80 lines** (`KNOWN_LONG` in `tests/structure.py`, with the pass of each): `packTape`,
   `packPools`, `tapeOptions`, `polish` (4), `placeBracket`, `placePlayoffs` (2), `schedScore` (1), `placeFree`, `adjustPlan`,
   `absentTeam` (3). Pass 0 split `buildEvent0`, `schedFrom`, `retryBest` and `schedViolations`, which could be cut without
   touching what they decide; these ten hold the placing itself.

## Comments and notes that no longer match the code

16. `spec.md` (A and B) lists `m.slot` and `ev.report.viol`: nothing writes them. The data contract at the top of
    `contract.js` was checked against the code and leaves them out.
17. The seed of a build comes from `sig(ev)`, which holds the categories and their teams only: two tournaments with the same
    teams and different settings share their draws (harmless). The comment of `buildEvent0` said otherwise; corrected in the
    fix of pass 0.
18. `pickOrders` (now in `columnLayouts`) ranks the orders of categories with the same fixed draw for every tournament
    (`rng(7919 + 50)`), on purpose (« the orders tried never depend on luck »).

## For whoever publishes

19. `sw.js` keeps no list of scripts: each one is cached the first time it is fetched, under its `?v=`. Pass 0 moved code
    between files without changing the version (as asked). A phone that already has 18.92 cached would mix old and new
    files, and the page would not start: the old `js/model.js` declares `refCap` and `refWide`, the new
    `js/sched/contract.js` declares them again (a syntax error: that file does not load, nothing of the generator after it
    works), and the old `js/organizer.js` no longer finds what moved. **The version must change before this branch reaches
    a site people use**: `python3 tools/set_version.py <version>` in the commit that brings it to `main` (it already
    rewrites the `?v=` of the scripts of `js/sched/`). `tools/check.sh` now says so on a branch and fails on `main`.
20. The bench's reference run (before pass 0) already fails hard rules in 342 of 382 scenarios, almost all after an
    after-generation tool (`OP:adjust:*`, `OP:relay:*`, `OP:absent:*`), plus `TEAM_MAYBE`, `REF_OVERCAP`, `START_AT`,
    `LATE_DAY` after the build itself. Pass 0 leaves every one of these counts identical.
21. `tests/regression.py --ui` failed once in ten runs on the final code of pass 0 (`BROKEN: guaranteed`: the capacity card
    had no option yet, `"options": []`), then passed nine times in a row with nothing changed. That section waits, by the
    clock, for a search that runs in the background of the page. The cause was not established: it may be the wait, or a
    search that stops when the card leaves the page for a moment (`c.halted` in `capKick`). To watch; a rerun settles it.
    Now in CLAUDE.md, « Testing ».

## The tests themselves

22. **The fingerprint of the bench was too narrow for a change of organisation** (reviewers of pass 0): it held the teams,
    court, time, length and referee of each match, but not its format, its Swiss round, how its referee was found
    (`refCoi`, `refDouble`), the report of the build (`ev.report`: options offered, measures, layout) nor what an operation
    returns; and nothing ran the search for a later start. The fix of pass 0 widened it (`B.fp` in `tests/stress.js`, and a
    new operation `delays`). The code before pass 0 (commit 08662ff) was run again with the wide fingerprint:
    `/tmp/claude-0/clean/bench-pass0-base-wide.json` (the narrow one, `bench-pass0-base.json`, only compares with the old
    `tests/stress.js`).
    Second fix of pass 0: (a) a bench file now says which fingerprint it holds (`fpv`; a file without it is told by the
    operation `delays`), and `--compare` refuses two different ones instead of « 382 of 382 differ »; (b) **the reference
    is in the repo**, `tests/bench-baseline.json` (hard-rule counts and fingerprints of the 382 scenarios), identical to the
    run of the code before pass 0, and every run of the bench judges itself against it (a run with nothing to compare with
    could not fail before); (c) the result files go to the system's temporary folder, no longer to a folder of the author.
    See CLAUDE.md, « Testing ».
23. **What `tests/structure.py` cannot see** (its header lists it): it reads text, so a call through a name built at run time,
    and a local variable named like a top-level function of a PAGE file (26 such names today: `go`, `stage`, `cap`, `load`,
    `pick`...), escape it. Between the files of `js/sched/` a local variable may no longer be named like a function of a
    lower layer. A word as common as `check` counts as used when any file writes it.
    Second fix of pass 0 (reviewers): the header is now checked both ways and part by part (« Offers » names only what the
    file declares and another file uses, « Uses » only files and names it takes; « Inside » for the rest); a known wrong-way
    call is excused for one calling function, not a file; a long function is listed with its length and may not grow; the
    two lists are compared with the commit the work started from and only get shorter; a comment may not carry the code of
    a finding (F14, R62, L2). In « Offers » a plain lowercase word that happens to be a function of ANOTHER file is not
    seen as a false offer (only names written like names are).
