#!/bin/bash
# run.sh <repo copy name> <spec json> [extra gen args]: builds with window.__fill = true set through the spec's code
A=/tmp/claude-0/s/044065882602/scratchpad/audit
repo=$1; spec=$2; shift 2
cd $A && TZ=America/Toronto node -e '
const s=JSON.parse(process.argv[1]); s.code="window.__fill=true;"+(s.code||""); process.stdout.write(JSON.stringify(s));' "$spec" > /tmp/claude-0/s/044065882602/scratchpad/audit/playoffs/verify/_spec.json
TZ=America/Toronto node gen.js @playoffs/verify/_spec.json --repo $A/playoffs/verify/$repo "$@"
