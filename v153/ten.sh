#!/bin/bash
# The ten default tournaments, as they are and with « Allow 3 matches in a row » (rules.maxPlay 3): END, minutes after closing,
# third matches in a row (the judge's term), rows of the grid with a pool match that start off the hour, build time.
REPO=${1:-/home/user/sideout-rest}
GEN=/tmp/claude-0/s/044065882602/scratchpad/audit/gen.js
n=0
printf '%-3s %-34s | %-28s | %-28s\n' '#' 'courts / teams' 'box unchecked (maxPlay 2)' 'box checked (maxPlay 3)'
printf '%-3s %-34s | %-28s | %-28s\n' '' '' 'END   late thirds poolOff hard ms' 'END   late thirds poolOff hard ms'
while IFS= read -r spec; do
  n=$((n+1))
  row=""
  for mp in 2 3; do
    s=$(node -e 'const s=JSON.parse(process.argv[1]);s.ev=Object.assign({},s.ev,{rules:Object.assign({},(s.ev||{}).rules,{maxPlay:+process.argv[2]})});console.log(JSON.stringify(s))' "$spec" $mp)
    out=$(TZ=America/Toronto node $GEN "$s" --repo "$REPO")
    end=$(echo "$out" | sed -n 's/^END \([0-9:d ]*\) closing.*/\1/p' | tr -d ' ')
    late=$(echo "$out" | sed -n 's/.*AFTER CLOSING by \([0-9]*\) min.*/\1/p'); late=${late:-0}
    thirds=$(echo "$out" | sed -n 's/^REPORT.* v=\[\([^]]*\)\].*/\1/p' | cut -d, -f4)
    off=$(echo "$out" | grep -E '^ +[0-9d ]*[0-9]{2}:[0-9]{2} ' | grep -E ':P[A-Z]' | awk '{t=$1; if (t ~ /^d/) t=$2; split(t,a,":"); if (a[2]!="00") n++} END{print n+0}')
    hard=$(echo "$out" | sed -n 's/^HARD RULES BROKEN: \(.*\)/\1/p' | cut -c1-4)
    ms=$(echo "$out" | sed -n 's/.* build=\([0-9]*\)ms.*/\1/p')
    row="$row | $(printf '%-5s %-4s %-6s %-7s %-4s %-5s' "$end" "$late" "$thirds" "$off" "$hard" "$ms")"
  done
  label=$(node -e 'const s=JSON.parse(process.argv[1]);console.log(s.courts+" courts: "+s.cats.map(c=>c.gender[0]+c.n).join(" + "))' "$spec")
  printf '%-3s %-34s%s\n' "$n" "$label" "$row"
done < /tmp/claude-0/s/044065882602/scratchpad/tmp/specs.txt
