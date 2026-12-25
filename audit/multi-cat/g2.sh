#!/bin/bash
# usage: g2.sh name 'json' [flags]  (adds the debug hook both.js)
name=$1; spec=$2; shift; shift
cd /tmp/claude-0/s/044065882602/scratchpad/audit
echo "$spec" > multi-cat/$name.spec
S=$(python3 multi-cat/mk.py "$spec" multi-cat/both.js)
TZ=America/Toronto timeout 170 node gen.js "$S" "$@" > multi-cat/$name.txt 2>&1
grep -v "^SETTINGS\|^FAIRNESS\|^PREF" multi-cat/$name.txt | cut -c1-330
