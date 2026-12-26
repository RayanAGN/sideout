# Sideout 18.152: audit findings, clustered by root cause

81 notes from 12 lenses (told-truth and random-sweep were interrupted: 5 drafts without commands, 1 note) make 28 clusters, ranked by the owner's order.
No auditor's note was verified by another. Here 8 clusters were spot-checked on 18.152 with one build each (REF-2 needs two), all 8 reproduced; 3 of them were
built once more on the work copy (/home/user/sideout-work at b54d64d). Outputs: /tmp/claude-0/s/044065882602/scratchpad/cluster/*.txt. Everything else is UNVERIFIED.
Changes not yet published: (a) a rest is one whole match or a pause the organizer set, the 15-minute late start is gone (applied « pending Rayan's answer »);
(b) the playoff placer fills holes left on a court; (c) tighten keeps a strict pool order. « a/b/c expected » = read from the change, not observed.
Specs are gen.js specs unless « tool.js » is written (after-tools/tool.js, same spec plus one tool). Paths are relative to /tmp/claude-0/s/044065882602/scratchpad/audit/.

| # | Cluster | Severity | Notes merged | a/b/c or open | Spot-check |
|---|---|---|---|---|---|
| 1 | The build breaks a fixed pool order (typed, or Chris's pool of 4) | major | MC-1 | c expected | not checked |
| 2 | A tool changes a typed pool order and no rule notices | major | AT-4 | open | reproduced |
| 3 | « Never change nets »: blocks laid out without court hours or asked courts | major | CN-1, CN-3 | open | reproduced |
| 4 | « Redo this category only » moves matches under way | major | AT-3 | open | unverified |
| 5 | The promise of 4 matches where it cannot be kept (3 teams, an absent team) | question | FO-8, AT-8 | owner | unverified |
| 6 | A 15-minute late start used as a rest: courts off the grid, referees lost | major | FT-1, CE-5, MC-7, TS-4, FO-5, REF-1, TS-3, CN-4, CR-3 | a expected | not checked |
| 7 | Two categories in playoffs at once: one's next round takes the other's courts | major | MC-2, CE-1, TS-2, FO-2, CR-2 | b expected | not checked |
| 8 | Inside a bracket a match waits beside an idle court (play-in, wave) | major | CE-2, MC-6, FO-4, PO-5, RS-1 | open (b: one case gone) | reproduced |
| 9 | A pool is not played in the fewest rounds (9; 7+7; 8+8+8; 6 beside 45 min) | major | CE-3, FO-1, TS-1, FT-2, MC-4 | open | reproduced |
| 10 | Chris's order of a pool of 4 on two courts costs a round | question | MC-3, FT-4 | owner | unverified |
| 11 | The default bracket takes everyone and pushes small days past closing | question | FT-5 | owner | unverified |
| 12 | « A few matches without a referee (up to 4) » changes nothing | major | REF-2 | open | reproduced |
| 13 | « Adjust » after the start: idle courts, rounds out of order, later end | major | AT-1 | open | mechanism seen |
| 14 | A consolation match waits for the end of the main round (and the reverse) | major | CR-1, PO-1, PO-6, TS-5, PO-3 | open | reproduced |
| 15 | A bracket placed again by a tool is not the build's bracket | major | AT-2 | open | unverified |
| 16 | Several days: day 1 is not filled, a pool spills to the next morning | major | CN-5, TS-6 | open + owner | unverified |
| 17 | The « court per pool » layout ignores asked courts | major | CN-2 | open | reproduced |
| 18 | Playoff wave: two free teams cover 3 of 4 courts | major | REF-3, FT-7, PO-4, CR-5 | open | unverified |
| 19 | Semi-finals and final refereed by teams out since the pools | major | REF-4 | open | unverified |
| 20 | Uneven duties: a pair of courts is never split or merged | minor | CR-6, REF-6, AT-7 | open | unverified |
| 21 | « Each team takes 2 courts » against « a pool referees itself » | question | CR-7, REF-7, REF-8, FO-6 | owner | unverified |
| 22 | « Pool in 3 sets » is rarely offered | major | AT-5 | open | unverified |
| 23 | Pools that share courts do not keep them | major | CR-4, FT-6, REF-5, CE-6, CN-6 | open (a: one trigger) | seen in passing |
| 24 | Blocks not in category order; a lone category on the last courts | major | MC-5, CN-8, FT-8, FO-7, PO-7 | open | seen in passing |
| 25 | Which court a playoff match takes (far court, final on the 2nd court) | cosmetic | PO-7, PO-8 | open + owner | unverified |
| 26 | « Limit net changes » once the day is late either way | question | CN-7 | owner | unverified |
| 27 | The forecast is not the end of the schedule generated | major | FT-3, CE-4, PO-2, TS-7, FO-3, TT-1 | open | reproduced |
| 28 | Texts and « Choix faits » lines that are not true | minor | TT-2, TT-3, TT-4, TT-5, AT-6 | open | 3 texts read in code |

## Hard rules
### 1. The build breaks a fixed pool order (typed, or Chris's pool of 4)
- Breaks H12, T17. Notes: multi-cat MC-1 (« A fixed pool order ... is not kept when the court per pool layout is kept: 2-3 is played in the first round »).
- Smallest: `{"courts":5,"cats":[{"gender":"Men","type":"6x6","n":8},{"gender":"Women","type":"6x6","n":6}]}` (multi-cat/F-t06-order.json prints the order check; F-t06-typed.json types it). The note: 17:15 with the order broken, 18:00 with it kept.
- Code: place-pools.js tighten (1519) guards `r.ordKeys`, which only packTape returns (266); packPools (173) does not. The note says regroup (1439) and polish (1307) have the same guard. (c) expected for tighten; regroup and polish not known.
### 2. A tool changes a typed pool order and no rule notices
- Breaks H12, H15, T17. Notes: after-tools AT-4 (« No hard rule knows the order of a pool »); also the late-team trade (out/c15, unverified).
- Smallest (tool.js): after-tools/specs/at-4.json = 8 Coed 2x2, 2 courts, slot 45, pool A typed 1-2, 3-4, 1-3, 2-4, 1-4, 2-3; at 10:00 matches go to 55 min, « Adjust ».
- REPRODUCED: after the tool court 2 plays `12:00 C01 v C08` (1-4) before `12:55 C04 v C08` (2-4); `HARD RULES none`, nothing refused.
- Code: ledger.js RULE_FAMILIES has no rule on pool order, so keepRules cannot refuse; edits.js adjustPlan, lateTrade (515-535). Open: (c) is in the build only.
### 3. « Never change nets »: the blocks are laid out without the courts' hours or the asked courts
- Breaks H11, priority 2, priority 5 / T6, T9. Notes: courts-nets CN-1 (court hours), CN-3 (asked courts: the Women ask 1-3, get 4-6, 19 of 19 matches off them).
- Smallest: `{"courts":6,"start":"09:00","end":"18:00","cats":[{"gender":"Men","type":"6x6","n":8},{"gender":"Women","type":"6x6","n":6}],"ev":{"netMode":"never","dayCfg":[{"byCourt":[{"start":"09:00","end":"18:00"},{"start":"09:00","end":"18:00"},{"start":"09:00","end":"18:00"},{"start":"09:00","end":"18:00"},{"start":"09:00","end":"13:00"},{"start":"09:00","end":"13:00"}]}]}}`
- REPRODUCED: `END 19:00 closing 18:00 ** AFTER CLOSING by 60 min **`; court 6 never used, the Women's 5 playoff matches one by one on court 4 (F 18:00) while the Men end 17:15. Not seen: the second face (8+8, courts 1-3 closing at 13:00: « never » broken 9 times and a banner that gives another reason).
- Code: calendar.js netAllow0 (399) sizes the blocks by pool matches and court count, highest net from court 1; it reads neither courtWin/byCourt nor prefCourts. Open.
### 4. « Redo this category only » moves matches under way
- Breaks T47 and the recorded decision « played and live matches stay ». Notes: after-tools AT-3.
- Smallest (tool.js): after-tools/specs/at-3.json = 8 Women 2x2, 2 courts, slot 45, redo at 09:30 with nothing changed: the note says 16 of 16 matches move, the 09:15 ones included.
- Code: edits.js relayPlan (172-180): frozen = other categories + played only; adjustPlan does it right (played, live or started). Open, unverified.
### 5. The promise of 4 matches where it cannot be kept (owner)
- Breaks H13. Notes: formats-odd FO-8 (3 teams get 2 pool matches + a bracket: 3 at most), after-tools AT-8 (pool of 7, one absent: one team plays 5, three play 3).
- Smallest: `{"courts":3,"start":"09:00","end":"18:00","cats":[{"gender":"Men","type":"6x6","n":3}]}`; tool.js after-tools/specs/at-8.json. Code: pools-model.js PLAN_POOLS.least = 4; edits.js standIns step 2 (425-433). Unverified.

## After closing time
### 6. A 15-minute late start used as a rest
- Breaks T13, T37, T21, T32, priority 6; in several cases priority 2 (18:15 for 18:00). Notes: first-timer FT-1, capacity-edge CE-5, multi-cat MC-7, time-shape TS-4 and TS-3, formats-odd FO-5, referees REF-1, courts-nets CN-4, chris-real CR-3 (15 min late on court 2 shifts five matches in vrs-test1). Seen by 7 lenses, in 9 of 35, 17 of 51, 13 of 28 of their builds.
- Smallest: `{"courts":4,"start":"09:00","end":"18:00","cats":[{"gender":"Coed","type":"6x6","n":10}]}` --refs: the note says 11:00 on courts 1 and 3, 11:15 on courts 2 and 4 without a referee, every later match at :15. Seen in passing in the CN-1 build: `11:15 ... A:PA!`.
- Code: ledger.js IN_ROW_GAP 15 with retimePools / earliestOn (place-pools.js 1626-1790). (a) expected to remove the late start. Expected to stay after (a), unverified: refereeRoom (1680) counts free teams, not neighbouring courts that start together (debt 2); refFit (build.js:353) applies « no referee allowed » before the retiming; CN-4: under « Limit » and nets off the clean block layout is not among the candidates.
### 7. Two categories in playoffs at once: the first one's next round takes the courts the other's quarter-finals need
- Breaks priority 2, 3, 4, T23, T24, T26. Notes: multi-cat MC-2, capacity-edge CE-1 (8 men + 6 women on 4 courts: 18:15 where 18:00 exists), time-shape TS-2, formats-odd FO-2, chris-real CR-2 (vrs-test1: Women A wait 2 h 10 while courts the men asked for sit empty).
- Smallest: `{"courts":5,"cats":[{"gender":"Men","type":"6x6","n":8},{"gender":"Coed","type":"4x4","n":8}]}`: the note says 18:15, and two hand placements at 18:00 and 17:30 checked with the app's own checker.
- Code: place-playoffs.js placePlayoffs (316): 3 orders x hold / no hold, each greedy, no try makes a placed category wait. (b) expected (its comment names this family); not checked. CR-2 (courts held for the category that asked for them) may not be covered: unverified.
### 8. Inside a bracket a match waits beside an idle court (play-in, wave, own-court rule)
- Breaks priority 2 to 4, T24, T26. Notes: capacity-edge CE-2, multi-cat MC-6, formats-odd FO-4 (two days: 8 matches in a row on court 1), playoffs PO-5 (consolation semi-finals before a main one), random-sweep RS-1 (r1-105).
- Smallest: `{"courts":6,"start":"09:00","end":"19:00","cats":[{"gender":"Men","type":"6x6","n":9},{"gender":"Women","type":"6x6","n":8},{"gender":"Coed","type":"6x6","n":6}]}`
- REPRODUCED on 18.152: `END 19:25 closing 19:00 ** AFTER CLOSING by 25 min **`; row 15:00 has the 25-min play-in on court 1 with courts 2 and 5 empty, QF1 and QF2 start 15:25.
- Work copy, one build: the same spec gives `END 19:00 closing 19:00`, with 11 category changes on courts (4 on 18.152) and `FORECAST ... end 19:25`. The other notes of the cluster were not built there.
- Code: place-playoffs.js startTogether, courtWaits (rank 3: a held court costs 105 min), moreCourts, placeBracket round by round.
### 9. A pool is not played in the fewest rounds it can
- Breaks T11, priority 2, T46. Notes: capacity-edge CE-3, formats-odd FO-1, time-shape TS-1 (pool of 9), first-timer FT-2 (7+7 on 5 courts, 8+8+8 on 8), multi-cat MC-4 (pool of 6 laid 2-2-2 beside a 45-minute category).
- Smallest: `{"courts":4,"start":"09:00","end":"18:00","cats":[{"gender":"Coed","type":"6x6","n":9}]}`
- REPRODUCED on 18.152: `END 18:15 closing 18:00 ** AFTER CLOSING by 15 min **`, pool rows at 12:15, 13:15, 14:15, `NO REFEREE: 3 of 25 matches (pool 1)`. Work copy, one build: two pools and a play-in, `END 18:25 ... AFTER CLOSING by 25 min`.
- Checked by script: the 6-round tables of FO-1 and CE-3 use Chris's 18 pairs (SEQ_4G[9]), no team in two matches of a round, at most 2 in a row, his last three matches (1-6, 3-8, 2-7) last. TS-1's table changes the last round and says none keeps it: the two others contradict that. The end at 18:00 was not built.
- Code: place-pools.js packTape / polish / tighten (1504 finds 6 rounds for a pool of 8 alone only). Open; (a) removes the late starts, not the missing layout.
### 10. Chris's order of a pool of 4 on two courts costs a round (owner)
- H12 / T17 against priority 2, T10, T46. Notes: multi-cat MC-3 (7 default tournaments of 30 end 18:15 for 18:00), first-timer FT-4.
- Smallest: `{"courts":3,"start":"09:00","end":"18:00","cats":[{"gender":"Coed","type":"6x6","n":8}]}` (the note: 18:15); `{"courts":6,"cats":[{"gender":"Men","type":"6x6","n":8},{"gender":"Women","type":"6x6","n":8}]}` (18:15; 17:15 with the order 1-2, 3-4, 1-3, 2-4, 1-4, 2-3).
- Code: pools-model.js SEQ_DEF[4] (400), place-pools.js STRICT_ORDER_UPTO (329). Unverified. With (a) and (c) the cost is expected to grow (the notes count about 19:00 on whole hours).
### 11. The default bracket takes everyone even when the pools give the 4 matches (owner)
- Priority 2, T46, D10. Notes: first-timer FT-5 (5 teams on 2 courts 9-17 end 18:00; with a bracket of 4 they end 17:00).
- Smallest: `{"courts":2,"start":"09:00","end":"17:00","cats":[{"gender":"Coed","type":"6x6","n":5}]}`. Code: pools-model.js MAIN_WANT_DEF = 8 (85). Unverified.
### 12. « A few matches without a referee (up to 4) » changes nothing
- Breaks T37, priority 2. Notes: referees REF-2.
- Smallest: `{"courts":3,"start":"09:00","end":"18:00","cats":[{"gender":"Men","type":"6x6","n":7}],"ev":{"rules":{"noRefOk":"few"}}}` and the same with "any".
- REPRODUCED: few gives `END 19:00 closing 18:00 ** AFTER CLOSING by 60 min **` with 0 pool match without a referee; any gives `END 18:00` and `NO REFEREE: 4 of 20 matches (pool 3)`, within the 4 allowed. The default was not built.
- Code: place-pools.js tightPool (1544) drops the referee room only for 'any'; build.js refFit (353). Open.
### 13. « Adjust » after the start keeps later rounds where they are
- Breaks priority 2 and 3, T47, T15. Notes: after-tools AT-1 (5 of 5 adjusts that moved something; 30 to 75 min past closing where a plain shift fits).
- Smallest (tool.js): after-tools/specs/at-1.json = 12 Coed 6x6, 4 courts, 09:00-19:00, matches made 70 min at 10:30.
- Mechanism seen in the AT-4 build: both courts idle 11:25-12:00, the 11:15 round played at 12:55 after the 12:00 one, `end 18:45, endWas 17:30`. The end after closing was not built.
- Code: edits.js adjustPlan (284-330), stillWorks (266-278); no guard like lateRepair's (507). Open.

## The end of the day and the finals
### 14. A consolation match waits for the end of the main round before it (and the main round for the consolation)
- Breaks T27, T26, T24, priority 3. Notes: chris-real CR-1, playoffs PO-1 (6 sightings, a first-timer default among them), PO-6 (main semi-finals wait 20 min), time-shape TS-5 (main semi-finals wait 35 min, final 18:05 for 18:00), PO-3 (see Dropped).
- Smallest: `{"courts":3,"preset":"beach2","end":"20:00","cats":[{"gender":"Coed","type":"2x2","n":10,"set":{"advAll":6,"consAll":4}}]}`
- REPRODUCED on 18.152 and, same grid, on the work copy: `14:15 A:QF1(60) |A:QF2(60) |` with court 3 empty, `17:15 |A:cF(60)` alone an hour after the final, `END 18:15`. The notes' hand schedule ends 17:15 with the two finals side by side (checked by its auditor, not here).
- Code: place-playoffs.js roundOver / waitsMain, playRounds, placeWhole; objective.js has no term for the consolation final. Open.
### 15. A bracket placed again by a tool is not the build's bracket
- Breaks T27, T26, T24, T28. Notes: after-tools AT-2 (a redo with nothing changed ends an hour later; seen with redo, adjust and an absent team).
- Smallest (tool.js): after-tools/specs/at-2.json = 8 Women 2x2, 6 in the main bracket + a consolation final, 2 courts, redo at 10:00.
- Code: edits.js placeFree (124-165) orders by feedDepth (90-99), one match at a time, no rounds; rebuildPlayoffs gives the build's playoffs back. Open, unverified.
### 16. Several days: day 1 is not filled
- Breaks priority 4, T12, « every category starts at opening »; Q9 open. Notes: courts-nets CN-5 (a pool waits until 12:00 beside its own empty court and plays its last match on day 2), time-shape TS-6 (day 1 ends 16:30, 15:45 by hand).
- Smallest: `{"courts":4,"start":"09:00","end":"17:00","days":2,"cats":[{"gender":"Men","type":"6x6","n":12},{"gender":"Women","type":"6x6","n":8}],"ev":{"netMode":"few","rules":{"allStart":true}}}` --teams
- Code: the tape layout kept counts the next morning as part of the pool phase; allStart is checked for the category's first match only; the judge's end is the last day's. Open, unverified.

## Asked courts
### 17. The « court per pool » layout ignores asked courts
- Breaks T6, priority 5. Notes: courts-nets CN-2 (3 of 3 tournaments where that layout was kept).
- Smallest: `{"courts":6,"start":"09:00","end":"19:00","cats":[{"gender":"Men","type":"6x6","n":12,"set":{"prefCourts":[2,3,4,5]}},{"gender":"Men","type":"6x6","level":"Advanced","n":6}]}`
- REPRODUCED: the category that asked courts 3 to 6 has `courts=1,2,3,4`, the other one `courts=5,6`, `"prefOver":17`, `END 18:00`. The exchange of the two blocks the note proposes was not built.
- Code: place-pools.js poolCourts (72) has no term for prefOf; build.js inCourtOrder then puts the first category on court 1. Open.

## Referees
### 18. Playoff wave: two free teams take 1 + 2 courts instead of 2 + 2
- Breaks H5 / T32, priority 6 (S5: a team allowed to referee was free). Notes: referees REF-3, first-timer FT-7, playoffs PO-4 (the same default tournament seen by 3 lenses), chris-real CR-5 (two semi-finals put on courts 7 and 10: the one spare team cannot cover both).
- Smallest: `{"courts":4,"start":"09:00","end":"18:00","cats":[{"gender":"Women","type":"6x6","n":10}]}` --refs: the note says QF1 A5, QF2 and QF3 B5, QF4 nobody.
- Code: referees.js seatChoice (262) ranks a seat that would double after every free seat; nameChoice has the pair rule, seatChoice does not; CR-5 is the court choice of place-playoffs.js. Open, unverified.
### 19. Semi-finals and final refereed by teams out since the pools
- Breaks T35, T34. Notes: referees REF-4 (a team out at 15:00 referees the 17:00 final; also on vrs-1218a).
- Smallest: `{"courts":6,"start":"09:00","end":"19:00","cats":[{"gender":"Men","type":"6x6","n":15}]}` --refs. Code: referees.js seatPoints (244): same rank for a team out after the pools and a fresh loser, first met wins. Open, unverified.
### 20. Uneven duties: a pair of courts is never split or merged
- Breaks T31, T30, T34. Notes: chris-real CR-6 (vrs-1218a men: 3 duties and 1), referees REF-6, after-tools AT-7 (« complete the referees » with every referee cleared: 6 and 0; a case no screen makes).
- Smallest: `{"courts":8,"start":"09:00","end":"18:00","cats":[{"gender":"Men","type":"6x6","n":8},{"gender":"Women","type":"6x6","n":8},{"gender":"Coed","type":"6x6","n":6},{"gender":"Coed","type":"6x6","level":"Recreational","n":4}]}` --refs --teams
- Code: referees.js evenDuties (350; sideKept / handOverFits); fillMissingRefs does not run it. Open, unverified.
### 21. « Each team takes 2 courts » by default against « a pool referees itself » (owner)
- T36, T30, T31 (Chris) against T32 / D7 (Rayan, newer). Notes: chris-real CR-7 (vrs-1218b: 37 of 102 pool matches refereed from another pool, 35 while a team of the pool is idle), referees REF-7 (a whole pool never referees), REF-8 (« referees from another pool »: men 12 duties for the women, women 2), formats-odd FO-6 (a team called on a day only to referee).
- Smallest: `{"courts":3,"start":"09:00","end":"18:00","cats":[{"gender":"Men","type":"6x6","n":9,"set":{"plan":[{"size":3,"cross":false,"games":0},{"size":3,"cross":false,"games":0},{"size":3,"cross":false,"games":0}]}}]}` --refs --teams. Code: referees.js order of choice with refPair. Unverified.
### 22. « Pool in 3 sets » is rarely offered
- Breaks Chris's request of 18.37, D7, T30. Notes: after-tools AT-5 (offered for 2 of 15 pools of 5, never when the pool uses 2 courts or referees its neighbour).
- Smallest (tool.js): after-tools/specs/at-5.json = 10 Men 2x2 in 2 pools of 5, 2 courts, slot 45, one team absent. Code: edits.js absent3Plan (644-716) through placeFree: referee duties count as busy, one try in the old order. Open, unverified.

## Categories and teams on their courts
### 23. Pools that share courts do not keep them
- Breaks T8, T7, T4, T18, T30. Notes: chris-real CR-4 (vrs-1218b: the pool of 5 swaps courts, plays 1 v 2 fifth of ten and ends on 1 v 4), first-timer FT-6, referees REF-5, capacity-edge CE-6 (the judge prefers one team court change less: its own order, Q4), courts-nets CN-6 (a match roams onto another category's asked court).
- Smallest: `{"courts":4,"start":"09:00","end":"18:00","cats":[{"gender":"Coed","type":"6x6","n":10}]}` --teams (the note: the last two rounds laid PA, PB, PB, PA); chris-real smallest: `{"courts":2,"start":"08:30","end":"21:00","cats":[{"gender":"Women","type":"2x2","n":11,"set":{"advAll":6}}],"ev":{"slot":45}}`
- Seen in passing (FT-3 build, 16 teams on 6 courts): `09:00 A:PA |A:PA |A:PB |A:PB |A:PA |A:PA`, pool A on both sides of pool B.
- Code: place-pools.js packTape cell choice (PICK, CELL_RANK, STRICT_ORDER_UPTO), polish, retimeInOrder with roam (1721), poolCourts; no candidate swaps two courts inside a round. Open; (a) expected to remove the late starts that set off the roaming of CN-6.
### 24. Blocks not in the order of the categories; a lone category on the last courts
- Breaks T1, T2 / D5. Notes: multi-cat MC-5 (an equal renumbering dropped in 4 of 12 traced, applied for the worse in 1), courts-nets CN-8, first-timer FT-8, formats-odd FO-7, playoffs PO-7 (first half).
- Smallest: `{"courts":4,"cats":[{"gender":"Men","type":"6x6","n":8},{"gender":"Women","type":"6x6","n":4}]}` (the note: Men on 1, 3, 4, Women on 2); lone: `{"courts":3,"start":"09:00","end":"17:00","cats":[{"gender":"Coed","type":"6x6","n":6}]}`
- Seen in passing (pool of 9 and REF-2 builds): court 1 empty for the first rounds or the whole pool phase of a lone category.
- Code: build.js inCourtOrder (635-642) makes the schedule again instead of renumbering it, and the playoff placer and the referees break ties by court number; courtUnits (729-731); it only renumbers among the courts used. Open.
### 25. Which court a playoff match takes
- Plain sense, T28; Q13 open. Notes: playoffs PO-7 (a borrowed court is the lowest number, not the neighbour), PO-8 (with a third-place match the final is on the category's second court).
- Smallest: `{"courts":5,"preset":"beach2","cats":[{"gender":"Coed","type":"2x2","n":7}]}` --refs. Code: place-playoffs.js courtOrder ends on the court number; the round's list in brackets-model.js. Unverified.

## Nets
### 26. « Limit net changes » once the day is late either way (owner)
- T38, T4. Notes: courts-nets CN-7 (10 net changes kept to end 18:15 instead of 19:00, closing 18:00).
- Smallest: `{"courts":8,"start":"09:00","end":"18:00","cats":[{"gender":"Men","type":"6x6","n":12},{"gender":"Women","type":"6x6","n":8},{"gender":"Coed","type":"6x6","n":8}],"ev":{"netMode":"few"}}`. Code: objective.js, lateMin before the end term that carries NET_FEW. Unverified.

## What the organizer reads
### 27. The forecast is not the end of the schedule generated
- Breaks T40 / D9; Q10 open. Notes: first-timer FT-3, capacity-edge CE-4, playoffs PO-2, time-shape TS-7, formats-odd FO-3, told-truth TT-1 (draft); seen by 6 lenses (courts-nets in passing too) in a few builds each (2 of 35, 1 of 51, 4 of 40, 2 of 47 where counted), both ways, sometimes across closing time.
- Smallest: `{"courts":6,"start":"09:00","end":"18:00","cats":[{"gender":"Coed","type":"6x6","n":16}]}`
- REPRODUCED: `FORECAST (status bar before Generate): end 18:15` then `END 18:00 closing 18:00`. Also seen on the work copy (cluster 8: forecast 19:25, built 19:00).
- Code: organizer.js capProbe (2131) builds with the quick search (SEARCH lite, build.js 226-262) on placeholder teams whose ids give another draw; the full build may then keep the grouped schedule (D2), up to 30 min later. Open.
### 28. Texts and « Choix faits » lines that are not true
- Breaks T41, T45, D9. Notes: told-truth TT-2 (« 6 hors de leurs terrains » on a blocked grid; the kept schedule has 2 matches without a referee, an option 0 at the same end), TT-3 (lines written from the plan: « commence plus tard, à 9 h 00 », « en vagues » for 4 quarter-finals at once), TT-4, TT-5, after-tools AT-6 (after an absent team the window lists every normal paired duty as « No free team »).
- No command in the drafts. Read in the code, 18.152: js/lang-fr.js:1625 « ... un meilleur horaire? » (no space before « ? »); js/justify.js:285 « {1} terrains au lieu de {2} » also with 1; js/justify.js:106-107 counts « in a row » with 5 minutes. The rest is unverified. Code for AT-6: edits.js:613 dropTeam, referees.js:395.

## Dropped
- playoffs PO-3 (a main bracket of 4 beside a consolation of 8: the final in the middle of the consolation): S10 and T26, the main bracket never waits for a longer consolation. Kept only as an option of question 5.
- referees REF-8, second half (the men's quarter-finals without a referee while eliminated women are free): S6 / Q12, known and recorded.
- time-shape TS-1's hand schedule (not the note): it changes Chris's last round of a pool of 9, which T19 keeps. The cluster stands on FO-1 and CE-3.
- No other note falls under section S. Kept although close: CR-4 (S7 excuses a loose order above 4 teams, but here the big matches are not last), CE-6 (the judge followed its written order), the lone category off court 1 (S13 is about vrs-1218a only).

## Questions for the owner
1. Rest (change (a) waits for this): is a rest always one whole match, so no match starts 15 min late and some days end later (the notes: 10 teams on 4 courts 18:00 instead of 17:15), or is the 15-minute start allowed only when it keeps the day within the hours, or wherever it ends earlier (18.152)?
2. Chris's order of a pool of 4 when the pool plays on two courts: keep it strict and accept days that end after closing (7 of 30 defaults at 18:15), allow 1-2, 3-4, 1-3, 2-4, 1-4, 2-3 (2-3 still last) when that removes a round, or allow it only when every team goes to the bracket?
3. When the pools already give the 4 matches and the default bracket of 8 ends after closing: leave it to the organizer, let the generator take the largest bracket that ends by closing, or offer that as a choice in the capacity card?
4. The forecast: must it be exactly the end of the schedule kept (the status bar then runs the full search), may it differ by a slot but never across closing time, or should it show both ends (kept and « Finir plus tôt »)?
5. May the main bracket and the consolation wait for each other: never (a consolation starts as soon as its teams are known and a court is free, the finals may not line up), only to line up the two finals and up to a set wait, or may a longer consolation's first round even go first when the day then ends earlier?
6. « Each team takes 2 courts » by default leaves a pool that never referees and a third of the pool matches refereed from another pool: keep it, pair two courts only when both matches are of the same pool or the pool has no free team, or pair but alternate which pool gives the referee?
7. Several days: does only the last day's end count, or should each day's pools end as early as possible and a category not leave one or two pool matches for the next morning?
8. A category of 3 teams cannot get 4 matches: a double round of the pool, keep 2 + bracket and say so on the category and in the capacity, or refuse a category under 4 teams?
Not kept in the 8: « Limit net changes » once late either way (26), an absent team that gives one team a 5th match (5), the final's court (25), « Never change nets » when the court hours make it impossible (3), a team called on a day only to referee (21).
END OF FINDINGS
