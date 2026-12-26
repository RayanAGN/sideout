# One category, pools of 4, few courts: why the day ends late, and a fix

Worktree: /home/user/dx1 (nothing committed). Patch: /tmp/claude-0/s/044065882602/scratchpad/diag/single-cat.patch
(js/sched/place-pools.js, js/sched/build.js, tests/unit/place-pools.test.js). Every number below comes from a build I ran
(`audit/gen.js`, closing 18:00, 60-minute matches, all settings default, the organizer's path with « whichever ends first »).

## 1. The five tournaments

END / minutes after closing / rows off the hour / pool matches without referee / hard rules broken. « way »: `pool` = 4 pool
matches each, `po` = 3 pool matches and everyone in the bracket.

| Tournament | Lower bound (by hand) | 18.152 | Copy before my change | After my change |
|---|---|---|---|---|
| 3 courts, 8 teams | 18:00 (po, two pools of 4 in 5 rounds) | 18:15 / +15 / 7 / 2 / 0 (po) | 19:00 / +60 / 0 / 0 / 0 (pool, one pool of 8) | **18:00 / 0 / 0 / 0 / 0** (po) |
| 4 courts, 9 teams | 18:00 (pool, the pool of 9 in 6 rounds); 18:25 is the floor of the po way | 18:15 / +15 / 6 / 3 / 0 (pool) | 18:25 / +25 / 3 / 2 / 0 (po) | 18:25 / +25 / 3 / 2 / 0 (po): **not fixed** |
| 6 courts, 16 teams | 18:00 | 18:00 / 0 / 0 / 0 / 0 (pool, 8+8) | 19:00 / +60 / 0 / 0 / 0 (pool, 8+8) | **18:00 / 0 / 0 / 1 / 0** (po, 4 pools of 4, main + consolation) |
| 4 courts, 10 teams | 18:00 | 17:15 / 0 / 6 / 3 / 0 (the 5-minute rests) | 18:00 / 0 / 0 / 1 / 0 | 18:00 / 0 / 0 / 1 / 0 (same) |
| 4 courts, 12 teams | 18:00 | 18:00 / 0 / 0 / 0 / 0 | 18:00 / 0 / 0 / 0 / 0 | 18:00 / 0 / 0 / 0 / 0 (same) |

With the way forced to `pool` (« one way for all », what the bench builds):
- 6 courts, 16 teams: 18:00 on 18.152, 19:00 in the copy, **18:00 after** (the same grid as 18.152, 0 match without referee).
- 3 courts, 8 teams (one pool of 8): 19:00 on 18.152 and in the copy, **20:00 after**. See section 3, « what it costs ».
- 4 courts, 9 teams (one pool of 9): 18:15 on 18.152, 19:00 in the copy, 19:00 after.

Lower bounds. 3 courts / 8 teams: the category plays at most 3 matches at once (`refRoom(8)` = 3). Chris's order of a pool of 4
needs two courts in its 2nd and 4th rounds; two pools in that order cannot both end in round 5, so both orders kept match for
match give 6 rounds and 19:00. One pool in its order and the other re-ordered with « 2 vs 3 » still last and alone gives 5 rounds,
quarter-finals at 14:00 and 15:00, the final over at 18:00. 4 courts / 9 teams: in the po way the pool of 5 needs 6 rounds and
the bracket of 9 starts with a play-in match of 25 minutes, so 15:00 + 25 + 3 rounds = 18:25: that is where the rows off the
hour (15:25, 16:25, 17:25) come from; it is not a search failure. 18:00 exists only in the pool way, the pool of 9 in 6 rounds.

## 2. Where the time was lost, and why

All of it is in the step that places a pool again in fewer rounds (`tighten`, js/sched/place-pools.js; line numbers of the copy,
commit b54d64d).

a. **Two pools of 4, both orders kept match for match** — `tighten` line 1526 and `tightPool` line 1547 (its loop
   `for (let s = strict && i ? put[i - 1][0] : s0; ...)`). Change (c) made a pool of 4 keep every match in order. The first pool
   comes down to 5 rounds, the second cannot (see above) and stays at 6. The forecast then prefers one pool of 8 at 19:00. The
   owner's rule allows more than the code did: a default order may change when that removes a round and the last round stays.
b. **6 courts, 16 teams: this comes from change (c) only indirectly.** On 18.152 the 18:00 grid is a court-per-pool layout (8
   rounds) placed again in 6: pool A stayed in its order (rounds of 4, 4, 0, 4, 4), pool B was re-ordered in the middle with its
   last round of 4 matches kept at 14:00. That layout was among the 3 best only because every candidate ended at 18:15 there.
   In the copy the column layouts end at 19:00 and rank first, `tighten` is run on those 3 only (`SEARCH.tighten`, build.js line
   251 and 850), finds nothing on them, and the court-per-pool layout is never tightened. So: selection, not the order code.
c. **The search spends its steps on lengths that cannot exist** — `tightPool` line 1606:
   `lo = s0 + ceil(matches / room) - 1`, 3 rounds for the 16 matches of a pool of 8 in a category of 16. Each impossible length
   costs a whole search of 20 000 steps, and a call has 60 000: the budget was gone before the length that works. Measured on
   the 12 sentinels (first build): 1 152 200 search steps in the copy, many builds at the limit of 3 calls x 60 000.
d. **4 courts, 9 teams, 18:00:** the pool of 9 in 6 rounds exists (found with the step limit raised to 3 000 000: END 18:00, 2
   matches without referee, no row off the hour) but needs 116 000 to 325 000 steps with a pruning I tried, 600 000 to 1 800 000
   without, and the build took 21 to 25 s. Out of reach of this search; a constructive order for 9 teams would be needed.

## 3. My change

**What** (192 lines added, 76 removed, tests included):
1. `orderKept(divs, P)` (new, place-pools.js): what `tighten` keeps of a pool's order, as a short list of tries.
   A typed order: `all` (every match in order), nothing else, ever. One of Chris's orders that the layout ends on its last
   round: `all` first, then `last` (only its last round, strictly after every other match of the pool). A pool whose big
   matches the columns keep for the end: `last` (the copy left these pools alone). Anything else: free, as before. A column
   layout that already plays a pool of 5 to 9 without its last round (the placer's own looseness, in CLAUDE.md) stays free:
   tighten never breaks what a layout keeps, and keeps no more.
2. `lastRoundAt(d, p, gp)`: the one definition of « the last round » (the last matches of Chris's order that share no team),
   taken out of `tapeJobs`, which used it for the columns, and now read by `tighten` too.
3. `tightFloor`: the shortest length worth a search, from two counts no schedule escapes (the busiest team plays at most
   « max in a row » rounds then rests; a round holds no more than the room, the free courts, half the teams).
   `tightGrid` and `tightOrder` are `tightPool` cut in three (it passed 80 lines); no other logic in them.
4. `packPools` marks every fixed order as kept by the layout (`ordKeys`), not only pools up to 4 teams: `regroup` and `polish`
   then leave them alone. The reason the copy had narrowed it (a pool of 8 must be able to lose a round) is now `orderKept`.
5. build.js: `tighten` also runs on the best court-per-pool schedule whatever its rank (one more call, at most one more
   schedule completed). And the owner's rule at the judge: a schedule where tighten changed one of Chris's orders
   (`t.reordered`) is completed after the others and dropped unless it beats, on a priority (`OBJ_MAIN`, never a tie-breaker),
   the best schedule that keeps every order.

**Answer to the design question.** `tighten`: typed order never; Chris's order whole when that already removes the round, else
only its last round, and the re-ordered schedule is kept only for a real gain. `regroup`: it removes no round, so it never
moves a match of a pool whose order the layout keeps; that already was its rule (`ordKeys`, `tl`, `sw`), point 4 extends it to
pools of 5 to 9 in court-per-pool layouts. Both layouts go through the same `orderKept`.

**The unit tests.** `TZ=America/Toronto node --test tests/unit/`: 138 tests, 137 pass, 0 fail, 1 todo (vrs-1218a, known).
- build.test.js « an order typed by the organizer and Chris's order for a pool of 4 are played in that order »: passes,
  unchanged. Both halves hold: on that tournament the re-ordered schedule ends at the same 14:45 and was better only on the
  tie-breakers (62 against 83), so the guard of point 5 drops it. Without the guard this test failed on its pool-of-4 half.
- place-pools.test.js: the 18.153 test asserted both pools of 4 stay in order after tighten; it now asserts pool A in order in
  5 rounds, pool B in 5 rounds with its last match alone and last, and `reordered` set. One test added: the same pools with the
  second order typed stay in order, the typed pool keeps its 6 rounds.
`python3 tests/structure.py` passes (layers, headers, no function over 80 lines, nothing dead); `tools/format.sh` was run.
`python3 tests/regression.py` (no update): 6 differences before my change and 6 after, the same checks; `wayFirst` was
« BROKEN » in the copy (16:30, no earlier way) and is 15:45 with the `po` way after (reference: 16:00).

**Why it is the smallest.** No new setting, no change to the placers, the judge's order or the rest rule; the existing
mechanism (tighten as one more candidate) is extended. I tried the pieces alone: the tries of `orderKept` without the floor
fix 3 courts / 8 teams but cost 1 634 200 steps on the sentinels; without point 5 the forced pool way of 6 courts / 16 teams
stays at 19:00 and the build test above fails.

**What it costs elsewhere** (12 sentinels, `tests/stress.js --compare`, hard rules the same in every scenario):
- Against the copy before my change: 2 better, 2 worse, 8 identical. Better: e-refpair-rc1 ends 45 min earlier, r1-219 40 min
  earlier (3 more pool matches without referee, 6 more court changes). Worse: n-16t-6c-2x2 4 more court changes (same end),
  vrs-test1 1 more long break (same end). In both the copy's schedule is no longer a candidate, the judge did not pick worse.
- Against 18.152: 3 better (vrs-test1, r1-219, r1-201), 3 worse (a-maxplay1 +45 min after closing, r1-230 +65 min after
  closing, r1-168 +30 min). Those three were already worse in the copy and no variant of mine moved them: not this cause.
- Build cost, counted (wall time is useless here, the machine was at load 10 to 20): schedules completed 660 -> 664, calls of
  tighten 36 -> 45; share of the build time spent in tighten, summed over the 12: 3.97 -> 3.54 (e-maxplay4 0.57 -> 0.00,
  a-15t-maxplay3 0.32 -> 0.56, e-refpair-rc1 0.36 -> 0.61, r1-201 0.22 -> 0.16).
- **The price of the rule:** 3 courts, 8 teams with the way forced to `pool` goes from 19:00 to 20:00. The 19:00 of 18.152 and
  of the copy plays the pool of 8 in 6 rounds by breaking Chris's last round (measured: « last round BROKEN » on both). With
  the last round after every other match 6 rounds cannot exist on 3 courts: the 12 other matches would fill 4 rounds of 3, each
  team resting once, and a rest in round 1 or 4 means 3 in a row, so all 8 teams would rest in rounds 2 and 3, which hold 4.
  The default path is not touched (18:00, po). If the owner prefers 19:00 there, it is one line in `orderKept`.

## 4. What I tried that did not work

- `last` for every pool with one of Chris's orders, even where the layout does not keep its last round: n-16t-6c-2x2 ends 45
  min later without point 5; kept only where the layout keeps it.
- Tightening every court-per-pool schedule (up to 4 more calls) instead of the best one: r1-201 ends 10 min later than the
  copy, the other sentinels as with one, 54 calls instead of 45.
- A pruning inside the search (can the matches left still fit): fewer steps (434 800) but each step costs more, and it gained
  no schedule on the sentinels over the floor of point 3; dropped.
- A looser « last round » (it may share its round with earlier matches): 3 courts / 8 teams ends at 18:00 too but both
  pools lose their order and « 2 vs 3 » is no longer alone; rejected as not the owner's rule.
- Raising the step limits for the pool of 9: 18:00 found, 21 to 25 s per build; rejected.

## 5. What I did not verify

- The whole bench (forbidden here): only the 12 sentinels and the 5 tournaments. Point 4 stops `polish` and `regroup` on
  pools of 5 to 9 in court-per-pool layouts; the sentinels' schedules are identical with and without it, the other 405
  scenarios are not measured. `tests/bench-baseline.json` and `tests/golden.json` were not updated.
- Wall-clock build time (« 1 to 2 s on Chris's three tournaments »): not measurable under this load; only the counts above.
- `tests/regression.py --ui`, the pages, the server, a phone: not run.
- No independent review of the diff (rule 2 of the working agreement) was done.
- The forecast of the status bar (quick build) still says 19:00 for 6 courts / 16 teams in the forced pool way while the real
  build gives 18:00: the quick build tightens one schedule only. Not changed.
- 4 courts / 9 teams stays 25 minutes after closing; a-maxplay1, r1-230 and r1-168 stay worse than 18.152.

END OF REPORT
