#!/bin/bash
# The one command to run before a commit that touches the schedule generator (js/sched/).
#   tools/check.sh [ref.json]         quick (about 2 minutes): every script parses, the structure of js/sched, the regression with
#                                     the organizer pages, the named scenarios of the stress bench
#   tools/check.sh --full [ref.json]  the same with every scenario of the bench (about 5 minutes more)
# ref.json: a bench result written by an earlier run (bench-<label>.json, see tests/stress.js). When given, the check also fails if a
# schedule, a hard-rule count or a measure differs from it: the proof that a change of organisation changed no schedule.
# Never records a new reference: that is `python3 tests/regression.py --update`, on purpose only.
cd "$(dirname "$0")/.." || exit 1
export TZ=America/Toronto
out="${TMPDIR:-/tmp}/sideout-check"
fail=0
step() { echo; echo "== $1"; }

step "every script parses"
for f in js/*.js js/sched/*.js sw.js tests/stress.js; do node --check "$f" || fail=1; done

step "structure of js/sched (layers, headers, line length, nothing unused)"
python3 tests/structure.py || fail=1

step "regression (schedules of the fixtures and every organizer page)"
python3 tests/regression.py --ui | tail -3 | cut -c1-600
[ "${PIPESTATUS[0]}" = "0" ] || fail=1
git checkout -q tests/__pycache__ 2>/dev/null

full=0
part=--subset
if [ "$1" = "--full" ]; then full=1; part=; shift; fi
ref="$1"
if [ "$full" = "1" ]; then
  step "stress bench, every scenario"
  node tests/stress.js --label check --out "$out" | tail -6
else
  step "stress bench, named scenarios"
  node tests/stress.js --named-only --label check --out "$out" | tail -6
fi
[ "${PIPESTATUS[0]}" = "0" ] || fail=1
if [ -n "$ref" ]; then
  step "compared with $ref"
  node tests/stress.js --compare "$ref" "$out/bench-check.json" --same $part | grep -E "^(hard-rule counts|measures|fingerprints|build time|SAME|NOT THE SAME)" | cut -c1-300
  [ "${PIPESTATUS[0]}" = "0" ] || fail=1
fi

echo
if [ "$fail" = "0" ]; then echo "check: all good"; else echo "check: SOMETHING FAILED (see above)"; fi
exit $fail
