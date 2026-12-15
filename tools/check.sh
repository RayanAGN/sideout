#!/bin/bash
# The one command to run before a commit that touches the schedule generator (js/sched/).
#   tools/check.sh [ref.json]         quick (about 2 minutes): every script parses, the structure of js/sched, the regression with
#                                     the organizer pages, the version, the named scenarios of the stress bench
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

step "structure of js/sched (layers, true headers, line and function length, nothing dead)"
python3 tests/structure.py || fail=1

step "regression (schedules of the fixtures and every organizer page)"
python3 tests/regression.py --ui | tail -3 | cut -c1-600
[ "${PIPESTATUS[0]}" = "0" ] || fail=1

# A phone keeps every script it fetched under its ?v= (sw.js): the same version with other files mixes old and new scripts.
step "version (files that changed since the test site need a new version before they are published)"
if git rev-parse -q --verify origin/main >/dev/null; then
  ver() { grep -o "APP_VERSION = '[^']*'"; }
  if ! git diff --quiet origin/main -- js index.html sw.js && [ "$(git show origin/main:js/version.js | ver)" = "$(ver < js/version.js)" ]; then
    if [ "$(git branch --show-current)" = "main" ]; then
      echo "js/, index.html or sw.js differ from origin/main and the version is the same: run python3 tools/set_version.py <new version>"
      fail=1
    else
      echo "to remember: this branch changes the site's files with the version of origin/main; set a new version when it goes to main"
    fi
  else
    echo "ok"
  fi
else
  echo "origin/main is not here (git fetch origin main): not checked"
fi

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
