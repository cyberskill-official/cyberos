"""Build docs/product/baseline-v0.11.md from the accepted v0.10 subject plus the v0.11 deltas of the draft.

The same procedure as merge_v010.py. Additive only: each clause is inserted at the end of the sentence or table
cell that holds its quoted phrase (section 3 for part A, section 8.2 for part B; a part B clause follows a part A
clause on the same sentence), each quoted phrase must occur once in its scope, and the script verifies afterwards
that deleting the inserted text gives back v0.10's subject byte for byte.
Usage: python3 merge_v011.py <repo root>
"""
import hashlib, re, sys

ROOT = sys.argv[1]
PSHA = "6525847d499bcb600117860fc038eec2ed9526e035f351aa953c8489a78eb437"
PREV = open(f"{ROOT}/docs/product/baseline-v0.10.md", encoding="utf-8").read()
DRAFT = open(f"{ROOT}/docs/product/baseline-v0.11-draft.md", encoding="utf-8").read()
BP, EP = "<!-- BEGIN ACCEPTED SUBJECT: BASELINE-SDD-001 v0.10 -->", "<!-- END ACCEPTED SUBJECT: BASELINE-SDD-001 v0.10 -->"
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
for r in rows(section("3. Qualifying clauses appended to v0.10 sentences")):
    c = cells(r); add_clause(c[0], c[1], n); n += 1
for r in rows(section("8.2 Clauses appended to v0.10 sentences (part B)", "###")):
    c = cells(r); add_clause(c[0], c[2], 1000 + n); n += 1


def after_line(start_pat, text, order):
    m = re.search(start_pat, orig, re.M)
    ins.append((m.end(), order, text))


after_line(r"^\*\*Revision v0\.10 \(2026-12-07\)\.\*\*.*$", "\n\n**Revision v0.11 (2026-12-13).** Identical to accepted v0.10 except the additive deltas drafted in `docs/product/baseline-v0.11-draft.md` under DEC-497, DEC-499, DEC-500, DEC-501 and DEC-503 (part A, a GOD holder acts as Stephen) and DEC-427, DEC-429, DEC-430, DEC-503 and DEC-507 (part B, GOD as developer mode): new decisions D-080 to D-083 (§2); qualifying clauses appended to v0.10 sentences in §2, §3, §6, §9, §10 and §11; a new subsection at the end of §6; new criteria AC-GRANT-01, AC-GRANT-02, AC-GOD-06 and AC-GOD-07 (§9); new risks R-71 to R-78 (§11). No sentence of v0.10 is removed.", 5000)
after_line(r"^\| D-079 \|.*$", "\n" + "\n".join(rows(section("2. New decisions (§2 of the baseline)")) + rows(section("8.1 New decisions (§2 of the baseline)", "###"))), 5001)
end6 = orig.index("\n## 7. Independently optional toolkits")
last6 = orig[:end6].rstrip("\n")
ins.append((len(last6), 5002, "\n\n### A GOD holder acts as Stephen - v0.11 (D-080, D-081)\n\n" + section("4. New subsection at the end of §6: A GOD holder acts as Stephen - v0.11 (D-080, D-081)")))
after_line(r"^\| AC-MERGE-03 \|.*$", "\n\n### A GOD holder acts as Stephen criteria - v0.11 (proposed, P)\n\n" + section("5. New criteria (§9): a GOD holder acts as Stephen - v0.11 (proposed, P)") + "\n\n### GOD as developer mode criteria - v0.11 (proposed, P)\n\n" + section("8.3 New criteria (§9): GOD as developer mode - v0.11 (proposed, P)", "###"), 5003)
after_line(r"^\| R-70 \|.*$", "\n" + "\n".join(rows(section("6. New risks (§11)")) + rows(section("8.4 New risk (§11)", "###"))), 5004)

ins.sort(key=lambda x: (x[0], x[1]))
out, last = [], 0
for pos, _, text in ins:
    out.append(orig[last:pos]); out.append(text); last = pos
out.append(orig[last:])
subj = "".join(out)

fm_old = "---\nid: BASELINE-SDD-001\nversion: 0.10\nstatus: pending-acceptance\nderives_from: "
assert subj.count(fm_old) == 1
subj = subj.replace(fm_old, "---\nid: BASELINE-SDD-001\nversion: 0.11\nstatus: pending-acceptance\nderives_from: v0.10 accepted subject sha256 " + PSHA + "; ", 1)
RS = "; v0.11: D-080 to D-083, a GOD holder acts as Stephen and GOD as developer mode (DEC-497, DEC-499, DEC-503; DEC-427, DEC-429, DEC-430, DEC-507; docs/product/baseline-v0.11-draft.md)"
rs = re.search(r"^revision_scope: .*$", subj, re.M)
subj = subj[:rs.end()] + RS + subj[rs.end():]
assert subj.count("\n# CyberOS Product Baseline v0.10\n") == 1
subj = subj.replace("\n# CyberOS Product Baseline v0.10\n", "\n# CyberOS Product Baseline v0.11\n", 1)

back = subj.replace("version: 0.11\n", "version: 0.10\n", 1).replace("v0.10 accepted subject sha256 " + PSHA + "; ", "", 1).replace(RS, "", 1)
back = back.replace("\n# CyberOS Product Baseline v0.11\n", "\n# CyberOS Product Baseline v0.10\n", 1)
for _, _, t in sorted(ins, key=lambda x: -len(x[2])):
    assert back.count(t) >= 1, t[:60]
    back = back.replace(t, "", 1)
assert hashlib.sha256(back.encode()).hexdigest() == PSHA, "not additive"

body = subj.encode()
sha, nbytes = hashlib.sha256(body).hexdigest(), len(body)
B, E = "<!-- BEGIN ACCEPTED SUBJECT: BASELINE-SDD-001 v0.11 -->", "<!-- END ACCEPTED SUBJECT: BASELINE-SDD-001 v0.11 -->"
head = f"""---
id: BASELINE-SDD-001
version: 0.11
status: draft - merged full text prepared for acceptance; not accepted
owner: Stephen Cheng
prepared: 2026-12-13
derives_from: v0.10 (docs/product/baseline-v0.10.md, sha256 {PSHA}, DEC-431)
revision_scope: part A - DEC-497, DEC-499, DEC-500, DEC-501, DEC-503, a GOD holder acts as Stephen, D-080 and D-081; part B - DEC-427, DEC-429, DEC-430, DEC-503, DEC-507, GOD as developer mode, D-082 and D-083 (docs/product/baseline-v0.11-draft.md)
subject_sha256: {sha}
subject_bytes: {nbytes}
---

# Product Baseline v0.11 - merged text for acceptance

**Not accepted.** This file holds v0.10's frozen subject with the additive v0.11 deltas inserted and nothing removed; the readable list of the deltas is `docs/product/baseline-v0.11-draft.md`, and the script that merged them, with its check that removing them gives v0.10 back byte for byte, is `sdd/records/evidence/baseline/v011-merge-2026-12-13/merge_v011.py`. Stephen accepts it by a statement naming the subject's SHA-256 above and confirming the proposals marked P. Acceptance is not Gate 1 and authorizes no implementation, provisioning, spending, release, push, merge or deployment.

## Frozen subject

"""
open(f"{ROOT}/docs/product/baseline-v0.11.md", "w", encoding="utf-8").write(head + B + "\n" + subj + E + "\n")
print(nbytes, sha, len(ins))
