#!/bin/bash
# usage: gspec.sh '<spec json>' <repo> <dbg files comma> [flags]
A=/tmp/claude-0/s/044065882602/scratchpad/audit
SPEC=$1; R=$2; D=$3; shift 3
F=/tmp/claude-0/s/044065882602/scratchpad/diag/sc/gspec-$$.json
node -e 'const fs=require("fs");const spec=JSON.parse(process.argv[1]);const D=process.argv[2];if(D&&D!=="-")spec.code=(spec.code||"")+D.split(",").map(f=>fs.readFileSync(f,"utf8")).join("\n");fs.writeFileSync(process.argv[3],JSON.stringify(spec))' "$SPEC" "$D" $F
TZ=America/Toronto node $A/gen.js @$F --repo $R "$@" | grep -v '^FAIRNESS\|^PREF\|^SETTINGS'; rm -f $F
