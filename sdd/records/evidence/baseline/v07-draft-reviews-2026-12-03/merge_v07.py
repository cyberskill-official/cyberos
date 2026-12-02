"""Build docs/product/baseline-v0.7.md from the accepted v0.6 subject plus the v0.7 deltas of the draft.

Additive only: every insertion is checked to land exactly once, and the script verifies afterwards that
deleting the inserted text gives back v0.6's subject byte for byte.
"""
import hashlib, re, sys

ROOT = sys.argv[1]
V6 = open(f"{ROOT}/docs/product/baseline-v0.6.md", encoding="utf-8").read()
DRAFT = open(f"{ROOT}/docs/product/baseline-v0.7-draft.md", encoding="utf-8").read()
B6, E6 = "<!-- BEGIN ACCEPTED SUBJECT: BASELINE-SDD-001 v0.6 -->", "<!-- END ACCEPTED SUBJECT: BASELINE-SDD-001 v0.6 -->"
subj = V6[V6.index(B6) + len(B6) + 1:V6.index(E6)]
assert hashlib.sha256(subj.encode()).hexdigest() == "422033b3491710fbf618f19f18f8d2037c27861cd74db91a99d0bac7ec7e553d"

inserted = []  # (anchor_after_which, text) applied in order; each anchor must be unique


def after(anchor, text):
    global subj
    n = subj.count(anchor)
    assert n == 1, (anchor[:80], n)
    i = subj.index(anchor) + len(anchor)
    subj = subj[:i] + text + subj[i:]
    inserted.append(text)


def section(title):
    m = re.search(r"^## " + re.escape(title) + r"\n(.*?)(?=^## )", DRAFT, re.S | re.M)
    return m.group(1).strip("\n")


def table_rows(title):
    return [l for l in section(title).splitlines() if l.startswith("| ") and not l.startswith("| ID") and not l.startswith("|---")]


clauses = {r.split(" | ")[0][2:]: r.split(" | ")[1].rstrip(" |") for r in table_rows("3. Qualifying clauses appended to v0.6 sentences")}
cl = lambda key: " " + clauses[key]

# frontmatter of the subject
fm_old = "---\nid: BASELINE-SDD-001\nversion: 0.6\nstatus: pending-acceptance\nderives_from: "
assert subj.count(fm_old) == 1
subj = subj.replace(fm_old, "---\nid: BASELINE-SDD-001\nversion: 0.7\nstatus: pending-acceptance\nderives_from: v0.6 accepted subject sha256 422033b3491710fbf618f19f18f8d2037c27861cd74db91a99d0bac7ec7e553d; ", 1)
rs = re.search(r"^revision_scope: .*$", subj, re.M)
subj = subj[:rs.end()] + "; v0.7: D-065 and D-066, GOD over every rule and the append-only GOD record (DEC-350, DEC-352, DEC-357; docs/product/baseline-v0.7-draft.md)" + subj[rs.end():]
assert subj.count("\n# CyberOS Product Baseline v0.6\n") == 1
subj = subj.replace("\n# CyberOS Product Baseline v0.6\n", "\n# CyberOS Product Baseline v0.7\n", 1)

# revision note after the v0.6 note
v6note = re.search(r"^\*\*Revision v0\.6 \(2026-11-29\)\.\*\*.*$", subj, re.M).group(0)
after(v6note, "\n\n**Revision v0.7 (2026-12-03).** Identical to accepted v0.6 except the additive deltas drafted in `docs/product/baseline-v0.7-draft.md` under DEC-350 and DEC-352, with Stephen's answers to its inputs (DEC-357): new decisions D-065 and D-066 (§2); qualifying clauses appended to D-004, D-026 and D-027 (§2), the people paragraph, the U-04 paragraph's membership sentence, the GOD paragraph, the record sentence of the identity-check paragraph, the self-hosted paragraph and the \"Does not change\" sentence of the first-day subsection (§3), the organization's setting and the \"Does not change\" paragraph of the team-size subsection (§4), both \"Does not change\" paragraphs of the self-hosted subsection, the key-source subsection's \"Does not change\" paragraph, one non-goal of 1.0, and the module switch's \"Does not change\" paragraph and module publication's event stream (§6); a new subsection at the end of §3 with proposals 1 to 6; AC-TEAM-06 and criteria AC-GOD-01 to AC-GOD-05 (§9); inputs U-59 and U-60 with their answers (DEC-357; §10); risks R-54 to R-56 (§11). No sentence of v0.6 is removed.")

# §2 rows
d004 = re.search(r"^\| D-004 \|.*$", subj, re.M).group(0)
assert d004.endswith(" |")
after(d004[:-2], cl("D-004, consequence cell"))
d026 = re.search(r"^\| D-026 \|.*$", subj, re.M).group(0)
after(d026[:-2], cl("D-026, consequence cell"))
d064 = re.search(r"^\| D-064 \|.*$", subj, re.M).group(0)
after(d064, "\n" + "\n".join(table_rows("2. New decisions (§2 of the baseline)")))

# §3
after("Membership remains necessary for project content access/export, including for Stephen; administrative status does not override project privacy.", cl('§3, the U-04 paragraph, "Membership remains necessary for project content access/export, including for Stephen; administrative status does not override project privacy."'))
people = re.search(r"^Stephen admits pilot users, appoints/replaces.*$", subj, re.M).group(0)
after(people, cl('§3, the people paragraph ("Stephen admits pilot users ...")'))
after("Record human actor/time, immutable decision subject and qualifying review; retries must not invent extra decisions.", cl('§3, "Record human actor/time, immutable decision subject and qualifying review; retries must not invent extra decisions."'))
godpara = re.search(r"^\*\*GOD\*\* is an organization-level role.*$", subj, re.M).group(0)
after(godpara, cl("§3, the GOD paragraph"))
shpara = re.search(r"^\*\*Self-hosted installations \(v0\.3\)\.\*\*.*$", subj, re.M).group(0)
after(shpara, cl("§3, the self-hosted paragraph"))
after("rule. The GOD integrity limits (D-026).", cl('§3 first-day subsection, "The GOD integrity limits (D-026)."'))
sub4 = section("4. New subsection at the end of §3: GOD over every rule - v0.7 (D-065, D-066)")
after(subj[:subj.index("\n## 4. Lifecycle, gates and change rules")].rstrip("\n").rsplit("\n", 1)[1],
      "\n\n### GOD over every rule - v0.7 (D-065, D-066)\n\n" + sub4)

# §6
after("No AI or service identity is ever S or GOD (§3).", cl('§6 self-hosted subsection, "No AI or service identity is ever S or GOD (§3)."'))
ng = re.search(r"^- Any change to the gates, GOD integrity limits.*$", subj, re.M).group(0)
after(ng, cl('§6 non-goals of 1.0, the "GOD integrity limits" item'))
after("GOD overrides nothing of EVOLVE.", cl('§6 module-core subsection, the module switch (D-047), "GOD overrides nothing of EVOLVE."'))
after("holds no role in it (DEC-157 A)", cl('D-027, decision cell, "holds no role in it (DEC-157 A)"'))
after("attribution (U-06 A), the GOD role and its limits (D-026), the\noverride list", cl('§4 team-size subsection, "the GOD role and its limits (D-026), the override list"'))
sh = re.search(r"^\*\*Does not change\.\*\* The two human gates, own-contribution review \(D-006, U-06\), integrity rules.*$", subj, re.M).group(0)
after(sh, cl('§6 self-hosted subsection, the first "Does not change" paragraph'))
after("Context selection (D-021). AI has no authority (D-004).", cl('§6 key-source subsection, "AI has no authority (D-004)."'))
after("an event is never changed or removed.", cl("§6 module-core subsection, module publication (D-048), the event stream's \"an event is never changed or removed.\""))

after("a gate takes one. No second override is added.", cl("§4 team-size subsection, the organization's setting, \"No second override is added.\""))
t6 = re.search(r"^\| AC-TEAM-06 \|.*$", subj, re.M).group(0)
after(t6[:-2], cl("§9, AC-TEAM-06, criterion cell"))
# §10 open inputs after U-58
u58 = re.search(r"^\| U-58 \|.*$", subj, re.M).group(0)
rows = []
for l in section("4a. Inputs answered before acceptance (§10)").splitlines():
    if l.startswith("| U-"):
        c = [x.strip() for x in l.strip().strip("|").split(" | ")]
        rows.append(f"| {c[0]} | {c[1]} | **A** (v0.7, DEC-357). Options as asked: {c[2]} Recommendation: {c[3]} |")
assert len(rows) == 2
after(u58, "\n" + "\n".join(rows))

# §9 criteria after the AC-EVO table
evo24 = re.search(r"^\| AC-EVO-24 \|.*$", subj, re.M).group(0)
crit = section("5. New criteria (§9): GOD criteria - v0.7 (proposed, P)")
after(evo24, "\n\n### GOD criteria - v0.7 (proposed, P)\n\n" + crit)

# §11 risks after R-53 (the first, table, occurrence region)
r53 = [m for m in re.finditer(r"^\| R-53 \|.*$", subj, re.M)]
assert len(r53) == 1, len(r53)
after(r53[0].group(0), "\n" + "\n".join(table_rows("6. New risks (§11)")))

# reverse check: removing every insertion gives v0.6 back (frontmatter/title handled separately)
back = subj
for t in inserted:
    assert back.count(t) == 1, t[:60]
    back = back.replace(t, "", 1)
back = back.replace("version: 0.7\n", "version: 0.6\n", 1).replace("v0.6 accepted subject sha256 422033b3491710fbf618f19f18f8d2037c27861cd74db91a99d0bac7ec7e553d; ", "", 1)
back = back.replace("; v0.7: D-065 and D-066, GOD over every rule and the append-only GOD record (DEC-350, DEC-352, DEC-357; docs/product/baseline-v0.7-draft.md)", "", 1)
back = back.replace("\n# CyberOS Product Baseline v0.7\n", "\n# CyberOS Product Baseline v0.6\n", 1)
assert hashlib.sha256(back.encode()).hexdigest() == "422033b3491710fbf618f19f18f8d2037c27861cd74db91a99d0bac7ec7e553d", "not additive"

body = subj.encode()
sha, n = hashlib.sha256(body).hexdigest(), len(body)
B7, E7 = "<!-- BEGIN ACCEPTED SUBJECT: BASELINE-SDD-001 v0.7 -->", "<!-- END ACCEPTED SUBJECT: BASELINE-SDD-001 v0.7 -->"
head = f"""---
id: BASELINE-SDD-001
version: 0.7
status: draft - merged full text prepared for acceptance; not accepted
owner: Stephen Cheng
prepared: 2026-12-03
derives_from: v0.6 (docs/product/baseline-v0.6.md, sha256 422033b3491710fbf618f19f18f8d2037c27861cd74db91a99d0bac7ec7e553d, tag baseline-v0.6-accepted, DEC-341)
revision_scope: DEC-350, DEC-352, DEC-357 - GOD over every rule and the append-only GOD record, D-065 and D-066 (docs/product/baseline-v0.7-draft.md)
subject_sha256: {sha}
subject_bytes: {n}
---

# Product Baseline v0.7 - merged text for acceptance

**Not accepted.** This file holds v0.6's frozen subject with the additive v0.7 deltas inserted and nothing removed; the readable list of the deltas is `docs/product/baseline-v0.7-draft.md`. Stephen accepts it by a statement naming the subject's SHA-256 above. Six proposals in it are marked "Stephen to confirm at acceptance" (proposals 1 to 6 of the new §3 subsection), and two inputs, U-59 and U-60, were answered A and A before acceptance (DEC-357). Acceptance is not Gate 1, not adoption of constitution v0.11, and authorizes no implementation, provisioning, spending, release, push or deployment.

## Frozen subject

"""
open(f"{ROOT}/docs/product/baseline-v0.7.md", "w", encoding="utf-8").write(head + B7 + "\n" + subj + E7 + "\n")
print(n, sha)
