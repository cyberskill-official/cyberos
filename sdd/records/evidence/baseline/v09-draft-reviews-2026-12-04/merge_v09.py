"""Build docs/product/baseline-v0.9.md from the accepted v0.8 subject plus the v0.9 deltas of the draft.

Additive only: every insertion is checked to land exactly once, and the script verifies afterwards that
deleting the inserted text gives back v0.8's subject byte for byte.
"""
import hashlib, re, sys

ROOT = sys.argv[1]
PSHA = "381a2830ed596611edeeae064f26abf56670cf2a1ad122e2429963607189d62d"
PREV = open(f"{ROOT}/docs/product/baseline-v0.8.md", encoding="utf-8").read()
DRAFT = open(f"{ROOT}/docs/product/baseline-v0.9-draft.md", encoding="utf-8").read()
BP, EP = "<!-- BEGIN ACCEPTED SUBJECT: BASELINE-SDD-001 v0.8 -->", "<!-- END ACCEPTED SUBJECT: BASELINE-SDD-001 v0.8 -->"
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
    r = re.search(r"^\| " + re.escape(rid) + r" \|.*$", subj, re.M).group(0)
    assert r.endswith(" |")
    return r[:-2]


clauses = {r.split(" | ")[0][2:]: r.split(" | ")[1].rstrip(" |") for r in table_rows("3. Qualifying clauses appended to v0.8 sentences")}
cl = lambda key: " " + clauses.pop(key)

fm_old = "---\nid: BASELINE-SDD-001\nversion: 0.8\nstatus: pending-acceptance\nderives_from: "
assert subj.count(fm_old) == 1
subj = subj.replace(fm_old, "---\nid: BASELINE-SDD-001\nversion: 0.9\nstatus: pending-acceptance\nderives_from: v0.8 accepted subject sha256 " + PSHA + "; ", 1)
RS = "; v0.9: D-075 to D-077, the agent account, the approval inbox and the runner contract (DEC-381, DEC-382; docs/product/baseline-v0.9-draft.md)"
rs = re.search(r"^revision_scope: .*$", subj, re.M)
subj = subj[:rs.end()] + RS + subj[rs.end():]
assert subj.count("\n# CyberOS Product Baseline v0.8\n") == 1
subj = subj.replace("\n# CyberOS Product Baseline v0.8\n", "\n# CyberOS Product Baseline v0.9\n", 1)

note = re.search(r"^\*\*Revision v0\.8 \(2026-12-04\)\.\*\*.*$", subj, re.M).group(0)
after(note, "\n\n**Revision v0.9 (2026-12-04).** Identical to accepted v0.8 except the additive deltas drafted in `docs/product/baseline-v0.9-draft.md` under DEC-381 and DEC-382: new decisions D-075 to D-077 (§2); qualifying clauses appended to D-001, D-004, D-020, D-023, D-046, D-050, D-061 and D-068 (§2), to two sentences of §1, to the people paragraph and v0.7's proposal 6 (§3), to the key-source and module-core subsections and the hosting item of the non-goals of 1.0 (§6), to the excluded items of §8 and to AC-01 (§9); a new subsection at the end of §6; new criteria (§9) and risks R-62 to R-64 (§11). No sentence of v0.8 is removed.")

for d in ["001", "004", "020", "023", "050"]:
    after(row(f"D-{d}"), cl(f"D-{d}, consequence cell"))
after("Coding/testing remain external.", cl("§9, AC-01, criterion cell"))
after(re.search(r"^\| D-074 \|.*$", subj, re.M).group(0), "\n" + "\n".join(table_rows("2. New decisions (§2 of the baseline)")))
for anchor, key in [
    ("The CLI and both MCP forms act with a paired credential per person and device.", 'D-068, "The CLI and both MCP forms act with a paired credential per person and device."'),
    ("Coding, generation and test execution remain external.", '§1, "Coding, generation and test execution remain external."'),
    ("bidirectional artifact/result ingestion is not included.", '§1, "bidirectional artifact/result ingestion is not included."'),
    ("prior product functionality/data and unspecified additional CyberOS modules.", '§8, the initially excluded items, "automated Git/CI result ingestion, general structured result import, ... unspecified additional CyberOS modules."'),
    ("AI has no admission, permission, approval or acceptance authority.", '§3, "AI has no admission, permission, approval or acceptance authority."'),
    ("Context selection (D-021). AI has no authority (D-004).", '§6 key-source subsection, "Context selection (D-021). AI has no authority (D-004)."'),
    ("No start of a round, no answer and no approval from the application in the first release.", 'D-061, "No start of a round, no answer and no approval from the application in the first release."'),
    ("BRAIN, OBSERVER and LUMI are working names of a recorded direction (DEC-330) and nothing in this baseline decides them.", 'D-046, "BRAIN, OBSERVER and LUMI are working names of a recorded direction (DEC-330) and nothing in this baseline decides them."'),
    ("stream and the read operations is decided with that module's baseline.", '§6 module-core subsection, "stream and the read operations is decided with that module\'s baseline."'),
    ("- Hosting other than the customer's own Supabase Cloud and Vercel projects (U-07 A). Air-gapped installs.", '§6 non-goals of 1.0, the "Hosting other than the customer\'s own Supabase Cloud and Vercel projects" item'),
    ("until constitution v0.11 is adopted, no agent session holds it.", '§3 GOD subsection, v0.7 proposal 6, "until constitution v0.11 is adopted, no agent session holds it."'),
]:
    after(anchor, cl(key))
assert not clauses, clauses

sub = section("4. New subsection at the end of §6: Working through CyberOS - v0.9 (D-075 to D-077)")
after(subj[:subj.index("\n## 7. Independently optional toolkits")].rstrip("\n").rsplit("\n", 1)[1],
      "\n\n### Working through CyberOS - v0.9 (D-075 to D-077)\n\n" + sub)
after(re.search(r"^\| AC-UPD-01 \|.*$", subj, re.M).group(0), "\n\n### Working through CyberOS criteria - v0.9 (proposed, P)\n\n" + section("5. New criteria (§9): working through CyberOS - v0.9 (proposed, P)"))
after(re.search(r"^\| R-61 \|.*$", subj, re.M).group(0), "\n" + "\n".join(table_rows("6. New risks (§11)")))

back = subj
for t in inserted:
    assert back.count(t) == 1, t[:60]
    back = back.replace(t, "", 1)
back = back.replace("version: 0.9\n", "version: 0.8\n", 1).replace("v0.8 accepted subject sha256 " + PSHA + "; ", "", 1).replace(RS, "", 1)
back = back.replace("\n# CyberOS Product Baseline v0.9\n", "\n# CyberOS Product Baseline v0.8\n", 1)
assert hashlib.sha256(back.encode()).hexdigest() == PSHA, "not additive"

body = subj.encode()
sha, n = hashlib.sha256(body).hexdigest(), len(body)
B, E = "<!-- BEGIN ACCEPTED SUBJECT: BASELINE-SDD-001 v0.9 -->", "<!-- END ACCEPTED SUBJECT: BASELINE-SDD-001 v0.9 -->"
head = f"""---
id: BASELINE-SDD-001
version: 0.9
status: draft - merged full text prepared for acceptance; not accepted
owner: Stephen Cheng
prepared: 2026-12-04
derives_from: v0.8 (docs/product/baseline-v0.8.md, sha256 {PSHA}, tag baseline-v0.8-accepted, DEC-380)
revision_scope: DEC-381, DEC-382 - the agent account, the approval inbox and the runner contract, D-075 to D-077 (docs/product/baseline-v0.9-draft.md)
subject_sha256: {sha}
subject_bytes: {n}
---

# Product Baseline v0.9 - merged text for acceptance

**Not accepted.** This file holds v0.8's frozen subject with the additive v0.9 deltas inserted and nothing removed; the readable list of the deltas is `docs/product/baseline-v0.9-draft.md`. Stephen accepts it by a statement naming the subject's SHA-256 above and confirming the proposals marked P. Acceptance is not Gate 1 and authorizes no implementation, provisioning, spending, release, push or deployment.

## Frozen subject

"""
open(f"{ROOT}/docs/product/baseline-v0.9.md", "w", encoding="utf-8").write(head + B + "\n" + subj + E + "\n")
print(n, sha)
