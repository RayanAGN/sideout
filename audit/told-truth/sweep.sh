#!/bin/bash
# usage: sweep.sh file-with-lines "name<TAB>spec"
cd /tmp/claude-0/s/044065882602/scratchpad/audit
while IFS=$'\t' read -r name spec; do
  [ -z "$name" ] && continue
  node told-truth/run.js "$name" "$spec" > /dev/null
  echo "== $name $(grep -c . told-truth/$name.out) lines"
  grep -E "^FORECAST|^END|^FAIRNESS|^PREF|^HARD|^NO REF" told-truth/$name.out | cut -c1-300
  grep -E "^REPORT" told-truth/$name.out | sed -E 's/.*(late=.*)/\1/' | cut -c1-600
done < "$1"
