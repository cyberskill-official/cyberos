#!/usr/bin/env python3
"""The check tool of the plain-English rewrite (T-QUAL01-07; DEC-598; sdd/plan/ops/revision-ste-plan-2026-12-26.md section 4).

A rewrite in ASD-STE100 changes the words of an approved text and never its meaning. This tool compares the old and the new text of
one unit, a file or one section of a file, and fails when one of these differs:

- each identifier (C-, D-, REQ-, AC-, T-, DEC-, PRG- and each other id of that form, an ADR with its points, the first cell of a
  table row) and its order;
- each backtick literal, code block and HTML comment;
- each number, also as a word from two to twenty, and the round tens; "one" and the ordinals are not read, a reviewer reads them;
- the count of the headings, the table rows and the list items, their order, and the cells of a table row;
- each token (key:value) and each status word that a tool reads.

The tool compares each sentence group with its pair: a heading, a table row, a list item, or the prose between two of them (one
paragraph can become two). Then it runs status.py, sdd_docs.py --check and the tests that read the approved files. It writes a pairing
file: the old and the new text of each group, side by side, under its identifier. The tool does not judge the meaning: an independent
reviewer reads the pairs.

  python3 sdd/tools/ste_check.py PATH --base COMMIT --pairs OUT.md                    a whole file
  python3 sdd/tools/ste_check.py PATH --base COMMIT --section "## 5." --pairs OUT.md  one section, to the next heading of its level
  ... --compare-only                                                                  the comparison and the pairs, without the runs

The old text is PATH at COMMIT, and the new text is PATH in the working tree. The frontmatter of a file is no sentence: its keys
stay, and the tool prints each value that changed. Exit 0: no difference and each run passed. Exit 1: a difference or a failed run.
Exit 2: the call is not correct. Standard library only.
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
        body = "\n".join(x if kind == "code" else x.strip() for x in ls)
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
    if kind == "row": out["first cell of the row"] = cells(text)[:1]; out["count of cells"] = [str(len(cells(text)))]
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
        was, now = read(kind, x), read(kind, y)
        bad += [f"group {n} ({ident}), {d}" for name in was if (d := differs(name, was[name], now[name]))]
    if not aligned:   # the groups have no pairs: the whole texts tell what is missing
        was, now = read("prose", old), read("prose", new)
        bad += [f"the unit, {d}" for name in was if (d := differs(name, was[name], now[name]))]
    return bad, pairs


def pairing_file(title, old, new, bad, pairs):
    cell = lambda t: re.sub(r"(?<!\\)\|", r"\\|", t.replace("\n", "<br>")) or "(no text)"
    same = sum(x == y for _, _, x, y in pairs); sha = lambda t: hashlib.sha256(t.encode()).hexdigest()
    out = [f"# Pairs of {title}", "", f"Old text SHA-256 {sha(old)}, new text SHA-256 {sha(new)}. {len(pairs)} groups, {same} with no change. "
           + (f"The tool found {len(bad)} difference(s)." if bad else "The tool found no difference."), "",
           "The reviewer writes \"same meaning\" or a finding under each pair that changed.", ""]
    for ident, kind, x, y in pairs:
        out += [f"## {ident} ({kind})", ""] + (["No change.", "", "| Old and new |", "|---|", f"| {cell(x)} |", ""] if x == y else
                                               ["| Old | New |", "|---|---|", f"| {cell(x)} | {cell(y)} |", ""])
    return "\n".join(out)


def status_problems(code, out):
    """What a run of status.py --check leaves, without the one failure that a new text of an approved file has until its Gate 1."""
    said = [l.strip() for l in out.splitlines() if l.startswith("  FAIL:")]
    if code and not said: return [f"it ended with {code} and named no failure"]
    return [l for l in said if UNTIL_GATE1 not in l]


def runs():
    """[(name, the problems)] of each command, one at a time."""
    tools = sdd_config.TOOLS_REL
    for name, cmd, cwd in [("status.py --check", [sys.executable, f"{tools}/status.py", "--check"], "."),
                           ("sdd_docs.py --check", [sys.executable, f"{tools}/sdd_docs.py", "--check"], "."), *READERS]:
        try: r = subprocess.run(cmd, cwd=ROOT / cwd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
        except OSError as e: yield name, [f"it did not start: {e}"]; continue
        yield name, status_problems(r.returncode, r.stdout) if name.startswith("status.py") else ([f"it ended with {r.returncode}", *r.stdout.splitlines()[-20:]] if r.returncode else [])


def main(argv=None):
    ap = argparse.ArgumentParser(description="Compare the old and the new text of one unit of the plain-English rewrite.")
    ap.add_argument("path"); ap.add_argument("--base", required=True); ap.add_argument("--section"); ap.add_argument("--pairs", required=True)
    ap.add_argument("--compare-only", action="store_true")
    a = ap.parse_args(argv)
    try:
        path = Path(a.path)
        if path.is_absolute() or ".." in path.parts: raise Usage("name the file from the root of the repository")
        got = subprocess.run(["git", "show", f"{a.base}:{path.as_posix()}"], cwd=ROOT, capture_output=True)
        if got.returncode: raise Usage(f"git has no {a.path} at {a.base}: {got.stderr.decode(errors='replace').strip()}")
        if not (ROOT / path).is_file(): raise Usage(f"{a.path} is not in the working tree")
        whole = [got.stdout.decode("utf-8"), (ROOT / path).read_text(encoding="utf-8")]
        (head_a, old), (head_b, new) = map(frontmatter, whole)
        bad = []
        if a.section:
            old, new = section(old, a.section), section(new, a.section)
            rest = [t.replace(u, "", 1) for t, u in zip(whole, (old, new))]
            if rest[0] != rest[1]: print("NOTE: the file also changed outside this section. This run does not compare that text.")
        else:
            key = lambda ls: [l.split(":")[0] for l in ls if re.match(r"[A-Za-z_]", l)]
            if key(head_a) != key(head_b): bad.append(f"the keys of the frontmatter: {', '.join(key(head_a))} became {', '.join(key(head_b))}")
            for l in head_b:
                if l not in head_a: print(f"NOTE: a new line of the frontmatter: {l}")
    except (Usage, UnicodeDecodeError) as e:
        print(f"ste_check: {e}", file=sys.stderr); return 2
    more, pairs = compare(old, new); bad += more
    title = f"{a.path}{', ' + a.section if a.section else ''}, base {a.base}"
    Path(a.pairs).write_text(pairing_file(title, old, new, bad, pairs), encoding="utf-8")
    for b in bad: print(f"FAIL: {b}")
    print(f"compared {title}: {len(pairs)} groups, {len(bad)} difference(s); pairs in {a.pairs}")
    if a.compare_only: print("the other checks did not run (--compare-only)"); return 1 if bad else 0
    for name, problems in runs():
        print(f"{'FAIL' if problems else 'ok'}: {name}" + "".join(f"\n    {p}" for p in problems), flush=True); bad += problems
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
