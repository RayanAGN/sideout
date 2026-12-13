# js/schedule.js: structure map

State mapped: commit 5b3376d (18.91) plus the two uncommitted fixes in the working tree (`planOf` at L106 now checks `planOk` and
`plan.length === pools.length`; `placePlayoffs` L1264-1277 tries each order with and without holding courts claimed by later categories).
File: 1440 lines, 133 top-level declarations. Every top-level name is a global shared with the other `js/*.js` files.
Line numbers below are for that working tree. Measurements were made with `TZ=America/Toronto` in headless Chromium (Playwright).
Scripts: `/tmp/claude-0/clean/prof.js`, `prof2.js`, `prof3.js`, `cpu.js`; index generator `/tmp/claude-0/clean/idx2.js`.

Caller notation: plain names are callers inside schedule.js. `a:N` is actions.js line N; likewise `o:` organizer.js, `v:` views.js,
`g:` grid.js, `m:` model.js, `t:` tournament.js. Comment-only mentions are excluded.

---------------------------------------------------------------------------------------------------------------------------------

## 0. Layout of the file (bands)

| Lines | Band | Content |
|---|---|---|
| 1-13 | header | File comment. The "pool play" description in it (L6-11) describes `poolPass`, which is dead code (see §3). |
| 14-83 | pool formation | plan ideas, minimum-matches promise, `makePools`, plan validity |
| 84-203 | pool content | match lengths, `retimePools`, Swiss, pair generation and standard orders |
| 204-237 | calendar | court numbers, per-court hours, pauses, `slotsOf` |
| 238-346 | legacy packer | `violOf`, `improve`, `poolPass` (all dead), plus `tooEarly` and start-time helpers (live) |
| 347-405 | referee levelling, nets | `evenRefs`, net heights, `netAllow` blocks |
| 406-479 | packer #1 | `packPools` ("court-per-pool" layout) |
| 480-495 | court prefs | pace/cap per pool, preferred courts parsing and checks |
| 496-716 | packer #2 | `packTape` (columns, blocks, free, share, priority, pair, soft), `autoSplit`, `tapeOptions`, `poPriority` |
| 717-723 | layout metrics | `idleCourts`, `poolBreaks`, `refSpread` |
| 724-795 | bracket model | seeds, formats, quotas, `mkBracket`, `guarantee` |
| 796-991 | post-generation edits | `absent3Plan`, `placeFree`, `relayPlan/Apply`, `adjustPlan/Apply`, `absentTeam` |
| 992-1103 | assembly and scoring | `pairRefs`, `schedFrom`, `schedScore`, `poEstimate`, `polish`, `refShort`, `courtChanges`, `breakTeams` |
| 1104-1196 | search driver | `buildEvent`, `buildEvent0` |
| 1197-1232 | delay probes | `probeStart`, `delayTries`, `findDelays` |
| 1233-1249 | lengths | `mLen`, `mEnd`, `overlap`, round lengths |
| 1250-1387 | playoff placement | `placePlayoffs`, `rebuildPlayoffs`, bracket referee tokens, `placeBracket` |
| 1388-1440 | checks after placement | `fillMissingRefs`, `fairness`, `applyFormats` |

---------------------------------------------------------------------------------------------------------------------------------

## 1. Index of every function and constant

### 1a. Pool formation (keep as is)

| Lines | Name | Role | Callers | Callees |
|---|---|---|---|---|
| 14 | mkMatch | Match object factory (id from `uid`, empty sets/log). | mkBracket, schedFrom | uid |
| 17 | specFor | Pool spec `{size,cross,games}` for a pool of `s` with `G` games per team, or null. | planIdeas, autoPlan, o:278,292 | - |
| 18-29 | planIdeas | Up to 6 pool combinations (1 or 2 sizes, at most 9 per pool) for `n` teams, ranked. | autoPlan, o:292 | specFor |
| 31 | minOf | Matches promised per team (`d.minOwn` or `ev.minGames`, 0 if below 3). | autoPlan, makePools, a:488,493, o:137..601, t:74,104 | - |
| 35-40 | coverAll | Every team in a bracket: main bracket keeps its wanted size, the rest go to consolation. | makePools, a:353,355 | clamp |
| 41 | uncoverAll | Undo `coverAll` when the promise is kept in pools. | makePools | - |
| 42-45 | autoPlan | Pool plan that keeps the promise (`pool` mode or `po` mode). | makePools | minOf, planIdeas, specFor |
| 46-70 | makePools | Draw pools (snake or random) from the plan or from size/count; may rewrite `d.plan`. | buildEvent0, a:210..804, o:145,282,588 | minOf, autoPlan, coverAll, uncoverAll, planOk, evOfDiv, rng |
| 72-76 | poolsMatch | Pools still hold exactly the division's teams (and match the plan sizes). | buildEvent0, o:282 | planOk |
| 77-79 | planOk | Plan sizes add up to the number of teams. | makePools, poolsMatch, planOf, a:353, o:584 | - |
| 80-83 | ownPools | Pools chosen by the organizer (UI only). | a:481, o:137,179 | - |

### 1b. Pool content: lengths, formats, Swiss, pairings (keep as is)

| Lines | Name | Role | Callers | Callees |
|---|---|---|---|---|
| 84 | fmtW | Total points of a format (weight for scaling a length). | scaleLen | F |
| 85 | scaleLen | Scales a match length from one format to another (5..240 min, rounded to 5). | poolLen, absent3Plan, a:208,506, o:306 | fmtW |
| 86 | catLen | Category match length (`d.mlen` or `ev.slot`). | poolLen, a:506, o:306 | - |
| 87 | poolLen | Pool match length: typed pool length, else scaled category length. | retimePools, absent3Plan, adjustPlan | planOf, scaleLen, catLen |
| 91-99 | retimePools | Post-pass: pool matches longer than the grid slot are pushed later (court, teams, ref, Swiss round, pauses). Sets `m.dur`. | schedFrom | poolLen, mLen, pausesOn, schedDay |
| 100 | poolFmt | Format of a pool (plan row, else category). | schedFrom, absent3Plan, applyFormats | planOf |
| 106 | planOf | Plan row of a pool, only when the plan holds exactly the teams (uncommitted fix). | poolLen, poolFmt, isSwiss, swissRounds, poolSpec, poolStartHM | planOk |
| 107 | isSwiss | Pool is a Swiss pool. | 11 callers (packers, guarantee, schedFrom, buildEvent0...) | planOf |
| 108 | swissRounds | Number of Swiss rounds. | guarantee, schedFrom, o:322 | planOf |
| 109 | swissFirst | Swiss round 1 pairs by seed. | poolMatches, schedFrom | - |
| 110-115 | swissStand | Swiss standings (wins, opponents' win %). | swissPair | played, res |
| 116-125 | swissPair | Pairs the next Swiss round (same record, never twice, bye). | syncSwiss | swissStand |
| 126 | swissBusy | Re-entrance guard for syncSwiss. | syncSwiss | - |
| 127-141 | syncSwiss | When a Swiss round is complete, fills in the next round's teams, clears clashing refs, notifies, refills refs. | v:619 | swissPair, courtNo, fillMissingRefs, notifyTeams |
| 142 | poolSpec | `{swiss,cross,games,seq}` of a pool. | autoPairs, poolMatches, poolOrd, packTape, buildEvent0, o:319 | planOf |
| 143 | halves | Seeds split 1-4-5-8 against 2-3-6-7 for cross pools. | crossPairs, o:298,321 | - |
| 144-150 | crossPairs | Pairs of a cross pool (each half plays the other half). | autoPairs | halves |
| 151-153 | SEQ_DEF | Fixed full round-robin orders for pools of 4 and 5 (qualifier-dependent). | autoPairs | - |
| 155-158 | SEQ_4G | Chris's 4-game orders for pools of 6, 7, 9 and cross 8. | autoPairs | - |
| 159 | poolQ | Qualifiers of a pool to the main bracket. | autoPairs | poQuotas |
| 160-177 | autoPairs | Default match list of a pool: standard order, cross, or circle method with the deciding matches last (`l.ord`, `l.tail`). | poolMatches | poolSpec, crossPairs, SEQ_DEF, SEQ_4G, poolQ, poolPairs |
| 178-180 | poolMatches | Match list of a pool: Swiss round 1, custom `seq`, or `autoPairs`. Not memoised. | 10 internal + a:359,550,789, o:319,588 | isSwiss, swissFirst, poolSpec, autoPairs |
| 181 | poolOrd | The list is a fixed order (custom `seq` or standard order). | packPools, packTape, poolPass | poolSpec |
| 182-203 | poolPairs | Round robin (circle method) or k games per team. | autoPairs | - |

### 1c. Calendar, courts, team start times

| Lines | Name | Role | Callers | Callees |
|---|---|---|---|---|
| 205 | courtNo | `'Court 7'` gives 7. | syncSwiss, courtOpen, prefOut, absentTeam, placePlayoffs, refBracketFixed | - |
| 206 | courtWin | Opening window of court i on day d (per-court hours or day hours). | courtOpen, slotsOf, placeBracket | dayCfg |
| 207-212 | courtOpen | A court is open at time t (UI for moves; the after-hours rule). | g:53,81, v:563 | courtNo, courtWin |
| 213-217 | fitDayToCourts | Normalises `byCourt` to the court count and sets the day's start and end. | m:94 | - |
| 218-219 | pausesOn | Pauses of a day as `{s,e,label}`. | retimePools, pauseHit, slotsOf, placeFree, adjustPlan, g:36, v:104 | at, dayTs |
| 221 | pauseHit | The pause a match of length `len` starting at t would hit. | placeBracket, g:80, v:562 | pausesOn |
| 222 | pauseText | Label of a pause (UI). | g:51, v:104 | T, fTime |
| 223-237 | slotsOf | The slot grid: per day, every `ev.slot` minutes, skipping pauses, `avail` = open courts; then after-hours slots up to 400 in total. | buildEvent0, rebuildPlayoffs, g:29 | courtWin, pausesOn |
| 267 | TE_MEMO | Global memo for `tooEarly`; set and cleared by every build or probe. | tooEarly, buildEvent, relayPlan, probeStart, o:583,598, t:72,75 | - |
| 268 | tooEarly | Team t cannot play or referee at ts (team `notBefore`, or the pool or division start on day 1). Memoised. | 7 internal + g:155, v:561 | TE_MEMO, tooEarly0 |
| 269-271 | tooEarly0 | Uncached `tooEarly`. | tooEarly | divStartOf, dayIndex, hm, evById |
| 273 | divStartOf | Start time ('HH:MM') of a team's pool. | tooEarly0 | poolStartHM |
| 275 | poolStartHM | The later of the category start and the pool start. | divStartOf, divStartHM, packPools, packTape, tapeOptions, adjustPlan | planOf |
| 276 | divStartHM | When the category's first pool starts. | packPools, packTape, tapeOptions, idleCourts | poolStartHM |

### 1d. Legacy packer (dead, see §3)

| Lines | Name | Role | Callers | Callees |
|---|---|---|---|---|
| 239-248 | violOf | Rule breaks of a placement (max in a row, gaps over `MAX_BREAK`). | improve, poolPass | - |
| 249-265 | improve | Random move/swap local search on `violOf`. | poolPass | violOf, tooEarly |
| 277-346 | poolPass | Original randomised greedy pool packer plus its own referee picker and score. | **none** | isSwiss, poolMatches, poolOrd, violOf, improve, tooEarly, refCap |

### 1e. Referee levelling, net heights

| Lines | Name | Role | Callers | Callees |
|---|---|---|---|---|
| 347-373 | evenRefs | Moves pool referee duties from the busiest teams to the least busy, along BFS chains, inside the pool and then the category. | packPools, packTape (`refs`) | isSwiss, tooEarly |
| 374 | NETS | Allowed net heights. | netH, a:621, o:209 | - |
| 375 | netAuto | Default net height by gender and type. | netH, o:209 | - |
| 376 | netH | Net height of a category (typed or auto). | netOf, o:422 | NETS, netAuto |
| 377-380 | netOf | Net class key ('H', 'L' or the height). | 10 internal | netH |
| 381 | netMode | `'few'`, `'never'` or `''`. | netAllow, netShort, packPools, schedScore, placeBracket, a:216, o:422..469, t:20 | - |
| 382 | NA_MEMO | WeakMap memo for netAllow. | netAllow | - |
| 383-386 | netAllow | 'never' mode: courts allowed per category (memoised by a key string). | 9 internal + g:75, o:420 | netMode, netAllow0 |
| 387-398 | netAllow0 | Splits courts into one block per net height, sized by matches (largest remainder, smallest day). | netAllow | poolMatches, netOf, dayCfg |
| 400 | netShort | 'never' asked but more net heights than courts (UI). | o:427,469 | netMode, netOf |
| 402-405 | netOut | Matches placed outside their net's courts. | schedScore, buildEvent0 (`qOf`) | netAllow |

### 1f. Pool packers and layout options

| Lines | Name | Role | Callers | Callees |
|---|---|---|---|---|
| 406-479 | packPools | Packer #1, "court-per-pool": each pool chooses a window of k side-by-side courts (cost L433), fills it greedily slot by slot (`fill`, L436-450), borrows any court if it overflows, then picks refs inline (L455-466) and calls evenRefs. Returns `{placed, divCourts, lastNet, wait}`. | buildEvent0 | poolMatches, poolOrd, poolStartHM, divStartHM, poolCap, netAllow, netOf, netMode, tooEarly, evenRefs |
| 480 | poolPace | Average matches per round a pool can sustain under the rest rule. | packTape, tapeOptions | poolCap |
| 481 | poolCap | Most matches of one pool at once (one team free to referee unless `refWide`). | packPools, poolPace, packTape | - |
| 483-486 | parseCourts | Parses "1-5, 7" into court indexes (UI). | a:619 | - |
| 487 | fmtCourts | Formats court indexes (UI). | o:402,403,475 | - |
| 488 | evCourts | Most courts on any day. | prefClash, prefOut, poPriority, o:400 | - |
| 490-491 | prefClash | Two categories asking for the same courts (UI). | o:400 | evCourts |
| 493-494 | prefOut | Matches outside a category's preferred courts, from S.matches. | delayTries, o:475 | evCourts, courtNo |
| 495 | prefOf | Preferred courts of a category, clipped to nC. | packTape, poPriority, schedScore, placePlayoffs, placeBracket | - |
| 496-631 | packTape | Packer #2 with many modes (`o`): (1) reserves cells as a snaking "tape" of columns of height T (or per-pool blocks with `o.rect`), with preferred-court tapes first and priority heights (`o.pri`); (2) plays all pools round by round: own cells first (`choose`), then free cells to the best candidate (lexicographic key L611), with `o.share` quotas, the urgency term `urg`, the sequence window (`o.soft`) and court pairing (`o.pair`); (3) lazy referees `refs()` (L617-627, copy of packPools' picker plus evenRefs). Returns `{placed, divCourts, lastNet, wait, tape, refs, ordKeys}`. | buildEvent0 (and `pickOrders`) | poolMatches, poolSpec, poolOrd, poolStartHM, divStartHM, poolPace, poolCap, prefOf, netAllow, netOf, tooEarly, evenRefs, refWide |
| 636-656 | autoSplit | One court block per category, sized by its pool matches (or by net blocks in 'never' mode); null when not applicable. | buildEvent0 | isSwiss, poolMatches, netAllow, netOf |
| 657-706 | tapeOptions | Enumerates packTape options: heights Ts (T0..T0+3, T1, T1+1), 6 base category orders, plus permutations ranked by `pickOrders` (top 4), both directions, `big`, `fill`, widths, pair; plus blocks (`rect`, wide), free, `share` 1/2 and priority variants (all permutations when 3-4 categories). | buildEvent0 (twice) | poolMatches, poolPace, poolStartHM, divStartHM, netOf, poPriority, isSwiss, rng |
| 707-716 | poPriority | Categories whose first playoff round needs more waves than they have courts, and the rounds to end their pools sooner. | tapeOptions | poolMatches, prefOf, evCourts, roundMin |
| 718-720 | idleCourts | Court-slots left empty on day 1 before each court's first match. | schedScore, buildEvent0 (`qOf`) | divStartHM |
| 721-722 | poolBreaks | Sum over teams of (gap - 2) for gaps of 3 slots or more. | schedScore, buildEvent0 (`qOf`, report) | - |
| 723 | refSpread | Referee duty spread + 20 per match without a ref. | schedScore | - |

### 1g. Bracket model (keep as is)

| Lines | Name | Role | Callers | Callees |
|---|---|---|---|---|
| 724 | seedOrder | Standard bracket seed order. | mkBracket | - |
| 726 | rFmt | Format of a playoff round key (falls back to the final's). | fmtForRound, a:511..517, o:260,262,505 | - |
| 727 | fmtForRound | Format of a bracket match by stage and teams left. | mkBracket, applyFormats | rFmt |
| 728 | leftOf | Teams left from a label (R16, QF, SF, F). | rKey, applyFormats | - |
| 732-736 | quotas | Largest-remainder share of N bracket places among the pools. | poQuotas | - |
| 737 | poQuotas | Main and consolation quotas per pool. | poolQ, poSeeds, tierRank, guarantee, bracketTokens, o:494, v:225 | quotas |
| 738-744 | poSeeds | Seed tokens (`#k` or `@m r.k`) of a bracket. | placePlayoffs, absentTeam | poQuotas |
| 745-749 | tierRank | Resolves `@m r.k` ranks across pools once the pools are done. | m:375 | poQuotas, table, poolDone |
| 750-756 | bracketSeeds | Old pool-letter seeding (`A1`, `B1`...). | **none** | - |
| 757-782 | mkBracket | Builds bracket matches (byes, labels, optional 3rd-place match). L776-782 is the comment of `absentTeam`, misplaced here. | placePlayoffs, absentTeam | mkMatch, seedOrder, fmtForRound |
| 783-795 | guarantee | Lowest number of matches any team is sure to play (pools + playoffs). | o:291,591, t:74 | isSwiss, swissRounds, poolMatches, poQuotas |

### 1h. Edits after generation

| Lines | Name | Role | Callers | Callees |
|---|---|---|---|---|
| 796-800 | syncPlan | Resizes `d.plan` to the current pools. | absentTeam, a:745 | - |
| 801-824 | absent3Plan | "Play this pool in 3 sets": trial on a JSON snapshot, runs absentTeam and then placeFree inside the pool's old court window. | a:419,423,428 | absentTeam, placeFree, poolLen, scaleLen, poolFmt, fillMissingRefs, ensurePlan |
| 825-857 | placeFree | Incremental placer #3 (real time): each match takes the earliest candidate time where a court and its teams are free (max in a row for pools; waits up to one match for a pool referee). Picks a pool referee inline. | absent3Plan, relayPlan, adjustPlan | pausesOn, netAllow, mLen, mEnd |
| 864-879 | relayPlan | "Redo this category": rebuilds it alone on a scratch event (`buildEvent0` lite) or keeps its unplayed matches, then placeFree among the frozen rest. | buildEvent (post-pass), relayApply, a:223 | buildEvent0, placeFree, TE_MEMO, syncDays |
| 880-882 | relayApply | Applies relayPlan, then fillMissingRefs. | buildEvent, a:231 | relayPlan, fillMissingRefs |
| 883 | relayCard | HTML card (UI living in the scheduler). | o:408 | T, esc |
| 888-916 | adjustPlan | Settings changed after the start: keeps each match to come if it still fits, the others go through placeFree. | adjustApply, a:234 (o:443,444 read the result) | poolLen, roundMin, rKey, pausesOn, poolStartHM, netAllow, placeFree |
| 918-924 | adjustApply | Applies adjustPlan (recomputed if stale), refills refs, keeps refs of fixed matches. | a:242 | adjustPlan, fillMissingRefs |
| 925-991 | absentTeam | Team does not show: merge/replace/cancel its pool matches, forfeit its playoff matches, redraw unplayed brackets in the same slots (`refBracketFixed`), refill refs. | a:432, absent3Plan | poSeeds, mkBracket, refBracketFixed, syncPlan, roundMin, rKey, fillMissingRefs, doForfeit |

### 1i. Assembly and scoring of one candidate

| Lines | Name | Role | Callers | Callees |
|---|---|---|---|---|
| 992-999 | pairRefs | `refPair` option: two neighbouring pool matches at the same time share one referee team. | schedFrom | mEnd, refCap |
| 1001-1030 | schedFrom | Candidate to matches: pool matches from `placed`, Swiss rounds reserved on free slots, sets `ev.divCourts`/`ev.courtNet` (global side effect), `retimePools`, `pairRefs`, `placePlayoffs`. | buildEvent0 (`tryFull` and the final build) | mkMatch, poolFmt, isSwiss, swissRounds, swissFirst, retimePools, pairRefs, placePlayoffs |
| 1031 | CHG | 190: weight of one category change on a court. | schedScore, buildEvent0 (`qOf`), findDelays | - |
| 1032-1059 | schedScore | Full score of a built schedule (weighted sum, see §4) plus `parts`. | buildEvent0 (`tryFull`) | netOf, netMode, netOut, prefOf, idleCourts, poolBreaks, refSpread, CHG |
| 1060-1075 | poEstimate | Quick playoff end per category on the slot grid (used by `qOf`). | buildEvent0 (`qOf`) | roundMin |
| 1076-1092 | polish | Random swaps of two matches of a category (slot and court) when they lower the gap cost; respects max in a row, fixed orders, end matches, the soft window. Full cost recomputed at every swap. | buildEvent0 | tooEarly |
| 1094-1095 | refShort | Estimated matches that cannot get a referee of their category (used before tape refs exist). | buildEvent0 (`qOf`) | - |
| 1097-1100 | courtChanges | Category changes per court from S.matches (UI and delayTries). | delayTries, o:386 | schedDay |
| 1102-1103 | breakTeams | Teams with at least one gap of 3 slots or more. | buildEvent0 (`tryFull`) | - |

### 1j. Search driver and probes

| Lines | Name | Role | Callers | Callees |
|---|---|---|---|---|
| 1105-1113 | buildEvent | Public entry: syncDays, TE_MEMO, buildEvent0, then the relay post-pass for categories with longer pool matches; clears delay results. | a:48,319,388,395,400,620, m:157,179,183, o:459 (preview), o:730 (refMissing) | buildEvent0, relayPlan, relayApply |
| 1114 | strSeed | Seed from a string (djb2). | buildEvent0, rebuildPlayoffs | - |
| 1115-1196 | buildEvent0 | The search (see §2). Writes S.matches and `ev.report`. | buildEvent, relayPlan, probeStart, o:589 (capProbe), t:73 (probeWith) | makePools, poolsMatch, slotsOf, packPools, packTape, tapeOptions, autoSplit, poEstimate, polish, schedFrom, schedScore, idleCourts, poolBreaks, refShort, breakTeams, netOut, netAllow, strSeed |
| 1197 | DELAY_MAX, hmMin, minHm | Latest delay in minutes (150); 'HH:MM' and minutes conversions. | delayTries, a:290,291,293 | - |
| 1198-1203 | probeStart | Rebuild with one category starting later (snapshot and restore of fields). | findDelays | buildEvent0, TE_MEMO |
| 1204-1212 | delayTries | Up to 12 (category, later start) trials, categories involved in a compromise first. | findDelays | breakRuns, courtChanges, prefOut, poolMatches |
| 1213 | delayRun | The background search running now. | findDelays, o:395 | - |
| 1214-1232 | findDelays | Background search: 12 lite probes, then the 3 best as full probes, keeps 2 by `gain`. | a:388,397,400 | delayTries, probeStart, CHG |

### 1k. Lengths

| Lines | Name | Role | Callers | Callees |
|---|---|---|---|---|
| 1233 | mLen | Match length in ms (`m.dur` or `ev.slot`). | retimePools, placeFree, adjustPlan, mEnd, g, v | evById |
| 1234 | mEnd | Match end. | everywhere (12 internal, 25 external) | mLen |
| 1235 | overlap | Two matches overlap in time. | refBracketFixed, fillMissingRefs, fairness, m:400, g:70, v:119,123 | mEnd |
| 1236-1237 | fmtMinutes | Default minutes of a format. | roundMin, b3Shown | F |
| 1238-1240 | rKey | Round key ('f', 'sf', 'qf', 'early', 'cons') of a bracket match. | placePlayoffs, adjustPlan, absentTeam, o:253,257 | leftOf |
| 1241 | DIV_EV | WeakMap memo, division to event. | evOfDiv | - |
| 1242 | evOfDiv | Event of a division. | makePools, roundMin | DIV_EV |
| 1243 | isB3 | Format is a best of 3. | roundMin, b3Shown, t:86,101 | F |
| 1244 | b3Of | Tournament best-of-3 length. | roundMin, b3Shown | - |
| 1245 | roundMin | Minutes of a playoff round of a category. | placePlayoffs, poEstimate, poPriority, adjustPlan, absentTeam, a:512..514, o:260..268 | fmtMinutes, isB3, b3Of, evOfDiv |
| 1247-1249 | b3Shown | Best-of-3 length shown in settings (UI). | a:487, o:345, t:101 | fmtMinutes, isB3, b3Of |

### 1l. Playoffs

| Lines | Name | Role | Callers | Callees |
|---|---|---|---|---|
| 1250-1286 | placePlayoffs | Per category: brackets, `t0` = its pool end, home courts. Tries 3 category orders x hold/not hold (uncommitted fix), each through placeBracket. Keeps the lexicographic best `[unplaced, noRef, dayEnd, sumEnds, awayFromHome]`, renumbers QF/SF labels by time, sets `m.slot`. The `occ` parameter is unused. | schedFrom, rebuildPlayoffs | mkBracket, poSeeds, roundMin, rKey, prefOf, courtNo, placeBracket, rng |
| 1287-1294 | rebuildPlayoffs | Playoffs again from the frozen pool matches. | a:48,815,819 | slotsOf, strSeed, placePlayoffs, overHours |
| 1296-1306 | bracketTokens | Referee tokens of a bracket: eliminated pool ranks, `@` seeds, then W:/L: of each match; seeds with a bye; next-opponent map. | placeBracket, refBracketFixed | poQuotas |
| 1307-1315 | pickBracketRef | Picks the best free token for a bracket match (score L1310) and advances the tokens. | placeBracket, refBracketFixed | - |
| 1317-1326 | refBracketFixed | Referees for a bracket whose times are already set. | absentTeam | bracketTokens, pickBracketRef, overlap, courtNo |
| 1327-1387 | placeBracket | Places one bracket round by round on the fewest courts that end the round soonest (`run`, rank penalties `PEN`, `NOREF`), wave alignment (L1371-1374), strict and non-strict variants (`whole`), memoised `fit` (court hours, pauses, next day, after hours). | placePlayoffs | bracketTokens, pickBracketRef, courtWin, pauseHit, netOf, netMode, netAllow, prefOf |

### 1m. Checks after placement

| Lines | Name | Role | Callers | Callees |
|---|---|---|---|---|
| 1389-1412 | fillMissingRefs | Referee picker #N on S.matches: for each match with none, a free team (pool, then category, then other categories for pool matches only), fewest duties; for playoffs, as a last resort the `L:` seat of a previous match. | syncSwiss, absent3Plan, relayApply, adjustApply, absentTeam, a:402, g:118, m:402, t:162 | tooEarly, overlap, maybeIn, refBad, noRefM, syncBrackets, refCap |
| 1415-1439 | fairness | Rule report on the real schedule: max in a row (pool), ref cap, ref while playing, break runs (via `breakRuns` in tournament.js), conflict of interest. | g:107,109, o:474 | overlap, breakRuns, refCap |
| 1440 | applyFormats | Rewrites `m.fmt` of unplayed matches after a format change. | a:209,318,509,518,557, v:620 | poolFmt, fmtForRound, leftOf |

Helpers that live outside schedule.js but take part in scheduling: `refCap`, `refWide`, `MAX_BREAK`, `DEF_RULES`, `schedDay`, `dayTs`,
`dayIndex`, `sig`, `noRefM`, `refBad`, `maybeIn`, `syncBrackets` (model.js); `at`, `midnight` (utils.js); `breakRuns`, `overHours`,
`probeWith`, `fitLevers` (tournament.js); `capProbe`, `schedPreview`, `refMissing` (organizer.js).

---------------------------------------------------------------------------------------------------------------------------------

## 2. Pipeline of buildEvent, start to finish

```
buildEvent(ev, seedNum, pick)                                     L1105
 |- syncDays(ev); TE_MEMO = new Map()
 |- buildEvent0(ev, seedNum, DBG, pick, lite=false)               L1115
 |   1. drop ev's matches; divs = categories with >= 2 teams; makePools(d) unless poolsMatch(d)
 |   2. slots = slotsOf(ev) (slot grid, after-hours tail up to 400 slots); base = seedNum ?? strSeed(sig(ev))
 |   3. CANDIDATES (pool phase only, on the slot grid)
 |      a. 8 x packPools(rng(base*7919+i), early=i odd)                              L1123  (lite: 2)
 |      b. want = number of non-Swiss pool matches
 |      c. pickOrders(pool, T, k): every category permutation (<= 4 categories) or 30 shuffles (rng 4242+n),
 |         each run through packTape with a FIXED rng, dir 0/1, fill div/all; ranked by qOf; top 4 kept       L1125
 |      d. tapeOptions(...) -> ~100-300 option objects; packTape for each, SKIPPED when netAllow(ev) is set
 |         ('never' net mode: only packPools and the autoSplit tapes remain)                                 L1127 (lite: 1 in 3)
 |      e. autoSplit -> if a split exists: d.prefCourts temporarily = split, tapeOptions again with o.pref,
 |         packTape for each, prefCourts restored                                                           L1132-1135
 |   4. QUICK RANKING qOf(r)                                                                                L1137-1141
 |      poEstimate (playoffs as whole slot rows) + category changes on the grid + poolBreaks
 |      + refShort (tape: refs not drawn yet) OR real missing refs (packPools: refs already drawn)
 |      + idleCourts + wait; netOut; after-hours rows from slots[].over
 |      - drop layouts missing a pool match (unless it is the only one left)                                L1144
 |      - priority layouts (tape.pri) moved to priC, ranked apart                                           L1146
 |      - duplicates removed by a placement key; priC top 6; sort by q
 |   5. POLISH: top 10 tape layouts (lite 4) and every priC -> polish() then qOf again                      L1152-1153
 |   6. FULL BUILD tryFull(r, pb) on top 14 (lite 4) + priC:                                                L1158-1161
 |        r.refs()                         (tape: draws refs + evenRefs, once)
 |        schedFrom(ev, divs, slots, r, pb)
 |          -> pool matches (mkMatch), Swiss rounds reserved, ev.divCourts / ev.courtNet set (global)
 |          -> retimePools   (pool matches longer than ev.slot pushed later)
 |          -> pairRefs      (if rules.refPair)
 |          -> placePlayoffs (3 orders x hold/no-hold) -> placeBracket per category (strict and loose `whole`,
 |                            per round 1..k courts, wave alignment, pickBracketRef tokens)
 |        schedScore(...) -> e.score, e.parts; e.m = {end, changes, teams3, noRef, prefOver}
 |   7. SOFT variants: the same tape options with o.soft (Chris's sequences followed), packTape, polish, qOf,
 |      tryFull                                                                                               L1163-1165
 |   8. packPools insurance: its 3 best always get a full build                                              L1166
 |   9. RE-DRAWS (not lite), over full builds sorted by score:                                               L1168-1179
 |        first packPools entry: 16 (big: 8) new packPools draws, best 16 (or 4) built; 8 (4) playoff draws
 |        top 5 (big: 3) distinct tape options: 4 (2) packTape re-draws + polish + qOf + tryFull; 8 (4) playoff draws
 |        if no packPools entry was re-drawn: 8 more packPools draws, best 4 built
 |  10. best = lowest e.score; `pick` (a signature from the "Choices made" list) overrides it               L1180-1181
 |  11. alts: for end / teams3 / changes / noRef / prefOver, the best full build strictly better on that metric
 |      and "sane" (ends within 2 slots, not past closing unless no later)                                   L1183-1187
 |  12. schedFrom(best) again -> S.matches; ev.report {base, pb, me, alts, layout, opt, parts, ...}         L1188-1195
 |- post-pass: for each category with a pool match longer than ev.slot: relayPlan (buildEvent0 lite on a
 |  one-category scratch event, then placeFree among the frozen rest); applied if it ends sooner and its pools
 |  do not end later                                                                                          L1110-1112
 |- ev.report.delays reset (the UI then starts findDelays in the background)
```

Referees in the pipeline: pool refs are drawn in the packer (packPools inline / packTape `refs()`), levelled by evenRefs,
optionally paired by pairRefs (after retimePools); playoff refs are bracket tokens chosen inside placeBracket (pickBracketRef).
fillMissingRefs is **not** called by buildEvent. It runs only after edits (relayApply, adjustApply, absentTeam, absent3Plan,
syncSwiss) and from the UI (a:402, g:118, m:402, t:162). So the relay post-pass (relayApply) calls it, and a normal build does not.

Capacity and what-if probes, which all re-run the search:

| Probe | Where | What it runs | Snapshot/restore |
|---|---|---|---|
| capProbe | o:580 | buildEvent0 lite on a scratch event with placeholder teams (or makePools only when `dry`) | scratch event, S.matches kept |
| probeWith (fit levers) | t:71 | buildEvent0 lite/full with a mutation | fields of ev + S.matches |
| probeStart (delays) | L1198 | buildEvent0 lite (12x) then full (3x) | fields of ev + S.matches |
| refMissing | o:724 | **full buildEvent(ev, 3)** with another seed, cached by a key | JSON of S.matches and ev |
| schedPreview (18.91) | o:457 | full buildEvent on a JSON copy; the real Rebuild then runs it again | S.events/S.matches swapped |
| relayPlan | L864 | buildEvent0 lite on a one-category scratch event | scratch event |
| absent3Plan | L801 | absentTeam + placeFree | JSON of S.matches and ev |

Note: buildEvent0 does not run the relay post-pass, which lives in buildEvent. So capProbe, probeWith and probeStart measure a
different schedule from the real build whenever a pool has longer matches. refMissing uses seed 3 instead of the real seed.

---------------------------------------------------------------------------------------------------------------------------------

## 3. Places where two or more mechanisms do the same job

### 3.1 Pool packers (5 placers of pool matches)
| Mechanism | Lines | Time model |
|---|---|---|
| poolPass (dead) | 277-346 | slot grid |
| packPools (court-per-pool windows, greedy fill) | 406-479 | slot grid |
| packTape (tape cells, round-by-round), 9 families: columns, rect blocks (= a second implementation of packPools' idea, L534-546), free (`T:0`), share 1/2, pri, pair, soft, pref (autoSplit) | 496-631 | slot grid |
| schedFrom Swiss reservations (first free court index, `inRow` rest rule only) | 1011-1018 | slot grid |
| retimePools (pushes long matches) + buildEvent relay post-pass (relayPlan + placeFree) | 91-99, 1110-1112 | real time |
| placeFree (relay, adjust, absent3) | 825-857 | real time |
| adjustPlan keep-test (its own "does it still fit" rules) | 896-910 | real time |
| polish (moves matches after packing) | 1076-1092 | slot grid |

Pools with longer matches are handled by three successive mechanisms: grid packing that does not know the length, then retimePools,
then the relay post-pass.

### 3.2 Pool referee pickers (8)
| Picker | Lines | Rules |
|---|---|---|
| poolPass refs (dead) | 310-337 | pool +60 / category +20 / any -60, refCap uses per slot, refPreferBreak +25, long-gap +45... |
| packPools inline `consider` | 455-466 | pool 50 / category 0 / any -40, R()*2, -6 per duty, +4 played before, +3 plays after, -5 refs before, -8 outside its span |
| packTape `refs()` | 617-627 | **copy-paste of packPools' picker** (same weights) |
| evenRefs (levelling, BFS chains) | 347-373 | suits +4/+3/-5 |
| pairRefs (neighbouring courts share) | 992-999 | fewest duties keeps both |
| placeFree inline (pool teams only, first free) | 848-849, 853 | none |
| fillMissingRefs (tiers pool/category/others for pools, `L:` seat for playoffs) | 1389-1412 | fewest duties, `refDouble` as a last resort |
| syncSwiss / absentTeam clear refs, then fillMissingRefs | 136-137, 935-937, 961 | - |

Bracket referees have 3 more: bracketTokens + pickBracketRef (1296-1315), refBracketFixed (1317-1326), and fillMissingRefs' `L:` fallback (1408-1409).

### 3.3 Start-slot / start-time helpers
- `startSlot(d, p)` in packPools L409 and in packTape L500 (identical text), `st0` in tapeOptions L661 (identical), the inline copy in
  idleCourts L719. All four do `slots.findIndex(x => x.day > 0 || hm(x.t) >= st)` from `poolStartHM` / `divStartHM`.
- `tooEarly` / `tooEarly0` (L268-271) answer the same question per team.
- adjustPlan's own `from` check (L892, L905). placeFree has no start-time check at all (`now`/`o.from` only).
- Day open/close is computed inline in placePlayoffs L1252, placeFree L830, relayPlan L878, adjustPlan L913, schedScore L1054,
  buildEvent0 L1183. Court opening rules are coded 3 times: courtOpen 207-212, slotsOf 223-237 (`avail`), placeBracket `fit0` 1336-1345.
  placeFree and adjustPlan have none.

### 3.4 "Max matches in a row" checks (8)
packPools fill L443-445; packTape `tired` L557-559; placeFree `row` L834 (and L842); adjustPlan `row` L898; schedFrom Swiss `inRow`
L1013; polish cost L1087; violOf L243 (dead); poolPass `prun` L296 (dead); fairness L1420-1427 (report). retimePools does not
re-check after pushing matches.

### 3.5 Break / gap measures (6, and they disagree)
violOf (`idle > MAX_BREAK`, dead); poolBreaks L721 (`g >= 3` counts g-2, slot indexes); breakTeams L1102 (teams with a g >= 3 gap);
polish cost L1087 (`20*(g-2)^2`); packTape `urg` L594 (uses `ev.rules.maxBreak`); breakRuns t:30 (real start times, refs listed,
used by fairness and delayTries). `ev.rules.maxBreak` is read only by `urg` and by dead code. Everything else hard-codes 3 or `MAX_BREAK`.

### 3.6 Category-change counting (4)
schedScore L1036-1038 (by day and court on real matches); qOf L1138-1139 (on placed cells); courtChanges L1097-1100 (S.matches,
for UI and delayTries); packPools `divCh`/`lastDiv` L431 and packTape `lastDiv` (inline, partial).

### 3.7 Court count / court number (9 + 5 variants)
nC as `Math.max(1, ...slots.map(x => Math.max(...x.avail)+1))`: L407, L497, L658, L1039. `evCourts` L488 (max over days).
placePlayoffs L1251 (max of dayCfg). Smallest day: netAllow0 L391, autoSplit L637, netShort L400.
Court number parsing: `courtNo` L205, `num` in retimePools L95, placeFree L827, adjustPlan L889, `cn` in pairRefs L992 (parseInt),
inline in schedScore L1053.

### 3.8 Largest-remainder splitting (5)
netAllow0 L392-395; autoSplit 'never' branch L644-646; autoSplit normal branch L649-652; quotas L732-736; packTape `setShare` L575-578.

### 3.9 Bracket shape / round key (4)
mkBracket L757-775 (the real one); poPriority `first()` L708; poEstimate `bracket()` L1065. The left-to-key mapping
`left===2?'f':left===4?'sf':left===8?'qf':'early'` appears in poPriority L711, poEstimate L1067, rKey L1239, fmtForRound L727.

### 3.10 Scoring functions (9, each with its own units)
| Scorer | Lines | Units | Used for |
|---|---|---|---|
| poolPass score (dead) | 345 | mixed | - |
| packPools window `cost` | 433 | slots | choice of a pool's courts |
| packTape candidate `key` | 611 | lexicographic [class, rows left or share/urgency, distance] | which pool gets a free cell |
| packTape `choose` score | 570 | waited / left / si | which match of a pool |
| qOf | 1137-1141 | "points" (round = 100) | quick ranking, pickOrders, pruning |
| schedScore | 1032-1059 | points (round = 100) | final choice |
| placePlayoffs `score` | 1272-1273 | lexicographic [unplaced, noRef, dayEnd, sumEnds, away] | order x hold choice |
| placeBracket `run.cost` / `val` A vs B | 1359-1360, 1381-1382 | ms; lexicographic [-n, noRef, end] | courts per round, strict or not |
| findDelays `gain` / `ok`, buildEvent `sane`, relay acceptance | 1217-1218, 1184, 1111 | mixed | delays, alternatives, post-pass |

qOf and schedScore rank the same candidates with different terms. qOf has no netCh, prefOver, outRef, seqInv, bigEarly or divEnd
per real end, and it counts refs differently for packPools and for tape layouts. The quick ranking can therefore prune what the full
score would pick, and the code works around that with "insurance" builds (L1166, L1178).

### 3.11 Sandboxes (snapshot, mutate, rebuild, restore): 7 copies
relayPlan L866-870, absent3Plan L810/821, probeStart L1199-1202, probeWith t:71-76, capProbe o:580-600, refMissing o:729-731,
schedPreview o:457-461. They save different subsets of state (`report`, `divCourts`, `courtNet`, `schedSig`... or full JSON).

### 3.12 Per-pool sequence rules (3 encodings)
Generation: `autoPairs` sets `ord` and `tail`. Packers: poolPass `tail`; packTape computes `tailAt`/`tailFrom`/`soft`/`win` again
(L516-517) and `choose.endOk`. Polish enforces `tl`/`sw` (L1079-1082). schedScore measures `seqInv`/`bigEarly` (L1045-1048).

---------------------------------------------------------------------------------------------------------------------------------

## 4. Dead or unreachable code

| What | Lines | Evidence / consequence |
|---|---|---|
| `poolPass` | 277-346 (70 lines) | No caller anywhere (js/, tests). File header L6-11 still describes it. |
| `improve`, `violOf` | 239-265 | Only reached from poolPass. |
| `ev.rules.refPreferBreak` | used only at L323 (poolPass) | **The UI toggle "Give referee duty to teams with 2 breaks in a row" (o:367, a:199) has no effect.** |
| `ev.rules.maxBreak` | L326 (dead), L594 (packTape share `urg`) | Effectively a constant. Elsewhere it is `MAX_BREAK` or a literal 3. |
| `bracketSeeds` | 750-756 | No caller. |
| `fairness` `len`, `src`, `chain`, `void chain` | 1431-1435 | Computed and discarded. |
| Duplicate comment line | 1413-1414 | Same sentence twice. |
| Misplaced comment | 776-782 | absentTeam's doc sits above `guarantee`. |
| packTape `colOf` | 553 | Never read. |
| packTape `shN.get(j) * 0` | 611 | Multiplied by 0. `shN` is still allocated with an R() call per candidate (consumes randomness). |
| packTape `o.strictPref` | 609 | Never set by anyone. |
| tapeOptions `else if` shuffles with `R` | 680 | Both callers always pass `pickOrders`, so this branch never runs. The `R` parameter is unused. |
| packPools `run`, `last` maps | 436, 447 | Written, never read. |
| placePlayoffs `occ` parameter | 1250 | Never read (rebuildPlayoffs passes null). |
| `m.slot` on matches | 1009, 1016, 1284 | Written, read nowhere in js/. |
| `ev.report.viol`, `ev.report.over: false` | 1195 | `over` is always false at build (only rebuildPlayoffs computes it). Check the UI before removing. |
| DBG blocks in buildEvent0 | 1139, 1153-1155, 1159, 1165, 1189 | Test-only (`window.SCHED_DEBUG`). Keep, but behind one helper. |
| Last-resort keep of a layout that misses pool matches | 1144 (`&& cands.length > 1`) | Reachable only when every layout misses matches. The kept schedule then silently drops pool matches (a hard rule). |

UI code living in schedule.js (not dead, but not scheduling): relayCard (HTML), pauseText, parseCourts, fmtCourts, prefClash, prefOut,
netShort, courtOpen, fitDayToCourts, b3Shown, applyFormats, fairness, courtChanges.

---------------------------------------------------------------------------------------------------------------------------------

## 5. Magic weights and where they interact

### 5.1 Full score (schedScore L1056), in points (one slot row = 100)
| Term | Weight | Owner's order |
|---|---|---|
| netOut (match on another net's court, 'never') | 3000 | hard |
| overRows (rows past closing) | 1000 | hours |
| noRef (pool matches without ref) | 500 | 4th: refereed |
| changes (category changes on a court) | CHG = 190 | 5th: court changes |
| netCh ('few' only) | 150 | - |
| endRow (end of the day, in rows) | 100 | 2nd: finish early |
| breaks (gap rows beyond 2) | 45 | 6th: fair breaks |
| prefOver (outside preferred courts) | 30 | - |
| divEnd (sum of category ends, rows) | 8 | 3rd: finals early |
| minor, capped at 80: netCh x10 (mode off), idle x5, outRef x3, refSpread x2, wait x10 | <= 80 | tie-breakers |
| seqInv x0.5 + bigEarly x10, capped at 80 | <= 80 | sequences |

**This conflicts with decision 1.** A missing referee (500) outweighs finishing 4 rounds later, and one court change (190) outweighs
finishing almost 2 rounds later. Category finals (divEnd x8) weigh 1/12 of a round, below breaks and preferred courts.
Max matches in a row and team/court clashes are not scored at all. They are assumed to hold by construction, and §6 shows they do not
always hold.

### 5.2 Quick score (qOf L1141)
netOut 3000, rows past the first after-hours slot 1000, estimated last end x100, sum of category ends x8, changes x CHG,
poolBreaks x45, refs x500 (refShort for tapes, real noRef for packPools), min(80, idle x5 + wait x10).
It interacts with schedScore through pruning: the top 14 by q get a full build, so any term missing from qOf (net changes, prefOver,
sequences, real playoff placement) is invisible at the pruning step.

### 5.3 Pool phase weights
- packPools window cost L433: `idle*0.1 + s0 + ceil(M/k)*(1.34 if ordered and wider) + (k-k0)*1.5 + netCh*NETW + divCh*0.2 + near*0.05`,
  with NETW = 25 in 'few' mode and **2.5 otherwise**. A net change then costs 2.5 slots, which contradicts decision 4.
  The extra court is allowed only when the pool would end after `target` (L428).
- packTape `choose` L570: `waited*1 + left*0.6 - si*0.01`, +20 if a team would sit out a 3rd round. Window `win = max(4, cap+1)`.
- packTape free-cell key L611: class (0 same category / 1 free / 2 other) + 1.5 if outside preferred courts; then rows left or the
  share urgency (`urg*100`); then court distance. `o.pair` for pools of 7 or more.
- polish cost: +500 if a round cannot referee itself (`nT - 2*rowN < rowN`), +1000 per max-in-a-row break, `20*(g-2)^2` per gap;
  `80*L` iterations.
- Pool referee picker (packPools / packTape): pool 50, category 0, other -40, R()*2, -6 per duty, +4/+3 next to its own matches,
  -5 back-to-back duty, -8 outside its span. evenRefs suits: +4/+3/-5, guard 300.

### 5.4 Playoff weights
- placePlayoffs lexicographic `[unplaced, noRef, dayEnd, sumEnds, away]`: **noRef ranks before the end of the day**. This contradicts
  decisions 1 and 2.
- placeBracket per round: PEN by court rank: 0 (home); `min(slot, len0) - 1 min` (free court); +30 min (court asked by another
  category, or another net when the mode is off); `max(2 slots, len0+slot)` (court claimed by a later category, or another net in
  'few' mode). `NOREF = len0 + slot` per match without referee: **a match waits one wave rather than start without a referee**, which
  contradicts decision 2. The alignment step accepts a wave only if it has no more missing refs. Past closing: `4*slot + overrun`.
  Strict vs loose: B replaces A only if it places more, or has fewer without ref, or ends a whole slot sooner.
- pickBracketRef L1310: -80 conflict of interest, R()*2, -10 per duty, +30 loser token, +50 bye seed in round 1, -45 if its own match
  of the round still waits.
- With netMode off, another net height costs 30 min per match on courts in placeBracket (rank 2), and the pool phase charges 2.5 slots.
  Both contradict decision 4.

### 5.5 Search budget constants
8 packPools draws; T0..T0+3, T1, T1+1 heights; 30 shuffles (rng 4242+n) when 5+ categories; 4 best permutations; top 10 polished; top
14 built; 6 priority layouts; 5 (big 3) re-drawn tape options x 4 (2); 8 (4) playoff draws; 16 (8) extra packPools draws, best 16 or 4;
`big = want > 150`; `want < 200`. Lite: 2 packPools, 1 tape option in 3, top 4. Fixed loops: slotsOf 400 slots, fit0 400 steps,
poEstimate 400, retimePools 6 pauses, placeFree candidate times only until `day0 + DAY`.

### 5.6 Delay suggestions (findDelays L1217)
`gain = rows saved*100 + changes saved*CHG + teams3 saved*60 + noRef saved*500 + prefOver saved*30 - 10 per slot of delay`,
threshold 50, accepted only if nothing gets worse. `teams3` (teams with a long gap) has no counterpart in schedScore, which counts
`breaks` rows at 45 each.

---------------------------------------------------------------------------------------------------------------------------------

## 6. Hard-rule enforcement matrix (where each rule is enforced, and the gaps)

| Rule | Pool packers | Swiss reservation | retimePools | pairRefs | Playoffs | placeFree | adjustPlan keep-test | Checked after? |
|---|---|---|---|---|---|---|---|---|
| Team not twice at once | yes (busyAt) | teams unknown | yes | yes | tokens | yes | yes | fairness (refs only); no validator in buildEvent |
| Court not twice at once | yes | own `occ` indexes | yes | n/a | free[] per court | yes | yes | no |
| Referee free | yes | none reserved | yes (ref included) | yes | tokens | pool only | ref dropped | fillMissingRefs, refBad |
| Max in a row | yes | inRow only | **not re-checked** | n/a | not a rule | pool only | pool only | fairness |
| Pauses | slot grid | slot grid | yes (6 tries) | n/a | fit0 | yes | yes | no |
| Court hours (per court, closing) | slot grid | slot grid | **no** | n/a | fit0 | **no (only courts <= count, until day0 + 24 h)** | **start only** | overHours (closing only) |
| Team / pool start time | tooEarly | **no** | n/a | n/a | t0 after pools | **no** | yes | no |
| Every pool match placed | dropped layouts | yes | n/a | n/a | unplaced counted | "never left out" fallback | n/a | L1144 last-resort gap |

Owner decision 2 (playoff referee from another category when the category has nobody): not implemented. fillMissingRefs gives
other-category teams to pool matches only (`evT` is empty for playoffs, L1399), and placeBracket waits for a referee (`NOREF`).

---------------------------------------------------------------------------------------------------------------------------------

## 7. Performance

Measured with `/tmp/claude-0/clean/prof.js` (wrapped globals, inclusive times, second run after a warm-up), `prof2.js`, `prof3.js`
and `cpu.js` (CDP sampling profiler).

| Tournament | Teams / courts | buildEvent | Candidates | Full builds | packTape calls (ms) | schedFrom (ms) | polish (ms) |
|---|---|---|---|---|---|---|---|
| Test 1 VRS22 | 50 / 10, slot 45 | **2113 ms** | 393 | 103 | 1232 (1078) | 104 (413) | 52 (331) |
| testx | 41 / 10 | **2454 ms** | 525 | 107 | 1704 (1652) | 108 (371) | 56 (119) |
| testfacile1 | 41 / 10 | **1529 ms** | 457 | 105 | 1470 (1092) | 106 (193) | 54 (15) |

packTape calls by family (VRS22 / testx / testfacile1): columns 864/576/576, priority 208/192/72, autoSplit 0/824/712,
pickOrders 76/16/24, rect 48/48/48, soft 24/40/30, share 8/4/4, free 4/4/4. Full builds by family on VRS22: soft 40, pri 30,
share 13, col 9, pools 7, rect 4. Winners (`/tmp/claude-0/clean/win.js`): VRS22 a priority column layout (`pri [0,2,0,0]`); testx a
priority + autoSplit + soft layout; testfacile1 an autoSplit + soft + pair layout. No packPools, rect, share or free layout won.
In testx and testfacile1 the winning score was reached by 2-3 full builds with the same layout (playoff re-draws that change nothing),
so some of the ~105 full builds are duplicates. `ev.report.opt` (L1195) does not record `pri`, `pref`, `soft` or `pair`, so the
report does not say which family won.

Other costs:
- `lite` buildEvent0: 385-546 ms. findDelays (12 lite + 3 full probes, background): **7.1-9.2 s** of CPU per build.
- refMissing (one full build, synchronous on the click that lowers referee courts): 1.5-2.2 s.
- Rebuild from the 18.91 preview costs two full builds (preview, then the real build). The preview result is not reused.
- adjustPlan 2-3 ms, relayPlan 26-84 ms, fillMissingRefs 3-9 ms.

Hot spots (CPU profile, 3 builds, self time): packTape body 598 ms; polish `cost` 351 ms (full recomputation per swap, O(L^2) per
category); packTape L587 / L531 / L597 (`remRows` inside a sort comparator, each call doing `startSlot` = `slots.findIndex` over 400
slots; `j.fits` filtering every cell with `startSlot`; `next`/`choose` recomputed); tooEarly 197 ms even memoised (nested Maps, with
`midnight`/`at` 145 ms below it); placeBracket `run`/`fit`/`whole` ~350 ms; pickBracketRef 177 ms; planOk 65 ms (called through
planOf for every poolMatches/isSwiss); poolMatches called 13-15k times per build (never memoised); GC 786 ms (Sets per slot, arrays
per candidate, JSON copies); dedupe key `keyP` 62 ms (string of every placement, sorted).

Cheap wins without behaviour change: memoise poolMatches/poolSpec/planOf per build; precompute `startSlot` per (d, p) once; incremental
polish cost; precompute `nC`/`dayOpen`; skip the autoSplit family when it duplicates the plain family; reuse the preview build on
Rebuild.

---------------------------------------------------------------------------------------------------------------------------------

## 8. Proposed target architecture: one mechanism per job

Principle: three layers. (A) **model**: what to play (pools, pairs, brackets, lengths); keep it. (B) **resources and rules**: one
calendar, one occupancy ledger, one validator, used by every placer. (C) **placement and search**: one pool packer with presets, one
referee assigner, one playoff placer, one objective, one search driver, one sandbox. Editors after generation reuse (B) and (C).

It stays plain scripts sharing globals. Either one file with numbered sections, or `js/sched/*.js` loaded in this order by index.html.
Public names used by other files stay the same (buildEvent, rebuildPlayoffs, fillMissingRefs, placeFree users, poolMatches, mEnd...).

### 8.1 Modules
| # | Module | Content | Status |
|---|---|---|---|
| S1 | `pools-model` | specFor, planIdeas, minOf, coverAll/uncoverAll, autoPlan, makePools, poolsMatch, planOk, planOf, ownPools, poolSpec, isSwiss, swiss*, halves, crossPairs, SEQ_DEF, SEQ_4G, poolQ, autoPairs, poolPairs, poolMatches (**memoised per build**), poolOrd, lengths (fmtW, scaleLen, catLen, poolLen, poolFmt) | keep; memoise only |
| S2 | `brackets-model` | seedOrder, rFmt, fmtForRound, leftOf, **one `roundKey(left)`**, **one `bracketShape(N)`** (used by mkBracket, poPriority, poEstimate), quotas, poQuotas, poSeeds, tierRank, mkBracket, guarantee, fmtMinutes, rKey, isB3, b3Of, roundMin | keep; merge the duplicate shape/key code |
| S3 | `calendar` (new) | `cal = calendar(ev)` built once per build: days, per-court windows, pauses, closing, after-hours rule, `cal.slots` (today's slotsOf), `cal.nC`/`cal.minC`, `cal.courtNo`, `cal.fit(court, t, len)` (from fit0), `cal.startSlot(d, p)`, `cal.teamFrom(team, ref)` (from tooEarly) | new, assembled from slotsOf, courtWin, courtOpen, pausesOn, pauseHit, fit0, the startSlot copies, tooEarly |
| S4 | `ledger` (new) | intervals per court and per team (role play/ref); `canPlay(m, c, t)` (court, both teams, max in a row, start time, net block), `canRef(team, m)` (ref cap, not playing), `add/remove`; `validate(ms)` gives the hard-rule violations (§6 columns) | new; replaces the 8 max-in-a-row checks and the ad hoc busy lists of placeFree/adjustPlan/retimePools |
| S5 | `refs` (one assigner) | `assignPoolRefs(ms, ledger, opt)`: tiers pool, category, other categories (when refWide or needed); one score (stays at its court, fewest duties, no back-to-back duty, optional refPreferBreak); `level` pass (evenRefs) and `pair` pass (pairRefs) as options. `assignBracketRefs`: tokens, then a free team of the category, then a free team of another category, else none (decision 2). `fillMissingRefs(ev)` = the same functions on S.matches | merges 8+3 pickers |
| S6 | `pool-order` (new, decision 3) | per pool, given k matches per round: an order with the fewest rounds that keeps the rest rule, leaves a pool referee free each round (unless refWide) and keeps the standard last round. Small search (pools <= 9, <= 36 matches), cached by (n, k, spec) | new; replaces the tail/soft/win logic spread over autoPairs, packTape, polish and schedScore |
| S7 | `pool-pack` (one packer) | packTape's engine (cells, then round-by-round fill) with **presets** instead of free flags: blocks (absorbs packPools and `rect`), columns, free, share, priority, preferred/auto split. Match length in slots (`ceil(len/slot)`), so long pools are packed correctly and retimePools and the relay post-pass go away. Uses cal + ledger. polish becomes an incremental local search inside it | rewrite around the existing engine |
| S8 | `playoffs` | placePlayoffs (orders x hold) and placeBracket (round waves, strict/loose) kept, on `cal.fit` and the ledger; NOREF removed; referees through S5; court-rank penalties tied to the objective (net change = tie-breaker when the mode is off) | keep structure, re-wire |
| S9 | `objective` (one scorer) | `objective(ev, ms, ctx)` returns a vector in decision order: `[hardViolations, rowsPastClosing, endRow, finalsEnd (per category, max then sum), noRef, courtChanges, netChanges (weight by mode), breakRows, minor...]`. A new option `ev.rules.keepCourts` swaps courtChanges ahead of endRow. One comparator; a scalar form only for display. The quick estimate is the same function with poEstimate playoffs. findDelays, alts and the relay acceptance read the same vector | replaces 9 scorers |
| S10 | `search` | buildEvent: option generation (deduplicated presets), quick evaluation, pruning by the same objective, full builds, re-draws, under one **budget** (evaluations or ms; `lite` is a smaller budget). `simulate(ev, mutate, opt)`: one sandbox for capProbe, probeWith, probeStart, refMissing, schedPreview, relayPlan, absent3Plan | rewrite of buildEvent0's control flow |
| S11 | `edits` | placeFree (on cal + ledger, so court hours and team start times hold), relayPlan/Apply, adjustPlan/Apply, absentTeam, absent3Plan, rebuildPlayoffs, syncSwiss | keep behaviour, re-wire |
| S12 | `sched-ui` | relayCard, pauseText, parseCourts, fmtCourts, prefClash, prefOut, netShort, courtOpen (a wrapper on cal), fitDayToCourts, b3Shown, applyFormats, courtChanges, fairness (a wrapper on ledger.validate + breakRuns) | move |

### 8.2 Data flow
```
ev --S1/S2--> pools, pair lists (S6 orders), brackets
   --S3-----> cal (slots, fit, start times)          ledger = S4(cal, rules)
S10 search:  for preset in options(budget):
               placed  = S7.pack(preset, cal, ledger')     // pool matches only, lengths in slots
               q       = S9.objective(placed + S2 estimate)
             top-k by q:
               ms      = placed -> matches; S5.assignPoolRefs; S8.placePlayoffs (S5.assignBracketRefs)
               v       = S9.objective(ms); assert S4.validate(ms) is empty
             best = min v (or the pick) -> S.matches, ev.report (v, alternatives from the same vectors)
edits (S11): ledger from the frozen matches -> placeFree / adjust / relay -> S5.fillMissing
```

### 8.3 Order of work (each step testable on its own)
0. **Safety net** (no app change): one corpus runner over tests/fixtures (2), vrs.json (3) and the audit scenarios
   (/tmp/claude-0/audit/*). It prints for each case RT.sig, the metric vector (end, category ends, noRef, changes, net changes,
   breaks), a hard-rule validator report (§6 columns) and the time. Record the baseline. Steps 1-3 must keep RT.sig byte-identical,
   so tests/golden.json stays valid. Later steps compare vectors: no new hard violation, and no case worse in decision order unless
   explained.
1. **Delete dead code** (poolPass, improve, violOf, bracketSeeds, `chain`, colOf, `strictPref`, the tapeOptions `R` branch, packPools
   `run`/`last`, the placePlayoffs `occ` parameter, the duplicate comment; move absentTeam's comment). Keep the `shN` R() draw, or
   golden changes. Expect an identical sig.
2. **Extract shared helpers with no change**: startSlot (one per build), courtNo, courtCount(max/min), roundKey/bracketShape, largest
   remainder, the max-in-a-row count, one `simulate` sandbox, memoised poolMatches/planOf. Expect an identical sig and a faster build.
3. **Validator + objective vector, read-only**: compute S9 next to schedScore and log both in DBG. Show on the corpus where the two
   rankings disagree. Expect an identical sig.
4. **Switch the choice to the objective vector** (decision 1, decision 4 for net changes, `keepCourts` option, UI toggle) for the full
   ranking, then for qOf. The schedule changes; review it against the vectors.
5. **Playoffs**: remove NOREF waiting, reorder the placePlayoffs score (end before noRef), and add the other-category referee tier
   (decision 2). Check with the audit/playoffs scenarios.
6. **One referee assigner (S5)**: replace packPools'/packTape's copies, evenRefs, pairRefs and the fillMissingRefs pool path; wire
   refPreferBreak (or remove the toggle; owner's call).
7. **Calendar + ledger (S3/S4)** under placeFree, adjustPlan, placeBracket and the Swiss reservation. This fixes the court-hours and
   start-time gaps of §6. Check with the adjust/relay/absent scenarios.
8. **Duration-aware packing** (lengths in slots in S7), then remove retimePools and the relay post-pass in buildEvent. Probes then
   measure the same schedule as the real build.
9. **Pool order optimiser (S6, decision 3)**, feeding S7; then remove the soft/tail/win special cases and the polish sequence rules.
10. **One packer**: fold packPools into the blocks preset if the corpus shows no loss; prune the families that never win (count the
    winners on the corpus first); replace the fixed counts with a budget. Target: buildEvent under 1 s on vrs.json.
11. **Move the UI helpers** (S12); reuse the preview build on Rebuild; run refMissing through `simulate` with the real seed.

### 8.4 Questions for the owner
- "Give referee duty to teams with 2 breaks in a row" (refPreferBreak) has done nothing since poolPass stopped being called. Should it
  come back in the new referee assigner, or be removed?
- `rules.maxBreak` (2) is not editable and is mostly ignored. Should "3 breaks in a row" stay fixed?
- With decision 2, a playoff match starts without a referee rather than wait. May an eliminated team of the same category referee a
  match that decides its own seeding (conflict of interest -80 today), or is "none" better?
- Budget: is about 1 s for a full build acceptable, and should the background delay search stay?
- golden.json will have to be re-recorded (`--update`) from step 4 on. Who approves the new reference?

---------------------------------------------------------------------------------------------------------------------------------

## Critic additions

Corrections to this map, checked against `js/schedule.js` (working tree, 1441 lines) and its callers. "[bench]" = seen in the new
stress baseline (`/tmp/claude-0/clean/bench-base.json`, 382 scenarios with after-build operations; spec.md "Critic additions" K5
has the numbers).

### M1. §3.2 Pool referee pickers: corrections

- placeFree inline (now 849, 853-854): "pool teams only, first free" also means **no `tooEarly`, no `lateRefs`, no `refCap`, no
  `maybeIn`**. For a Swiss round it picks a team of the same Swiss pool, which may be in that round (TEAM_MAYBE [bench] `e-swiss-odd`
  relay and adjust).
- packPools `consider` (458-465) and packTape `refs()` (621-624): the "any" tier (-40) takes teams of Swiss pools and of other
  categories **before** the Swiss rounds are reserved (schedFrom 1011-1018) and before any playoffs exist. Nothing later checks
  them against their own category's undecided seats. This is the source of most build-level TEAM_MAYBE / REF_PLAYS [bench].
- fillMissingRefs 1401: `!maybeIn(m).has(t)` tests the seats of the match being refereed only, not the candidate's own category's
  overlapping bracket / Swiss seats.
- syncSwiss 137: frees the new pair's referee duties only for matches with `x.start === m.start` (not overlap).
- pairRefs 992: `cap = Math.max(2, refCap(ev))` ignores refCourts 1 (reachable: refMissing organizer.js:729, stepField actions.js:490).
  [bench] `e-refpair-rc1` and 10 random scenarios: REF_OVERCAP in the build itself.
- Swiss round 1 (teams known at build time) gets no referee from the generator, and buildEvent never calls fillMissingRefs.

### M2. §4 Dead code: add

| What | Lines | Evidence / consequence |
|---|---|---|
| `m.rs` | 840 (placeFree), 901 (adjustPlan) | No such field (the referee seat is `m.refSpec`). The "wait for the referee seat's feeder" part of both is dead, so a moved playoff match can be refereed by `L:x` before x ends [bench]: REF_EARLY in relay 135 sc, adjust 235 sc. |
| `rng(Date.now() % 100000)` in absentTeam | 981 | Not dead, but the only random draw not tied to the seed: the redrawn bracket's referees differ from run to run. |

### M3. §5.4 Playoff weights: add

- placePlayoffs / placeBracket keep **one free-from pointer per court** (`free0` 1253-1254, `F[c]` 1354). A playoff match never goes
  into a hole that comes before a later match on the same court. Holes left by the pool phase stay empty even when a final could
  start there, which works against the owner's "finals as early as possible".
- rebuildPlayoffs reads `ev.courtNet` (1267) as `placePlayoffs` wrote it **after** the last playoffs (1280), and the `ev.divCourts` of
  the last full build (1329). [bench] op `po`: the playoffs rebuilt alone differ from the build's in 38 of 382 scenarios.

### M4. §6 Hard-rule enforcement matrix: corrections and two missing columns

Corrections to existing cells:
- placeFree "Team not twice at once: yes" → **yes, except the fallback at 853** ("never left out: after everything on its court")
  which ignores teams, pauses, court hours and the day end [bench] TEAM_TWICE (adjust 26 sc), PAUSE.
- placeFree court hours: candidates stop at `day0 + DAY` of the match's **original** day (843), so a match never moves to another day
  (LATE_DAY relay 39 sc, adjust 59 sc).
- placeFree referee: "pool only" → pool matches only, from its own pool, no start time / lateRefs / refCap; playoff referee seats
  are not re-picked (`refSpec` kept).
- adjustPlan keep-test "Max in a row: pool only" → pool only **and looking back only** (`row` counts matches ending at s; a kept match
  lengthened in place is not checked against the kept match after it). [bench] adjust MAX_IN_ROW 116 sc.
- adjustPlan keep-test Swiss order: only against moved earlier rounds (907), not against kept ones lengthened [bench] SWISS_ORDER.
- adjustPlan keep-test referee seats: the kept match's `refSpec` is not checked against its (possibly moved) feeder.
- "Team / pool start time": placeFree **no** (no tooEarly at all: team notBefore, lateRefs, day-1 category / pool start) [bench]
  START_AT relay 46 sc, adjust 60 sc; NOT_BEFORE relay 5 sc. The adjust keep-test checks the pool / category start (900, 906) but
  not the team `notBefore`.
- Swiss reservation: also ignores `netAllow` ('never' nets) and preferred courts (first free court index, 1015), and counts rounds
  in a row by slot index (`inRow`, 1013), not real time [bench] swiss MAX_IN_ROW 1 sc once the teams are named.

Missing columns:

| Rule | absentTeam (merge / morning / ref replacements, bracket redraw) | fillMissingRefs |
|---|---|---|
| Team not twice at once | replacements: checked by time; redraw: seats only | `busyT` by name |
| Court not twice at once | **redraw: no** (new round lengths in old slots, 968-978) [bench] COURT_CLASH absent 31 sc, absent3 11 sc | n/a |
| Referee free | refs cleared then fillMissingRefs | `busyT` by name; `maybeIn` of the refereed match only |
| Max in a row | **no** (942, 946, 952-956) [bench] absent MAX_IN_ROW 54 sc | n/a |
| Court hours / day end | redraw keeps old slots | n/a |
| Start times | replacements: not checked | `tooEarly(t, start, true)` |
| Undecided seats of the candidate's own category | n/a | **no** [bench] fill TEAM_MAYBE 11 sc |

### M5. §2 Pipeline / caller contract: add

- `tooEarly` (268-273), `mLen` (1233) and `roundMin` via `evOfDiv` (1242) look the event up in `S.events` by id or by division object.
  A build on a copy only works while the copy is pushed into `S.events` (relayPlan 868, capProbe organizer.js:583, schedPreview
  organizer.js:457), and `tooEarly` still resolves a team through `S.teams[t].ev`, i.e. the **original** event (relayPlan's copy
  has id `ev.id + 'rl'`).
- `pinLen(ev)` (actions.js:484) is the caller-side half of adjustPlan: it pins `dur` before a slot change so played / live matches
  keep their length.
- `ev.poDaySet` (actions.js:487,593,595; organizer.js:572): with several days and no explicit choice, the UI sets `poDay = 1`.
- buildEvent's relay post-pass (1108-1111) accepts a relay when it ends sooner, without any hard-rule check; it goes through
  placeFree, so every placeFree gap above can appear in a plain build (likely source of the build-level REF_EARLY, 14 sc).
- `sigOf` (1157) includes `full.length`; `pick` (1181) silently keeps the best schedule when the signature is not found. The
  alternatives in `report.alts` are not checked for hard rules [bench] pick 5 of 109 break one the best does not.
- `fairness()` (1417-1428): "in a row" = consecutive distinct start times of the whole event that day, `refcap` = duties with the
  same start, days by `midnight()` not `schedDay`. grid.js:107-109 diffs it before / after a move.

### M6. §8.3 Order of work: add a gate

Each step must keep `TZ=America/Toronto node tests/stress.js --selftest` green and must not raise any count of
`/tmp/claude-0/clean/bench-base.json` (`node tests/stress.js --label stepN`, then compare `summary.byRule` and the per-op
`ops.fails`). The steps that rewrite placeFree, adjustPlan, absentTeam and fillMissingRefs should bring the `OP:*` families to 0.
