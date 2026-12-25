#!/bin/bash
# r.sh name 'spec' [flags]
n=$1; s=$2; shift 2
echo "$s" > /tmp/claude-0/s/044065882602/scratchpad/audit/capacity-edge/$n.spec
cd /tmp/claude-0/s/044065882602/scratchpad/audit && TZ=America/Toronto node capacity-edge/gen4.js "$s" "$@" > capacity-edge/$n.txt 2>&1
echo "=== $n $s"
grep -v '^SETTINGS' capacity-edge/$n.txt | cut -c1-900
