#!/bin/bash
# usage: timeit.sh <ids> <n> : alternates base-repo and dx1, prints build seconds per scenario per run
IDS=$1; N=${2:-3}; O=/tmp/claude-0/s/044065882602/scratchpad/diag/sc/bench
for i in $(seq $N); do
  for R in /tmp/claude-0/s/044065882602/scratchpad/diag/sc/base-repo /home/user/dx1; do
    (cd $R && TZ=America/Toronto node tests/stress.js --only $IDS --no-ops --label tm --out $O/tm >/dev/null 2>&1)
    node -e 'const b=require(process.argv[1]);console.log(process.argv[2].split("/").pop().padEnd(10), b.scenarios.map(s=>s.id+" "+(s.buildMs/1000).toFixed(2)).join("  "))' $O/tm/bench-tm.json $R
  done
done
