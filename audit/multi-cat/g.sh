#!/bin/bash
# usage: g.sh name 'json' [flags]
name=$1; shift
cd /tmp/claude-0/s/044065882602/scratchpad/audit
TZ=America/Toronto timeout 170 node gen.js "$@" > multi-cat/$name.txt 2>&1
echo "$1" > multi-cat/$name.spec
cat multi-cat/$name.txt
