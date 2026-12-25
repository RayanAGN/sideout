#!/usr/bin/env python3
# One pool, given how many matches it plays in each round (quota): find the rounds of its matches.
# Rules: a team plays once per round, max 2 rounds in a row, Chris's last two matches (the big ones) in the pool's last round.
import sys
from solve import pairs
def one(n, full, quota, maxrow=2, lastTwo=True):
    M=pairs(n,full); R=len(quota); cnt=[0]*R; plays={t:set() for t in range(1,n+1)}; A=[None]*len(M)
    last=max(r for r in range(R) if quota[r])
    order=list(range(len(M)))
    if lastTwo and not full: order=order[-2:]+order[:-2]
    def ok(t,r):
        s=plays[t]
        if r in s: return False
        k=1; x=r-1
        while x in s: k+=1; x-=1
        x=r+1
        while x in s: k+=1; x+=1
        return k<=maxrow
    def rec(j):
        if j==len(order): return True
        i=order[j]; a,b=M[i]
        rs=[last] if (lastTwo and not full and i>=len(M)-2) else range(R)
        for r in rs:
            if cnt[r]>=quota[r] or not ok(a,r) or not ok(b,r): continue
            plays[a].add(r); plays[b].add(r); cnt[r]+=1; A[i]=r
            if rec(j+1): return True
            plays[a].discard(r); plays[b].discard(r); cnt[r]-=1
        return False
    if not rec(0): return None
    return [[M[i] for i in range(len(M)) if A[i]==r] for r in range(R)]
if __name__=='__main__':
    # usage: solve2.py n[f] q1,q2,...  [n q ...]
    args=sys.argv[1:]
    for k in range(0,len(args),2):
        n=int(args[k].rstrip('f')); full=args[k].endswith('f'); q=[int(x) for x in args[k+1].split(',')]
        s=one(n,full,q)
        print('pool of',n,'quota',q,'->','FEASIBLE' if s else 'NO')
        if s:
            for r,l in enumerate(s): print('  R%d: '%(r+1)+'  '.join('%d-%d'%p for p in l))
