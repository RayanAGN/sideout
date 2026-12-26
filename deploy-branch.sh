#!/bin/bash
# deploy-branch.sh REF VERSION "message": merges REF (a commit on a worktree branch) in main, checks, publishes on the test site only.
set -e
REF="$1"; V="$2"; MSG="$3"; cd /home/user/sideout
[ -n "$REF" ] && [ -n "$V" ] && [ -n "$MSG" ] || { echo "usage"; exit 2; }
[ -z "$(git status --porcelain)" ] || { echo "tree not clean"; exit 1; }
git checkout -q main && git pull -q --ff-only origin main
git merge -q --no-ff --no-commit "$REF" || { echo "MERGE FAILED"; exit 1; }
python3 tools/set_version.py "$V"
for f in js/*.js js/sched/*.js; do node --check "$f"; done
python3 tests/structure.py; python3 tests/pages.py | tail -2
TZ=America/Toronto python3 tests/regression.py --update --ui > /tmp/deploy-reg.log 2>&1 & A=$!
TZ=America/Toronto node --test tests/unit/ > /tmp/deploy-unit.log 2>&1 & B=$!
wait $B || { grep "^not ok" /tmp/deploy-unit.log; echo UNIT FAILED; exit 1; }
wait $A || { tail -20 /tmp/deploy-reg.log; echo REG FAILED; exit 1; }
tail -2 /tmp/deploy-reg.log; grep -E "^# (pass|fail)" /tmp/deploy-unit.log
! grep -q BROKEN /tmp/deploy-reg.log || { echo BROKEN; exit 1; }
git add -A && git commit -qm "$V: $MSG

Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01VQp6a1GGwenF1nowPRNTEb"
for i in 1 2 3 4; do git push -q origin main && break || sleep $((i*4)); done
[ "$(git rev-parse main)" = "$(git ls-remote origin main | cut -f1)" ] || { echo PUSH FAILED; exit 1; }
echo "DEPLOYED $V main=$(git rev-parse --short main)"
