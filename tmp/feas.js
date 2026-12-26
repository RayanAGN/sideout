const M='1-7 4-6 8-2 5-3 1-6 8-3 4-7 5-2 8-6 1-3 5-7 4-2 5-6 8-7 4-3 1-2'.split(' ').map(x=>x.split('-').map(Number));
function solve(order,R,room,tail,mp,cap){const plays=Array.from({length:9},()=>Array(R).fill(0)),cnt=Array(R).fill(0);let n=0;
 const run=(t,s)=>{let a=s,b=s;while(a>0&&plays[t][a-1])a--;while(b<R-1&&plays[t][b+1])b++;return b-a+1};
 const put=[];const go=i=>{if(i===order.length)return true;if(++n>cap)return false;const [k,h,a]=order[i];const T=k>=16-tail;
  const lo=T?R-1:0,hi=T?R-1:R-2;for(let s=lo;s<=hi;s++){if(cnt[s]>=room||plays[h][s]||plays[a][s])continue;plays[h][s]=plays[a][s]=1;cnt[s]++;if(run(h,s)<=mp&&run(a,s)<=mp){put[i]=s;if(go(i+1))return true}plays[h][s]=plays[a][s]=0;cnt[s]--}return false};
 const ok=go(0);return {ok,n,put:ok?order.map((o,i)=>[o[1]+'-'+o[2],put[i]]):0}}
const base=M.map(([h,a],k)=>[k,h,a]);
for(const tail of [3,1]){let r=solve(base,6,3,tail,2,2e7);console.log('tail',tail,'static',r.ok,r.n);
 const last=base.slice(16-tail),rest=base.slice(0,16-tail);r=solve(last.concat(rest),6,3,tail,2,2e7);console.log(' last first',r.ok,r.n);
 const need={};let ks=[];for(let j=0;j<30;j++){const sh=rest.map(x=>[Math.random(),x]).sort((a,b)=>a[0]-b[0]).map(x=>x[1]);const q=solve(last.concat(sh),6,3,tail,2,2000);ks.push(q.ok?q.n:'x')}console.log(' restarts',ks.join(' '))}
