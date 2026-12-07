"""Build docs/product/baseline-v0.10.md from the accepted v0.9 subject plus the v0.10 deltas of the draft.

The same procedure as merge_v09.py. Additive only: every insertion is checked to land exactly once, and the
script verifies afterwards that deleting the inserted text gives back v0.9's subject byte for byte.
Usage: python3 merge_v010.py <repo root>
"""
import hashlib, re, sys

ROOT = sys.argv[1]
PSHA = "8e47644904d9cff91ea5db5b6f890f07bd598bd1f108cd2e46fcc6649b0ff9ef"
PREV = open(f"{ROOT}/docs/product/baseline-v0.9.md", encoding="utf-8").read()
DRAFT = open(f"{ROOT}/docs/product/baseline-v0.10-draft.md", encoding="utf-8").read()
BP, EP = "<!-- BEGIN ACCEPTED SUBJECT: BASELINE-SDD-001 v0.9 -->", "<!-- END ACCEPTED SUBJECT: BASELINE-SDD-001 v0.9 -->"
subj = PREV[PREV.index(BP) + len(BP) + 1:PREV.index(EP)]
assert hashlib.sha256(subj.encode()).hexdigest() == PSHA
inserted = []


def after(anchor, text):
    global subj
    assert subj.count(anchor) == 1, (anchor[:80], subj.count(anchor))
    i = subj.index(anchor) + len(anchor)
    subj = subj[:i] + text + subj[i:]
    inserted.append(text)


def section(title):
    m = re.search(r"^## " + re.escape(title) + r"\n(.*?)(?=^## )", DRAFT, re.S | re.M)
    return m.group(1).strip("\n")


def table_rows(title):
    return [l for l in section(title).splitlines() if l.startswith("| ") and not l.startswith("| ID") and not l.startswith("| Where") and not l.startswith("|---")]


def row(rid):
    return re.search(r"^\| " + re.escape(rid) + r" \|.*$", subj, re.M).group(0)


clauses = {r.split(" | ")[0][2:]: r.split(" | ")[1].rstrip(" |") for r in table_rows("3. Qualifying clauses appended to v0.9 sentences")}
key_of = lambda prefix: [k for k in clauses if k.startswith(prefix)]


def sentence(prefix, anchor):
    ks = key_of(prefix)
    assert len(ks) == 1, (prefix, ks)
    after(anchor, " " + clauses.pop(ks[0]))


def cell(prefix, anchor):
    ks = key_of(prefix)
    assert len(ks) == 1, (prefix, ks)
    after(anchor, ". " + clauses.pop(ks[0]).rstrip("."))


fm_old = "---\nid: BASELINE-SDD-001\nversion: 0.9\nstatus: pending-acceptance\nderives_from: "
assert subj.count(fm_old) == 1
subj = subj.replace(fm_old, "---\nid: BASELINE-SDD-001\nversion: 0.10\nstatus: pending-acceptance\nderives_from: v0.9 accepted subject sha256 " + PSHA + "; ", 1)
RS = "; v0.10: D-078 and D-079, the agent merge path (DEC-424, DEC-425, DEC-428, DEC-429, DEC-430; docs/product/baseline-v0.10-draft.md)"
rs = re.search(r"^revision_scope: .*$", subj, re.M)
subj = subj[:rs.end()] + RS + subj[rs.end():]
assert subj.count("\n# CyberOS Product Baseline v0.9\n") == 1
subj = subj.replace("\n# CyberOS Product Baseline v0.9\n", "\n# CyberOS Product Baseline v0.10\n", 1)

note = re.search(r"^\*\*Revision v0\.9 \(2026-12-04\)\.\*\*.*$", subj, re.M).group(0)
after(note, "\n\n**Revision v0.10 (2026-12-07).** Identical to accepted v0.9 except the additive deltas drafted in `docs/product/baseline-v0.10-draft.md` under DEC-424, DEC-425, DEC-428, DEC-429 and DEC-430: new decisions D-078 and D-079 (§2); qualifying clauses appended to D-064 (two places) and D-077 (two places) (§2), to the gates item of the non-goals of 1.0 and to proposal 35's paragraph (§6), to AC-MOD-07 (§9), to U-57 (§10) and to R-62 (§11); a new subsection at the end of §6; new criteria (§9) and risks R-65 to R-70 (§11). No sentence of v0.9 is removed.")

sentence('D-064, "While it is off', "is outside that rule (proposal 35).")
cell("D-064, the decision cell", "exempt authors included (U-57 B, DEC-340)")
cell("U-57, the answer cell", "where the owner is exempt, one person turns the gate off alone")
sentence('D-077, "pushes branches only"', "before its next push, merge or record write.")
sentence('D-077, "never a right to change rulesets"', "(v0.9 proposal 7: no database credential that can push, staging included).")
cell("R-62, the mitigation cell", "no ruleset right; the stop switch and the caps; tokens revocable at once")
sentence("AC-MOD-07,", "`review.approval_optional_authors` it passes with none (U-57 B).")
sentence("§6 non-goals of 1.0, the gates item", "`sdd/kit.py` and its workflows (D-064; proposal 35).")
sentence('§6, "What stays checked while off', "what it enforces and who judges it.")
assert not clauses, clauses

after(row("D-077"), "\n" + "\n".join(table_rows("2. New decisions (§2 of the baseline)")))
sub = section("4. New subsection at the end of §6: The agent merge path - v0.10 (D-078, D-079)")
after(subj[:subj.index("\n## 7. Independently optional toolkits")].rstrip("\n").rsplit("\n", 1)[1],
      "\n\n### The agent merge path - v0.10 (D-078, D-079)\n\n" + sub)
after(row("AC-RUN-01"), "\n\n### The agent merge path criteria - v0.10 (proposed, P)\n\n" + section("5. New criteria (§9): the agent merge path - v0.10 (proposed, P)"))
after(row("R-64"), "\n" + "\n".join(table_rows("6. New risks (§11)")))

back = subj
for t in inserted:
    assert back.count(t) == 1, t[:60]
    back = back.replace(t, "", 1)
back = back.replace("version: 0.10\n", "version: 0.9\n", 1).replace("v0.9 accepted subject sha256 " + PSHA + "; ", "", 1).replace(RS, "", 1)
back = back.replace("\n# CyberOS Product Baseline v0.10\n", "\n# CyberOS Product Baseline v0.9\n", 1)
assert hashlib.sha256(back.encode()).hexdigest() == PSHA, "not additive"

body = subj.encode()
sha, n = hashlib.sha256(body).hexdigest(), len(body)
B, E = "<!-- BEGIN ACCEPTED SUBJECT: BASELINE-SDD-001 v0.10 -->", "<!-- END ACCEPTED SUBJECT: BASELINE-SDD-001 v0.10 -->"
head = f"""---
id: BASELINE-SDD-001
version: 0.10
status: draft - merged full text prepared for acceptance; not accepted
owner: Stephen Cheng
prepared: 2026-12-07
derives_from: v0.9 (docs/product/baseline-v0.9.md, sha256 {PSHA}, DEC-383)
revision_scope: DEC-424, DEC-425, DEC-428, DEC-429, DEC-430 - the agent merge path, D-078 and D-079 (docs/product/baseline-v0.10-draft.md)
subject_sha256: {sha}
subject_bytes: {n}
---

# Product Baseline v0.10 - merged text for acceptance

**Not accepted.** This file holds v0.9's frozen subject with the additive v0.10 deltas inserted and nothing removed; the readable list of the deltas is `docs/product/baseline-v0.10-draft.md`, and the script that merged them, with its check that removing them gives v0.9 back byte for byte, is `sdd/records/evidence/baseline/v010-merge-2026-12-07/merge_v010.py`. Stephen accepts it by a statement naming the subject's SHA-256 above and confirming the proposals marked P. Acceptance is not Gate 1 and authorizes no implementation, provisioning, spending, release, push, merge or deployment.

## Frozen subject

"""
open(f"{ROOT}/docs/product/baseline-v0.10.md", "w", encoding="utf-8").write(head + B + "\n" + subj + E + "\n")
print(n, sha)
