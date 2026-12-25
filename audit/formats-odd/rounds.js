// Is there a partition of the pairs into R rounds of at most K disjoint matches, each team never in more than MAXROW consecutive rounds?
const pairs = JSON.parse(process.argv[2]), R = +process.argv[3], K = +process.argv[4], MAXROW = +(process.argv[5] || 2);
const rounds = Array.from({ length: R }, () => []);
const plays = {}; // team -> Set of rounds
const okRow = (t, r) => { const A = plays[t] || new Set(); let n = 1; for (let k = r - 1; A.has(k); k--) n++; for (let k = r + 1; A.has(k); k++) n++; return n <= MAXROW; };
let found = null, nodes = 0;
function go(i) {
  if (found || nodes++ > 5e7) return;
  if (i === pairs.length) { found = rounds.map(r => r.map(p => p.join('-')).join(' ')); return; }
  const [a, b] = pairs[i];
  for (let r = 0; r < R; r++) {
    if (rounds[r].length >= K) continue;
    if ((plays[a] && plays[a].has(r)) || (plays[b] && plays[b].has(r))) continue;
    if (!okRow(a, r) || !okRow(b, r)) continue;
    rounds[r].push([a, b]); (plays[a] = plays[a] || new Set()).add(r); (plays[b] = plays[b] || new Set()).add(r);
    go(i + 1);
    if (found) return;
    rounds[r].pop(); plays[a].delete(r); plays[b].delete(r);
    
  }
}
const FIX = JSON.parse(process.argv[6] || "[]"); FIX.forEach(([a,b]) => { const i = pairs.findIndex(p => (p[0]===a&&p[1]===b)||(p[0]===b&&p[1]===a)); pairs.splice(i,1); rounds[R-1].push([a,b]); (plays[a] = plays[a] || new Set()).add(R-1); (plays[b] = plays[b] || new Set()).add(R-1); });
go(0);
console.log(found ? 'FOUND\n' + found.map((r, i) => 'round ' + (i + 1) + ': ' + r).join('\n') : 'none (nodes ' + nodes + ')');
