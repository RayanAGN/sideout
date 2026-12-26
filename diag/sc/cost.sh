#!/bin/bash
# usage: cost.sh <ids> [roots...]: completions (c) / tighten calls (t) / tighten search steps in hundreds (s) of the first build
IDS=$1; shift; O=/tmp/claude-0/s/044065882602/scratchpad/diag/sc/bench
for R in ${@:-/tmp/claude-0/s/044065882602/scratchpad/diag/sc/base-repo /home/user/dx1}; do
  (cd $R && TZ=America/Toronto node tests/${HARNESS:-stress-cost.js} --only $IDS --no-ops --label cost --out $O/cost >/dev/null 2>&1)
  node -e 'const b=require(process.argv[1]);let C=0,T=0,S=0;const l=b.scenarios.map(s=>{const c=Math.floor(s.buildMs/1e8),t=Math.floor(s.buildMs%1e8/1e6),st=s.buildMs%1e6;C+=c;T+=t;S+=st;return s.id+" c="+c+" t="+t+" s="+st});console.log(process.argv[2].split("/").pop().padEnd(10),"TOTAL c="+C+" t="+T+" s="+S+" || "+l.join(" | "))' $O/cost/bench-cost.json $R
done
