---
id: REV-SDD-STE-DRAFT
title: Plan for the ASD-STE100 revision - a rewrite of the approved texts that changes no meaning (draft manifest)
date: 2026-12-06
status: draft plan, not a package. No approved file is changed by this plan. The revision gets its number when it goes to Gate 1. The questions of section 9 are answered (DEC-411, DEC-412). Sections 2, 4 and 8 are replaced by sdd/plan/ops/revision-ste-plan-2026-12-26.md; DEC-628 puts a scan and Stephen's answers before the rewrite, and a content change after the scan gets its own revision (section 6 of that plan).
derives_from: DEC-410 (ASD-STE100 for all new text, and this revision with its Gate 1), DEC-411 and DEC-412 (the ten answers), DEC-409 (the four standards), DEC-408 (lows before Gate 2), DEC-407 (finishing SDD is v0.26 and v0.27 to their Gate 2s), DEC-372 and DEC-373 (yyyy.m.n versions, calver-revision, open), DEC-359 (ordered lists, no dates)
owner: Stephen Cheng (Gate 1, and adoption C-31 for the constitution); Claude (analyst, draft)
branch: analyst/record-four-standards-2026-12-06
---

# Plan for the ASD-STE100 revision

Stephen chose to rewrite the approved texts in ASD-STE100 now, as one revision with a Gate 1 (DEC-410). This plan tells which files change, in which order, how the meaning stays the same, how the work runs beside the SDD implementation without churn, and what Stephen sees at Gate 1. It does not contain the rewrite.

## 1. The one rule

The revision changes words only. It changes no requirement, criterion, constraint, decision reference, task, plan row or ADR point in meaning. A sentence that STE cannot say without a change of meaning stays as it is, and the manifest lists it with the reason. A content change is never mixed into the rewrite: section 6 lists the only content changes that can come with this revision, and each needs its own answer from Stephen.

## 2. Files and order

| Group | Files | Size today | Notes |
|---|---|---|---|
| 0 | `sdd/plan/ops/ste-word-list.md` (new living annex) | - | The project word list and style sheet: technical names and technical verbs that STE permits for this project (for example "pull request", "migration", "set aside"), one word for one meaning, the table of modal verbs (one obligation verb, one permission verb, one prohibition form), and the rules the checker tests. Not approved text. It comes first, so every group uses the same words. |
| 1 | `sdd/constitution.md` | 38 KB, 92 lines | After constitution v0.11 is adopted (v011-adoption). Needs adoption under C-31 as well as Gate 1. It is the smallest file and the top of the chain, so its terms set the terms below it. |
| 2 | `sdd/plan/architecture.md`, `sdd/plan/adr/ADR-001` to `ADR-019` | 17 KB and about 240 KB | ADR-016 (56 KB) is the largest. Each ADR is one unit of work. |
| 3 | `sdd/specs/sdd-first-gui/spec.md` | 360 KB, 32 sections | Each `##` section is one unit of work. |
| 4 | `sdd/plan/plan.md` | 254 KB, 29 sections | Each `##` section is one unit of work. |
| 5 | `sdd/tasks/tasks.md` | 241 KB, 41 sections | Each `##` section is one unit of work. `status.py` reads this file: its task rows and status words do not change. |

The order follows the chain of derivation: a lower document reuses the words of the document above it. Groups 2 to 5 can start before group 1 has its Gate 1, because the word list (group 0) fixes the terms.

Track B, without Gate 1 (these files are not approved text): `AGENTS.md`, `CLAUDE.md`, `README.md`, `docs/guide/*.md`, `.claude/agents/*.md`, `.github/pull_request_template.md` (a `.github/` change, so it needs the code owner's approval) and the kit's templates under `sdd/tools/templates/` (an `sdd/tools/` change, so it needs the independent agent review). Track B runs in ordinary pull requests under DEC-409.

Not in scope: the baselines (frozen), the rows of `decisions.md` and `progress.md` and the archives (append-only), earlier revision manifests, audits and other dated records, Stephen's quoted words, code, and the product's own screen text, error messages and agents (a later revision, DEC-412 Q7 A, ste-product-text-revision).

## 3. How the meaning stays the same

1. Sentence by sentence, inside one section. The writer keeps every identifier (C-, D-, REQ-, AC-, T-, DEC-, PRG-, ADR points, plan row ids), every heading and anchor, every table with its rows and first column, every token and status word that a tool reads, every code, path and literal in backticks or quotes, every number and every cross-reference.
2. A mechanical check runs on each unit before review. It compares the old and the new text and fails when one of these differs: the set of identifiers and where each one is; the set of backtick literals; the set of numbers; the count of headings and table rows; the task rows and status words that `status.py` reads. It also runs `status.py --check`, `sdd_docs.py --check` and the tests that read approved files (the slice-proof manifest, the Spec Kit adapter tests). The check is a small tool in `sdd/tools/` built as a task of this revision, with its own review. It also tests the STE writing rules and warns only, at first (DEC-412 Q6 A).
3. A pairing file puts the old and the new text of each identified item side by side. For each pair, an independent reviewer (`sdd-reviewer`, high effort, a session that did not write the text) writes "same meaning" or a finding. A change of meaning is a high finding. An unclear new sentence is a medium finding. An STE miss is a low finding.
4. Review and fix repeat until no finding of medium or higher is open. Every low is fixed before the group goes to Gate 1 (DEC-408).
5. A second reviewer takes a sample of pairs from each unit and tries to refute the first reviewer's "same meaning". A refuted pair sends the whole unit back to step 3.
6. The manifest counts the pairs checked, the sentences kept with their reasons, and every finding with how it was closed.

## 4. Beside the SDD implementation, without churn

1. One writer for each file group and one branch for each group. Inside a group, helpers write sections in parallel into separate files, and the group's writer joins them (DEC-328 rule 5).
2. Freeze rule. A section is frozen while a task in flight cites it. A task is in flight from its first commit until its binding row lands. A section is also frozen while a point revision (for example a v0.26.8) changes it. A citation map lists, for each task in flight, the sections that its task row, plan rows and requirements name. The writer takes only sections that are not frozen, and takes a frozen section after the task's binding row lands.
3. A point revision that changes a section always goes first. After its Gate 1, the writer rewrites that section again from the new approved text. The writer never merges old wording into new.
4. The rewrite changes no identifier, so code, tests and rows that cite the approved text stay valid. Each group's Gate 1 row says that no task's authorization or text changes in meaning.
5. A package whose Gate 2 comes after its texts were rewritten names in its delivery manifest both subjects and this revision's equivalence result.
6. Merge order. Each group's package commit merges before anything that would renumber what it cites (DEC-328 rule 5). The calver-revision is part of this revision (DEC-412 Q8 A), so each file gets one header change.

## 5. What Stephen sees at Gate 1

For each group (DEC-412 Q9 A: one Gate 1 for each of groups 1 to 5), one question that names: the package commit; each file with its old and new SHA-256 and its new version; the mechanical check's result; the reviewers' result (pairs checked, all "same meaning", sentences kept with reasons, rounds); every content change, which is only one from section 6 that he agreed to; and five pairs, old and new, for him to read. He answers with "approve" and the group, or names what he rejects. The constitution's group also asks for adoption under C-31.

## 6. Content changes that may come with this revision

These change meaning, so each one is stated apart from the rewrite. Stephen agreed to both (DEC-411 Q3 A, DEC-412 Q8 A):

1. C-37 states the four standards (DEC-409) and the rule that no low is open at a Gate 2 candidate (DEC-408). Today they are working rules in AGENTS.md. C-37's sentence that lows "are tracked as open items and fixed in a later pull request" agrees with DEC-408; the new sentences add the rule (c37-four-standards-text).
2. The yyyy.m.n versions of every approved document (DEC-372, DEC-373), with the mapping table of the standing register.

## 7. Choices that are the analyst's (for review)

1. One note at the top of each file says that the file was rewritten in ASD-STE100 with no change of meaning. The per-passage marks ("SPEC v0.nn") are not added to every passage, because every passage changes. Earlier marks stay.
2. Each file gets its next number in the yyyy.m.n form (section 6 item 2).
3. One commit for each unit of work, with the file and the section in its subject.

## 8. Order of steps (an ordered list, no dates)

1. Stephen answers the questions in section 9.
2. The analyst writes the word list (group 0). An independent review checks it.
3. A task builds the mechanical check and the pairing file (an `sdd/tools/` change, reviewed under DEC-409).
4. Groups 2 to 5 start in parallel, section by section, under the freeze rule. Group 1 starts after v011-adoption.
5. Each group runs the check, the reviews and the fixes until it is clean, and then goes to its Gate 1.
6. Track B runs beside them in ordinary pull requests.
7. After the last group, the standing register and the guides point at the rewritten texts, and the item ste-revision closes.

## 9. Answers (DEC-411, DEC-412, all as recommended)

- Dictionary: the official issue and its dictionary; Stephen requests it; the writing rules and the word list until then (Q5 A).
- Checker: a tool in `sdd/tools/`, warning only at first (Q6 A).
- Product text: a later revision (Q7 A).
- Code comments: new and changed comments follow STE (Q10 A).
- Calver: joined to this revision (Q8 A).
- Gate shape: one Gate 1 for each file group (Q9 A).
- C-37: states the four standards and the lows rule (Q3 A).

## 10. Risks

1. Size: about 1.1 MB of approved text. One Gate 1 for all of it is hard to read; one for each group is more questions.
2. A change of meaning that the reviewers do not see. Steps 3.2, 3.3 and 3.5 reduce this risk. The kept-sentence rule removes the pressure to force a sentence into STE.
3. Churn against tasks in flight. The freeze rule and the rule that point revisions go first control it.
4. STE word-level conformance needs the official dictionary. Stephen requests it (ste-dictionary-request). Until it arrives, the text follows the STE writing rules and the word list, and is not called conformant.
