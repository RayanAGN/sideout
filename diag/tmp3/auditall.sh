#!/bin/bash
# runs every audit spec on a repo and prints one line each: END, no-referee count, hard rules, finals
repo=$1; out=$2; mkdir -p $out
G=/tmp/claude-0/s/044065882602/scratchpad/audit/gen.js
run1(){ f=$1; n=$(basename $f .spec); TZ=America/Toronto node $G "$(cat $f)" --repo $repo > $out/$n.txt 2>&1; }
export -f run1; export repo out G
ls /tmp/claude-0/s/044065882602/scratchpad/audit/playoffs/*.spec | xargs -P 3 -I{} bash -c 'run1 {}'
for f in $out/*.txt; do echo "$(basename $f .txt) $(grep '^END' $f | cut -c1-70) | $(grep '^NO REFEREE' $f | cut -c1-30) | $(grep -c 'HARD RULES BROKEN: none' $f)"; done
