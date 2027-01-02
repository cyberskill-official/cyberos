---
id: REV-SDD-058
title: Revision v0.58 - change manifest (search and filters in the simple CHAT)
date: 2027-01-03
status: approved at Gate 1 (DEC-885)
owner: Stephen Cheng (Gate 1); Claude (analyst, draft)
---

# Revision v0.58 - search and filters in the simple CHAT

## 0. Id, versions, scope and what this file is

The version is v0.58. Revisions v0.54, v0.55, v0.57 and v0.56 come first. This manifest states facts of the source folder and of the merged text. It makes no rule: where this file and an approved text differ, the approved text governs.

A person searches and filters the messages of the places that the person reads now, in one place or in all places. The filters are the writer, a span of time, a kind of file, a ready filter and words. Search is no condition of the start of the early use, and it joins when it is ready. All of it is complete before the first release. The baseline does not change, and line 6 names its acceptance (DEC-880). The constitution does not change.

| Item | Change | Place |
|---|---|---|
| A. Who gets what | only the places that the person reads at each request; no hidden, held or removed message; no agent; nothing written | spec REQ-CHAT-20; AC-CHAT-23, AC-CHAT-24 |
| B. The filters and the words | the writer, a span, a kind, the ready filters, words with and without marks | spec REQ-CHAT-21; AC-CHAT-25 |
| C. The screens | the line, the ways in, the fold and the pale view, the map, all places, the board; the read position while a filter is on | spec REQ-CHAT-22, REQ-CHAT-05, section 13; AC-CHAT-27 |
| D. Counts and computed words | exact up to 200; a computed table that is no record, kept in the same act | spec REQ-CHAT-23; plan section 33; architecture; ADR-020 point 6; AC-CHAT-26 |
| E. Scope, the early use and the first release | search leaves the list of non-goals; it is no condition of the start; it is complete before the first release, and the release passes its criteria | spec REQ-SCOPE-04, REQ-CHAT-19, REQ-CH-09; plan section 33; tasks section 48 |
| F. The tasks | T-CHAT-24 (the server and its migration) and T-CHAT-25 (the screens) | tasks section 48; plan section 6 (CHAT-23 to CHAT-27) |
| G. Baseline v0.21 accepted | line 6 names the acceptance (DEC-880); the subject of the baseline does not change | spec, plan and tasks, line 6 |

## 1. The source and the verdict

| Text | SHA-256 |
|---|---|
| The frozen source folder of this revision (its SHA256SUMS file) | e5e1f4062353c7579dae1d9ad9ecf769593f4b09106bcbff2b75b9e8890b6b46 |

The verdict of Gate 1 (DEC-885) binds the frozen source folder by the hash above. The merged text differs from the approved folder in these places only. The placeholders are replaced by DEC-882 to DEC-885, the number of the revision and the number of this manifest. This manifest also has its status line, the hash above and these sentences.

## 2. Files

- sdd/specs/sdd-first-gui/spec.md
- sdd/plan/plan.md
- sdd/plan/architecture.md
- sdd/plan/adr/ADR-020-simple-chat.md
- sdd/tasks/tasks.md
- sdd/plan/ops/revision-v0.58.md (this file)

## 3. Reviews

Before the freeze, one independent agent read the whole source folder and the dry-run tree in four rounds. The first round found 1 high, 13 medium and 14 low findings. The second found 0 high, 2 medium and 9 low, and the third found 0 high, 1 medium and 2 low. Each finding was fixed. The fourth round verified the fixes and found no finding.

## 4. Path to governing and the build work (ordered, no dates; DEC-359)

1. The Gate 1 records commit: the DEC rows, the number of this revision and of each placeholder.
2. The text merges in one pull request after revision v0.56. Stephen approves it, because it changes approved text.
3. T-CHAT-24, then T-CHAT-25 in the order of its parts, each in pull requests of their own. They join the early use when they are ready. They are done before the release candidate of the first release is frozen, and they gate the release.
