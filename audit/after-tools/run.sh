#!/bin/bash
# usage: run.sh <name> '<spec>' [flags]  -> writes out/<name>.txt and prints it
cd /tmp/claude-0/s/044065882602/scratchpad/audit/after-tools && mkdir -p out
n=$1; shift
echo "CMD: cd /tmp/claude-0/s/044065882602/scratchpad/audit/after-tools && TZ=America/Toronto node tool.js '$1' ${@:2}" > out/$n.txt
TZ=America/Toronto timeout 170 node tool.js "$@" >> out/$n.txt 2>&1
cat out/$n.txt
