import sys, json, itertools
from feas import solve
# reversed time with the first reversed round forced = Chris's last round
def solve_forced(pairs, caps, last, maxPlay=2):
    pairs=[tuple(p) for p in pairs]; last=[tuple(p) for p in last]
    rest=[p for p in pairs if p not in last]
    R=len(caps)
    teams=sorted({t for p in pairs for t in p})
    played={t:[] for t in teams}
    for p in last:
        for t in p: played[t].append(0)
    res=[tuple(last)]
    def ok(t,r):
        n=1;k=r-1
        while k in played[t]: n+=1;k-=1
        return n<=maxPlay
    def rec(r,left):
        if not left: return True
        if r==R: return False
        if len(left)>sum(caps[r:]): return False
        cand=[p for p in left if ok(p[0],r) and ok(p[1],r)]
        lo=max(0,len(left)-sum(caps[r+1:]))
        for k in range(min(caps[r],len(cand)),lo-1,-1):
            for combo in itertools.combinations(cand,k):
                ts=[t for p in combo for t in p]
                if len(set(ts))!=len(ts): continue
                for t in ts: played[t].append(r)
                res.append(combo)
                if rec(r+1,[p for p in left if p not in combo]): return True
                res.pop()
                for t in ts: played[t].remove(r)
        return False
    return list(reversed(res)) if rec(1,rest) else None
if __name__=='__main__':
    pairs=json.loads(sys.argv[1]); caps=json.loads(sys.argv[2]); last=json.loads(sys.argv[3])
    r=solve_forced(pairs,list(reversed(caps)),last)
    print('INFEASIBLE' if r is None else '\n'.join(str(i+1)+' '+str(c) for i,c in enumerate(r)))
