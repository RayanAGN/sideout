#!/bin/bash
# run.sh <name> '<spec>' [flags]  -> out/<name>.txt (spec saved to out/<name>.json)
n="$1"; shift; s="$1"; shift
D=/tmp/claude-0/s/044065882602/scratchpad/audit
echo "$s" > "$D/time-shape/out/$n.json"
cd "$D" && TZ=America/Toronto timeout 170 node gen.js "$s" --teams "$@" > "$D/time-shape/out/$n.txt" 2>&1
cut -c1-330 "$D/time-shape/out/$n.txt"
