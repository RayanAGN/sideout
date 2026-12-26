import sys
p=sys.argv[1]+'/js/sched/build.js'; s=open(p).read()
if 'DBG C' in s: sys.exit(0)
a="""    const rec = groupedOf(ev, full, bestOf(full));
"""
b="""    const rec = groupedOf(ev, full, bestOf(full));
    if (!lite) full.forEach(f => console.log('DBG C ' + JSON.stringify(f.v) + ' pc=' + f.m.poolChg + ' ap=' + f.m.apart + ' st=' + f.m.strays + ' net=' + f.m.netChg + ' nr=' + f.m.noRef + ' ' + (f === rec ? 'REC ' : '') + (f === bestOf(full) ? 'BEST ' : '') + f.sig.replace(/"pref":\\{[^}]*\\},?/, '').slice(0, 150)));
"""
assert a in s; s=s.replace(a,b,1); open(p,'w').write(s)
