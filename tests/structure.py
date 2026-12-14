#!/usr/bin/env python3
"""Structure check of the schedule generator (js/sched/).   python3 tests/structure.py [--deps]

Rayan, 14 Dec. 2026: « PAS DE SPAGHETTI CODE... les prochaines passes doivent être le plus facile possible ». The generator is one
folder, one file per responsibility, in layers: a file only uses what the files loaded BEFORE it declare (the app loads plain scripts
that share their top-level names, in the order of index.html). This check fails when:

  1. a js/sched file uses a top-level name declared in a file loaded after it (a lower layer, or the pages of the app), unless the call
     is in KNOWN_WRONG_WAY below with the pass that removes it;
  2. a line of js/sched is longer than 140 characters;
  3. a top-level function or constant of js/sched is used nowhere else in js/ or tests/;
  4. a js/sched file does not start with its header (what it is for, what it offers, what it uses, what it does not do);
  5. index.html does not load the js/sched files in the order of LAYERS, one after the other, or a file of the folder is missing
     from LAYERS (sw.js keeps no list: it caches each script the first time it is fetched);
  6. a top-level statement of js/sched declares more than one name, or a name is declared twice in js/;
  7. an entry of KNOWN_WRONG_WAY no longer happens (the list must stay true).

--deps prints, for every js/sched file, the files it uses and through which names (to see the layers at a glance).

It reads the scripts as text, with no JavaScript parser: comments, strings and regular expressions are blanked, then names are
matched. Inside a top-level statement, a name that the statement declares itself (a parameter, a local variable) counts as that
local one everywhere in the statement, never as the top-level name written the same way."""
import pathlib, re, subprocess, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
MAX_LINE = 140

# The layers, top to bottom: the order index.html loads them in. A file may use the files above it, never a file below.
LAYERS = [
    "contract",        # the data the generator reads and writes, one reader per organizer setting
    "pools-model",     # which pool matches exist
    "brackets-model",  # which playoff matches exist
    "calendar",        # when and where a match can be played
    "ledger",          # is this schedule valid (the hard rules)
    "referees",        # who referees a match
    "place-pools",     # where and when each pool match goes
    "place-playoffs",  # where and when each playoff match goes
    "objective",       # which of two schedules is better
    "build",           # how a schedule is made (candidates, the best one kept, trials that leave no trace)
    "edits",           # how an existing schedule is changed
    "report",          # what the organizer is told about a schedule
]

# Known wrong-way calls: (file, name used) -> the pass that removes it and why it is still there.
# Passes: 1 objective + referees, 2 playoffs, 3 hours + durations (calendar and ledger under every tool), 4 pools.
KNOWN_WRONG_WAY = {
    ("build.js", "relayPlan"): "pass 3: buildEvent finishes a build by redoing, with the after-generation tool of edits.js, each category "
                               "whose pools have longer matches; it goes when the placers place real durations",
    ("build.js", "relayApply"): "pass 3: same touch-up as relayPlan",
    ("edits.js", "doForfeit"): "pass 3: absentTeam records each forfeit through js/actions.js, which also notifies, closes the dialog and "
                               "redraws the page; it should return the forfeits and let the action record them",
}

HEADER_PARTS = ["For:", "Offers:", "Uses:", "Does not:"]
IDENT = r"[A-Za-z_$][A-Za-z0-9_$]*"
KEYWORDS = set("""break case catch class const continue debugger default delete do else export extends finally for function if import in
instanceof let new return super switch this throw try typeof var void while with yield async await of static get set true false null
undefined""".split())


def blank(src):
    """The script with every comment, string and regular expression replaced by spaces (same length, same line breaks); the code
    inside ${...} of a template literal is kept."""
    out = list(src)
    n = len(src)
    i = 0
    prev = ""          # last significant character or word before i, to tell a division from a regular expression
    stack = []         # '`' when inside a template literal, '{' for a ${ ... } expression inside one

    def wipe(a, b):
        for k in range(a, b):
            if out[k] != "\n":
                out[k] = " "

    while i < n:
        c = src[i]
        if stack and stack[-1] == "`":            # template text
            if c == "\\":
                wipe(i, min(n, i + 2)); i += 2; continue
            if c == "`":
                out[i] = " "; stack.pop(); i += 1; prev = "str"; continue
            if c == "$" and i + 1 < n and src[i + 1] == "{":
                out[i] = " "; out[i + 1] = "("; stack.append("{"); i += 2; prev = "("; continue
            wipe(i, i + 1); i += 1; continue
        if c == "/" and i + 1 < n and src[i + 1] == "/":
            j = src.find("\n", i); j = n if j < 0 else j
            wipe(i, j); i = j; continue
        if c == "/" and i + 1 < n and src[i + 1] == "*":
            j = src.find("*/", i + 2); j = n if j < 0 else j + 2
            wipe(i, j); i = j; continue
        if c in "'\"":
            j = i + 1
            while j < n and src[j] != c:
                j += 2 if src[j] == "\\" else 1
            wipe(i, min(n, j + 1)); i = j + 1; prev = "str"; continue
        if c == "`":
            out[i] = " "; stack.append("`"); i += 1; continue
        if c == "/":
            regex = prev in ("", "(", ",", "=", ":", "[", "!", "&", "|", "?", "{", "}", ";", "+", "-", "*", "%", "<", ">", "~", "^",
                             "return", "typeof", "case", "in", "of", "delete", "void", "throw", "new", "else", "do")
            if regex:
                j = i + 1; cls = False
                while j < n and (src[j] != "/" or cls) and src[j] != "\n":
                    if src[j] == "\\": j += 1
                    elif src[j] == "[": cls = True
                    elif src[j] == "]": cls = False
                    j += 1
                j += 1
                while j < n and src[j].isalpha(): j += 1
                wipe(i, j); i = j; prev = "str"; continue
            prev = "/"; i += 1; continue
        if stack and stack[-1] == "{" and c == "}":   # end of ${ ... }
            # a plain object brace inside ${} is counted below
            pass
        if c == "{" and stack:
            stack.append("{{"); prev = "{"; i += 1; continue
        if c == "}" and stack:
            top = stack.pop()
            if top == "{":
                out[i] = ")"; prev = ")"
            else:
                prev = "}"
            i += 1; continue
        m = re.compile(IDENT).match(src, i)
        if m:
            prev = m.group(0) if m.group(0) in KEYWORDS else "id"; i = m.end(); continue
        if c.isdigit():
            m = re.compile(r"[0-9][0-9a-zA-Z_.]*").match(src, i); prev = "num"; i = m.end(); continue
        if not c.isspace():
            prev = c
        i += 1
    return "".join(out)


def top_level(code):
    """Top-level declarations of a blanked script: list of (name, start offset of the statement, kind). A statement that declares
    several names gives one entry per name, all with the same start."""
    out = []
    depth = 0
    i = 0
    n = len(code)
    tok = re.compile(r"\s*(async\s+function\*?|function\*?|class|const|let|var)\s+")
    name = re.compile(IDENT)
    at_start = True      # at depth 0, at the start of a statement
    while i < n:
        c = code[i]
        if depth == 0 and at_start:
            m = tok.match(code, i)
            if m and (i == 0 or not (code[i - 1].isalnum() or code[i - 1] in "_$.")):
                kind = m.group(1).split()[0] if not m.group(1).startswith("async") else "function"
                start = m.start() + len(m.group(0)) - len(m.group(0).lstrip())
                j = m.end()
                if kind in ("function", "class") or m.group(1).startswith("function"):
                    mm = name.match(code, j)
                    if mm:
                        out.append((mm.group(0), start, "function" if kind != "class" else "class"))
                    i = j; at_start = False; continue
                # const / let / var: one or several declarators at depth 0
                d = 0
                expect = True
                while j < n:
                    ch = code[j]
                    if expect and d == 0:
                        mm = name.match(code, j)
                        if mm:
                            out.append((mm.group(0), start, kind)); j = mm.end(); expect = False; continue
                        if ch in "[{":      # destructuring: every name in the pattern
                            close = {"[": "]", "{": "}"}[ch]; k = j; dd = 0
                            while k < n:
                                if code[k] in "[{": dd += 1
                                elif code[k] in "]}":
                                    dd -= 1
                                    if dd == 0: break
                                k += 1
                            for mm in name.finditer(code, j, k):
                                out.append((mm.group(0), start, kind))
                            j = k + 1; expect = False; continue
                    if ch in "([{": d += 1
                    elif ch in ")]}": d -= 1
                    elif ch == "," and d == 0: expect = True
                    elif ch == ";" and d == 0: break
                    j += 1
                i = j; continue
        if c in "([{": depth += 1
        elif c in ")]}": depth -= 1
        if depth == 0 and c in ";}":
            at_start = True
        elif not c.isspace():
            at_start = False
        i += 1
    return out


def uses(code):
    """Every name used in a blanked script: list of (name, offset). Property names after a dot and the keys of an object literal
    (name: value) are not uses."""
    out = []
    for m in re.finditer(IDENT, code):
        w = m.group(0)
        if w in KEYWORDS:
            continue
        a, b = m.start(), m.end()
        k = a - 1
        while k >= 0 and code[k] in " \t":
            k -= 1
        if k >= 0 and code[k] == "." and not (k >= 2 and code[k - 2:k + 1] == "..."):
            continue                                  # x.name, x?.name
        if code[b:b + 1] == ":" and code[b:b + 2] != "::":
            continue                                  # { name: value }; a ternary is written « a ? name : b » by the formatter
        out.append((w, a))
    return out


def local_names(code):
    """The names a piece of blanked code declares itself: local variables (const, let, var, also in a for head and by destructuring),
    the parameters of its functions and arrows, the variable of a catch. Inside the statement that declares them, they hide a
    top-level name written the same way."""
    out = set()
    name = re.compile(IDENT)

    def params(a, b):                                   # the names of a parameter list or a destructuring pattern
        for m in name.finditer(code, a, b):
            k = m.start() - 1
            while k >= a and code[k].isspace():
                k -= 1
            if (k < a or code[k] in "(,{[." or code[k] == ":") and m.group(0) not in KEYWORDS:
                out.add(m.group(0))

    def match_back(k):                                  # the "(" that closes at k
        d = 0
        while k >= 0:
            if code[k] in ")]}": d += 1
            elif code[k] in "([{":
                d -= 1
                if d == 0: return k
            k -= 1
        return 0

    def match_fwd(k):                                   # the ")" that opens at k
        d = 0
        while k < len(code):
            if code[k] in "([{": d += 1
            elif code[k] in ")]}":
                d -= 1
                if d == 0: return k
            k += 1
        return len(code) - 1

    for m in re.finditer(r"\b(const|let|var)\s+", code):
        j = m.end(); d = 0; expect = True
        while j < len(code):
            ch = code[j]
            if expect and d == 0:
                mm = name.match(code, j)
                if mm:
                    if mm.group(0) not in KEYWORDS: out.add(mm.group(0))
                    j = mm.end(); expect = False; continue
                if ch in "[{":
                    k = match_fwd(j); params(j + 1, k); j = k + 1; expect = False; continue
            if ch in "([{": d += 1
            elif ch in ")]}":
                d -= 1
                if d < 0: break
            elif ch == "," and d == 0: expect = True
            elif ch == ";" and d == 0: break
            j += 1
    for m in re.finditer(r"\bfunction\b\s*\*?\s*(%s)?\s*\(" % IDENT, code):
        params(m.end(), match_fwd(m.end() - 1))
    for m in re.finditer(r"\bcatch\s*\(", code):
        params(m.end(), match_fwd(m.end() - 1))
    for m in re.finditer(r"=>", code):
        k = m.start() - 1
        while k >= 0 and code[k].isspace():
            k -= 1
        if k >= 0 and code[k] == ")":
            a = match_back(k); params(a + 1, k)
        else:
            e = k + 1
            while k >= 0 and (code[k].isalnum() or code[k] in "_$"):
                k -= 1
            if code[k + 1:e] and code[k + 1:e] not in KEYWORDS: out.add(code[k + 1:e])
    return out


class Script:
    def __init__(self, rel):
        self.rel = rel
        self.src = (ROOT / rel).read_text(encoding="utf-8")
        self.code = blank(self.src)
        self.decl = top_level(self.code)
        self.names = {}
        for nm, start, kind in self.decl:
            self.names.setdefault(nm, start)
        starts = sorted({s for _, s, _ in self.decl})
        self.blocks = []                              # (start, end, names declared)
        for k, s in enumerate(starts):
            e = starts[k + 1] if k + 1 < len(starts) else len(self.code)
            self.blocks.append((s, e, [nm for nm, st, _ in self.decl if st == s]))
        # the uses of top-level names: a name that the statement declares itself (parameter, local variable) is that local one
        self.locals = {s: local_names(self.code[s:e]) - set(nms) for s, e, nms in self.blocks}
        self.uses = [(w, off) for w, off in uses(self.code) if w not in self.locals.get(self.block_start(off), ())]

    def block_start(self, off):
        for s, e, nms in self.blocks:
            if s <= off < e:
                return s
        return -1

    def owner(self, off):
        """The top-level statement (its first name) that holds this offset."""
        for s, e, nms in self.blocks:
            if s <= off < e:
                return nms[0]
        return "(top of the file)"

    def line(self, off):
        return self.src.count("\n", 0, off) + 1


def script_order():
    html = (ROOT / "index.html").read_text(encoding="utf-8")
    return re.findall(r'<script src="(js/[a-z\-/]+\.js)\?v=[^"]+"></script>', html)


def tracked_tests():
    try:
        l = subprocess.run(["git", "ls-files", "tests", "tools"], cwd=ROOT, capture_output=True, text=True, check=True).stdout.split()
        return [x for x in l if re.search(r"\.(py|js|sh)$", x)]
    except Exception:
        return [str(p.relative_to(ROOT)) for d in ("tests", "tools") for p in (ROOT / d).glob("*") if p.suffix in (".py", ".js", ".sh")]


def main():
    errors = []
    order = script_order()
    sched = ["js/sched/%s.js" % x for x in LAYERS]
    on_disk = sorted(str(p.relative_to(ROOT)) for p in (ROOT / "js" / "sched").glob("*.js"))

    # 5. the folder, LAYERS, index.html and sw.js agree
    if sorted(sched) != on_disk:
        errors.append("js/sched holds %s but LAYERS names %s" % (on_disk, sorted(sched)))
    in_html = [x for x in order if x.startswith("js/sched/")]
    if in_html != sched:
        errors.append("index.html loads the js/sched files as %s, the layers are %s" % (in_html, sched))
    else:
        k = order.index(sched[0])
        if order[k:k + len(sched)] != sched:
            errors.append("index.html must load the js/sched files one after the other")
    # sw.js keeps no list of scripts (it caches each file of the app the first time it is fetched): it must stay that way, or the
    # list would have to follow the layers too
    if re.search(r"js/[a-z\-/]+\.js", (ROOT / "sw.js").read_text(encoding="utf-8")):
        errors.append("sw.js names script files: it must list every script of index.html, in the same order (extend this check)")
    missing = [x for x in order if not (ROOT / x).is_file()]
    if missing:
        errors.append("index.html loads files that do not exist: %s" % missing)
        print("\n".join(errors)); return 1

    scripts = {rel: Script(rel) for rel in order}
    pos = {rel: i for i, rel in enumerate(order)}
    where = {}                                         # name -> file that declares it
    for rel in order:
        for nm in scripts[rel].names:
            if nm in where and where[nm] != rel:
                errors.append("%s is declared at the top level of both %s and %s" % (nm, where[nm], rel))
            where.setdefault(nm, rel)

    # 6. one name per top-level statement in js/sched (so that every name is found at the start of a line)
    for rel in sched:
        sc = scripts[rel]
        for s, e, nms in sc.blocks:
            if len(nms) > 1:
                errors.append("%s:%d declares several names in one statement (%s): one declaration each" % (rel, sc.line(s), ", ".join(nms)))

    # 1. layers
    seen_known = set()
    deps = {rel: {} for rel in sched}
    for rel in sched:
        sc = scripts[rel]
        short = rel.split("/")[-1]
        reported = set()
        for nm, off in sc.uses:
            src = where.get(nm)
            if not src or src == rel:
                continue
            deps[rel].setdefault(src, set()).add(nm)
            if pos[src] > pos[rel]:
                if (short, nm) in KNOWN_WRONG_WAY:
                    seen_known.add((short, nm)); continue
                key = (sc.owner(off), nm)
                if key in reported:
                    continue
                reported.add(key)
                errors.append("%s:%d %s uses %s, declared in %s, which is loaded after it (a lower layer): move the helper up or pass "
                              "it in" % (rel, sc.line(off), key[0], nm, src))
    # 7. the list of known wrong-way calls stays true
    for key, why in KNOWN_WRONG_WAY.items():
        if key not in seen_known:
            errors.append("KNOWN_WRONG_WAY lists %s -> %s, which no longer happens: remove the entry" % key)

    # 2. line length, 4. header
    for rel in sched:
        sc = scripts[rel]
        for i, l in enumerate(sc.src.split("\n")):
            if len(l) > MAX_LINE:
                errors.append("%s:%d is %d characters long (at most %d)" % (rel, i + 1, len(l), MAX_LINE))
        m = re.match(r"/\* Sideout · %s\n(.*?)\*/" % re.escape(rel), sc.src, re.S)
        if not m:
            errors.append("%s does not start with its header « /* Sideout · %s »" % (rel, rel))
        else:
            for part in HEADER_PARTS:
                if not re.search(r"^\s*%s" % re.escape(part), m.group(1), re.M):
                    errors.append("the header of %s has no « %s » part" % (rel, part))

    # 3. nothing unused: every top-level name of js/sched is used somewhere else than in its own declaration
    others = {}
    for rel in tracked_tests() + ["index.html"]:
        p = ROOT / rel
        if p.is_file() and rel != "tests/structure.py":
            others[rel] = set(re.findall(IDENT, p.read_text(encoding="utf-8")))
    for rel in sched:
        sc = scripts[rel]
        for s, e, nms in sc.blocks:
            for nm in nms:
                used = any(w == nm and not (s <= off < e) for w, off in sc.uses)
                used = used or any(w == nm for r2 in order if r2 != rel for w, _ in scripts[r2].uses)
                used = used or any(nm in words for words in others.values())
                if not used:
                    errors.append("%s:%d %s is used nowhere in js/ or tests/: remove it (no dead code)" % (rel, sc.line(s), nm))

    if "--deps" in sys.argv:
        for rel in sched:
            print(rel)
            for src in sorted(deps[rel], key=lambda x: pos[x]):
                mark = "  !! " if pos[src] > pos[rel] else "     "
                print("%s%-26s %s" % (mark, src, ", ".join(sorted(deps[rel][src]))))
    if errors:
        print("\n".join(errors))
        print("\nstructure: %d problem(s)" % len(errors))
        return 1
    n = sum(len(scripts[r].src.split("\n")) for r in sched)
    print("structure: %d files in js/sched, %d lines, layers respected (%d known wrong-way calls), no line over %d, nothing unused"
          % (len(sched), n, len(KNOWN_WRONG_WAY), MAX_LINE))
    return 0


if __name__ == "__main__":
    sys.exit(main())
