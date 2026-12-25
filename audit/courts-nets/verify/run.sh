#!/bin/bash
# run.sh <name> '<spec json>' [code file ...] [-- gen.js flags]   (REPO=... to use a copy)
name=$1; spec=$2; shift 2
V=/tmp/claude-0/s/044065882602/scratchpad/audit/courts-nets/verify
codes=(); while [ $# -gt 0 ] && [ "$1" != "--" ]; do codes+=("$1"); shift; done; [ "$1" = "--" ] && shift
full=$(node -e 'const fs=require("fs");const s=JSON.parse(process.argv[1]); s.code=(s.code||"")+";"+process.argv.slice(2).map(f=>fs.readFileSync(f,"utf8")).join(";"); console.log(JSON.stringify(s))' "$spec" "${codes[@]}")
echo "$full" > $V/$name.spec.json
cd /tmp/claude-0/s/044065882602/scratchpad/audit
TZ=America/Toronto timeout 170 node gen.js @$V/$name.spec.json --repo ${REPO:-/home/user/sideout} "$@" 2>&1 | grep -v '^FAIRNESS' | sed -E 's/"d":\{"id":"[^}]*\}[^}]*\}[^}]*\}[^}]*(\}\]|\]),"plan[^}]*\}[^}]*\}?\]?,"planAuto":(true|false)\}/"d":…/g' > $V/$name.txt
cut -c1-${CUT:-600} $V/$name.txt
