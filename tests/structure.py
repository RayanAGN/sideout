#!/usr/bin/env python3
"""Structure check of the schedule generator (js/sched/).   python3 tests/structure.py [--deps] [--base <commit>]

Rayan, 14 Dec. 2026: « PAS DE SPAGHETTI CODE... les prochaines passes doivent être le plus facile possible ». The generator is one
folder, one file per responsibility, in layers: a file only uses what the files loaded BEFORE it declare (the app loads plain scripts
that share their top-level names, in the order of index.html). This check fails when:

  1. a js/sched file uses a top-level name declared in a file loaded after it (a lower layer, or the pages of the app), unless that
     very call (the file, the function that makes it, the name used) is in KNOWN_WRONG_WAY below with the pass that removes it; or a
     local variable of js/sched is named like a top-level name of a lower layer of js/sched (it would hide such a call from this
     check);
  2. a line of js/sched is longer than 140 characters;
  3. a top-level function or constant of js/sched is dead: nothing outside js/sched (the pages, tests/, tools/) uses it, directly or
     through other functions of js/sched;
  4. a js/sched file does not start with its header (what it is for, what it offers, what it uses, what it does not do), or the
     header is not true, both ways. « Offers » names every top-level name another file of js/ uses, and names nothing that the file
     does not declare or that no other file (js/, tests/, tools/) uses. « Uses » names every file it takes a name from, and names no
     file it takes nothing from; a name given in brackets after a file (« ledger.js (inRow, overHours) ») is declared in that file
     and used by this one. A header may add « Inside »: the names worth knowing that the file keeps to itself; each must be in the
     code. In these parts a word counts as a name when it is written like one (camelCase,
     CAPITALS, a digit or an underscore in it) or is a top-level name of the file concerned, so plain words can be used around the
     names;
  5. index.html does not load the js/sched files in the order of LAYERS, one after the other, or a file of the folder is missing
     from LAYERS (sw.js keeps no list: it caches each script the first time it is fetched);
  6. a top-level statement of js/sched declares more than one name, or a name is declared twice in js/;
  7. an entry of KNOWN_WRONG_WAY no longer happens (the list must stay true);
  8. a top-level function of js/sched is longer than MAX_FUNC lines, unless it is in KNOWN_LONG below with the pass that splits it
     and its length today: the function may not grow, and the number follows it down (that list must stay true too: an entry leaves
     when its function is short);
  9. a comment of js/sched points to the working notes of the clean-up (they are deleted before the merge), by a file name or by the
     code of a finding, a requirement or a decision (F14, R62, L2): a comment says the reason in words, and who asked;
 10. KNOWN_WRONG_WAY or KNOWN_LONG has an entry that the same list did not have in the commit the work started from, or lets a long
     function be longer than it was there: the two lists only get shorter. That commit is --base (or the variable CHECK_BASE,
     which GitHub sets to the commit before the push), else where the branch left origin/main, else the commit before this one.
     When that commit has no such list (before this check existed), nothing is compared and the check says so.

--deps prints, for every js/sched file, the files it uses and through which names (to see the layers at a glance).

It reads the scripts as text, with no JavaScript parser: comments, strings and regular expressions are blanked, then names are
matched. Inside a top-level statement, a name that the statement declares itself (a parameter, a local variable) counts as that
local one everywhere in the statement, never as the top-level name written the same way. What this cannot see:
  - a wrong-way call to a function of the PAGES when the same top-level statement also has a local variable of that name (the pages
    have many short names: go, cap, load, pick...; between the layers of js/sched the check of local names closes this);
  - a name reached through a string (window['x'], eval);
  - a dead function whose name is also a word used in tests/ or tools/ for something else (the tests are read as words, comments
    removed, because the Python tests hold JavaScript in strings);
  - code at the top level of a js/sched file that is not a declaration: it counts as part of the declaration before it."""
import ast, io, os, pathlib, re, subprocess, sys, tokenize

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

# Known wrong-way calls: (file, the top-level function that makes the call, name used) -> the pass that removes it and why it is still
# there. Another function of the same file that starts using the same name fails the check: an entry excuses one call, not a file.
# Passes: 1 objective + referees, 2 playoffs, 3 hours + durations (calendar and ledger under every tool), 4 pools.
KNOWN_WRONG_WAY = {
    ("build.js", "buildEvent", "relayPlan"): "pass 3: buildEvent finishes a build by redoing, with the after-generation tool of edits.js, "
                                             "each category whose pools have longer matches; it goes when the placers place real durations",
    ("build.js", "buildEvent", "relayApply"): "pass 3: same touch-up as relayPlan",
    ("edits.js", "absentTeam", "doForfeit"): "pass 3: absentTeam records each forfeit through js/actions.js, which also notifies, closes the "
                                             "dialog and redraws the page; it should return the forfeits and let the action record them",
}

# Rule 3 of the organisation (« pas de fonction géante avec dix fonctions cachées dedans »): the top-level functions longer than MAX_FUNC
# lines, each with how long it is today and the pass that splits it. A new long function fails the check, and so does a listed one
# that grows; when one gets shorter its number is lowered with it, and the entry leaves when the function is short.
MAX_FUNC = 80
KNOWN_LONG = {
    "packTape": (495, "pass 4 (pools): the column placer, with its steps 1 and 2 and the referees inline; one pool placer is left by that pass"),
    "packPools": (185, "pass 4 (pools): the court-per-pool placer, with its own referee draw (pass 1 moves the draw to referees.js)"),
    "tapeOptions": (163, "pass 4 (pools): the list of column layouts worth trying"),
    "polish": (93, "pass 4 (pools): swaps of pool matches to shorten the long breaks"),
    "placeBracket": (246, "pass 2 (playoffs): one bracket placed round by round, two ways, with its own ranking of the tries"),
    "placePlayoffs": (107, "pass 2 (playoffs): the order of the categories and the courts each one takes"),
    "schedScore": (97, "pass 1 (objective): the score that decides; the vector of objective() replaces it"),
    "placeFree": (103, "pass 3 (hours and durations): the placer of the after-generation tools, to be put on the calendar and the ledger"),
    "adjustPlan": (84, "pass 3 (hours and durations): what stays and what is placed again once the tournament has started"),
    "absentTeam": (167, "pass 3 (hours and durations): the replacement of an absent team, the forfeits and the bracket redrawn, in one function"),
}

# What only the working notes of the clean-up use (sched-clean-notes/, deleted before the merge): their file names, and the codes they
# give to a finding, a requirement or a decision (one capital letter and a number: F14, R62, L2), alone or after such a word.
NOTES = re.compile(r"sched-clean-notes|found-in-pass0|\b(?:map|spec|decisions|audit-findings|step\d-\w+)\.(?:md|txt)|\b(?:map|spec) ?§"
                   r"|\b(?:finding|requirement|decision)s? [A-Z]?\d+\b|\b[A-Z]\d{1,3}\b")
# ...except a code that is a name of the file's own code (a local variable such as T1), or a round of a bracket (R16, the label 'R16-3')
ROUND_LABEL = re.compile(r"R(?:8|16|32|64|128)$")

HEADER_PARTS = ["For:", "Offers:", "Uses:", "Does not:"]
HEADER_MORE = ["Inside:"]            # optional: the names worth knowing that the file keeps to itself
IDENT = r"[A-Za-z_$][A-Za-z0-9_$]*"
KEYWORDS = set("""break case catch class const continue debugger default delete do else export extends finally for function if import in
instanceof let new return super switch this throw try typeof var void while with yield async await of static get set true false null
undefined""".split())


def blank(src, comments_only=False):
    """The script with every comment, string and regular expression replaced by spaces (same length, same line breaks); the code
    inside ${...} of a template literal is kept. comments_only: strings and regular expressions are kept as they are."""
    out = list(src)
    n = len(src)
    i = 0
    prev = ""          # last significant character or word before i, to tell a division from a regular expression
    stack = []         # '`' when inside a template literal, '{' for a ${ ... } expression inside one

    def wipe(a, b, comment=False):
        if comments_only and not comment:
            return
        for k in range(a, b):
            if out[k] != "\n":
                out[k] = " "

    def put(k, ch):                                   # a mark left in place of a template delimiter
        if not comments_only:
            out[k] = ch

    while i < n:
        c = src[i]
        if stack and stack[-1] == "`":            # template text
            if c == "\\":
                wipe(i, min(n, i + 2)); i += 2; continue
            if c == "`":
                put(i, " "); stack.pop(); i += 1; prev = "str"; continue
            if c == "$" and i + 1 < n and src[i + 1] == "{":
                put(i, " "); put(i + 1, "("); stack.append("{"); i += 2; prev = "("; continue
            wipe(i, i + 1); i += 1; continue
        if c == "/" and i + 1 < n and src[i + 1] == "/":
            j = src.find("\n", i); j = n if j < 0 else j
            wipe(i, j, True); i = j; continue
        if c == "/" and i + 1 < n and src[i + 1] == "*":
            j = src.find("*/", i + 2); j = n if j < 0 else j + 2
            wipe(i, j, True); i = j; continue
        if c in "'\"":
            j = i + 1
            while j < n and src[j] != c:
                j += 2 if src[j] == "\\" else 1
            wipe(i, min(n, j + 1)); i = j + 1; prev = "str"; continue
        if c == "`":
            put(i, " "); stack.append("`"); i += 1; continue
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
                put(i, ")"); prev = ")"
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
            if not re.search(r"\b(?:window|globalThis|self)\s*\??$", code[max(0, k - 14):k]):
                continue                              # x.name, x?.name: a property; window.name is the top-level name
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


def words_of(rel):
    """The names written in a file of tests/ or tools/ (or index.html), its comments left out: a function of js/sched that a test
    only mentions in a comment is not used by that test."""
    text = (ROOT / rel).read_text(encoding="utf-8")
    if rel.endswith(".js"):
        text = blank(text, comments_only=True)
    elif rel.endswith(".py"):
        try:
            toks = [t for t in tokenize.generate_tokens(io.StringIO(text).readline) if t.type != tokenize.COMMENT]
            text = " ".join(t.string for t in toks)
        except (tokenize.TokenError, IndentationError):
            pass
    elif rel.endswith(".sh"):
        text = re.sub(r"(?m)(^|\s)#.*$", " ", text)
    return set(re.findall(IDENT, text))


def header_parts(text):
    """The header cut into its parts: {"For:": text, "Offers:": text, ...}. A part runs to the next one; the last one stops at the
    first line that is not written under it (a note such as « Known limit », which starts at the left)."""
    marks = [(m.start(), m.end(), m.group(1)) for m in re.finditer(r"(?m)^\s*(%s)" % "|".join(map(re.escape, HEADER_PARTS + HEADER_MORE)), text)]
    out = {}
    for k, (a, b, part) in enumerate(marks):
        if k + 1 < len(marks):
            body = text[b:marks[k + 1][0]]
        else:
            lines = text[b:].split("\n")
            n = 1
            while n < len(lines) and (lines[n].startswith(" " * 8) or not lines[n].strip()):
                n += 1
            body = "\n".join(lines[:n])
        out.setdefault(part, body)
    return out


def written_names(text, own=()):
    """The words of a header part that are names of the code: written like a name (camelCase, CAPITALS of two letters or more, a
    digit or an underscore in it), or one of `own` (the top-level names of the file concerned, which may be plain words such as
    polish). A word inside a path or a file name (js/sched, place-pools.js) or after a dot (ev.report) is not one."""
    out = []
    for m in re.finditer(IDENT, text):
        w = m.group(0)
        before = text[m.start() - 1:m.start()]
        after = text[m.end():m.end() + 1]
        if before in (".", "/", "-") or after in ("/", "-") or re.match(r"\.(?:js|py|json|html|md|sh)\b", text[m.end():]):
            continue
        like = re.search(r"[a-z][A-Z]|[0-9_$]", w) or (len(w) > 1 and w.isupper())
        if like or w in own:
            out.append(w)
    return out


def lists_at(ref):
    """KNOWN_WRONG_WAY and KNOWN_LONG as this file had them in the commit `ref`: {} when it had none, None when it cannot be read."""
    r = subprocess.run(["git", "show", ref + ":tests/structure.py"], cwd=ROOT, capture_output=True, text=True)
    if r.returncode:                                  # no such file in that commit, or no such commit here
        known = subprocess.run(["git", "cat-file", "-e", ref + "^{commit}"], cwd=ROOT, capture_output=True)
        return {} if known.returncode == 0 else None
    out = {}
    try:
        for node in ast.parse(r.stdout).body:
            if isinstance(node, ast.Assign) and len(node.targets) == 1 and getattr(node.targets[0], "id", "") in ("KNOWN_WRONG_WAY", "KNOWN_LONG"):
                out[node.targets[0].id] = ast.literal_eval(node.value)
    except (SyntaxError, ValueError):
        return None
    return out


def base_commit():
    """The commit the two lists are compared with: --base, CHECK_BASE, where the branch left origin/main, the commit before."""
    for i, a in enumerate(sys.argv):
        if a == "--base" and i + 1 < len(sys.argv):
            return sys.argv[i + 1]
    if os.environ.get("CHECK_BASE"):
        return os.environ["CHECK_BASE"]

    def git(*a):
        r = subprocess.run(["git", *a], cwd=ROOT, capture_output=True, text=True)
        return r.stdout.strip() if r.returncode == 0 else ""
    head = git("rev-parse", "HEAD")
    fork = git("merge-base", "HEAD", "origin/main")
    return fork if fork and fork != head else git("rev-parse", "-q", "--verify", "HEAD~1")


def lists_only_shrink(errors):
    """Check 10. Returns the sentence the summary ends with."""
    ref = base_commit()
    base = lists_at(ref) if ref else None
    has = lambda b: bool(b) and "KNOWN_LONG" in b and "KNOWN_WRONG_WAY" in b
    if not has(base):
        # The branch left main before the lists existed (reviewers of the reorganisation, 15 Dec. 2026: the check then passed
        # without comparing anything, so a pass could add to the lists unseen): compare with the oldest commit of this history that
        # holds them with their lengths. In a checkout with no history (GitHub) there is none, and the check says so.
        log = subprocess.run(["git", "log", "--reverse", "--format=%H", "--", "tests/structure.py"], cwd=ROOT, capture_output=True, text=True)
        for c in log.stdout.split() if log.returncode == 0 else []:
            b = lists_at(c)
            if has(b) and all(isinstance(v, tuple) for v in b["KNOWN_LONG"].values()):
                ref, base = c, b
                break
    if not has(base):
        return "the two lists NOT compared with an earlier commit (%s)" % (
            "no commit to compare with" if not ref else "%s has no such lists" % ref[:9] if base is not None else "%s cannot be read" % ref[:9])
    was = base["KNOWN_WRONG_WAY"]
    for key in KNOWN_WRONG_WAY:
        if key not in was and (key[0], key[-1]) not in was:      # the list was first kept per (file, name)
            errors.append("KNOWN_WRONG_WAY has a new entry, %s: the list only gets shorter (it was not there in %s). Move the helper "
                          "up or pass it in" % (" -> ".join(key), ref[:9]))
    was = base["KNOWN_LONG"]
    for nm, (n, _) in KNOWN_LONG.items():
        if nm not in was:
            errors.append("KNOWN_LONG has a new entry, %s: the list only gets shorter (it was not there in %s). Split the function"
                          % (nm, ref[:9]))
        elif isinstance(was[nm], tuple) and n > was[nm][0]:
            errors.append("KNOWN_LONG lets %s be %d lines, it was %d in %s: a long function does not grow. Take a step out of it"
                          % (nm, n, was[nm][0], ref[:9]))
    return "the two lists no longer than in %s" % ref[:9]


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
        for s, e, nms in sc.blocks:
            for nm in sorted(sc.locals[s]):
                src = where.get(nm)
                if src in pos and src.startswith("js/sched/") and pos[src] > pos[rel]:
                    errors.append("%s:%d %s has a local variable named %s, like the function of %s (a lower layer): rename the local, "
                                  "it hides a wrong-way call from this check" % (rel, sc.line(s), nms[0], nm, src))
        for nm, off in sc.uses:
            src = where.get(nm)
            if not src or src == rel:
                continue
            deps[rel].setdefault(src, set()).add(nm)
            if pos[src] > pos[rel]:
                if (short, sc.owner(off), nm) in KNOWN_WRONG_WAY:
                    seen_known.add((short, sc.owner(off), nm)); continue
                key = (sc.owner(off), nm)
                if key in reported:
                    continue
                reported.add(key)
                errors.append("%s:%d %s uses %s, declared in %s, which is loaded after it (a lower layer): move the helper up or pass "
                              "it in" % (rel, sc.line(off), key[0], nm, src))
    # 7. the list of known wrong-way calls stays true
    for key, why in KNOWN_WRONG_WAY.items():
        if key not in seen_known:
            errors.append("KNOWN_WRONG_WAY lists %s: %s -> %s, which no longer happens: remove the entry" % key)

    # the names used outside js/sched: by the pages, the tests and the tools (read by the header check and by « nothing dead »)
    outside = set()
    for rel in tracked_tests() + ["index.html"]:
        if (ROOT / rel).is_file() and rel != "tests/structure.py":
            outside |= words_of(rel)
    for rel in order:
        if rel not in sched:
            outside |= {w for w, _ in scripts[rel].uses}
    for rel in sched:                                  # code before the first declaration of a file runs when the file loads
        sc = scripts[rel]
        first = sc.blocks[0][0] if sc.blocks else len(sc.code)
        outside |= {w for w, off in sc.uses if off < first}

    # 2. line length, 4. header
    seen_long = set()
    for rel in sched:
        sc = scripts[rel]
        for i, l in enumerate(sc.src.split("\n")):
            if len(l) > MAX_LINE:
                errors.append("%s:%d is %d characters long (at most %d)" % (rel, i + 1, len(l), MAX_LINE))
        code_words = set(re.findall(IDENT, sc.code))
        m = re.match(r"/\* Sideout · %s\n(.*?)\*/" % re.escape(rel), sc.src, re.S)
        if not m:
            errors.append("%s does not start with its header « /* Sideout · %s »" % (rel, rel))
        else:
            for part in HEADER_PARTS:
                if not re.search(r"^\s*%s" % re.escape(part), m.group(1), re.M):
                    errors.append("the header of %s has no « %s » part" % (rel, part))
            # the header is true, both ways: « Offers » and « Uses » are read on their own, not the whole header
            parts = header_parts(m.group(1))
            offers = parts.get("Offers:", "")
            taken = {nm for r2 in order if r2 != rel for nm, _ in scripts[r2].uses if where.get(nm) == rel}
            missing = sorted(taken - set(re.findall(IDENT, offers)))
            if missing:
                errors.append("the header of %s does not list, under « Offers », what other files use from it: %s" % (rel, ", ".join(missing)))
            for nm in dict.fromkeys(written_names(offers, sc.names)):
                if nm not in sc.names:
                    errors.append("the header of %s offers %s, which the file does not declare%s"
                                  % (rel, nm, " (it is in %s)" % where[nm] if nm in where else ""))
                elif nm not in taken and nm not in outside:
                    errors.append("the header of %s offers %s, which no other file uses: it is the file's own business, not an offer"
                                  % (rel, nm))
            for nm in dict.fromkeys(written_names(parts.get("Inside:", ""))):
                if nm not in where and nm not in code_words:
                    errors.append("the header of %s names %s under « Inside », and no such name is in the code" % (rel, nm))
            uses_part = parts.get("Uses:", "")
            mine = {x.split("/")[-1]: x for x in deps[rel]}
            named = dict.fromkeys(re.findall(r"(?<![\w.-])([\w-]+\.js)\b", uses_part))
            files = sorted(f for f in mine if f not in named)
            if files:
                errors.append("the header of %s does not say, under « Uses », that it uses %s" % (rel, ", ".join(files)))
            for f in named:
                if f not in mine:
                    errors.append("the header of %s says it uses %s, and takes nothing from it" % (rel, f))
            for f, inside in re.findall(r"(?<![\w.-])([\w-]+\.js)\s*\(([^()]*(?:\([^()]*\)[^()]*)*)\)", uses_part):
                src = mine.get(f)
                if not src:
                    continue
                for nm in dict.fromkeys(written_names(inside, scripts[src].names)):
                    if where.get(nm) != src:
                        errors.append("the header of %s says it uses %s of %s, which does not declare it%s"
                                      % (rel, nm, f, " (it is in %s)" % where[nm] if nm in where else ""))
                    elif nm not in deps[rel][src]:
                        errors.append("the header of %s says it uses %s of %s, and does not" % (rel, nm, f))
        # 9. no pointer to the working notes
        for cm in re.finditer(r"/\*.*?\*/|//[^\n]*", sc.src, re.S):
            if sc.code[cm.start():cm.end()].strip() != "":
                continue
            for hit in NOTES.finditer(cm.group(0)):
                if hit.group(0) in code_words or ROUND_LABEL.match(hit.group(0)):
                    continue
                errors.append("%s:%d a comment points to the working notes (« %s »): say the reason in words, and who asked"
                              % (rel, sc.line(cm.start() + hit.start()), hit.group(0)))
        # 8. no giant function
        for s, e, nms in sc.blocks:
            n = sc.code[s:e].rstrip().count("\n") + 1
            if n > MAX_FUNC and nms[0] not in KNOWN_LONG:
                errors.append("%s:%d %s is %d lines long (at most %d): split it into steps that have a name"
                              % (rel, sc.line(s), nms[0], n, MAX_FUNC))
            if n <= MAX_FUNC and nms[0] in KNOWN_LONG:
                errors.append("KNOWN_LONG lists %s, which is now %d lines: remove the entry" % (nms[0], n))
            elif nms[0] in KNOWN_LONG and n != KNOWN_LONG[nms[0]][0]:
                was = KNOWN_LONG[nms[0]][0]
                errors.append("%s:%d %s is %d lines long and KNOWN_LONG says %d: %s" % (
                    rel, sc.line(s), nms[0], n, was,
                    "a long function does not grow, take a step out of it" if n > was else "good, write the new number in KNOWN_LONG"))
            if nms[0] in KNOWN_LONG:
                seen_long.add(nms[0])
    for nm in KNOWN_LONG:
        if nm not in seen_long:
            errors.append("KNOWN_LONG lists %s, which no longer exists: remove the entry" % nm)

    # 3. nothing dead: every top-level name of js/sched is reached from outside js/sched (the pages, the tests, the tools)
    owner_of = {}                                      # name -> (script, start, end) of its declaration
    for rel in sched:
        for s, e, nms in scripts[rel].blocks:
            for nm in nms:
                owner_of[nm] = (scripts[rel], s, e)
    live = [nm for nm in owner_of if nm in outside]
    seen = set(live)
    while live:
        sc, s, e = owner_of[live.pop()]
        for w, off in sc.uses:
            if s <= off < e and w in owner_of and w not in seen:
                seen.add(w); live.append(w)
    for rel in sched:
        sc = scripts[rel]
        for s, e, nms in sc.blocks:
            for nm in nms:
                if nm not in seen:
                    errors.append("%s:%d %s is dead: nothing outside js/sched uses it, directly or through other functions: remove it "
                                  "(no dead code)" % (rel, sc.line(s), nm))

    shrink = lists_only_shrink(errors)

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
    print("structure: %d files in js/sched, %d lines, layers respected (%d known wrong-way calls), headers true, no line over %d, "
          "no function over %d lines (%d known), nothing dead, %s"
          % (len(sched), n, len(KNOWN_WRONG_WAY), MAX_LINE, MAX_FUNC, len(KNOWN_LONG), shrink))
    return 0


if __name__ == "__main__":
    sys.exit(main())
