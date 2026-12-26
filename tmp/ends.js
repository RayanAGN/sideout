const [a,b]=process.argv.slice(2).map(f=>JSON.parse(require('fs').readFileSync(f)).scenarios);const by=l=>Object.fromEntries((Array.isArray(l)?l:Object.values(l)).map(x=>[x.id,x]));const A=by(a),B=by(b);
if(process.argv[4])console.log(JSON.stringify(Object.values(B)[0]).slice(0,1500));
const E=x=>x.m&&(x.m.end??x.m.lateMin);let up=[],dn=[];for(const k in B){const x=A[k],y=B[k];if(!x||!x.m||!y.m)continue;const d=[(y.m.end-x.m.end),(y.m.late||0)-(x.m.late||0)];if(d[0]>0)up.push([k,d[0]]);if(d[0]<0)dn.push([k,d[0]])}
console.log('later',up.length,JSON.stringify(up.sort((p,q)=>q[1]-p[1]).slice(0,25)));console.log('earlier',dn.length,JSON.stringify(dn.sort((p,q)=>p[1]-q[1]).slice(0,25)));
