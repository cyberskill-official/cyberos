---
id: REV-SDD-016
title: Revision v0.16 — change manifest and review guide (package candidate 1)
date: 2026-11-11
status: draft package for RV16 and Gate 1; not reviewed or approved
derives_from: DEC-250, DEC-251, DEC-252, DEC-253; REC-AUDIT-005
owner: Stephen Cheng (answers, Gate 1); Claude (analyst, draft); Demo (RV16)
branch: rev/v0.16-2026-11-11
---

# Revision v0.16 — the state-audit gaps (SDD-STATE-01)

The state audit REC-AUDIT-005 (`sdd/records/audit-2026-11-10-state-machines.md`) found seven defects that cannot take the bug path, because the approved specification says nothing about the behaviour (C-33, gap path). DEC-250 puts all seven in one revision. This package states each behaviour in the specification with its criterion, and adds one work package, SDD-STATE-01, to implement them. No code is written before its Gate 1.

## 1. Changes to the approved subject

| File | Change | Source |
|---|---|---|
| `sdd/specs/sdd-first-gui/spec.md` | version 0.10; §2 three permission rows; REQ-J02-07; REQ-J05-08, REQ-J05-09; REQ-AI-13, REQ-AI-14; REQ-SRC-08, REQ-SRC-09; §15 AC-57 to AC-63; §16 one paragraph; §17 one row | DEC-250 to DEC-253; REC-AUDIT-005 |
| `sdd/plan/plan.md` | version 0.15, derives from SPEC v0.10; §6 rows 57 to 63 and a note after the table; new §14 | DEC-250; DEC-248 |
| `sdd/tasks/tasks.md` | version 0.15, derives from SPEC v0.10 and PLAN v0.15; §1 row "v0.16 package"; new §24 SDD-STATE-01 with T-STATE01-01 to -07 | DEC-250 |

Not changed: `sdd/constitution.md` (v0.8), `sdd/plan/architecture.md` (v0.3), `sdd/plan/adr/**`. No earlier requirement, criterion or task is reworded. Three new requirements refine how earlier text reads: REQ-J05-08 changes the condition and the link of the "run awaiting a proof" item of REQ-J01-05 and AC-47; REQ-J02-07 narrows "proposals not yet applied" of REQ-J01-04; REQ-J05-09 adds to REQ-J05-04.

## 2. The seven items

| Finding | Requirement, criterion, task | Whose wording |
|---|---|---|
| H5: any member could take a unit out of generated scope, which removes the Gate 2 regeneration proof | REQ-SRC-08, AC-59, T-STATE01-01 | The audit's decision, drafted by the analyst |
| H6: any member could bind a weaker generation contract to a revision | REQ-SRC-09, AC-60, T-STATE01-02 | The audit's decision as revised by its break-check (the approver for any bound contract) |
| db-discovery-ai-2#2: a pause did not reach a request already queued or running | REQ-AI-13, AC-57, T-STATE01-03 | Stephen, DEC-251 ("A") |
| db-discovery-ai-1#6: a proposal could not be discarded | REQ-J02-07, AC-58, T-STATE01-04 | Stephen, DEC-252 ("A"); the screen's list is the analyst's |
| db-delivery-2#1: no screen records a regeneration proof | REQ-J05-08, AC-61, T-STATE01-05 | Stephen, DEC-253 ("A"); when a run awaits a proof is the analyst's reading |
| db-gates-1#9, #10: two override rules are recorded but honoured by no gate | REQ-J05-09, AC-62, T-STATE01-06 | The audit's decision: screens only, recording unchanged |
| db-discovery-ai-3#7: the organization admin cannot find an attestation to revoke | REQ-AI-14, AC-63, T-STATE01-07 | Drafted by the analyst; the audit recorded the gap only |

## 3. Points the approver should know before Gate 1

These are the analyst's choices, not answers of Stephen's. Gate 1 on this package accepts them; any of them can be changed first.

1. **Proof item (REQ-J05-08).** A run is listed as awaiting a proof only once the latest undecided version of a delivery names it. A run that no delivery names leaves the evidence reviewer's home and is proved by direct request only.
2. **Override rules (REQ-J05-09).** The recorder is unchanged: a rule its subject's gate does not honour can still be recorded by direct request, and only the screens change. The home and page badge keeps the approved format (§13), which reads "overridden" also for such a record; only its detail says that no gate honours it. A first draft refused such recordings on the server; the review found that this went beyond the audit's decision, so it was removed.
3. **Attestation listing (REQ-AI-14).** Limited to S. Members get no new history view; a device's owner keeps the revoke they have today.
4. **Rows already stored (REQ-SRC-08, REQ-SRC-09).** A unit version or a contract written by a non-approver before these rules stops counting at Gate 2. Before the migrations reach a database, a read-only count of such rows is taken there (plan §14).
5. **A profile disable or deselection** ends queued and running requests the same way a pause does (REQ-AI-13); DEC-251 records that this is the analyst's extension of the answer.

## 4. What the reviewer should examine (RV16, Demo)

1. That the package changes nothing but the items of §1: `git diff 93ff6e0d6 <package commit> -- sdd/constitution.md sdd/specs sdd/plan/plan.md sdd/plan/architecture.md sdd/plan/adr sdd/tasks`.
2. Each requirement against its source: REQ-AI-13, REQ-J02-07 and REQ-J05-08 against DEC-251 to DEC-253; REQ-SRC-08, REQ-SRC-09, REQ-J05-09 and REQ-AI-14 against the audit's decisions and break-checks (section 1 H5, H6; section 2 under the batch ids of §2 above).
3. That AC-57 to AC-63 are each testable (C-36), cover their requirement, and map to one row 57 to 63 of plan §6 and one task of tasks §24 with a deciding check, judge and Files.
4. That no new text contradicts REQ-J01-04, REQ-J01-05, AC-47, AC-42, REQ-J05-04, AC-34, AC-35, the §6 operations table, §13 or constitution C-32.
5. Subject hashes: run them yourself at the package commit (`git show <commit>:<path> | shasum -a 256`) and paste the output (DEC-147).

## 5. Path to governing

1. Done: Stephen's answers (DEC-250 to DEC-253); two local agent review rounds until no medium was open; package candidate 1 committed and hashed in §6.
2. C-11 review RV16 by Demo with own hashes (`rv16`).
3. Gate 1 verdict by Stephen naming the package commit, scope SDD-STATE-01; the analyst records it (`gate1-v016`).
4. An implementer session then does T-STATE01-01 to -07 on one branch and pull request; its migrations go to staging, pilot and main under per-push authorization.

Until the Gate 1 verdict names the package commit, `status.py --check` on this branch reports the approved files as edited; that is expected for a package candidate.

## 6. Package candidate 1 (2026-11-11)

Commit `a7474f0f8693c815373148df3c49e0af9f8b71db` on `rev/v0.16-2026-11-11`, from `impl/first-wave` 93ff6e0d6 with the records commit of DEC-250 to DEC-253 under it. Subject SHA-256 at that commit (RV16 recomputes them):

| File | SHA-256 |
|---|---|
| `sdd/constitution.md` (unchanged, v0.8) | `76746cc6e87b659792a906db36d539c045683064e2ae5286237891f1743faa62` |
| `sdd/specs/sdd-first-gui/spec.md` (v0.10) | `80595484a1f78a3d913d6815c8f5c6737ee2acbc74da6b183cd7a4502e9fca6d` |
| `sdd/plan/plan.md` (v0.15) | `24adc60fda1d853b1a6b5d404cf6f408be0eb5b60a4313007de6bf3252d3f1ac` |
| `sdd/plan/architecture.md` (unchanged, v0.3) | `5e4ae61fe57adb3e8acc56963d93f9125f2deecbfcaddefea6dded36dfe08537` |
| `sdd/tasks/tasks.md` (v0.15) | `dfd3becfe1272adeb62e0477a00f4eea1ccb0b3722aa0202c75da894bab4f3ac` |

Agent pre-review: two local rounds by one fresh-context sub-agent (read only). Round 1 found ten mediums, all fixed in this candidate: the main ones were server-side override refusals and a member attestation view that neither Stephen nor the audit had decided, both removed. Round 2 found nothing of medium or higher and three lows: two fixed, one left as point 2 of §3 (the badge wording).
