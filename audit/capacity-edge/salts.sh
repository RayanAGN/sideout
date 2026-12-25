#!/bin/bash
# salts.sh name 'spec without leading {' salts...   -> one line per salt: forecast end / real end
n=$1; body=$2; shift 2
for k in "$@"; do
  ./r.sh ${n}_s$k "{\"salt\":$k,$body" > /dev/null
  f=$(grep -E "^FORECAST \(" ${n}_s$k.txt | sed 's/.*Generate): //'); e=$(grep -E "^END" ${n}_s$k.txt); nr=$(grep -E "^NO REF" ${n}_s$k.txt)
  echo "$n salt=$k | forecast: $f | $e | $nr"
done
