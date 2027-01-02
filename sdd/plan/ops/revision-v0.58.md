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

The verdict of Gate 1 (DEC-885) binds the frozen source folder by the hash above. The merged text differs from the approved folder in these places only. The placeholders are replaced by DEC-882 to DEC-885, the number of the revision and the number of this manifest. The tool also writes the version numbers of the spec, the plan and the tasks, and the list of files in section 2. This manifest also has its status line, the hash above, these sentences and section 5. The lines of section 5 are beyond the approved folder.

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

## 5. Beyond the approved folder

The reads of the merged text found these lines, and Stephen's answer of 2027-01-03 02:27:31 +07 (DEC-886, option 1) adds one. They are not in the approved folder. Stephen agreed apart to the lines that he was told, on 2027-01-03 ("sua them v0.58 dong y"). At 2027-01-03 02:45:41 +07 he agreed ("buc tranh ngay dong y") to the count on the picture of the day and to the test case of a long sitting. Five changes alter what a person sees: the found word, the hour of each result, the sitting in the list of results (DEC-886), the second cut of a long sitting, and the count on the picture of the day. Apart from DEC-886 and the picture of the day, each says what the Gate page, the sample page or the approved look already shows.

- sdd/tasks/tasks.md, line 880, the intro of the CHAT tasks: the rows CHAT-01 to CHAT-27, not CHAT-22.
- sdd/plan/plan.md, line 935, section 33: it builds REQ-CHAT-01 to REQ-CHAT-23, not REQ-CHAT-19.
- sdd/plan/adr/ADR-020-simple-chat.md, line 5: it derives from REQ-CHAT-01 to REQ-CHAT-23, not REQ-CHAT-19.
- sdd/tasks/tasks.md, line 95: a package row for v0.58, with DEC-886.
- sdd/specs/sdd-first-gui/spec.md, the paragraph "Decided for SPEC v0.65": it also names DEC-886.
- sdd/plan/plan.md, row CHAT-23: T-CHAT-25 proves the screen part of AC-CHAT-23 too.
- sdd/tasks/tasks.md, T-CHAT-25: its tests also name AC-CHAT-26 and the sentence "Noi kin khong hien o day" of AC-CHAT-23.
- sdd/tasks/tasks.md, the order line of section 48: T-CHAT-25 follows T-CHAT-24 and the sittings of T-CHAT-03, as the line of T-CHAT-25 says.
- sdd/specs/sdd-first-gui/spec.md, REQ-CHAT-22: "A found word has a pale yellow ground and an underline." (point A5 of the Gate page).
- sdd/specs/sdd-first-gui/spec.md, REQ-CHAT-23, and sdd/tasks/tasks.md, T-CHAT-24: the answer of DEC-886. In the list of results, a sitting follows only the pause of 20 minutes and a new day, over the shown messages, with no further cut. Each result also shows the hour of its own message.
- sdd/specs/sdd-first-gui/spec.md, AC-CHAT-26, and sdd/tasks/tasks.md, the tests of T-CHAT-24: a case for the answer of DEC-886, with a sitting of more than 40 messages.
- sdd/specs/sdd-first-gui/spec.md, line 401, section 13: "The same rule cuts again each part that still has more than 40 messages." The look "Nhip ngay" reads 200 messages as a few rows, so a long sitting is cut more than once.
- sdd/specs/sdd-first-gui/spec.md, REQ-CHAT-22: "On the picture of the day, a sitting is the sitting of the talk (section 13), and its count is the number of its matching marks." So the same long run of messages can show two counts in a room and one count in the list of results in all places. Within one view the counts agree.

After the verdict, at 2027-01-03 02:23:52 +07, Stephen was told that T-CHAT-24 fills the table while the writing of messages stops. A trial measured 1.4 s with about 8,000 messages. More messages take longer, and that is not measured. The approved folder names this stop (plan section 33 and T-CHAT-24). The Gate page did not name it, and the measured time is not part of the verdict.
