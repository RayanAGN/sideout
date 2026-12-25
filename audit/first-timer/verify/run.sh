#!/bin/bash
# usage: run.sh '<spec json without code>' codefile [gen args...]
spec="$1"; code="$2"; shift 2
node -e '
const s=JSON.parse(process.argv[1]); s.code=require("fs").readFileSync(process.argv[2],"utf8"); require("fs").writeFileSync(process.argv[3], JSON.stringify(s));' "$spec" "$code" /tmp/claude-0/s/044065882602/scratchpad/audit/first-timer/verify/_spec.json
cd /tmp/claude-0/s/044065882602/scratchpad/audit && TZ=America/Toronto node gen.js @first-timer/verify/_spec.json "$@" ${REPO:+--repo $REPO}
