#!/bin/bash
# usage: summ.sh <courts> <n> <repo> '<ev json>' [flags]: one line per build
./run.sh $1 $2 $3 $PWD/dbg-last.js "$4" $5 > /tmp/claude-0/s/044065882602/scratchpad/diag/sc/last.out 2>&1
F=/tmp/claude-0/s/044065882602/scratchpad/diag/sc/last.out
OFF=$(grep -E "^    [0-9]{2}:[0-9]{2} " $F | awk '{print $1}' | grep -vc ":00$")
echo "$1c/$2t $(basename $3) ev=$4 $5 | $(grep '^FORECAST' $F | sed 's/FORECAST (status bar before Generate): //') | $(grep '^END' $F) | off-hour rows $OFF | $(grep '^NO REF' $F) | $(grep '^HARD' $F) | $(grep -o 'pools=\[[0-9,]*\]' $F | head -1) $(grep -o 'minMode=[a-z]*' $F | head -1)"
grep "^DEBUG\|^A:P" $F | sed 's/^DEBUG //' | cut -c1-150 | sed 's/^/      /'
