#!/bin/bash
# usage: run.sh <name> '<spec>' [flags]
name=$1; spec=$2; shift 2
cd /tmp/claude-0/s/044065882602/scratchpad/audit
echo "$spec" > told-truth/$name.spec.json
TZ=America/Toronto timeout 170 node gen.js "$spec" "$@" > told-truth/$name.out 2>&1
cat told-truth/$name.out
