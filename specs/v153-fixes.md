# 18.153 review fixes — log (one entry per finding)
Started 26 Dec. Base of this run: b1adf7d on rest-rule.

## 1 (major) thirds after lateN — FIXED
Reproduced: order test rewritten on the whole OBJ_KEYS + better({lateMin:30,lateN:5},{lateMin:30,lateN:1,thirds:1}): 2 tests failed.
Fix: OBJ_KEYS hard, lateMin, thirds, lateN, end…; comments objective.js/contract.js/build.js, CLAUDE.md, docs/horaire.md.
Commit: "18.153 review 1" (see git log). Unit folder 144/143 pass/1 todo after it; structure green.
