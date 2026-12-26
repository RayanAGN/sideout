# 18.153 (rest rule, « Allow 3 matches in a row », fold) — progress, FINAL

Branch rest-rule in /home/user/sideout-rest, base 130be22. All work committed, nothing pushed, version unchanged, no reference updated.

Commits: 97b9b03 (A, B, C), f7ba6e5 (build unit tests), d6be5ac (E, F, G), then « two named bench scenarios (H), CLAUDE.md and docs (D, I) ».

Done by spec letter
- A ledger: thirdsInRow; busyBook(ev, ms, max) holds its maximum; rowAfter walks the nearest neighbour (bug with unequal lengths).
- B objective: OBJ_KEYS term `thirds` after lateN; gridThirds in quickScore; objective() fills it.
- C contract: IDEAL_IN_ROW, idealInRow, inRowAim, thirdsAllowed, ALLOWED_IN_ROW; BUILD.inRow; build: searchSchedules, lastResort.
- D known debt line in CLAUDE.md (tools after the build place by the hard rule).
- E report: thirdRuns, keptVector; Schedule page: thirdsNote (one sentence).
- F Rules page: row3Tog (box = rules.maxPlay 2/3), click row3; stepper, its dictionary lines, the stale sentence, the generic
  stepField branch and the lever's sentence removed; fit lever and justify option set the same box.
- G promiseFold: fold 'rules:min' with chips.
- H unit tests (144 tests), stress scenarios a-allow3-full / a-allow3-fits.
- I CLAUDE.md, docs/horaire.md.

Decisions where the spec was silent or contradicted itself
- IDEAL_IN_ROW lives in contract.js (the reader needs it; ledger.js is below contract).
- thirds is AFTER lateN as B says; consequence on default tournament 9 (same 60 min late, 3 -> 2 late matches, 4 thirds).
- lastResort looks at bestOf(full).
- A schedule stored before 18.153 has a 13-term vector: keptVector measures it again.
- Checking the box after a schedule exists keeps the pools of the first build (takeWay never changes the way once matches exist).

Checks (final code): structure green; unit 144 tests, 143 pass, 0 fail, 1 todo, 69 s; node --check all files; pages 246/27/21 unchanged;
regression --ui: same 8 differences + BROKEN wayFirst as the base 130be22, plus the Rules pages (9 screens, ui.rules);
selftest: 1 mutation not caught (REF_OVERCAP), same on the base; bench named scenarios 119 + 2 new, 0 hard-rule failures,
only e-maxplay4 and a-15t-maxplay3 differ from bench-rest.json.
Outputs: /tmp/claude-0/s/044065882602/scratchpad/v153/tmp/ (f1..f3 logs, bench-v153-f1..f3.json, reg-ui.log, reg-ui-base.log),
/tmp/claude-0/s/044065882602/scratchpad/v153/ten-final.txt, screenshots in /tmp/claude-0/s/044065882602/scratchpad/v153/shots/.
