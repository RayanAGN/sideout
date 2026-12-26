# 18.153 review fixes — log (one entry per finding)
Started 26 Dec. Base of this run: b1adf7d on rest-rule.

## 1 (major) thirds after lateN — FIXED
Reproduced: order test rewritten on the whole OBJ_KEYS + better({lateMin:30,lateN:5},{lateMin:30,lateN:1,thirds:1}): 2 tests failed.
Fix: OBJ_KEYS hard, lateMin, thirds, lateN, end…; comments objective.js/contract.js/build.js, CLAUDE.md, docs/horaire.md.
Commit: "18.153 review 1" (see git log). Unit folder 144/143 pass/1 todo after it; structure green.

## 2 (major) F2 not met once a schedule exists — FIXED (commit "18.153 review 2, 3, 5")
Reproduced (fix/r2.js): [8]/3 off 19:00, gain 0, not shown, tick after 19:00; same for 9/4, 8+8+6/8, 8+8/6.
Fix: js/tournament.js generate(ev) = buildEvent + wayAgain (other way built for real when box checked and late-or-thirds; also after untick when late).
All page builds go through generate (Generate click, jTry, jApply, fitApply, startEv, regenerate asks); probeWith too (lite).
After (fix/r2b.js): option shown, gain 60/25/60/60; tick after = tick first (18:00); untick = 19:00 / 18:25.
Test: tests/regression.py step allow3 (own page); fails on base archive (fix/reg1.py base), passes now. New key -> golden differs until the lead updates.
NOT covered: fitProbe0 with counts (capacity fit before a schedule) tries the current way only.

## 3 (major) option hidden when no reason matches — FIXED (same commit)
Reproduced: [16]/6 gain 60, kinds busy,wait, shown false. Fix: jReasons home() falls back on the first reason for a useful option.
In allow3 step (noReason).

## 5 (major) box checked can end later than unchecked — FIXED in outcome (same commit)
Reproduced: [8,4,5]/5 seed 7: box first 19:00 t9, unchecked 19:00, tick after 18:00 t2 (lite forecast equal -> pools-only way kept).
Fix: capStatusNow tie-break on thirds + wayAgain (full build of the other way). fix/r5c.js: 32 draws, 0 checked-later.
STILL: forecast (status bar, lite) said 19:00 in 4/8 draws of 8+4+5 where the build gave 18:00. Cost: 2nd whole build (2.5-3.1 s vs 0.5 s).

## 4 (major) tools create thirds on days that fit — FIXED (commit "18.153 review 4")
Reproduced (fix/f4.js): 39 tournaments closing 22:00: 12 relay, 21 absent with thirds. After: 0 / 0.
Fix: edits.js placeFree = placeOnce(ideal) then placeOnce(max) only if day late and less late; relayPlan = relayOnce twice; canStandIn ideal; pairsToSlots ideal then max.
Tests: tests/unit/edits.test.js 3 new (2 seen failing first).
LEFT in debt: at max, tools do not minimise thirds; adjust keeps by hard rule (stillWorks); next-day spill not counted late.
Not run yet at this point: bench with ops for maxPlay<=2 identity (see final checks).

## 6 (minor) net pause creates a third — FIXED (commit "18.153 review 6")
Reproduced by unit test (1 court, 09:00 09:30 10:30 + women 11:00): maxPlay 3 moved 10:30 -> 10:00, thirds 1. Fix: tryMove counts thirdsInRow too. Now 11:10 pause after, 0 thirds.

## 7 (minor) thirds not back to back — NOT A DEFECT OF AN ADDED PAUSE; limit documented (commit "18.153 review 7, 8")
Reproduced (fix/r7.js): r77-209/213/216 gaps 15-25 min. fix/r7b.js: in all 5 gaps, no court of the net free (hours included) at the end of the previous match.
No code change. CLAUDE.md row + docs/horaire.md say it. To tell Rayan.

## 8 (minor) quick vector ranks differently with the box — FIXED for the stated symptom (same commit)
Reproduced (fix/r8.js): r77-153 same end, different schedule. Fix: gridThirds only when inRowAim > ideal (second search). 70 randoms: 36 fit, 0 differ.
LEFT: grid cells with 3 in a row at aim 2 in unchecked builds (packTape) not traced; changing it re-ranks every unchecked build (spec: identical for maxPlay<=2).

## 9 (minor) jWhy's own « in a row » — FIXED (busyBook.rowAfter, the match itself left out). 10, 11 (nits) — FIXED (maxPlay(ev) everywhere, text without a number that can be 1).
