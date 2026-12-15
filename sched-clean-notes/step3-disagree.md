# Clean-up step 3: where schedScore and the objective vector disagree

Generated from `/tmp/claude-0/clean/bench-step3x.json` (`TZ=America/Toronto node tests/stress.js --objective --validate`, git 26ede67 + working tree).
Each build runs with `window.SCHED_DEBUG`; `buildEvent0` logs every full candidate (`tryFull`) with its schedScore and `objective(ev, ms)`.
The schedScore winner is the first lowest score (what the app builds before the relay post-pass); the objective winner is the first
lowest vector by `objCmp`. Nothing chooses with the vector yet, so the schedules are the ones of bench-base.

Vector order (decision O1; `ev.rules.keepCourts` moves teamChg right after lateMin): hard, lateN, lateMin, end, finMax, finSum, pref, noRef, teamChg, catChg, net, breaks, minor.
Units: end / finals in minutes after the first day opens, lateMin in minutes past the last closing, the others are counts.
hard = schedViolations() count + matches off their net's courts ('never'); pref = matches outside preferred courts (L7);
teamChg = consecutive duties (play or referee) of a team on the same day on different courts (O1); catChg = courtChanges();
net = net changes on courts when netMode is 'few' or 'never' (with netMode '' they go to minor, O4); breaks = breakRuns() runs of
more than rules.maxBreak; minor = net changes with netMode '' + pool matches refereed by a team of another pool.

schedViolations() against the bench's own checker on this run: the same count for every rule, in every scenario, for the build and every after-build operation.

## The 3 VRS tournaments

- vrs-test1: 103 full candidates. schedScore keeps #42 (score 2964): hard 0, lateN 0, lateMin 0, end 735, finMax 735, finSum 2600, pref 0, noRef 0, teamChg 55, catChg 4, net 0, breaks 0, minor 6.
  objective keeps #52 (score 3373): hard 0, lateN 0, lateMin 0, end 690, finMax 690, finSum 2555, pref 0, noRef 0, teamChg 69, catChg 6, net 0, breaks 3, minor 7.
  built (after the relay post-pass): hard 0, lateN 0, lateMin 0, end 735, finMax 735, finSum 2600, pref 0, noRef 0, teamChg 55, catChg 4, net 0, breaks 0, minor 6.
- vrs-testx: 107 full candidates. schedScore keeps #34 (score 1894): hard 0, lateN 0, lateMin 0, end 610, finMax 610, finSum 1750, pref 0, noRef 0, teamChg 88, catChg 1, net 0, breaks 0, minor 10.
  objective keeps #0 (score 1973): hard 0, lateN 0, lateMin 0, end 610, finMax 610, finSum 1750, pref 0, noRef 0, teamChg 80, catChg 1, net 0, breaks 0, minor 17.
  built (after the relay post-pass): hard 0, lateN 0, lateMin 0, end 610, finMax 610, finSum 1750, pref 0, noRef 0, teamChg 88, catChg 1, net 0, breaks 0, minor 10.
- vrs-facile1: 105 full candidates. schedScore keeps #43 (score 1781): hard 0, lateN 0, lateMin 0, end 565, finMax 565, finSum 1645, pref 0, noRef 0, teamChg 78, catChg 1, net 0, breaks 0, minor 13.
  objective keeps #79 (score 1794): hard 0, lateN 0, lateMin 0, end 565, finMax 565, finSum 1645, pref 0, noRef 0, teamChg 56, catChg 1, net 0, breaks 0, minor 14.
  built (after the relay post-pass): hard 0, lateN 0, lateMin 0, end 565, finMax 565, finSum 1645, pref 0, noRef 0, teamChg 78, catChg 1, net 0, breaks 0, minor 13.

## Named scenarios (the VRS layouts, the fixtures and the audit repros)

82 scenarios, 61 where the objective would keep another candidate than schedScore.

First term where the objective winner is better: teamChg 33, end 13, lateN 7, hard 4, finSum 3, lateMin 1.

Terms the objective winner gives up (worse than the schedScore winner): minor 25, catChg 18, teamChg 14, breaks 8, noRef 6, lateMin 5, end 5, finMax 5, finSum 4, net 2, lateN 2, pref 1.

Totals over those scenarios (objective winner minus schedScore winner): end +60 min, latest final 0 min, sum of finals +1080 min, after closing +985 min, no referee +36, team court changes -308, category changes +39, net changes +6, long breaks -2, off preferred courts +8, hard -20; schedScore +65291.

| scenario | cands | first better | end | final max | finals sum | noRef | team chg | cat chg | net | breaks | pref | hard | schedScore |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| vrs-test1 | 103 | end | -45 | -45 | -45 | 0 | +14 | +2 | 0 | +3 | 0 | 0 | +409 |
| vrs-testx | 107 | teamChg | 0 | 0 | 0 | 0 | -8 | 0 | 0 | 0 | 0 | 0 | +79 |
| vrs-facile1 | 105 | teamChg | 0 | 0 | 0 | 0 | -22 | 0 | 0 | 0 | 0 | 0 | +13 |
| fx-big-10-courts | 105 | lateMin | -5 | -5 | 0 | 0 | +4 | +5 | 0 | +4 | 0 | 0 | +1131 |
| fx-sequences-45-min | 105 | finSum | 0 | 0 | -45 | 0 | -15 | 0 | 0 | 0 | 0 | 0 | +39 |
| a-pool6-4g-4c | 65 | teamChg | 0 | 0 | 0 | 0 | -4 | 0 | 0 | 0 | 0 | 0 | 0 |
| a-pool6-4g-x2-6c | 85 | teamChg | 0 | 0 | 0 | 0 | -6 | 0 | 0 | 0 | 0 | 0 | 0 |
| a-14t-4c | 91 | teamChg | 0 | 0 | 0 | 0 | -12 | 0 | 0 | 0 | 0 | 0 | 0 |
| a-14t-6c | 111 | end | -45 | -45 | -45 | +12 | +3 | 0 | 0 | -4 | 0 | 0 | +5720 |
| a-14t-8c | 111 | end | -45 | -45 | -45 | +12 | +5 | 0 | 0 | -4 | 0 | 0 | +5776 |
| a-7+7-6c | 98 | teamChg | 0 | 0 | 0 | 0 | -4 | 0 | 0 | 0 | 0 | 0 | +60 |
| a-men-coed-nets-6x6 | 80 | end | -60 | -60 | -60 | 0 | +26 | +3 | 0 | 0 | 0 | 0 | +492 |
| a-men-coed-nets-few | 80 | end | -60 | -60 | -60 | 0 | +26 | +3 | +3 | 0 | 0 | 0 | +912 |
| a-men-coed-nets-never | 76 | teamChg | 0 | 0 | 0 | 0 | -14 | 0 | 0 | 0 | 0 | 0 | 0 |
| a-men-women-2x2-nets | 80 | end | -60 | -60 | -60 | 0 | +26 | +3 | 0 | 0 | 0 | 0 | +456 |
| a-all-bracket-po-15 | 104 | lateN | -45 | -105 | -105 | +3 | +10 | 0 | 0 | 0 | 0 | 0 | +479 |
| a-adv12-byes-6c | 74 | teamChg | 0 | 0 | 0 | 0 | -6 | 0 | 0 | 0 | 0 | 0 | 0 |
| a-overall-10 | 74 | teamChg | 0 | 0 | 0 | 0 | -3 | 0 | 0 | 0 | 0 | 0 | 0 |
| a-single-set-rounds | 74 | teamChg | 0 | 0 | 0 | 0 | -6 | 0 | 0 | 0 | 0 | 0 | 0 |
| a-20+5-6c | 90 | teamChg | 0 | 0 | 0 | 0 | -1 | 0 | 0 | 0 | 0 | 0 | +3 |
| a-20+5-refother | 90 | hard | +15 | +15 | +60 | -1 | -11 | 0 | 0 | 0 | 0 | -4 | +1038 |
| a-20+5-pref | 93 | lateN | 0 | 0 | -90 | 0 | +33 | +1 | 0 | 0 | +8 | 0 | +391 |
| a-5cats-8c | 119 | lateN | +285 | +285 | -75 | 0 | -3 | +1 | 0 | -18 | 0 | 0 | +7025 |
| a-5cats-8c-few | 119 | lateN | +285 | +285 | -75 | 0 | -10 | +1 | +3 | -24 | 0 | 0 | +7428 |
| a-late-cat-12h | 120 | finSum | 0 | 0 | -60 | +4 | +9 | +2 | 0 | 0 | 0 | 0 | +2426 |
| a-lunch | 85 | teamChg | 0 | 0 | 0 | 0 | -4 | 0 | 0 | 0 | 0 | 0 | 0 |
| a-pause-1215 | 85 | teamChg | 0 | 0 | 0 | 0 | -6 | 0 | 0 | 0 | 0 | 0 | 0 |
| a-courts-open-12 | 105 | teamChg | 0 | 0 | 0 | 0 | -16 | 0 | 0 | 0 | 0 | 0 | +69 |
| a-courts-close-14 | 105 | teamChg | 0 | 0 | 0 | 0 | -33 | +2 | 0 | +12 | 0 | 0 | +1288 |
| a-2days-poday1 | 101 | finSum | 0 | 0 | -60 | 0 | -15 | 0 | 0 | +3 | 0 | 0 | +111 |
| a-2days-poday0 | 121 | end | -120 | -120 | +840 | 0 | -5 | +3 | 0 | 0 | 0 | 0 | +8273 |
| a-2days-day2-3c | 99 | end | -60 | -60 | -60 | 0 | -15 | +1 | 0 | -1 | 0 | 0 | +79 |
| a-2days-spill | 80 | end | -160 | -160 | +900 | 0 | +27 | +1 | 0 | +8 | 0 | 0 | +8108 |
| a-overflow-24-4c | 93 | teamChg | 0 | 0 | 0 | 0 | -46 | 0 | 0 | +22 | 0 | 0 | +1272 |
| a-perpool-b3 | 74 | teamChg | 0 | 0 | 0 | 0 | -6 | 0 | 0 | -6 | 0 | 0 | 0 |
| a-short-cat-30-on-60 | 80 | lateN | -30 | -30 | -60 | 0 | +23 | +3 | 0 | 0 | 0 | 0 | +542 |
| a-swiss | 91 | teamChg | 0 | 0 | 0 | 0 | -2 | 0 | 0 | 0 | 0 | 0 | 0 |
| a-seq-custom | 72 | teamChg | 0 | 0 | 0 | 0 | -6 | 0 | 0 | 0 | 0 | 0 | 0 |
| a-15t-refs-3 | 104 | end | -45 | -45 | -45 | +3 | +6 | 0 | 0 | 0 | 0 | 0 | +1485 |
| a-maxplay1 | 85 | teamChg | 0 | 0 | 0 | 0 | -14 | 0 | 0 | 0 | 0 | 0 | 0 |
| a-5+5-4c | 105 | hard | +240 | +240 | +480 | -3 | -21 | 0 | 0 | 0 | 0 | -1 | +3439 |
| a-late-team | 90 | teamChg | 0 | 0 | 0 | 0 | -2 | 0 | 0 | 0 | 0 | 0 | 0 |
| a-big-3days | 105 | end | -60 | -60 | -60 | 0 | -10 | +2 | 0 | +1 | 0 | 0 | +395 |
| a-2courts | 77 | teamChg | 0 | 0 | 0 | 0 | -6 | 0 | 0 | 0 | 0 | 0 | +1 |
| a-16courts | 105 | teamChg | 0 | 0 | 0 | 0 | -34 | 0 | 0 | 0 | 0 | 0 | +4 |
| a-adv0 | 74 | teamChg | 0 | 0 | 0 | 0 | -12 | 0 | 0 | 0 | 0 | 0 | 0 |
| a-40-teams | 93 | teamChg | 0 | 0 | 0 | 0 | -6 | 0 | 0 | 0 | 0 | 0 | +23 |
| e-tiny-cats | 105 | teamChg | 0 | 0 | 0 | 0 | -10 | 0 | 0 | 0 | 0 | 0 | +2 |
| e-7days | 105 | teamChg | 0 | 0 | 0 | 0 | -25 | +2 | 0 | 0 | 0 | 0 | +434 |
| e-20courts | 52 | teamChg | 0 | 0 | 0 | 0 | -36 | 0 | 0 | 0 | 0 | 0 | +5 |
| e-slot10 | 93 | teamChg | 0 | 0 | 0 | 0 | -2 | 0 | 0 | 0 | 0 | 0 | 0 |
| e-slot120 | 105 | lateN | +240 | +240 | 0 | 0 | -23 | 0 | 0 | 0 | 0 | 0 | +2262 |
| e-manual-pools | 107 | lateN | 0 | 0 | -45 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | +35 |
| e-maxplay4 | 93 | teamChg | 0 | 0 | 0 | 0 | -5 | 0 | 0 | 0 | 0 | 0 | +3 |
| e-min6 | 98 | teamChg | 0 | 0 | 0 | 0 | -4 | 0 | 0 | 0 | 0 | 0 | 0 |
| e-refpair-rc1 | 110 | hard | -45 | -45 | -45 | +6 | +7 | 0 | 0 | 0 | 0 | -14 | +2895 |
| e-pauses | 101 | end | -60 | -60 | -60 | 0 | -9 | +1 | 0 | +2 | 0 | 0 | +196 |
| e-swiss-odd | 97 | hard | 0 | 0 | 0 | 0 | -1 | 0 | 0 | 0 | 0 | -1 | 0 |
| e-day2-late-courts | 99 | end | -60 | -60 | 0 | 0 | -6 | +3 | 0 | 0 | 0 | 0 | +464 |
| e-refother-3c | 105 | teamChg | 0 | 0 | 0 | 0 | -10 | 0 | 0 | 0 | 0 | 0 | +29 |
| e-long-matches | 74 | teamChg | 0 | 0 | 0 | 0 | -12 | 0 | 0 | 0 | 0 | 0 | 0 |

## Random scenarios (for reference)

300 scenarios, 255 where the objective would keep another candidate than schedScore.

First term where the objective winner is better: teamChg 119, lateN 50, hard 36, end 22, finSum 18, lateMin 7, pref 2, finMax 1.

Terms the objective winner gives up (worse than the schedScore winner): catChg 89, minor 79, breaks 55, teamChg 54, end 31, lateMin 29, finMax 29, finSum 26, pref 26, net 13, noRef 11, lateN 8.

Totals over those scenarios (objective winner minus schedScore winner): end +1970 min, latest final +1705 min, sum of finals -975 min, after closing +3715 min, no referee +78, team court changes -1738, category changes +300, net changes +32, long breaks -123, off preferred courts +273, hard -285; schedScore +242199.

| scenario | cands | first better | end | final max | finals sum | noRef | team chg | cat chg | net | breaks | pref | hard | schedScore |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| r1-0 | 63 | lateN | 0 | 0 | -250 | 0 | +15 | +6 | 0 | 0 | 0 | 0 | +1201 |
| r1-1 | 97 | teamChg | 0 | 0 | 0 | 0 | -27 | 0 | 0 | 0 | 0 | 0 | +121 |
| r1-2 | 107 | lateMin | -5 | -5 | -130 | 0 | -27 | +3 | 0 | -15 | 0 | 0 | +591 |
| r1-4 | 95 | teamChg | 0 | 0 | 0 | 0 | -7 | 0 | 0 | 0 | 0 | 0 | 0 |
| r1-5 | 104 | finSum | 0 | 0 | -30 | 0 | -2 | 0 | 0 | 0 | 0 | 0 | +16 |
| r1-8 | 75 | teamChg | 0 | 0 | 0 | 0 | -6 | 0 | 0 | 0 | 0 | 0 | 0 |
| r1-9 | 116 | hard | 0 | 0 | 0 | 0 | +4 | +1 | 0 | 0 | 0 | -3 | +190 |
| r1-10 | 114 | pref | 0 | 0 | 0 | 0 | +3 | 0 | 0 | +1 | -1 | 0 | +50 |
| r1-11 | 77 | teamChg | 0 | 0 | 0 | 0 | -2 | 0 | 0 | -1 | 0 | 0 | +43 |
| r1-12 | 99 | hard | 0 | 0 | 0 | 0 | +4 | +1 | 0 | 0 | 0 | -1 | +190 |
| r1-14 | 95 | teamChg | 0 | 0 | 0 | 0 | -18 | 0 | 0 | +3 | 0 | 0 | +270 |
| r1-15 | 101 | teamChg | 0 | 0 | 0 | 0 | -7 | 0 | 0 | +3 | 0 | 0 | +8 |
| r1-16 | 92 | teamChg | 0 | 0 | 0 | 0 | -3 | 0 | 0 | 0 | 0 | 0 | 0 |
| r1-17 | 87 | teamChg | 0 | 0 | 0 | 0 | -2 | 0 | 0 | 0 | 0 | 0 | +12 |
| r1-18 | 97 | hard | 0 | 0 | +90 | 0 | +2 | 0 | 0 | 0 | +2 | -6 | +72 |
| r1-19 | 105 | lateN | 0 | 0 | -150 | 0 | -13 | +5 | +3 | 0 | 0 | 0 | +1384 |
| r1-20 | 65 | lateN | +10 | +10 | -110 | 0 | -20 | 0 | 0 | -1 | 0 | 0 | +2 |
| r1-21 | 65 | lateN | -20 | -60 | -180 | 0 | -66 | +5 | +2 | 0 | +3 | 0 | +1475 |
| r1-22 | 107 | finSum | 0 | 0 | -210 | 0 | +15 | +2 | 0 | -14 | 0 | 0 | +419 |
| r1-23 | 105 | finSum | 0 | 0 | -60 | 0 | -2 | 0 | 0 | 0 | 0 | 0 | +67 |
| r1-24 | 105 | teamChg | 0 | 0 | 0 | 0 | -6 | 0 | 0 | 0 | 0 | 0 | 0 |
| r1-25 | 105 | lateN | +30 | 0 | +20 | 0 | -1 | +3 | 0 | 0 | 0 | 0 | +1576 |
| r1-26 | 93 | teamChg | 0 | 0 | 0 | 0 | -4 | 0 | 0 | 0 | 0 | 0 | 0 |
| r1-27 | 111 | teamChg | 0 | 0 | 0 | 0 | -1 | 0 | 0 | 0 | 0 | 0 | 0 |
| r1-28 | 109 | teamChg | 0 | 0 | 0 | 0 | -2 | 0 | 0 | 0 | 0 | 0 | 0 |
| r1-29 | 84 | teamChg | 0 | 0 | 0 | 0 | -10 | 0 | 0 | 0 | 0 | 0 | 0 |
| r1-30 | 63 | lateN | -60 | -60 | -205 | 0 | 0 | +13 | 0 | -13 | 0 | 0 | +1623 |
| r1-32 | 105 | teamChg | 0 | 0 | 0 | 0 | -12 | 0 | 0 | -3 | 0 | 0 | +6 |
| r1-33 | 44 | lateN | +470 | +470 | +500 | 0 | -3 | -34 | 0 | +30 | 0 | 0 | +5800 |
| r1-34 | 101 | hard | +135 | +135 | +90 | 0 | +41 | +4 | 0 | -4 | 0 | -1 | +4335 |
| r1-35 | 92 | teamChg | 0 | 0 | 0 | 0 | -17 | 0 | 0 | 0 | 0 | 0 | 0 |
| r1-36 | 101 | lateMin | -45 | -45 | -45 | +34 | -27 | +2 | 0 | -22 | 0 | 0 | +16411 |
| r1-37 | 94 | teamChg | 0 | 0 | 0 | 0 | -6 | 0 | 0 | 0 | 0 | 0 | 0 |
| r1-38 | 54 | hard | +285 | +285 | +915 | 0 | 0 | -4 | 0 | -131 | +36 | -5 | +8338 |
| r1-39 | 112 | teamChg | 0 | 0 | 0 | 0 | -7 | 0 | 0 | 0 | 0 | 0 | +90 |
| r1-41 | 77 | teamChg | 0 | 0 | 0 | 0 | -14 | 0 | 0 | 0 | 0 | 0 | +25 |
| r1-42 | 106 | lateN | -5 | -5 | -25 | 0 | -63 | -2 | 0 | +2 | 0 | 0 | +675 |
| r1-43 | 95 | lateN | +40 | +40 | -300 | 0 | +45 | +5 | 0 | +1 | 0 | 0 | +868 |
| r1-44 | 63 | lateN | +55 | +55 | -70 | 0 | -6 | +12 | 0 | 0 | 0 | 0 | +3572 |
| r1-45 | 94 | teamChg | 0 | 0 | 0 | 0 | -2 | 0 | 0 | -1 | 0 | 0 | +4 |
| r1-46 | 103 | lateN | -35 | 0 | -70 | 0 | -14 | 0 | 0 | -13 | +37 | 0 | +108 |
| r1-47 | 91 | end | -80 | -80 | -80 | +6 | -30 | 0 | 0 | 0 | 0 | 0 | +2919 |
| r1-49 | 87 | hard | 0 | 0 | 0 | 0 | +4 | 0 | 0 | 0 | 0 | -6 | +1 |
| r1-51 | 81 | finSum | 0 | 0 | -60 | 0 | +3 | +1 | 0 | +2 | 0 | 0 | +267 |
| r1-52 | 83 | teamChg | 0 | 0 | 0 | 0 | -27 | 0 | 0 | 0 | 0 | 0 | +84 |
| r1-53 | 95 | finMax | 0 | -5 | -35 | 0 | -2 | -1 | 0 | +2 | +28 | 0 | +869 |
| r1-54 | 46 | hard | +90 | +90 | -495 | 0 | +70 | -6 | 0 | -4 | +32 | -2 | +1806 |
| r1-55 | 104 | teamChg | 0 | 0 | 0 | 0 | -15 | 0 | 0 | 0 | 0 | 0 | 0 |
| r1-56 | 105 | lateMin | -5 | -5 | -5 | 0 | 0 | +2 | 0 | 0 | 0 | 0 | +355 |
| r1-58 | 97 | lateN | 0 | 0 | 0 | 0 | +16 | 0 | 0 | +12 | 0 | 0 | +104 |
| r1-59 | 107 | teamChg | 0 | 0 | 0 | 0 | -7 | 0 | 0 | 0 | 0 | 0 | +6 |
| r1-60 | 98 | lateN | 0 | 0 | -60 | 0 | +7 | +1 | +1 | 0 | 0 | 0 | +477 |
| r1-61 | 89 | finSum | 0 | 0 | -45 | 0 | -8 | 0 | 0 | 0 | 0 | 0 | +36 |
| r1-62 | 69 | hard | +775 | +775 | +2165 | 0 | -11 | -11 | -8 | -23 | 0 | -9 | +25427 |
| r1-63 | 99 | teamChg | 0 | 0 | 0 | 0 | -1 | 0 | 0 | 0 | 0 | 0 | 0 |
| r1-64 | 116 | hard | +45 | +45 | -45 | +3 | -1 | 0 | 0 | +16 | 0 | -2 | +2592 |
| r1-65 | 90 | lateN | 0 | 0 | -60 | 0 | -28 | +1 | 0 | -2 | 0 | 0 | +195 |
| r1-67 | 104 | lateN | -60 | -60 | -60 | +8 | -14 | 0 | 0 | 0 | 0 | 0 | +2867 |
| r1-68 | 91 | lateN | 0 | 0 | -75 | 0 | -8 | +2 | 0 | 0 | 0 | 0 | +396 |
| r1-69 | 96 | end | -60 | -60 | -60 | 0 | -22 | 0 | 0 | +3 | 0 | 0 | +198 |
| r1-70 | 95 | hard | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | -3 | +6 |
| r1-71 | 105 | teamChg | 0 | 0 | 0 | 0 | -37 | 0 | 0 | 0 | 0 | 0 | +10 |
| r1-72 | 91 | hard | +160 | +160 | +160 | 0 | -6 | 0 | 0 | -20 | 0 | -17 | +1384 |
| r1-73 | 107 | teamChg | 0 | 0 | 0 | 0 | -6 | +2 | 0 | 0 | 0 | 0 | +380 |
| r1-74 | 107 | teamChg | 0 | 0 | 0 | 0 | -2 | 0 | 0 | 0 | 0 | 0 | +5 |
| r1-75 | 94 | teamChg | 0 | 0 | 0 | 0 | -2 | 0 | 0 | 0 | 0 | 0 | 0 |
| r1-76 | 90 | teamChg | 0 | 0 | 0 | 0 | -55 | 0 | 0 | 0 | 0 | 0 | 0 |
| r1-77 | 64 | end | -120 | -120 | -120 | +5 | +8 | 0 | 0 | 0 | 0 | 0 | +1742 |
| r1-78 | 92 | teamChg | 0 | 0 | 0 | 0 | -9 | 0 | 0 | 0 | 0 | 0 | +16 |
| r1-79 | 93 | teamChg | 0 | 0 | 0 | 0 | -14 | 0 | 0 | -5 | 0 | 0 | +115 |
| r1-80 | 93 | teamChg | 0 | 0 | 0 | 0 | -54 | 0 | 0 | 0 | 0 | 0 | +328 |
| r1-81 | 65 | lateN | -5 | -50 | -110 | 0 | +6 | +7 | 0 | -3 | +2 | 0 | +1089 |
| r1-82 | 74 | finSum | 0 | 0 | -60 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | +4 |
| r1-83 | 107 | lateN | 0 | -45 | 0 | 0 | +25 | +4 | 0 | 0 | 0 | 0 | +817 |
| r1-84 | 104 | hard | +20 | +20 | -55 | 0 | -1 | +2 | 0 | 0 | 0 | -4 | +351 |
| r1-85 | 115 | hard | 0 | 0 | 0 | 0 | -34 | 0 | 0 | +2 | 0 | -2 | +84 |
| r1-87 | 105 | teamChg | 0 | 0 | 0 | 0 | -1 | 0 | 0 | +1 | 0 | 0 | +33 |
| r1-88 | 91 | teamChg | 0 | 0 | 0 | 0 | -20 | 0 | 0 | -5 | 0 | 0 | +83 |
| r1-89 | 116 | hard | 0 | -60 | -210 | 0 | +33 | +8 | 0 | -22 | -8 | -1 | +968 |
| r1-90 | 102 | lateN | +25 | +25 | +380 | -1 | -4 | +10 | 0 | -24 | +4 | 0 | +3473 |
| r1-91 | 95 | finSum | 0 | 0 | -60 | 0 | -7 | 0 | 0 | 0 | +1 | 0 | +11 |
| r1-92 | 97 | teamChg | 0 | 0 | 0 | 0 | -9 | 0 | 0 | 0 | 0 | 0 | +245 |
| r1-93 | 107 | teamChg | 0 | 0 | 0 | 0 | -6 | +1 | 0 | 0 | 0 | 0 | +221 |
| r1-94 | 63 | lateN | +55 | +55 | -45 | 0 | -33 | +9 | 0 | -1 | 0 | 0 | +2814 |
| r1-95 | 62 | teamChg | 0 | 0 | 0 | 0 | -43 | 0 | 0 | 0 | 0 | 0 | 0 |
| r1-96 | 91 | teamChg | 0 | 0 | 0 | 0 | -18 | 0 | 0 | -6 | 0 | 0 | +175 |
| r1-97 | 104 | hard | 0 | 0 | 0 | 0 | -24 | 0 | 0 | -33 | 0 | -1 | 0 |
| r1-98 | 105 | end | -65 | -55 | -310 | 0 | -22 | +1 | +1 | -10 | 0 | 0 | +500 |
| r1-99 | 90 | teamChg | 0 | 0 | 0 | 0 | -3 | 0 | 0 | 0 | 0 | 0 | +20 |
| r1-101 | 99 | teamChg | 0 | 0 | 0 | 0 | -6 | 0 | 0 | 0 | 0 | 0 | 0 |
| r1-102 | 115 | teamChg | 0 | 0 | 0 | 0 | -11 | 0 | 0 | 0 | 0 | 0 | +7 |
| r1-104 | 84 | end | -200 | -200 | -150 | 0 | +16 | +3 | 0 | 0 | +25 | 0 | +414 |
| r1-107 | 119 | lateN | 0 | 0 | 0 | 0 | -7 | 0 | 0 | 0 | 0 | 0 | +30 |
| r1-108 | 78 | teamChg | 0 | 0 | 0 | 0 | -9 | 0 | 0 | 0 | 0 | 0 | 0 |
| r1-109 | 93 | teamChg | 0 | 0 | 0 | 0 | -14 | 0 | 0 | -5 | 0 | 0 | +25 |
| r1-110 | 95 | hard | +360 | +360 | +360 | 0 | -18 | 0 | 0 | +2 | 0 | -14 | +8952 |
| r1-111 | 95 | finSum | 0 | 0 | -395 | 0 | -21 | +3 | 0 | 0 | 0 | 0 | +573 |
| r1-112 | 113 | teamChg | 0 | 0 | 0 | 0 | -1 | 0 | 0 | +2 | 0 | 0 | +135 |
| r1-114 | 95 | lateN | -60 | -60 | -180 | 0 | -49 | +7 | +3 | -1 | 0 | 0 | +581 |
| r1-115 | 85 | lateN | 0 | 0 | -360 | 0 | -14 | +1 | 0 | +2 | 0 | 0 | +412 |
| r1-116 | 97 | hard | +30 | +30 | +45 | 0 | +1 | +2 | 0 | 0 | -2 | -6 | +395 |
| r1-117 | 105 | finSum | 0 | 0 | -45 | 0 | -7 | +2 | 0 | 0 | 0 | 0 | +407 |
| r1-118 | 107 | lateN | 0 | 0 | 0 | 0 | -3 | +1 | 0 | 0 | 0 | 0 | +190 |
| r1-119 | 114 | finSum | 0 | 0 | -45 | 0 | 0 | +1 | 0 | 0 | 0 | 0 | +182 |
| r1-120 | 95 | lateN | +60 | +60 | +60 | 0 | +1 | 0 | 0 | +3 | 0 | 0 | +1098 |
| r1-121 | 97 | teamChg | 0 | 0 | 0 | 0 | -5 | 0 | 0 | 0 | 0 | 0 | 0 |
| r1-122 | 51 | teamChg | 0 | 0 | 0 | 0 | -2 | 0 | 0 | 0 | 0 | 0 | 0 |
| r1-123 | 105 | end | -90 | -90 | -195 | 0 | +41 | +6 | 0 | +34 | 0 | 0 | +1030 |
| r1-124 | 85 | teamChg | 0 | 0 | 0 | 0 | -4 | 0 | 0 | 0 | 0 | 0 | 0 |
| r1-125 | 93 | lateN | 0 | 0 | 0 | 0 | -10 | 0 | 0 | 0 | 0 | 0 | +6 |
| r1-127 | 111 | teamChg | 0 | 0 | 0 | 0 | -14 | 0 | 0 | 0 | 0 | 0 | 0 |
| r1-129 | 93 | finSum | 0 | 0 | -135 | 0 | -52 | 0 | 0 | +26 | 0 | 0 | +18 |
| r1-130 | 104 | lateN | 0 | 0 | -60 | 0 | -15 | +4 | 0 | -8 | 0 | 0 | +1351 |
| r1-131 | 107 | lateN | +45 | -45 | -100 | 0 | +6 | -5 | +2 | +16 | 0 | 0 | +586 |
| r1-132 | 116 | teamChg | 0 | 0 | 0 | 0 | -2 | 0 | 0 | 0 | 0 | 0 | 0 |
| r1-133 | 107 | teamChg | 0 | 0 | 0 | 0 | -9 | +1 | 0 | +2 | 0 | 0 | +117 |
| r1-134 | 111 | teamChg | 0 | 0 | 0 | 0 | -4 | 0 | 0 | 0 | 0 | 0 | 0 |
| r1-135 | 68 | teamChg | 0 | 0 | 0 | 0 | -6 | 0 | 0 | 0 | 0 | 0 | 0 |
| r1-136 | 95 | hard | 0 | 0 | +60 | 0 | -25 | 0 | 0 | +1 | 0 | -4 | +58 |
| r1-137 | 107 | lateMin | -30 | -30 | +75 | 0 | -29 | +4 | +4 | -33 | 0 | 0 | +1252 |
| r1-138 | 88 | teamChg | 0 | 0 | 0 | 0 | -10 | 0 | 0 | +5 | 0 | 0 | +10 |
| r1-139 | 107 | end | -15 | -15 | -60 | 0 | +23 | +2 | 0 | +3 | 0 | 0 | +605 |
| r1-141 | 89 | teamChg | 0 | 0 | 0 | 0 | -6 | 0 | 0 | -1 | 0 | 0 | +31 |
| r1-142 | 96 | lateN | 0 | 0 | -70 | 0 | -12 | 0 | 0 | 0 | +27 | 0 | +799 |
| r1-144 | 106 | hard | -25 | -25 | +50 | 0 | +15 | +2 | 0 | +4 | 0 | -5 | +536 |
| r1-145 | 75 | teamChg | 0 | 0 | 0 | 0 | -6 | 0 | 0 | 0 | 0 | 0 | 0 |
| r1-146 | 51 | teamChg | 0 | 0 | 0 | 0 | -7 | 0 | 0 | 0 | 0 | 0 | +1 |
| r1-147 | 105 | teamChg | 0 | 0 | 0 | 0 | -40 | 0 | 0 | 0 | 0 | 0 | +258 |
| r1-148 | 100 | finSum | 0 | 0 | -30 | 0 | +4 | +4 | +4 | 0 | 0 | 0 | +1395 |
| r1-149 | 95 | teamChg | 0 | 0 | 0 | 0 | -8 | 0 | 0 | 0 | 0 | 0 | +20 |
| r1-150 | 62 | hard | 0 | 0 | -90 | 0 | -22 | +10 | 0 | 0 | 0 | -2 | +1894 |
| r1-151 | 91 | pref | 0 | 0 | 0 | 0 | -22 | +1 | 0 | 0 | -1 | 0 | +385 |
| r1-152 | 98 | lateN | -30 | -30 | -600 | 0 | +11 | +12 | 0 | -9 | 0 | 0 | +1285 |
| r1-155 | 101 | end | -120 | -120 | -60 | 0 | -22 | +3 | 0 | +14 | 0 | 0 | +335 |
| r1-156 | 106 | lateN | -15 | -15 | -165 | 0 | +1 | +13 | +13 | 0 | +4 | 0 | +3852 |
| r1-157 | 107 | lateN | 0 | 0 | -170 | 0 | +5 | +4 | 0 | 0 | 0 | 0 | +735 |
| r1-158 | 108 | teamChg | 0 | 0 | 0 | 0 | -5 | 0 | 0 | 0 | 0 | 0 | 0 |
| r1-159 | 108 | teamChg | 0 | 0 | 0 | 0 | -12 | +1 | 0 | 0 | 0 | 0 | +280 |
| r1-160 | 93 | lateN | +5 | +5 | -50 | 0 | +12 | +2 | 0 | 0 | 0 | 0 | +370 |
| r1-161 | 103 | teamChg | 0 | 0 | 0 | 0 | -63 | +3 | 0 | -6 | 0 | 0 | +933 |
| r1-162 | 107 | lateN | 0 | 0 | 0 | 0 | +29 | +6 | 0 | 0 | +3 | 0 | +1299 |
| r1-163 | 113 | hard | 0 | 0 | -75 | 0 | +1 | +5 | 0 | -14 | 0 | -1 | +608 |
| r1-164 | 50 | hard | -105 | -105 | -175 | 0 | +6 | +8 | 0 | -11 | -19 | -14 | +8230 |
| r1-165 | 105 | lateN | 0 | 0 | -180 | 0 | +3 | +1 | 0 | 0 | 0 | 0 | +158 |
| r1-166 | 99 | end | -90 | -90 | -205 | 0 | +8 | +1 | 0 | -3 | +3 | 0 | +9 |
| r1-167 | 95 | teamChg | 0 | 0 | 0 | 0 | -10 | 0 | 0 | 0 | 0 | 0 | +3 |
| r1-168 | 94 | teamChg | 0 | 0 | 0 | 0 | -5 | 0 | 0 | 0 | 0 | 0 | 0 |
| r1-170 | 106 | teamChg | 0 | 0 | 0 | 0 | -17 | 0 | 0 | 0 | 0 | 0 | +18 |
| r1-172 | 92 | teamChg | 0 | 0 | 0 | 0 | -3 | 0 | 0 | 0 | 0 | 0 | 0 |
| r1-174 | 50 | hard | +195 | +195 | +1870 | 0 | -29 | +2 | 0 | +2 | 0 | -36 | +6198 |
| r1-175 | 104 | teamChg | 0 | 0 | 0 | 0 | -11 | 0 | 0 | 0 | 0 | 0 | +69 |
| r1-176 | 91 | teamChg | 0 | 0 | 0 | 0 | -3 | 0 | 0 | 0 | 0 | 0 | 0 |
| r1-177 | 104 | lateN | 0 | 0 | -105 | 0 | +9 | +9 | 0 | -15 | +1 | 0 | +1733 |
| r1-178 | 105 | hard | +105 | +105 | +985 | 0 | -29 | +1 | 0 | +1 | 0 | -5 | +2599 |
| r1-179 | 91 | teamChg | 0 | 0 | 0 | 0 | -7 | 0 | 0 | 0 | 0 | 0 | 0 |
| r1-181 | 84 | end | -60 | -60 | -160 | 0 | -54 | -1 | 0 | +2 | +37 | 0 | +1246 |
| r1-182 | 103 | teamChg | 0 | 0 | 0 | 0 | -14 | 0 | 0 | 0 | 0 | 0 | +27 |
| r1-183 | 93 | teamChg | 0 | 0 | 0 | 0 | -2 | 0 | 0 | 0 | 0 | 0 | 0 |
| r1-185 | 76 | teamChg | 0 | 0 | 0 | 0 | -7 | 0 | 0 | +1 | 0 | 0 | 0 |
| r1-186 | 95 | lateN | 0 | 0 | -60 | 0 | +1 | +1 | 0 | +8 | 0 | 0 | +345 |
| r1-188 | 122 | teamChg | 0 | 0 | 0 | 0 | -2 | 0 | 0 | 0 | 0 | 0 | 0 |
| r1-189 | 65 | hard | +25 | +25 | +40 | 0 | -7 | +5 | 0 | +3 | +6 | -28 | +2233 |
| r1-192 | 91 | teamChg | 0 | 0 | 0 | 0 | -3 | 0 | 0 | 0 | 0 | 0 | 0 |
| r1-194 | 74 | teamChg | 0 | 0 | 0 | 0 | -6 | 0 | 0 | 0 | 0 | 0 | 0 |
| r1-195 | 98 | finSum | 0 | 0 | -40 | 0 | 0 | +7 | 0 | 0 | 0 | 0 | +1323 |
| r1-196 | 77 | teamChg | 0 | 0 | 0 | 0 | -7 | 0 | 0 | 0 | 0 | 0 | 0 |
| r1-197 | 102 | teamChg | 0 | 0 | 0 | 0 | -2 | 0 | 0 | 0 | 0 | 0 | +10 |
| r1-198 | 103 | teamChg | 0 | 0 | 0 | 0 | -29 | 0 | 0 | -2 | 0 | 0 | +221 |
| r1-199 | 107 | lateN | 0 | 0 | -60 | 0 | +3 | +1 | 0 | -4 | 0 | 0 | +262 |
| r1-200 | 122 | teamChg | 0 | 0 | 0 | 0 | -3 | 0 | 0 | 0 | 0 | 0 | 0 |
| r1-201 | 116 | end | -30 | -30 | -90 | +4 | +5 | +6 | 0 | -4 | +4 | 0 | +3206 |
| r1-202 | 94 | teamChg | 0 | 0 | 0 | 0 | -4 | 0 | 0 | 0 | 0 | 0 | 0 |
| r1-203 | 95 | teamChg | 0 | 0 | 0 | 0 | -7 | 0 | 0 | 0 | 0 | 0 | +3 |
| r1-204 | 115 | end | -135 | -135 | -135 | +2 | -5 | 0 | 0 | 0 | 0 | 0 | +676 |
| r1-205 | 110 | teamChg | 0 | 0 | 0 | 0 | -2 | 0 | 0 | 0 | 0 | 0 | 0 |
| r1-206 | 107 | lateN | +15 | +15 | -225 | 0 | +10 | -1 | -5 | +45 | 0 | 0 | +487 |
| r1-207 | 97 | teamChg | 0 | 0 | 0 | 0 | -15 | 0 | 0 | +3 | 0 | 0 | +174 |
| r1-208 | 75 | teamChg | 0 | 0 | 0 | 0 | -7 | 0 | 0 | 0 | 0 | 0 | +5 |
| r1-209 | 91 | teamChg | 0 | 0 | 0 | 0 | -2 | 0 | 0 | 0 | 0 | 0 | 0 |
| r1-210 | 74 | hard | 0 | 0 | +275 | 0 | 0 | +3 | 0 | +4 | +1 | -1 | +725 |
| r1-212 | 95 | teamChg | 0 | 0 | 0 | 0 | -10 | 0 | 0 | 0 | 0 | 0 | +56 |
| r1-213 | 116 | lateN | 0 | 0 | 0 | 0 | +13 | 0 | 0 | 0 | 0 | 0 | +12 |
| r1-214 | 51 | teamChg | 0 | 0 | 0 | 0 | -12 | 0 | 0 | 0 | 0 | 0 | +20 |
| r1-215 | 88 | lateN | -45 | -45 | -45 | +3 | +2 | 0 | 0 | 0 | 0 | 0 | +399 |
| r1-216 | 65 | lateN | 0 | 0 | -50 | 0 | -2 | +6 | 0 | -43 | 0 | 0 | +1474 |
| r1-217 | 51 | teamChg | 0 | 0 | 0 | 0 | -5 | 0 | 0 | 0 | 0 | 0 | +225 |
| r1-218 | 63 | teamChg | 0 | 0 | 0 | 0 | -20 | 0 | 0 | +29 | 0 | 0 | +2510 |
| r1-219 | 101 | hard | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | -2 | 0 |
| r1-220 | 86 | teamChg | 0 | 0 | 0 | 0 | -3 | 0 | 0 | 0 | 0 | 0 | 0 |
| r1-222 | 99 | lateN | -60 | -60 | -120 | 0 | +17 | +12 | 0 | -1 | +3 | 0 | +1304 |
| r1-223 | 105 | hard | 0 | 0 | +60 | 0 | 0 | +1 | 0 | +1 | 0 | -4 | +222 |
| r1-224 | 105 | end | -25 | -25 | -70 | 0 | -3 | +5 | 0 | 0 | 0 | 0 | +956 |
| r1-225 | 65 | lateN | +1020 | +1020 | 0 | 0 | -51 | +3 | +4 | -7 | 0 | 0 | +19691 |
| r1-226 | 102 | teamChg | 0 | 0 | 0 | 0 | -3 | 0 | 0 | 0 | 0 | 0 | 0 |
| r1-227 | 80 | teamChg | 0 | 0 | 0 | 0 | -9 | 0 | 0 | 0 | 0 | 0 | 0 |
| r1-228 | 101 | teamChg | 0 | 0 | 0 | 0 | -6 | +1 | 0 | 0 | 0 | 0 | +197 |
| r1-229 | 51 | teamChg | 0 | 0 | 0 | 0 | -9 | 0 | 0 | 0 | 0 | 0 | 0 |
| r1-230 | 117 | teamChg | 0 | 0 | 0 | 0 | -2 | 0 | 0 | -2 | 0 | 0 | 0 |
| r1-231 | 102 | teamChg | 0 | 0 | 0 | 0 | -5 | 0 | 0 | 0 | 0 | 0 | +45 |
| r1-232 | 95 | lateN | +60 | +60 | 0 | 0 | -10 | +4 | 0 | +5 | 0 | 0 | +1935 |
| r1-233 | 118 | teamChg | 0 | 0 | 0 | 0 | -3 | 0 | 0 | 0 | 0 | 0 | +9 |
| r1-234 | 101 | finSum | 0 | 0 | -55 | 0 | -25 | +1 | 0 | -2 | 0 | 0 | +202 |
| r1-235 | 95 | teamChg | 0 | 0 | 0 | 0 | -9 | 0 | 0 | +1 | 0 | 0 | 0 |
| r1-236 | 102 | lateMin | -5 | -5 | -10 | 0 | +6 | 0 | 0 | +2 | 0 | 0 | +77 |
| r1-240 | 91 | teamChg | 0 | 0 | 0 | 0 | -25 | 0 | 0 | +6 | 0 | 0 | +228 |
| r1-241 | 85 | finSum | 0 | 0 | -90 | 0 | +2 | 0 | 0 | +3 | 0 | 0 | +158 |
| r1-242 | 97 | teamChg | 0 | 0 | 0 | 0 | -1 | 0 | 0 | 0 | 0 | 0 | 0 |
| r1-243 | 65 | lateMin | -45 | -45 | -205 | 0 | -36 | +16 | 0 | 0 | 0 | 0 | +2938 |
| r1-244 | 105 | finSum | 0 | 0 | -135 | 0 | -2 | +2 | 0 | 0 | 0 | 0 | +456 |
| r1-245 | 77 | hard | 0 | 0 | 0 | 0 | -4 | 0 | 0 | +5 | 0 | -2 | +20 |
| r1-246 | 93 | hard | +90 | +90 | +90 | 0 | -13 | 0 | 0 | -1 | 0 | -1 | +242 |
| r1-247 | 106 | lateN | 0 | 0 | -75 | 0 | -1 | +1 | 0 | 0 | 0 | 0 | +177 |
| r1-249 | 94 | teamChg | 0 | 0 | 0 | 0 | -3 | 0 | 0 | 0 | 0 | 0 | 0 |
| r1-250 | 65 | teamChg | 0 | 0 | 0 | 0 | -13 | 0 | 0 | +4 | 0 | 0 | +270 |
| r1-251 | 96 | hard | +150 | +150 | +975 | 0 | +13 | +7 | 0 | +3 | 0 | -16 | +3814 |
| r1-252 | 64 | end | -180 | -180 | -180 | +4 | +8 | 0 | 0 | 0 | 0 | 0 | +1598 |
| r1-254 | 97 | teamChg | 0 | 0 | 0 | 0 | -32 | 0 | 0 | +14 | 0 | 0 | +3078 |
| r1-255 | 87 | teamChg | 0 | 0 | 0 | 0 | -1 | 0 | 0 | +1 | 0 | 0 | +1 |
| r1-256 | 91 | teamChg | 0 | 0 | 0 | 0 | -1 | 0 | 0 | 0 | 0 | 0 | 0 |
| r1-257 | 93 | hard | +120 | +120 | +120 | 0 | -25 | 0 | 0 | +10 | 0 | -10 | +1967 |
| r1-259 | 95 | teamChg | 0 | 0 | 0 | 0 | -9 | 0 | 0 | 0 | 0 | 0 | +2 |
| r1-260 | 51 | end | -200 | -200 | -200 | +4 | +8 | 0 | 0 | 0 | +4 | 0 | +1718 |
| r1-261 | 96 | teamChg | 0 | 0 | 0 | 0 | -4 | 0 | 0 | 0 | 0 | 0 | +10 |
| r1-263 | 93 | teamChg | 0 | 0 | 0 | 0 | -2 | 0 | 0 | 0 | 0 | 0 | +20 |
| r1-264 | 105 | hard | 0 | 0 | -60 | 0 | -12 | +2 | 0 | 0 | 0 | -12 | +382 |
| r1-265 | 99 | end | -15 | -15 | -15 | 0 | -6 | +1 | 0 | 0 | 0 | 0 | +226 |
| r1-266 | 99 | end | -15 | -15 | +255 | 0 | +3 | 0 | 0 | +2 | 0 | 0 | +42 |
| r1-268 | 88 | end | -10 | -10 | -60 | 0 | +1 | 0 | 0 | -1 | +6 | 0 | +127 |
| r1-270 | 93 | teamChg | 0 | 0 | 0 | 0 | -49 | 0 | 0 | +8 | 0 | 0 | +862 |
| r1-271 | 105 | teamChg | 0 | 0 | 0 | 0 | -9 | 0 | 0 | 0 | 0 | 0 | +3 |
| r1-272 | 106 | hard | -140 | -140 | -600 | 0 | -11 | +4 | 0 | 0 | 0 | -17 | +647 |
| r1-273 | 51 | teamChg | 0 | 0 | 0 | 0 | -2 | 0 | 0 | 0 | 0 | 0 | 0 |
| r1-274 | 114 | teamChg | 0 | 0 | 0 | 0 | -4 | 0 | 0 | -1 | 0 | 0 | +12 |
| r1-276 | 122 | teamChg | 0 | 0 | 0 | 0 | -9 | 0 | 0 | 0 | 0 | 0 | 0 |
| r1-277 | 108 | finSum | 0 | 0 | -75 | 0 | -1 | +2 | 0 | 0 | 0 | 0 | +481 |
| r1-278 | 66 | teamChg | 0 | 0 | 0 | 0 | -6 | 0 | 0 | 0 | 0 | 0 | 0 |
| r1-279 | 39 | teamChg | 0 | 0 | 0 | 0 | -2 | 0 | 0 | 0 | 0 | 0 | 0 |
| r1-280 | 101 | end | -120 | -120 | -245 | 0 | -21 | +2 | +2 | +14 | 0 | 0 | +595 |
| r1-281 | 101 | lateN | +60 | +60 | -30 | 0 | +10 | +4 | +4 | -3 | +12 | 0 | +5537 |
| r1-282 | 51 | teamChg | 0 | 0 | 0 | 0 | -4 | 0 | 0 | 0 | 0 | 0 | 0 |
| r1-283 | 78 | teamChg | 0 | 0 | 0 | 0 | -14 | 0 | 0 | 0 | 0 | 0 | 0 |
| r1-284 | 49 | hard | +60 | +60 | -360 | 0 | -3 | -6 | 0 | +2 | +18 | -38 | +497 |
| r1-285 | 112 | end | -25 | -25 | -25 | 0 | +62 | +11 | 0 | -8 | 0 | 0 | +1770 |
| r1-286 | 105 | teamChg | 0 | 0 | 0 | 0 | -10 | 0 | 0 | +21 | 0 | 0 | +1308 |
| r1-287 | 104 | teamChg | 0 | 0 | 0 | 0 | -19 | 0 | 0 | 0 | 0 | 0 | +12 |
| r1-290 | 94 | finSum | 0 | 0 | -60 | 0 | -14 | +1 | 0 | 0 | 0 | 0 | +198 |
| r1-291 | 105 | lateN | +45 | +60 | -65 | 0 | +3 | -2 | 0 | 0 | 0 | 0 | +707 |
| r1-292 | 74 | end | -80 | -80 | -80 | 0 | -7 | 0 | 0 | +5 | 0 | 0 | +9 |
| r1-293 | 91 | teamChg | 0 | 0 | 0 | 0 | -1 | 0 | 0 | 0 | 0 | 0 | +145 |
| r1-294 | 100 | end | -25 | -25 | +105 | 0 | +79 | +9 | 0 | +43 | +1 | 0 | +2817 |
| r1-295 | 63 | lateMin | -10 | 0 | 0 | 0 | -22 | +2 | 0 | -1 | 0 | 0 | +363 |
| r1-296 | 97 | lateN | 0 | 0 | -385 | +6 | -4 | +5 | 0 | 0 | +4 | 0 | +4068 |
| r1-297 | 107 | teamChg | 0 | 0 | 0 | 0 | -18 | 0 | 0 | 0 | 0 | 0 | 0 |
| r1-298 | 105 | lateN | -40 | -60 | +120 | 0 | -28 | +12 | +2 | 0 | 0 | 0 | +1544 |
| r1-299 | 123 | hard | -60 | -60 | +810 | 0 | +3 | -2 | 0 | -1 | 0 | -4 | +7391 |

## Reading it for step 4

- "first better" = the first term of the vector where the objective winner beats the schedScore winner, i.e. the reason it would win.
  "gives up" = the terms where it is worse: they are lower in the owner's order, so the objective accepts them.
- Where the first term is end or finMax/finSum, schedScore kept a schedule that ends later to save category changes (CHG 190),
  referees (500) or long breaks (45): the conflicts of map.md 5.1 with decision O1.
- Where the first term is teamChg, both end at the same time and schedScore does not measure the teams' court changes at all.
- lateN before lateMin is a choice to revisit: on these runs the objective sometimes takes fewer matches after closing but more
  minutes past closing (named: lateN first-better 7 times, yet lateMin +985 in total). Step 4 may prefer lateMin (or rows past
  closing, as schedScore) first.
- hard < 0 in the totals: some candidates schedScore keeps break a hard rule (mostly TEAM_MAYBE / REF_EARLY in the build) while
  another candidate of the same build does not; once the choice moves to the vector these builds lose those violations for free.
- The relay post-pass (buildEvent, 18.39) runs after the choice; "built" shows the final schedule, which step 4 must also score.

## Reports that measure the same things but were not switched in step 3 (output would change; for step 4)

- fairness(): "in a row" counts consecutive distinct start times of the event (not real time), refcap counts duties with the same
  start (not overlap), refplay is overlap, days by midnight() (not schedDay). schedViolations() uses MAX_IN_ROW / REF_OVERCAP /
  REF_PLAYS in real time. grid.js diffs fairness() before / after a move and the Schedule page lists it, so switching changes screens.
- breakRuns(): still flags runs of 3 (Chris); objective() calls it with rules.maxBreak + 1 (L2). Same for maxBreak 2, different for
  1, 3, 4 (random scenarios): the bench's breaks measure and the red banner would change.
- schedScore: breaks = poolBreaks (slot gaps, sum of gap-2), noRef = pool matches only (playoffs not counted), prefOver on the slot
  grid's courts, teams3 = breakTeams (slots); objective() uses breakRuns, every match, evCourts.
- The bench's teamChg counts pool play only; objective() counts play and referee duties of every stage (decision O1).
Shared already (no output change): courtChanges(ev, list) for the report, schedScore and objective(); overHours(ev, list) and
breakRuns(ev, list, over) take a candidate list.
