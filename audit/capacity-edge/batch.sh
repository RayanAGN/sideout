#!/bin/bash
# batch.sh file  (lines: name<TAB>spec)
while IFS=$'\t' read -r n s; do
  [ -z "$n" ] && continue
  ./r.sh "$n" "$s" > /dev/null
  echo "## $n  $(grep -c . $n.txt) lines"
  grep -E '^(FORECAST|END|HARD|NO REF|CAT|ALTS|STRIP|THREW|PAGE)' $n.txt | cut -c1-330
done < "$1"
