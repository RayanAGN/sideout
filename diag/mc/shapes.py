# scratch: the round shapes of a pool of 5 (free order) and of a pool of 4 kept strictly in an order, max 2 in a row, at most 2 matches
# of the pool per round; then the fewest rounds of a category made of k pools of 4 that referees itself (room = floor(8k/5), refRoom).
import itertools
def inrow(s, r):
    k=1; x=r
    while x-1 in s: x-=1; k+=1
    x=r
    while x+1 in s: x+=1; k+=1
    return k
def shapes(n, matches, R, capmax, strict=False, mp=2):
    out=set(); plays={t:set() for t in range(n)}; cnt=[0]*R; rs=[]
    def go(i):
        if i==len(matches): out.add(tuple(cnt)); return
        a,b=matches[i]
        lo = rs[-1] if (strict and rs) else 0
        for r in range(lo,R):
            if cnt[r]>=capmax or r in plays[a] or r in plays[b]: continue
            plays[a].add(r); plays[b].add(r)
            if inrow(plays[a],r)<=mp and inrow(plays[b],r)<=mp:
                cnt[r]+=1; rs.append(r); go(i+1); rs.pop(); cnt[r]-=1
            plays[a].discard(r); plays[b].discard(r)
    go(0); return sorted(out)
rr5=list(itertools.combinations(range(5),2))
print('pool of 5, free order, 5 rounds:', shapes(5,rr5,5,2))
print('pool of 5, free order, 6 rounds:', shapes(5,rr5,6,2))
C=[(0,3),(0,2),(1,3),(0,1),(2,3),(1,2)]   # Chris q>=2: 1-4 1-3 2-4 1-2 3-4 2-3
Q1=[(0,2),(1,3),(0,3),(1,2),(2,3),(0,1)]  # Chris q=1:  1-3 2-4 1-4 2-3 3-4 1-2
N=[(0,1),(2,3),(0,2),(1,3),(0,3),(1,2)]   # re-ordered: 1-2 3-4 1-3 2-4 1-4 2-3
def kcat(o,k,R):
    room=(8*k)//5; S=shapes(4,o,R,2,True)
    def go(i,acc):
        if i==k: return True
        return any(all(x+y<=room for x,y in zip(acc,s)) and go(i+1,tuple(x+y for x,y in zip(acc,s))) for s in S)
    return go(0,(0,)*R)
for name,o in (('Chris q>=2',C),('Chris q=1',Q1),('re-ordered N',N)):
    print(name,'| strict shapes in 4 rounds:',shapes(4,o,4,2,True),'| in 5 rounds:',len(shapes(4,o,5,2,True)), shapes(4,o,5,2,True)[:3],
          '| fewest rounds of a category of k pools:',{k:[R for R in (4,5,6) if kcat(o,k,R)][0] for k in (1,2,3,4,5,6)})
