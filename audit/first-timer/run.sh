#!/bin/bash
# usage: run.sh type n courts start end [extra flags]   (env GENDER, EXTRA='"ev":{...}' )
cd /tmp/claude-0/s/044065882602/scratchpad/audit
t=$1; n=$2; c=$3; s=$4; e=$5; shift 5
g=${GENDER:-Coed}
code='window.__dbg = ev => JSON.stringify((ev.report.alts||[]).map(a => ({ kind: a.kind, end: hm(a.m.end), noRef: a.m.noRef, changes: a.m.changes, strays: a.m.strays })))'
spec="{\"courts\":$c,\"start\":\"$s\",\"end\":\"$e\",\"cats\":[{\"gender\":\"$g\",\"type\":\"$t\",\"n\":$n${CATSET:+,\"set\":$CATSET}}]${EXTRA:+,$EXTRA},\"code\":\"$code\"}"
echo "### ${spec%%,\"code\"*}} $@"
TZ=America/Toronto timeout 170 node gen.js "$spec" "$@" | cut -c1-900
