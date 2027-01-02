---
id: REV-SDD-055
title: Revision v0.55 - change manifest (the access mechanism, the simple CHAT and the briefs)
date: 2027-01-02
status: approved at Gate 1 (DEC-783); written after the Gate, from the frozen source folder, with facts only
owner: Stephen Cheng (Gate 1); Claude (analyst, draft)
---

# Revision v0.55 - the access mechanism, the simple CHAT and the briefs

## 0. Id, versions, scope and what this file is

The id is REV-SDD-055 and the version is v0.55. Revision v0.54 (REV-SDD-054, the revision on GOD) comes first; this revision takes the next numbers. This manifest was written after the Gate 1 of this revision, from its frozen source folder. It states facts of that folder and of the merged text. It makes no rule: where this file and an approved text differ, the approved text governs.

The revision adds the access mechanism of the first release (roles, rights, areas, the restricted project, the read check, measures and numbers about persons, and the safeguards of a change of readers), the simple CHAT (places, messages, notices and push, with no job that deletes a message), and the briefs of the first release (the project state, two briefs, the overview and the signals).

| Item | Change | Place |
|---|---|---|
| A. Access | the roles and the closed list of rights, areas, the restricted project, what a role above reads, measures and numbers, no notice, the safeguards of a change of readers | baseline D-013 (replaced), D-088 to D-093; spec §2, REQ-ACC-01 to REQ-ACC-17; plan §32 |
| B. The simple CHAT | places, readers from the home of each place, writing, hiding, a message that becomes work, the direct message, notices and push, export and restore, a person who leaves | spec §33, REQ-CHAT-01 to REQ-CHAT-16; plan §33; ADR-020; ADR-011 (push of the applications) |
| C. The briefs | the project state, the two briefs, the overview and the signals whose records exist in the first release | spec §34, REQ-BRF-01 to REQ-BRF-05; plan §34 |
| D. Risks | R-83 to R-86 | baseline §11 |
| E. The tests | AC-ACC-01 to AC-ACC-20, AC-CHAT-01 to AC-CHAT-15, AC-BRF-01 to AC-BRF-04, and the changed criteria that the spec revision row names | spec §15; plan §6 |
| F. The tasks | T-ACCESS-01 to T-ACCESS-24 (tasks §47), T-CHAT-01 to T-CHAT-17 (tasks §48), T-ANDR-07 and T-ANDR-08 (tasks §45) | tasks |
| V. Versions | constitution v0.25, baseline v0.19, spec v0.62, plan v0.64, tasks v0.68; the header lines of section 3 | each file header |

## 1. The source and the verdict

| Text | SHA-256 |
|---|---|
| The frozen source folder of this revision (its SHA256SUMS-gate1 file) | b5d7d19d61e52cf8c2a748af9c52aa03992de63a8bdf552e17bcbb1b51e7e120 |

The verdict of Gate 1 (DEC-783) binds the frozen source folder by the hash above. The merged text of this revision is the text of that folder, applied to the text of revision v0.54. A check of the apply compared the merged files with a dry run of the same folder, file by file, and found them equal.

`docs/product/baseline-v0.19-draft.md` is the readable list of the baseline changes. Each entry gives its exact old text and its exact new text. Applied to the subject of baseline v0.18, the list gives the subject of baseline v0.19 byte for byte.

## 2. Files

- docs/constitution.md: C-05, C-06, C-07, C-08, C-09, C-11, C-18, C-22 and C-23, and the header lines of v0.25.
- docs/product/baseline-v0.19.md: the merged baseline (new file); docs/product/baseline-v0.19-draft.md: its readable list (new file).
- sdd/specs/sdd-first-gui/spec.md: the sections and the requirements of the spec revision row "Revision v0.55 (SPEC v0.62)".
- sdd/plan/plan.md: §2, §6 (the rows of the new criteria), §32 to §34, and the header lines.
- sdd/plan/architecture.md: the routes and the records of the simple CHAT and of the access mechanism.
- sdd/plan/adr/ADR-020-simple-chat.md (new); ADR-011 (point 6 and the push of the applications); one line each in ADR-001, ADR-004, ADR-008, ADR-012, ADR-013, ADR-014, ADR-015, ADR-017 and ADR-019.
- sdd/tasks/tasks.md: §45 (T-ANDR-07, T-ANDR-08 and their lines), §47, §48, the package row and the header lines.
- docs/visual/build_model.py and docs/visual/cyberos-sdd.json: the model of the owner recovery, with the stop by the operator (revision v0.54); docs/visual/README.md: the note that the page cyberos-sdd.html is older than the model.
- sdd/plan/ops/revision-v0.54.md: the public copy of the manifest of revision v0.54 (section 4).
- sdd/plan/ops/revision-v0.55.md: this manifest.

## 3. Header lines corrected

The header lines of the constitution, the spec, the plan and the tasks are given in full, as they read after this revision. Besides the entries of v0.55, they add facts from the DEC rows of sdd/records/decisions.md only:

- Constitution status: the entry of v0.24 names its adoption with the Gate 1 verdict of revision v0.54.
- Constitution adoption: v0.16 adopted DEC-511; v0.17 to v0.23 adopted DEC-580, DEC-586, DEC-595, DEC-611, DEC-616, DEC-625 and DEC-775; v0.24 with the Gate 1 verdict of revision v0.54.
- Constitution derives_from: baseline v0.11 is accepted (DEC-509); baseline v0.18 is named for the v0.24 sentences. For the sentences of v0.17 to v0.23 the line is unchanged.
- Spec derives_from: baselines v0.11 to v0.17 with their accepted subject SHA-256 and DEC rows (DEC-509, DEC-591, DEC-596, DEC-617, DEC-626, DEC-775 and DEC-776, DEC-780 and DEC-781), and v0.18.
- Spec constitution line: the adoption rows of v0.16 to v0.18, and the entries of v0.19 to v0.24.
- Plan and tasks derives_from: baseline v0.11 is accepted, with its subject SHA-256 (DEC-509).
- Outside the accepted subjects, three words differ from the approved text of revision v0.54: in baseline-v0.18.md, the revision_scope line and the acceptance record say "the revision on GOD" and "the merge tool of the revision on GOD" in place of the earlier name of that revision; baseline-v0.18-draft.md says the same in its revision_scope line.
- In the texts of both revisions, the placeholders are replaced by their DEC numbers: DEC-782 for the verdict of revision v0.54, DEC-783 for the verdict of this revision, and DEC-784 to DEC-858 for the answers. Not replaced: the two placeholders of the acceptance of baseline v0.18, which stay until Stephen's statement (filled in the records commit, DEC-859), and the placeholders of the manifest of revision v0.54 (section 4). The freeze fields of baseline v0.19 (the review, the date and the subject SHA-256) are filled, and its subject names the SHA-256 of the v0.18 subject, e37797f9f5a432e2bebaf5ea25d17eb84d22ba730835e011bde0ae3add4b06c7.

## 4. The public copy of the manifest of revision v0.54

sdd/plan/ops/revision-v0.54.md is the manifest of the frozen source folder of revision v0.54, with these changes and no other:

- In section 6, the words "the reads of the merge list, of" and two question numbers become "the reads of the merge list and of two questions".
- In section 1 and section 2, the path of the merge input goes. The merge input is six files, kept outside the repository; the table below names each by its SHA-256.

The manifest otherwise stays as frozen, with its placeholders. Its DEC-NNN is DEC-782, its DEC-NNN-P07 is DEC-790 and its DEC-NNN-P09 is DEC-792. Its [COMMON-COMMIT] is the commit that DEC-782 names as its subject, and its "[at the common commit]" and "[at the freeze]" values are those that DEC-782 and DEC-783 name. Besides the files of its section 2, revision v0.54 also changes ADR-008 (status, derives_from, points 1 and 5), ADR-010 (point 4, one sentence), ADR-014 (point 6) and ADR-015 (point 2); each change is a row of the plan and ADR list of its merge input (02-inventory-plan-adr.md). This revision changes ADR-008 (point 1, by the spec, plan and tasks list of its source folder), ADR-014 (points 1 and 2) and ADR-015 (point 3), by the CHAT list of its source folder.

The approved file has SHA-256 f1af14d2b59587941ad5f837117ee91490cfa0320b3833ab89745adaf3b34ad2; the public copy has SHA-256 91a4308d3598276bc65f262bde9dfa2cfe3becd83b83ae547986e6a493eb5238.

| File of the merge input of revision v0.54 | SHA-256 |
|---|---|
| 02-inventory-baseline.md | dc59547663208c26c696991b9ec986790d73a6dd8d481844a18988fb867beafd |
| 02-inventory-constitution.md | aabb3530d821ef69ea4283bf5ed0679806e62631a2365c6f549d4e2f10a61112 |
| 02-inventory-guides.md | add98d5f7bf49a34a1a400127216f9c7c58e491bbaf1c29e0fe3ed80e61233f9 |
| 02-inventory-plan-adr.md | bcdf308e91cb09bc78e655bfe62908792f60837484deb42bea46e2f4b226bad5 |
| 02-inventory-spec.md | 24f21cbf82c08673c50b074c77dd808f7eab02284861e6a1d2a593b86505b136 |
| 02-inventory-tasks.md | a90d7158ad1dd2bb4d2976a93a922bdb5e486bf28c1613df1cca342dbff9e33e |

## 5. Reviews

- Independent agent reads of the source folder, in rounds of repair, to 0 high, 0 medium and 0 low.
- A dry run of the apply over the whole folder, and independent agent reads of the merged tree of that dry run, with its completeness check, to 0 high, 0 medium and 0 low.
- The merged text equals the dry-run tree file by file, except for the lines of section 3.

## 6. Path to governing and the build work (ordered, no dates; DEC-359)

1. The Gate 1 records commit: the DEC rows, the number of the verdict in place of each placeholder of the approved texts and of this manifest.
2. The text merges in one pull request with revision v0.54. Stephen approves it, because it changes approved text.
3. The tasks of tasks §47, §48 and T-ANDR-07 and T-ANDR-08, in the order that those sections give.
