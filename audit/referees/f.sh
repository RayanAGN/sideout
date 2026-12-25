#!/bin/bash
# usage: f.sh '<spec>' [ana flags]   -- prints the filtered analysis
node /tmp/claude-0/s/044065882602/scratchpad/audit/referees/ana.js "$@" | grep -v '^PREF\|^FAIRNESS\|^FORECAST\|^PLAY-REF\|^REF RIGHT\|^POOL DUTY'
