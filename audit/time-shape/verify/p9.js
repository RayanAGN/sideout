// 18 pairs of SEQ_4G[9]; 6 rounds of 3 matches; no team 3 rounds in a row; which last rounds are possible?
const P=[[1,5],[6,8],[2,4],[3,6],[4,9],[5,8],[1,7],[2,8],[3,4],[1,9],[3,9],[4,7],[5,9],[2,5],[6,7],[1,6],[3,8],[2,7]];
// all triples of disjoint pairs
const tri=[];for(let a=0;a<18;a++)for(let b=a+1;b<18;b++)for(let c=b+1;c<18;c++){const s=new Set([...P[a],...P[b],...P[c]]);if(s.size===6)tri.push([a,b,c]);}
console.log('disjoint triples',tri.length);
let sols=0;const lastRounds={};const firstSol=[];
function ok(rounds){ // rounds: array of triples; check max 2 in a row for last 3 rounds
  const n=rounds.length;if(n<3)return true;
  const pl=r=>new Set(r.flatMap(i=>P[i]));
  const a=pl(rounds[n-1]),b=pl(rounds[n-2]),c=pl(rounds[n-3]);
  for(const t of a)if(b.has(t)&&c.has(t))return false;return true;}
function go(rounds,used){
  if(rounds.length===6){sols++;const k=rounds[5].map(i=>P[i].join('-')).sort().join(' ');lastRounds[k]=(lastRounds[k]||0)+1;if(firstSol.length<1)firstSol.push(rounds.map(r=>r.map(i=>P[i].join('-')).join(' ')).join(' | '));return;}
  for(const t of tri){if(t.some(i=>used.has(i)))continue; rounds.push(t);if(ok(rounds)){t.forEach(i=>used.add(i));go(rounds,used);t.forEach(i=>used.delete(i));}rounds.pop();}
}
go([],new Set());
console.log('solutions (ordered rounds):',sols);
console.log('distinct last rounds:',Object.keys(lastRounds).length);
Object.entries(lastRounds).sort((a,b)=>b[1]-a[1]).forEach(([k,v])=>console.log(k,v));
console.log(firstSol[0]);
// print solutions whose last round is Chris's (1-6, 3-8, 2-7)
let shown=0;
function go2(rounds,used){
  if(rounds.length===6){const k=rounds[5].map(i=>P[i].join('-')).sort().join(' ');if(k==='1-6 2-7 3-8'&&shown++<8)console.log('CHRIS-LAST:',rounds.map(r=>r.map(i=>P[i].join('-')).join(' ')).join(' | '));return;}
  for(const t of tri){if(t.some(i=>used.has(i)))continue; rounds.push(t);if(ok(rounds)){t.forEach(i=>used.add(i));go2(rounds,used);t.forEach(i=>used.delete(i));}rounds.pop();}
}
go2([],new Set());
