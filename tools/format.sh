#!/bin/bash
# Format the code the one agreed way (.prettierrc.json: one statement per line, 140 columns).
#   tools/format.sh           rewrite js/sched/*.js and the page files in place
#   tools/format.sh --check   only say which files are not formatted (exit code 1 when one is not)
# Not formatted: the dictionaries (js/lang*.js, one text per line already) and js/version.js.
cd "$(dirname "$0")/.." || exit 1
if [ "$1" = "--check" ]; then mode=--check; else mode=--write; fi
npx --yes prettier@3.3.3 --config .prettierrc.json $mode "js/sched/*.js" js/account.js js/actions.js js/cloud.js js/grid.js \
  js/model.js js/organizer.js js/formats.js js/justify.js js/legend.js js/tournament.js js/utils.js js/views.js js/click-*.js
