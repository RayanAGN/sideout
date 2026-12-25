import sys, itertools, json
# feas.py '<pairs json>' '<caps json per round>' maxPlay  -> a round-by-round assignment with max in a row, or None
def solve(pairs, caps, maxPlay=2, exact=False):
    pairs=[tuple(p) for p in pairs]; R=len(caps)
    teams=sorted({t for p in pairs for t in p})
    played={t:[] for t in teams}
    res=[]
    def ok(t,r):
        # would playing round r make more than maxPlay consecutive rounds
        n=1; k=r-1
        while k in played[t]: n+=1; k-=1
        return n<=maxPlay
    def rec(r, left):
        if not left: return True
        if r==R: return False
        rem=sum(caps[r:])
        if len(left)>rem: return False
        cand=[p for p in left if ok(p[0],r) and ok(p[1],r)]
        lo = max(0, len(left)-sum(caps[r+1:]))
        for k in range(min(caps[r],len(cand)//1), lo-1, -1):
            for combo in itertools.combinations(cand,k):
                ts=[t for p in combo for t in p]
                if len(set(ts))!=len(ts): continue
                for t in ts: played[t].append(r)
                res.append(combo)
                if rec(r+1,[p for p in left if p not in combo]): return True
                res.pop()
                for t in ts: played[t].remove(r)
        return False
    return res if rec(0,pairs) else None
if __name__=='__main__':
    pairs=json.loads(sys.argv[1]); caps=json.loads(sys.argv[2]); mp=int(sys.argv[3]) if len(sys.argv)>3 else 2
    r=solve(pairs,caps,mp)
    if r is None: print('INFEASIBLE')
    else:
        for i,c in enumerate(r): print(i+1, c)
