---
id: REV-SDD-057
title: Revision v0.57 - change manifest (the simple CHAT in early use, with rich text, pictures and videos)
date: 2027-01-02
status: approved at Gate 1 (DEC-860)
owner: Stephen Cheng (Gate 1); Claude (analyst, draft)
---

# Revision v0.57 - the simple CHAT in early use, with rich text, pictures and videos

## 0. Id, versions, scope and what this file is

The id is REV-SDD-057 and the version is v0.57. Revisions v0.54 (REV-SDD-054) and v0.55 (REV-SDD-055) come first. It applies with or without revision v0.56: each version line goes up by one from the text that it applies to. This manifest states facts of the source folder and of the merged text. It makes no rule: where this file and an approved text differ, the approved text governs.

| Item | Change | Place |
|---|---|---|
| A. Rich text | the editor with a closed list of node kinds, checked by the server | spec REQ-CHAT-05, REQ-CHAT-17; plan section 33; T-CHAT-18 |
| B. Pictures and videos | shown in the talk in each way in; the list of kinds of CHAT; the place data removed on the device; each file through an address of the installation that checks the read and sends on to a short signed address of the store | spec REQ-CHAT-18, REQ-APP-01, REQ-APP-04, REQ-APP-05, AC-APP-03, REQ-SEC-02; ADR-011 point 1, T-APPS01-02 and plan row 76 (the sign-out that is not complete); the architecture (Retrieve and its table of addresses); T-CHAT-19, T-CHAT-20 |
| C. The read again and the sign-out | a read of the page renews no session; a sign-out ends one device, and a second control ends each | spec REQ-CHAT-05, REQ-SEC-01; T-CHAT-21; the guide words of T-ANDR-10 and T-LADDER-23 |
| D. The early use | the team uses the simple CHAT before its Gate 2; before the first release its messages are exported and loaded again into the rebuilt database (Stephen's choice, DEC-866; REQ-CHAT-19 and T-CHAT-23, not D-094) | baseline D-094 and section 5; spec REQ-CHAT-19, REQ-SRC-07, REQ-DIST-11; plan sections 1, 3.1 and 33; T-CHAT-22, T-CHAT-23, T-DIST01-10, and the named parts of tasks sections 47 and 48 |
| E. The dmg and the apk | macOS as a notarized dmg, Android as an apk with a key of CyberSkill | baseline D-084; spec REQ-APP-07; plan sections 2 and 18; ADR-011; T-APPS01-06 to T-APPS01-08, T-ANDR-03, T-ANDR-04, T-ANDR-06, T-ANDR-10 |
| F. The name 2027.1.1 | a build with no release can be dropped | spec REQ-VER-04, AC-79; plan row 79; T-VER01-06 |
| G. The restore | the lines of the file of ends that a restore applies are the ones that the backup does not hold, by their ids; the end lines, the credentials, the owner rules, the answer of the operator after every restore, the recovery with the e-mail of the S of the backup, the folders of an earlier restore; the named part of T-LADDER-26 and of T-CHAT-10 before the recovery drill | baseline D-085 (each AI key and each credential of the backup ends) and D-092 (the one line after a restore or an owner recovery is the exception); spec REQ-ACC-15, REQ-DIST-15, AC-LAD-19, AC-ACC-07, REQ-CHAT-08, section 5 (the row Message); plan section 3.2; T-LADDER-26, T-ACCESS-15, the order line of tasks section 46, tasks section 48 |
| I. A proof copy after a return | a person who leaves and is admitted again reads only the proof copies of the present admission | spec REQ-CHAT-10, AC-CHAT-06 |
| J. The text follows the build | each change of the state of a message writes a line; the limits, kinds, previews and uploads of files; the poll answer; unsent text; times; names and two readers with one name; Xoa on a held message; a restore with a bad object; the backup marker; the room of a project; the frame of look D (our proposal); the card of a link later; the data store of the Apple shells; the shells speak Vietnamese in the early use | spec REQ-SEC-01, REQ-APP-05, REQ-UI-05, REQ-DAY-12, REQ-CHAT-02, REQ-CHAT-05, REQ-CHAT-07, REQ-CHAT-08, REQ-CHAT-10, REQ-CHAT-17, REQ-CHAT-18, REQ-ACC-15, sections 5 and 13; AC-ACC-07, AC-CHAT-04, AC-CHAT-05, AC-CHAT-16, AC-CHAT-18, AC-CHAT-20, AC-CHAT-21; plan sections 3.2 and 33; T-CHAT-02 to T-CHAT-05, T-CHAT-16, T-CHAT-20 (the shell words), T-LADDER-24; ADR-011 points 1 and 5 |
| K. The look "Nhip ngay" | Stephen's choice of the look of the chat (DEC-865): sittings, the fold, the picture of the day, the two ways of reading, the jump to a mention, "Tra loi"; the frame of look D in the first part (our proposal) | spec section 13, REQ-CHAT-17; T-CHAT-03 |
| H. The tests | AC-CHAT-16 to AC-CHAT-22 | spec section 15; plan section 6 (CHAT-16 to CHAT-22) |

## 1. The source and the verdict

The frozen folder of this revision holds the files below. This manifest gives the SHA-256 of each file that the verdict approves. It does not give its own hash, the hash of the Gate page or of the steps page, or the hash of SHA256SUMS. The Gate page gives the SHA-256 of this manifest. SHA256SUMS covers every file of the folder, and the name of the folder holds its first 12 characters.

| File | SHA-256 |
|---|---|
| 01-changes.md | 4c8e808794aa4107392fd2a1ff3ea9f79fe053e36a07689ca3f12cccc3d133f8 |
| check.py | 2480e61dc7b3ea060d24197a552fea22903129b25714ef01ce0290eacac2a095 |
| 03-facts.md | 04b5102957b8e9deb0e0971ff60e3d47118385afa37abc44ac1e53c9d11b64d2 |
| 10-media-costs.md | 27b499eeca6f62dafab3d0a41087a7532fb72a8e6abc94ee3b8b4a3f7c52bd73 |
| 11-restore-rules-table.md | 7c8e331bbd0745573b02811ed5f04a6f7acb05a05690f487beb3b9cda3bc942e |
| changed-paragraphs-v057.md | b2fb36305a65ceeeb0b710343d6752922f8b3d4dc50a1f26ec8ee74da9ad433a |

Preparation, not part of the approval: 06-baseline-v0.21-draft.md (69946f711c5fcef7a9c845d3fa38b90c58810a97638495a5c5c1a0acd4950c61) and check-after-v056.py (005d2e086a4979c826b142b3cde30311fc3d2055182bd82f39609fac318dea37), the path when this revision merges first and revision v0.56 comes after it. The check runs in the folder of revision v0.56.

The verdict of Gate 1 (DEC-860) binds the files above by their hashes. It also decides the proposals of the Gate page, each as the page states it. The verdict does not accept a new baseline, because a refused point changes the text and its hash. The draft with no refusal gives baseline v0.20 the subject SHA-256 53894afcb0dd2279b09a93f86a512ea96bd0f78f69f4d19df9c68844b1a7739c; when revision v0.56 comes after it, that revision gives baseline v0.21 the subject SHA-256 84c671e19de799b6d78056be773b189ab5d4ccc2b5bccbb9067d66a417abdb5f. When revision v0.56 merges first, this revision gives baseline v0.21 the subject SHA-256 f14be22e8866ba5c272e76c18846137aee3e8306259cdfdf9b5c2aef00f4a446. These values were computed with the placeholders DEC-V57-B and DEC-V57-D. With the real numbers the subject of v0.20 has SHA-256 e5e4c8cb245145bec15223514be245317e879f8bdd204efe1e7b73fd0717d58a. Stephen confirms the new baseline by its subject SHA-256 apart, after the review of the branch.

## 2. Files

- sdd/specs/sdd-first-gui/spec.md
- sdd/plan/plan.md
- sdd/tasks/tasks.md
- sdd/plan/adr/ADR-011-application-shells.md
- sdd/plan/adr/ADR-017-access-channels.md (section 4.1)
- sdd/plan/adr/ADR-020-simple-chat.md (section 4.1)
- sdd/plan/architecture.md
- docs/product/baseline-v0.20.md
- docs/product/baseline-v0.20-draft.md
- sdd/plan/ops/revision-v0.57.md (this file)

## 3. Path to governing and the build work (ordered, no dates; DEC-359)

1. The Gate 1 records commit: the DEC rows, and the number of each placeholder.
2. The text merges in one pull request after the one of revisions v0.54 and v0.55, and after v0.56 when v0.56 merges first. Stephen approves it, because it changes approved text.
3. The named parts of tasks section 48, in the order that the section gives. T-CHAT-18 may be tried first on a private branch that is not pushed, with the library installed with no install scripts.
4. The early use starts when the conditions of REQ-CHAT-19 are met, with its row in the records.

## 4. The public copy

The public text has other words in five places of the approved 01-changes.md, with no change of a rule. Three places are in spec.md and two in tasks.md; none is inside a baseline subject. The approved file has SHA-256 4c8e808794aa4107392fd2a1ff3ea9f79fe053e36a07689ca3f12cccc3d133f8. The placeholders are replaced by their DEC numbers: DEC-860 for the verdict of this revision and DEC-861 to DEC-866 for DEC-V57-A to DEC-V57-F. This manifest is the approved file 1461c5b968d6ef7ab62a183832da6135c37d6987031979ee2861ab472b28172d, with its status line, its list of files, these numbers, the sentence on the subject of v0.20 and this section.

### 4.1 Consequential repairs of revision v0.57

The review of the branch found old sentences outside the approved 01-changes.md that the approved rules make false or incomplete. This commit repairs them, and the header lines of the two ADRs name the revision. They are not part of the approved package, and Stephen reads them apart. No rule changes.

| Place | Old words | New words |
|---|---|---|
| ADR-020 point 3 | The file of ends holds one line for each Xoa, each hide and each real removal of a message: its number and the time, with no content. | The file of ends holds one line for each change of the state of a message (hidden, held, shown or removed): its number and the time, with no content. A line hidden also says its cause, the writer or a decision (revision v0.57). |
| ADR-017 point 2 | A restore can undo such a revocation, and the operator's guide says so. | (Revision v0.57) A restore does not undo such a revocation: it ends each credential of the backup (REQ-CH-03). |
| spec.md, plan.md and tasks.md, line 6 | v0.19 (draft for acceptance, docs/product/baseline-v0.19.md; | v0.19 (accepted, DEC-859, docs/product/baseline-v0.19.md; |
| spec.md, the row Revision v0.57 | §5, §13, §16, §20, REQ-ACC-15, ... AC-79, ... | §5, §13, §16, §20, REQ-ACC-15, REQ-DAY-12, REQ-GOD-09, REQ-CH-03, ... AC-65, AC-79, ... |
| plan.md, row ACC-07 | T-ACCESS-03, T-ACCESS-05, T-ACCESS-15 | T-ACCESS-03, T-ACCESS-05, T-ACCESS-15, T-LADDER-26 |
| plan.md, the early use | an exception to the order paragraph of this section. | an exception to the order of section 32 and of this section, and to the order of tasks sections 46 and 47. |
| architecture.md, open points | For CHAT the open place asks for new messages every few seconds; | For CHAT the open place asks for new messages at the times of REQ-CHAT-05; |
| plan.md, environments of the shells | as CyberSkill's organization if its D-U-N-S number is at hand, otherwise in his own name now and a transfer later, and its annual fee (DEC-300) | as CyberSkill's organization account (DEC-312), and its annual fee (DEC-300) |
| tasks.md, T-APPS01-06 | enrolment as CyberSkill's organization if its D-U-N-S number is at hand, otherwise in Stephen's name now and a transfer later, and its annual fee; | enrolment as CyberSkill's organization account (DEC-312), and its annual fee; |
| ADR-011, Decided, Q7 | otherwise Stephen's individual account and a transfer later) | otherwise Stephen's individual account and a transfer later; DEC-312 found the number at hand, so the account is CyberSkill's organization account) |
| ADR-017 and ADR-020, header lines | ADR-017 status: ...point 4 qualified by revision v0.52); ADR-020 status: proposed (revision v0.55, REV-SDD-055); ADR-020 derives_from: spec §33 REQ-CHAT-01 to REQ-CHAT-16 | ADR-017 status: ...point 4 qualified by revision v0.52; point 2 amended in revision v0.57); ADR-020 status: proposed (revision v0.55, REV-SDD-055; point 3 amended in revision v0.57); ADR-020 derives_from: spec §33 REQ-CHAT-01 to REQ-CHAT-19 |
