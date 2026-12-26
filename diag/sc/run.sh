#!/bin/bash
# usage: run.sh <courts> <n> <repo> [dbgfile|-] [evjson] [extra gen flags...]
A=/tmp/claude-0/s/044065882602/scratchpad/audit
C=$1; N=$2; R=$3; D=${4:--}; E=${5:-{\}}; shift 5 2>/dev/null
node -e '
const fs=require("fs");const [C,N,D,E]=process.argv.slice(1);
const spec={courts:+C,cats:[{gender:"Men",type:"6x6",n:+N}],ev:JSON.parse(E)};
if(D!=="-")spec.code=D.split(",").map(f=>(f.includes("/")?fs.readFileSync(f,"utf8"):"(function(){"+fs.readFileSync("'$A'/dbg-"+f+".js","utf8")+"})();")).join("\n");
fs.writeFileSync("/tmp/claude-0/s/044065882602/scratchpad/diag/sc/spec-"+process.pid+".json",JSON.stringify(spec));console.log(process.pid)' "$C" "$N" "$D" "$E" > /tmp/claude-0/s/044065882602/scratchpad/diag/sc/.pid.$$
P=$(cat /tmp/claude-0/s/044065882602/scratchpad/diag/sc/.pid.$$); rm /tmp/claude-0/s/044065882602/scratchpad/diag/sc/.pid.$$
TZ=America/Toronto node $A/gen.js @/tmp/claude-0/s/044065882602/scratchpad/diag/sc/spec-$P.json --repo $R "$@" | grep -v '^FAIRNESS\|^PREF\|^SETTINGS'
rm -f /tmp/claude-0/s/044065882602/scratchpad/diag/sc/spec-$P.json
