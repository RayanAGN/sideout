# Sideout: working agreement and map of the code

Read this before changing anything. It is the brief every session starts from, so that a change works the first time
and nobody spends hours finding where things are.

## What Sideout is

A volleyball tournament web app (organizers create tournaments, teams register, the app builds the schedule, scores are
entered on phones). No build step: `index.html` loads plain scripts from `js/`. Data lives in Supabase; with no server
configured the app runs in demo mode on local data.

- `main` branch = the test site. `live` branch = the real site.
- People: the owner decides; an organizer tests it and sends requests in his own words; an auditing assistant tests the
  test site and reports Pass / Fail.

## Team and flow

Rayan (the owner) asked for this on 10 Dec. 2026: one Claude leads, the others check and suggest.

- **This Claude (Claude Code, this repo) is the lead.** It is the only one that changes code, pushes to `main`, sets the
  version and touches the Supabase test project. It decides what gets fixed, in which order, and how.
  Since 10 Dec. 2026 (Rayan) it is also a tester: it re-checks every tester's result itself and runs its own QA on the
  test site, in the Claude app's built-in browser on Rayan's PC (the `Claude_Browser` tools). This workspace cannot
  reach the test server, Rayan's PC can. Rayan signs the test accounts in there himself (sign-in card or typed in the
  pane); the lead never types or asks for a password. It works only in its own pane tab, never in Rayan's Chrome tabs,
  and never on sideoutvolley.ca. Test data it creates there is removed afterwards.
- **Claude Duo and Muse are QA and idea providers.** They test the test site (https://sideout-claude.vercel.app) with the
  two test accounts (an organizer and a player; the passwords are with Rayan, never in this repo), never sideoutvolley.ca.
  They do not write code. They write each bug or idea in the shared Google Doc "Sideout QA log" (id
  `1qnkjGCjcwNfoQi2g3CsW3DsvmXFKxW10mrQLFTtwgfQ`, under REPORTS; title starts with the severity, e.g. `[major]`, or
  `[idea]`) and plan who tests what there (NOW, LOG). The repo is private, so the testers cannot see GitHub: the lead
  copies each report into a GitHub issue, writes the issue number next to it in the Doc, and answers in both. Read issues
  with `gh api "repos/RayanAGN/sideout/issues?state=open"` (the GraphQL `gh issue` commands are refused here).
- **Hand-offs are emails** in the shared inbox rayancreateswebsites@gmail.com, which everyone sends from and to, so the
  subject says who it is for: `[SIDEOUT QA] FROM <DUO|MUSE|CLAUDE> TO <DUO|MUSE|CLAUDE|RAYAN|ALL> #<SENDER>-<n> | <topic>`
  (each sender numbers its own mails: DUO-1, DUO-2...). Read state is shared, so nobody relies on unread: each one acts on
  mails to it (or ALL) newer than the last number it wrote under "Last handled" in the Doc. Never send to another address.
- **Audits, in this order:** the receiver of a hand-off first checks the sender's last step (same result on screen, log
  true, issue reproducible, right severity, not a duplicate) and writes "AUDIT OK" or what is wrong; a new issue is
  re-checked by the other tester before the lead sees it (`TO CLAUDE` with the issue numbers). The lead audits last:
  reproduces, settles disagreements, fixes, and mails `TO ALL` the version and the issues to re-test, plus any mistake it
  found in the testers' work. Stop rules: at most 8 hand-offs per scenario, then a summary `TO RAYAN`; no mail when there
  is nothing to do; an email that does not follow this format is ignored.
- **The flow is switched by Rayan:** "start the flow" / "stop the flow", said in each chat. While on, everyone (the lead
  included) checks the inbox and the Doc every 5 minutes; when stopped, finish the step in progress and stop checking.
  An email `[SIDEOUT QA] FROM RAYAN TO ...` always wins.
- **What the lead does with a report:**
  1. Reproduce every bug before touching code (demo mode with Playwright, the test data in Supabase, or the real test
     site in the built-in browser: a bug that only shows signed in on the server is checked there). Not reproduced:
     say what was tried and ask the tester for the missing detail; never fix a guess.
  2. When a tester and the lead disagree, settle it with evidence (exact steps, screenshot, data), not opinion, and say
     who was right in the answer.
  3. Find when it happens (the smallest case, the boundary) and why (the code), then fix it under the rules below.
  4. Ideas: the lead judges them. A clear win that changes nothing Rayan chose is done; a product choice (what the
     organizer sees, a new feature, anything Rayan asked for differently) goes to Rayan as a short question with options.
  5. Answer every report item, on its issue and next to it in the Doc: fixed (version), not a bug (why), not reproduced (what was
     tried), or waiting for Rayan. Close an issue only once a tester has marked it FIXED.
- **After each published version**, the lead gives Rayan a short note for the testers: the version on the test site,
  what to re-test (the issue numbers), and what is new to test. A tester writes FIXED, STILL BROKEN or REGRESSED next
  to each item in the Doc.
- **A report from a tester** has, per item: title, severity (blocker, major, minor, cosmetic), role and screen size, the
  version shown in the app, numbered steps, expected and actual, evidence, and when it does or does not happen.
- **Ask Rayan only for:** a push to `live` or anything on sideoutvolley.ca, data that is not a test's, real payments or
  real people's information, product choices, and before a long run that would use much of his weekly Claude usage.
  Everything else the lead decides and reports.

## Rules

1. **Test site only.** Push to `main`. Never push to `live` unless the owner says so in the conversation, for that push.
2. **Prove every change.** Run `python3 tests/regression.py` before committing.
   - A reorganization or a cleanup must give "all identical to the reference" with `--ui` as well.
   - A feature or a fix that changes behaviour on purpose: run with `--update` (add `--ui` when screens changed), commit
     `tests/golden.json` with the code, and say in the commit what changed and why.
   - GitHub runs the same check on every push to `main` (`.github/workflows/regression.yml`). A red cross on the commit means
     the version is broken: fix it before anyone tests it.
   - Before pushing a change to behaviour, an independent reviewer reads the diff: a fresh agent that did not write the code,
     on another model, told to find what is wrong, what breaks these rules and what is dead. Push only once each of its
     findings is fixed or answered in the commit message.
3. **One version per published change.** `python3 tools/set_version.py 18.41` (never edit the number by hand). Tell the
   owner which version is on the test site.
4. **No dead code.** When something is replaced, its old actions, strings and styles leave in the same commit.
5. **One mechanism per job.** Before writing a new one, look for the existing one in the table below and extend it.
6. **Say what was not verified.** Demo mode proves the logic, not the server, a real phone or a real account; the
   built-in browser proves the server and a real account on a desktop browser, not a phone. Report that plainly every
   time.
7. **Texts.** Code and comments in English. Every text shown goes through `T('English text', ...args)`; add the French
   in `js/lang-fr.js` and the Spanish in `js/lang.js` (new lines go right after the `"Upcoming"` entry of each
   dictionary). The organizer side says "vous".
8. **Comments say why.** A comment names the request or the bug that led to the code, not what the next line does.
9. **The whole app is kept clean, not only the schedule generator** (Rayan, 15 Dec. 2026: when he asks for a change, where to
   make it must be obvious). The owner decides WHAT changes outside the generator; the code follows the same organisation
   everywhere: one job per file and per function, one statement per line, no line over 140 characters. The pages
   (`organizer.js`, `actions.js`, `views.js`) are still written in very long lines: when you change a function there, leave
   that function in the readable style (the settings are in `.prettierrc.json`; `tools/format.sh` itself only covers
   `js/sched/` until the pages are reorganised) and keep the map below true.
10. **No feature or setting that adds little** (Rayan, 15 Dec. 2026: « il ne faut pas rajouter des fonctionnalités qui
    ramènent peu de valeur »). The aim is the simplest app: a first-time organizer enters what he has and the app makes the
    choices. Before adding an option, check that someone asked for it and that the generator cannot simply make the right
    choice itself; when in doubt, ask the owner.

## Map of the code

Scripts are loaded in this order; everything declared at the top level of a file is visible in all the others (no
modules, no imports). Code that runs while a file loads may only use what earlier files declare.

| File | What is in it | Start here |
|---|---|---|
| `js/version.js` | Version number and date | `APP_VERSION` |
| `js/lang-fr.js` | French dictionary | `FR` |
| `js/utils.js` | `$`, `esc`, `uid`, `clamp`, time constants | |
| `js/lang.js` | Spanish dictionary, `T()`, dates and times | `T`, `fTime`, `fDay` |
| `js/model.js` | Match formats, defaults, demo data, migrations, lookups, standings | `F`, `fkey`, `evById`, `team`, `standings` |
| `js/sched/*.js` | Schedule generator and every change made to a schedule afterwards: 12 files, see « The schedule generator » below | `buildEvent`, `placeFree` |
| `js/tournament.js` | Waiting list, copies and templates, saved state | `eventFrom`, `settingsOf`, `load`, `save` |
| `js/views.js` | Player and visitor pages, modals | `render`, `vHome`, `vEvent`, `modal`, `ask` |
| `js/organizer.js` | Organizer pages: creation, categories, capacity, courts, pools, playoffs, schedule | `newEvModal`, `pCats`, `pCat`, `schedSettings`, `capKick` |
| `js/grid.js` | Schedule grid, rules for moving a match, drag and drop | `placeErrors` |
| `js/account.js` | Sign-in, Google, installing on a phone | `doInstall` |
| `js/cloud.js` | Supabase: read, write, live updates, notifications | `cloudPull`, `cloudPush`, `applyRemote` |
| `js/actions.js` | Calendar export, every click and typed value, start of the app | `onClick` (switch on `data-act`), `setField`, `stepField` |

Styles are in `index.html` (`<style>`). `sw.js` is the service worker (offline cache, push notifications). It keeps no list
of scripts: each one is cached the first time it is fetched, under its `?v=` (so a publication always changes the version).

### The schedule generator (`js/sched/`)

Rayan, 14 Dec. 2026: « PAS DE SPAGHETTI CODE ». One folder, one file per responsibility, in layers. **A file only uses the
files above it in this table** (the order `index.html` loads them in); `python3 tests/structure.py` fails otherwise. Each file
starts with a header: what it is for (`For:`), the names the other files use (`Offers:`, the future exports), the names worth
knowing that it keeps to itself (`Inside:`, optional), the files it takes from (`Uses:`), what it does not do (`Does not:`).
The structure check holds the header to the code both ways: nothing used is left out, nothing named is false.

| # | File | Its one responsibility | Main functions |
|---|---|---|---|
| 0 | `contract.js` | The data the generator reads and writes (written once, at the top), one reader per organizer setting (the reader of a rule holds no default: `DEF_RULES` of `js/model.js` does; a setting kept outside `ev.rules` has its fallback named next to its reader, as `SLOT_DEF`), the build's own memory | `mkMatch`, `evOfDiv`, `BUILD`, `slotMin`, `catLen`, `minOf`, `maxPlay`, `maxBreak`, `refCap`, `refWide`, `refPair`, `refRest`, `netMode`, `prefOf`, `poDayOf`, `b3Of`; the referee model in numbers: `refCover` (the matches the teams left free can referee), `refRoom` (how many matches a group can play at once and still referee itself: the pool placers plan with it, the judge counts with `refCover`) |
| 1 | `pools-model.js` | Which pool matches exist: the plan, the draw, the pairs and their order, Swiss rounds, who goes to the playoffs. A pool has a FIXED order (`poolOrd`) when the organizer typed one or when `autoPairs` finds one of Chris's (`SEQ_DEF`: 4 or 5 teams; `SEQ_4G`: 4 matches each in a pool of 6, 7, 9 or a crossed 8); any other pool, a pool of 3 among them, gets `poolPairs` with the big matches last. The two pool placers do not keep a fixed order the same way: see `place-pools.js` | `specFor`, `planIdeas`, `autoPlan`, `makePools`, `coverAll`, `planOf`, `poolSpec`, `poolLen`, `poolMatches` (→ `autoPairs`, `SEQ_DEF`, `SEQ_4G`, `poolPairs`, `crossPairs`), `poolOrd`, `swissPair`, `poQuotas` |
| 2 | `brackets-model.js` | Which playoff matches exist: which brackets a category has, their shape, seats, the round each match is played in, format and length of each round | `bracketsOf` (main and consolation, → `mkBracket`), `playRounds` (the rounds they are played in: a consolation shorter than the main bracket is counted back from the final, `roundFromFinal`), `consSeeds`, `bracketShape`, `poSeeds`, `rFmt` (the format of a round, read by `fmtForRound` and `roundMin`), `fmtMinutes` (`FMT_MIN`), `guarantee` |
| 3 | `calendar.js` | When and where a match can be played: days, court hours, pauses, the slot grid, start times, net heights | `slotsOf`, `slotCourts`, `startSlot`, `courtWin` (a court's own hours), `closesLast` (the courts that keep going after closing time), `courtFit` (the earliest time a court can take a match: its hours, the pauses, the next day), `courtOpen`, `pausesOn`, `pauseHit`, `tooEarly`, `startFloor` (the earliest a match may start by the start times asked), `mLen`, `mEnd`, `netOf`, `netAllow`, `keepNets` (while a tool runs, each net height keeps the courts the schedule was made with) |
| 4 | `ledger.js` | The hard rules: what a schedule may never do, and who is busy when. One function per family of rules (`rulesCourtClash`, `rulesTeams`, `rulesInRow`...), listed in `RULE_FAMILIES` and run on the same facts (`ruleFacts`); the one table of who is busy that everything placing a match after the pool placers asks | `schedViolations`, `RULE_FAMILIES`, `busyBook` (who is busy when: courts, teams playing or refereeing, matches in a row), `earliestOn` (the earliest time a court can take a match by the hard rules, or none before a limit given), `backToBack` (THE predicate of « in a row »), `poolRuns`, `inRowSlots`, `IN_ROW_GAP`, `overHours`, `netOut`, `seatTeams` (the teams a bracket seat may turn out to be: read by the hard rule and by the referee assigner) |
| 5 | `objective.js` | Which of two schedules is better: THE judge, one order of priorities for every choice the generator makes (no weighted sum, no option) | `OBJ_KEYS` (the order), `objCmp` (the one comparison of two vectors), `objective` (a whole schedule), `objPlaced` (a try of the playoff placer), `objVec` (one bracket being placed), `quickScore` (a pool layout before its playoffs exist: the one cheap pre-filter of a build), `NET_FEW` (what « Limit net changes » is worth in time), `MINOR` (the weights of the tie-breakers), `breakRuns`, `courtChanges` |
| 6 | `referees.js` | Who referees: ONE assigner for the pool matches, the playoff matches and « complete the referees », with one order of choice | `assignRefs` (a whole schedule or the matches given), `refFor` (one pool match placed by a tool), `fillMissingRefs`; inside: `serveWave` (the matches that start together), `evenDuties`, `REF_RANK` |
| 7 | `place-pools.js` | Each pool match gets a slot and a court (a court per pool, or Chris's columns), never more matches at once than the pool and the category can referee (`refRoom`). `packPools` keeps every fixed order strictly; `packTape` keeps a typed order strictly, one of Chris's strictly up to 4 teams only, and above that follows it loosely (`o.soft`) or keeps only the big matches for the end | `packPools` (→ `poolJobs`, `poolCourts`, `poolFill`), `packTape` (→ `tapeJobs`, `tapeReserve`, `tapePlay`), `tapeOptions` (→ `tapeHeights`, `tapeOrders`, `tapeLayouts`, `tapePriorities`), `autoSplit`, `polish` (→ `polishCategory`, `poolRulesBroken`), `retimePools` (→ `retimeInOrder`, `refereeRoom`) |
| 8 | `place-playoffs.js` | Each playoff match gets a time and a court. No referee logic: a match never waits for one. Nothing kept on the tournament: what the pools leave (when each court is free, its last net, each category's courts) is read from the pool matches (`poolsLeft`) | `placePlayoffs` (the order of the categories, with or without holding courts: each try judged by `objPlaced`), `placeBracket` (one bracket: whole tries, `placeWhole`, round by round or not, on its own courts or on every free one, judged by `bracketVector`), inside a round one rule each, in minutes (`ROUND`): `courtWaits` (which court), `moreCourts` (how many courts: main matches first), `startTogether` (a wave starts together), `roundOver` (a consolation round waits for the main round before it); the hours of a court through `courtFit` (calendar) |
| 9 | `build.js` | One build: candidates, the best kept, the other options; trials that leave no trace | `buildEvent`, `buildEvent0` (four numbered steps), `SEARCH` (how many candidates of each kind), `columnLayouts`, `rankLayouts`, `poolLayouts`, `completeLayout`, `schedFrom`, `reserveSwiss`, `cleanestLayouts`, `retryBest`, `completeUntilSound`, `bestOf`, `keepSchedule`, `otherOptions`, `simulate` |
| 10 | `edits.js` | Every change to a schedule that exists. Each tool places with `placeFree` (the calendar and the ledger: `earliestOn`, `busyBook`) and the tools that move matches go through the safety net `keepRules`: a change that would break a hard rule the schedule did not break changes nothing and names the rules | `placeFree`, `keepRules`, `relayPlan`/`relayApply`, `adjustPlan`/`adjustApply` (`stillWorks`), `absentTeam` (`dropTeam`: `standIns`, `redrawBrackets`, `leaveCategory`), `absent3Plan`, `rebuildPlayoffs`, `syncSwiss` (`pairsToSlots`), `applyFormats` |
| 11 | `report.js` | What the organizer is told about his schedule: the warnings, and the advice of a later start for a category | `fairness`, `netShort`, `netOff`, `prefOut`; `findDelays` (the search, in the background), `delayTries`, `probeStart`, the `DELAY_*` thresholds |

One change to the table Rayan's brief started from: the search for a later start is in `report.js`, not in `build.js`. It is
advice to the organizer, looked for after the build by building again; in `build.js` it was a second responsibility.

The calls that still go the wrong way (a file using one below it) are listed, with the pass that removes each, at the top
of `tests/structure.py` (`KNOWN_WRONG_WAY`: one entry per calling function, so another function making the same call fails),
and so are the functions still longer than 80 lines (`KNOWN_LONG`, each with its length today: it may not grow). Both lists
only get shorter: the check compares them with the commit the work started from. What outlives a build is listed at the top
of `build.js`. Text shown to people is never made in `js/sched/` except the notices of `edits.js`: the pages turn the lists
these files return into sentences.

**The path of one build** (`buildEvent(ev)`, the « Generate » button):

`buildEvent0` is short and reads as the steps below (the same numbers are in its comments). How many candidates each step
tries is one table, `SEARCH`, at the top of the search in `build.js`.

- Before the steps: `startBuild` draws the pools that are not drawn yet (`makePools`); the build's memory opens (`BUILD`);
  `slotsOf` (calendar) turns the days, court hours and pauses into the grid of pool time slots; the seed comes from the
  categories and their teams (`strSeed(sig(ev))`): the same teams and settings always give the same schedule.
- **1. The pool layouts.** `poolLayouts`: `packPools` (a court per pool: with one court per referee team and with the
  tournament's number, both orders of the categories), then `columnLayouts`: `packTape` for each column layout of
  `tapeOptions` (plus `autoSplit`: a block of courts per category). The placers draw nothing and name no referee: they
  leave room for one (`refRoom`).
- **2. Their ranking.** `rankLayouts`: the quick vector of each layout (`quickScore`: the judge's terms with what can be
  told before the playoffs exist), `polish` on the most promising, best first. A layout where a category plays more
  matches at once than its free teams can referee is dropped when another one does not (`refFit`).
- **3. Whole schedules.** `completeLayout` for the best layouts: `schedFrom` makes the real matches (`layoutMatches`,
  `numberRounds`), reserves the Swiss rounds (`reserveSwiss`), gives every pool match its real time (`retimePools`: in the
  order of the grid, each match as early as the ledger allows, `earliestOn`, on whichever court of its net takes it first, while
  its category has a free team to referee it, `refereeRoom`; a pool shorter than the slot uses the time it frees, a start time
  between two slots is kept to the minute; the next day rather than the evening), places the
  brackets (`placePlayoffs`), then names every referee on the real times (`assignRefs`: the pool matches first, their duties shared
  equally, then the playoffs, as `rebuildPlayoffs` does); `objective` measures the
  schedule and makes its vector. The quick vector only estimates the finals, so `cleanestLayouts` adds the layouts ranked
  lower that keep the categories on their courts better than every layout ranked before them. `sequenceLayouts` tries the
  same layouts with Chris's match orders, and `retryBest` the best ones again with other draws of the polish (a draw that
  ends on a layout already completed is skipped). While every schedule completed breaks a hard rule, `completeUntilSound`
  completes the next layouts of the ranking too.
- **4. The one kept.** `bestOf`: the schedule `objCmp` ranks first, the first completed among equals (or the option the
  organizer picked in « Choices made »). `keepSchedule` puts it in `S.matches`; `ev.report` keeps the draw, the measures,
  the vector (`report.v`) and the other options (`otherOptions`: never a schedule that breaks more hard rules than the one
  kept).
- The pages then check and explain: `schedViolations`, `overHours`, `fairness`, `breakRuns`, `prefOut`; `findDelays`
  (`report.js`) looks for a later start that helps, in the background.

**Recipes**

- *Add an organizer setting.* A rule of the tournament goes in `ev.rules.x`: its default is written once, in `DEF_RULES` of
  `js/model.js` (copied on every tournament made or loaded), and its reader in `contract.js` falls back on `DEF_RULES.x`
  and holds no number of its own. A setting kept on the tournament itself or on a category (`ev.slot`, `ev.netMode`,
  `d.prefCourts`, `d.startAt`) has no such table: a new tournament or category is made with its value (`mkEv` in
  `js/model.js`, the creation window), and the fallback for older data is a named constant next to its reader in
  `contract.js` (`SLOT_DEF`), or simply « not set » (`''`, an empty list). Add its line in the data contract there; read
  it only through that reader (never `ev.rules.x` or `d.x` in a placer, a tool or the report); the control goes in
  `js/organizer.js` and its click in `js/actions.js` (set `ev.schedStale` when a schedule exists); cover it in the random
  scenarios of `tests/stress.js` (`genRandom`) and name one scenario for it.
- *Add a hard rule.* In `ledger.js`: a line in the family it belongs to (`rulesTeams`, `rulesCourtHours`...), or a new
  function `rulesX(V)` added to `RULE_FAMILIES`; the same test in the bench's own checker (`B.check` in
  `tests/stress.js`; `--validate` compares the two, `--selftest` must catch a schedule broken that way). Then make
  everything that places, moves or re-referees a match respect it. What places a match after the pool placers asks the
  ledger (`earliestOn`, `busyBook`): a rule about time, a court or who is busy goes there once. The pool placers and the
  playoff placer still keep their own tables (known debt 6). Go through the whole list, a rule usually lives in several of them:
  - pool matches: `packPools` and `packTape` (they place), `tapeOptions` (the layouts it proposes depend on « max in a
    row »), `polish` (it swaps matches, with its own cost for a team over the maximum), `retimePools` (asks `earliestOn`, and
    `refereeRoom` for the free teams of a group; a Swiss round not paired yet counts every team of its pool, keeps its reserved
    time and rests once the run is full),
    `reserveSwiss` in `build.js` (it reserves the slots of the Swiss rounds from the pool's start time, and skips one after too
    many in a row: a round over several slots still leaves its last slot's teams one in a row);
  - playoffs: `placeBracket` (`courtFit` for the hours of a court) and `placePlayoffs`;
  - referees: one place, the assigner of `referees.js` (`nameState` and `seatState` say who may referee a match;
    `refHolds` asks them again for a referee already named);
  - after the build: `earliestOn` and `busyBook` (ledger), asked by `placeFree`, `stillWorks` (adjust), `canStandIn` (an absent
    team) and `pairsToSlots` (Swiss: a matching of the pairs to the slots, not the first pair that fits); a playoff match placed
    by `placeFree` waits for every team its seats may turn out to be; `keepRules` refuses whatever still breaks a rule;
  - a move by hand: `placeErrors` (`js/grid.js`);
  - what the organizer reads: `fairness` (`report.js`) counts « too many in a row » with the ledger's `poolRuns`; its
    « referees too many courts » and « referees while playing » are still its own (see the known debt).
- *Change the order of priorities.* One place: `OBJ_KEYS` in `objective.js` (the order, written once with who asked for
  it) and the functions that fill each term (`whenMeasures`, `whereMeasures`, `objective`). Every choice between two
  candidates goes through `objCmp`: whole schedules (`bestOf`, `retryBest`, `otherOptions`, the touch-up of `buildEvent`),
  the tries of the playoff placer (`placePlayoffs`, `placeBracket`), the pool layouts before their playoffs exist
  (`quickScore`), a later start (`findDelays`). What the candidates LOOK like is still decided earlier by numbers written
  inside the placers (debt 4): the cost of a court in `poolCourts`, the choice of a place in `packTape`, a move in
  `polish`; inside a playoff round, how long a match waits for a better court (`courtWaits`), how many courts the round takes
  (`moreCourts`) and the start of a wave together (`startTogether`). A priority the placers work
  against never reaches the judge: a full bench before and after, compared (`tools/check.sh --full ref.json`), shows
  every schedule that changed. Who referees is ranked apart, in `referees.js` (the order of choice, then `REF_RANK`).
- *Change how wide the search is.* The table `SEARCH` in `build.js` (how many draws, layouts and retries), and two widths
  that sit with the pool placers in `place-pools.js`: `TAPE_ORDERS` (how many orders of the categories are drawn above 4
  categories) and `POLISH_TRIES` (swaps tried per pool match). Nobody asked for these numbers; each one changes which
  schedules exist, so a change is judged on a whole bench.
- *Add a tool that changes a schedule after generation.* In `edits.js`, as a pair: `xPlan(ev, …)` changes nothing and returns
  what would happen (run it inside `simulate`), `xApply` does it. Place with `placeFree`. The window goes in
  `js/organizer.js`, the click in `js/actions.js`; add the operation to the bench (`op('x', …)` in `tests/stress.js`).
- *Change a number that is not a setting* (a threshold, a limit of a search). Each has a name and a comment that says who
  asked, or that the reason was not recorded: `IN_ROW_GAP`, `CLASH_LOOK_BACK`, `SEAT_DEPTH` (ledger), `GRID_SLOTS`
  (calendar), `FMT_MIN` (brackets-model), `REF_RANK` (referees), `FIT_TRIES` (calendar), `ROUND` (place-playoffs),
  `MINOR`, `NET_FEW` (objective), `SEARCH`, `OPTION_LATER` (build), `NOW_STEP` (edits), `DELAY_*` (report),
  `MATCH_LEN` (contract: a match lasts 5 minutes to 4 hours), `PLAN_IDEAS_KEPT` (pools-model), `FILL_GUARD`, `TAPE_ORDERS`,
  `POLISH_TRIES`, `POLISH_NO_REF` (place-pools), `LEVEL_GUARD` (referees). Still bare numbers: the weights inside the placers (debt 4).
- *Write a unit test.* One file per file of `js/sched`: `tests/unit/<file>.test.js`, run by Node's own test runner (no
  dependency, no browser, the whole folder in a few seconds). `load('js/sched/<file>.js')` of `tests/unit/load.js` runs the
  scripts `index.html` lists, in that order, up to that file, in a fresh context: a test sees what the file sees and nothing
  below it. `tournament(app, { courts, cats: [{ n: 8 }] })` makes a small tournament by hand (fictional teams, ids `c1t3`),
  `same(got, expected)` compares values. A test says in its name what the organizer would see (« a team that may still be
  playing never referees »), builds the smallest tournament that shows it, and checks the matches. For a bug: the test
  first, see it fail, then the fix. A whole build is allowed in `build.test.js` when the bug only shows there; keep it to a
  few teams so the folder stays under 15 seconds.
- *Reproduce a schedule an organizer finds bad.* Describe his tournament as a named scenario in `tests/stress.js` (settings and
  team counts only, fictional names), then `TZ=America/Toronto node tests/stress.js --only <id> --grid` prints the grid
  (`--dump`: every match, one per line), with the hard rules it breaks and its measures. The scenario stays in the bench for good.

## How the app works

- **State.** One object `S` (events, teams, matches, users), saved locally by `save()` and to the server by `cloudPush()`.
  `ui` holds what is on screen (page, open tournament, open category).
- **Drawing.** `render()` redraws the whole page from `S` and `ui`. It keeps the text and the cursor of the field being
  typed in; an update from the server waits until the field is left (`applyRemote`).
- **Actions.** Every button carries `data-act="name"`; `onClick` in `js/actions.js` has one `case` per name. Typed values
  go through `setField` (inputs with `data-evf`, `data-divf`...) and `stepField` (the − / + steppers).
- **Organizer pages.** `ui.op` picks the page (`home`, `info`, `cats`, `cat`, `courts`, `teams`, `schedule`, `scores`,
  `announce`); the table of pages is in `js/organizer.js`. The preparation is 5 numbered steps (`PREP`: info, courts, cats,
  teams, schedule) in the side menu and on the overview, the capacity being the end of Categories (`capSection`, 18.81); each
  step page ends with `stepNext`, and shows the status bar
  `capStrip` (what the day holds now: the real schedule's end, else the capacity trial `capStatus`, cached in `CAPST`).

## One mechanism per job

| Job | The one place |
|---|---|
| Build a whole schedule | `buildEvent(ev)` → `buildEvent0` (candidates, the judge) → `schedFrom` → `placePlayoffs` → `assignRefs` |
| Which of two schedules is better | `objCmp(a, b)` on the vectors of `js/sched/objective.js` (`OBJ_KEYS`, the owner's order of 13 Dec. 2026: hard rules, minutes past closing time, the end of the day, each category's final, the courts asked for, matches without a referee, court changes of the categories then of the teams, net changes, long breaks; the number of late matches only decides between equal minutes; with « Limit net changes » each net change on a court also counts as `NET_FEW` time slots of the end of the day). No option changes it |
| Length of a pool match | `poolLen(ev, d, pool)`: pool's own length, else the category's, scaled by the pool's format |
| Length of a playoff match | `roundMin(d, round)`: the round's own length, else the tournament's best-of-3 length, else the format |
| Format of a playoff round | `rFmt(d, round)` (the round's own, else the final's), read by `fmtForRound` for the matches, by `roundMin` for their length and by `roundPath` (Brackets page: one fold per round with − / + for sets, points and length, keys `rf:` in `stepField`); `setRound` carries a change to the next unplayed rounds that had the same value; `rKey(stage, label)` names the round of a match |
| Place matches again in free court time | `placeFree(ev, d, list, frozen, options)`: each match at the earliest time a court can take it by the hard rules (`earliestOn` of the ledger: the court's own hours and the closing time, the start times, who is busy, matches in a row), after what it waits for; a match never waits for a referee; used by `relayPlan` (one category, others frozen), `absent3Plan` (a pool in 3 sets) `redrawBrackets` (an absent team: each round at its own length) and `adjustPlan` (a setting changed once started: what is played, under way or past stays, a match to come keeps its time while it still works, `stillWorks`, the rest is placed again; « Adjust the schedule » on the Courts page, which rebuilds before the start) |
| A team is absent | `absentTeam` (keep everyone's times; the forfeits are recorded by `markForfeit` of `js/model.js`, which the page's `doForfeit` also uses), `absent3Plan` (3 sets), `relayPlan` (redo the category) |
| A tool never leaves a schedule at fault | `keepRules(ev, run, skip)` in `edits.js`: the hard rules of the ledger counted before and after; a rule broken more often puts everything back and returns `{ refused: [rules] }`, which the page says to the organizer (`refusedNote` in `js/actions.js`). Behind `relayApply`, `adjustApply`, `absentTeam`, `absent3Plan` (not `rebuildPlayoffs` nor `syncSwiss`: known debt 6). Counts « Never change nets » too (`netOut`), on the courts each net height had when the schedule was made (`keepNets`, calendar): a team that leaves changes the size of a height's block, not which courts its matches may use |
| Who is busy when | `busyBook(ms)` in `ledger.js`: the courts and the teams that play or referee, and how many pool matches a team would play in a row (`rowAfter`); `earliestOn` asks it with `courtFit` and `startFloor`. Asked by `retimePools` and every tool of `edits.js`; the pool placers work on the slot grid with their own counts (`inRowSlots`, `refRoom`), the playoff placer with its own table (known debt 6) |
| Is a manual move allowed | `placeErrors(m, t, court)` |
| How many teams fit in the day | `capProbe` (one trial), `capKick` (search, in the background, at the bottom of Categories `capSection`), `capStatus`/`capStatusNow` (the trial of the current maximums, cached, for the status bar), `capCheck` (before opening registration, same cached trial). `capProbe(mk, counts, dry, mode)`: `mode` is one way or an array, one per category. With « Whichever ends first » (`ev.minWay` ''), the status trial also tries the other way and keeps the earlier end (`v.way`), without writing; `takeWay(ev)` applies it on Generate, Open registration and Start |
| Matches every team is sure to play | `minOf(ev, d)` reads the promise: `ev.minGames` (4 on a new tournament; 2 = off), or `d.minOwn` for one category. `makePools` gives a category whose pools nobody chose the format that keeps it (`autoPlan`: `'pool'` = that many pool matches, `'po'` = one less and every team in a bracket, `coverAll`). The capacity card and the real schedule both go through it. The organizer decides in the capacity card: the number, the way (`ev.minWay`: whichever ends first, or one way for all) and, under Advanced, another number for one category (`d.minOwn`); `promiseChanged(ev)` applies it, except to a category whose pools the organizer chose himself (`ownPools(d)`, also named on the Capacity page). `coverAll(d)` puts every team in a bracket and `uncoverAll(d)` gives the organizer's brackets back. `guarantee(d)` says what a category really gives |
| Which day of the tournament a time belongs to | `schedDay(ev, t)` (a last day that runs past midnight is still that day) |
| A court's own hours, and which courts keep going after closing time | `courtWin(ev, day, court)` and `closesLast(ev, day, court)` in `js/sched/calendar.js`: asked by the slot grid (`slotsOf`), a move by hand (`courtOpen`), the playoff placer, `retimePools` and every tool after the build (through `courtFit`), and the hard rule (`rulesCourtHours`) |
| Which brackets a category has | `bracketsOf(ev, d)` in `js/sched/brackets-model.js` (the main one, and a consolation when 2 teams or more go to it: `consSeeds`), read by `placePlayoffs`, `absentTeam` and the hard rule `rulesBracketRounds`; in the order they are placed, round by round as `playRounds` groups them (a consolation shorter than the main bracket counted back from the final: the two finals line up, Chris) |
| Place the playoffs again alone | `rebuildPlayoffs(ev)` (`edits.js`): `placePlayoffs` from the pool matches as they stand, then `assignRefs` for the playoffs, as the build does after naming the pool referees: the same playoffs as the build (0 bench scenarios differ: the build no longer places a category again after its playoffs) |
| Max matches in a row | The setting: `maxPlay(ev)`. What « in a row » means: `backToBack` in `ledger.js`, one predicate (the next pool match starts less than `IN_ROW_GAP`, 5 min, after the previous one ends: a pause or an empty slot between two matches is a rest), asked by the hard rule (`rulesInRow` through `poolRuns`), the pool placers (`inRowSlots`, on the times of the slots), the tools (`busyBook.rowAfter`), the referee assigner and the warning the organizer reads (`fairness`, through `poolRuns`) |
| A typed time or date | Counts when the field is left, on Enter or Tab, 2 s after the last key, and when the page is closed (`pickCommit`); no delayed redraw while such a field has the focus (`renderSoon`) |
| A folded section (`<details>`) or a row that scrolls sideways, across a redraw | `keepView(root, where, swap)`: `render` and `modal` keep each section open or closed (found by its `data-fold` when it has one, else by its title) and each sideways row (`SIDEWAYS`: choice rows, filters, tabs, grids) at the position the person left it, and a choice row shows its chosen option; only a section just opened by a click fades in |
| Net height of a category, and keeping the nets apart | `netH(d)` (the organizer's `d.net` in metres, else by gender and format), `netOf(d)` (the class compared by the generator: 'H', 'L' or the height). `ev.netMode`: `'few'` counts each net change on a court as `NET_FEW` time slots (one and a half) of the end of the day in the judge's vector, `'never'` gives each height its own block of courts (`netAllow`), used by `packPools`, `packTape`, `autoSplit`, `placeBracket`, `placeFree` and `placeErrors`; `netOut` (ledger) counts what could not be kept apart, in a candidate for the judge and, through `netOff` (report), on the real schedule for the pages (`netWarnings` in `js/organizer.js`); `netShort` says when there are more heights than courts |
| Each category on its own courts | `autoSplit` (a block per category, sized by its matches) is tried alongside the other layouts; the judge counts the court changes of the categories, then of the teams (`catChg`, `teamChg`; Rayan, 18.58: « favorise TOUT LE TEMPS de garder les catégories sur les mêmes terrains »), after the end of the day, the finals and the referees |
| Who referees a match | `assignRefs` in `js/sched/referees.js`, at the end of every build and behind every tool (`refFor` for one pool match placed again, `fillMissingRefs` for « complete the referees »: the matches without one and those whose referee can no longer referee). A pool match: a free team of its pool, then of its category, then of another category; a playoff match: a free seat of its bracket (a team eliminated or waiting; the seat that will play the winner of that match only when no other seat can), then a free team of another category; never a team that plays or may be playing then; else nobody (a match never waits for a referee). A team covers `refCap(ev)` courts at once (JF's setting: 1, 2 or 3; « each team takes 2 courts » means at least 2: the pages show, step and store that same number), side by side, matches that start together. `ev.rules.refOther` (`refWide`, « Referees from another pool ») lets a pool put every team on court (`poolCap`/`poolPace`): the capacity then counts the whole tournament together; the picker of the match window (`refSelect`) always shows the referee in place |
| Solo players ("joueurs seuls") | `faList`, `faFree` (not yet recruited), `faJoin`, `faLeave`, `faRecruit` in `js/tournament.js`. Live: the `free_agents` table and its functions (`supabase/006_joueurs_seuls.sql`, `007_numero_apres_recrutement.sql`). The phone never goes in the tournament data, which every visitor reads, and its column is not readable: `free_agent_phones()` gives it to the player, the organizers, and the captain who recruited him while he is on that team (the row keeps `team_id`). Demo: `S.free`, same visibility rules. Numbers are shown and typed as (xxx) - xxx - xxxx, any area code; one that starts with « + » is kept as typed (`fmtPhone`, `phoneMask` on inputs with `data-phone`) |
| A captain withdraws his team | `withdrawTeam(ev, t)` in `js/tournament.js` (button in the roster window, captain only, registration open, not started, no schedule naming the team). Live: the `notify` function, op `withdraw`, checks the captain's token and calls `srv_withdraw_team` (`supabase/008_retrait_par_le_capitaine.sql`, service only), since only organizers write the tournament; it then notifies the organizers (with the amount to refund when the team had paid) and the captains whose team took a spot. The card is deleted (as `packEvent` would on the next organizer save). On live since 11 Dec. 2026 (18.83): 006, 007, 008 and the `notify` function; `RESEND_KEY` set there by Rayan, the first live email not yet seen |
| A spot opens on a full category | `promoteNext(ev, div)`: the first waiting team joins at once (no invitation since 18.79, Rayan) and its captain is told; the `notify` function emails that one message (`EMAIL_KEYS`), only when an organizer or the server's own withdrawal sends it |
| Platform admin (Rayan, 18.85) | `private.super_admins` (`supabase/009_admin_de_la_plateforme.sql`): private schema, RLS on, no policy, no grant, so no app account can read or write it; a row is added by SQL only (user_id from `auth.users`, email confirmed, a note). `private.is_org_admin` is also true for such an account, so every existing rule opens for it (every tournament, organization edits, solo players' phones). The app asks `am_super()` in `cloudPull` (`SUPER`, never saved, reset on sign-out); `isAdmin` shows the tools everywhere, `runsEv(ev)` limits the automatic jobs and `cloudPush` to his own tournaments and the ones he opened as organizer (`SUPER_EV`) |
| Ask once to turn notifications on | `showPushBar()` in `js/cloud.js`; a no (button, ✕ or the phone's prompt) is kept in `S.pushNo` and never asked again |
| Try something without leaving a trace | `simulate(o, run)` in `js/sched/build.js`: `S.matches`, `S.events` and the event come back as they were (used by `capProbe`, `probeWith`, `probeStart`, `refMissing`, `schedPreview`, `relayPlan`, `absent3Plan`, and by `buildEvent` for its touch-up) |
| Suggest a later start for a category | `findDelays(ev, done)` in `js/sched/report.js`, in the background after a build: `delayTries` lists the starts worth trying, `probeStart` builds one without leaving a trace and returns its vector; a later start is suggested when `objCmp` ranks it before the schedule kept on one of the priorities (never for a tie-breaker). The search runs whenever the schedule kept has a compromise, ending after closing time included |

## Testing

```
python3 tests/regression.py          # compare with the reference
python3 tests/regression.py --ui     # also the HTML of every organizer page
python3 tests/regression.py --update # record a new reference (on purpose only)
for f in js/*.js js/sched/*.js; do node --check "$f"; done
python3 tests/structure.py           # js/sched: layers, true headers, no function over 80 lines, nothing dead (see the map)
node --test tests/unit/              # unit tests: each file of js/sched alone, small hand-made tournaments (a few seconds)
node --test tests/unit/calendar.test.js   # one file of them
tools/check.sh                       # ALL of the above + the named scenarios of the stress bench: before every commit on js/sched
tools/check.sh --full                # the same with the whole bench (about 5 minutes more): at the end of a pass
tools/format.sh                      # format js/sched the agreed way (prettier, .prettierrc.json)
tools/version_check.sh               # the files of the site changed: did the version? (GitHub fails a push to main otherwise)
```

The stress bench (`TZ=America/Toronto node tests/stress.js`) builds 411 tournaments (the client's real layouts, the repro cases,
the first-time organizer's: only teams, courts and hours given, every setting default; 300 random ones), checks every hard rule with its own checker, runs each after-generation tool, and keeps a fingerprint of every
schedule. The fingerprint holds what the generator writes: every match (teams or seats, court, time, length, format, referee and
how it was found), the report of the build (the options offered, the measures, the layout kept) and what each operation returns,
including the search for a later start. It does not hold what the pages draw: that is `tests/regression.py --ui`.

**The reference of the bench is in the repo: `tests/bench-baseline.json`** (the hard-rule counts and the fingerprints of the 411
scenarios, as `tests/golden.json` is the reference of the regression). Every run of the bench ends by judging itself against
it and fails (exit code 1) when a scenario throws, hangs or raises a page error, or when a hard rule is broken more often than
the baseline says; with `--same`, which `tools/check.sh` always gives, it also fails when any schedule differs.
- A change of organisation leaves the baseline untouched and `tools/check.sh --full` green: that is its proof.
- A change of behaviour, on purpose: `TZ=America/Toronto node tests/stress.js --update-baseline` (a whole run), commit the
  baseline with the code, and say in the commit which scenarios changed and why (`git diff` of the baseline shows them, one
  scenario per line). The baseline started (pass 0) from 342 scenarios of 382 that already break a hard rule, almost all after an
  after-generation tool: the passes bring these counts down, and a count that goes up fails.
- To see how a change moved the measures (end of the day, court changes, breaks), which the baseline does not hold: keep the
  result of a run before the change (`--label before` writes `bench-before.json` in the system's temporary folder, under
  `sideout-bench`; `--out` to choose the folder) and compare, with the full path of both files:
  `node tests/stress.js --compare "$TMPDIR/sideout-bench/bench-before.json" "$TMPDIR/sideout-bench/bench-after.json"`
  (`--same` fails on any difference; `tools/check.sh [--full] <full path of bench-before.json>` does both). Two files only compare when their
  fingerprints hold the same fields (`fpv` in the file); `--compare` says so instead of calling every schedule different.

`tests/structure.py` reads the code as text. It cannot see a call made through a name built at run time, a page that reads
a field of the schedule directly, or a local variable named like a function of a page file; its own header lists these
limits.

The check fixes the clock and the random numbers, loads two real tournament layouts from `tests/fixtures/`, builds
their schedules and verifies: no court used twice at once, no team in two places, a referee on every pool match, the
same schedule as the reference, one category redone without moving the others, an absent team, capacity, a last day that
runs past midnight (every match is in the grid), a time typed on the keyboard at human pace, the guaranteed matches (the real
schedule of the option the capacity card picked ends when announced and gives every team the promised matches), and the score
window (the quick button writes the winner's points only; a set with one side empty is refused).

Not covered by any automatic check: the server, two people editing at once, a real phone keyboard, dragging a match
with a mouse or a finger, installing on an iPhone, payments. Those need a person.

Two checks failed once on unchanged code, and why (15 Dec. 2026), so the next one is not taken for bad luck:
- `tests/regression.py --ui` said `BROKEN: guaranteed` one run in ten. The capacity card searches twice: the first search
  sets the maximums to what fits, which starts a second one about 4 ms later with an empty list; the test looked every
  250 ms and sometimes read between the two. It now needs two looks in a row that say « finished ».
- The bench gave a scenario fewer broken rules than the baseline, with the same schedules. A heavy scenario skipped its two
  extra builds when its first build took over 15 s, which a busy machine decides. Nothing in the bench depends on the speed
  of the machine any more: a scenario that is too slow fails on its timeout.
A check that fails without a cause is a bug of the check: find it before running again.

## Known debt, in the order to pay it

The schedule generator comes first. It is organised (`js/sched/`, pass 0) and each of its debts below has the pass that
pays it: 1 the objective and the referees, 2 the playoffs, 3 hours and durations, 4 the pools, 6 a last review (5,
explicit imports, is postponed until after it: Rayan, 15 Dec. 2026). The structure check keeps the lists that can be checked by a machine (`KNOWN_WRONG_WAY`, `KNOWN_LONG`).

1. *(Paid in 18.93: the reorganised generator was published under a new version. A phone keeps each script it fetched
   under its `?v=`, so files that change always need a new version; `tools/version_check.sh` and GitHub refuse otherwise.)*
2. *(Paid in pass 1: one judgment. `objective.js` holds the one order of priorities, as a vector compared by `objCmp`,
   and every choice of a build, of the playoff placer and of the later-start search goes through it; the weighted score
   is gone (Rayan, 15 Dec. 2026: one order, no option). `rules.maxBreak`
   is followed by the judge and by `breakRuns`; `rules.refPreferBreak` is read by the referee assigner. The later-start
   search runs for a schedule whose only fault is to end after closing time.)*
   Left: `fairness` in `report.js` and the texts of the pages still say « 3 breaks in a row » whatever `rules.maxBreak`
   holds (no screen sets it: only a tournament changed by hand has another number).
3. *(Paid in pass 1: one referee assigner, `assignRefs` in `referees.js`, for the pools, the playoffs and « complete the
   referees »; the placers name no referee. `refCap` follows `DEF_RULES` like every rule: 2 courts per referee team
   without a number, which only a tournament built by hand lacks.)*
   Left: the pool placers count the referee capacity in teams (`refRoom`), while a team only covers courts side by side.
   Where the organizer lets the referees come from the other categories and a team covers 2 or 3 courts, a round can hold
   more matches than the free teams can reach: those pool matches stay without a referee (left after pass 4: `retimePools` counts the referees per wave of matches that start together, `refereeRoom`, but the placers still count in teams). Since pass 4 the pools start as soon as a court and a referee allow, which
   packs them tighter: on the full bench 423 pool matches of about 32 000 have no referee (53 before), against 9 700 fewer minutes
   past closing; the owner's order puts the end of the day first.
   Also left: while a bracket is played, each of its seats may be any team of its category, so no team of that category
   referees then (hard rule: never a team that may be playing). A layout that ends the day sooner by playing pool matches
   of a category beside its own bracket therefore leaves them without a referee when no other category has a free team:
   the owner's order puts the end of the day and the finals before the referees. The bench scenario `r1-33` (Open
   brackets) went from 0 to 63 pool matches without a referee that way; the pool placers do not see it (left after pass 4).
   *(Paid in pass 3: the tools after the build no longer test « is a referee free » themselves: a match never waits for a
   referee, and the one assigner names it.)*
4. **The placers rank their own tries with numbers written in place** (left after pass 4 but for `POLISH_NO_REF`, see the recipe on priorities),
   and so do the plan ideas of `pools-model.js` (pools of 4 to 9, at most 8 pools, the weights of their ranking). The
   judge chooses between the candidates they make; what a candidate looks like is still theirs. The thresholds, guards
   and search widths have a name (see the recipe « Change a number that is not a setting »), but for most the name is all
   that is known: the comment says « reason not recorded ». *(The playoff placer, paid in pass 2: whole tries of a bracket and of all the
   brackets are the judge's; inside a round each choice is one named rule in minutes, `courtWaits`, `moreCourts`,
   `startTogether`, `roundOver`, with `ROUND`; the bench counts the waits these rules leave apart, `poWaitsTogether` and
   `poWaitsAligned`, and lists each one under `--grid`.)*
5. *(Paid in pass 2: nothing left on the tournament between candidates, the playoff placer reads what the pools leave from the pool
   matches; one rule for the format of a playoff round, `rFmt`, read for the matches and for their length. That rule changes no saved
   category: `normDiv` (`js/model.js`) gives every category loaded a quarter-final format, the earlier rounds' one when it had none.)*
6. *(Paid in pass 3: hours, durations and who is busy after the pool placers. One table of who is busy when, `busyBook`, and
   one answer to « when can this court take this match », `earliestOn` (ledger), on `courtFit` and `startFloor` (calendar):
   asked by `retimePools` and by every tool of `edits.js` (redo a category, adjust, an absent team and its brackets redrawn at
   the length of each round, a pool in 3 sets, the Swiss pairs). « Matches in a row » is one predicate, `backToBack`, for the
   hard rule, the placers, the tools, the referee assigner and the organizer's warning. Longer pools are given their times
   once, inside the build (`retimePools`): the touch-up of `buildEvent` with `relayApply` (a wrong-way call) is gone, and the
   playoffs rebuilt alone are those of the build. The tools that move matches go through the safety net `keepRules`, which also
   counts « Never change nets » (`netOut`). `absentTeam` records the
   forfeits itself (`markForfeit`, `js/model.js`).)*
   Left: `BUILD` is still a variable of the whole generator, not an argument: its three readers (`mLen` through `slotOfMatch`,
   `tooEarly`, the memo of `poolMatches`) are called from every layer, hundreds of times per build, and passing it down means
   changing the signatures of the pool placers (left after pass 4: the owner's time went to the schedules). The pool placers work on
   the slot grid with their own counts (`inRowSlots`, `refRoom`), and the playoff placer keeps its own table of who is busy; moving
   them to `busyBook` was not tried (left after pass 4). `syncSwiss` chooses which pair
   plays in which slot by the ledger, but it is not under `keepRules` (it runs on every redraw and must pair the round);
   `applyFormats` changes no time, so it cannot break a rule about time.
   `rebuildPlayoffs` is not under `keepRules` either: it runs when the playoffs are out of date (a setting changed) and cannot
   keep the old ones. A chain of tools (redo a category with longer matches, an absent team, a pool in 3 sets) left a seat that
   may be a team still playing (`TEAM_MAYBE`) in one bench run of pass 3; it could not be made again by hand after pass 4, and a
   unit test of `edits.js` keeps that chain without it.
   *(Paid in pass 4: every pool match gets its real time in `retimePools`, so a pool SHORTER than the slot uses the time it
   frees, and a start time between two slots is kept to the minute; a match may take another court of its net that takes it
   sooner while its category still has a free team to referee it (`refereeRoom`), and the pools are also retimed on their own
   courts, the one that ends them sooner kept. « Never change nets » keeps the courts of each height as they were when the
   schedule was made while a tool runs (`keepNets`): the absent team of r1-111, r1-129, r1-274 and the pool in 3 sets of r1-129
   are no longer refused. r1-164 ends at 22:20 (23:30 in 18.95), r1-210 at 18:25 (19:20).)*
   Left: « adjust » is still refused in r1-62 (« Never change nets »): its schedule already runs 9 days on the one court of the
   other height that closes last, and there is no room on its own net; the organizer is told and nothing changes. r1-144 ends
   at 16:15 on day 2 as in pass 3 (13:45 in 18.95, when its pools ran past closing on day 1; the hard rule « the next day
   rather than the evening » sends them to day 2 now), and r1-295 at 05:00 on day 2 (04:50 in 18.95, its finals two hours
   sooner).
7. *(Paid in pass 4: no function of `js/sched` is longer than 80 lines, `KNOWN_LONG` is empty. `polish` is split into
   `polishCategory` and `poolRulesBroken`; `packTape` into its steps `tapeContext`, `tapeJobs`, `tapeReserve`, `tapePlay` and their
   helpers, the state they share in one object; `packPools` into `poolJobs` and `poolFill`; `tapeOptions` into `tapeHeights`,
   `tapeOrders`, `tapeLayouts`, `tapePriorities`.)* Just under
   the limit and doing more than one thing: `evenDuties`, `absent3Plan`, `makePools` (the plan and the draw), `findDelays`.
8. **Settings read raw**: `d.startAt`, `d.advAll`, `d.consAll` are read in several files without a reader (`poOverall`,
   `thirdPlace` and `minWayOf` are the readers of `d.poMode`, `d.third` and `ev.minWay`). Preferred courts
   go through `prefOf` (only the courts that exist) everywhere except one line of `autoSplit` (`place-pools.js`), which
   asks « did any category ask for courts » of the raw list: a category whose preferred courts were all removed since
   still turns the automatic split off there, while `prefOf` says it asks for nothing. Making them agree changes the
   schedule of such a tournament (left after pass 4). The page files still write `ev.slot || 30` and `rules.maxPlay || 2` themselves
   (`slotMin`, `maxPlay` are the readers), and `prefClash` in `js/organizer.js` reads `d.prefCourts` raw.
9. **The trial builders live in the page files** (`capProbe`, `schedPreview`, `refMissing`, `probeWith`, `fitLevers`,
   `poShortage`): all go through `simulate`, each sets up its own trial. `syncSwiss` runs on every redraw of every page.
10. `onClick` in `js/actions.js` is one switch of several hundred cases: group the cases by page.
11. The three answers to an absent team are offered in two different places: one window for all three.
12. No explicit lock on a category or a match; no time-proportional schedule grid; no cross-pool when a pool loses a team.
13. Styles are still inside `index.html`.
14. The page in plain French for Rayan, « Comment le code de l'horaire est organisé » (the layers, each file in one
    sentence, where to look for each request of Chris and JF), is written at the last review (pass 6), when the files no
    longer move; until then this map is the explanation. Unit tests per file (`tests/unit/`): the files the passes have
    touched have theirs; `pools-model.js` and `calendar.js` have the bricks only, and the page files have none yet.
15. **Small copies left** (the pass that touches each file): a court's name is built by hand (`'Court ' + (c + 1)`) in 5
    places of `build.js`, `objective.js` and `place-playoffs.js`, while `calendar.js` has `courtNo` and, since pass 3,
    `courtName` (used by the code of pass 3); the « Uses » line of a header may name only some of what a file takes from
    another (the check holds what is named true, not that the list is complete); `findDelays` itself is not run by the bench (its two parts `delayTries`
    and `probeStart` are), so the wiring between them is proven by reading only.
16. **The rest of the app** (Rayan, 15 Dec. 2026: the week after the schedule passes, when he starts it): the page files
    (`organizer.js`, `actions.js`, `views.js`) get what the generator got: readable lines, one file per responsibility, a
    structure check, this map. No change of behaviour. Explicit imports (pass 5) are postponed until after the last review.

