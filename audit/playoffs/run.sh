#!/bin/bash
# usage: run.sh name 'spec' [flags]
name=$1; spec=$2; shift 2
cd /tmp/claude-0/s/044065882602/scratchpad/audit
echo "$spec" > playoffs/$name.spec
TZ=America/Toronto timeout 170 node gen.js "$spec" "$@" > playoffs/$name.txt 2>&1
grep -v '^REF \|^TEAM ' playoffs/$name.txt | cut -c1-${W:-330}
