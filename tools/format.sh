#!/bin/bash
# Format the schedule generator the one agreed way (.prettierrc.json: one statement per line, 140 columns).
#   tools/format.sh           rewrite js/sched/*.js in place
#   tools/format.sh --check   only say which files are not formatted (exit code 1 when one is not)
# The rest of js/ is still written densely by hand and is not formatted (it would change every line of every page file).
cd "$(dirname "$0")/.." || exit 1
if [ "$1" = "--check" ]; then mode=--check; else mode=--write; fi
npx --yes prettier@3.3.3 --config .prettierrc.json $mode "js/sched/*.js"
