#!/bin/bash
# usage: run.sh type n courts start end [extra flags]
cd /tmp/claude-0/s/044065882602/scratchpad/audit
t=$1; n=$2; c=$3; s=$4; e=$5; shift 5
g=${GENDER:-Coed}
spec="{\"courts\":$c,\"start\":\"$s\",\"end\":\"$e\",\"cats\":[{\"gender\":\"$g\",\"type\":\"$t\",\"n\":$n}]}"
echo "### $spec $@"
TZ=America/Toronto timeout 170 node gen.js "$spec" "$@" | cut -c1-900
