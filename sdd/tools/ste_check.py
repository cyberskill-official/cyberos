#!/usr/bin/env python3
"""The check tool of the plain-English rewrite (T-QUAL01-07; DEC-598; sdd/plan/ops/revision-ste-plan-2026-12-26.md section 4).

A rewrite in ASD-STE100 changes the words of an approved text and never its meaning. This tool compares the old and the new text of
one unit, a file or one section of a file, and fails when one of these differs:

- each identifier (C-, D-, REQ-, AC-, T-, DEC-, PRG- and each other id of that form, an ADR with its points, the first cell of a
  table row) and its order;
- each backtick literal, code block and HTML comment;
- each number, also as a word from two to twenty, and the round tens; "one" and the ordinals are not read, a reviewer reads them;
- the count of the headings, the table rows and the list items, their order, and the mark of each: the "#" signs of a heading, the start
  of a row with its first cell when that cell is an id, and the sign of an item, because status.py reads these forms;
- each cell of a table row, with the cell at the same place;
- each token (key:value) and each status word that a tool reads.

The tool compares each sentence group with its pair: a heading, a table row, a list item, or the prose between two of them (one
paragraph can become two). Then it runs status.py, sdd_docs.py --check and the tests that read the approved files. It writes a pairing
file: the old and the new text of each group, side by side, under its identifier. The tool does not judge the meaning: an independent
reviewer reads the pairs, and the file names what the tool does not see.

  python3 sdd/tools/ste_check.py PATH --base COMMIT --pairs OUT.md                    a whole file
  python3 sdd/tools/ste_check.py PATH --base COMMIT --section "## 5." --pairs OUT.md  one section, to the next heading of its level
  ... --with PATH                                                                     another approved file that the same revision changes
  ... --compare-only                                                                  the comparison and the pairs, without the runs

The old text is PATH at COMMIT, and the new text is PATH in the working tree. In the frontmatter of a file the keys stay. A new version
changes version, date and status, so the tool only shows these. It compares each other key as it compares a sentence.

Exit 0: no difference and each run passed. Exit 1: a difference or a failed run. Exit 2: the call is not correct. Standard library only.
"""
import argparse, hashlib, re, subprocess, sys
from collections import Counter
from itertools import zip_longest
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
import sdd_config

ROOT = sdd_config.ROOT
# the tests that read the approved files of this repository, each with its command and the folder that it runs in
READERS = [("sdd/tools/test_status.py", [sys.executable, "-m", "unittest", "-q", "sdd/tools/test_status.py"], "."),
           ("app/tests/slice_proof_harness.test.ts", ["npx", "--no-install", "vitest", "run", "tests/slice_proof_harness.test.ts"], "app")]
# a new text of an approved file fails this one check of status.py until its Gate 1
UNTIL_GATE1 = "approved content EDITED since Gate 1"
NEW_VERSION_KEYS = {"version", "date", "status"}   # the frontmatter that each new version changes
NOT_SEEN = """The tool does not see these changes, so the reviewer looks for each of them: "one", "a" and "no" in the place of each other or left out ("zero findings" and "findings"); an ordinal ("first", "second"); two numbers in another order in one group ("from 5 to 7"); the unit of a number (GB, MB); the target of a link; "must", "may", "not" and each other word that has no number and no identifier; two cells of a row in another order when they hold only such words."""

HEADING = re.compile(r" {0,3}(#{1,6}) ")
ROW = re.compile(r"\s*\|")
ITEM = re.compile(r"\s*(?:[-*+]|\d+[.)])\s")
FENCE = re.compile(r"\s*(`{3,}|~{3,})")
POINTS = r"(?:,? points? \d+[a-z]?(?:(?:, and |, | and | to |-)\d+[a-z]?(?![\w-]))*)?"
# names of standards have the form of an id and are none
IDENTIFIER = re.compile(r"(?<![\w-])(?:ADR-\d+" + POINTS + r"|(?!(?:SHA|UTF|AES|ISO|RFC|ASD)-)[A-Z][A-Z0-9]*(?:-[A-Z0-9]+)*-\d+[a-z]?)(?![A-Za-z0-9])")
LITERAL = re.compile(r"(?<!`)(`+)(?!`)(.+?)(?<!`)\1(?!`)")
COMMENT = re.compile(r"<!--.*?-->")
NUMBER = re.compile(r"\d+(?:[.,:]\d+)*(?:[a-z](?![A-Za-z]))?")
WORDS = {w: str(n) for n, w in enumerate("two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen "
                                         "nineteen twenty".split(), 2)}
WORDS |= {"twice": "2", "thirty": "30", "forty": "40", "fifty": "50", "sixty": "60", "seventy": "70", "eighty": "80", "ninety": "90", "hundred": "100", "thousand": "1000"}
NUMBER_WORD = re.compile(r"(?<![\w-])(" + "|".join(WORDS) + r")(?!\w)", re.I)
TOKEN = re.compile(r"(?<![\w:/-])[a-z][a-z_-]*:[^\s|;,)\]]+")
# what status.py and sdd_docs.py read in a text, beside the tokens (test_ste_check.py holds this list to their source)
STATUS_WORDS = ["not started", "in progress", "blocked", "reported complete", "**done", "**in progress", "**proposed in", "**drafted in",
                "APPROVED", "ACCEPTED", "REJECTED", "ADOPTED", "Still open:", "authorized-packages:"]
STATUS = re.compile("|".join(r"(?<!\w)" + re.escape(w) + r"(?![A-Za-z])" for w in sorted(STATUS_WORDS, key=len, reverse=True)))


class Usage(Exception): pass


def frontmatter(text):
    """(the lines of the frontmatter, the text after it)."""
    m = re.match(r"---\n(.*?)\n---(?:\n|\Z)", text, re.S)
    return (m.group(1).split("\n"), text[m.end():]) if m else ([], text)


def compare_head(old, new):
    """(the differences, the pairs) of the frontmatter lines of a file."""
    def entries(lines):
        out = []   # [key, its text with the lines that continue it]
        for l in lines:
            if re.match(r"[A-Za-z_]", l): out.append([l.split(":")[0], l])
            elif out: out[-1][1] += "\n" + l
            elif l.strip(): out.append(["the start", l])
        return out
    a, b = entries(old), entries(new); ka, kb = [k for k, _ in a], [k for k, _ in b]
    if ka != kb: return [f"the keys of the frontmatter: {', '.join(ka)} became {', '.join(kb)}"], [("frontmatter", "frontmatter", "\n".join(old), "\n".join(new))]
    bad, pairs = [], []
    for (k, x), (_, y) in zip(a, b):
        if x == y: continue
        pairs.append((f"frontmatter {k}", "a new version changes it" if k in NEW_VERSION_KEYS else "frontmatter", x, y))
        if k not in NEW_VERSION_KEYS: bad += [f"frontmatter {k}, {d}" for d in differences("prose", x, y)]
    return bad, pairs


def section(text, start):
    """The section whose heading starts with `start`, to the next heading of the same or a higher level."""
    lines = text.split("\n"); heads = []; fence = None
    for i, l in enumerate(lines):
        f = FENCE.match(l)
        if f and (fence is None or l.strip().startswith(fence)): fence = None if fence else f.group(1)
        elif fence is None and (h := HEADING.match(l)): heads.append((i, len(h.group(1))))
    at = [(i, n) for i, n in heads if lines[i].startswith(start)]
    if len(at) != 1: raise Usage(f"{len(at)} headings start with {start!r}; a section has one")
    i, n = at[0]
    return "\n".join(lines[i:next((j for j, m in heads if j > i and m <= n), len(lines))])


def groups(text):
    """[(kind, text)]: each heading, table row, list item and code block, and the prose before, between and after them (kind prose,
    also when empty). So two texts with the same structure have the same list of kinds, also when a paragraph became two."""
    out = [["prose", []]]; fence = None
    for l in text.split("\n"):
        f = FENCE.match(l)
        if fence is not None:
            out[-1][1].append(l)
            if l.strip().startswith(fence) and not l.strip().strip(fence[0]): fence = None; out.append(["prose", []])
            continue
        kind = "code" if f else "heading" if HEADING.match(l) else "row" if ROW.match(l) else "item" if ITEM.match(l) else None
        if kind: out.append([kind, [l]])
        if kind == "code": fence = f.group(1)
        elif kind in ("heading", "row"): out.append(["prose", []])
        elif kind is None:
            if not l.strip() and out[-1][0] == "item": out.append(["prose", []])   # an empty line ends the item
            else: out[-1][1].append(l)
    # an item ends at the next group: each group that is not prose has prose after it, so the lists agree
    full = []
    for kind, ls in out:
        if kind != "prose" and full and full[-1][0] != "prose": full.append(("prose", ""))
        # a tool reads the mark at the start of the line, so its spaces stay
        body = "\n".join(x if kind == "code" else x.rstrip() if n == 0 and kind != "prose" else x.strip() for n, x in enumerate(ls))
        if kind != "code": body = "\n\n".join(p.replace("\n", " ") for p in re.split(r"\n{2,}", body.strip("\n")))   # one line for each paragraph
        if kind == "prose" and full and full[-1][0] == "prose": full[-1] = ("prose", (full[-1][1] + "\n\n" + body).strip())
        else: full.append((kind, body))
    if full[-1][0] != "prose": full.append(("prose", ""))
    return full


def cells(row):
    return [c.strip() for c in re.split(r"(?<!\\)\|", row.strip().strip("|"))]


def numbers(text):
    return Counter([m.group(0) for m in NUMBER.finditer(text)] + [WORDS[m.group(1).lower()] for m in NUMBER_WORD.finditer(text)])


def read(kind, text):
    """What must stay in a group: {name: a list (its order counts) or a Counter}."""
    if kind == "code": return {"code block": [text]}
    out = {"identifier": [re.sub(r"\s+", " ", m.group(0)) for m in IDENTIFIER.finditer(text)],
           "backtick literal": Counter(m.group(2) for m in LITERAL.finditer(text)),
           "HTML comment": [m.group(0) for m in COMMENT.finditer(text)],
           "number": numbers(text),
           "token": Counter(m.group(0).rstrip(".`'\"*:") for m in TOKEN.finditer(text)),
           "status word": Counter(m.group(0) for m in STATUS.finditer(text))}
    if kind == "heading": out["mark of the heading"] = [HEADING.match(text).group(0)]
    if kind == "item": out["mark of the list item"] = [ITEM.match(text).group(0)]
    if kind == "row":
        # the first cell with its spaces when it is an id: one word with a digit, or with two capital letters at its
        # start (the plan row ROSTER). Other words can change, and each cell is compared
        out["start of the row"] = [(re.match(r"\s*\|\s*(?=\S*\d|[A-Z]{2})[^\s|]+\s*(?:\||$)", text) or re.match(r"\s*\|\s*", text)).group(0)]; out["count of cells"] = [str(len(cells(text)))]
    return out


def differs(name, old, new):
    """The words of a difference, or None."""
    if old == new: return None
    if isinstance(old, Counter):
        gone, more = list((old - new).elements()), list((new - old).elements())
    else:
        gone, more = list((Counter(old) - Counter(new)).elements()), list((Counter(new) - Counter(old)).elements())
        if not gone and not more: return f"{name}: another order, {', '.join(old)} became {', '.join(new)}"
    return f"{name}: " + "; ".join(x for x in ("missing " + ", ".join(gone) if gone else "", "added " + ", ".join(more) if more else "") if x)


def differences(kind, x, y):
    """The words of each difference between the two texts of a group. A row with the same count of cells is compared cell by cell."""
    was, now = read(kind, x), read(kind, y); a, b = cells(x), cells(y)
    by_cell = kind == "row" and len(a) == len(b)
    out = [d for name in was if (not by_cell or name in ("start of the row", "count of cells")) and (d := differs(name, was[name], now[name]))]
    return out + ([f"cell {n}, {d}" for n, (p, q) in enumerate(zip(a, b), 1) for d in differences("prose", p, q)] if by_cell else [])


NAMES = {"heading": "headings", "row": "table rows", "item": "list items", "code": "code blocks"}


def compare(old, new):
    """(the differences, the pairs [(identifier, kind, old text, new text)]) of the two texts of a unit."""
    a, b = groups(old), groups(new); bad = []
    na, nb = Counter(k for k, _ in a), Counter(k for k, _ in b)
    for kind, name in NAMES.items():
        if na[kind] != nb[kind]: bad.append(f"the count of {name}: {na[kind]} became {nb[kind]}")
    aligned = [k for k, _ in a] == [k for k, _ in b]
    if not aligned and not bad: bad.append("the order of the headings, table rows, list items and code blocks")
    pairs, under = [], "the start"
    for n, ((kind, x), (kind_b, y)) in enumerate(zip_longest(a, b, fillvalue=("none", "")), 1):
        if kind == "heading": under = x.lstrip("# ")
        first = IDENTIFIER.search(x) or IDENTIFIER.search(y)
        ident = (cells(x)[0] if kind == "row" and x else "") or (first.group(0) if first else f"under {under}")
        # each paragraph has its own pair where the two texts have the same count of them
        parts = [x.split("\n\n"), y.split("\n\n")] if aligned and kind == "prose" else [[x], [y]]
        if len(parts[0]) != len(parts[1]): parts = [[x], [y]]
        for m, (p, q) in enumerate(zip(*parts), 1):
            mine = IDENTIFIER.search(p) if len(parts[0]) > 1 else None
            if p or q: pairs.append((f"{n}{'.' + str(m) if len(parts[0]) > 1 else ''}. {mine.group(0) if mine else ident}", kind if kind != "none" else kind_b, p, q))
        if not aligned: continue
        bad += [f"group {n} ({ident}), {d}" for d in differences(kind, x, y)]
    if not aligned:   # the groups have no pairs: the whole texts tell what is missing
        bad += [f"the unit, {d}" for d in differences("prose", old, new)]
    return bad, pairs


def pairing_file(title, old, new, bad, pairs):
    cell = lambda t: re.sub(r"(?<!\\)\|", r"\\|", t.replace("\n", "<br>")) or "(no text)"
    same = sum(x == y for _, _, x, y in pairs); sha = lambda t: hashlib.sha256(t.encode()).hexdigest()
    out = [f"# Pairs of {title}", "", f"Old text SHA-256 {sha(old)}, new text SHA-256 {sha(new)}. {len(pairs)} groups, {same} with no change. "
           + (f"The tool found {len(bad)} difference(s)." if bad else "The tool found no difference."), "",
           "The reviewer writes \"same meaning\" or a finding under each pair that changed.", "", NOT_SEEN, ""]
    for ident, kind, x, y in pairs:
        out += [f"## {ident} ({kind})", ""] + (["No change.", "", "| Old and new |", "|---|", f"| {cell(x)} |", ""] if x == y else
                                               ["| Old | New |", "|---|---|", f"| {cell(x)} | {cell(y)} |", ""])
    return "\n".join(out)


def status_problems(code, out, units):
    """(the problems, the edited units) of a run of status.py --check. A new text of an approved file fails one check until its Gate 1.
    That failure is expected for the units of this revision, and a problem for each other approved file that it names."""
    lines = out.split("\n"); said = [l.strip() for l in lines if l.startswith("  FAIL:")]
    if code and not said: return [f"it ended with {code} and named no failure"], []
    # the summary has the first line of each failure, and the text above it has the whole failure with its files
    files = []
    for x in lines[next((i for i, l in enumerate(lines) if l.startswith("FAIL") and UNTIL_GATE1 in l), len(lines)) + 1:]:
        if "\t" not in x: break
        files += x.strip().split("\t")[1:]   # "M<tab>path", and two paths for a file with a new name
    bad, edited = [], []
    for l in said:
        if UNTIL_GATE1 not in l: bad.append(l); continue
        if not files: bad.append(f"{l} It names no file.")
        edited += [f for f in files if f in units]
        bad += [f"an approved file outside this unit changed since Gate 1: {f}. Name it with --with if the same revision changes it" for f in files if f not in units]
    return bad, edited


def runs(units):
    """[(name, the problems, the edited units)] of each command, one at a time."""
    tools = sdd_config.TOOLS_REL
    for name, cmd, cwd in [("status.py --check", [sys.executable, f"{tools}/status.py", "--check"], "."),
                           ("sdd_docs.py --check", [sys.executable, f"{tools}/sdd_docs.py", "--check"], "."), *READERS]:
        try: r = subprocess.run(cmd, cwd=ROOT / cwd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
        except OSError as e: yield name, [f"it did not start: {e}"], []; continue
        if name.startswith("status.py"): yield (name, *status_problems(r.returncode, r.stdout, units))
        else: yield name, [f"it ended with {r.returncode}", *r.stdout.splitlines()[-20:]] if r.returncode else [], []


def main(argv=None):
    ap = argparse.ArgumentParser(description="Compare the old and the new text of one unit of the plain-English rewrite.")
    ap.add_argument("path"); ap.add_argument("--base", required=True); ap.add_argument("--section"); ap.add_argument("--pairs", required=True)
    ap.add_argument("--with", dest="also", action="append", default=[], metavar="PATH"); ap.add_argument("--compare-only", action="store_true")
    a = ap.parse_args(argv)
    try:
        path = Path(a.path)
        if path.is_absolute() or ".." in path.parts: raise Usage("name the file from the root of the repository")
        got = subprocess.run(["git", "show", f"{a.base}:{path.as_posix()}"], cwd=ROOT, capture_output=True)
        if got.returncode: raise Usage(f"git has no {a.path} at {a.base}: {got.stderr.decode(errors='replace').strip()}")
        if not (ROOT / path).is_file(): raise Usage(f"{a.path} is not in the working tree")
        whole = [got.stdout.decode("utf-8"), (ROOT / path).read_text(encoding="utf-8")]
        (head_a, old), (head_b, new) = map(frontmatter, whole)
        bad, pairs = [], []
        if a.section:
            old, new = section(old, a.section), section(new, a.section)
            rest = [t.replace(u, "", 1) for t, u in zip(whole, (old, new))]
            if rest[0] != rest[1]: print("NOTE: the file also changed outside this section. This run does not compare that text.")
        else: bad, pairs = compare_head(head_a, head_b)
    except (Usage, UnicodeDecodeError) as e:
        print(f"ste_check: {e}", file=sys.stderr); return 2
    more, body = compare(old, new); bad += more; pairs += body
    title = f"{a.path}{', ' + a.section if a.section else ''}, base {a.base}"
    Path(a.pairs).write_text(pairing_file(title, old, new, bad, pairs), encoding="utf-8")
    for b in bad: print(f"FAIL: {b}")
    print(f"compared {title}: {len(pairs)} groups, {len(bad)} difference(s); pairs in {a.pairs}")
    if a.compare_only: print("the other checks did not run (--compare-only)"); return 1 if bad else 0
    for name, problems, edited in runs({path.as_posix(), *a.also}):
        word = "FAIL" if problems else "waits for Gate 1" if edited else "ok"
        print(f"{word}: {name}" + "".join(f"\n    {p}" for p in problems + [f"changed since Gate 1, as expected: {f}" for f in edited]), flush=True); bad += problems
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
