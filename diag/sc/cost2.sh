#!/bin/bash
IDS=$1; O=/tmp/claude-0/s/044065882602/scratchpad/diag/sc/bench
for R in /tmp/claude-0/s/044065882602/scratchpad/diag/sc/base-repo /home/user/dx1; do
  (cd $R && TZ=America/Toronto node tests/stress-cost2.js --only $IDS --no-ops --label cost2 --out $O/cost >/dev/null 2>&1)
  node -e 'const b=require(process.argv[1]);console.log(process.argv[2].split("/").pop().padEnd(10), b.scenarios.map(s=>s.id+" tighten="+Math.floor(s.buildMs/1e5)+"ms of "+s.buildMs%1e5).join(" | "))' $O/cost/bench-cost2.json $R
done
