# Sideout: taste checklist for a generated schedule

What a schedule must be to match Rayan (owner), Chris (client, Volleyball Rive-Sud) and an organizer who reads it.
Sources: /home/user/sideout at 18.152 (CLAUDE.md, docs/horaire.md, comments of js/sched, tests) and the owner's decisions in conversation.
Who wins: an explicit decision of Rayan > Chris > JF (organizer) > the testers Muse and Duo (D8). A newer record beats an older one.
"Dn" below = the owner's decision n, given in conversation (authoritative, newer than the repo where they differ):
- D1 one order of priorities for everyone (section « Priorities »). D2 the grouped schedule is the one kept, the earlier end is an option.
- D3 three breaks in a row are NOT a problem. D4 5 minutes is not a rest: in a row unless 15 min apart (one whole match if shorter).
- D5 Chris: blocks of courts in the order of the categories, men from court 1; his pool orders; the two finals of a category line up.
- D6 « favorise TOUT LE TEMPS de garder les catégories sur les mêmes terrains ». D7 a match never waits for a referee; refPair by default.
- D8 Chris wins over Muse, Rayan over both. D9 what the organizer reads is true and readable at a glance; the capacity forecast matches the schedule.
- D10 no feature or setting that adds little; the first-timer gives teams, courts, hours. D11 the schedule itself comes before any screen.

## Hard rules
Never broken, whatever it costs (Rayan, 13 Dec.; js/sched/ledger.js:181 `schedViolations`; the rule codes are those the bench prints).
- H1 Every match exists once and is placed: each pool pair as its plan says, every bracket round, no match forgotten (Chris; ledger.js:240-311, build.js:558).
- H2 One match per court at a time (COURT_CLASH, ledger.js:320).
- H3 A court is used only when it exists and is open that day: its own hours, never during a pause; after closing only on the last day, on a court that closes last, and shown as after hours (ledger.js:331; CLAUDE.md:163).
- H4 A team is never in two places: not two matches at once, never refereeing while it plays, never referee of its own match (TEAM_TWICE, REF_PLAYS, REF_SELF; ledger.js:364).
- H5 A referee team covers at most the courts set (1, 2 or 3; « each team takes 2 courts » = at least 2), side by side, matches that start together (JF, 12 Dec.; contract.js:131-140, REF_OVERCAP).
- H6 A team that MAY still be playing then never referees or plays elsewhere: a bracket seat not yet known, a Swiss round not paired (Rayan, 13 Dec.; TEAM_MAYBE, REF_STALE, REF_EARLY; ledger.js:468).
- H7 A bracket match starts after the matches that feed it end; a seat plays once (DEP_ORDER, SEAT_TWICE; ledger.js:394).
- H8 Max matches in a row (pool play; default 2): two pool matches are in a row unless at least 15 minutes separate them, or one whole match when matches are shorter than 15 min; a pause or an empty slot is a rest (D4, Rayan 18.152; ledger.js:27-41, MAX_IN_ROW). Playoff rounds may follow each other.
- H9 Start times: nothing (match or referee duty) before a category's start time, a pool's start time, a team's « not before », after midnight too (Chris; ledger.js:511, calendar.js:227-303). A time between two slots is kept to the minute (build.test.js:232).
- H10 The playoffs of a category come after its pools, and not before the playoff day when one is set (PO_BEFORE_POOLS, PO_DAY; ledger.js:540). Swiss rounds in order.
- H11 « Never change nets »: each net height keeps its own block of courts all day, in pools, playoffs and tools (Rayan, 15 Dec.; calendar.js:366-370, `netOut` counted with the hard rules, objective.js:25).
- H12 An order of matches typed by the organizer is played exactly as typed; Chris's order of a pool of 4 too (Rayan; CLAUDE.md:163, build.test.js:250, pools-model.test.js:58).
- H13 Every team gets the matches promised (default 4: that many pool matches, or one less and every team in a bracket) (Rayan 18.42: « 2 matches per team in a pool is not acceptable »; contract.js:104-114).
- H14 The same teams and settings always give the same schedule (CLAUDE.md, path of a build; build.test.js:240).
- H15 A tool used after the build never leaves a schedule at fault: it changes nothing and names the rule (Rayan, 13 Dec.; edits.js:30 `keepRules`).

## Priorities, in order
One order for every tournament, no option; a lower one never buys a higher one (D1; objective.js:24-45 `OBJ_KEYS`; docs/horaire.md:105).
1. The hard rules above.
2. The day ends within the hours (« Jamais après fermeture »): fewest minutes past closing; the number of late matches only decides between equal minutes.
3. The day ends as early as possible. Two things count as time here: with « Limit net changes » each net change on a court = 1.5 slot (objective.js:51); each pool match away from its category's block = 1/8 slot, 30 min at most in all (objective.js:56-86).
4. Each category's final as early as possible: the latest of them, then all together.
5. The courts a category asked for: left only when the day or a final would end later (Chris: « courts 1 to 5 for the men »).
6. A referee on every match (but a match never waits for one: ending sooner comes first, D7).
7. The same courts for a category, then for a team (D6).
8. Net changes (with « Limit » or « Never »), then fair breaks, then tie-breakers (referee from the pool, even duties, no idle court in the morning, a category that waits, Chris's orders followed; objective.js:104-116 `MINOR`).
Then, on top of the judge (D2, Rayan 19-20 Dec.; build.js:593-616 `groupedOf`): among schedules no worse on rules, closing, referees, asked courts, nets, the GROUPED one (fewest category changes on a court during the pools) is kept when it ends at most 30 min after the fastest and never after closing because of it; the fastest is then offered as « Finir plus tôt ».

## Preferences
Courts and blocks
- T1 Each category plays its pools on one block of side-by-side courts; zero pool match away from it on Chris's two grids (Rayan, 19 Dec. « blocs parfaits », « C'est tout croche » of a mixed grid; objective.js:64-67, tests/unit/chris.test.js:54-71).
- T2 The blocks follow the order of the categories, the men from court 1 (Chris, D5; build.js:635-641 `inCourtOrder`, chris.test.js:89). Only when the judge finds it as good (asked courts, court hours, net blocks may forbid it).
- T3 Categories stay on the same courts all the time; a court changes category as rarely as possible (Rayan 18.58, D6; objective.js:36).
- T4 A group of borrowed matches is not a sandwich: borrowed matches sit together, at the end of a court or right before the playoffs rather than between two pool matches of another category (Rayan 18.139 and 18.142: « donne des points en plus si ce n'est pas sandwich… si c'est des playoffs après, c'est encore mieux »; build.js:593, place-pools.js:1407).
- T5 The smallest category shares the block of a bigger one of the same net, one after the other (Chris's grids: 7 Women B on the Coed's courts; place-pools.js:866-872).
- T6 When the courts asked for a category are enough for its pool matches, it plays its pools there and nowhere else (Chris, 8 Dec.: « I put Masculin on 1-4 and it goes to other courts »; place-pools.js:395). Another category borrows them only when not needed then (place-playoffs.test.js:22-33).
- T7 A team changes court as rarely as possible, after the categories (objective.js:38-40).
- T8 The pools of a category are side by side; a pool keeps its court(s) for the whole pool phase: teams play, rest and referee there (Chris's layout; place-pools.js:63, 108).
- T9 Small categories and those that start later take the courts that open later (Chris; place-pools.js:196).
Time
- T10 With the defaults the day ends by closing time: 12 teams of 6x6 on 4 courts, 9:00-18:00 (Rayan, 15 Dec.; build.test.js:216, place-pools.js:1621).
- T11 A pool is played in the fewest rounds it can: 16 matches of a pool of 8 in 6 rounds, not 7 (Rayan 18.151, D11; place-pools.js:1504).
- T12 Pool matches shorter than the slot use the time they free; longer ones are pushed only as far as they must; what does not fit goes to the next day, not the evening after closing (place-pools.js:1618-1625, build.test.js:176, 226).
- T13 No match starts 5 minutes late to fake a rest; a late start on a court must not shift every next match (Rayan 18.152; ledger.js:27-30).
- T14 A category with a short bracket may start later so that all categories end their day about together; a long bracket starts at opening and ends its pools first (Chris, 18 Dec.: « valoriser de faire commencer du monde plus tard »; place-pools.js:1111-1126). Off with « Toutes les catégories commencent dès l'ouverture » (contract.js:166).
- T15 Use every court from the first round and in the playoffs when it costs nothing above (Chris 17.8 and 13 Dec.; objective.js:112, place-pools.js:59). Only a tie-breaker: T1, T14 and D2 come first.
- T16 A later start suggested to the organizer: at most 2 h 30 after opening, never past noon, only when it removes a compromise without ending later, searched only when he asks (Chris, 4 and 18 Dec.; report.js:88-93, organizer.js:1338).
Pools
- T17 Pool of 4, two qualify: 1-4 first, 2-3 (who qualifies) last; one qualifies: 1-2 last (Chris; pools-model.js:386-407, pools-model.test.js:40-46, 89).
- T18 Pool of 5 on one court: Chris's order, 1-2 last. Pool of 3: no fixed order, the big match 1-2 not first (pools-model.js:409, pools-model.test.js:51).
- T19 Pools of 6, 7, 9 and the crossed 8 with 4 matches each: Chris's orders; the pool of 6 re-ordered to 6 rounds with the same last round (Rayan, 13 Dec.; pools-model.js:438-441). Above 4 teams the order may be followed loosely, the big matches kept for the end (Chris 18.24; place-pools.js:326-339).
- T20 Never a pool of more than 9 teams (« 1 pool of 10 is 2 pools of 5 »); 13 teams = a pool of 5 and a crossed 8; 18 = 5 + 5 + crossed 8; complete pools before partial ones (Chris, 8 and 18 Dec.; pools-model.js:41-54).
- T21 A pool never plays more matches at once than its free teams can referee (Chris, 7 Dec.: a free team for every match; place-pools.js:87, build.js:348). With 2 courts per referee team a pool of 5 plays 2 matches at once (JF; build.test.js:44).
- T22 A plan made for another number of teams is ignored: a pool never takes the format of another pool's row (Chris, 13 Dec. « Test 1 VRS22 »; pools-model.js:243).
Playoffs
- T23 A category's playoffs start as soon as its pools are over; categories served in the order their pools end (Chris; docs/horaire.md:88).
- T24 The matches of a wave start together (Chris, 8 Dec.: « the finals have all kinds of lengths, it looks weird »; place-playoffs.js:228).
- T25 More quarter-finals than courts: played in 2 waves on the category's own courts, its pools ending earlier, rather than on everyone's courts (Chris, 7 and 18 Dec.; place-playoffs.js:267, place-pools.js:1072).
- T26 A playoff match never waits beside an idle court of its category or a court nobody asked for when that does not end the round later (Chris, 13 Dec.; place-playoffs.js:60-70, 357; place-playoffs.test.js:56). Main matches get courts before the consolation.
- T27 The consolation final lines up with the main final: a consolation no longer than the main bracket is counted back from the final (Chris, D5; brackets-model.js:196, place-playoffs.js:127-134, place-playoffs.test.js:68).
- T28 A playoff match stays on its category's courts; never past closing time to keep it there (Muse 18.4, agrees with Rayan; place-playoffs.js:27, 122).
- T29 Lengths: best of 3 = 1 h, one set to 25 = 25 min, each round may have its own (Chris; brackets-model.js:59-61, 79).
Referees
- T30 Who referees a pool match: a free team of its pool, then of its category, then of another category, else nobody (Chris, 7 Dec.; Rayan 18.46; referees.js:18-27, referees.test.js:59).
- T31 Duties shared equally in a category: « avoid teams that referee 3 games while others referee 1 » (Chris; referees.js:344, build.test.js:85).
- T32 By default each referee team takes 2 neighbouring courts whose matches start together (Rayan 18.132, D7; organizer.js:2068, contract.js:170).
- T33 A team with 2 breaks in a row around a match referees first (on by default); else the team that plays on that court just before or after: it stays at its court (referees.js:32-37).
- T34 No referee duty before a team's first match of the day or after its last when avoidable; no two duties in a row (referees.js:36-37; lead's weights).
- T35 Playoffs: a team just eliminated or with a bye referees; the seat that will meet the winner of that very match only when nobody else can (Chris; referees.js:23-24, 39-41, referees.test.js:117).
- T36 A pool referees itself by default, as on Chris's grids; « referees from another pool » is an option (Rayan 18.67; contract.js:161-164).
- T37 « Matchs sans arbitre permis »: off = every pool match planned with a referee when it can; 'few' = up to 4 without (Rayan, 17 Dec.; contract.js:153-159).
Nets
- T38 Net changes off = a tie-breaker only; « Limit » = 1.5 slot each, never a reason to end after closing; « Never » = H11 (Rayan 18.59, 13 and 15 Dec.; objective.js:47-51).
- T39 « Pause before a net change » (option): the court's free moment moved before the change, else 10 min for the gym, never after closing (Rayan 18.149; contract.js:182, build.js:665-673).
What the organizer reads
- T40 The capacity forecast is the most important screen: the end it announces is the end of the schedule generated, and every team gets what it promised (Rayan, D9; docs/horaire.md:103, contract.js:108, organizer.js:529-548 `takeWay`).
- T41 « Choix faits pour cet horaire »: the kept schedule and each other option side by side. An option never breaks more hard rules, never keeps the organizer's settings less (« si l'horaire ne fit pas avec les règles de l'organisateur, on le montre pas »), never ends more than 2 slots later nor after closing (Rayan, 19 Dec.; build.js:515-538).
- T42 When the grouped schedule is kept, « Finir plus tôt » is offered (D2; chris.test.js:78).
- T43 The capacity proposes no option with a court empty during the pools, and says « not possible » rather than a tiny tournament on an empty day (Rayan 18.67, 18.54; organizer.js:2214, 2590).
- T44 The grid: one colour per category, a shade per pool; matches past closing circled in red; a regular time scale (Chris; Rayan 18.148; grid.js:24, 99, 157).
- T45 Texts true and in French with « vous », « éliminatoires » (never « séries ») (Rayan, 15 Dec.; CLAUDE.md rule 7). A state or a warning is always in sight.
- T46 The first-time organizer gives teams, courts and hours; every default must give a good schedule untouched (Rayan, 15 Dec., D10; tests/stress.js:217 scenarios `n-*`).
After the build
- T47 Once started, change as little as possible: played and live matches stay, a match to come keeps its time while it still works (Rayan, 10 Dec.; edits.js:280). A late team: fewest matches moved, never a later end past closing (18.147; edits.js:462-506).
- T48 A build stays about 1 to 2 s on Chris's tournaments (CLAUDE.md:163; build.js:228).

## Superseded or not a defect
Do NOT report these.
- S1 Three breaks in a row for a team (or more waiting): not a problem (Rayan, 21 Dec., 18.150, D3; report.js:50, grid.js:99, build.js:535). Chris's older « never 3 breaks in a row » lost (D8). It only remains a low term of the judge and a soft weight of the placers. A TEXT or a red circle that calls it a problem IS a defect (CLAUDE.md known debt 1 and docs/horaire.md:83 are stale on this).
- S2 « Rest = 5 minutes » (IN_ROW_GAP 5 in CLAUDE.md): replaced by 15 minutes (D4). Two pool matches 5 or 10 min apart ARE in a row.
- S3 The fastest schedule not being the one kept, when the grouped one ends at most 30 min later and by closing (D2). Report only a missing « Finir plus tôt » option or a grouped one kept past closing.
- S4 A category that starts later than opening, or courts idle in the morning for it (T14), unless « start at opening » is on. « Use every court in the morning » is a tie-breaker.
- S5 A match without a referee is not a defect by itself: it never waits (D7). Report it only when a team allowed to referee was free then, or when the pools were planned with more matches at once than T21 allows.
- S6 Known and recorded, not new: pool matches without a referee in big tournaments where referees cover 2-3 courts or come from other categories; none of a category refereeing while its bracket plays (bench `r1-33`); « Adjust » refused in `r1-62`; `r1-144` ending 16:15 on day 2 (CLAUDE.md:400, debts 2, 3, 8).
- S7 Chris's order of a pool of 6 changed to 6 rounds (T19); a pool of more than 4 not following his order match for match in the columns (debt 12): big matches last is what counts.
- S8 Asked courts left when the day or a final would otherwise end later (priority 5 after 3 and 4).
- S9 A court changing category when the playoffs begin: the courts are set again for the playoffs (18.142; objective.js:145).
- S10 A consolation LONGER than the main bracket not lining up: it keeps its own rounds, the main bracket never waits for it (brackets-model.js:196-199, place-playoffs.test.js:102).
- S11 Playoff matches of a team back to back: « max in a row » is a pool rule (ledger.js:53).
- S12 Net changes when the setting is off, as long as nothing higher was paid for them.
- S13 In `vrs-1218a` the men not starting on court 1: known gap, the blocks share courts (chris.test.js:84-88, a `todo` test).
- S14 Matches after closing on the last day on the courts that close last, when no schedule tried fits: allowed and shown as after hours; judge it under priority 2, not as a broken rule.
- S15 A team eliminated refereeing a match that decides its seeding (lead's decision, CLAUDE.md:163).
- S16 Uneven pool sizes or a crossed pool where Chris asks for them (T20); pools of 3 with no fixed order.
- S17 An option « fewer breaks in a row »: removed on purpose (18.150).

## Open questions the records do not answer
- Q1 Grouping: Rayan said « pas plus de 15 minutes plus tard » (18.142) and « Garde 30 min » (19 Dec.); the code uses 30. Which bound holds, and is it relative to the slot length?
- Q2 D2 says « when the day ends well before closing »: how far before? The code only forbids ending after closing because of grouping.
- Q3 Chris's « men from court 1 » against a block that must be turned or shared (vrs-1218a): may a layout end later or change more courts to put the men first?
- Q4 « The same courts for a category, then for a team »: the lead chose categories first (objective.js:38-40); Rayan never ranked the two.
- Q5 Breaks: since 3 in a row is fine, is any length of wait a defect (4, 5 rounds; a team waiting 3 hours for its bracket)? Nothing recorded.
- Q6 Rest of 15 min (D4): does it also mean a team should not referee or start a playoff within 15 min of its last match? Recorded for pool play only.
- Q7 Referee comfort: is refereeing right before or right after one's own match on another court acceptable? Only lead's weights exist (`REF_RANK`, « reason not recorded »).
- Q8 A pool match refereed by another category while a team of its own pool is free on a far court: the pool comes first by Chris, courts side by side by JF; no ranking between them.
- Q9 Several days: « ends as early as possible » is measured on the last day; nothing says how day 1 should end or how pools split across days.
- Q10 Capacity forecast « matches » the schedule: to the minute, or within a slot? The docs say « exactement »; no tolerance is written.
- Q11 The weights of the placers (`POOL_COURT_COST`, `PICK`, `CELL_RANK`, `ROUND`, `MINOR`, `STRAY` 1/8) are « reason not recorded »: a schedule odd because of them has no owner's word behind it.
- Q12 A bracket seat of another category as pool referee (debt 3): a product choice Rayan has not made.
- Q13 Playoff courts: should the finals of all categories be side by side or on « centre » courts, and in category order? Nothing recorded beyond T27 and T28.
- Q14 How the organizer should be told of matches without a referee, and whether a schedule with some is acceptable to Chris by default (his model: a free team for every match).
END OF CHECKLIST
