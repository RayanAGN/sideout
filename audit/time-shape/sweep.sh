#!/bin/bash
# sweep.sh name spec : one line summary (end, pools end, start times of pool rows, noRef)
n="$1"; s="$2"
D=/tmp/claude-0/s/044065882602/scratchpad/audit
echo "$s" > "$D/time-shape/out/$n.json"
cd "$D" && TZ=America/Toronto timeout 170 node gen.js "$s" --teams > "$D/time-shape/out/$n.txt" 2>&1
f="$D/time-shape/out/$n.txt"
echo "== $n: $(grep -o 'slot=[0-9]*' $f | head -1) $(grep '^END' $f) | $(grep '^FORECAST' $f | sed 's/.*: //') | $(grep '^NO REF' $f) | $(grep -c '^HARD RULES BROKEN: none' $f) ok"
grep '^CAT' $f | sed -E 's/ fmt=.*pools=/ pools=/; s/ guarantee.*courts=/ courts=/'
echo "   times: $(awk '/^GRID/{g=1;next} /^(TEAM|HARD)/{g=0} g{print $1}' $f | tr '\n' ' ')"
