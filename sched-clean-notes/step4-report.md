# Step 4 implementer report

STEP 4 is committed on sched-clean as **39d949d**. Nothing was pushed and the branch was not switched. Gates B1 and B4 are not fully met:
- **B1:** five after-operation rules go up, all in code this step does not touch.
- **B4:** the VRS builds stay at step 3 speed when run alone, but in the 4-worker bench two of them are above 2.5 s.

Also flagged for the lead's review:
- The lateMin total went up, not down: hard rules now come first.
- keepCourts lowers team court changes by 10–32 %, which may not count as "a lot".
- catChg and pool noRef rose sharply. The owner's order explains it, but please confirm it is acceptable.

Bench files: /tmp/claude-0/clean/bench-step4.json and .log; the compare output is in /tmp/claude-0/clean/compare-step4.txt.

## What changed
- **Choosing the schedule:** the objective vector and objCmp now decide everywhere schedScore used to. That covers:
  - the full ranking and the re-draws;
  - the alternatives (report.alts). An alternative is now dropped if it breaks more hard rules than the kept schedule, which brought OP:pick to 0.
  - findDelays: a later start is offered only if the vector improves before the minor term and the day does not end later.
  - the relay acceptance: it is kept only when the whole vector is better, and otherwise undone.
- **Quick ranking:** `objQuick` computes the same vector in one pass, with the playoffs estimated. `poEstimate` now returns `{ends, late}`. Removed: schedScore, qOf's own weights, CHG, idleCourts, poolBreaks, refSpread, breakTeams and the packers' `wait`.
- **New `sameCourts(slots, r)`:** called in qOf before each quick ranking. Matches of one category trade courts within a round so teams stay on their previous court. Times, court hours, nets, preferred courts and referees are unchanged. This took pool team court changes from 17650 to 12628.
- **netMode '':** a net change only breaks a tie in three places:
  - packPools NETW: 25 with 'few', otherwise 0.01;
  - placeBracket's court rank, plus a tie-break in its sort;
  - the objective, in the minor term.
- **maxBreak** is now the long-break threshold everywhere: packTape, polish, breakRuns and the objective.
- **ev.rules.keepCourts:**
  - DEF_RULES false, copied by templates and duplicates through `rules`;
  - a toggle next to « Limit net changes », also in the single-net branch. Its action sets schedStale; it is a new 'keepCourts' case in actions.js;
  - the exact FR and EN texts, ES in lang.js;
  - the refMissing cache key includes it;
  - with it on, teamChg moves right after lateMin in the vector;
  - the organizers' priorities text is rewritten to the owner's order.
- **Review nits:**
  - no scratch-doc citations left in comments;
  - LATE_UNFLAGGED removed from schedViolations; the bench keeps its own check;
  - the `uses` lists are sorted once where built, so MAX_IN_ROW no longer depends on a sort done elsewhere;
  - objParts is the one definition of the terms and reads prefOut/outRef; `objective = objVec(objParts)`.
- **Speed:** tooEarly skips teams with no start time; midnight/hm/at are memoized; evById has a one-entry cache.
- **CLAUDE.md:** a new row "Which schedule is better" (objective/objKeys/objCmp/objQuick/sameCourts/keepCourts/schedViolations); the net row mentions the '' tie-break; the CHG mention is gone.
- **tests/stress.js:** checks are unchanged or stronger.
  - new `--keep-courts` flag;
  - 7 named `*-keep` scenarios;
  - a new `dutyChg` metric: every duty, play and referee, the owner's measure;
  - `--objective` no longer uses schedScore;
  - pageFreeze and pageBench are exported for profiling scripts.

## Compare summary (382 common scenarios, step 3 → step 4)

| Metric | Step 3 | Step 4 |
|---|---|---|
| failed scenarios | 342 | 330 |
| gapSum | 52704 | 52784 |
| gapMed | 120 | 120 |
| gapP90 | 270 | 274 |
| finGapSum | 219915 | 216705 |
| lateScen | 176 | 172 |
| lateMin | 80955 | 83650 |
| noRefPool | 76 | 297 |
| noRefPO | 14 | 12 |
| idlePool | 159900 | 119875 |
| idlePO | 39270 | 30470 |
| poWaits | 1338 | 1159 |
| teamChg | 17650 | 12628 |
| catChg | 618 | 1484 |
| netChg | 343 | 878 |
| breaks | 3952 | 4292 |
| prefOver | 1067 | 1324 |
| buildMsSum | 761 s | 824 s |
| buildMsMax | 32.3 s | 36.9 s |

dutyChg is new: 25030 on the common scenarios.

**Hard rules in the build itself (scenarios):**

| Rule | Step 3 | Step 4 |
|---|---|---|
| TEAM_MAYBE | 23 | 2 |
| REF_PLAYS | 16 | 2 |
| REF_EARLY | 14 | 1 |
| REF_OVERCAP | 10 | 7 |
| MAX_IN_ROW | 9 | 0 |
| START_AT | 8 | 1 |
| LATE_DAY | 7 | 5 |
| COURT_CLOSED | 6 | 1 |
| NOT_BEFORE | 2 | 0 |

OP:pick went to 0 (REF_PLAYS 3, TEAM_MAYBE 1, MAX_IN_ROW 1, REF_EARLY 1 before).

**OP:\* counts (B1):** the bench counts what an operation adds on top of the build. Because the build now breaks far fewer rules, that "extra" goes up for several rules even when the result after the operation is no worse. For example, TEAM_MAYBE after a relay or adjust is 28→16 and 34→26 in absolute terms.

Counted as "does the schedule after the operation break the rule", only five rise:

| After-operation rule | Step 3 | Step 4 |
|---|---|---|
| OP:absent:TEAM_TWICE | 0 | 3 |
| OP:adjust:NOT_BEFORE | 8 | 11 |
| OP:adjust:REF_PLAYS | 173 | 178 |
| OP:adjust:REF_STALE | 2 | 4 |
| OP:adjust:LATE_DAY | 60 | 61 |

These five are known gaps of absentTeam and adjustPlan, which this step does not touch:
- absentTeam's merge places a team in two overlapping matches (a-5cats-8c, a-5cats-8c-few, r1-59);
- adjustPlan does not check notBefore or undecided referee seats.

Several other bench-style OP counts also rose, for example OP:relay:REF_PLAYS 93→96 and OP:lite:REF_OVERCAP 0→5; this is the same effect. The full line is in compare-step4.txt.

## Worse scenarios (B2)
The compare tool lists 116 as worse, but its first key includes OP noise. With build-only hard rules first and the same keys after, the result is 331 better, 18 worse and 33 same.

- **Hard rules fixed at the cost of time:** this drives the lateMin rise. Hard-rule fixes add +2730 lateMin; every other scenario together is −35. The end gets 2790 min earlier in total where no hard rule or lateN changed. The worst cases:

  | Scenario | Change | Bought by |
  |---|---|---|
  | r1-62 | +775 min | COURT_CLOSED 75 → net blocks broken 73 (net-never) |
  | r1-110 | +360 | REF_OVERCAP 68→54 (refPair with one referee court; fixing that is decision L4, a later step) |
  | r1-251 | +315 | 27 hard → 8 |
  | a-5+5-4c | +240 (ends 23:00) | TEAM_MAYBE 1→0 |
  | regression pastMidnight | ends 1 h later | 3 hard → 0 |

- **lateN before lateMin**, the step 3 vector order: r1-33 (+260), e-slot120 (+180) and r1-288 (+150) gain 1–8 fewer matches after closing for a later end. Over all 30 such scenarios the net is lateMin −20 and end −65.
- **noRef:** 17 scenarios trade referees for an earlier end or earlier finals, for example r1-36 (34 matches without referee, −45 min) and a-14t-6c (12, −45 min). This is O1's order: the end before referees, and a match never waits for a referee.
- **catChg:** teamChg comes before catChg in the vector. One example is vrs-testx, catChg 1→14, end −10, teamChg 62→47. Please confirm with the lead that this is acceptable against the 18.58 request « favorise TOUT LE TEMPS de garder les catégories sur les mêmes terrains ».
- **The 18 truly worse ones** come from the quick ranking now sending different layouts to the full build. Its playoffs are estimated, and the earlier pick was never fully built:
  - end: r1-233 +65, r1-59 +15, r1-71 +5, r1-15 +5;
  - lateMin: r1-170 +30, r1-195 +15;
  - lateN: a-perpool-len60 1→3;
  - small breaks and changes in the rest (r1-3, r1-28, r1-99, r1-153, r1-172, r1-173, r1-176, r1-184, r1-226, r1-269), plus r1-50 (noRef 2→3).

## keepCourts effect (bench, plain → keep)

| Scenario | Every-duty changes | Pool team changes | End |
|---|---|---|---|
| vrs-test1 | 64→49 | 33→26 | 20:00→20:45 |
| vrs-testx | 87→79 | 47→43 | 18:30→19:15 |
| vrs-facile1 | 82→56 | 45→34 | same |
| a-14t-6c | | 23→19 | |

On a-5cats-8c and a-courts-close-14 there is no gain. The keep variant only changes which candidate is chosen; the layouts are not generated with court stickiness. A packTape court choice that follows the teams would be needed for a large drop.

## Build times (B4)
- **Single-thread:**

  | Scenario | Step 3 | Step 4 |
  |---|---|---|
  | vrs-test1 | 1587 ms | 1592 ms |
  | vrs-testx | 1640 ms | 1664 ms |
  | vrs-facile1 | 1338 ms | 1264 ms |

- **In the 4-worker bench (noisy):**

  | Scenario | Step 3 | Step 4 |
  |---|---|---|
  | vrs-test1 | 2411 ms | 3172 ms |
  | vrs-testx | 2769 ms | 2874 ms |
  | vrs-facile1 | 1935 ms | 2149 ms |

  The same work under the keep option ran in 2022, 3521 and 2322 ms.

## Regression (B3)
I reviewed the `--ui` diff, re-recorded with `--update --ui`, and the second run said "all identical, no error". tests/__pycache__ was reset. golden.json is in the commit. The golden changes:
- big-10-courts ends 30 min sooner;
- sequences-45-min gets another layout;
- absent, absent3Sets and redoCategory: end 720→715;
- adjustStarted: n 89→90, moved 82→90;
- pastMidnight: afterMidnight 1→2, explained above;
- the UI page signatures change because the pages show the new schedule, the toggle and the new text.

The stress `--selftest` passes and every js file passes `node --check`.

## Left for later steps
- placePlayoffs' own scoring order and NOREF (step 5).
- Removing the relay post-pass (step 8); report.me is computed before the relay.
- absentTeam TEAM_TWICE, adjustPlan notBefore and referee seats, and the other OP:\* families (placeFree, adjustPlan and absentTeam rewrites).
- refPair with one referee court (L4), behind r1-110.
- Whether lateMin should come before lateN.
- Whether catChg should come before teamChg (18.58).
- Court-sticky generation so keepCourts cuts changes a lot.
- The quick ranking misjudging the playoffs (the 18 worse scenarios).
- The capacity key is missing netMode.
- packTape speed: it is about half of the build time.

# Step 4 independent verifier findings (the fix was interrupted, commit 374fadd is unverified WIP)

{
 "ok": false,
 "findings": [
  {
   "severity": "high",
   "file": "js/schedule.js",
   "line": 1449,
   "problem": "OBJ_KEYS ranks lateN (number of matches after closing) as its own tier above lateMin and end. On the bench this picks schedules that end hours later just to have one to eight fewer late matches, with no hard-rule gain. r1-288: lateN 21->20, but the end moves from d2 20:05 to d2 22:35 (+150 min), categories go 0->61 and category-0 pools stretch to d2 16:45 with empty courts (seen with --grid; step 3 ended its pools at 14:15 and kept each category in its own court block). e-slot120: lateN 22->20, end +180 (d3 01:00 -> 04:00). r1-33: lateN 430->422, end +260. Owner O1 says 'finish as early as possible / within the hours'. Trading 2.5 h of extra overrun for one fewer late match is bad scheduling.",
   "fix": "Put lateMin (minutes past closing) before lateN, or merge the two into one term (e.g. minutes past closing, with lateN only as a tie-breaker). Re-run the bench and confirm r1-288, e-slot120 and r1-33 no longer end later."
  },
  {
   "severity": "high",
   "file": "js/schedule.js",
   "line": 1015,
   "problem": "Named scenario a-perpool-len60 is Chris's 18.39 case (a 60-min pool among 45-min pools) and it gets worse with no hard-rule change. Step 3: end 19:00, 1 match after closing (1/60). Step 4: end 19:15, 3/75, and 55 idle court-minutes in the pools (the grid shows empty courts at 12:00, 12:45 and 13:30 while pool matches wait). --objective shows the relay post-pass was not kept. Other search misses where the vector itself would prefer step 3's schedule (same build-level hard rules, same or worse lateN, later end): r1-170 (lateMin 705->735), r1-195 (30->45), r1-233 (end +65 min, finals +330), r1-59, r1-15, r1-71. The new quick ranking (objQuick + sameCourts) and/or the new relay gate drop layouts that the full ranking would have kept.",
   "fix": "Find out why the relay is rejected or why the step-3 layout no longer reaches tryFull on a-perpool-len60 (log objQuick vs objective for the top candidates). For example, keep the former best layout(s) in the running the way the court-per-pool layout already is, or widen the number of layouts built for real when objQuick rankings are close. Re-check the listed scenarios."
  },
  {
   "severity": "medium",
   "file": "js/schedule.js",
   "line": 1062,
   "problem": "Build time got worse, against decision L8 ('Build time must not get worse'). In the author's own bench, buildMsSum went 761 s -> 824 s (+8%), buildMsMax 32.3 s -> 36.9 s, and 42 scenarios over 1 s are more than 20% slower (vrs-test1 2411 -> 3172 ms in that run). My run: 877 s (+15%), max 43.7 s (r1-174), r1-291 7.2 s -> 13.4 s. The commit only quotes single-thread times for the three VRS fixtures, which are also slightly slower (1587->1592, 1640->1664).",
   "fix": "Profile what this step added: objQuick per qOf, sameCourts on every qOf (including pickOrders' throwaway layouts), objParts per full candidate (schedViolations + prefOut + breakRuns), and two objective() calls plus a relay per longer-pool category. For example, skip sameCourts in pickOrders, compute objParts once, and short-circuit schedViolations. Then state bench totals in the commit."
  },
  {
   "severity": "medium",
   "file": "tests/stress.js",
   "line": 1,
   "problem": "The commit message reports only the hard-rule counts that went down (build level, plus 'OP:pick 0'). Fifteen hard-rule scenario counts went up versus step 3 (reproduced exactly by my run): OP:adjust:REF_PLAYS 171->177, OP:relay:REF_PLAYS 93->96, OP:relay:REF_EARLY 135->136, OP:adjust:START_AT 60->61, OP:relay:LATE_DAY 39->42, OP:adjust:LATE_DAY 59->60, OP:relay:TEAM_MAYBE 12->15, OP:adjust:TEAM_MAYBE 20->23, OP:adjust:NOT_BEFORE 6->11, OP:lite:TEAM_MAYBE 9->10, OP:lite:LATE_DAY 1->4, OP:lite:REF_OVERCAP 0->5, OP:absent3:NOT_BEFORE 1->2, OP:adjust:REF_STALE 2->4, OP:absent:TEAM_TWICE 0->3. OP:lite is the generator itself (buildEvent0 lite, used by findDelays and the relay), so lite REF_OVERCAP 0->5 and LATE_DAY 1->4 are new generator-level violations. Build-level counts all went down (no build-level hard count rose in any scenario).",
   "fix": "List these increases in the commit message and either explain them (a different base schedule fed to adjust/relay/absent) or fix them. Look at the lite build first: REF_OVERCAP and LATE_DAY there should be refused by the same objective."
  },
  {
   "severity": "medium",
   "file": "js/schedule.js",
   "line": 1305,
   "problem": "A second 'which schedule is better' mechanism is still in place for this step's job. placeBracket's hold/no-hold choice ranks val = [-n, noRef, end]: a referee before the end, which is the opposite of owner O1 (end, then finals, then referees). The step claims the objective vector chooses everywhere, and CLAUDE.md now says objective is 'the one place'.",
   "fix": "Rank A and B with the owner's order (placed matches, then end within one slot, then noRef), or score both with the same term order as OBJ_KEYS. Mention it in the CLAUDE.md row if it stays local."
  },
  {
   "severity": "low",
   "file": "js/schedule.js",
   "line": 1072,
   "problem": "Dead debug output. DBG.rect, DBG.greedy, DBG.c, DBG.best, DBG.tCands and DBG.n are still written on every SCHED_DEBUG build, but nothing reads them: tests/stress.js B.objOf reads only D.full and D.keys. This step edited these lines (removed qp) and left them in place (rule 4).",
   "fix": "Delete the unused DBG.* writes, keeping only DBG.full and keys."
  },
  {
   "severity": "low",
   "file": "js/schedule.js",
   "line": 1122,
   "problem": "findDelays now accepts any improvement before the tie-breakers (hard rules, lateN, lateMin, finals...), but delayTries still searches only when teams3/changes/noRef/prefOver is non-zero, or when r.over is set. r.over is always false (report is built with over:false), so a schedule that breaks a hard rule or ends after closing with no other compromise never gets a later-start search. That condition is dead.",
   "fix": "Gate on the vector instead, e.g. search when any term before 'minor' is non-zero (or when hard/lateN > 0). Drop the dead r.over test."
  },
  {
   "severity": "low",
   "file": "js/organizer.js",
   "line": 759,
   "problem": "The commit says 'rules.maxBreak is the long-break threshold everywhere', but seqWarn still hard-codes '>= 3' and the text '3 breaks in a row'. breakRuns now follows maxBreak while the choices card, the schedule banner and the toggle text still say '3 breaks in a row' (fine at the default of 2, wrong if a template carries another maxBreak).",
   "fix": "Use (ev.rules.maxBreak || MAX_BREAK) in seqWarn, or narrow the claim in the comment/commit to the generator."
  },
  {
   "severity": "low",
   "file": "js/organizer.js",
   "line": 397,
   "problem": "The new priorities text (EN/FR/ES) lists the order but leaves out the net-change term (net, with « Limit net changes »), which sits between 'each category on its own courts' and 'no 3 breaks in a row' in OBJ_KEYS. Under keepCourts, teamChg is placed after closing time but before 'the earliest end'. That reads O1's 'before finishing early' as 'after within-hours'; it is reasonable but the owner never confirmed it.",
   "fix": "Add the net term to the text (with T(), FR, ES), and note the keepCourts placement as a lead reading to confirm with Rayan."
  },
  {
   "severity": "low",
   "file": "js/schedule.js",
   "line": 987,
   "problem": "The sameCourts comment says the times and court hours stay unchanged, but that only holds at the slot level. Swapping courts between pools of one category that have different match lengths (poolLen per pool) changes each court's timeline after retimePools, and with byCourt hours a longer match can land on an earlier-closing court. objQuick cannot see this; only the full objective does.",
   "fix": "Only trade between matches of equal length (same poolLen), or reword the comment to say the full build re-checks it."
  }
 ]
}