#!/usr/bin/env python3
# waits.py out/x.txt : per category, the longest idle wait of a team between two duties (play or referee), and teams with a
# match that starts 5-20 minutes after their previous one ended (the 15-minute rest)
import re, sys
f = sys.argv[1]; slot = 60; rows = []
for l in open(f):
    m = re.search(r'slot=(\d+)', l)
    if l.startswith('SETTINGS') and m: slot = int(m.group(1))
    if l.startswith('TEAM '):
        cat = l[5]; name = l[7:].split(':')[0]
        ev = re.findall(r'(?:d(\d) )?(\d\d):(\d\d)([PR])c(\d+)', l.split(': ', 1)[1])
        rows.append((cat, name, [((int(d or 1) - 1) * 1440 + int(h) * 60 + int(mi), k, int(c)) for d, h, mi, k, c in ev]))
worst = []; trick = []
for cat, name, ev in rows:
    ts = sorted(set(t for t, k, c in ev))
    plays = sorted(t for t, k, c in ev if k == 'P')
    for a, b in zip(ts, ts[1:]):
        if b - a < 1440 - 600: worst.append((b - a, cat, name, a, b))
    for a, b in zip(plays, plays[1:]):
        if slot < b - a <= slot + 20: trick.append((cat, name, a, b))
hm = lambda t: '%02d:%02d' % (t % 1440 // 60, t % 60)
worst.sort(reverse=True)
print('longest gaps between two starts of a team (min, includes the match itself):', [(g, c, n.split('·')[0].strip(), hm(a), hm(b)) for g, c, n, a, b in worst[:5]])
print('matches starting 1-20 min after the team\'s previous match ended:', len(trick), [(c, n.split('·')[0].strip(), hm(a), hm(b)) for c, n, a, b in trick[:6]])
