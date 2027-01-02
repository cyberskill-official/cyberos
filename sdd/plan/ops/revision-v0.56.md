---
id: REV-SDD-056
title: Revision v0.56 - change manifest (the installation gives the files at its own address)
date: 2027-01-02
status: approved at Gate 1 (DEC-877)
owner: Stephen Cheng (Gate 1); Claude (analyst, draft)
---

# Revision v0.56 - the installation gives the files at its own address

## 0. Id, versions, scope and what this file is

The id is REV-SDD-056 and the version is v0.56. Revisions v0.54 (REV-SDD-054), v0.55 (REV-SDD-055) and v0.57 (REV-SDD-057) come first. This manifest states facts of the source folder and of the merged text. It makes no rule: where this file and an approved text differ, the approved text governs.

Until this revision a page made the files that a person saves. The Android application cannot save such a file. With this revision the installation makes each of the six kinds of files and gives it at an address of its own, so each way in (a browser, macOS, iOS and Android) saves it with the same steps.

| Item | Change | Place |
|---|---|---|
| A. The five small files | handoff, projection, task bundle, review bundle and the text of sent notes: a route and a signed address of 10 minutes | spec REQ-HND-05, REQ-HND-06, REQ-NOTE-02; ADR-008 point 6 |
| B. The complete archive | the server makes it, keeps a temporary copy, and removes the copy | spec REQ-EXP-06, REQ-EXP-07, REQ-OPS-05, REQ-DIST-05; architecture section 2 |
| C. The archive by a GOD act | complete for S, for a granted person, and for an AI holder whose act such a person approves; the texts only for an AI holder that no person directs | spec REQ-EXP-08; ADR-016, ADR-017 |
| D. The restricted project | an AI holder exports it by a GOD act while the module is entitled | baseline D-089; spec REQ-ACC-12, REQ-ENT-05, REQ-EXP-05, REQ-EXP-08 |
| E. The libraries of the Android application | four AndroidX libraries and the closed list | spec REQ-APP-04; ADR-011 |
| F. The first release | all six kinds of files are in it | spec REQ-CH-09 |
| G. The tests | AC-FILE-01 to AC-FILE-05 | spec section 15; plan section 6 (FILE-01 to FILE-05) |
| H. The tasks | T-FILE01-01 to T-FILE01-07 (tasks section 49), T-APPS01-10 (tasks section 49), and the changed tasks that the package row names | tasks |
| I. Corrections after revision v0.57 | a decision on a message that stays hidden by a Xoa writes its own line in the file of ends; a writer changes their own message, or uses Xoa on it, while they can read the place (spec section 2 follows REQ-CHAT-07); the Cache API on Android; the places in the guides that tasks section 46 names, by heading and not by line; the Android screen for a page that stays empty; baseline v0.20 accepted (DEC-869) in line 6 | spec REQ-CHAT-08, REQ-APP-01, REQ-APP-05, sections 2 and 5, AC-CHAT-04, line 6; architecture section 3; plan sections 3.2 and 33, line 6; ADR-011 points 1 and 9, ADR-020 point 3; tasks section 46, line 6 |
| J. The Android application | Google signs each build (Play App Signing) in the record os.cyberskill.world, and the signed apk goes to the testers by hand; Stephen holds only the upload key | baseline D-084; spec REQ-APP-07; plan section 18; ADR-011; T-ANDR-03, T-ANDR-04, T-ANDR-06 |
| K. Three pull requests | the named parts of the early use go in three pull requests in order, with no release between the merge of the first and of the second | tasks sections 46, 47 and 48, T-CHAT-03 |
| V. Versions | baseline v0.21 (D-089 and D-084), spec v0.64, plan v0.66, tasks v0.70. The constitution does not change | each file header |

## 1. The source and the verdict

| Text | SHA-256 |
|---|---|
| The frozen source folder of this revision (its SHA256SUMS file) | 3c629717ea4fcd481d8b7064572a0356cb4e89431317bf8892f6794c1f67a645 |

The verdict of Gate 1 (DEC-877) binds the frozen source folder by the hash above. `docs/product/baseline-v0.21-draft.md` is the readable list of the baseline changes. Applied to the subject of baseline v0.20, it gives the subject of baseline v0.21 byte for byte.

The merged text differs from the approved folder in these places only. The placeholders are replaced by DEC-871 and DEC-873 to DEC-877. Three places are filled: the range of decisions in the paragraph "Decided for SPEC v0.64", the hash above, and the reviewed line of baseline v0.21. This manifest also has its status line, these sentences, the words on baseline v0.20 in section 3, and section 6. The lines of section 6 are beyond the approved folder.

## 2. Files

- sdd/specs/sdd-first-gui/spec.md
- sdd/plan/architecture.md
- sdd/plan/adr/ADR-008-security-baseline-and-database-privileges.md
- sdd/plan/adr/ADR-011-application-shells.md
- sdd/plan/adr/ADR-014-module-declaration-and-switch.md
- sdd/plan/plan.md
- sdd/tasks/tasks.md
- sdd/plan/adr/ADR-004-recovery-design.md
- sdd/plan/adr/ADR-010-provider-keys.md
- sdd/plan/adr/ADR-018-entitlement.md
- sdd/plan/adr/ADR-009-self-hosted-distribution.md
- sdd/plan/adr/ADR-016-god-record.md
- sdd/plan/adr/ADR-017-access-channels.md
- sdd/plan/adr/ADR-020-simple-chat.md
- docs/product/baseline-v0.21.md (new file)
- docs/product/baseline-v0.21-draft.md (new file)
- sdd/plan/ops/revision-v0.56.md (new file)

## 3. Header lines

The version lines and the `derives_from` lines of the spec, the plan and the tasks name this revision and baseline v0.21. Their other words do not change, except the state of baseline v0.20 (row I).

## 4. Reviews

Before the freeze, one independent agent read the whole source folder and the dry-run tree on the base of revision v0.57, in two rounds. The first round found 0 high, 12 medium and 8 low findings; each was fixed or closed. The second round verified the fixes and found 0 high, 0 medium and 5 low findings; each was fixed. Earlier reads of blocks 01 to 08 were fixed before this freeze.

## 5. Path to governing and the build work (ordered, no dates; DEC-359)

1. After the Gate 1 and before the merge, two trials can run on private branches: the streaming check of T-FILE01-01, and T-FILE01-03. T-FILE01-03 starts when Stephen has set the file limit of its store. If one of them fails, its text comes back to a Gate.
2. The Gate 1 records commit: the DEC rows, and the number of each placeholder.
3. The text merges in one pull request after the one of revisions v0.54 and v0.55, and after revision v0.57. Stephen approves it, because it changes approved text.
4. The tasks of tasks section 49, in the order that the section gives.

## 6. Beyond the approved folder

The reads of the merged text found these lines. They are not in the approved folder, and Stephen agreed to them apart. No rule, no test condition and no meaning changes.

- sdd/specs/sdd-first-gui/spec.md, line 883, the row of revision v0.56: it also names REQ-APP-01, REQ-CHAT-08 and AC-CHAT-04, the corrections after revision v0.57.
- sdd/specs/sdd-first-gui/spec.md, line 957, REQ-APP-07: the list of sources also names DEC-871.
- sdd/tasks/tasks.md, line 94, the package row: it also names the guide places of section 46, by heading.
- sdd/tasks/tasks.md, line 755, T-ANDR-06: "It is installed on one phone" becomes "The signed apk is installed on one phone". The test does not change.
- line 4 of ADR-004, ADR-008, ADR-009, ADR-010, ADR-011, ADR-014, ADR-016, ADR-017, ADR-018 and ADR-020: the status line names the points that revision v0.56 changes.
