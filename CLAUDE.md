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
starts with a header: what it is for, what it offers, what it uses, what it does not do.

| # | File | Its one responsibility | Main functions |
|---|---|---|---|
| 0 | `contract.js` | The data the generator reads and writes (written once, at the top), one reader per organizer setting, the build's own memory | `mkMatch`, `evOfDiv`, `BUILD`, `slotMin`, `catLen`, `minOf`, `maxPlay`, `maxBreak`, `refCap`, `refWide`, `refPair`, `keepCourts`, `netMode`, `prefOf`, `poDayOf`, `b3Of` |
| 1 | `pools-model.js` | Which pool matches exist: the plan, the draw, the pairs and their order, Swiss rounds, who goes to the playoffs | `makePools`, `autoPlan`, `planOf`, `poolSpec`, `poolLen`, `poolMatches`, `poolOrd`, `swissPair`, `poQuotas` |
| 2 | `brackets-model.js` | Which playoff matches exist: shape, seats, format and length of each round | `bracketShape`, `mkBracket`, `poSeeds`, `roundMin`, `fmtForRound`, `guarantee` |
| 3 | `calendar.js` | When and where a match can be played: days, court hours, pauses, the slot grid, start times, net heights | `slotsOf`, `slotCourts`, `startSlot`, `courtWin`, `pausesOn`, `pauseHit`, `tooEarly`, `mLen`, `mEnd`, `netOf`, `netAllow` |
| 4 | `ledger.js` | The hard rules: what a schedule may never do | `schedViolations`, `inRow`, `inRowSlots`, `overHours`, `netOut` |
| 5 | `referees.js` | Who referees | `evenRefs`, `pairRefs`, `bracketTokens`, `pickBracketRef`, `refBracketFixed`, `fillMissingRefs` |
| 6 | `place-pools.js` | Each pool match gets a slot and a court (a court per pool, or Chris's columns) | `packPools`, `packTape`, `tapeOptions`, `autoSplit`, `polish`, `retimePools` |
| 7 | `place-playoffs.js` | Each playoff match gets a time and a court | `placePlayoffs`, `placeBracket` |
| 8 | `objective.js` | Which of two schedules is better: the measures and the priorities | `SCORE` and `CHG` (the weights), `schedScore` (decides today), `quickScore`, `objective`, `objCmp`, `OBJ_KEYS`, `breakRuns`, `courtChanges` |
| 9 | `build.js` | One build: candidates, the best kept, the other options; trials that leave no trace | `buildEvent`, `buildEvent0`, `columnLayouts`, `rankLayouts`, `schedFrom`, `retryBest`, `otherOptions`, `simulate`, `findDelays` |
| 10 | `edits.js` | Every change to a schedule that exists | `placeFree`, `relayPlan`/`relayApply`, `adjustPlan`/`adjustApply`, `absentTeam`, `absent3Plan`, `rebuildPlayoffs`, `syncSwiss`, `applyFormats` |
| 11 | `report.js` | What the organizer is told about his schedule | `fairness`, `netShort` |

The calls that still go the wrong way (a file using one below it) are listed, with the pass that removes each, at the top
of `tests/structure.py` (`KNOWN_WRONG_WAY`); the list may only shrink. What outlives a build is listed at the top of
`build.js`. Text shown to people is never made in `js/sched/` except the notices of `edits.js`: the pages turn the lists
these files return into sentences.

**The path of one build** (`buildEvent(ev)`, the « Generate » button):

1. `buildEvent0` draws the pools that are not drawn yet (`makePools`), opens the build's memory (`BUILD`) and derives the seed
   from the tournament (`strSeed(sig(ev))`): the same tournament always gives the same schedule.
2. `slotsOf` (calendar) turns the days, court hours and pauses into the grid of pool time slots.
3. Candidates for the pool phase: `packPools` (a court per pool, a few referee draws and both orders), then
   `columnLayouts`: `packTape` for each column layout of `tapeOptions` (plus `autoSplit`: a block of courts per category).
4. `rankLayouts`: a quick score of each pool layout (`quickScore`: when each category could end), `polish` on the most
   promising, best first.
5. `schedFrom` completes the best ones: real matches (`layoutMatches`, `numberRounds`), Swiss rounds reserved
   (`reserveSwiss`), `retimePools` for longer pools, `pairRefs`, `placePlayoffs` for the brackets.
6. `schedScore` (objective) gives each complete schedule one number, with the weights of the table `SCORE`; the lowest
   wins. `retryBest` tries the best ones again with other referee draws.
7. The winner goes into `S.matches`; `ev.report` keeps the draw, the measures and the other options (`otherOptions`,
   « Choices made »).
8. Back in `buildEvent`: a category whose pools have longer matches is placed again on its own (`relayPlan`) and kept
   when it ends sooner.
9. The pages then check and explain: `schedViolations`, `overHours`, `fairness`, `breakRuns`; `findDelays` looks for a
   later start that helps, in the background.

**Recipes**

- *Add an organizer setting.* Store it on the tournament (`ev.rules.x`, default in `DEF_RULES` of `js/model.js`) or the category; add its
  reader in `contract.js` and its line in the data contract there; read it only through that reader; the control goes in
  `js/organizer.js` and its click in `js/actions.js` (set `ev.schedStale` when a schedule exists); cover it in the random
  scenarios of `tests/stress.js` (`genRandom`) and name one scenario for it.
- *Add a hard rule.* One test in `schedViolations` (`ledger.js`) and the same test in the bench's own checker (`B.check` in
  `tests/stress.js`; `--validate` compares the two, `--selftest` must catch a schedule broken that way). Then make the
  placers respect it: `packPools` and `packTape` (pools), `placeBracket` (playoffs), `placeFree` and `adjustPlan` (edits).
- *Change the order of priorities.* Only in `objective.js`: the table `SCORE` and `CHG` (read by `schedScore` and `quickScore`) decide today;
  `OBJ_KEYS` is the same order as a vector, compared by `objCmp`. A full bench before and after, compared
  (`tools/check.sh --full ref.json`), shows every schedule that changed.
- *Add a tool that changes a schedule after generation.* In `edits.js`, as a pair: `xPlan(ev, …)` changes nothing and returns
  what would happen (run it inside `simulate`), `xApply` does it. Place with `placeFree`. The window goes in
  `js/organizer.js`, the click in `js/actions.js`; add the operation to the bench (`op('x', …)` in `tests/stress.js`).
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
| Build a whole schedule | `buildEvent(ev)` → `buildEvent0` (candidates, scoring) → `schedFrom` → `placePlayoffs` |
| Length of a pool match | `poolLen(ev, d, pool)`: pool's own length, else the category's, scaled by the pool's format |
| Length of a playoff match | `roundMin(d, round)`: the round's own length, else the tournament's best-of-3 length, else the format |
| Format of a playoff round | `rFmt(d, round)` (the round's own, else the final's), read by `fmtForRound` for the matches and by `roundPath` (Brackets page: one fold per round with − / + for sets, points and length, keys `rf:` in `stepField`); `setRound` carries a change to the next unplayed rounds that had the same value; `rKey(stage, label)` names the round of a match |
| Place matches again in free court time | `placeFree(ev, d, list, frozen, options)`; used by `relayPlan` (one category, others frozen), `absent3Plan` (a pool in 3 sets) and `adjustPlan` (a setting changed once started: what is played, under way or past stays, a match to come keeps its time while it still works, the rest is placed again; « Adjust the schedule » on the Courts page, which rebuilds before the start) |
| A team is absent | `absentTeam` (keep everyone's times), `absent3Plan` (3 sets), `relayPlan` (redo the category) |
| Is a manual move allowed | `placeErrors(m, t, court)` |
| How many teams fit in the day | `capProbe` (one trial), `capKick` (search, in the background, at the bottom of Categories `capSection`), `capStatus`/`capStatusNow` (the trial of the current maximums, cached, for the status bar), `capCheck` (before opening registration, same cached trial). `capProbe(mk, counts, dry, mode)`: `mode` is one way or an array, one per category. With « Whichever ends first » (`ev.minWay` ''), the status trial also tries the other way and keeps the earlier end (`v.way`), without writing; `takeWay(ev)` applies it on Generate, Open registration and Start |
| Matches every team is sure to play | `minOf(ev, d)` reads the promise: `ev.minGames` (4 on a new tournament; 2 = off), or `d.minOwn` for one category. `makePools` gives a category whose pools nobody chose the format that keeps it (`autoPlan`: `'pool'` = that many pool matches, `'po'` = one less and every team in a bracket, `coverAll`). The capacity card and the real schedule both go through it. The organizer decides in the capacity card: the number, the way (`ev.minWay`: whichever ends first, or one way for all) and, under Advanced, another number for one category (`d.minOwn`); `promiseChanged(ev)` applies it, except to a category whose pools the organizer chose himself (`ownPools(d)`, also named on the Capacity page). `coverAll(d)` puts every team in a bracket and `uncoverAll(d)` gives the organizer's brackets back. `guarantee(d)` says what a category really gives |
| Which day of the tournament a time belongs to | `schedDay(ev, t)` (a last day that runs past midnight is still that day) |
| A typed time or date | Counts when the field is left, on Enter or Tab, 2 s after the last key, and when the page is closed (`pickCommit`); no delayed redraw while such a field has the focus (`renderSoon`) |
| A folded section (`<details>`) or a row that scrolls sideways, across a redraw | `keepView(root, where, swap)`: `render` and `modal` keep each section open or closed (found by its `data-fold` when it has one, else by its title) and each sideways row (`SIDEWAYS`: choice rows, filters, tabs, grids) at the position the person left it, and a choice row shows its chosen option; only a section just opened by a click fades in |
| Net height of a category, and keeping the nets apart | `netH(d)` (the organizer's `d.net` in metres, else by gender and format), `netOf(d)` (the class compared by the generator: 'H', 'L' or the height). `ev.netMode`: `'few'` weighs a net change heavily, `'never'` gives each height its own block of courts (`netAllow`), used by `packPools`, `packTape`, `autoSplit`, `placeBracket`, `placeFree` and `placeErrors`; `netOut` counts what could not be kept apart, `netShort` says when there are more heights than courts |
| Each category on its own courts | `autoSplit` (a block per category, sized by its matches) is tried alongside the other layouts; a category change on a court weighs `CHG` (190, about two rounds) |
| Fill a match that has no referee | `ev.rules.refOther` (`refWide`, « Referees from another pool »): a pool may put every team on court, `poolCap`/`poolPace` allow one more match at once and its referees come from another pool; the capacity card turns it on for an option that would leave courts empty (`holes`). `fillMissingRefs(ev)`: a team of the pool, then of the category, then of another category (only if needed); the picker of the match window (`refSelect`) always shows the referee in place |
| Solo players ("joueurs seuls") | `faList`, `faFree` (not yet recruited), `faJoin`, `faLeave`, `faRecruit` in `js/tournament.js`. Live: the `free_agents` table and its functions (`supabase/006_joueurs_seuls.sql`, `007_numero_apres_recrutement.sql`). The phone never goes in the tournament data, which every visitor reads, and its column is not readable: `free_agent_phones()` gives it to the player, the organizers, and the captain who recruited him while he is on that team (the row keeps `team_id`). Demo: `S.free`, same visibility rules. Numbers are shown and typed as (xxx) - xxx - xxxx, any area code; one that starts with « + » is kept as typed (`fmtPhone`, `phoneMask` on inputs with `data-phone`) |
| A captain withdraws his team | `withdrawTeam(ev, t)` in `js/tournament.js` (button in the roster window, captain only, registration open, not started, no schedule naming the team). Live: the `notify` function, op `withdraw`, checks the captain's token and calls `srv_withdraw_team` (`supabase/008_retrait_par_le_capitaine.sql`, service only), since only organizers write the tournament; it then notifies the organizers (with the amount to refund when the team had paid) and the captains whose team took a spot. The card is deleted (as `packEvent` would on the next organizer save). On live since 11 Dec. 2026 (18.83): 006, 007, 008 and the `notify` function; `RESEND_KEY` set there by Rayan, the first live email not yet seen |
| A spot opens on a full category | `promoteNext(ev, div)`: the first waiting team joins at once (no invitation since 18.79, Rayan) and its captain is told; the `notify` function emails that one message (`EMAIL_KEYS`), only when an organizer or the server's own withdrawal sends it |
| Platform admin (Rayan, 18.85) | `private.super_admins` (`supabase/009_admin_de_la_plateforme.sql`): private schema, RLS on, no policy, no grant, so no app account can read or write it; a row is added by SQL only (user_id from `auth.users`, email confirmed, a note). `private.is_org_admin` is also true for such an account, so every existing rule opens for it (every tournament, organization edits, solo players' phones). The app asks `am_super()` in `cloudPull` (`SUPER`, never saved, reset on sign-out); `isAdmin` shows the tools everywhere, `runsEv(ev)` limits the automatic jobs and `cloudPush` to his own tournaments and the ones he opened as organizer (`SUPER_EV`) |
| Ask once to turn notifications on | `showPushBar()` in `js/cloud.js`; a no (button, ✕ or the phone's prompt) is kept in `S.pushNo` and never asked again |
| Try something without leaving a trace | `simulate(o, run)` in `js/sched/build.js`: `S.matches`, `S.events` and the event come back as they were (used by `capProbe`, `probeWith`, `probeStart`, `refMissing`, `schedPreview`, `relayPlan`, `absent3Plan`) |

## Testing

```
python3 tests/regression.py          # compare with the reference
python3 tests/regression.py --ui     # also the HTML of every organizer page
python3 tests/regression.py --update # record a new reference (on purpose only)
for f in js/*.js js/sched/*.js; do node --check "$f"; done
python3 tests/structure.py           # the layers of js/sched (see the map)
tools/check.sh [ref.json]            # ALL of the above + the named scenarios of the stress bench: before every commit on js/sched
tools/check.sh --full [ref.json]     # the same with the whole bench; ref.json = an earlier run: fails when any schedule differs
tools/format.sh                      # format js/sched the agreed way (prettier, .prettierrc.json)
```

The stress bench (`TZ=America/Toronto node tests/stress.js`) builds 382 tournaments (the client's real layouts, the repro cases,
300 random ones), checks every hard rule with its own checker, runs each after-generation tool, and keeps a fingerprint of every
schedule: `--label x` writes `bench-x.json`, `--compare a.json b.json --same` fails when anything differs. A change of
organisation must leave every fingerprint identical; a change of behaviour must show exactly the scenarios it meant to change.

The check fixes the clock and the random numbers, loads two real tournament layouts from `tests/fixtures/`, builds
their schedules and verifies: no court used twice at once, no team in two places, a referee on every pool match, the
same schedule as the reference, one category redone without moving the others, an absent team, capacity, a last day that
runs past midnight (every match is in the grid), a time typed on the keyboard at human pace, the guaranteed matches (the real
schedule of the option the capacity card picked ends when announced and gives every team the promised matches), and the score
window (the quick button writes the winner's points only; a set with one side empty is refused).

Not covered by any automatic check: the server, two people editing at once, a real phone keyboard, dragging a match
with a mouse or a finger, installing on an iPhone, payments. Those need a person.

## Known debt, in the order to pay it

1. The schedule generator is in layers (`js/sched/`), but three calls still go the wrong way (`KNOWN_WRONG_WAY` in
   `tests/structure.py`), each placer keeps its own table of who is busy when, and two judgments of a schedule live side by
   side (`schedScore` decides, `objective` is only logged). `packTape`, `packPools`, `placeBracket` and `adjustPlan` are still
   very long, with their own unnamed weights.
2. `onClick` in `js/actions.js` is one switch of several hundred cases: group the cases by page.
3. Longer pools are handled twice at generation (`retimePools`, then `relayPlan` when it ends sooner): keep one.
4. The three answers to an absent team are offered in two different places: one window for all three.
5. No explicit lock on a category or a match; no time-proportional schedule grid; no cross-pool when a pool loses a team.
6. Styles are still inside `index.html`.
