#!/usr/bin/env python3
# On-grid pool schedule search: every match gets a round; hard rules: one match per team per round, max 2 rounds in a row,
# at most C matches per round, a pool never plays more than floor((n-1)/2) at once (a free team of the pool, T21),
# and the category's free teams can referee (each covers 2 side-by-side courts that start together).
import sys, itertools
SEQ7=[(1,7),(3,5),(4,7),(1,6),(2,5),(4,6),(2,7),(3,6),(5,7),(2,4),(1,3),(5,6),(1,2),(3,4)]
SEQ8=[(1,7),(4,6),(8,2),(5,3),(1,6),(8,3),(4,7),(5,2),(8,6),(1,3),(5,7),(4,2),(5,6),(8,7),(4,3),(1,2)]
SEQ6=[(1,2),(6,3),(3,4),(2,5),(6,5),(1,4),(1,3),(6,2),(2,3),(4,5),(1,5),(4,6)]
def rr(n): return list(itertools.combinations(range(1,n+1),2))
def pairs(n, full):
    if full or n<=5: return rr(n)
    return {6:SEQ6,7:SEQ7,8:SEQ8}[n]
def solve(pools, C, R, maxrow=2, selfref=True):
    M=[]  # (pool, a, b)
    for pi,(n,full) in enumerate(pools):
        for a,b in pairs(n,full): M.append((pi,(pi,a),(pi,b)))
    N=sum(n for n,_ in pools)
    cap=[(n-1)//2 if selfref else n//2 for n,_ in pools]
    cnt=[0]*R; pc=[[0]*R for _ in pools]; plays={}
    assign=[None]*len(M)
    # order: most constrained first = by team degree; simple static order
    def ok(t,r):
        s=plays.setdefault(t,set())
        if r in s: return False
        # run length
        k=1; x=r-1
        while x in s: k+=1; x-=1
        x=r+1
        while x in s: k+=1; x+=1
        return k<=maxrow
    sys.setrecursionlimit(10000)
    nodes=[0]
    def rec(i):
        nodes[0]+=1
        if nodes[0]>3_000_000: return None
        if i==len(M): return True
        p,a,b=M[i]
        for r in range(R):
            if cnt[r]>=C or pc[p][r]>=cap[p]: continue
            m=cnt[r]+1
            if N-2*m < (m+1)//2: continue
            if not ok(a,r) or not ok(b,r): continue
            plays[a].add(r); plays[b].add(r); cnt[r]+=1; pc[p][r]+=1; assign[i]=r
            res=rec(i+1)
            if res: return True
            plays[a].discard(r); plays[b].discard(r); cnt[r]-=1; pc[p][r]-=1
            if res is None: return None
        return False
    res=rec(0)
    return res, M, assign, pc
if __name__=='__main__':
    # usage: solve.py C R n[f] n[f] ...   (f = full round robin)
    C=int(sys.argv[1]); R=int(sys.argv[2]); pools=[(int(x.rstrip('f')), x.endswith('f')) for x in sys.argv[3:]]
    res,M,assign,pc=solve(pools,C,R)
    print('pools',pools,'courts',C,'rounds',R,'->','FEASIBLE' if res else ('NO' if res is False else 'gave up'))
    if res:
        for r in range(R):
            print(' R%d: '%(r+1)+'  '.join('%s%d-%s%d'%('ABCDEFGH'[M[i][0]],M[i][1][1],'ABCDEFGH'[M[i][0]],M[i][2][1]) for i in range(len(M)) if assign[i]==r))
        print(' per pool per round:',pc)
