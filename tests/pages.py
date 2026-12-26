"""The debt of the pages (js/*.js outside js/sched), counted so that it can only go down during the page cleanup.

    python3 tests/pages.py            compare with tests/pages-baseline.json (fails if a count went up)
    python3 tests/pages.py --update   record the current counts (after the debt went down)

Counted per file: lines over 140 characters, functions over 80 lines, and the raw reads of schedule settings that
js/sched/contract.js offers (advAll, consAll, 'Court ' + n): the pages should ask js/sched instead (CLAUDE.md, known debt 14).
"""
import json, pathlib, re, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
BASE = ROOT / 'tests' / 'pages-baseline.json'
DECL = re.compile(r'^(?:async )?function (\w+)|^const (\w+) = (?:async )?(?:\([^)]*\)|\w+) *=>')
RAW = re.compile(r"\.(?:advAll|consAll)\b(?! *=(?!=))|'Court ' *\+")   # writing the setting is no raw read

def count(path):
    lines = path.read_text(encoding='utf8').split('\n'); fns, start, name = [], None, ''
    for i, l in enumerate(lines):
        m = DECL.match(l)
        if m or (start is not None and re.match(r'[A-Za-z/]', l)):   # a function ends at the next top-level statement or comment
            if start is not None: fns.append((name, i - start))
            start, name = (i, m.group(1) or m.group(2)) if m else (None, '')
    if start is not None: fns.append((name, len(lines) - start))
    return {'long lines': sum(len(l) > 140 for l in lines), 'long functions': sorted(f'{n} ({k})' for n, k in fns if k > 80),
            'raw reads': sum(len(RAW.findall(l)) for l in lines)}

def main():
    now = {p.name: count(p) for p in sorted((ROOT / 'js').glob('*.js')) if not p.name.startswith('lang') and p.name != 'version.js'}
    if '--update' in sys.argv or not BASE.exists():
        BASE.write_text(json.dumps(now, indent=1) + '\n'); print('pages: counts recorded'); return 0
    base, worse = json.loads(BASE.read_text()), []
    for f, c in now.items():
        b = base.get(f, {'long lines': 0, 'long functions': [], 'raw reads': 0})
        for k in ('long lines', 'raw reads'):
            if c[k] > b[k]: worse.append(f'{f}: {k} {b[k]} -> {c[k]}')
        new = [x for x in c['long functions'] if x.split(' (')[0] not in {y.split(' (')[0] for y in b['long functions']}]
        if new: worse.append(f'{f}: new functions over 80 lines {new}')
    tot = lambda d, k: sum(len(v[k]) if isinstance(v[k], list) else v[k] for v in d.values())
    print('pages:', ', '.join(f'{k} {tot(base, k)} -> {tot(now, k)}' for k in ('long lines', 'long functions', 'raw reads')))
    for w in worse: print('WORSE:', w)
    return 1 if worse else 0

if __name__ == '__main__':
    sys.exit(main())
