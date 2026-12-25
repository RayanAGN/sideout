#!/bin/bash
# runs gen.js with a debug snippet over a list of specs (one json per line on stdin) and prints the lines matching $2
snip="$1"; pat="$2"; repo="${3:-/home/user/sideout-work}"
while IFS= read -r line; do
  [ -z "$line" ] && continue
  node -e "const s=JSON.parse(process.argv[1]);s.code=require('fs').readFileSync(process.argv[2],'utf8');console.log(JSON.stringify(s))" "$line" "$snip" > /tmp/sw.json
  out=$(TZ=America/Toronto node gen.js @/tmp/sw.json --repo "$repo" 2>&1)
  echo "== $line"; echo "$out" | grep -E "^END|$pat" | head -12
done
