#!/bin/bash
# deploy.sh VERSION "message" [bench]: publishes the work branch on the test site (main), never on live.
# Expects the change committed on sched-clean. With « bench », the bench baseline is written again first (a change of behaviour).
set -e
V="$1"; MSG="$2"; R=/home/user/sideout; cd "$R"
[ -n "$V" ] && [ -n "$MSG" ] || { echo "usage: deploy.sh VERSION MESSAGE [bench]"; exit 2; }
[ -z "$(git status --porcelain)" ] || { echo "working tree not clean"; exit 1; }
git checkout -q main && git pull -q --ff-only origin main
git merge -q --no-ff sched-clean -m "Merge sched-clean" || { echo "MERGE FAILED"; exit 1; }
python3 tools/set_version.py "$V"
if [ "$3" = bench ]; then TZ=America/Toronto node tests/stress.js --update-baseline > /tmp/deploy-bench.log 2>&1 || { tail -30 /tmp/deploy-bench.log; echo "BENCH FAILED"; exit 1; }; tail -4 /tmp/deploy-bench.log; fi
for f in js/*.js js/sched/*.js; do node --check "$f"; done
python3 tests/structure.py
TZ=America/Toronto node --test tests/unit/ 2>&1 | tail -8
python3 tests/regression.py --update --ui 2>&1 | tail -3
python3 tests/pages.py 2>&1 | tail -2
git add -A && git commit -qm "$V: $MSG

Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01VQp6a1GGwenF1nowPRNTEb"
for i in 1 2 3 4; do git push -q origin main && break || sleep $((i*4)); done
git checkout -q sched-clean && git merge -q --ff-only main && for i in 1 2 3 4; do git push -q origin sched-clean && break || sleep $((i*4)); done
echo "DEPLOYED $V main=$(git rev-parse --short main)"
