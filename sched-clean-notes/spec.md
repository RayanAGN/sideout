# Contract of the Sideout schedule generator (js/schedule.js, 18.91 + working-tree fixes)

What a rewrite of the scheduler must satisfy. Line numbers are those of `js/schedule.js` in the working tree
(the two uncommitted fixes included: `planOf` checks the plan, `placePlayoffs` tries hold / no hold). Other files are
named `file.js:line`. "Must" = current contract that callers rely on; "Owner 18.92" = the product decisions given for
this rewrite; **CONFLICT** = an existing rule or weight that contradicts an owner decision; **GAP** = current code that
does not do what its setting or comment says (a rewrite must decide, most are listed again in section G).

Owner decisions for 18.92 (O1–O4), referenced below:

- **O1 objective order**: hard rules (no team / court / referee double-booking, max matches in a row, pauses, court opening
  hours) > finish as early as possible / within the hours > each category's finals as early as possible > every match
  refereed > fewer court changes > fair breaks. New option: the organizer may rank "teams do not change courts" above
  "finish early".
- **O2 playoff referee**: a free team of the category; else a free team of another category (not playing then); else the
  match starts without a referee. A playoff match never waits for a referee when a court is free.
- **O3 pool order**: may be re-optimised to use the fewest rounds, keeping the rest rule, referees from the pool, and the
  same last round as the standard order.
- **O4 nets**: with "Limit net changes" off, a net-height change costs almost nothing (tie-breaker only).

---------------------------------------------------------------------------------------------------------------------

## 0. Runtime model (what any implementation must live with)

- Plain scripts sharing globals, loaded in this order (`index.html:1055-1067`): version, lang-fr, utils, lang, **model**,
  **schedule**, tournament, views, organizer, grid, account, cloud, actions. schedule.js may use anything of utils.js /
  model.js at load time; tournament/views/organizer/actions functions only at call time (`overHours`, `breakRuns`,
  `ensurePlan`, `doForfeit`, `notifyTeams` are called from schedule.js).
- State: `S.events[]` (each `ev` with `ev.divs[]`), `S.teams{id:{ev,div,notBefore,lateRefs,…}}`, `S.matches[]` (flat list
  of all events' matches, filtered by `m.ev`). The whole event + its matches is persisted as JSON (`cloud.js:101,120`):
  every field written on a match or event must be JSON-serialisable (no Set/Map left on `ev` — `ev.divCourts` is
  converted to arrays at line 1019).
- Time: epoch ms. `MIN=6e4, DAY=864e5` (`utils.js:5`). `at(dayTs, 'HH:MM')` local time (`utils.js:11`); `hm(t)` → `'HH:MM'`
  (string comparisons with `notBefore`, `startAt` rely on zero padding). Tests run with `TZ=America/Toronto`.
  `dayTs(ev,d) = midnight(ev.date + d*DAY + 6h)` (`model.js:91`), `dayIndex` (`model.js:97`), `schedDay` clamps to
  `[0, days-1]` so a last day that runs past midnight stays that day (18.41, `model.js:98-100`).
- Helpers from model.js the generator relies on: `dayCfg(ev,d)` (`model.js:90`, falls back to last day or
  `{09:00,18:00,4}`), `syncDays(ev)` (`model.js:92`: clamps days 1–7, pads/cuts dayCfg, `fitDayToCourts` each day, sets
  `ev.start`, `ev.courts = ['Court 1'…]`), `refCap(ev)` = `clamp(rules.refCourts||1,1,3)` (`model.js:55`),
  `refWide(ev)` = `!!rules.refOther` (`model.js:59`), `MAX_BREAK = 2` (`model.js:53`), `DEF_RULES = {maxPlay:2,
  maxBreak:2, refCourts:2, refPreferBreak:true}` (`model.js:54`), `F(fmtKey)` format parser (`model.js:8`), `sig(ev)` =
  division ids + team id lists (`model.js:296`), `stale`, `poOnly` (`model.js:297-299`), `refBad`, `noRefM`
  (`model.js:302-303`), `syncBrackets`, `resolveSlot`, `maybeIn` (`model.js:373-409`), `played(m)` = status posted or
  confirmed (`model.js:49`), `LET='ABCD…'`, `rng(seed)` mulberry32 (`utils.js:13`), `uid()` (random, `utils.js:8`).
- Courts are named `'Court N'` (1-based) everywhere; the generator works 0-based internally (`courtNo(name)-1`, line 205).
- `TE_MEMO` (line 267): a Map that memoises `tooEarly` while a build runs. Must be set to `new Map()` before and `null`
  after every build; external callers do it themselves around `buildEvent0` (`organizer.js:583,598`,
  `tournament.js:72,75`). A rewrite may keep or drop it, but these callers assign the global.
- Determinism (must): the same tournament and settings give the same schedule. Seed `base = seedNum ?? strSeed(sig(ev))`
  (line 1120; `strSeed` line 1114). No `Math.random` in the search ("No random draw here", line 675); `uid()` for ids is
  the only randomness (ids are not compared). `drawMode 'random'` uses `Date.now()` (line 63). The regression harness
  freezes `Date` and `Math.random` (`tests/regression.py:19`). `schedPreview` relies on this: it builds a copy and promises
  "the same settings give the same schedule" (`organizer.js:456`).
- Speed: `buildEvent` runs on the UI thread on a button press (toast "Building the schedule…", `actions.js:386`);
  `buildEvent0(…, lite=true)` is called many times by the capacity card, fit levers and start-later search
  (`organizer.js:589`, `tournament.js:73`, line 1201). A rewrite must keep a fast `lite` path and a full path.
- Debug hook: `window.SCHED_DEBUG` (line 1106) — test harness only; fills `DBG.full/c/rect/greedy/best/tCands/n`.

---------------------------------------------------------------------------------------------------------------------

## A. Inputs the generator reads

### A1. Event (`ev`)

| Field | Values | Meaning / what the scheduler must do | Code |
|---|---|---|---|
| `ev.id` | string | matches carry `m.ev = ev.id`; `buildEvent0` first removes every match of this event: `S.matches = S.matches.filter(m => m.ev !== ev.id)` | 1116 |
| `ev.date` | ms (midnight of day 1) | base of every day (`dayTs`) | model.js:91 |
| `ev.days` | 1–7 | number of days; `slotsOf` loops `d < ev.days`; after-hours tail on the last day | 223-236 |
| `ev.dayCfg[d]` | `{start:'HH:MM', end:'HH:MM', courts:1–20, byCourt?, pauses?}` | per-day hours and courts (see A2) | 206-236 |
| `ev.slot` | 10–120 min (default 30) | pool time-slot length = grid step of `slotsOf`; default length of a pool match; a match with no `dur` lasts `ev.slot` (`mLen`, 1233) | 224, 1233 |
| `ev.b3Min` | 0/absent or 15–180 | length of every best-of-3 playoff round unless the round has its own `rdur` (18.33) | 1239-1245 |
| `ev.poDay` | 0 or day index | 0 < poDay < days: playoffs of every category start no earlier than the opening of that day: `if (ev.poDay > 0 && ev.poDay < ev.days) t0 = Math.max(t0, dayOpen(ev.poDay))` | 1258 |
| `ev.minGames` | 0/absent, 2–6 | promised matches per team (18.42); `minOf` returns 0 below 3: `const g = +(d && d.minOwn) || +(ev && ev.minGames) || 0; return g >= 3 ? g : 0` | 31 |
| `ev.minWay` | `''` / `'po'` / `'pool'` | how the promise is kept; forced on categories whose own pools no longer fit (#14, 18.73): `if (ev && ev.minWay && div.plan && div.plan.length && !div.planAuto) div.minMode = ev.minWay` | 55 |
| `ev.netMode` | `''` / `'few'` / `'never'` | `netMode(ev)` (381). `few`: net change costs much more (NETW 25, netCh*150); `never`: each court keeps one net height (`netAllow`) | 378-402, 411, 1050-1056 |
| `ev.rules.maxPlay` | 1–6 (default 2) | max pool matches in a row for a team (hard, see D) | 445, 497, 557, 828, 889, 1013 |
| `ev.rules.maxBreak` | 1–6 (default 2) | **GAP**: only read by `urg()` (594) and the dead `poolPass` (326). Breaks are judged everywhere else against the constant `MAX_BREAK=2` / "gap >= 3" (722, 1087, 1103, tournament.js:30). No UI stepper for it (organizer.js:358-367 shows only maxPlay). | 594, 722 |
| `ev.rules.refCourts` | 1–3 (default 2) | `refCap(ev)`: how many courts one referee team may cover at once. **GAP**: the pool generators (`packPools` 457-466, `packTape` 617-626) give a referee one match per slot (`busyAt[x.s].add(pick)`); the cap is only used by `pairRefs` (992), `fillMissingRefs` (1395) and `fairness` (1416). | 992, 1395 |
| `ev.rules.refSet` | bool | the organizer set refCourts himself (refAdvice does not overwrite) — not read by schedule.js | organizer.js:736 |
| `ev.rules.refPair` | bool | 18.87 (JF/Rayan) « Each team takes 2 courts »: after pool times are final, two pool matches of the same category at the same time on neighbouring courts share one referee team (`pairRefs`) | 989-999, 1021 |
| `ev.rules.refOther` | bool | 18.67 `refWide`: a pool may play one more match at once (`poolCap` = floor(n/2) instead of floor((n-1)/2)); its referee then comes from another pool or category | 481, 554, model.js:56-59 |
| `ev.rules.refPreferBreak` | bool (default true) | « Give referee duty to teams with 2 breaks in a row ». **GAP**: only read by the dead `poolPass` (323): the toggle has no effect today. | 323 |
| `ev.rules.forfeitPts` | bool | standings only (not scheduler) | model.js:308 |
| `ev.started` | bool | after start: `placeFree` starts at now rounded up to 5 min (828); `absent3Plan` t0 (812); redo bar offers adjust instead of rebuild (`organizer.js:447`); `pinLen` pins `dur` on matches before a slot change (`actions.js:485`) | 828 |
| `ev.finished` | bool | `relayCard` hidden | 883 |
| `ev.divCourts` | `{divId:[courts]}` | written by `schedFrom` (1019), **read** by `placeBracket` as the category's own courts (`mine`, 1329) | 1019, 1329 |
| `ev.courtNet` | array per court: net class last used | written by `schedFrom` (1019) and `placePlayoffs` (1280); read by `placePlayoffs` as initial net of each court (1267) | 1019, 1267, 1280 |
| `ev.report.base`, `.pb` | numbers | seed reused by `rebuildPlayoffs` (1291), `probeStart` (1201), `probeWith` (tournament.js:73), pick (actions.js:400) | 1291 |

### A2. Days, courts, hours, pauses

- `dayCfg(ev,d).start/.end`: the day's window; `courts`: courts open that day (court index `>= courts` is closed:
  `if (i >= c.courts) return false` 209; `fit0` jumps to next day / Infinity 1337).
- `byCourt[i] = {start,end}` (advanced, "each court can have its own hours", 204): `courtWin` (206). `fitDayToCourts`
  (213) keeps `byCourt.length = courts` and sets `c.start` = earliest, `c.end` = latest court time (called by `syncDays`,
  model.js:92). A slot is offered on a court only when the whole slot fits its window:
  `av = c.byCourt ? all.filter(i => W[i][0] <= t && t + len <= W[i][1]) : all` (229).
- `pauses[] = {start,end,label}` (216-219): no match on any court during a pause; "play resumes exactly when the pause ends"
  (`if (pz){ t = pz.e; continue; }`, 228). `pauseHit(ev,t,len)` (221) used by placement and by the grid / move dialog
  (`grid.js:79`, `views.js:562`). `pauseText` (222) used by grid/views.
- After hours (schedule does not fit): `slotsOf` appends slots after the last slot of the last day, flagged `over:true`,
  until 400 slots in all, only on the courts that close the latest ("never a court that already closed", 231-235). Same
  rule for playoffs (`fit0`, 1340-1342) and for the grid (`courtOpen`, 210).
- Slot object: `{day, t, courts, avail:[court indices], over}` (230, 235). Every pool layout works on slot indices `s`.
- `courtOpen(ev,t,name)` (207) is the public test "is this court open at t for a slot length" (grid.js:53,81; views.js:563).

### A3. Teams (`S.teams[id]`)

- `notBefore: 'HH:MM'`: no match before (any day); `lateRefs`: no refereeing before either (266-271):
  `if (T0.notBefore && (!ref || T0.lateRefs) && hm(ts) < T0.notBefore) return true`.
- Category / pool start (day 1 only): `const st = divStartOf(T0); return !!(st && hm(ts) < st && dayIndex(evById(T0.ev), ts) === 0)`
  (271) — neither play nor referee before (`tooEarly(t, ts, true)` for refs).
- `d.teams` order = seeding (snake draw, brackets "1 vs 2", fixed sequences by seed number in the pool).

### A4. Category (`d` in `ev.divs`)

Only categories with `d.teams.length >= 2` are scheduled; the others get `d.pools = []` (1117-1118).

| Field | Values | Meaning / what to do | Code |
|---|---|---|---|
| `teams` | ids | seeding order; pools drawn from it | 46-70 |
| `pools[]` | `{id:'A', teams:[]}` | kept as drawn/moved while `poolsMatch(d)`, else redrawn by `makePools` before building | 72-73, 1119 |
| `manual` | bool | pools moved by hand (`movePoolTeam` sets true, actions.js:745); `makePools` resets it to false (64); `ownPools` treats it as the organizer's own | 64, 80 |
| `drawMode` | `'snake'` / `'random'` | random shuffle with `rng(Date.now() % 1e9)` before the snake | 63 |
| `poolCount` | 0 or n | number of pools when no plan; also disables the promise (`autoPlan` returns null when `d.poolCount > 0`) | 42, 60 |
| `poolSize` | default 4 | target pool size when no plan and no poolCount: `P = round(n / poolSize)`, clamped `[1, floor(n/2)]` | 60-61 |
| `gamesPer` | 0 = full | games per team when a pool has no plan row (`poolSpec`: `sp.games ?? d.gamesPer ?? 0`) | 142 |
| `plan[]` | rows, one per pool A, B… (see A5) | used only while `planOk(d)` (sizes add up to `teams.length`) and, per row, only while `plan.length === pools.length` (`planOf`, 106 — working-tree fix, Chris 13 Dec. « Test 1 VRS22 ») | 77, 106 |
| `planAuto` | bool | plan was computed from the promise; recomputed each `makePools` | 51-58 |
| `minOwn` | 2–6 | 18.46: category's own promise (`minOf`) | 30-31 |
| `minMode` | `'pool'` / `'po'` | 18.42: keep the promise with M pool games, or M−1 pool games + every team in a bracket (`coverAll`) | 25-45 |
| `advAll` | ≥2 | total teams in the main bracket (both playoff modes, 729) | 732-744 |
| `consAll` | 0 or ≥2 | total teams in the consolation; a consolation needs `consAll > 1` and ≥2 seeds (1259) | 737, 1259 |
| `advWant/advPut/consWant` | | `coverAll` / `uncoverAll` bookkeeping (6 then 12 teams gives 8 + 4, not 6 + 6; 18.49) | 32-41 |
| `poMode` | `'pool'` / `'overall'` | `'overall'`: seeds `#1…#n` from the overall ranking (740); qualifying quota per pool = 1 for sequences (`poolQ`, 159) | 159, 740 |
| `third` | bool | 3rd-place match `B` between the semifinal losers (main bracket only, only when both semis are real matches) | 767-769 |
| `fmt` | format key (`b3-25-15`, `f2-21`…) | pool format; written on every pool match (`poolFmt`, 100) | 100, 1008 |
| `mlen` | 5–240 | category's pool match length (`catLen` 86); `poolLen` scales it by the pool format's points (18.36) | 84-87 |
| `rfmt{early,qf,sf,f,cons}` | format keys | per-round playoff format; a round with none plays the final's (`rFmt`, 725-727) | 725-727 |
| `rdur{k}` | 5–240 | length typed for a playoff round (18.33) | 1245 |
| `startAt` | `'HH:MM'` or `''` | day 1 only: the category neither plays nor referees before (272); also "a division that starts later picks first: it takes the courts that open later" (417) | 272-276, 409, 417 |
| `prefCourts` | 0-based court indices | 18.27/18.35 preferred courts: pools and playoffs there first; strict when they are enough for its pool matches (`j.fits`, 529-531); playoffs treat them as home (1263); counted as `prefOver` (30/match) and shown by `prefOut` | 482-495, 528-534, 609, 1040, 1263 |
| `prefTxt` | text | UI only (parsed by `parseCourts`, actions.js:618) | 483 |
| `net` | one of `NETS` (`2.43…2.00`) | 18.59: net height for scheduling only; default `netAuto` (Men/Open 2.43, mixed 6x6 2.35 (18.89), else 2.24); `netOf` gives `'H'`/`'L'` for the two usual heights | 371-377 |
| `gender`, `type` | | only through `netAuto` | 375 |
| `max` | | only through `ownPools` (`d.teams.length || d.max`) and the capacity card | 80 |
| `cons`, `adv`, `consAdv`, `split`, `tb`, `srules` | | **not read by the generator** (`d.cons` legacy; `adv/consAdv` only by `migratePo`, model.js:249) | — |

### A5. Plan row `d.plan[i]` (pool `LET[i]`)

`{ size, cross, games, seq, swiss, rounds, fmt, len, startAt }` (75-76, actions.js:350-352, 550-558):

- `size`: teams in the pool. The snake fills pools up to their size, skipping full pools (65-67).
- `cross: true`: the two halves play each other (seeds 1·4·5·8 vs 2·3·6·7: `halves`, 143); `games` = rounds of that.
  Crossed 7/8/9 (and 6 with 4 games) use Chris's 4-game sequence (161-163).
- `games`: 0 = everyone (or the whole other half); k = each team plays k (circle method, `poolPairs` 182-203; odd pool ×
  odd k: one team plays k−1, 201; `specFor` refuses it, 17).
- `seq`: custom order, list of `[seedA, seedB]` by seed number in the pool; used as is (`poolMatches`, 179) and played
  strictly in order (`poolOrd` true, 181; `j.ord` kept for custom seq, 515). Reset to null when sizes/games change
  (actions.js:351,558) or a team is absent (964).
- `swiss: true`, `rounds` (default 4, capped at n−1, `swissRounds` 108): Swiss pool (see B3).
- `fmt`: the pool's own format (`poolFmt`); `len`: its own match length 5–240 (`poolLen` 87, a stepper 18.60).
- `startAt`: the pool starts later than its category (18.24, Chris 1 Dec.); the later of the two applies (`poolStartHM` 275).

### A6. Pool formation (`makePools`, `autoPlan`, `planIdeas`, `specFor`)

- `specFor(s,G)` (17): pool of s teams where everyone plays G games: s−1 = G → full round robin; s = 2G → crossed;
  odd s × odd G → refused (except s−1 = G+1 is accepted as full); else `{games:G}`.
- `planIdeas(n,G)` (18-24): one or two pool sizes (4–9, 18.27 Chris 8 Dec. « never propose 1 pool of 10 »), at most 8
  pools, ranked by `#pools*10 + 3*(non-full pools) + |avg size − (G+1)|`, top 6. Used by organizer chips
  (`organizer.js:292-294`).
- `autoPlan(ev,d,n)` (42-45): only when a promise exists and `poolCount` is 0; tries `minMode` first then the other way;
  `'po'` uses G = M−1 and `coverAll` (every team in a bracket), `'pool'` uses G = M and `uncoverAll`.
- `makePools(div)` (46-70): with < 2 teams `pools = []`. Recomputes the automatic plan when there is no plan, the plan is
  automatic, or a promise exists and the plan no longer fits (18.48 Muse). Snake into plan sizes, else into `P` pools.
  Callers: actions.js:210,211,309,353,481,501,502,804; organizer.js:145,282,588; schedule 1119.
- `poolsMatch(d)` (72): pools non-empty, hold exactly `d.teams`, and match the plan sizes when the plan is valid.

### A7. Things that are NOT inputs today but O1 needs

- A new rule (O1 option), e.g. `ev.rules.keepCourts` (name to choose), "teams not changing courts first". Nothing reads
  it today; `settingsOf` copies `ev.rules` whole (tournament.js:20) so a new rules key is carried by copies/templates.

---------------------------------------------------------------------------------------------------------------------

## B. Outputs

### B1. Match object (created by `mkMatch`, 14)

Defaults: `{ id:'m'+uid(), sets:[], status:'scheduled', log:[], live:null, ref:null, refSpec:null }`.

| Field | Set by | Meaning |
|---|---|---|
| `ev, div` | all | owner event / category id |
| `stage` | `'pool'` / `'main'` / `'cons'` | phase (1008, 766) |
| `pool` | pool matches | pool letter (1008) |
| `home, away` | pool: team ids; Swiss r>1: null until paired; playoffs: null until `syncBrackets` resolves `hs/as` | |
| `hs, as` | playoffs and Swiss | seat tokens: `'@m{r}.{k}'` k-th best of rank r in the main bracket quota, `'@c{r}.{k}'` consolation (743); `'#k'` overall rank (740); `'A3'` 3rd of pool A (bracket tokens / referees, 1300); `'W:id'`/`'L:id'` winner/loser of a match (766, 769); `'SW{r}'` Swiss round to pair (1016) |
| `court` | `'Court N'` | (1008, 1385) |
| `start` | ms | (1008, 1385) |
| `dur` | minutes | pool: set only when the pool's length ≠ `ev.slot` (93); playoffs: always `roundMin(d, rKey(stage,label))` (1261); `absent3Plan`, `adjustPlan` also set it |
| `slot` | index in `slotsOf(ev)` | pools (1008); playoffs `findIndex(x => x.t === m.start)` (may be −1, 1284). Not read elsewhere (kept for compatibility) |
| `fmt` | format key | pool: `poolFmt`; playoffs: `fmtForRound` (727); `applyFormats` rewrites unplayed matches (1440) |
| `round` | int | pool: order of the match in its pool by start time (1010); Swiss: the round; playoffs: bracket round (766) |
| `swiss` | round number | Swiss pool matches (1016) |
| `label` | `'R16-3'`, `'QF2'`, `'SF1'`, `'F'`, `'B'` | playoffs (765-769); numbers re-assigned in start-time order, then court (1281-1283) |
| `ref` | team id or null | pool referee (generator); playoffs resolved from `refSpec` by `syncBrackets` (model.js:398) or set by `fillMissingRefs` |
| `refSpec` | seat token or null | playoff referee seat (1312); `fillMissingRefs` may set `'L:id'` (1409) |
| `refCoi` | bool | the referee is the next opponent of this match's winner (conflict of interest, 1312); flagged by `fairness` (1437) |
| `refDouble` | bool | `fillMissingRefs`: covered by a team already refereeing another court at that time (1407; read by `absentTeam` 986) |
| `refManual` | bool | set by the organizer's referee picker (actions.js:573); `refBracketFixed` sets false (1319) |
| `forfeit`, `sets`, `status`, `live`, `log` | scoring; `absentTeam` uses `doForfeit` (961) and `log.push` (940, 949) |

Invariants every caller and the regression harness assume (`tests/regression.py:28-31`): no two matches overlap on a
court (`courtClash 0`), no team plays/referees two overlapping matches (`teamClash 0`), every pool match has a `ref`
(`poolNoRef 0` in the fixtures), every expected match exists (`matches` count).

### B2. Event and category fields written

- `buildEvent0` end (1191-1192): `ev.schedSig = sig(ev)`, `ev.schedStale = false`, `ev.poStale = false`,
  `ev.builtAt = Date.now()` (used by `findDelays` to detect a newer build, 1216-1219), and `ev.report`:
  `{ viol: poolBreaks, over:false, base, pb, picked, me:{end, changes, teams3, noRef, prefOver}, alts:[{kind, sig, m,
  rec}], slot, layout:'tape'|'pools', pri:[divIds], parts:{endRow, changes, netCh, netOut, breaks, noRef, outRef,
  prefOver, idle, seqInv, bigEarly, minor, overRows}, opt }`. Readers: `choicesCard` (me, alts, picked, pri, delays,
  delayState, undo; organizer.js:371-397), `netCard`/`pSchedule` (`parts.netOut`, organizer.js:422,469),
  `delayTries` (`r.over`, 1205), actions.js:395-400 (`base`, `alts[i].sig`), `rebuildPlayoffs` (`pb`).
  `buildEvent` then clears `report.delays/delayState` (1112); `findDelays` fills them; actions.js:396 adds `report.undo`.
- `schedFrom` (1019): `ev.divCourts`, `ev.courtNet`; `placePlayoffs` (1280): `ev.courtNet`.
- `rebuildPlayoffs` (1292-1293): `poStale=false`, `schedSig=sig(ev)`, `report.over = !!overHours(ev)`.
- `relayApply` (882): `d.pools`, `d.plan`, `schedStale=false`, `poStale=false`. `adjustApply` (920-924): `schedStale=false`.
  `absentTeam` (984): `schedSig`, `schedStale` = bracket could not be redrawn.
- `makePools`: `d.pools`, `d.manual=false`, `d.plan/planAuto`, `d.minMode` (55), `advAll/consAll/adv*` via `coverAll`.
  `syncPlan(d)` (796): plan rows resized to the pools after a manual move (actions.js:745) or an absence (966).
- `absent3Plan(apply)`: plan row `fmt`, `len` through `ensurePlan(d2,false)` (818).

### B3. Swiss pools

`schedFrom` reserves every round: round 1 paired by seed (`swissFirst`: 1 vs n/2+1 …, 109), later rounds with
`hs = as = 'SW'+r`; round r+1 always after round r; a pause slot after `maxPlay` rounds in a row (1012-1018);
`retimePools` keeps round order with longer matches (97-99). `syncSwiss()` (127-141, called on every render,
views.js:619) pairs round r once rounds < r are all played (`swissPair`: same record, never twice the same opponent, a
bye for an odd count), clears referees, notifies teams if started, then `fillMissingRefs`. Swiss pools get no pool
referee from the generator (`isSwiss` pools are excluded from `packPools`/`packTape`), and `fillMissingRefs` skips
unpaired ones (1392).

### B4. Warnings / measures computed for the UI

| Function | Where | What |
|---|---|---|
| `overHours(ev)` | tournament.js:61 | matches ending after their day's `end` (or after the last day); `{n, close, lastEnd, ids}`; grid red, banner, fit levers |
| `courtChanges(ev)` | 1097 | per day+court, each change of category between consecutive matches (`choicesCard`) |
| `prefOut(ev)` | 493 | matches (all stages) of a category outside its preferred courts |
| `prefClash(ev)` | 490 | two categories asking for the same courts (`catSched`) |
| `netOut(ev,list,courtOf)` | 402 | 'never' mode: matches on a court of another net (report.parts.netOut) |
| `netShort(ev)` | 400 | 'never' asked but more net heights than courts |
| `netAllow(ev)` | 383-398 | 'never': per category the set of courts of its net (also used by grid.js:75 to refuse a move) |
| `breakRuns(ev)` | tournament.js:30 | teams with ≥3 slots without playing between two pool matches (refereeing counts as a break) |
| `fairness(ev)` | 1415-1439 | `play` (> maxPlay in a row, pool only), `refcap` (refs more than refCap at one time), `refplay` (refs while playing), `break` (breakRuns), `refcoi` (grid.js:107, organizer.js:474) |
| `guarantee(d)` | 783-795 | lowest number of matches a team is sure to play (pool games + 1 if every rank lands in a bracket of ≥2); capacity card, probeWith, organizer.js:291 |
| `poShortage(ev)` | tournament.js:47 | first playoff round not starting together; suggests sending one team less (`offerCut`) |
| `refMissing(ev,cap)` | organizer.js:724 | simulated build with refCourts 1 and 2: matches without referee |
| `report.me`, `alts` | 1180-1187 | the kept schedule's compromises and the best alternative per compromise |

---------------------------------------------------------------------------------------------------------------------

## C. Public API (everything used outside schedule.js)

Call sites from `grep -w` over the other js files. "Relies on" = what the caller assumes.

### C1. Building

- **`buildEvent(ev, seedNum?, pick?)`** (1105-1113). Callers: `startEv` (actions.js:48), fit apply (actions.js:319), build
  button (388, 389), delayDiv/undoDelay with `r.base` (395), pickSched with `(ev.report.base, al.sig)` (400), preferred
  courts « Regenerate now » (620), demo data (model.js:157,179,183), `schedPreview` on a deep copy (organizer.js:459),
  `refMissing` with seed 3 (organizer.js:730), regression (tests/regression.py:55,129,155).
  Relies on: calls `syncDays(ev)`; replaces **all** matches of `ev` (played ones too — the build button warns
  « Rebuilding deletes the scores already entered », actions.js:393); sets `schedSig/schedStale/poStale/builtAt/report`;
  `pick` = a `sig` from `report.alts` rebuilds the same search and keeps that option (`report.picked`); after the build,
  each category with longer pool matches is re-placed alone with `relayPlan` and kept if it ends sooner (18.39,
  1108-1111); clears `report.delays`. Must be deterministic for a given (`ev`, seed).
- **`buildEvent0(ev, seedNum, DBG, pick, lite)`** (1115). Callers: `capProbe` (organizer.js:589) and `probeWith`
  (tournament.js:73) with `lite=true`, `probeStart` (1201), `relayPlan` (869). Relies on: no `syncDays` (callers do it),
  no relay step, caller manages `TE_MEMO`; the result is read from `S.matches` and `ev.report.me` (probeStart);
  callers then restore `S.matches` and the `ev` fields `report, divCourts, courtNet, schedSig, schedStale, poStale,
  builtAt` (tournament.js:72, 1199) — **a rewrite must not write other event fields during a build, or the probes leak
  state**. Must not throw on odd data (callers catch, but a throw = "this option does not work").
- **`TE_MEMO`** (global, see 0).
- **`rebuildPlayoffs(ev)`** (1287-1294). Callers: `startEv` when only `poStale` (actions.js:48), `offerCut` (815),
  `doBuildPo` (819). Relies on: pool matches never move; removes and recreates every non-pool match (refuses earlier in
  `doBuildPo` if a playoff is played); same seed `report.pb`.
- **`fillMissingRefs(ev)`** (1389-1412). Callers: fillRefs button (actions.js:402, returns count for the toast),
  `applyPlace` after a move (grid.js:118), `syncBrackets` refill (model.js:402), load of a started event
  (tournament.js:162), `syncSwiss`, `absent3Plan`, `relayApply`, `adjustApply`, `absentTeam`. Relies on: returns the
  number of referees assigned; calls `syncBrackets` before and after; never picks a team that plays at that time, may
  play the match (`maybeIn`), is too early, or is at `refCap`.
- **`syncSwiss()`** (127): every render (views.js:619).
- **`applyFormats(ev, d)`** (1440): format changes (actions.js:209,318,509,518,557; views.js:620). Rewrites `fmt` of
  unplayed matches of the category (pool by `poolFmt`, playoffs by `fmtForRound`); does not move matches.

### C2. Partial rebuilds and after-start tools

- **`relayPlan(ev, d)`** (864-879) / **`relayApply(ev, d)`** (880-882): « Redo the schedule of this category only »
  (18.39, Chris) — actions.js:223 (preview modal reads `anyPlayed, n, frozen, poolEnd, poolEndWas, end, endWas, closeT,
  moved, placed[]`), actions.js:231 (apply, then notify), buildEvent relay step, regression `redoCategory`
  (`othersUntouched`). Contract: every other match does not move; nothing played → rebuild the category alone on a scratch
  copy (`sc.id = ev.id+'rl'`, lite) then `placeFree` it into free court time; something played → the unplayed matches
  keep their teams and are placed again from now on.
- **`relayCard(ev, d)`** (883): HTML card on the category page (organizer.js:408).
- **`adjustPlan(ev)`** (888-916) / **`adjustApply(ev, p)`** (918-924): Rayan 10 Dec. « si le tournoi a déjà commencé, il
  faut modifier le moins possible ». actions.js:234 (preview: `n, moved, end, endWas, closeT`; `null` → "nothing to place
  again"), actions.js:242 (apply; `p.divs` = categories to notify), redo bar (organizer.js:447: shown when started and
  `sig` unchanged). See E1.
- **`absentTeam(ev, div, X)`** (925-988): « will not be there » → actions.js:432 (reads `changes[{m,P,how,cancel,moved,
  lost,forfeit}]`, `bracket:'kept'|'redrawn'|'stale'`, `refsMoved`, `noRef`, `doubled`, `moved`). See E2.
- **`absent3Plan(ev, div, X, apply)`** (801-821): 18.37 Chris, pool in 3 sets after an absence; actions.js:419 (trial),
  423 (preview: `letter, n, nWas, key, L, placed, end, endWas`), 428 (apply, `teams`). Trial must leave no trace.
- **`placeFree(ev, d, list, frozen, o)`** (825-857): internal, the one placer behind relay / absent3 / adjust.

### C3. Pools, plans, promise

`makePools`, `poolsMatch`, `planOk`, `ownPools`, `minOf`, `coverAll`, `planIdeas`, `specFor`, `syncPlan`, `poolMatches`
(actions.js:351,550,789 — the visible sequence list; organizer.js:588 dry capacity), `poolSpec` (organizer), `halves`
(organizer.js:298), `swissRounds` (organizer), `guarantee`, `poQuotas` (views.js:225, organizer.js:494), `tierRank`
(model.js:375, resolving `@` seeds), `scaleLen`, `catLen`, `roundMin`, `rKey`, `rFmt`, `b3Shown`, `isB3`, `NETS`,
`netAuto`, `netH`, `netMode`, `evCourts`, `fmtCourts`, `parseCourts`, `prefClash`, `prefOut`, `courtChanges`, `netOut`,
`netShort`, `netAllow`. **`poolMatches(d,p)` is shown to the organizer as the pool's order** (seq editor starts from it,
actions.js:351): if O3 re-orders pools, the displayed sequence and the schedule must agree (see G).

### C4. Time helpers used by grid / views

`mLen`, `mEnd`, `overlap` (everywhere), `slotsOf` (grid.js:29 draws empty cells from it), `courtOpen`, `pausesOn`,
`pauseHit`, `pauseText`, `tooEarly` (grid.js:155, views.js:561: soft warning on a manual move), `fitDayToCourts`
(model.js:92), `fairness` (grid.js:107-109 diff before/after a move, organizer.js:474).

### C5. Trials that call the generator many times

- `capProbe(mk, counts, dry, mode)` (organizer.js:580-599): scratch event with placeholder teams `cap…` in `S.teams`,
  `TE_MEMO` set, `buildEvent0(…, lite)`; reads `end, over, n, idle, gu (guarantee), pools, per (min/max pool games),
  cells, holes, noRef, ro`. `dry`: only `makePools` + `poolMatches` counts. Called dozens of times per capacity refresh
  (organizer.js:626-640) → the lite path must stay fast.
- `schedPreview(ev)` (organizer.js:457): full `buildEvent` on a JSON copy swapped into `S.events`; reads matches, noRef.
- `probeWith` / `fitLevers` (tournament.js:71-104): lite build per lever; reads `overHours`, `guarantee`, `minOf`.
- `probeStart` / `delayTries` / `findDelays` (1194-1230): « start a category later » search (Chris, ≤ 2h30, noon at most,
  18.24/18.25); reads `report.me`; `delayRun` global shown by organizer.js:395.
- `refMissing` (organizer.js:724).

---------------------------------------------------------------------------------------------------------------------

## D. Constraints and objectives as implemented

### D1. Pipeline (buildEvent0, 1115-1193)

1. Remove the event's matches; categories with ≥ 2 teams; redraw pools that no longer match (1116-1119).
2. `slotsOf(ev)`; seed `base`.
3. Candidate pool layouts:
   - `packPools` × 8 (lite 2) (1123): Chris's layout, each pool its own block of `floor(n/3)` courts side by side
     (one extra court only if the pool would end after the target), referees from the pool (406-472).
   - `packTape` for every option of `tapeOptions` (1127): "Column" layout (18.0, Chris 4 Dec.): target height T, courts
     filled category after category in a snake; plus blocks (`rect`), no columns, `share` 1/2 (18.4), priority variants
     `pri` (18.23) (496-703). Skipped entirely when `netAllow(ev)` (never mode) — only `packPools` then.
   - The same `tapeOptions` with an automatic split of courts per category (`autoSplit`, 18.58 Rayan) (1128-1135).
   - `pickOrders`: more category orders (all permutations ≤ 4 categories, else 30 fixed shuffles), the 4 best by `qOf`.
4. Drop layouts that leave a pool match out (1143); `pri` layouts ranked apart (1145); dedupe identical layouts (1147).
5. `qOf` quick rank (1137-1141) with `poEstimate` (playoff rounds one after the other on free courts, 1060-1072).
6. `polish` the 10 best tapes (lite 4) (1152): swaps inside a category to shorten long waits (1076-1092).
7. `tryFull` the 14 best (lite 4) + `pri` ones (1158-1161): referees (`r.refs()`), `schedFrom` (pool matches, Swiss,
   `retimePools`, `pairRefs`, `placePlayoffs`), `schedScore`.
8. 18.24 soft-sequence variants of the 14 best (1162-1164); the court-per-pool layout's 3 best draws (1166).
9. Not lite: re-draws of the 3–5 best full schedules (other referee draws, other playoff seeds `base + j*101`) and
   16 (big: 8) extra `packPools` draws (1168-1179).
10. Keep the lowest `schedScore`, or the `pick` option; compute `alts` (1180-1187); write matches and report.
11. `buildEvent` only: relay categories with longer pool matches (1110-1111).

### D2. Hard constraints (as implemented; where a rewrite must keep them hard)

| # | Constraint | Where enforced | Notes |
|---|---|---|---|
| H1 | A team is in at most one match at a time (playing) | pools: `busyAt`/`here` (443, 562); Swiss rounds; playoffs: seat tokens `ready/busy` (1353); `placeFree` `hitT` (833); `adjustPlan` `busy` (904) | regression `teamClash` |
| H2 | A court holds one match at a time | `owner/taken` (499, 575), `free[c]` (1356-1358), `placed.some(y.s===s&&y.c===c)` (440), `hitC` (832) | regression `courtClash`; `retimePools` pushes later matches down (91-99) |
| H3 | A referee does not play at the same time | pool refs `busyAt[x.s].has(t)` (458, 621); `fillMissingRefs` `busyT` (1396); `syncBrackets` drops a ref who turns out to play (model.js:400); playoff tokens `v.busy > st` (1309) and `K.skip` (1319) | `refBad` counts it as no referee (model.js:302) |
| H4 | A referee covers at most `refCap` courts at once | `fillMissingRefs` (1395-1400), `pairRefs` (997); generator itself uses 1 | **GAP** (A1) |
| H5 | At most `maxPlay` pool matches in a row (same day; refereeing does not count as playing) | `packPools` (444-445), `packTape.tired` (557-559), `polish` cost 1000 (1087), `placeFree.row` (834, 846), `adjustPlan.row` (898, 906), Swiss `inRow` (1013) | "a pool rule: playoff rounds may follow each other" (1418, organizer hint 397) |
| H6 | No match overlaps a pause | `slotsOf` (228), `retimePools` (98), `placeFree` (845), `fit0` (1343), `adjustPlan` (903) | resume exactly at the pause end |
| H7 | Court opening hours (per day, per court) | `slotsOf` avail (229), `fit0` (1336-1344), `placeFree` court list (842, but **GAP**: it checks `num <= cfg.courts` only, not `byCourt` windows nor day end) | after-hours tail only on latest-closing courts |
| H8 | `notBefore` / `lateRefs`; category and pool `startAt` (day 1) | `tooEarly` everywhere in pools and refs; `startSlot` (409, 500); `adjustPlan` `from` (900, 906) | playoffs ignore `notBefore` (bracket seats unknown) |
| H9 | Playoffs after the category's last pool match, on or after `poDay` | `t0` (1257-1258); `placeFree` `poolEnd` (837-840); `adjustPlan` (908); grid move check (grid.js:94-96) | |
| H10 | A bracket match starts after its feeder matches end; strict mode: a round starts when the round before is over | tokens `ready` (1314, 1353); `stEnd` (1353) | non-strict whole kept only if it places more, fewer without referee, or ends a slot sooner (1382-1383) |
| H11 | Every pool match is placed ("Chris: no match forgotten") | `cands` filter (1142-1143), spill to any court (439-440, 450), `placeFree` "never left out" (853) | |
| H12 | 'never' net mode: each category on its net's courts | `netAllow` blocks (421-427, 498, 842, 1366); a breach weighs 3000 (`netOut`) | "never a match left out: on another net's court if its own are closed" (450) |
| H13 | Fixed sequence of a pool is played in order | `j.ord` (564), packPools `ord` (442), `tail` (293) | see O3 |
| H14 | A Swiss round after the previous one | 1013-1018, 97, 841 | |

### D3. Soft objectives and weights (lower is better)

**`schedScore`** (1032-1057), the final ranking of complete schedules:
```
score = netOut*3000 + (few ? netCh*150 : 0) + endRow*100 + changes*CHG(190) + breaks*45 + noRef*500
      + prefOver*30 + minor + divEnd*8 + overRows*1000 + min(80, seqInv*0.5 + bigEarly*10)
minor = min(80, (few ? 0 : netCh*10) + idle*5 + outRef*3 + refSpread*2 + max(0, wait-1)*10)
```
- `endRow`: rows (slot lengths) from the start of the last day to the end of the last match, + 1000/day (1033-1034).
- `divEnd`: sum over categories of their end row (1035).
- `changes`: category changes between consecutive matches on a court, per day (1036-1038). `netCh`: net-height changes.
- `breaks` = `poolBreaks` (721): each round beyond 2 idle rounds between two pool matches (refereeing counts as idle).
- `noRef`: **pool** matches without referee only (1041) — playoff referees are not in this score.
- `outRef`: pool referee not from the pool ("Chris: the referee comes from the pool", 1042).
- `prefOver`: matches (pools and playoffs) outside the category's preferred courts.
- `idle` (`idleCourts`, 718): court-slots left empty on day 1 before a court's first match while a category started
  (17.8 Chris « use every court in the morning »).
- `overRows`: slot lengths past the real closing time of the last day (18.4 Muse, 18.23) → 1100 a row with endRow.
- `seqInv`/`bigEarly`: 18.24 pairs played against Chris's sequence / "big" end-of-pool matches played early.
- `refSpread` (723): max − min duties + 20 per pool match without referee.

**`qOf`** (1141), the quick ranking of pool layouts (with `poEstimate` for playoffs):
`netOut*3000 + max(0, estEnd − firstOverSlot)*1000 + estEnd*100 + sum(estDivEnds)*8 + ch*CHG + breaks*45 + (refShort or
noRef)*500 + min(80, idle*5 + (wait−1)*10)`.

**`packPools` court block cost** (433): `idle*0.1 + s0 + ceil(M/k)*(ord && k>k0 ? 1.34 : 1) + (k−k0)*1.5 + netCh*NETW + divCh*0.2 + near*0.05`,
`NETW = few ? 25 : 2.5` (411).

**`packTape`** choice key per free cell (611): `[cls + (inPref ? 0 : 1.5), share/remaining rounds/urgency, distance]`,
`cls` 0 same category owner, 1 free, 2 other category (refused with `fill:'div'` before T).

**Pool referee pick** (packPools 458-466, packTape 621-625): pool team base 50, category 0, anyone −40; `−6×duties`;
+4 played the slot before, +3 plays the slot after (stays at its court); −5 refereed the slot before; −8 outside its own
first–last match span; `R()*2`. Then `evenRefs` (343-370, 18.23 Chris 7 Dec.: duties move from the teams that referee
most to the least, pool then category, along chains).

**`polish`** (1076-1092): swaps inside a category; cost 500 per round with fewer free teams of the category than its
matches (referees), 1000 per maxPlay breach, `20×(g−2)²` per gap ≥ 3; big matches stay at the end; sequence window kept.

**Playoffs** (`placePlayoffs` 1250-1286, `placeBracket` 1327-1387):
- Category courts rank (1332): 0 home (`prefCourts` + courts where it ends its pools and no other category asked),
  or `mine` (`ev.divCourts`); 1 free with same net; 2 asked by another category or another net (not few); 3 claimed by a
  category whose playoffs come later, or another net in few mode.
- `PEN = [0, p1, p1 + 30 min, max(2·slot, len0 + slot)]`, `p1 = min(slot, len0) − 1 min` (1364): another court only if
  it saves a whole wave; another net 30 min more; a court another category still needs 2 slots.
- `NOREF = len0 + slotLen` per match without referee seat (1360): "a match without a referee: rather one wave later with one".
- Past closing: `+ 4·slot + overrun` (1359, 18.4 Muse "never past closing time to keep a category on its courts").
- One more court only when the round ends sooner by > 30 s (1370); a wave starts together if it costs ≤ 10 min (18.27, 1372-1378).
- Orders tried: by pool end, list order, reverse × hold / not hold later categories' courts (working-tree fix, Chris 13 Dec.);
  lexicographic score `[unplaced, noRefSeat, maxEnd, sumEnds, matchesOffHome]` (1272).
- Seat referee (`pickBracketRef` 1307-1315): −80 if it is the next opponent (refCoi), +30 a loser `L:`, +50 a bye seed in
  round 1, −45 a team that still plays in this round, −10 per duty, `R()*2`. Candidates: pool ranks that are out,
  `@` seeds, `#k` (overall), `W:`/`L:` of finished matches — **all of the same category**.

**Alternatives and start-later**: `alts` per compromise (`end, teams3, changes, noRef, prefOver`) among schedules that
end ≤ 2 slots later and not after closing (1184-1186). `findDelays` gain (1217):
`(end diff)/slot*100 + Δchanges*CHG + Δteams3*60 + ΔnoRef*500 + ΔprefOver*30 − k*10`, kept if ≥ 50 and not worse on end,
noRef, prefOver (1218).

**Relay after build** (1111): a category with longer pool matches is re-placed alone; kept if it ends > 1 min sooner and
its pools do not end later.

### D4. Requirements recorded in the code (R1..Rn)

Flag: ✔ consistent with O1–O4; **✖ CONFLICT** with an owner decision; **? decide** = needs a choice in the rewrite.

| R | Requirement | Source | Status |
|---|---|---|---|
| R1 | Pools: snake seeding into the requested number of pools or by target size | 6, 65-69 | ✔ |
| R2 | Referee duty is not a break: refs inside long gaps break them up (header) — but "Chris: refereeing counts as a break" | 9-10 vs 245, 1101, 1430, tournament.js:28 | ✔ current rule = **refereeing counts as a break** (header comment is outdated) |
| R3 | One referee team covers at most the organizer's 1, 2 or 3 courts per slot, never while playing | 9-10 | ? GAP H4 |
| R4 | Playoffs: main + consolation brackets, byes when not a power of 2, a referee seat per match (eliminated team or one waiting for its next match) | 12-13, 757-775, 1295-1315 | **✖ O2**: seats stay in the category; O2 allows another category, then no referee |
| R5 | 18.27 Chris 8 Dec.: never propose a pool larger than 9 (« 2 pools of 5, not 1 of 10 ») | 19-20 | ✔ |
| R6 | 18.42 Rayan: every team gets the promised matches (`ev.minGames`, 4 on new tournaments); `pool` = M pool games, `po` = M−1 + every team in a bracket; the capacity card and the real schedule go through the same code ("what was announced is what gets played") | 25-31, 42-45 | ✔ (pool count must keep the promise) |
| R7 | 18.46 Rayan: per-category promise `d.minOwn` | 30 | ✔ |
| R8 | Every team in a bracket keeps the main size the organizer wants (8 by default); a team alone in the consolation joins the main bracket; wishes kept apart from what was written (6 then 12 teams: 8 + 4) | 32-38 | ✔ |
| R9 | 18.49: when the promise is kept in pools or turned off, brackets go back to what the organizer had | 39-41 | ✔ |
| R10 | 18.48 Muse: pools chosen for another number of teams are worked out again the way chosen (`minMode`) | 48-51 | ✔ |
| R11 | #14 Duo 18.73: own pools of a category that no longer fit fall back to the Capacity way (`ev.minWay`) | 52-55 | ✔ |
| R12 | Pools kept as drawn/moved while they hold exactly the teams (and the plan sizes) | 71-73 | ✔ |
| R13 | `ownPools`: pools moved by hand or picked on the category page are not changed by the tournament-wide promise | 78-80 | ✔ |
| R14 | 18.36: pool match length = typed pool length, else the category's length scaled by the pool format's points | 81-87 | ✔ |
| R15 | Longer pool matches keep their court and order and start when court and the three teams are free; shorter ones keep their grid time | 88-99 | ? a rewrite placing real durations directly may drop the grid + retime step, but must keep "nothing overlaps, pauses respected" |
| R16 | Chris 13 Dec. « Test 1 VRS22 »: a plan row describes its pool only while the plan holds exactly the teams (working-tree fix) | 103-106 | ✔ keep |
| R17 | Swiss: same number of rounds for everyone, round 1 by seeds, then by record, never the same opponent twice; rounds reserved and paired once the previous one is played | 101-102, 109-141 | ✔ |
| R18 | Default full round-robin order: the deciding match last. q = 1 (or overall ranking): 1 vs 2 last (USA Volleyball / MyTeamClick); q ≥ 2: 1 vs 2 second to last and q vs q+1 last (Chris: 2 vs 3 last in a pool of 4) | 147-150, 166-177 | ✔ O3 keeps "same last round" |
| R19 | Pools of 4 and 5 use fixed orders (`SEQ_DEF`); pool of 5 on one court: no team waits 3 slots in a row, 1 vs 2 last (Chris's own grid) | 150-153 | **✖ O3** (may be re-optimised; keep last round) |
| R20 | Chris (VRS) standard 4-game orders for pools of 6, 7, 9 and crossed 8; crossed 7/9 use them, crossed 6 with 4 games can | 154-164 | **✖ O3** same |
| R21 | Pulling the big matches to the end must not create two in a row: greedy rebuild | 171-177 | ✔ |
| R22 | Circle method: everyone once per round; within a round avoid two in a row across rounds; 1 vs 2 is one of the k games | 184-198 | ✔ |
| R23 | Each court can have its own hours; after hours only the courts that close last keep going, never a court that already closed | 204-212, 231-235, 1341 | ✔ H7 |
| R24 | Pauses: no match on any court; play resumes exactly at the pause end | 216-230 | ✔ H6 |
| R25 | `notBefore`; `lateRefs` also blocks refereeing | 266-271 | ✔ H8 |
| R26 | Chris: a small category can start later on day 1 — no match and no refereeing before | 272 | ✔ |
| R27 | 18.24 Chris 1 Dec.: a pool can start later than its category; the later time applies | 274-275 | ✔ |
| R28 | 18.23 Chris 7 Dec.: avoid teams refereeing 3 while others referee 1; move duties to the least loaded, inside the pool then the category, chains allowed; prefer the team that plays just before/after (stays at its court) and has no other duty beside it | 343-370 | ✔ (O1 fairness, low priority) |
| R29 | Net heights: beach/grass women and mixed share the low net; indoor mixed plays on the men's net … 18.89 Rayan: mixed 6x6 at 2.35 m, mixed 2x2 at 2.24 m; 18.59 Rayan: `d.net` overrides; 'H'/'L' kept so earlier schedules stay the same | 371-377 | ✔ |
| R30 | 18.59 Rayan two choices: `few` = a court changes net as rarely as possible; `never` = one net height per court all day, blocks of courts sized by matches on the smallest day; `never` with more nets than courts is said on the page | 378-402 | ✔ |
| R31 | 18.59: net change cost NETW = 25 (few) else 2.5 slots in the pool block choice; `few`: netCh·150 in the score, else netCh·10 (minor) | 411, 1050, 1056 | **✖ O4**: with few off, 2.5 slots per change in `packPools` and rank-2 (+30 min) other-net courts in playoffs (1332) are far more than a tie-breaker |
| R32 | Chris's layout: each pool its own courts for the whole pool phase (play, rest and referee on the same court), pools of a category side by side, a court changes net as rarely as possible; a pool of n uses floor(n/3) courts | 403-405, 416 | ✔ as one candidate; ? O1 option "teams not changing courts" |
| R33 | A court that opens later is free later; a category that starts later picks first and takes the courts that open later | 407, 417 | ✔ |
| R34 | Never every team of a pool on court at once: one must stay free to referee (`poolCap` (n−1)/2); with `refOther` every team may play | 428, 478-481 | ✔ (O3 "referees from the pool") |
| R35 | With max 2 in a row a pool sustains about a third of its teams' worth of matches per round (`poolPace`) | 478-480 | ✔ (lower bound) |
| R36 | Preferred courts « 1-5 », « 1, 3, 7 », « 1 à 4 » parsing | 482-486 | ✔ |
| R37 | 18.0 Column layout (Chris 4 Dec.): target rounds T, columns in a snake, every court busy from round 1, pools end together, a court changes category only where a column splits; several orders/heights/directions tried | 473-477 | ? an implementation strategy, not a requirement |
| R38 | Chris's fixed orders strictly for pools of 3 and 4 and custom orders; 18.24 Chris 1–2 Dec. « fix the sequences », « keep the big match for the end »: the matches kept for the end are never played while another of the pool is still to come; a bigger pool with a sequence stays within a few matches of it; built both ways, the sequence kept unless it costs a later end, a category change or 3-break teams | 509-517, 563 | **✖ O3** (strict order of pools ≤ 4); "big match at the end" = same last round ✔. Comment says "3 and 4" but a pool of 3 has no fixed order in code |
| R39 | Pools of 7+ need two courts at once most rounds (`o.pair`) | 518-519 | ✔ strategy |
| R40 | 18.23 Chris 7 Dec.: a category with more quarter-finals than courts ends its pools earlier and plays its QFs in waves on its own courts; its last columns' bottom is kept for its playoffs (`pri`, `poPriority`) | 520-522, 692-716, 1322-1326 | ✔ (O1 "each category's finals as early as possible") |
| R41 | 18.27 Chris 8 Dec. « I put Masculin on 1-4 and it goes to other courts »: when the asked courts are enough for its pool matches, the category plays its pools there and nowhere else; they are set aside for it first | 529-534 | ? not in O1's list; currently 30/match off-pref (less than a round) — decide where preferred courts rank |
| R42 | Blocks (Chris's grid): each pool on its own courts side by side, as many as a third of its teams (5 → 1, 6–8 → 2) | 535-546 | ✔ strategy |
| R43 | All pools play together round by round; a cell its owner cannot use goes at once to another pool (same category first, then closest courts); after the planned height every court is free; a pool keeps to its category's courts when it can | 550-552 | ✔ |
| R44 | A pool does not start early only to wait for its own courts (long breaks) | 607 | ✔ |
| R45 | 18.4 `share`: each category its share of the courts, pools take turns, no court left empty while a pool waits; a team about to sit out a 3rd round plays first | 578-613 | ✔ |
| R46 | Pool referee: a free team of the pool, preferably one that just played or plays next (stays at its court), else the category, else anyone | 454, 615 | ✔ O3 |
| R47 | 18.58 Rayan « favorise TOUT LE TEMPS de garder les catégories sur les mêmes terrains »: automatic split of courts per category; CHG 190 (a mix kept only when it saves two rounds, never past closing) | 1028-1031, 1128-1131, 636-656 | **✖ O1**: finishing early now outranks court changes by default (190 > one round of 100 makes a category change cost almost 2 rounds). Becomes the behaviour of the new O1 option |
| R48 | No random draw in the category orders: the same tournament always gets the same schedule | 674-675 | ✔ (determinism) |
| R49 | 17.8 Chris « use every court in the morning »: morning idle courts counted | 717-720 | ✔ minor |
| R50 | Playoff round format: a round with no format of its own plays the final's (review of 18.63) | 725-727 | ✔ |
| R51 | "Best of each pool": the total is shared between pools in proportion to their size (largest remainders) | 729-737 | ✔ |
| R52 | Seeds of the same pool rank compared with each other (per-game averages) | 741-749 | ✔ |
| R53 | Optional 3rd place match between the semifinal losers | 767-769 | ✔ |
| R54 | Absent team (E2): every remaining team keeps its times; replacement order merge → same pool already there → referee of that time → cancel; 18.38: the same merge at the later time before lending a third team (5 vs 4 in a pool of 9); brackets redrawn in the same slots when nothing is played | 776-782, 925-988 | ✔ |
| R55 | 18.37 Chris: pool of 5 with an absent team → 3 matches of 3 sets in the same court time; only when nothing of the pool is played; nothing else moves; seen before accepting | 797-821 | ✔ |
| R56 | 18.41 Rayan: referees may come from other categories when the pool cannot | 819, 882, 1403 | ✔ pools |
| R57 | One placer (`placeFree`): earliest time a court and its teams are free; frozen matches never move; a frozen feeder/pool match of the category is waited for (18.81); a pool match waits up to one match length for a time a pool team can referee | 822-857 | **✖ O2 analogue for pools?** No — O2 is playoffs only; for playoffs `placeFree` does not wait for a referee ✔ |
| R58 | 18.39 Chris « change one category and freeze the others … see it before accepting » | 859-882 | ✔ |
| R59 | Rayan 10 Dec. « modifier le moins possible » once started (adjust) | 884-916 | ✔ E1 |
| R60 | Review 18.81: a plan seen by the organizer is recomputed when one of its matches started or was played since | 917-919 | ✔ |
| R61 | Played or under way matches keep their referee as they were | 921-923 | ✔ |
| R62 | JF 12 Dec. / Rayan « Each team takes 2 courts »: same-time pool matches of a category on neighbouring courts share one referee team (the least loaded of the two, if free during both) | 989-999 | ✔ |
| R63 | Review 18.87: `pairRefs` after the pool times are final | 1021 | ✔ |
| R64 | Score order (comment 1025-1028): 1. day end then each category's end, 2. category changes, net changes, 3. long breaks, matches without referee, uneven refereeing, preferred courts | 1025-1028 | **✖ O1**: noRef weighs 500 (5 rounds) in code, i.e. above finishing early; the comment and the code disagree with each other too |
| R65 | 18.4 Muse: finishing after closing time is what an organizer avoids first (1100 per round past closing) | 1052-1055 | ✔ O1 "within the hours" |
| R66 | Minor terms never weigh more than 80 (less than a round) | 1048-1050 | ✔ (concept: lexicographic tiers) |
| R67 | Chris: the referee comes from the pool (outRef minor) | 1042 | ✔ O3 |
| R68 | 18.24: pairs against Chris's sequence and big matches played early weigh < a round | 1043-1046, 1056 | ✔ (O3 lets order change; last round kept hard) |
| R69 | A layout that leaves a pool match out is never kept (Chris: no match forgotten) | 1142-1143 | ✔ H11 |
| R70 | The former (court-per-pool) layout always stays in the running; it always gets its own draws (18.4) | 1166, 1177 | ? strategy |
| R71 | Polish without changing which category plays on which court and when; never 3 in a row, never a team twice in a round, always a free team of the category to referee, Chris's fixed orders untouched | 1073-1075 | ✔ (orders: ✖ O3 relaxes) |
| R72 | "Choices made": for each compromise of the kept schedule, the best schedule tried without it, if it does not end much later (≤ 2 slots) or after closing | 1182-1187 | ✔ (UI relies on `report.alts`) |
| R73 | Chris: suggest starting a category later (≤ 2h30 after opening, 18.24 « noon at most »; 18.25 also when the day ends after closing); same draw, numbers shown = what Apply gives | 1194-1230 | ✔ |
| R74 | Chris: best of 3 = 1 h, 1 set to 25 = 25 min; playoff rounds have their own length per round | 1231-1237 | ✔ |
| R75 | 18.33: round length = typed length; else tournament best-of-3 length; else by format | 1239-1245 | ✔ |
| R76 | Playoffs placed after each category's last pool match, on its courts first (same net next), in real time with each round's length; rebuildable alone (pools never move) | 1248-1249 | ✔ |
| R77 | 18.23: a category keeps for its playoffs the courts it asked for and the courts where it plays its last pool match | 1255, 1263 | ✔ (O1 finals early may override) |
| R78 | Categories served in the order their pools end; list order and reverse also tried; the day that ends first kept, then categories that end first, then fewest matches away from home | 1264-1266, 1272 | **✖ O2** in part: the lexicographic score ranks "matches without referee seat" **second**, above the end of the day |
| R79 | Chris 13 Dec. « pas capable d'utiliser les terrains disponibles »: try not holding courts of later categories (working-tree fix) | 1274-1277 | ✔ keep |
| R80 | Matches of a round numbered in the order they are played (QF 1 first) | 1281-1283 | ✔ |
| R81 | Referee seat: a pool rank that is out, a seed with a bye referees round 1, the team waiting for the winner should not referee that match | 1299-1305 | ✔ but **✖ O2** for "stay in the category" |
| R82 | 18.23 Chris 7 Dec. « use only 2 courts for 2 rounds of quarter-finals, then semis and final »: a round on as few courts as it takes to end as early as possible, waves on its own courts instead of spilling; a round starts when the one before is over (no SF beside a QF); a team that still plays in the round referees only if nobody else can | 1322-1326 | ✔ (O1 finals early is what decides "as few courts as it takes") |
| R83 | Another court only if it saves a whole wave; another net 30 min more; a court another category still needs: 2 slots | 1333, 1364 | **✖ O4** (another net 30 min when few is off) |
| R84 | Not strict ("a match starts as soon as its two teams are known") kept if it places more, has fewer without referee or ends a whole slot sooner (18.27) | 1346-1347, 1382-1383 | **✖ O2** (fewer without referee outranks ending sooner) |
| R85 | « a match without a referee: rather one wave later with one » (NOREF = len0 + slot) | 1360 | **✖ O2** (never wait for a referee when a court is free) |
| R86 | 18.4 Muse: never past closing time to keep a category on its courts | 1359 | ✔ |
| R87 | 18.27 Chris 8 Dec. « the finals have all kinds of lengths, it looks weird »: matches of a wave start together if it costs ≤ 10 min more and no more without referee | 1372-1378 | ✔ (cosmetic, below O1 tiers) |
| R88 | 18.46 Rayan: `fillMissingRefs` — a team of the pool first, then the category, then another category; fewest duties among equals; a team already refereeing at that time only as a last resort | 1403-1407 | ✔ pools |
| R89 | Rayan Dec 9: playoffs: the referees stay in the category (`fillMissingRefs` evT empty for playoffs) | 1399 | **✖ O2** (another category allowed when the category has no free team) |
| R90 | `fillMissingRefs` for a playoff with no free team: the loser of the latest earlier playoff match of the category that is free | 1408-1409 | ✔ (category tier of O2) |
| R91 | Chris: one definition of a break everywhere — refereeing counts as a break; 3 in a row flagged | 1430, tournament.js:28 | ✔ O1 "fair breaks" last |
| R92 | "max in a row" is a pool rule: playoff rounds may follow each other (QF→SF→F back to back) | 1418, organizer.js:397 | ✔ |
| R93 | 18.81 (actions.js:484): once started, every match keeps the length it had until « Adjust » gives the ones to come their new length (`pinLen`) | actions.js:484-485 | ✔ E1 |
| R94 | 18.41: a last day past midnight stays that day (placed, counted, shown) | model.js:98-100, 1033, 1098 | ✔ |
| R95 | Organizer-facing statement of the rule order (choicesCard hint): « the end before closing time, a referee for every match, the earliest end, each category on its own courts, no 3 breaks in a row. In pools never 3 matches in a row; start times and court hours always hold. In the playoffs a team can play QF, SF and final back to back » | organizer.js:397 | **✖ O1**: text must be rewritten to the new order (end before closing, earliest end, finals early, referees, courts, breaks) — organizer.js is out of scope for this rewrite's files but the text will be wrong |
| R96 | 18.67 Rayan « ne plus proposer de terrain vide »: capacity counts holes (open courts with no pool match on a pool day) | organizer.js:596 | ✔ (capProbe reads `cells`) |
| R97 | 18.61 Rayan fit levers ranked by how much they bother teams (consolation < shorter matches) | tournament.js:65-104 | ✔ (uses `buildEvent0` lite) |
| R98 | Issue #8 Duo 18.70: « Whichever ends first » tries the other way and keeps the earlier end (`takeWay`) | organizer.js:134-145 | ✔ (needs `capProbe` end to be comparable) |

---------------------------------------------------------------------------------------------------------------------

## E. Behaviour after the tournament started, and manual changes

### E1. Adjust (`adjustPlan`/`adjustApply`, 884-924)

- Fixed (never move, keep their referee): `played(m) || !!m.live || m.start < now` (890, 921-923).
- Every other match gets its new length (pool `poolLen`, playoff `roundMin`, 893-895) and **keeps its court and time**
  if, with the new settings: court exists that day and is in its net block, starts after day start, no pause overlap,
  court free, teams free (also against referees), feeders not moved / ended, category/pool start time, max in a row,
  Swiss order, playoffs after all pool matches (899-908). A kept match's referee who is now busy is cleared (910).
- The others are placed again per category with `placeFree` into the free court time (912-913), then
  `fillMissingRefs` (922).
- Returns `{at, list, n, moved, frozen, end, endWas, closeT, divs}`; `null` when nothing is left to place.
- `adjustApply` recomputes if a match of the plan started/was played since the preview (918-919).
- Offered by the redo bar when `ev.started && sig(ev) === ev.schedSig` (team lists unchanged); otherwise (teams changed)
  the full rebuild is offered even after start (`organizer.js:444-448`), which deletes the scores
  (actions.js:393 warns). **? decide**: a rewrite could rebuild "everything not played" instead.

### E2. Absent team (`absentTeam`, 925-988)

1. For each unplayed pool match of X (in time order): merge with a later match of X whose opponent O2 is already at the
   gym and free then (O2 takes X's place, the later match is cancelled); 18.38 the same merge at the later time; a pool
   mate that already played that day (fewest games first); the team refereeing at that time; else cancel (opponent loses
   a game).
2. X's referee duties are cleared (refilled later); X's unplayed playoff matches with both teams known are forfeits.
3. X leaves `div.teams` and its pool; its plan row `seq` reset; empty pool removed; `syncPlan`.
4. Brackets with nothing played are redrawn in the same time slots (`mkBracket`, earliest slot after feeders, durations
   by round) with `refBracketFixed`; if they do not fit → old matches kept, `bracket = 'stale'`, `schedStale = true`.
5. `fillMissingRefs`, `schedSig = sig(ev)`; returns `{changes, bracket, refsMoved, noRef, doubled, moved}`.

### E3. Pool in 3 sets after an absence (`absent3Plan`, 797-821)

Pool ≥ 4 teams, its format < 3 sets, nothing played in the pool. Trial: `absentTeam` on a snapshot, then the pool's
remaining matches re-placed with format `f3-{pts}-15` and scaled length inside the pool's own court window and courts
(`placeFree` with `until`); fails → null; `apply=false` restores `S.matches` and `ev` from JSON.

### E4. Redo one category (`relayPlan`/`relayApply`, 859-882)

See C2. Nothing played → regenerated alone (lite) then placed in free court time; something played → unplayed matches
re-placed from now. Pools and plan of the scratch build are adopted on apply.

### E5. Manual changes the scheduler must respect or tolerate

- Match drag & drop / move dialog: `placeErrors` (grid.js:67-104) refuses court overlap (swap with exactly one match
  starting then), played match, pause, closed court (`courtOpen`), other net in never mode (`netAllow`), a team/seat in two
  overlapping matches (seats compared per category, 18.27), Swiss round order, pool match after the category's first
  playoff, playoff before the last pool match or before its feeder. Soft: `newIssues` = new `fairness` issues, and
  `tooEarly` (grid.js:106-110, 155). `applyPlace` clears a referee who becomes busy and calls `fillMissingRefs`
  (grid.js:112-119). Undo restores start/court/ref/refSpec (grid.js:125).
- Manual referee pick: `m.ref`, `refSpec=null`, `refManual=true` (actions.js:568-573); choosing the seat again
  `refManual=false` + `syncBrackets`.
- Pools moved by hand: `d.manual = true`, `syncPlan` (actions.js:745); kept by `poolsMatch` until the team list changes.
- Seeding drag, seed from past results, redraw, plan editing: `makePools` (unless manual / random).
- A full rebuild (`buildEvent`) replaces manual moves and manual referees (the build button says so, actions.js:393;
  organizer.js:454).
- Any settings change sets `ev.schedStale = true`; playoff-only changes set `ev.poStale` (`poChanged`, actions.js:808)
  → « build » runs `rebuildPlayoffs` when `poOnly(ev)` (actions.js:385).
- Live sync: `syncBrackets` (every render) resolves seats and replaces a referee who turns out to play; `syncSwiss`
  pairs Swiss rounds.

---------------------------------------------------------------------------------------------------------------------

## F. How the new objective order maps onto today's weights (for the rewrite)

| O1 tier | Today | Change needed |
|---|---|---|
| Hard: double-booking, maxPlay, pauses, court hours | H1–H3, H5–H7 hard; H4 refCap partly; H7 not checked by `placeFree` for `byCourt`/day end | make H4 and H7 hard in every placer |
| 1. Finish early / within hours | overRows 1000/row, endRow 100 | stays top soft tier; must dominate everything below (lexicographic or ≥ sum of lower tiers) |
| 2. Each category's finals early | divEnd 8/row (below CHG and noRef) | raise above referees and court changes |
| 3. Every match refereed | pool noRef 500 (> 5 rounds); playoff noRef 2nd in lexicographic order; NOREF waits a wave | lower below 1 and 2; O2 for playoffs: category → other category → none, no waiting |
| 4. Fewer court changes | CHG 190 (≈ 2 rounds), prefOver 30, packPools divCh, net (NETW) | below 3; O1 option puts "teams not changing courts" above tier 1; O4 net = tie-breaker unless `few` |
| 5. Fair breaks | breaks 45, polish 20(g−2)², evenRefs, refSpread | last |

---------------------------------------------------------------------------------------------------------------------

## G. Gaps, dead code and questions found while reading (must be settled by the rewrite)

1. **Dead code**: `poolPass` (277-342), `improve` (249-265), `violOf` (239-248) — only used by `poolPass`;
   `bracketSeeds` (750-756); `void chain` in `fairness` (1434-1435); `refShort` used only in `qOf`. The header comment
   (5-13) describes `poolPass` ("many randomised greedy passes") which no longer runs.
2. **`rules.refPreferBreak` has no effect** (read only by dead `poolPass`), yet the UI offers it (organizer.js:367).
3. **`rules.maxBreak` mostly ignored** (only `urg`); breaks fixed at 3-in-a-row everywhere (MAX_BREAK constant).
4. **`refCourts` (refCap) not used by the generator** for pools or playoffs; only `fillMissingRefs`/`pairRefs`. Yet
   `refMissing` compares builds at cap 1 vs 2 (organizer.js:724-731) and the fit lever "One referee team for 2 courts"
   (tournament.js:100) expects it to change the schedule.
5. `schedScore.noRef` counts pool matches only; playoff referee seats are judged only inside `placePlayoffs`.
6. `placeFree` court list does not check `byCourt` windows nor the day's end (842); `cand` times limited to the
   first day of the match's original day (`t < day0 + DAY`, 843): a match cannot move to another day; fallback "after
   everything on its court" (853) may run past closing or overlap a pause.
7. `placeFree` gives a pool match a pool referee or waits up to one match length; playoffs get no referee there
   (relay/adjust rely on `fillMissingRefs` afterwards).
8. `ev.poDay`: playoffs wait for that day, but pools are not limited to the days before it (`slotsOf` offers every day).
9. Comment 509 says fixed orders for pools "of 3 and 4"; a pool of 3 has no fixed order in code (`SEQ_DEF` has 4 and 5).
10. `packTape` is skipped entirely in `never` net mode (1127: `!netAllow(ev)`), only `packPools` runs.
11. `idleCourts` looks at day 1 only.
12. A full rebuild after start deletes scores; the redo bar offers it whenever a team list changed after start.
13. `d.cons`, `d.adv`, `d.consAdv` are not read (UI `consTog` sets `d.cons` and `schedStale`, nothing changes).
14. O3 vs organizer-visible sequences: `poolMatches(d,p)` is what the sequence editor shows (actions.js:351,550,789) —
    if the scheduler re-orders a pool, either the displayed order must be the scheduled order (`round` field) or the
    editor must say it is optimised. A typed `seq` (organizer's own order) — keep strict? (recommended: yes).
15. O1 option: "teams not changing courts" is not measured today (only category changes per court, `courtChanges`, and
    packPools' "a pool keeps its courts"). Needs a definition (a team's consecutive matches on different courts within a
    phase? including refereeing?).
16. Where do preferred courts (`prefOver`, R41 strict when enough) and 'never' net blocks rank in O1? Today `never` is
    quasi-hard (3000) and preferred courts 30/match.
17. Pool referee shortage: O2 covers playoffs only; for pools the current order is pool → category → other category
    (R88) and `placeFree` may delay a pool match to get a pool referee (R57). Keep?
18. After-hours: matches past closing are allowed on the latest-closing courts (slots `over`); O1 "court opening hours"
    hard but "within the hours" soft — consistent if "opening hours" = each court's own window + the last-closing courts
    may overrun the final closing time (as today).

---------------------------------------------------------------------------------------------------------------------

## H. Acceptance (what must still hold after the rewrite)

- `python3 tests/regression.py` (CLAUDE.md rule 2): with a behaviour change, run `--update`, commit `tests/golden.json`
  and explain why (the task forbids editing golden.json by hand here). Invariants checked per fixture:
  `courtClash 0, teamClash 0, poolNoRef 0`, match counts, `endMin`; scenarios `redoCategory.othersUntouched`,
  `absent.gamesPerTeam`, `absent3Sets`, `adjustStarted.frozenUntouched/overCourts 0`, capacity per mode, `wayFirst`,
  `ownPools`, `guaranteed`, `pastMidnight.inGrid`.
- Harnesses to reuse: `/tmp/claude-0/vrs/h.js` (Chris's 3 VRS tournaments in `vrs.json`: saved vs rebuilt grid per
  category), `/tmp/claude-0/vrs/ins.js`; `/tmp/claude-0/audit/{pools,fairness,playoffs,multicat,days_hours_capacity}/`
  (`run.js`, `lib.js`, scenario files `s*.js`, sweeps).
- Every public function of section C keeps its name, arguments, return shape and side effects (or every caller is
  updated in the same change).
- Lite builds stay fast enough for `capProbe` loops; full build in a few seconds on a 130-match tournament.
- Deterministic for the same input and seed.

---------------------------------------------------------------------------------------------------------------------

## Critic additions

Completeness review of this spec against `js/schedule.js` (working tree) and its callers. Each item is something the sections above
missed or got wrong, with the code line. Items marked **[bench]** were confirmed by the stress bench (`tests/stress.js`, re-run as
`/tmp/claude-0/clean/bench-base.json`; the previous run is kept as `bench-base-v1.json`). The bench now also runs the after-build
operations (section E) and the edge cases listed in K4.

### K1. Inputs and caller dependencies missed

| # | What | Code | Consequence for a rewrite |
|---|---|---|---|
| 1 | `ev.poDaySet`: with `days > 1` and `poDaySet` false, the UI forces `poDay = 1` on every change of the number of days. A multi-day tournament plays its playoffs on day 2 by default; `poDay 0` (right after the pools) is only kept when the organizer chose it. | actions.js:487,593,595; organizer.js:572 | A1 `ev.poDay` row: the default is "day 2" for multi-day events, not 0. |
| 2 | `tooEarly` finds the team's event through `S.teams[t].ev` + `evById` (and its pool through that event's `d.pools`), not through the event being built. `relayPlan` builds a scratch copy with `sc.id = ev.id + 'rl'` whose teams still point to `ev.id`, so the scratch build reads the start times and pools of the **original** event. | 269-273, 868 | Any build on a copy (relay, preview, probes, a future `simulate`) must keep the team → event link consistent, or pass the event explicitly to the start-time test. |
| 3 | `mLen` takes the slot of `evById(m.ev)`, and `roundMin` takes `b3Min` through `evOfDiv(d)` (search of `S.events` for the division object). A copy that is not in `S.events` under the id its matches carry gets 30-minute matches and loses `b3Min`. | 1233, 1242-1245 | Same as 2: callers push their copy into `S.events` (relayPlan 868, capProbe organizer.js:583, schedPreview organizer.js:457). Keep that contract or pass `ev`. |
| 4 | `pinLen(ev)` (actions.js:484) pins `dur = ev.slot` on every match without `dur` before a slot change once started; `adjustPlan` relies on it so the matches under way keep their length. | actions.js:484-485, 893-895 | A rewrite that changes how `dur` is stored (e.g. always set it) must keep `mLen` of played / live matches stable across a slot change. |
| 5 | `report.alts[i].sig` contains `full.length` (the rank of that build in the list of full builds): `sigOf` = layout options + `round(q)` + `full.length` (+ `|p<seed>`). `pick` silently falls back to the best schedule when no build has that exact signature. | 1157, 1159, 1181 | The "Choices made" buttons only work while the search runs the same builds in the same order. A rewrite must give each alternative a stable identity, or store the option itself. **[bench]** op `pick`: 0 failures today (keep it at 0). |
| 6 | `rebuildPlayoffs` starts from `ev.courtNet` as written **after** the previous playoffs (`placePlayoffs` writes it at the end) and from the `ev.divCourts` of the last full build, not from the pool phase. "Build the playoffs" on a tournament that did not change can therefore give other playoffs than the full build. | 1267, 1280, 1291, 1329 | Section C1 says "same seed `report.pb`" as if the result were the same. **[bench]** op `po`: see K5 for how often it differs. |
| 7 | `refMissing(ev, 1)` builds with `refCourts = 1` even when `refPair` is on, and `stepField('rules:refCourts', -1)` can lower it to 1 after `refPair` was set (the `refPair` click forces 2 only once). `pairRefs` then still uses 2: `cap = Math.max(2, refCap(ev))`. | 992; organizer.js:729; actions.js:198,490 | H4 row: `pairRefs` does not respect `refCap` = 1. Decide: refPair implies 2 courts (then the UI must keep refCourts ≥ 2), or pairRefs obeys refCap. **[bench]** `e-refpair-rc1`: REF_OVERCAP x32 in the build itself. |
| 8 | `notifyTeams` (syncSwiss when started), `doForfeit` (absentTeam), `ensurePlan` (absent3Plan apply), `stepField`/`pinLen` (adjust) are actions.js functions the editors call at run time. | 138, 961, 818 | Section 0 lists `ensurePlan`, `doForfeit`, `notifyTeams`; add `pinLen` (caller side) and keep them callable from a test page (the bench calls them). |
| 9 | The team's `notBefore` is compared with `hm(ts)`: a match after midnight on the last day (allowed since 18.41, `schedDay`) has `hm = '00:30' < notBefore`, so a team with a start time can neither play nor referee after midnight. | 270 | Minor; decide whether `notBefore` applies to the first day only, or per real day. |

### K2. Hard rules the spec presents as enforced but that break today

| # | Rule | Where it breaks | Code | Evidence |
|---|---|---|---|---|
| 1 | H1/H3 across categories and with Swiss rounds | The pool referee pickers of both packers take a team of the category, then **anyone** (`-40`), including teams of a Swiss pool and teams of other categories. Swiss rounds are reserved **after** the referees are drawn (`schedFrom`), and the other categories' playoffs are placed after all pools. So a team can referee a pool match while its own Swiss round 1 plays (concrete clash) or while it may be in a later Swiss round or in its category's bracket. Bracket tokens only know the bracket's own category. | packPools 463-465, packTape 624, evenRefs 351, schedFrom 1011-1018, pickBracketRef 1309 | **[bench]** `e-swiss-odd`: REF_PLAYS in the build (Swiss round 1 player refereeing pool B at 09:00); TEAM_MAYBE in 23 scenarios of the v1 baseline (`r1-284`: "Men 07 refs 3:PB at d2 01:00 while it may be in 0:QF3"). |
| 2 | Same, in `fillMissingRefs` | The other-category tier (pool matches only) excludes teams that play at that time by name, but not teams that **may** be in an overlapping bracket seat or Swiss round of their own category (`maybeIn` is only applied to the match being refereed). Owner decision O2 extends this tier to playoffs: the rewrite must test `maybeIn` of every overlapping match of the candidate's category. | 1399-1401 | **[bench]** op `absent` on `e-min6`: "Women 02 refs 0:PA@12:30 while it may be in 1:QF1@12:30". |
| 3 | H1 in `placeFree` | The fallback "never left out: after everything on its court" ignores the teams, pauses, court hours and the day end. It runs whenever no candidate time fits before `day0 + DAY` of the match's original day. | 843, 853 | **[bench]** op `adjust`: TEAM_TWICE (`a-late-team`, `e-day2-late-courts`), PAUSE (`e-pauses`). |
| 4 | H7 in `placeFree` and in the `adjustPlan` keep-test | `placeFree` checks `court number <= courts` only; `adjustPlan` checks that the match **starts** after the day opens. Neither checks `byCourt` windows nor the day's closing time, and `placeFree` never moves a match to another day. | 842-843, 902 | **[bench]** ops `relay` / `adjust`: COURT_CLOSED (`e-day2-late-courts`), LATE_DAY (`e-7days`, `e-pauses`, `e-slot120`). G6 named the gap; it is now measured. |
| 5 | Referee seats after `placeFree` / adjust | A playoff match moved by `placeFree` keeps the `refSpec` chosen for its old time: `L:x` may now be refereed before match x ends, and a seat may referee while it plays. `placeFree` and `adjustPlan` try to wait for `m.rs`, a field that exists nowhere (typo for `refSpec`): the referee seat is never waited for. | 840, 901 (`m.rs`) | **[bench]** ops `relay`/`adjust`: REF_EARLY and REF_PLAYS in most scenarios with playoffs. In the build itself, REF_EARLY (13 scenarios) and seat REF_PLAYS of the v1 baseline most likely come from the relay post-pass of `buildEvent` (1110-1111), which goes through `placeFree` (`placeBracket` itself only picks ready tokens, 1309). |
| 6 | H5 after an absence | `absentTeam` replaces the absent team by a team already at the gym (merge, pool mate, referee of that time) without checking max matches in a row. | 942, 946, 952-956 | **[bench]** op `absent`: MAX_IN_ROW in half of the scenarios. |
| 7 | H5 / H2 in `adjustPlan` | Kept matches get their new length in place; the keep-test checks the run of matches **before** the match only (`row` looks back), and a lengthened Swiss round is not checked against the next round that is kept (only against moved ones). | 898, 906-907 | **[bench]** op `adjust`: MAX_IN_ROW (6 of 18 named), SWISS_ORDER (`e-swiss-odd`). |
| 8 | Start times in `placeFree` | No `tooEarly` test for the players nor the referee it picks (pool teams only, first free one). | 845-854 | **[bench]** op `relay` on `a-late-team`: NOT_BEFORE (a `lateRefs` team refereeing at 09:55). Map §6 had it; the spec did not. |
| 9 | Swiss reservation | Takes the first free court index of the slot: ignores the 'never' net blocks (`netAllow`), preferred courts, pool / category start times and `notBefore`. | 1015 | Map §6 had the start times; the net blocks and preferred courts were missing. |
| 10 | H7 / no court clash after an absence | `absentTeam` redraws an unplayed bracket into the **old slots** in time order, but gives each match the length of its own round (`m.dur = roundMin(...)`) and only checks the W/L feeders: a longer round put into a shorter round's slot overlaps the next match on that court. `absent3Plan` calls `absentTeam`, so the trial of 3 sets inherits it. | 968-978, 809 | **[bench]** op `absent`: COURT_CLASH in 31 scenarios, op `absent3`: 11 (`1:QF4@13:25/Court 3 & 1:QF1@13:50/Court 3`). |
| 11 | Category / pool start time in `placeFree` and adjust | `placeFree` never calls `tooEarly`: the day-1 category and pool start times (`divStartOf`/`poolStartHM`, 271-273) are ignored like the team `notBefore` (row 8), and the adjust keep-test does not check them either. | 838-852, 902 | **[bench]** ops `relay` (46 scenarios, 1011 breaks) and `adjust` (60 scenarios): START_AT, e.g. `2:PB@08:30 before 10:00`. |
| 12 | Max in a row in Swiss rounds | The Swiss reservation counts rounds in a row by **slot index** (`inRow`, 1013), not by real time, so with matches longer than the grid two rounds can follow each other with no break; it only shows once `syncSwiss` names the teams. `syncSwiss` itself does not re-check, and frees the new pair's referee duties only for matches with the **same start** (`x.start === m.start`): with mixed lengths an overlapping duty that starts at another time stays. | 1012-1018 (1013), 137 | **[bench]** op `swiss`: 1 of 22 (`r1-210`, maxPlay 1). |
| 13 | "Choices made" options | Only the best schedule is checked by anyone; `report.alts` are other builds of the same search and can break hard rules the best does not. | 1150-1181 | **[bench]** op `pick`: 5 of 109 (REF_PLAYS, REF_EARLY, TEAM_MAYBE, MAX_IN_ROW). The rewrite must only offer alternatives that pass the hard rules. |

### K3. Invariants missing from B1

B1 lists only `courtClash`, `teamClash`, `poolNoRef`, match counts (the regression harness). The rewrite must also keep the invariants
the stress bench checks (`tests/stress.js` `B.check`), all of which hold for most schedules today:

- a referee is never one of the two teams (`REF_SELF`), never plays at the same time (named or by seat), and covers at most `refCap`
  overlapping matches (`REF_OVERCAP`, see K1.7 for `refPair`);
- a bracket seat (`@`, `#`, pool rank, `W:`/`L:`) plays at most once (`SEAT_TWICE`), after its feeder ends (`DEP_ORDER`); a referee
  seat `W:x`/`L:x` only after match x ends (`REF_EARLY`) and not while it may play a later match (`REF_STALE`);
- a team used by name (playing or refereeing) is never in a match where it **may** sit through an undecided seat of its own category
  (bracket or Swiss), at the same time (`TEAM_MAYBE`, K2.1-2);
- max matches in a row is measured in real time (next pool match starts less than 5 minutes after the previous one ends), not in
  slot indexes: with mixed lengths the two differ (`retimePools` moves matches without re-checking it);
- a referee respects `notBefore` when `lateRefs`, and the category / pool start time on day 1 (`START_AT` for referees);
- playoffs start on or after the opening of `poDay` (`PO_DAY`); on a day that is not the last one nothing ends after its court's
  closing time (`LATE_DAY`); after closing on the last day only the latest-closing courts are used and every such match is in
  `overHours` (`COURT_CLOSED`, `LATE_UNFLAGGED`);
- the same tournament built twice gives the same schedule; a "Choices made" option rebuilds from its signature (K1.5);
- every editor (relay, adjust, absent, 3 sets, refill, Swiss pairing, rebuild of the playoffs) keeps all of the above, and leaves
  untouched what it promises not to touch (other categories, matches under way, pool matches, the trial of 3 sets leaves no trace).

`fairness()` (what grid moves and the organizer page show) uses other definitions: "in a row" = consecutive **distinct start times of
the whole event that day**, `refcap` = duties with the **same start time**, days split by `midnight()` instead of `schedDay` (1419-1427).
With matches of mixed lengths these disagree with real overlap and with the generator. If the rewrite fixes them, the warnings after a
drag and drop change (grid.js:107-109 compares before/after).

### K4. Scenario families the bench did not cover (now added to `tests/stress.js`)

| Family | Range in the app | Before | Added |
|---|---|---|---|
| Operations after the build (section E): lite build, rebuild playoffs, redo one category, refill referees, absent team, 3 sets (trial + apply), adjust after start, Swiss pairing, determinism, pick an option | public API C1-C2 | none (buildEvent only) | `B.ops` on every scenario (det/pick on named + every 10th random) |
| Categories of 2 or 3 teams, a category of 1 team (not scheduled) | `d.teams.length >= 2` (1117) | min 4 teams | `e-tiny-cats`, random `x-tiny`, `x-one` |
| Pools moved by hand (`d.manual`, uneven, pools of 1 or 2) | actions.js:745 | never | `e-manual-pools`, random `x-manual` |
| 4 to 7 days | `ev.days` 1-7 | 1-3 | `e-7days`, random `x-days` |
| 17 to 20 courts | `courts` 1-20 | ≤ 16 | `e-20courts`, random `x-courts` |
| Slot 10, 15, 90, 120 min | 10-120 | 20-75 | `e-slot10`, `e-slot120`, random `x-slot` |
| maxPlay 4-6 | 1-6 | 1-3 | `e-maxplay4`, random `x-mp` |
| Promise of 6 matches | minGames 2-6 | ≤ 5 | `e-min6`, random `x-min6` |
| refPair with refCourts 1 | refMissing trial | excluded on purpose | `e-refpair-rc1`, random `x-refpair-rc1` |
| Pause at opening, day-2 pauses during playoffs | pauses per day | lunch only | `e-pauses`, random `x-pauseOpen` |
| Swiss pool with a bye + refOther | plan row `swiss` | Swiss 8 only | `e-swiss-odd` |
| Per-court hours on day 2 only, playoffs that day | `byCourt` per day | day 1 | `e-day2-late-courts` |
| refOther with two categories on few courts | 18.67 | one case | `e-refother-3c` |
| Pool matches far longer than the grid, playoff rounds of 120 min | `mlen`, `rdur` 5-240 | ≤ 60 | `e-long-matches` |

The random extras use their own random stream: a random scenario where none applies is byte-identical to the v1 baseline.

### K5. Bench numbers after the additions

Full run: `TZ=America/Toronto node tests/stress.js --label base` → `/tmp/claude-0/clean/bench-base.json` and `.txt`
(previous baseline kept as `bench-base-v1.json` / `bench-base-v1.txt`). Wall 452 s (was 315 s), build total 1168 s, p90 6.9 s, max 85.0 s.

- 382 scenarios (368 + 14 named `e-*`). The 311 random scenarios that got no extra are **identical** to v1 (same build failures, same
  match count); the 57 that differ all carry an `x-*` tag.
- **Build itself**: 67 scenarios break a hard rule (v1: 56 of 368). New ones come from the new families: REF_OVERCAP from
  `x-refpair-rc1` (K1.7, 10 scenarios / 378 matches), TEAM_MAYBE and REF_PLAYS from `x-tiny`/`x-manual`/`e-swiss-odd`, SLOW
  (`r1-33`, manual pools of 35, 520 matches). By rule: TEAM_MAYBE 23 sc, REF_PLAYS 16, REF_EARLY 14, REF_OVERCAP 10, MAX_IN_ROW 9,
  START_AT 8, LATE_DAY 7, COURT_CLOSED 6, NOT_BEFORE 2, SLOW 2.
- **Operations** (failed / run; a failure = more breaks of a rule than the build itself had): det 0/109, pick 5/109, lite 14/382,
  po 1/382, relay 249/382, fill 11/382, absent 87/382, absent3 22/358, adjust 317/382, swiss 1/22. 337 scenarios break at least
  one more rule in an operation. Biggest families: adjust REF_EARLY 235 sc, adjust REF_PLAYS 171, relay REF_EARLY 135, adjust
  MAX_IN_ROW 116, relay REF_PLAYS 93, relay MAX_IN_ROW 67, adjust START_AT 60 / LATE_DAY 59 / COURT_CLOSED 57, relay COURT_CLOSED 59,
  absent MAX_IN_ROW 54, relay START_AT 46, absent COURT_CLASH 31, adjust TEAM_TWICE 26.
- "Build the playoffs" alone gives other playoffs than the full build in 38 of 382 scenarios (K1.6); none of those breaks a rule
  except 1 (TEAM_MAYBE).
- `lite` (14) breaks rules the full build does not: TEAM_MAYBE / REF_PLAYS with Swiss pools (K2.1), MAX_IN_ROW, COURT_CLOSED.

Acceptance for the rewrite: build 0 hard failures on every scenario except those an owner decision allows; every operation 0;
`det` 0; `po` differs only where the spec says it may; the selftest (`node tests/stress.js --selftest`) still catches every mutation.
Flags: `--no-ops` skips the operations (build-only run, about 315 s).

### K6. Questions this adds for the owner

1. `refPair` with `refCourts = 1`: does « Each team takes 2 courts » override the number of courts per referee team (K1.7)?
2. Pool referees from another category (anyone tier, `refOther`, `fillMissingRefs`): may a team referee another category's pool match
   while its own category's bracket might still need it at that time? Today it happens; the bench counts it as a hard failure
   (TEAM_MAYBE). Recommended: never (same rule as O2's "free team").
3. After an absence (`absentTeam`), may the replacing team exceed max matches in a row (it keeps "no one loses a game"), or should the
   match be cancelled instead?
4. Should `notBefore` apply after midnight on the last day (K1.9)?
