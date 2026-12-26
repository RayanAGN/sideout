#!/bin/bash
# usage: cost.sh <ids> : completions / tighten calls / tightPool calls of the first build of each scenario, base vs dx1
IDS=$1; O=/tmp/claude-0/s/044065882602/scratchpad/diag/sc/bench
for R in /tmp/claude-0/s/044065882602/scratchpad/diag/sc/base-repo /home/user/dx1; do
  (cd $R && TZ=America/Toronto node tests/stress-cost.js --only $IDS --no-ops --label cost --out $O/cost >/dev/null 2>&1)
  node -e 'const b=require(process.argv[1]);console.log(process.argv[2].split("/").pop().padEnd(10), b.scenarios.map(s=>s.id+" c="+Math.floor(s.buildMs/1e6)+" t="+Math.floor(s.buildMs%1e6/1000)+" p="+s.buildMs%1000).join(" | "))' $O/cost/bench-cost.json $R
done
