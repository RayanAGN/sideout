#!/bin/bash
# usage: run.sh <name> '<json spec>' [flags]  -> saves out/<name>.txt and prints it (cut)
name=$1; spec=$2; shift 2
mkdir -p /tmp/claude-0/s/044065882602/scratchpad/audit/courts-nets/out
cd /tmp/claude-0/s/044065882602/scratchpad/audit
echo "$spec" > courts-nets/out/$name.spec
TZ=America/Toronto timeout 170 node gen.js "$spec" "$@" > courts-nets/out/$name.txt 2>&1
cut -c1-${CUT:-420} courts-nets/out/$name.txt
