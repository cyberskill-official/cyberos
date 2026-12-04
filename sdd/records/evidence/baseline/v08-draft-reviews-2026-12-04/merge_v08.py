"""Build docs/product/baseline-v0.8.md from the accepted v0.7 subject plus the v0.8 deltas of the draft.

Additive only: every insertion is checked to land exactly once, and the script verifies afterwards that
deleting the inserted text gives back v0.7's subject byte for byte.
"""
import hashlib, re, sys

ROOT = sys.argv[1]
V7SHA = "dd4b0f0bdc7d95a38d50658bd430573a55fd4d89301fa361f9858a0f70c2639e"
V7 = open(f"{ROOT}/docs/product/baseline-v0.7.md", encoding="utf-8").read()
DRAFT = open(f"{ROOT}/docs/product/baseline-v0.8-draft.md", encoding="utf-8").read()
B7, E7 = "<!-- BEGIN ACCEPTED SUBJECT: BASELINE-SDD-001 v0.7 -->", "<!-- END ACCEPTED SUBJECT: BASELINE-SDD-001 v0.7 -->"
subj = V7[V7.index(B7) + len(B7) + 1:V7.index(E7)]
assert hashlib.sha256(subj.encode()).hexdigest() == V7SHA

inserted = []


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
    return [l for l in section(title).splitlines() if l.startswith("| ") and not l.startswith("| ID") and not l.startswith("| Where") and not l.startswith("|---")]


clauses = {r.split(" | ")[0][2:]: r.split(" | ")[1].rstrip(" |") for r in table_rows("3. Qualifying clauses appended to v0.7 sentences")}
cl = lambda key: " " + clauses.pop(key)

fm_old = "---\nid: BASELINE-SDD-001\nversion: 0.7\nstatus: pending-acceptance\nderives_from: "
assert subj.count(fm_old) == 1
subj = subj.replace(fm_old, "---\nid: BASELINE-SDD-001\nversion: 0.8\nstatus: pending-acceptance\nderives_from: v0.7 accepted subject sha256 " + V7SHA + "; ", 1)
RS = "; v0.8: D-067 to D-074, channels, improvement notes, entitlement, update notices, the install contract, versions and EVOLVE scopes (DEC-371 to DEC-374, DEC-377, DEC-379; docs/product/baseline-v0.8-draft.md)"
rs = re.search(r"^revision_scope: .*$", subj, re.M)
subj = subj[:rs.end()] + RS + subj[rs.end():]
assert subj.count("\n# CyberOS Product Baseline v0.7\n") == 1
subj = subj.replace("\n# CyberOS Product Baseline v0.7\n", "\n# CyberOS Product Baseline v0.8\n", 1)

v7note = re.search(r"^\*\*Revision v0\.7 \(2026-12-03\)\.\*\*.*$", subj, re.M).group(0)
after(v7note, "\n\n**Revision v0.8 (2026-12-04).** Identical to accepted v0.7 except the additive deltas drafted in `docs/product/baseline-v0.8-draft.md` under DEC-371 to DEC-374, DEC-377 and DEC-379: new decisions D-067 to D-074 (§2); qualifying clauses appended to D-004, D-027, D-032, D-033, D-035, D-044, D-047, D-049, D-050, D-053, D-054, D-055, D-060, D-061 and D-065 (§2), to sentences of §3 and §6, to four items of the non-goals of 1.0 (§6), to AC-DIST-01, AC-DIST-07, AC-MOD-02, AC-MOD-03 and AC-EVO-02 (§9) and to U-12 and U-50 (§10); a new subsection at the end of §6; new criteria (§9) and risks R-57 to R-61 (§11). No sentence of v0.7 is removed.")

def row(rid):
    r = re.search(r"^\| " + re.escape(rid) + r" \|.*$", subj, re.M).group(0)
    assert r.endswith(" |")
    return r[:-2]


def line(start):
    return re.search(r"^" + re.escape(start) + r".*$", subj, re.M).group(0)


for d in ["004", "027", "032", "033", "035", "044", "047", "049", "050", "053", "054", "055", "060", "061"]:
    after(row(f"D-{d}"), cl(f"D-{d}, consequence cell"))
d066 = re.search(r"^\| D-066 \|.*$", subj, re.M).group(0)
after(d066, "\n" + "\n".join(table_rows("2. New decisions (§2 of the baseline)")))
for rid, key in [("AC-DIST-07", "§9, AC-DIST-07, criterion cell"), ("AC-DIST-01", "§9, AC-DIST-01, criterion cell"),
                 ("AC-MOD-02", "§9, AC-MOD-02, criterion cell"), ("AC-EVO-02", "§9, AC-EVO-02, criterion cell"),
                 ("U-12", "§10, U-12, answer cell"), ("AC-MOD-03", "§9, AC-MOD-03, criterion cell"), ("U-50", "§10, U-50, answer cell")]:
    after(row(rid), cl(key))
PHRASES = [
    ("AI has no admission, permission, approval or acceptance authority.", '§3, "AI has no admission, permission, approval or acceptance authority."'),
    ("Answers support as the licence terms provide (U-11)", '§6 who runs what, the CyberSkill row, "Answers support as the licence terms provide (U-11)"'),
    ("nothing in the application checks a licence (U-12 A).", '§6 licence subsection, "nothing in the application checks a licence (U-12 A)."'),
    ("**No licence term is stated or implied by this baseline.**", '§6 licence subsection, "No licence term is stated or implied by this baseline."'),
    ("no telemetry, no licence check-in, no update ping. CyberSkill gets no credential.", '§6 data subsection, "no telemetry, no licence check-in, no update ping. CyberSkill gets no credential."'),
    ("what the customer may do with the software after a licence ends is for the terms (U-11, open).", '§6 data subsection, "what the customer may do with the software after a licence ends is for the terms (U-11, open)."'),
    ("D-033 holds: no telemetry and no CyberSkill endpoint.", '§6 shells subsection, "D-033 holds: no telemetry and no CyberSkill endpoint."'),
    ("DEC-305 says the month it is published, Stephen to\nconfirm).", '§6 release names subsection, "DEC-305 says the month it is published, Stephen to confirm)."'),
    ("\"1.0.0\" stays the milestone's name (DEC-220); existing tags are not renamed.", '§6 release names subsection, ""1.0.0" stays the milestone\'s name (DEC-220); existing tags are not renamed."'),
    ("Existing tags are not renamed; the new names sort above all of them.", "§6 release names subsection, item 11"),
    ("S switches the module on to read.", '§6 module switch subsection, "S switches the module on to read."'),
    ("and keeps a\n  history (proposal 30).", '§6 module switch subsection, "and keeps a history (proposal 30)."'),
    ("notices are off until configured (U-16 B, U-23 B).", '§6 module switch subsection, "notices are off until configured (U-16 B, U-23 B)."'),
    ("5. **EVOLVE is off in a fresh and in an upgraded installation until S switches it on; SDD is on** (D-047).", "§6, v0.6 proposal 5"),
    ("The role carries no restriction: no list of excluded rules, no wait for anyone other than the act's approver, no second approval.", 'D-065, "The role carries no restriction: no list of excluded rules, no wait for anyone other than the act\'s approver, no second approval."'),
    ("and answers for it, and a record that keeps both.", '§3 GOD subsection, "and answers for it, and a record that keeps both."'),
    ("customer chooses to share it).", '§6, v0.6 proposal 17, "customer chooses to share it)."'),
    ("One orchestrator owns the loop and holds the lease", '§6 EVOLVE subsection, "One orchestrator owns the loop and holds the lease"'),
    ("S has a kill switch per repository", '§6 EVOLVE subsection, "S has a kill switch per repository"'),
    ("The rules file holds three ceilings in US dollars: for one round, for one week and for one month.", '§6 EVOLVE subsection, "The rules file holds three ceilings in US dollars: for one round, for one week and for one month."'),
]
for anchor, key in PHRASES:
    c = clauses.pop(key)
    after(anchor, c if c.startswith(".") else " " + c)
for start, key in [("- Other CyberOS modules, and API, CLI or MCP distribution channels", '§6 non-goals of 1.0, the "API, CLI or MCP distribution channels" item'),
                   ("- CyberSkill access to, operation of, or telemetry from customer installations.", '§6 non-goals of 1.0, the "CyberSkill access to, operation of, or telemetry from customer installations" item'),
                   ("- Sign-in other than Google work accounts", '§6 non-goals of 1.0, the "Sign-in other than Google work accounts" item'),
                   ("- Any change to the gates, GOD integrity limits", '§6 non-goals of 1.0, the "GOD integrity limits" item')]:
    after(line(start), cl(key))
assert not clauses, clauses

sub4 = section("4. New subsection at the end of §6: Channels, notes, entitlement and versions - v0.8 (D-067 to D-074)")
after(subj[:subj.index("\n## 7. Independently optional toolkits")].rstrip("\n").rsplit("\n", 1)[1],
      "\n\n### Channels, notes, entitlement and versions - v0.8 (D-067 to D-074)\n\n" + sub4)

g5 = re.search(r"^\| AC-GOD-05 \|.*$", subj, re.M).group(0)
after(g5, "\n\n### Channels, notes and entitlement criteria - v0.8 (proposed, P)\n\n" + section("5. New criteria (§9): channels, notes and entitlement - v0.8 (proposed, P)"))
r56 = re.search(r"^\| R-56 \|.*$", subj, re.M).group(0)
after(r56, "\n" + "\n".join(table_rows("6. New risks (§11)")))

back = subj
for t in inserted:
    assert back.count(t) == 1, t[:60]
    back = back.replace(t, "", 1)
back = back.replace("version: 0.8\n", "version: 0.7\n", 1).replace("v0.7 accepted subject sha256 " + V7SHA + "; ", "", 1).replace(RS, "", 1)
back = back.replace("\n# CyberOS Product Baseline v0.8\n", "\n# CyberOS Product Baseline v0.7\n", 1)
assert hashlib.sha256(back.encode()).hexdigest() == V7SHA, "not additive"

body = subj.encode()
sha, n = hashlib.sha256(body).hexdigest(), len(body)
B8, E8 = "<!-- BEGIN ACCEPTED SUBJECT: BASELINE-SDD-001 v0.8 -->", "<!-- END ACCEPTED SUBJECT: BASELINE-SDD-001 v0.8 -->"
head = f"""---
id: BASELINE-SDD-001
version: 0.8
status: draft - merged full text prepared for acceptance; not accepted
owner: Stephen Cheng
prepared: 2026-12-04
derives_from: v0.7 (docs/product/baseline-v0.7.md, sha256 {V7SHA}, tag baseline-v0.7-accepted, DEC-358)
revision_scope: DEC-371 to DEC-374, DEC-377, DEC-379 - channels, improvement notes, entitlement, update notices, the install contract, versions and EVOLVE scopes, D-067 to D-074 (docs/product/baseline-v0.8-draft.md)
subject_sha256: {sha}
subject_bytes: {n}
---

# Product Baseline v0.8 - merged text for acceptance

**Not accepted.** This file holds v0.7's frozen subject with the additive v0.8 deltas inserted and nothing removed; the readable list of the deltas is `docs/product/baseline-v0.8-draft.md`. Stephen accepts it by a statement naming the subject's SHA-256 above and confirming the proposals marked P. Acceptance is not Gate 1 and authorizes no implementation, provisioning, spending, release, push or deployment.

## Frozen subject

"""
open(f"{ROOT}/docs/product/baseline-v0.8.md", "w", encoding="utf-8").write(head + B8 + "\n" + subj + E8 + "\n")
print(n, sha)
