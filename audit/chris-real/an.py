#!/usr/bin/env python3
"""Analyse a bench --dump: pool orders in seed terms, referees (own pool / other pool / other cat), duties, waits."""
import sys, re, collections
f = sys.argv[1]; show = set(sys.argv[2:])
ms = []
import json
for l in open(f):
    if l.startswith('{"t"'):
        j = json.loads(l); tm = lambda s: int(s[-5:-3]) * 60 + int(s[-2:]) + (1440 * (int(s[1]) - 1) if s.startswith('d') else 0)
        ms.append(dict(cat='ABCDEFGH'.index(j['cat']), stage=j['stage'], lab=j['pool'] if j['stage'] == 'pool' else j['label'], s=tm(j['t']), e=tm(j['e']), court=j['c'], h=j['home'], a=j['away'], ref=j['ref'], id=''))
        continue
    p = [x.strip() for x in l.rstrip('\n').split(' | ')]
    if len(p) < 9 or not re.match(r'^\d+$', p[0]): continue
    a, b = p[3].split('-'); tm = lambda s: int(s[-5:-3]) * 60 + int(s[-2:]) + (1440 * (int(s[1]) - 1) if s.startswith('d') else 0)
    ms.append(dict(cat=int(p[0]), stage=p[1], lab=p[2], s=tm(a), e=tm(b), court=int(p[4].split()[-1]), h=p[5], a=p[6], ref=None if p[7] == 'NO REF' else p[7][4:], id=p[8]))
hm = lambda t: '%02d:%02d' % (t // 60 % 24, t % 60)
num = lambda n: int(re.search(r'(\d+)', n).group(1))
pools = collections.defaultdict(set); poolOf = {}
for m in ms:
    if m['stage'] == 'pool':
        for t in (m['h'], m['a']): pools[(m['cat'], m['lab'])].add(t); poolOf[t] = (m['cat'], m['lab'])
print('== pools')
for k in sorted(pools):
    ts = sorted(pools[k], key=num); rk = {t: i + 1 for i, t in enumerate(ts)}
    pm = sorted([m for m in ms if m['stage'] == 'pool' and (m['cat'], m['lab']) == k], key=lambda m: (m['s'], m['court']))
    rounds = collections.OrderedDict()
    for m in pm: rounds.setdefault(m['s'], []).append('%dv%d@%d' % (min(rk[m['h']], rk[m['a']]), max(rk[m['h']], rk[m['a']]), m['court']))
    print('cat %d pool %s n=%d matches=%d rounds=%d %s-%s courts=%s' % (k[0], k[1], len(ts), len(pm), len(rounds), hm(pm[0]['s']), hm(pm[-1]['e']), sorted(set(m['court'] for m in pm))))
    print('   ' + ' | '.join(hm(s) + ' ' + ','.join(v) for s, v in rounds.items()))
    # waits and in a row
    for t in ts:
        mine = [m for m in pm if t in (m['h'], m['a'])]
        gaps = [mine[i + 1]['s'] - mine[i]['e'] for i in range(len(mine) - 1)]
        run = mx = 1
        for g in gaps:
            run = run + 1 if g < 15 else 1; mx = max(mx, run)
        if 'teams' in show or (gaps and max(gaps) >= 180) or mx > 2: print('     %s plays %s maxgap=%s inrow=%d' % (t, ' '.join(hm(m['s']) + 'c%d' % m['court'] for m in mine), max(gaps) if gaps else 0, mx))
print('== referees of pool matches')
duty = collections.Counter(); dslots = collections.defaultdict(set); kinds = collections.Counter(); odd = []
busy = collections.defaultdict(list)
for m in ms:
    if m['stage'] != 'pool': continue
    for t in (m['h'], m['a']): busy[t].append((m['s'], m['e'], 'P', m['court']))
    if m['ref']: busy[m['ref']].append((m['s'], m['e'], 'R', m['court']))
for m in ms:
    if m['stage'] != 'pool': continue
    k = (m['cat'], m['lab'])
    if not m['ref']: kinds['none'] += 1; continue
    r = m['ref']; duty[r] += 1; dslots[r].add(m['s'])
    kind = 'own pool' if poolOf.get(r) == k else 'own cat' if poolOf.get(r, (None,))[0] == m['cat'] else 'other cat'
    kinds[kind] += 1
    if kind != 'own pool':
        free = [t for t in sorted(pools[k], key=num) if not any(s < m['e'] and e > m['s'] for s, e, _, _ in busy[t])]
        odd.append('%s c%d cat%d pool %s %s v %s ref=%s (%s)%s' % (hm(m['s']), m['court'], m['cat'], m['lab'], m['h'], m['a'], r, kind, '  OWN-POOL TEAMS FREE: ' + ', '.join(free) if free else ''))
print(dict(kinds))
if 'odd' in show:
    for o in odd: print('  ' + o)
print('  not own pool: %d, of which an own-pool team was idle: %d' % (len(odd), sum('FREE' in o for o in odd)))
print('== duties per category (matches refereed / distinct start times), pool phase')
for c in sorted(set(m['cat'] for m in ms)):
    ts = sorted([t for t in poolOf if poolOf[t][0] == c], key=num)
    d = [duty[t] for t in ts]; s = [len(dslots[t]) for t in ts]
    print(' cat %d matches min %d max %d | slots min %d max %d | %s' % (c, min(d), max(d), min(s), max(s), ' '.join('%d:%d/%d' % (num(t), duty[t], len(dslots[t])) for t in ts)))
    for t in ts:
        mine = sorted(busy[t]); pl = [x for x in mine if x[2] == 'P']; rf = [x for x in mine if x[2] == 'R']
        if not pl: continue
        early = [x for x in rf if x[1] <= pl[0][0]]; late = [x for x in rf if x[0] >= pl[-1][1]]
        if 'outside' in show and (early or late): print('    %s refs before first match: %s | after last: %s' % (t, [hm(x[0]) for x in early], [hm(x[0]) for x in late]))
print('== playoffs')
for m in sorted([m for m in ms if m['stage'] != 'pool'], key=lambda m: (m['cat'], m['s'], m['court'])):
    if 'po' in show: print('  cat %d %s %s %s-%s c%d ref=%s' % (m['cat'], m['stage'], m['lab'], hm(m['s']), hm(m['e']), m['court'], m['ref']))
for c in sorted(set(m['cat'] for m in ms)):
    pm = [m for m in ms if m['cat'] == c and m['stage'] == 'pool']; po = [m for m in ms if m['cat'] == c and m['stage'] != 'pool']
    if not po: continue
    pe = max(m['e'] for m in pm); fs = min(m['s'] for m in po)
    print(' cat %d pools end %s, first playoff %s (wait %d min), last ends %s, playoff courts %s, no ref %d' % (c, hm(pe), hm(fs), fs - pe, hm(max(m['e'] for m in po)), sorted(set(m['court'] for m in po)), sum(1 for m in po if not m['ref'])))
