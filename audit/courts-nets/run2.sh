#!/bin/bash
# usage: run2.sh <name> '<json spec without code/post>' [flags] -> like run.sh but lists every completed candidate (vector, measures)
name=$1; spec=$2; shift 2
D=/tmp/claude-0/s/044065882602/scratchpad/audit/courts-nets
mkdir -p $D/out
CODE='window.__c=[]; const g0=groupedOf; groupedOf=function(e,full,best){ const r=g0(e,full,best); window.__c.push({n:full.length,best:best&&best.sig,kept:r&&r.sig,full:full.map(f=>({v:f.v,m:f.m,sig:f.sig}))}); return r; };'
POST='const c=window.__c[window.__c.length-1]; if(!c){P("no candidates recorded");return;} P("CANDIDATES completed="+c.n+" (calls "+window.__c.length+")"); c.full.forEach(f=>P((f.sig===c.kept?"KEPT ":f.sig===c.best?"BEST ":"     ")+JSON.stringify(f.v)+" poolChg="+f.m.poolChg+" apart="+f.m.apart+" strays="+f.m.strays+" noRef="+f.m.noRef+" netChg="+f.m.netChg+" changes="+f.m.changes+" pref="+f.m.prefOver+" "+f.sig.slice(0,90)));'
full=$(node -e 'const s=JSON.parse(process.argv[1]); s.code=(s.code||"")+";"+process.argv[2]; s.post=process.argv[3]; console.log(JSON.stringify(s))' "$spec" "$CODE" "$POST")
cd $D
TZ=America/Toronto timeout 170 node gen2.js "$full" --repo /home/user/sideout "$@" > out/$name.txt 2>&1
cut -c1-${CUT:-420} out/$name.txt
