# Playoff placer (js/sched/place-playoffs.js): why schedules end later than they could

Copy: /home/user/dx3 (starts at b54d64d = 18.152 + the wip changes a, b, c). Nothing committed, nothing pushed.
Patch: /tmp/claude-0/s/044065882602/scratchpad/diag/playoffs.patch (place-playoffs.js + one unit test). Optional second
patch, NOT in the first: /tmp/claude-0/s/044065882602/scratchpad/diag/playoffs-lateN-optional.patch (see 4).
Every number below comes from a run on this machine. "Copy" = the copy before my change. "After" = with playoffs.patch.
## 1. Each tournament

Single tournaments, built with the audit's gen.js on 18.152 (97bf623), the copy, and after. "Off-grid rows" = rows of the
grid whose start is not a whole number of slots after opening. Hard rules: none broken in any of the 21 builds below.

| Tournament | Lower bound | 18.152 | Copy | After |
|---|---|---|---|---|
| PO-1 (t22): 10 teams, 3 courts, main 6 + cons 4 | 17:15 (hand: pools end 14:15, longest path 3 rounds of 60) | 18:15, 0 late, 2 off-grid, 0/28 no ref | same | **17:15**, 0, 2, 0/28 |
| t15: 20 teams, 6 courts, main 12 + cons 8 + third | 16:55 by the longest path alone (hand, courts not counted) | 17:55, 0, 4, 0/49 | same | **17:30**, 0, 5, 0/49 |
| PO-5 (t10): 3 categories, 6 courts | not computed | 17:30, 0, 4, 0/59 | same | 17:30, 0, 4, 0/59; Women's final 16:30 -> 16:15 |
| PO-6 (t13): 16 teams, cons in 1 set, 4 courts | 16:30 (the audit's count, not mine) | 16:50, 0, 3, 0/39 | same | same |
| PO-3 (t14): 12 teams, main 4 + cons 8, 4 courts | 15:45 if the 4 cons quarter-finals go first (hand) | 17:00, 0, 6, 0/28 | 16:45, 0, 2, 0/28 | same as copy |
| Item 3: 8 Men 6x6, 3 courts, defaults | 18:00 (the lead's hand count, pools ending 14:00) | 18:15, 15 late, 7, 2/19 | 19:00, 60 late, 0, 0/23 | same as copy |
| 12 Coed 6x6, 3 courts, main 8 + cons 4 | 19:00 from pools ending 15:00 (path QF4, SF2, F) | 19:00, 60 late, 0, 0/28 | same | same |

The four scenarios of item 1, from the bench (lb = the bench's own lower bound in minutes; off-grid rows not measured
there). No hard rule broken and no match without a referee in any of them.

| Scenario | lb | 18.152 | 18.152 + (b) alone | Copy, filling off | Copy | After |
|---|---|---|---|---|---|---|
| r1-200 | 747 | d2 01:30, late 390 min / 47 matches, finGap 1780 | 01:30, 390 / 49, 1755 | 02:00, 420 / 46, 1855 | 02:00, 420 / 44, 1680 | = copy |
| r1-147 | 637 | d2 15:00, 0 late, finGap 695, catChg 10 | 15:00, 0, 745, catChg 16 | 15:00, 0, 695, 10 | 15:00, 0, 745, 16 | = copy |
| r1-165 | 500 | 19:05, late 35 / 1, finGap 480 | 19:05, 35 / 1, 525 | 20:35, 125 / 5, 555 | 20:35, 125 / 5, 555 | = copy |
| r1-298 | 595 | 20:20, 0 late, finGap 730 | 20:20, 0, 770 | 20:05, 0, 720 | 20:05, 0, 720 | = copy |

Note: r1-165 ends 90 minutes later on the copy than on 18.152 and r1-200 30 minutes later, with the filling on or off:
not change (b), not the playoff placer; it came with (a) or (c). I did not look further.

## 2. Where the time is lost, and why

**PO-1: reproduced, a real defect.** place-playoffs.js, `roundOver` (l.132-135 of the copy) with `waitsMain` (l.103):
a consolation no longer than the main bracket may not start before the END of the main round before it. With 2
quarter-finals on 3 courts, court 3 stays empty for an hour while the 4 consolation teams wait; the next round then has
4 matches (SF1, SF2, cSF1, cSF2) for 3 courts, one overflows, and the consolation final is played alone a round after
the main final. One hour lost on a day that had the court free. Same cause on t15 (25 minutes).

**PO-5: reproduced, a real defect, half fixed by the same change.** `courtWaits` rank 3 (a court held for another
category): the main SF2 refuses it and waits for its own court, the consolation semi-finals accept it, so they play
before a main semi-final and the Women's final is at 16:30. After my change it is at 16:15. I did not write a "main
first" rule inside `tryRound`.

**PO-6: reproduced, not fixed.** The consolation quarter-finals of a round take every court before the next main round
is placed, so the main semi-finals start 20 minutes late. A main-first try would always win at the bracket's own judge
(`bracketVector`), even when the day ends later. Not prototyped.

**PO-3: reproduced, by design.** The comment on `waitsMain` says: "a longer one cannot line up with the main final, so
it keeps its own rounds and waits for nothing", and the test « a consolation longer than the main bracket keeps its own
rounds » records it. Ending at 15:45 would mean the main final waits behind the consolation. A question for Rayan.

**PO-2, PO-4, PO-7, PO-8: not attempted** (the forecast, the referees, which court is borrowed: not the time lost).

**Item 3: the placer is not where the hour goes.** The bracket takes 4 rounds in every version (QF x3, QF4 alone,
SF1 + SF2 together, F), which is the bound for 7 matches on 3 courts, since QF4 -> SF2 -> F is a chain. A hand-made pool
phase ending at 14:00 gives 14:00 QF x3, 14:40 QF4, 15:20 SF x2, 16:00 F (40-minute matches): the same end as the lead's
hand count, with the two semi-finals together. On the copy the pools end at 15:00, not 14:00: the way kept is "pool"
(one pool of 8, 16 pool matches); forcing "po" gives two pools of 4 on courts 2 and 3 only, court 1 empty all day, pools
still ending 15:00. That hour belongs to the pool placers and the choice of the way.

**Item 1: the filled try does not win wrongly in `objPlaced`.** I rebuilt 18.152 + (b) alone and got the lead's four
results exactly. Then, layout by layout, with the filling on and off, on the judge of the whole schedule:
133 layouts better with the filling, 136 the same, **1 worse** (270 layouts common to both runs, the 4 scenarios).
What makes the schedule kept worse is downstream, in build.js:
- r1-147 and r1-165: the best schedule by the judge is better with the filling (r1-147 ends 5 minutes sooner; r1-165
  has its finals 15 minutes sooner in sum). The schedule KEPT is not that one: `groupedOf` (build.js l.602) recommends
  a grouped schedule within 30 minutes of the best, and with the filling it picks another one, with later finals.
  That is the grouping rule (18.142) doing its trade, not a wrong choice in the placer.
- r1-200 and r1-298: the best schedule without the filling is a derived one (regroup / tighten, made from the 3 best
  only, build.js l.837 and l.850). With the filling the ranking of the layouts changes, the top 3 are others, and that
  derived schedule is never made. Raising both widths from 3 to 8 on 18.152 + (b) brings r1-200 back to the measures
  of 18.152; r1-147, r1-165 and r1-298 stay as they were.
- The 1 layout that got worse (r1-200): 53 matches after closing instead of 51, for finals 5 minutes sooner in sum.
  `objPlaced` (objective.js l.435) does not hold the number of late matches, the third term of the owner's order; the
  whole-schedule judge adds it afterwards (l.444). That is a real blind spot of the placer's judge. See 4.

On the copy itself (with a and c), filling on against filling off on the 20 sentinels: 11 better, 1 worse (r1-147), 8 the
same. r1-200 is BETTER with the filling there, r1-165 and r1-298 are identical.

## 3. My change

In place-playoffs.js only. What it does:
- `mainRound(B, T, m)`, taken out of `roundOver`: what a consolation match waits for in the main bracket. As before, the
  end of the main round before it. With `B.ahead`, the START of the last wave of that main round, so a consolation match
  takes a court the main round leaves idle. The consolation final is excluded: it still waits for the main semi-finals,
  so the two finals line up (Chris).
- `placePlayoffs` plays the try it kept ONCE more with the consolation ahead, only when a consolation match did wait
  (`aligned`), and `objPlaced` decides. One try more, not every try twice.
- `startTogether`: in that try only, the main matches of a wave are not held back to start with consolation matches
  (on a hand case of 20 teams the semi-finals waited 25 minutes for the consolation's, and the final with them).
- `numberAsPlayed`: the numbering of the rounds moved out of `placePlayoffs`, which was 84 lines with the new lines.

Why it is the smallest: no new setting, weight or judge; the existing rule gets one named exception that the existing
judge must prefer. Where it ends no sooner, the consolation waits as before and its teams referee the main round.

New test, written first and seen failing on the copy (expected 1 consolation match beside the quarter-finals, got 0):
« a consolation round does not wait for the main round before it beside an idle court when the day then ends sooner ».
The 8 existing tests of the file pass, Chris's two included.

Cost elsewhere, measured:
- 20 sentinels with every operation, copy -> after: measures the same in all 20, hard-rule counts the same, the full
  build identical in all 20 (so the gains of r1-0, r1-81, r1-131, r1-156 and a-5cats-8c are kept). Two quick builds
  differ: r1-0 (one category's main final 35 minutes sooner, 01:35 -> 01:00; its consolation final stays at 01:35, so
  the two finals are now 35 minutes apart) and r1-165 (same measures).
- 30 other named scenarios (the consolation ones, the first-time organizer's): fingerprints identical in all 30, after
  the build and after every operation.
- The 41 tournaments of the audit: END differs only for t22 and t15; matches without a referee and hard rules the same
  in all 41; t10 also changes (above); t19 has one alternative fewer in « Choices made », same schedule.
- `python3 tests/structure.py` passes; formatted with `tools/format.sh`; `node --test tests/unit/`: 138 tests, 137 pass,
  0 fail, the 1 known todo (vrs-1218a).
- `python3 tests/regression.py` fails on the copy BEFORE my change (6 differences, BROKEN: wayFirst) and its output is
  identical after: the reference was not updated for the wip commits. My change adds nothing to it.
- Build time: wall-clock is useless here (load average 9 to 18 on 4 cores; the same code gave 176 s and 571 s). Counted
  instead: calls of `tryRound` on the 20 sentinels, +3.5 % in total, +10.3 % at most (r1-81), 0 % in 11 of 20. That
  count was taken on the prototype just before the final clean-up, which builds the same schedules.

## 4. What I tried that did not work

- **The consolation ahead tried inside `placeBracket`** (judged by `bracketVector`): the bracket's judge cannot see the
  other categories, and the consolation took courts another category needed. 2 sentinels worse on the measures (r1-165
  finGap +90, r1-0 5 minutes more after closing), 3 more only flagged slow under load. Moved up to `placePlayoffs`, where
  `objPlaced` sees everything.
- **The consolation ahead at any time** (not beside the last wave): consolation semi-finals on held courts while
  quarter-finals waited, and the consolation final beside the main semi-finals. Dropped.
- **The wave guard for every try**: it moved two consolation finals of t19 from 16:10 / 16:15 to 17:00. Now limited to
  the try with the consolation ahead; t19 is back to the copy's schedule.
- **Late matches counted in `objPlaced`** (objective.js: `lateN` moved into `whenMeasures`). Layout by layout on r1-200
  it is never worse (9 layouts better, 46 the same, 0 worse). On the 20 sentinels: 1 better (r1-156: one late match
  fewer, finGap -10), 1 worse (r1-200: 2 late matches more, finGap +175), because the top 3
  for regroup / tighten change again. It makes the placer's judge agree with the owner's order, but I cannot show it
  better on 20 scenarios, so it is NOT in playoffs.patch. It is in playoffs-lateN-optional.patch (applies on top) for a
  whole bench to decide. I did not re-run it together with the final patch.
- **Wider regroup / tighten (3 -> 8)**: outside my family, tried only to prove the cause. It brings back 1 of 4.
## 5. What I did not verify

- The whole bench (417 scenarios): forbidden to me. I ran 50 of them. tests/bench-baseline.json and tests/golden.json
  are not updated; how many of the other scenarios change is unknown.
- Build time on a quiet machine (the 1 to 2 s rule on Chris's three tournaments).
- PO-2, PO-4, PO-7, PO-8: not reproduced. PO-5 and PO-6: not fixed at their cause (a main-first rule inside a round).
- The pages, the tools after a build beyond the 50 bench scenarios, the server, a phone. No independent reviewer read the diff.
- The referees of the main round when the consolation plays beside it: 0 match without a referee on the audits and the
  50 scenarios, but the consolation teams no longer all referee the round they used to. Chris asked for that line-up;
  the try is kept only when the day or a final is sooner. Worth showing him t22 before publishing.
- r1-0's quick build now has one category's two finals 35 minutes apart: the judge's trade (final sooner); Chris may not like it.

END OF REPORT
