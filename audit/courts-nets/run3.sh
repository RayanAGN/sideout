#!/bin/bash
# like run2.sh, and says what inCourtOrder (men from court 1) did with the schedule kept
name=$1; spec=$2; shift 2
D=/tmp/claude-0/s/044065882602/scratchpad/audit/courts-nets
CODE='window.__i=[]; const i0=inCourtOrder, o0=objective; inCourtOrder=function(e,d,s,r,ms){ const seen=[]; objective=function(...a){const o=o0(...a); seen.push({v:o.v,apart:o.apart,strays:o.strays,pref:o.pref}); return o;}; let out; try{ out=i0(e,d,s,r,ms);} finally{objective=o0;} window.__i.push({moved:out!==ms, tried:seen.length>0, seen}); return out; };'
POST='const L=window.__i; P("inCourtOrder calls="+L.length+" tried="+L.filter(x=>x.tried).length+" moved="+L.filter(x=>x.moved).length); L.filter(x=>x.tried&&!x.moved).slice(-3).forEach(x=>P("  REFUSED was="+JSON.stringify(x.seen[0])+" now="+JSON.stringify(x.seen[1])));'
full=$(node -e 'const s=JSON.parse(process.argv[1]); s.code=(s.code||"")+";"+process.argv[2]; s.post=process.argv[3]; console.log(JSON.stringify(s))' "$spec" "$CODE" "$POST")
cd $D
TZ=America/Toronto timeout 170 node gen2.js "$full" --repo /home/user/sideout "$@" > out/$name.txt 2>&1
cut -c1-${CUT:-420} out/$name.txt
