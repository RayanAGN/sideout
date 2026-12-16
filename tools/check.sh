#!/bin/bash
# The one command to run before a commit that touches the schedule generator (js/sched/).
#   tools/check.sh [ref.json]         quick (about 2 minutes): every script parses, the structure of js/sched, the unit tests, the
#                                     regression with the organizer pages, the version, the named scenarios of the stress bench
#   tools/check.sh --full [ref.json]  the same with every scenario of the bench (about 5 minutes more)
# The bench is judged against its committed baseline (tests/bench-baseline.json: the hard-rule counts and the fingerprint of every
# schedule): a broken scenario, a hard rule broken more often or a schedule that differs fails the check.
# ref.json, optional: a bench result written by an earlier run (bench-<label>.json, see tests/stress.js). When given, the check also
# compares the measures with it (end of the day, court changes...), which the baseline does not hold.
# Never records a new reference: that is `python3 tests/regression.py --update` and `node tests/stress.js --update-baseline`, on
# purpose only, in the commit that changes the behaviour.
cd "$(dirname "$0")/.." || exit 1
export TZ=America/Toronto
out="${TMPDIR:-/tmp}/sideout-check"
fail=0
step() { echo; echo "== $1"; }

step "every script parses"
for f in js/*.js js/sched/*.js sw.js tests/stress.js tests/unit/*.js; do node --check "$f" || fail=1; done

step "structure of js/sched (layers, true headers, line and function length, nothing dead)"
python3 tests/structure.py || fail=1
python3 tests/pages.py || fail=1

step "unit tests (tests/unit: each file of js/sched alone, in Node, a few seconds)"
node --test tests/unit/ 2>&1 | grep -E "^(not ok|# (tests|pass|fail) )" | cut -c1-300
[ "${PIPESTATUS[0]}" = "0" ] || fail=1

step "regression (schedules of the fixtures and every organizer page)"
python3 tests/regression.py --ui | tail -3 | cut -c1-600
[ "${PIPESTATUS[0]}" = "0" ] || fail=1

# A phone keeps every script it fetched under its ?v= (sw.js): the same version with other files mixes old and new scripts.
step "version (files that changed since the test site need a new version before they are published)"
if [ "$(git branch --show-current)" = "main" ]; then tools/version_check.sh --strict || fail=1; else tools/version_check.sh; fi

full=0
part=--subset
if [ "$1" = "--full" ]; then full=1; part=; shift; fi
ref="$1"
# The bench judges itself against tests/bench-baseline.json: it fails when a scenario throws, hangs or raises a page error, when a
# hard rule is broken more often than the baseline says, and (--same) when any schedule differs from it.
if [ "$full" = "1" ]; then
  step "stress bench, every scenario, against tests/bench-baseline.json"
  node tests/stress.js --same --label check --out "$out" > "$out.log" 2>&1
else
  step "stress bench, named scenarios, against tests/bench-baseline.json"
  node tests/stress.js --same --named-only --label check --out "$out" > "$out.log" 2>&1
fi
[ "$?" = "0" ] || fail=1
sed -n '/^[0-9]* scenarios, /,$p' "$out.log" | cut -c1-400 | grep . || tail -5 "$out.log"   # the summary, or why there is none
if [ -n "$ref" ]; then
  step "compared with $ref"
  node tests/stress.js --compare "$ref" "$out/bench-check.json" --same $part | grep -E "^(hard-rule counts|measures|fingerprints|build time|SAME|NOT THE SAME)" | cut -c1-300
  [ "${PIPESTATUS[0]}" = "0" ] || fail=1
fi

echo
if [ "$fail" = "0" ]; then echo "check: all good"; else echo "check: SOMETHING FAILED (see above)"; fi
exit $fail
