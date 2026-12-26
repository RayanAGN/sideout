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
   dictionary). The French says "vous" everywhere, to players and organizers alike, server emails included (Rayan,
   15 Dec. 2026), with a space before « ? ! ; : », and « éliminatoires » for the playoffs (never « séries »).
8. **Comments say why.** A comment names the request or the bug that led to the code, not what the next line does.
9. **The whole app is kept clean, not only the schedule generator** (Rayan, 15 Dec. 2026: when he asks for a change, where to
   make it must be obvious). The owner decides WHAT changes outside the generator; the code follows the same organisation
   everywhere: one job per file and per function, one statement per line, no line over 140 characters. Every JS file
   but the dictionaries is formatted by `tools/format.sh` (Prettier, `.prettierrc.json`): run it after a change, and
   `python3 tests/pages.py` (in `tools/check.sh`) fails if the pages get more long lines, long functions or raw reads
   of schedule settings than `tests/pages-baseline.json` (the page cleanup, from 16 Dec. 2026); keep the map below true.
   A long HTML template is written as `(`a` + `b` + …)` pieces cut between two tags, one per line (Prettier cannot break a template);
   a long translation key stays whole, so `T('…')` lines may pass 140 (18.106).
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
| `js/tournament.js` | Waiting list, copies and templates, « Generate » as the buttons run it, the fit levers, saved state | `eventFrom`, `settingsOf`, `generate`, `fitLevers`, `load`, `save` |
| `js/legend.js` | The colour of each category and the legend of every grid coloured by category | `legendOf`, `catHue` |
| `js/views.js` | Player and visitor pages, modals | `render`, `vHome`, `vEvent`, `modal`, `ask` |
| `js/organizer.js` | Organizer pages: creation, categories, capacity, courts, pools, playoffs, schedule | `newEvModal`, `pCats`, `pCat`, `schedSettings`, `capKick` |
| `js/grid.js` | Schedule grid, rules for moving a match, drag and drop | `placeErrors` |
| `js/account.js` | Sign-in, Google, installing on a phone | `doInstall` |
| `js/cloud.js` | Supabase: read, write, live updates, notifications | `cloudPull`, `cloudPush`, `applyRemote` |
| `js/actions.js` | Calendar export, typed values, start of the app; `onClick` finds the button and asks the click files in turn | `onClick`, `setField`, `stepField` |
| `js/click-common.js` | The buttons every screen shares: windows, language, notifications, install bar, account | `clickCommon` (one `case` per `data-act`) |
| `js/click-player.js` | The buttons of the player screens | `clickPlayer` |
| `js/click-org.js` | The organizer's buttons that change settings, categories, teams, messages | `clickOrg` |
| `js/click-sched.js` | The organizer's buttons that make or change the schedule (build, adjust, relay, absent, grid, referees) | `clickSched` |

Styles are in `index.html` (`<style>`). `sw.js` is the service worker (offline cache, push notifications). It keeps no list
of scripts: each one is cached the first time it is fetched, under its `?v=` (so a publication always changes the version).

### The schedule generator (`js/sched/`)

The same, in plain French for the owner and a new reader: `docs/horaire.md` (« Comment le code de l'horaire est organisé »:
the layers, each file, the path of a build, where to go for each request of Rayan, Chris and JF, how to check a change, what is
left).

Rayan, 14 Dec. 2026: « PAS DE SPAGHETTI CODE ». One folder, one file per responsibility, in layers. **A file only uses the
files above it in this table** (the order `index.html` loads them in); `python3 tests/structure.py` fails otherwise. Each file
starts with a header: what it is for (`For:`), the names the other files use (`Offers:`, the future exports), the names worth
knowing that it keeps to itself (`Inside:`, optional), the files it takes from and every name it takes from each (`Uses:`), what
it does not do (`Does not:`). The structure check holds the header to the code both ways: nothing used is left out, nothing named
is false.

| # | File | Its one responsibility | Main functions |
|---|---|---|---|
| 0 | `contract.js` | The data the generator reads and writes (written once, at the top), one reader per organizer setting (the reader of a rule holds no default: `DEF_RULES` of `js/model.js` does; a setting kept outside `ev.rules` has its fallback named next to its reader, as `SLOT_DEF`), the build's own memory | `mkMatch`, `evOfDiv`, `BUILD`, `slotMin`, `catLen`, `minOf`, `maxPlay` (with `IDEAL_IN_ROW`, `idealInRow`, `thirdsAllowed`, `ALLOWED_IN_ROW`: the box « Allow 3 matches in a row », and `inRowAim`: how many matches in a row the placers of this build aim at), `maxBreak`, `refCap`, `refWide`, `refPair`, `refRest`, `netMode`, `prefOf`, `poDayOf`, `b3Of`, `mainSeats` and `consSeats` (how many teams go to each bracket), `startAtOf` (a category's start time); the referee model in numbers: `refCover` (the matches the teams left free can referee), `refRoom` (how many matches a group can play at once and still referee itself: the pool placers plan with it, the judge counts with `refCover`) |
| 1 | `pools-model.js` | Which pool matches exist: the plan, the draw, the pairs and their order, Swiss rounds, who goes to the playoffs. A pool has a FIXED order (`poolOrd`) when the organizer typed one or when `autoPairs` finds one of Chris's (`SEQ_DEF`: 4 or 5 teams; `SEQ_4G`: 4 matches each in a pool of 6, 7, 9 or a crossed 8); any other pool, a pool of 3 among them, gets `poolPairs` with the big matches last. The two pool placers do not keep a fixed order the same way: see `place-pools.js` | `specFor`, `planIdeas`, `autoPlan`, `makePools`, `coverAll`, `planOf`, `poolSpec`, `poolLen`, `poolMatches` (→ `autoPairs`, `SEQ_DEF`, `SEQ_4G`, `poolPairs`, `crossPairs`), `poolOrd`, `swissPair`, `poQuotas` |
| 2 | `brackets-model.js` | Which playoff matches exist: which brackets a category has, their shape, seats, the round each match is played in, format and length of each round | `bracketsOf` (main and consolation, → `mkBracket`), `playRounds` (the rounds they are played in: a consolation shorter than the main bracket is counted back from the final, `roundFromFinal`), `consSeeds`, `bracketShape`, `poSeeds`, `rFmt` (the format of a round, read by `fmtForRound` and `roundMin`), `fmtMinutes` (`FMT_MIN`), `guarantee` |
| 3 | `calendar.js` | When and where a match can be played: days, court hours, pauses, the slot grid, start times, net heights | `slotsOf`, `slotCourts`, `startSlot`, `dayOpens`, `dayCloses`, `lastClosing` (when a day opens and closes, as instants), `courtNo`/`courtName` (a court's number and its name: the only place in `js/sched` that writes `'Court 3'`), `courtWin` (a court's own hours), `closesLast` (the courts that keep going after closing time), `courtFit` (the earliest time a court can take a match: its hours, the pauses, the next day), `courtOpen`, `pausesOn`, `pauseHit`, `tooEarly`, `startFloor` (the earliest a match may start by the start times asked), `mLen`, `mEnd`, `netOf`, `netAllow`, `keepNets` (while a tool runs, each net height keeps the courts the schedule was made with) |
| 4 | `ledger.js` | The hard rules: what a schedule may never do, and who is busy when. One function per family of rules (`rulesCourtClash`, `rulesTeams`, `rulesInRow`...), listed in `RULE_FAMILIES` and run on the same facts (`ruleFacts`); the one table of who is busy that everything placing a match after the pool placers asks | `schedViolations`, `RULE_FAMILIES`, `busyBook` (who is busy when: courts, teams playing or refereeing, matches in a row up to the maximum it is given), `earliestOn` (the earliest time a court can take a match by the hard rules, or none before a limit given), `backToBack` (THE predicate of « in a row »: the next match starts before the team has rested, `restedAt`), `poolRuns`, `thirdsInRow` (the pool matches that are a third match in a row, allowed by the box), `inRowSlots`, `IN_ROW_GAP`, `overHours`, `netOut`, `seatTeams` (the teams a bracket seat may turn out to be: read by the hard rule and by the referee assigner) |
| 5 | `objective.js` | Which of two schedules is better: THE judge, one order of priorities for every choice the generator makes (no weighted sum, no option) | `OBJ_KEYS` (the order), `objCmp` (the one comparison of two vectors), `objective` (a whole schedule), `objPlaced` (a try of the playoff placer), `objVec` (one bracket being placed), `quickScore` (a pool layout before its playoffs exist: the one cheap pre-filter of a build), `NET_FEW` (what « Limit net changes » is worth in time), `MINOR` (the weights of the tie-breakers), `breakRuns`, `courtChanges` |
| 6 | `referees.js` | Who referees: ONE assigner for the pool matches, the playoff matches and « complete the referees », with one order of choice | `assignRefs` (a whole schedule or the matches given), `refFor` (one pool match placed by a tool), `fillMissingRefs`; inside: `serveWave` (the matches that start together), `evenDuties`, `REF_RANK` |
| 7 | `place-pools.js` | Each pool match gets a slot and a court (a court per pool, or Chris's columns), never more matches at once than the pool and the category can referee (`refRoom`). `packPools` keeps every fixed order strictly; `packTape` keeps a typed order strictly, one of Chris's strictly up to 4 teams only (`STRICT_ORDER_UPTO`), and above that follows it loosely (`o.soft`) or keeps only the big matches for the end. Every number they decide with is named, with its reason: `POOL_COURT_COST`, `PICK`, `CELL_RANK`, `BLOCK_RANK`, `WAIT_COST`... | `packPools` (→ `poolJobs`, `poolCourts`, `poolFill`), `packTape` (→ `tapeJobs`, `tapeReserve`, `tapePlay`), `tapeOptions` (→ `tapeHeights`, `tapeOrders`, `tapeLayouts`, `tapePriorities`), `autoSplit`, `polish` (→ `polishCategory`, `poolRulesBroken`), `retimePools` (→ `retimeInOrder`, `refereeRoom`) |
| 8 | `place-playoffs.js` | Each playoff match gets a time and a court. No referee logic: a match never waits for one. Nothing kept on the tournament: what the pools leave (when each court is free, its last net, each category's courts) is read from the pool matches (`poolsLeft`) | `placePlayoffs` (the order of the categories, with or without holding courts: each try judged by `objPlaced`), `placeBracket` (one bracket: whole tries, `placeWhole`, round by round or not, on its own courts or on every free one, judged by `bracketVector`), inside a round one rule each, in minutes (`ROUND`): `courtWaits` (which court), `moreCourts` (how many courts: main matches first), `startTogether` (a wave starts together), `roundOver` (a consolation round waits for the main round before it); the hours of a court through `courtFit` (calendar) |
| 9 | `build.js` | One build: candidates, the best kept, the other options; trials that leave no trace | `buildEvent`, `buildEvent0` (four numbered steps), `searchSchedules` (steps 1 to 3, run a second time by `lastResort` when the box « Allow 3 matches in a row » is checked and the day still ends after closing), `SEARCH` (how many candidates of each kind), `columnLayouts`, `rankLayouts`, `poolLayouts`, `completeLayout`, `schedFrom`, `reserveSwiss`, `cleanestLayouts`, `retryBest`, `tightenBest`, `keepOrders`, `completeUntilSound`, `bestOf`, `keepSchedule`, `otherOptions`, `simulate` |
| 10 | `edits.js` | Every change to a schedule that exists. Each tool places with `placeFree` (the calendar and the ledger: `earliestOn`, `busyBook`) and the tools that move matches go through the safety net `keepRules`: a change that would break a hard rule the schedule did not break changes nothing and names the rules | `placeFree`, `keepRules`, `relayPlan`/`relayApply`, `adjustPlan`/`adjustApply` (`stillWorks`), `absentTeam` (`dropTeam`: `standIns`, `redrawBrackets`, `leaveCategory`), `absent3Plan`, `rebuildPlayoffs`, `syncSwiss` (`pairsToSlots`), `applyFormats` |
| 11 | `report.js` | What the organizer is told about his schedule: the warnings, and the advice of a later start for a category | `fairness`, `thirdRuns` (the teams that play a third match in a row the organizer allowed), `netShort`, `netOff`, `prefOut`; `findDelays` (the search, in the background), `delayTries`, `probeStart`, the `DELAY_*` thresholds |

One change to the table Rayan's brief started from: the search for a later start is in `report.js`, not in `build.js`. It is
advice to the organizer, looked for after the build by building again; in `build.js` it was a second responsibility.

**What the owner decided for the schedule** (Rayan, 13 and 15 Dec. 2026; binding until he says otherwise): one order of
priorities for everyone, no option (hard rules, then the end within the hours and as early as possible, the finals of each
category, a referee for every match, fewer court changes, fair breaks: `OBJ_KEYS`); a match never waits for a referee when a court
is free; a default pool order may change only when that removes a round and keeps the same last round, a typed order never; with
« Limit net changes » off a net change only breaks a tie, « Limit » weighs it in time, « Never » is a hard rule. Decided by the
lead, which Rayan may change: « teams with 2 breaks in a row referee first » is followed; `rules.maxBreak` is the threshold of a
long break; a team eliminated may referee a match that decides its seeding, but a team that may still be playing then never
referees; « each team takes 2 courts » means at least 2 courts per referee team; the team that replaces an absent one never
breaks « max in a row », and a team's « not before » holds after midnight too; once a tournament started, played and live matches
stay and only the rest is placed again; preferred courts are left only when the day or the category would end later; a
category's start time and a court's hours are hard rules (after the last closing only on the courts that close last, and shown
as after hours); a team that played 2 pool matches in a row has rested only after one whole match or a pause the organizer
set, never after a wait the generator chose (Rayan, 23 and 26 Dec. 2026: « 5 min, ce n'est pas du repos », « Pourquoi il y aurait
un 15 min de pause ? »); « Allow 3 matches in a row » is `rules.maxPlay` as a box (2 or 3), and even checked a third match in a
row is a last resort, played back to back and only when the day would otherwise end later after closing time (« ça ne devrait
JAMAIS ARRIVER »: the judge's term `thirds`, and a second search of the build only then); a build may not get slower (1 to 2 s on Chris's three tournaments); `tests/golden.json` and the bench
baseline change only for a change of behaviour made on purpose and shown better by the bench.

A call that goes the wrong way (a file using one below it) or a function longer than 80 lines fails the structure check. Both
lists of exceptions at the top of `tests/structure.py` (`KNOWN_WRONG_WAY`, `KNOWN_LONG`) are empty, and they only get shorter: the
check compares them with the commit the work started from. What outlives a build is listed at the top
of `build.js`. Text shown to people is never made in `js/sched/` except the notices of `edits.js`: the pages turn the lists
these files return into sentences.

**The path of one build** (`buildEvent(ev)`, the « Generate » button):

`buildEvent0` is short and reads as the steps below (the same numbers are in its comments). How many candidates each step
tries is one table, `SEARCH`, at the top of the search in `build.js`.

- Steps 1 to 3 are `searchSchedules`. They run once with the placers aiming at 2 matches in a row (`inRowAim`, `IDEAL_IN_ROW`).
  Only when « Allow 3 matches in a row » is checked and the best schedule still ends after closing time (`lastResort`) do they
  run a second time aiming at 3 (`BUILD.inRow`); the judge then keeps a schedule with third matches in a row only if it is
  fewer minutes late (`thirds` comes right after the minutes after closing, before the number of matches after closing). Each schedule remembers what it was made with
  (`inRow`), so that `keepSchedule` rebuilds the same one.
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
  `tightenBest` completes the best ones again with each pool in the fewest rounds it can (`tighten`), and `keepOrders` drops the
  schedules that play one of Chris's orders out of order without a real gain (`ORDER_WORTH`: with the last round kept, for the day,
  a final, the courts asked for, a referee or the categories' courts; with the last round moved, only for the hard rules or the
  minutes after closing time).
- **4. The one kept.** `bestOf`: the schedule `objCmp` ranks first, the first completed among equals (or the option the
  organizer picked in « Choices made »). `keepSchedule` puts it in `S.matches`; `ev.report` keeps the draw, the measures,
  the vector (`report.v`) and the other options (`otherOptions`: never a schedule that breaks more hard rules than the one
  kept).
- The pages then explain: `overHours`, `fairness`, `breakRuns`, `prefOut`, `netOff`; `findDelays` (`report.js`) looks for a
  later start that helps, in the background. `schedViolations` judges every schedule (the first term of the judge) and the
  tools (`keepRules`); no page lists what it finds (see the known debt).

**Recipes**

- *Add an organizer setting.* A rule of the tournament goes in `ev.rules.x`: its default is written once, in `DEF_RULES` of
  `js/model.js` (copied on every tournament made or loaded), and its reader in `contract.js` falls back on `DEF_RULES.x`
  and holds no number of its own. A setting kept on the tournament itself or on a category (`ev.slot`, `ev.netMode`,
  `d.prefCourts`, `d.startAt`) has no such table: a new tournament or category is made with its value (`mkEv` in
  `js/model.js`, the creation window), and the fallback for older data is a named constant next to its reader in
  `contract.js` (`SLOT_DEF`), or simply « not set » (`''`, an empty list). Add its line in the data contract there; read
  it only through that reader (never `ev.rules.x` or `d.x` in a placer, a tool or the report); the control goes in
  `js/organizer.js` and its click in `js/click-org.js` or `js/click-sched.js` (set `ev.schedStale` when a schedule exists); cover it in the random
  scenarios of `tests/stress.js` (`genRandom`) and name one scenario for it.
- *Add a hard rule.* In `ledger.js`: a line in the family it belongs to (`rulesTeams`, `rulesCourtHours`...), or a new
  function `rulesX(V)` added to `RULE_FAMILIES`; the same test in the bench's own checker (`B.check` in
  `tests/stress.js`; `--validate` compares the two, `--selftest` must catch a schedule broken that way). Then make
  everything that places, moves or re-referees a match respect it. What places a match after the pool placers asks the
  ledger (`earliestOn`, `busyBook`): a rule about time, a court or who is busy goes there once. The pool placers and the
  playoff placer still keep their own tables (see the known debt). Go through the whole list, a rule usually lives in several of them:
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
  candidates goes through `objCmp`: whole schedules (`bestOf`, `retryBest`, `otherOptions`),
  the tries of the playoff placer (`placePlayoffs`, `placeBracket`), the pool layouts before their playoffs exist
  (`quickScore`), a later start (`findDelays`). What the candidates LOOK like is still decided earlier by numbers of the
  placers themselves (see the known debt), each named at the top of its step: the cost of a court in `poolCourts`
  (`POOL_COURT_COST`), the choice of a match and of a cell in `packTape` (`PICK`, `CELL_RANK`, `BLOCK_RANK`), a move in
  `polish` (`WAIT_COST`, `POLISH_NO_REF`); inside a playoff round, how long a match waits for a better court (`courtWaits`), how many courts the round takes
  (`moreCourts`) and the start of a wave together (`startTogether`). A priority the placers work
  against never reaches the judge: a full bench before and after, compared (`tools/check.sh --full ref.json`), shows
  every schedule that changed. Who referees is ranked apart, in `referees.js` (the order of choice, then `REF_RANK`).
- *Change how wide the search is.* The table `SEARCH` in `build.js` (how many draws, layouts and retries), and two widths
  that sit with the pool placers in `place-pools.js`: `TAPE_ORDERS` (how many orders of the categories are drawn above 4
  categories, how many are kept), `TAPE_HEIGHTS` (the heights of columns tried), `PRIORITY_ALONE` and `POLISH_TRIES` (swaps
  tried per pool match). Nobody asked for these numbers; each one changes which
  schedules exist, so a change is judged on a whole bench.
- *Add a tool that changes a schedule after generation.* In `edits.js`, as a pair: `xPlan(ev, …)` changes nothing and returns
  what would happen (run it inside `simulate`), `xApply` does it. Place with `placeFree`. The window goes in
  `js/organizer.js`, the click in `js/click-sched.js`; add the operation to the bench (`op('x', …)` in `tests/stress.js`).
- *Change a number that is not a setting* (a threshold, a limit of a search). Each has a name and a comment that says who
  asked, or that the reason was not recorded: `IN_ROW_GAP`, `CLASH_LOOK_BACK`, `SEAT_DEPTH` (ledger), `GRID_SLOTS`
  (calendar), `FMT_MIN` (brackets-model), `REF_RANK` (referees), `FIT_TRIES` (calendar), `ROUND` (place-playoffs),
  `MINOR`, `NET_FEW` (objective), `SEARCH`, `OPTION_LATER` (build), `NOW_STEP` (edits), `DELAY_*` (report),
  `MATCH_LEN` (contract: a match lasts 5 minutes to 4 hours), `IDEAL_IN_ROW` (contract: 2 matches in a row, Rayan), `PLAN_IDEAS_KEPT`, `PLAN_POOLS`, `PLAN_RANK`, `MAIN_WANT_DEF`
  (pools-model), `FILL_GUARD`, `TAPE_ORDERS`, `TAPE_HEIGHTS`, `POLISH_TRIES`, `POLISH_NO_REF`, `POOL_COURT_COST`, `PICK`,
  `CELL_RANK`, `BLOCK_RANK`, `WAIT_COST`, `SEQ_AHEAD`, `PAIR_FROM`, `STRICT_ORDER_UPTO`, `PRIORITY_ALONE` (place-pools),
  `LEVEL_GUARD` (referees). Changing one changes schedules: run the bench, and `--update` the baseline only for a wanted change.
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
- **Actions.** Every button carries `data-act="name"`; `onClick` in `js/actions.js` asks `clickCommon`, `clickPlayer`, `clickOrg`, `clickSched` (js/click-*.js) in turn, each with one `case` per name, `return false` for a name that is not its own. Typed values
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
| Which of two schedules is better | `objCmp(a, b)` on the vectors of `js/sched/objective.js` (`OBJ_KEYS`, the owner's order of 13 Dec. 2026: hard rules, minutes past closing time, the third matches in a row a team plays where the organizer allowed 3 (`thirds`, Rayan, 26 Dec. 2026: a last resort, so only fewer minutes after closing come before), the number of matches after closing, the end of the day, each category's final, the courts asked for, matches without a referee, court changes of the categories then of the teams, net changes, long breaks; the number of late matches only decides between equal minutes and equal third matches in a row; with « Limit net changes » each net change on a court also counts as `NET_FEW` time slots of the end of the day). No option changes it |
| Length of a pool match | `poolLen(ev, d, pool)`: pool's own length, else the category's, scaled by the pool's format |
| Length of a playoff match | `roundMin(d, round)`: the round's own length, else the tournament's best-of-3 length, else the format |
| Format of a playoff round | `rFmt(d, round)` (the round's own, else the final's), read by `fmtForRound` for the matches, by `roundMin` for their length and by `roundPath` (Brackets page: one fold per round with − / + for sets, points and length, keys `rf:` in `stepField`); `setRound` carries a change to the next unplayed rounds that had the same value; `rKey(stage, label)` names the round of a match |
| Place matches again in free court time | `placeFree(ev, d, list, frozen, options)`: each match at the earliest time a court can take it by the hard rules (`earliestOn` of the ledger: the court's own hours and the closing time, the start times, who is busy, matches in a row), after what it waits for; a match never waits for a referee; with the ideal number of matches in a row first (`idealInRow`), and with « Allow 3 matches in a row » the organizer's maximum only when the day would otherwise end after closing time (`placeOnce` twice, 18.153; `relayPlan` does the same around its own build of the category); used by `relayPlan` (one category, others frozen), `absent3Plan` (a pool in 3 sets) `redrawBrackets` (an absent team: each round at its own length) and `adjustPlan` (a setting changed once started: what is played, under way or past stays, a match to come keeps its time while it still works, `stillWorks`, the rest is placed again (`adjustKeep`); when a day then ends later than before, the whole schedule to come is also tried shifted in its order, `adjustShift`, and kept when it ends earlier; « Adjust the schedule » on the Courts page, which rebuilds before the start) |
| A team is absent | `absentTeam` (keep everyone's times; the forfeits are recorded by `markForfeit` of `js/model.js`, which the page's `doForfeit` also uses), `absent3Plan` (3 sets), `relayPlan` (redo the category) |
| Which matches a tool leaves alone once the tournament started | `settled(m)` in `edits.js`: played, under way, or its time has passed. « Redo this category » asks `relayKeeps(ev, d)`: the same, except when a team of the category has no match and none of its matches is played, marked under way or over: the category is then made again with that team |
| A tool never leaves a schedule at fault | `keepRules(ev, run, skip)` in `edits.js`: the hard rules of the ledger counted before and after; a rule broken more often puts everything back and returns `{ refused: [rules] }`, which the page says to the organizer (`refusedNote` in `js/actions.js`). Behind `relayApply`, `adjustApply`, `absentTeam`, `absent3Plan` (not `rebuildPlayoffs` nor `syncSwiss`: see the known debt). Counts « Never change nets » too (`netOut`), on the courts each net height had when the schedule was made (`keepNets`, calendar): a team that leaves changes the size of a height's block, not which courts its matches may use |
| Who is busy when | `busyBook(ev, ms, max)` in `ledger.js`: the courts and the teams that play or referee, and whether one more pool match would put a team over `max` in a row (`rowAfter`, counted from its nearest matches before and after; `max` is `maxPlay(ev)` for the tools, `inRowAim(ev)` for the pools of a build); `earliestOn` asks it with `courtFit` and `startFloor`. Asked by `retimePools` and every tool of `edits.js`; the pool placers work on the slot grid with their own counts (`inRowSlots`, `refRoom`), the playoff placer with its own table (see the known debt) |
| Is a manual move allowed | `placeErrors(m, t, court)` |
| How many teams fit in the day | `capProbe` (one trial), `capKick` (search, in the background, at the bottom of Categories `capSection`), `capStatus`/`capStatusNow` (the trial of the current maximums, cached, for the status bar), `capCheck` (before opening registration, same cached trial). `capProbe(mk, counts, dry, mode)`: `mode` is one way or an array, one per category. With « Whichever ends first » (`ev.minWay` ''), the status trial also tries the other way and keeps the earlier end (`v.way`), without writing; `takeWay(ev)` applies it on Generate, Open registration and Start, before the first schedule only |
| « Generate », from any button of the organizer | `generate(ev)` in `js/tournament.js`: `buildEvent`, then `wayAgain` (18.153): with « Whichever ends first », when the schedule just built ends after closing time or plays a third match in a row, the other way of keeping the promise (`otherWay`, `setWay`) is built for real and kept when the judge ranks it first up to the end of the day; never once a match is played. Behind the Generate button, « Appliquer » of « Why this schedule » and its trials (`jTry`), « Make the day fit » (`probeWith`, its apply) and Start. It costs a second whole build, only in that case |
| Redraw the page after a click | `render()` → `morph(root, html)` (views.js) when the page stays the same (`render.where`), plain `innerHTML` on a new page; also the open window and `#capBox`. It patches the elements in place so CSS transitions play, and rebuilds the plain way if the result does not serialize exactly like the new HTML. Never keep state on a page element (`el._x`): it now survives renders (Rayan, 18.105) |
| The organizer's menu on a phone | `orgMenu(open)` in `js/organizer.js` (Rayan, 26 Dec. 2026, « Bouton Menu + tiroir »): under 980 px the side menu, the same `orgSide`, is a drawer over the dimmed page, opened by « Menu » beside « ‹ » (`menuBtn`). `ui.omenu` holds the state; `orgMenuShow` sets it on the page after each `render` and at each tap, without a redraw of its own. A link tapped in the drawer (`onClick`), the dimmed page, the ✕, Escape, the back gesture (`navBack`), another page and a window widened to 980 px close it. Its styles are one block of `index.html` (`@media not all and (min-width:980px)`) |
| The colour of a category, and the legend that names it | `catHue(i)` and `legendOf(cells, cats, geo)` in `js/legend.js` (Rayan, 26 Dec. 2026, « Bandeau au-dessus des terrains »): a coloured band per category over the courts it plays its pool matches on (the most pool minutes own the court; from a third, `LG_SHARE`, the second category shares it and the band is cut in two), its name in the longest form that fits, a chip (colour + name) above the grid when no band has room for it, and the swatches « Poules / Éliminatoires » under a grid that shows both. Used by `jGrid`, `capGrid`, `gridHtml` and, as chips alone, the organizer's list (`schedHtml`). It measures nothing on the page: the widths come from a table of the font (`LG_EM`) and the styles (`.lg*` in `index.html`) choose. A new coloured grid gives it its cells and its geometry, never a key of its own |
| An explanation under a setting | `explain(text, cls)` (organizer.js): over `INFO_LEN` (80) characters it folds behind « Plus d'infos » (`moreInfo`), shorter it stays a `.hint`. `stp`, `tog` and `pageHead` go through it. A state or a warning stays a plain `.hint`, always in sight (Rayan, 18.104) |
| Matches every team is sure to play | `minOf(ev, d)` reads the promise: `ev.minGames` (4 on a new tournament; 2 = off), or `d.minOwn` for one category. `makePools` gives a category whose pools nobody chose the format that keeps it (`autoPlan`: `'pool'` = that many pool matches, `'po'` = one less and every team in a bracket, `coverAll`). The capacity card and the real schedule both go through it. The organizer decides at the top of the « Options that fit » card (18.104): the number, the way (`ev.minWay`: whichever ends first, or one way for all) and, under Advanced, another number for one category (`d.minOwn`); `promiseChanged(ev)` applies it, except to a category whose pools the organizer chose himself (`ownPools(d)`, also named on the Capacity page). `coverAll(d)` puts every team in a bracket and `uncoverAll(d)` gives the organizer's brackets back. `guarantee(d)` says what a category really gives |
| Which day of the tournament a time belongs to | `schedDay(ev, t)` (a last day that runs past midnight is still that day) |
| A court's own hours, and which courts keep going after closing time | `courtWin(ev, day, court)` and `closesLast(ev, day, court)` in `js/sched/calendar.js`: asked by the slot grid (`slotsOf`), a move by hand (`courtOpen`), the playoff placer, `retimePools` and every tool after the build (through `courtFit`), and the hard rule (`rulesCourtHours`) |
| Which brackets a category has | `bracketsOf(ev, d)` in `js/sched/brackets-model.js` (the main one, and a consolation when 2 teams or more go to it: `consSeeds`), read by `placePlayoffs`, `absentTeam` and the hard rule `rulesBracketRounds`; in the order they are placed, round by round as `playRounds` groups them (a consolation shorter than the main bracket counted back from the final: the two finals line up, Chris) |
| Place the playoffs again alone | `rebuildPlayoffs(ev)` (`edits.js`): `placePlayoffs` from the pool matches as they stand, then `assignRefs` for the playoffs, as the build does after naming the pool referees: the same playoffs as the build (0 bench scenarios differ: the build no longer places a category again after its playoffs) |
| Max matches in a row | The setting: `maxPlay(ev)`, shown as the box « Allow 3 matches in a row » of the Schedule rules (`row3Tog` in `js/organizer.js`, click `row3`: unchecked 2, checked 3, `ALLOWED_IN_ROW`; `thirdsAllowed(ev)` says it is checked). It is the hard rule; what the generator aims at is `idealInRow(ev)` (2, `IDEAL_IN_ROW`), and 3 only as a last resort (`inRowAim`, `lastResort` in `build.js`; the judge's `thirds`). What « in a row » means: `backToBack` in `ledger.js`, one predicate (the next pool match starts before the team has rested, `restedAt`: one whole match after the previous one ends, or the end of a pause the organizer set that leaves it `IN_ROW_GAP`, 15 min; a wait the generator chooses is never a rest), asked by the hard rule (`rulesInRow` through `poolRuns`), `retimePools` and the tools (`busyBook.rowAfter`) and what the organizer reads (`fairness` and `thirdRuns`, through `poolRuns`; the Schedule page says a third match in a row in one sentence, `thirdsNote`). On the slot grid the pool placers count with `inRowSlots`, and the referee assigner asks what « right after » a match is: both through `rightAfter` (less than `restGap` after its end; on the grid an empty slot or a pause is then a rest, as for `backToBack`). A third match in a row starts as soon as a court can take it: with matches of different lengths or courts with their own hours that can be a few minutes after the second one ends (no pause is added: in the 3 bench-style tournaments where it was seen, no court of its net was free earlier) |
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
| Draw a list in a random order | `shuffled(list, rng(seed))` in `js/utils.js`: the random draw of the pools, the orders of the categories tried from 5 categories up (`tapeOrders`). Never `sort` with a drawn comparison: its result depends on how the browser sorts, and the same tournament had two schedules, 23:00 or 23:40 (18.157) |
| Try something without leaving a trace | `simulate(o, run)` in `js/sched/build.js`: `S.matches`, `S.events` and the event come back as they were (used by `capProbe`, `probeWith`, `probeStart`, `refMissing`, `schedPreview`, `relayPlan`, `absent3Plan`, and by `keepRules`, the safety net of the tools) |
| A smaller main bracket (8 → 4, 6 → 4) | `smallerMain(ev, d)` and `applySmallerMain` in `js/tournament.js` (18.154; Rayan: the size of the brackets is decided at the capacity step, with its real end time, so the window « The playoffs lack courts » after Generate is gone): the next full size, never one team less; when the promise is kept by a bracket for every team, the others go to the consolation. Used by « Make the day fit » (`fitLevers`) and « Why this schedule » (`jSmallerMains`, `js/justify.js`: per category and all at once) |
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
tools/check.sh --full                # the same with the whole bench (about 5 minutes more): before a merge
tools/format.sh                      # format every JS file but the dictionaries the agreed way (prettier, .prettierrc.json)
tools/version_check.sh               # the files of the site changed: did the version? (GitHub fails a push to main otherwise)
```

The stress bench (`TZ=America/Toronto node tests/stress.js`) builds 421 tournaments (the client's real layouts, the repro cases,
the first-time organizer's: only teams, courts and hours given, every setting default; 300 random ones), checks every hard rule with its own checker, runs each after-generation tool, and keeps a fingerprint of every
schedule. The fingerprint holds what the generator writes: every match (teams or seats, court, time, length, format, referee and
how it was found), the report of the build (the options offered, the measures, the layout kept) and what each operation returns,
including the search for a later start. It does not hold what the pages draw: that is `tests/regression.py --ui`.

**The reference of the bench is in the repo: `tests/bench-baseline.json`** (the hard-rule counts and the fingerprints of the 421
scenarios, as `tests/golden.json` is the reference of the regression). Every run of the bench ends by judging itself against
it and fails (exit code 1) when a scenario throws, hangs or raises a page error, or when a hard rule is broken more often than
the baseline says; with `--same`, which `tools/check.sh` always gives, it also fails when any schedule differs.
- A change of organisation leaves the baseline untouched and `tools/check.sh --full` green: that is its proof.
- A change of behaviour, on purpose: `TZ=America/Toronto node tests/stress.js --update-baseline` (a whole run), commit the
  baseline with the code, and say in the commit which scenarios changed and why (`git diff` of the baseline shows them, one
  scenario per line). A hard-rule count that goes up fails; on the current baseline no scenario breaks a hard rule but one
  refusal of « adjust » (see the known debt).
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

What is left, one line each; delete a line in the commit that pays it. The structure check keeps what a machine can check
(`KNOWN_WRONG_WAY`, `KNOWN_LONG`, both empty). The same list, in plain French, ends `docs/horaire.md`.

The schedule generator (`js/sched/`):
1. `fairness` (`report.js`) and the texts of the pages say « 3 breaks in a row » whatever `rules.maxBreak` holds, which no
   screen sets (only a tournament changed by hand has another number).
   With « Allow 3 matches in a row » checked, the tools that place a match after the build place with the ideal number of
   matches in a row first, and with the organizer's maximum only when the day would otherwise end after closing time
   (`placeFree`, `relayPlan`, `pairsToSlots`; the team that replaces an absent one never plays a third, `canStandIn`). With the
   maximum they place each match at its earliest time: they do not look for the fewest third matches in a row as the judge of a
   build does. « Adjust » keeps a match at its time by the hard rule (`stillWorks`: least change once started), so matches that
   stay can form a third in a row when a pause is removed. A match sent to the next day is not counted as ending late
   (18.153; `thirdsNote` on the Schedule page says what a schedule holds).
2. The pool placers count the referees in teams (`refRoom`), while a team covers only courts side by side: where the
   referees may come from other categories and cover 2 or 3 courts, some pool matches stay without a referee (302 of about
   32 000 on the full bench since the swaps of 18.107, `refSwaps`, 423 before; the owner's order puts the end of the day
   first, so no match moves for a referee).
3. While a bracket is played no team of its category referees, and the pool placers do not see it: pool matches beside their
   own bracket stay without a referee when no other category has a free team (most in the bench scenario `r1-33`, 52 teams
   on 16 courts over 3 days). A bracket seat of another category (« the loser of QF1 ») as a pool referee would cover them:
   a product choice for Rayan, not done.
4. The placers rank their own tries with their own named weights (`POOL_COURT_COST`, `PICK`, `CELL_RANK`, `WAIT_COST`,
   `PLAN_RANK`...), most marked « reason not recorded »; the judge only chooses between the candidates they make.
5. `BUILD` is a variable of the whole generator, not an argument: passing it down changes the signatures of the pool placers.
6. The pool placers count who is busy on the slot grid (`inRowSlots`, `refRoom`) and the playoff placer keeps its own table:
   moving them to `busyBook` was not tried.
7. `syncSwiss` and `rebuildPlayoffs` are not under `keepRules` (one must pair the round, the other cannot keep playoffs out of
   date): what they break is not refused, only counted by the judge.
8. « Adjust » is refused in `r1-62` (« Never change nets »: no room on its own net) and the organizer is told; `r1-144` ends at
   16:15 on day 2 because its pools may not run past closing on day 1.
9. After a build, the pages show the end after closing, the breaks, the courts asked and the nets, and the tools say which rule
   they would break (`refusedNote`); no page lists every hard rule `schedViolations` counts on a schedule.
10. `evenDuties` (79 lines), `absent3Plan`, `makePools` (the plan and the draw) and `findDelays` (60 to 73 lines) do more than
    one thing.
11. One line of `autoSplit` (`place-pools.js`) reads `d.prefCourts` raw where `prefOf` would ignore courts since removed;
    making them agree changes the schedule of such a tournament.
12. The two pool placers keep a fixed order of the categories in two different ways (`STRICT_ORDER_UPTO` and the tape's orders).
13. No ES modules (Rayan, 17 Dec. 2026, pass 5 dropped): the « Uses / Offers » headers, checked by `tests/structure.py`, already
    make the links between files explicit; modules would break the `?v=` cache busting and the file:// tests for no gain.
14. « Never change nets » sizes the blocks of courts by each height's matches only: it reads neither the courts the categories asked
    for nor the courts that close early (6 courts, two of them closing at 13:00: one height got both and ended an hour late). Tried
    and taken out in 18.157: the blocks are worked out again from the settings each time, so a preference or an hour changed once
    the schedule exists moved the blocks under it (28 matches of 38 on « the other net »), and a height could be left with no court
    open after closing time. It first needs the blocks kept with the schedule they were made for.

The rest of the app (Rayan, 15 Dec. 2026: the week after the schedule, when he starts it; readable lines, one file per
responsibility, a structure check, this map, no change of behaviour):
15. The pages read the schedule settings through the readers of `js/sched/contract.js` (`slotMin`, `catLen`, `mainSeats`,
    `consSeats`, `startAtOf`, `minWayOf`, `b3Of`, `thirdPlace`, `refWide`, `refPair`, `courtName`; page cleanup step 2).
    Still raw, because no reader gives the same value: `d.prefCourts` (the chips show the list as stored), `ev.poDay` in
    signatures, and `'Court ' + n` in `js/model.js` (loaded before `js/sched`).
16. The trial builders live in the page files (`capProbe`, `schedPreview`, `refMissing`, `probeWith`, `fitLevers`), each with its own set-up around `simulate`; `syncSwiss` runs on every redraw of every page.
17. The click files (js/click-*.js) still hold long `case` bodies: a long one should become a named function next to its screen.
18. The three answers to an absent team are offered in two different places: one window for all three.
19. No explicit lock on a category or a match; no time-proportional schedule grid; no cross-pool when a pool loses a team.
20. Styles are still inside `index.html`; the page files have no unit test.
