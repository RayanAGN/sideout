const A=ev.divs[0].id,B=ev.divs[1].id; window.netAllow=function(e){ if(netMode(e)!=='never')return null; const o={}; o[A]=new Set([3,4,5]); o[B]=new Set([0,1,2]); return o; };
