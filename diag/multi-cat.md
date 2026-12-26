# Family multi-cat: why the day ends late when several categories share the courts

Copy studied: /home/user/dx2 (18.152 + honest rest rule + playoff hole filling + packPools ordKeys / strict tighten), HEAD b54d64d,
working tree clean. Every number below comes from a command run in this session (outputs kept under
/tmp/claude-0/s/044065882602/scratchpad/diag/mc/). Result in one sentence: the five tournaments of the family are AT the bound of
the current rules (the forecast says the same end), so I changed no code; the hour is lost to one default pool order, and two
smaller losses sit beside it, each documented with a measured proposal that is not mine to apply.

## 1. The five tournaments

Bound = the earliest end the current rules allow (Chris's order of a pool of 4 kept strictly, a category referees itself, max 2 in
a row, 60-minute slots), proved by count in section 2. « After » = the copy after my change: identical, since my patch is empty.

| # | Tournament | Bound | 18.152 | Copy before | Copy after |
|---|---|---|---|---|---|
| T1 | 6 courts, 8 + 8 | 19:00 | 18:15 (+15), 7 off-hour rows, 5 of 38 no referee | 19:00 (+60), 0 rows, 4 of 46 | same |
| T2 | 5 courts, 8 + 4 + 5 | 19:00 | 18:15 (+15), 7 off-hour rows, 0 of 42 | 19:00 (+60), 0 rows, 0 of 46 | same |
| T3 | 7 courts, 9 + 10 + 5 | 19:00 | 19:00 (+60), 1 off-hour row, 2 of 66 | 19:00 (+60), 1 row (a 25-min round), 1 of 66 | same |
| T4 | 10 courts, 16 + 12 + 8 | 19:00 | 19:00 (+60), 3 off-hour rows, 0 of 85 | 19:00 (+60), 0 rows, 0 of 85 | same |
| T5 | 8 courts, 8 + 8 + 6 | 18:00 | 18:15 (+15), 7 off-hour rows, 7 of 52 | 18:00 (0), 0 rows, 1 of 52 | same |

Hard rules broken: none, in all 15 schedules. The forecast of the status bar equals the real end in the five (19:00, 19:00, 19:00,
19:00, 18:00) and in all 105 tournaments of the sweep below: the capacity screen already says « does not fit ».
The 18:15 of 18.152 was the 15-minute trick (rows at 11:15 ... 17:15), which the honest rest rule removed. The copy without
change (c) (experiment exp-noc) gives the same five ends: (c) costs nothing here.
T1 and T2 keep the 'pool' way (46 matches) because both ways end at 19:00: see loss D.

## 2. Where the time is lost, and why

### A. The structural hour: the default order of a pool of 4 that sends 2 teams or more on (the cause in T1, T4 and most of the sweep)

- js/sched/pools-model.js, SEQ_DEF[4][2], lines 400-407: 1-4, 1-3, 2-4, 1-2, 3-4, 2-3. Chosen by poolQ (lines 363-367) whenever
  the pool sends 2 teams or more on, which is ALWAYS the case in the 'po' way (every team in a bracket: q = 3).
- Kept strictly by js/sched/place-pools.js: STRICT_ORDER_UPTO = 4 (line 334) in packTape, and by tighten / tightPool (lines
  1524-1621) since change (c).
- Count (enumerated, mc/shapes.py, output mc/shapes.txt): team 1 plays matches 1, 2 and 4, team 2 plays 3 and 4, team 3 plays 5
  and 6. Played strictly in that order with max 2 in a row, the pool cannot end in 4 rounds, and in 5 rounds only as 1, 2, 0, 2, 1
  matches per round. A category of k pools of 4 that referees itself plays floor(8k/5) matches at once (refRoom,
  js/sched/contract.js lines 148-151), fewer than the 2k that shape needs: such a category always needs 6 pool rounds, for k = 1 to
  6. 9:00 + 6 rounds = 15:00, a bracket of 8 has 3 rounds, 18:00 with zero slack.
- So every category ends its pools at 15:00 together, and as soon as the first playoff round holds more matches than there are
  courts the day ends at 19:00. T1: 8 quarter-finals, 6 courts. T4 (grid, copy): 15:00 holds 10 of the 18 first-round matches,
  31 playoff matches for 30 cells before 18:00. The 'pool' way is no escape: a pool of 8 with 4 matches each is 16 matches at 3 at
  once = 6 rounds; a pool of 5 cannot be played in 5 rounds (enumerated: no shape), 6 at least.
- T3 is bound by count whatever the order: 66 matches for 63 cells. T2 is bound under the current order: 'pool' has 46 matches
  for 45 cells, 'po' ends every pool at 15:00 (the pool of 5 needs 6 rounds, the lone pool of 4 plays 1 at once) and its next
  round needs 7 courts (4 quarter-finals, 1 quarter-final, 2 semi-finals) for 5.
- Measured lever (NOT applied: an order of Chris's may change only « when that removes a round and keeps the same last round »,
  the owner's call, and tighten's order policy is another agent's). Order N = 1-2, 3-4, 1-3, 2-4, 1-4, 2-3: same last match
  (2 v 3), no team 3 in a row on one court, 4 rounds on 2 courts, and a category of 2 to 6 pools ends in 5 rounds instead of 6
  (enumerated). Experiment exp-ordN: T1 18:00, T2 19:00, T3 19:00, T4 18:00, T5 18:00, no hard rule broken, referees unchanged.
  T2 forced to the 'po' way with N ends at 18:00 (the 8 end their pools at 14:00; 2 of 42 matches without a referee, both
  playoffs), but « Generate » keeps 'pool' at 19:00 because the forecast says 19:00 for both ways (see section 4).
  Sweep of 105 default tournaments (2 to 4 categories, mc/sweep.js): 56 end after closing in the copy, 32 with N; 37 end one
  hour earlier, 24 come back within closing, 0 end later, 0 hard rule broken, matches without referee 221 -> 200 in total.
  Chris's own order for 1 qualifier (SEQ_DEF[4][1]: 1-3, 2-4, 1-4, 2-3, 3-4, 1-2) gives exactly the same ends on the 105 but
  changes the last match. A variant that does not open with the big match (1-3, 2-4, 1-2, 3-4, 1-4, 2-3) has the same shapes
  and the same end as N on each of the 105 (0 hard rule broken, 200 without referee); of the five, T1 and T4 run: 18:00.
  Diff: /tmp/claude-0/s/044065882602/scratchpad/diag/multi-cat-proposal-pool4-order.diff (data only, 6 lines).

### B. The order the categories take the playoff courts (1 tournament of 105: 8 + 4 + 5 on 6 courts, 19:00 for 18:00)

- js/sched/place-playoffs.js, placePlayoffs, lines 391-395: three orders are tried (pools ending first, list order, reverse).
  With default settings every category ends its pools at 15:00, so the three are one: the list order.
- The grid (copy): 15:00 A:QF1 A:QF2 B:SF1 A:QF3 A:QF4 B:SF2 | 16:00 A:SF1 C:QF . A:SF2 . B:F | 17:00 A:F C:SF1 C:SF2 | 18:00 C:F.
  B (4 teams, 2 rounds, one hour of slack) takes the last 2 courts of the 15:00 wave; C (5 teams, 3 rounds, no slack) waits.
- Measured proposal (the playoff placer is another agent's, so not applied): one more order, the category whose bracket would end
  last goes first. That tournament: 18:00, forecast 18:00, 2 of 46 matches without a referee instead of 0 (the two semi-finals of
  B at 16:00: the judge ranks the end first). It is the only one of the 105 whose vector changes. Sentinels: 1 better (r1-233,
  end -5 min), 0 worse, 12 same. Structure check green (written as its own function, bracketOrders), unit tests 136 pass, 0 fail,
  1 todo. Diff: /tmp/claude-0/s/044065882602/scratchpad/diag/multi-cat-proposal-playoff-order.diff

### C. A small category is never asked to end its pools early (10 + 6 on 5 courts, 19:00; 18:00 fits by count)

- Copy: A (two pools of 5) plays 4, 4, 2, 2, 4, 4; B (one pool of 6, 9 matches, 2 at once) is spread over 7 rounds and ends at
  16:00, while court 2 stays empty at 11:00 and 12:00; B's bracket then ends at 19:00.
- By count: B in 5 rounds (2, 2, 1, 2, 2 is playable, enumerated) ends at 14:00, A in 6 rounds beside it, B's two quarter-finals
  at 14:00 and 15:00, final at 17:00. I did not build that schedule.
- js/sched/place-pools.js, poPriority, line 913: a category is only given priority when ITS OWN first playoff round exceeds ITS
  courts. Forcing the priority for B by hand still gave 19:00 (same pool rows): the columns of packTape do not make that shape.
  Not fixed.

### D. A tie on the end keeps the way with more matches (T2, and T1)

- js/organizer.js, capStatusNow, line 540: `if (r2 && r2.end < r.end)`. The other way is taken only when it ends strictly earlier.
- T2 forced: 'po' 19:00 with 42 matches, 1 match after closing, 0 court changes of categories; 'pool' 19:00 with 46 matches, 2
  after closing, 9 court changes. The copy keeps 'pool'. A page file, outside my remit; comparing with objCmp would settle it.

## 3. My change

None: /tmp/claude-0/s/044065882602/scratchpad/diag/multi-cat.patch is the empty output of `git -C /home/user/dx2 diff`.
Why nothing is the smallest honest answer: within the pool layouts, their ranking and the build's search there is no hour to
take on T1 to T5, the counts above say so and the forecast already tells the organizer. The three levers that do move ends are
an order of Chris's (A), the playoff placer (B) and a page (D), all outside what I was allowed to patch.
In /home/user/dx2 as it stands: `python3 tests/structure.py` green, `tools/format.sh --check` clean, unit tests 137: 136 pass,
0 fail, 1 todo (vrs-1218a).
Sentinels of the copy (13 scenarios, --no-ops): 0 hard-rule failure. Against 18.152: 8 better (the 15-minute rows gone, ends
10 to 15 min earlier), 3 worse (r1-0 +30 min, r1-94 +145, r1-156 +100). Against 18.152 + the rest rule alone: 10 better, 0 worse,
3 same, so the three regressions come from the honest rule, not from (b) or (c).
Cost of proposal A on the sentinels (exp-ordN against the copy): 5 better (r1-156 -40 min after closing, r1-3 end -45, r1-233 end
-40, vrs-test1, vrs-facile1), 2 worse on the finals only (r1-0 finGap +5, r1-94 finGap +155; neither ends later), 6 same; pool
matches without referee 0 -> 3 (r1-3); summed build time 117.6 s -> 176.7 s on a machine two other agents were using.
Three unit tests fail with it by design (they pin Chris's order: tests 109, 113, 119).

## 4. What I tried that did not work

- Undoing change (c) (tighten free again on pools of 4): the same five ends.
- « Referees from another pool » on (existing setting): T1 18:00, T2, T3, T4 19:00. Not a default, and it does not help T4.
- Forcing each way: T3, T4, T5 are one hour worse in 'pool' (20:00, 20:00, 19:00); T1 and T2 tie at 19:00.
- Forcing B's priority in 10 + 6 on 5 courts: 19:00 again.
- The extra playoff order on the five: no change (it only moves 8 + 4 + 5 on 6 courts).
- With order N the forecast (the light search) says 19:00 for two tournaments that the full build ends at 18:00 (16 + 8 on 7
  courts, 16 + 12 + 8 on 10 = T4), and for T2 in the 'po' way, which is why T2 stays at 19:00 with N: a mismatch the copy
  does not have (0 of 105), to settle before N is published.

## 5. What I did not verify

- The whole bench, `tests/regression.py` (with or without --ui), the tools after generation (--no-ops everywhere): not run.
- Build times: the machine was shared, the +50 % of proposal A is one noisy run.
- The sweep's bound is the cheap one (cells, and the longest category alone); 72 of 105 are on it, 33 sit 60 min above it.
  I proved the true bound for T1 to T5 only. Of the 33, T1, T4 and the two cases B and C are explained above; the other 29
  show the pattern of A in the sweep's columns (every category ends its pools at 15:00 or later) but I did not count each.
- 10 + 6 on 5 courts at 18:00: counted, not built.
- Whether Chris accepts 2 v 3 last after 1 v 4 (N), or wants 1 v 2 away from the first round: a product question.
- Nothing on the server, a phone or a real account: all of this is the generator run in Node on fictional teams.

END OF REPORT
