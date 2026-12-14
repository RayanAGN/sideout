# Found in pass 0 (organisation), not fixed

Pass 0 changed no behaviour. What follows was seen while moving the code and is left exactly as it was, for the pass named.
Line numbers are those of `js/sched/` at the end of pass 0.

## One setting read several ways

1. **Max matches in a row** is read three ways. `maxPlay(ev)` (`contract.js`: `ev.rules.maxPlay || 2`) by the placers of the
   build and by `schedViolations`; `Math.max(1, +(ev.rules || {}).maxPlay || 2)` by `placeFree` and `adjustPlan` (`edits.js`);
   the raw `rules.maxPlay` by `fairness` (`report.js`: it relies on the value `load()` always stores; with none, `maxRun >
   undefined` is never true and the warning would not show). Pass 3 (the tools) and the report: all through `maxPlay(ev)`.
2. **The time slot**: `slotMin(ev)` everywhere in `js/sched/`, except `mLen` (`calendar.js`) which reads it through the
   match's tournament (`evById(m.ev)?.slot || 30`). The page files still write `ev.slot || 30` about a dozen times
   (`organizer.js`, `actions.js`, `tournament.js`, `views.js`, `grid.js`).
3. **Long breaks** (`ev.rules.maxBreak`): read by `maxBreak(ev)` in two places only (the urgency of `packTape`, the vector
   `objective`). `breakRuns`, `poolBreaks`, `breakTeams` and `fairness` count runs of 3 whatever the setting says.
4. **`ev.rules.refPreferBreak`** (« Give referee duty to teams with 2 breaks in a row ») is stored, shown as a switch and set by
   default, and read by nothing in the generator.
5. **`ev.rules.keepCourts`** is read by `objKeys` only (the vector that is logged, not the score that decides).
6. `d.prefCourts`, `d.startAt`, `d.advAll`, `d.consAll` are read raw in several files; only `prefOf` has a reader.

## Two mechanisms for one job

7. **Who is busy when**: `packPools`, `packTape`, `placeBracket`, `placeFree` and `adjustPlan` each build their own table of
   who plays and referees when. `ledger.js` checks the result afterwards; it is not what the placers ask (pass 3).
8. **The first referee of a pool match** is drawn inside `packPools` and inside `packTape`, by two copies of about the same
   code (pass 1, into `referees.js`).
9. **Which try is better**: `schedScore` and `quickScore` now share one table of weights (`SCORE`), but `packPools`,
   `packTape`, `polish`, `placeBracket`, `placePlayoffs` and `pickBracketRef` each rank their own tries with numbers written
   in place (examples: `place-pools.js` `c += 1000`, `cur += 500`, `sc += 20`; `referees.js` `v.refs * 10`). These were
   NOT turned into named constants in pass 0: their reasons are in the comments around them when there is one, and naming
   them properly needs the pass that owns each file (1: objective and referees, 2: playoffs, 4: pools).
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

## Comments and notes that no longer match the code

16. `spec.md` (A and B) lists `m.slot` and `ev.report.viol`: nothing writes them. The data contract at the top of
    `contract.js` was checked against the code and leaves them out.
17. `buildEvent0` says « the same tournament and settings always give the same schedule »: the seed comes from
    `sig(ev)`, which holds the categories and their teams only. Two tournaments with the same teams and different settings
    share their draws (harmless, but not what the sentence says).
18. `pickOrders` (now in `columnLayouts`) ranks the orders of categories with the same fixed draw for every tournament
    (`rng(7919 + 50)`), on purpose (« the orders tried never depend on luck »).

## For whoever publishes

19. `sw.js` keeps no list of scripts: each one is cached the first time it is fetched, under its `?v=`. Pass 0 moved code
    between files without changing the version (as asked). A phone that already has 18.92 cached would mix old and new
    files: **the version must change before this branch reaches a site people use.**
20. The bench's reference run (before pass 0) already fails hard rules in 342 of 382 scenarios, almost all after an
    after-generation tool (`OP:adjust:*`, `OP:relay:*`, `OP:absent:*`), plus `TEAM_MAYBE`, `REF_OVERCAP`, `START_AT`,
    `LATE_DAY` after the build itself. Pass 0 leaves every one of these counts identical.
21. `tests/regression.py --ui` failed once in ten runs on the final code of pass 0 (`BROKEN: guaranteed`: the capacity card
    had no option yet, `"options": []`), then passed nine times in a row with nothing changed. That section waits, by the
    clock, for a search that runs in the background of the page. The cause was not established: it may be the wait, or a
    search that stops when the card leaves the page for a moment (`c.halted` in `capKick`). To watch; a rerun settles it.
