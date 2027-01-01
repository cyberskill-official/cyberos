---
id: REV-SDD-054
title: Revision v0.54 - change manifest (the revision on GOD)
date: 2026-12-31
status: draft for Gate 1
owner: Stephen Cheng (Gate 1); Claude (analyst, draft)
---

# Revision v0.54 - the revision on GOD

## 0. Id, versions, scope and what governs until Gate 1

The id is REV-SDD-054 and the version is v0.54. Revisions v0.52 (REV-SDD-052) and v0.53 (REV-SDD-053, the Android application) come first; this revision takes the next numbers. The access mechanism and the simple CHAT come after it, as revision v0.55 (REV-SDD-055).

The revision states who holds GOD and what a GOD act may do. S always holds GOD, and only S gives GOD, to a person or to an agent or service identity. A granted person acts at once, with no statement of the risks and no approval. An AI holder acts only with its statement of the risks and an approval. Each GOD act writes one entry in the GOD record, and only S changes or deletes an entry. No holder other than S touches another person who holds GOD. The owner recovery starts and stops only on the server, S names a successor, and S gives a phone code before four acts. The operator freezes a granted person or an AI holder, never S.

| Item | Change | Place | Source |
|---|---|---|---|
| A. Holding | only S gives GOD; S takes GOD off each other holder; a granted person takes it off themself and off an AI holder; an AI holder takes it off itself only | constitution C-05a; baseline D-026, D-065; spec REQ-GOD-01, REQ-GOD-03 | D-065 |
| B. The act | a granted person acts at once with no statement and no approval; an AI holder acts with its statement and an approval, directed or unattended | baseline D-082, D-083; spec REQ-GOD-04, REQ-GOD-09; ADR-016 point 3 | D-082 |
| C. The record | one entry for each act; only S changes or deletes an entry; S and the holders read the record, a member reads no entry | baseline D-066; spec REQ-GOD-06 to REQ-GOD-08; ADR-016 points 5 and 6 | D-066 |
| D. The limits | the protected state of another person who holds GOD, and the limits of an AI holder, are closed to a GOD act; the lists of codes | baseline D-082; spec REQ-GOD-05, REQ-GOD-10, REQ-GOD-11; ADR-016 point 4 | D-082 |
| E. The owner's place | the handover of the place, the successor, the owner recovery on the server, and the phone code of S for four acts | baseline D-085, D-086; spec REQ-DIST-14, REQ-DIST-15 | D-085, D-086 |
| F. The freeze | the operator freezes a granted person or an AI holder, never S | baseline D-087; spec REQ-DIST-16 | D-087 |
| G. Messages and two reads | the GOD rules of the simple CHAT, and the two reads of the record | spec sections "Messages" and "Two reads" | DEC-NNN-P07, DEC-NNN-P09 |
| H. This repository | a GOD holder acting as Stephen in this repository stays apart from the product | constitution C-32; spec REQ-MERGE-05 | C-32 |
| I. The tests | the acceptance criteria AC-GOD-01 to AC-GOD-07 (replaced), AC-64, AC-65, AC-96, AC-98, AC-105, AC-109 and the new AC-LAD-01 to AC-LAD-22 | spec section 15; plan section 6 | - |
| J. The tasks | T-LADDER-01 to T-LADDER-31 | tasks section 46 | - |
| V. Versions | constitution v0.24, baseline v0.18, spec v0.61, plan v0.63, tasks v0.67; the `version:` lines, the constitution `status:` line, the `derives_from:` lines, the paragraph "Decided for SPEC v0.61", the spec revision-table row "Revision v0.54 (SPEC v0.61)", the package row "v0.54 package" of the tasks | the front matter of each file | - |

Until this Gate 1, the approved texts govern as the last Gate 1 left them. The proposed versions are constitution v0.24 (adopted with this Gate 1, C-31), baseline v0.18 (accepted in the same call), spec v0.61, plan v0.63 and tasks v0.67.

## 1. The new text

The new text of each place is in the merge input of this revision, word for word: six files, kept outside the repository: 02-inventory-constitution.md, 02-inventory-baseline.md, 02-inventory-spec.md, 02-inventory-plan-adr.md and 02-inventory-tasks.md, with the guide list 02-inventory-guides.md, whose sentences the tasks change. The manifest of revision v0.55 names the SHA-256 of each. Each row gives the place and the new text. The constitution and the baseline are merged in full text; the other files carry each row at its place.

| Text | Version | SHA-256 |
|---|---|---|
| The frozen source folder of this revision (the SHA-256 of its SHA256SUMS file) | - | [at the freeze] |
| The merge input (the six files, kept outside the repository) | - | [at the freeze] |
| docs/product/baseline-v0.18.md, the accepted subject (BASELINE-SDD-001) | v0.18 (built on the v0.17 subject 045898ab...) | [at the freeze] |
| docs/constitution.md (CONST-SDD-001) | v0.25, with v0.24 | [at the common commit] |
| sdd/specs/sdd-first-gui/spec.md (SPEC-SDD-001) | v0.62, with v0.61 | [at the common commit] |
| sdd/plan/plan.md (PLAN-SDD-001) | v0.64, with v0.63 | [at the common commit] |
| sdd/tasks/tasks.md (TASKS-SDD-001) | v0.68, with v0.67 | [at the common commit] |
| sdd/plan/adr/ADR-011-application-shells.md | - | [at the common commit] |
| sdd/plan/adr/ADR-012-turn-notices.md | - | [at the common commit] |
| sdd/plan/adr/ADR-016-god-record.md | - | [at the common commit] |
| sdd/plan/adr/ADR-017-access-channels.md | - | [at the common commit] |
| sdd/plan/adr/ADR-019-agent-account-inbox-runner.md | - | [at the common commit] |

The verdict on this revision binds the frozen source folder of this revision and the merge input, each by its hash. The files that both revisions change (the constitution, the spec, the plan, the tasks and the ADRs) have one hash each, taken at one commit of the common state: [COMMON-COMMIT]. Each of these files holds the text of this revision and the text of revision v0.55 (REV-SDD-055), and the manifest of revision v0.55 names the same commit. Baseline v0.18 has its own hash. If the verdict on revision v0.55 changes a passage of the text of this revision, Stephen gets only the changed passages again, with a new SHA-256.

The baseline v0.18 derives from v0.17 (docs/product/baseline-v0.17.md); its `subject_sha256` and `subject_bytes` lines name the subject, and its `derives_from:` line names the v0.17 subject (SHA-256 045898ab11cbdbf343c17a6c85b7f0684f77a296972072e4d442a36d92f71fd2).

## 2. Files

- docs/constitution.md: C-05a, C-09, C-11, C-12, C-14, C-17, C-30, C-32, section 7, and the `status:` line of v0.24.
- docs/product/baseline-v0.18.md: the merged baseline; the rows and risks AC-16, AC-GOD-01 to AC-GOD-04, AC-GOD-06, AC-GOD-07, AC-TEAM-04, AC-TEAM-06, D-004, D-013, D-026, D-065, D-066, D-068, D-070, D-075, D-076, D-082 to D-086, D-087, R-27, R-54, R-55, R-78 to R-82, U-60; the GOD paragraph of section 3.
- sdd/specs/sdd-first-gui/spec.md: sections 2, 6 and 26; AC-16, AC-34, AC-35, AC-62, AC-64, AC-65, AC-74, AC-81, AC-82, AC-84, AC-89, AC-96 to AC-98, AC-105, AC-107 to AC-109, AC-CH-01, AC-GOD-01 to AC-GOD-04, AC-GOD-06, AC-GOD-07, AC-INB-01, AC-KEY-01, AC-LAD-01 to AC-LAD-22, AC-TEAM-04, REQ-ACC-05, REQ-AGT-01, REQ-AGT-03, REQ-APP-03, REQ-CH-03, REQ-CH-06, REQ-CHAT-07, REQ-CHAT-10, REQ-CHAT-13, REQ-CHAT-14, REQ-DIST-02, REQ-DIST-14 to REQ-DIST-16, REQ-ENT-04, REQ-GOD-01 to REQ-GOD-09, REQ-GOD-11, REQ-INB-02, REQ-INB-04, REQ-J01-06, REQ-J05-04, REQ-J05-09, REQ-KEY-02, REQ-KEY-04, REQ-KEY-08, REQ-KEY-09, REQ-MERGE-05, REQ-MOD-03, REQ-NOTE-02, REQ-SCOPE-08, REQ-TEAM-06, REQ-UI-04, REQ-UI-06.
- sdd/plan/plan.md (row 16, row 34, row 35, row 42, row 62, row 64, row 65, row 74, row 88, row 89, row 96, row 98, row 105, row 108, row 109, row LAD-01 to row LAD-22, row CH-01, row GOD-01 to row GOD-05, row KEY-03, row MOD-02, row TEAM-03, row TEAM-06) and sdd/plan/adr/ADR-011 (point 4), ADR-012 (point 8), ADR-016 (point 1, point 1a, point 2 to point 6), ADR-017 (point 2, point 4) and ADR-019: the rows of 02-inventory-plan-adr.md.
- sdd/tasks/tasks.md: T-GOD02-11, T-GOD03-01 to T-GOD03-03, T-GOD03-06, T-GOD03-10, T-LADDER-01 to T-LADDER-31, section 46, and the rows of 02-inventory-tasks.md.
- The merge input of section 1: six files, kept outside the repository.
- sdd/plan/ops/revision-v0.54.md: this manifest.

## 3. What does not change

No requirement other than those of the spec revision-table row "Revision v0.54 (SPEC v0.61)", and no ADR other than ADR-011, ADR-012, ADR-016, ADR-017 and ADR-019. The earlier "Decided for SPEC" paragraphs are history and stay as they are. Each place of revision v0.52 stays as that revision states it, except where a row of the merge input edits it. The access mechanism and the simple CHAT are not in this revision; they are revision v0.55.

## 4. What Stephen approves at this Gate 1

1. The new text of section 1, named by its SHA-256.
2. The adoption of constitution v0.24 (C-31).
3. The acceptance of baseline v0.18, named by its subject SHA-256.
4. Each held answer that the text names by a placeholder DEC-NNN-Pnn; the Gate 1 records commit gives each its number.

## 5. Path to governing and the build work (ordered, no dates; DEC-359)

1. An independent review of this text and of baseline v0.18 to 0 high, 0 medium and 0 low.
2. The freeze: the SHA-256 of each text of section 1 goes into this manifest.
3. One call to Stephen: the Gate 1 question naming the SHA-256 of the new text, the adoption of constitution v0.24 and the acceptance of baseline v0.18.
4. The Gate 1 records commit: the DEC rows, the number of the verdict in place of each placeholder of the approved texts and of this manifest, and the `status:` line of this manifest.
5. The text merges in one pull request. Stephen approves it, because it changes approved text.
6. The tasks T-LADDER-01 to T-LADDER-31, in the order of tasks section 46.

## 6. Review history

- Reviews: the re-scan of the GOD ladder of 2027-01-01 (entries R-01 to R-126, with three verification passes) and its repair rounds; the reads of the merge list and of two questions; and the independent read of this form by an independent agent reviewer, with its rounds of repair (the final count is written at the freeze).
