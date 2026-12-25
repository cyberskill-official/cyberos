"""Build docs/product/baseline-v0.13.md from the accepted v0.12 subject plus the v0.13 deltas of the draft.

The same procedure as merge_v012.py. Additive only: each clause of the draft's section 3 is inserted at the end of the
sentence or table cell that holds its quoted phrase, each quoted phrase must occur once in its scope, and the script
verifies afterwards that deleting the inserted text gives back v0.12's subject byte for byte.
Usage: python3 merge_v012.py <repo root>
"""
import hashlib, re, sys

ROOT = sys.argv[1]
PSHA = "e32ec6de538d8f305a8ddc376947a843320e62a44d96019d401c6ca3d1a45523"
PREV = open(f"{ROOT}/docs/product/baseline-v0.12.md", encoding="utf-8").read()
DRAFT = open(f"{ROOT}/docs/product/baseline-v0.13-draft.md", encoding="utf-8").read()
BP, EP = "<!-- BEGIN ACCEPTED SUBJECT: BASELINE-SDD-001 v0.12 -->", "<!-- END ACCEPTED SUBJECT: BASELINE-SDD-001 v0.12 -->"
orig = PREV[PREV.index(BP) + len(BP) + 1:PREV.index(EP)]
assert hashlib.sha256(orig.encode()).hexdigest() == PSHA
ins = []  # (position in orig, order, text)


def section(title, level="##"):
    m = re.search(r"^" + level + " " + re.escape(title) + r"\n(.*?)(?=^#{2,3} |\Z)", DRAFT, re.S | re.M)
    return m.group(1).strip("\n")


def rows(text):
    return [l for l in text.splitlines() if l.startswith("| ") and not l.startswith(("| ID |", "| Where |", "|---"))]


def cells(line):
    return [c.strip() for c in line.strip().strip("|").split(" | ")]


def scope_span(where):
    """The span of orig in which the quoted phrase must be found: a table row for an ID, else a subsection or the whole text."""
    m = re.match(r"(D-\d+|U-\d+|AC-[A-Z]+-\d+|R-\d+)\b", where)
    if m:
        r = re.search(r"^\| " + re.escape(m.group(1)) + r" \|.*$", orig, re.M)
        return r.start(), r.end()
    m = re.match(r'§\d+ "([^"]+)"', where)
    if m:
        t = m.group(1)
        h = re.search(r"^#{2,4} [^\n]*" + re.escape(t.split(" - ")[0].split(" (")[0]) + r"[^\n]*$", orig, re.M)
        if h:
            nxt = re.search(r"^#{2,3} ", orig[h.end():], re.M)
            return h.start(), h.end() + (nxt.start() if nxt else len(orig) - h.end())
    return 0, len(orig)


def end_of(where, phrase):
    a, b = scope_span(where)
    span = orig[a:b]
    assert span.count(phrase) == 1, (where[:70], span.count(phrase))
    p = a + span.index(phrase) + len(phrase)
    cellmode = "cell" in where.split('"')[0] or ', the consequence cell' in where or ', the answer cell' in where or ', the decision cell' in where
    cell_end = orig.index(" |", p) if orig.find(" |", p) != -1 and orig.find("\n", p) > orig.find(" |", p) else orig.index("\n", p)
    if cellmode:
        return cell_end
    m = re.compile(r"\.(?=[ \n|*]|$)").search(orig, p)
    if m and m.start() < cell_end:
        return m.end()
    return cell_end


def add_clause(where, clause, order):
    phrase = where[where.rindex('"', 0, where.rindex('"')) + 1:where.rindex('"')]
    pos = end_of(where, phrase)
    text = " " + clause if orig[pos - 1] == "." else ". " + clause.rstrip(".")
    ins.append((pos, order, text))


n = 0
for r in rows(section("3. Qualifying clauses appended to v0.12 sentences")):
    c = cells(r); add_clause(c[0], c[1], n); n += 1
assert n == 4, n


def after_line(start_pat, text, order):
    m = re.search(start_pat, orig, re.M)
    ins.append((m.end(), order, text))


after_line(r"^\*\*Revision v0\.12 \(2026-12-25\)\.\*\*.*$", "\n\n**Revision v0.13 (2026-12-25).** Identical to accepted v0.12 except the additive clauses drafted in `docs/product/baseline-v0.13-draft.md`: D-083 (the strong acts of S in the browser; DEC-592) and D-070, D-013 and U-04 (the export after the end of the entitlement, also of a project that S is not a member of; DEC-593). No sentence of v0.12 is removed.", 5001)

ins.sort(key=lambda x: (x[0], x[1]))
out, last = [], 0
for pos, _, text in ins:
    out.append(orig[last:pos]); out.append(text); last = pos
out.append(orig[last:])
subj = "".join(out)

fm_old = "---\nid: BASELINE-SDD-001\nversion: 0.12\nstatus: pending-acceptance\nderives_from: "
assert subj.count(fm_old) == 1
subj = subj.replace(fm_old, "---\nid: BASELINE-SDD-001\nversion: 0.13\nstatus: pending-acceptance\nderives_from: v0.12 accepted subject sha256 " + PSHA + "; ", 1)
RS = "; v0.13: clauses on D-083, D-070, D-013 and U-04, the strong acts of S in the browser and the export after the end (DEC-592, DEC-593; docs/product/baseline-v0.13-draft.md)"
rs = re.search(r"^revision_scope: .*$", subj, re.M)
subj = subj[:rs.end()] + RS + subj[rs.end():]
assert subj.count("\n# CyberOS Product Baseline v0.12\n") == 1
subj = subj.replace("\n# CyberOS Product Baseline v0.12\n", "\n# CyberOS Product Baseline v0.13\n", 1)

back = subj.replace("version: 0.13\n", "version: 0.12\n", 1).replace("v0.12 accepted subject sha256 " + PSHA + "; ", "", 1).replace(RS, "", 1)
back = back.replace("\n# CyberOS Product Baseline v0.13\n", "\n# CyberOS Product Baseline v0.12\n", 1)
for _, _, t in sorted(ins, key=lambda x: -len(x[2])):
    assert back.count(t) >= 1, t[:60]
    back = back.replace(t, "", 1)
assert hashlib.sha256(back.encode()).hexdigest() == PSHA, "not additive"

body = subj.encode()
sha, nbytes = hashlib.sha256(body).hexdigest(), len(body)
B, E = "<!-- BEGIN ACCEPTED SUBJECT: BASELINE-SDD-001 v0.13 -->", "<!-- END ACCEPTED SUBJECT: BASELINE-SDD-001 v0.13 -->"
head = f"""---
id: BASELINE-SDD-001
version: 0.13
status: draft - merged full text prepared for acceptance; not accepted
owner: Stephen Cheng
prepared: 2026-12-25
derives_from: v0.12 (docs/product/baseline-v0.12.md, sha256 {PSHA}, DEC-591)
revision_scope: clauses on D-083, D-070, D-013 and U-04 (DEC-592, DEC-593; revision v0.46 items C and E; docs/product/baseline-v0.13-draft.md)
subject_sha256: {sha}
subject_bytes: {nbytes}
---

# Product Baseline v0.13 - merged text for acceptance

**Not accepted.** This file holds v0.12's frozen subject with the additive v0.13 clauses inserted and nothing removed; the readable list of the clauses is `docs/product/baseline-v0.13-draft.md`, and the script that merged them is `sdd/records/evidence/baseline/v013-merge-2026-12-25/merge_v013.py`. Stephen accepts it by a statement that names the SHA-256 above. Acceptance is not Gate 1.

## Frozen subject

"""
open(f"{ROOT}/docs/product/baseline-v0.13.md", "w", encoding="utf-8").write(head + B + "\n" + subj + E + "\n")
print(nbytes, sha, len(ins))
