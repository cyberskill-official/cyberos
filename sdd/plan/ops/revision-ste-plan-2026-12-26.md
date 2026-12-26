---
id: REV-SDD-STE-PLAN-2
title: The ASD-STE100 rewrite, the yyyy.m.n versions and C-37 - the plan after Stephen's answer of 2026-12-26
date: 2026-12-26
status: draft plan, not a package. No approved file changes by this plan. It replaces sections 2, 4 and 8 of sdd/plan/ops/revision-ste-draft.md; the other sections of that draft stay (the one rule, how the meaning stays the same, what Stephen sees, the answers of DEC-411 and DEC-412, the risks). DEC-628 changed section 6 of this plan, and for content changes after the scan it replaces section 6 of the draft.
derives_from: Stephen's answer "Giu lua chon cu: lam ngay" of 2026-12-26 (this branch's decision row), DEC-410, DEC-411, DEC-412 (the STE rewrite now, one Gate 1 for each file group), DEC-372 and DEC-373 (yyyy.m.n), DEC-408 and DEC-409 (the lows rule and the four standards), DEC-359 (ordered lists, no dates)
owner: Stephen Cheng (each Gate 1, and adoption C-31 for the constitution); Claude (analyst, draft)
---

# The ASD-STE100 rewrite: the plan after the answer of 2026-12-26

Stephen kept his choice of 2026-12-06: the rewrite of all approved text in ASD-STE100 starts now, in parallel with the SDD build, together with the new version numbers, and C-37 states the four standards. This plan gives the file groups, their order, the proof that no meaning changes, and what the version numbers need. It has no dates (DEC-359).

## 1. The approved text today

The approved paths of sdd/sdd.toml at main 46a9eb131 hold about 1.7 MB:

| File | Size | Notes |
|---|---|---|
| sdd/specs/sdd-first-gui/spec.md | 537 KB | 33 sections (§0 to §32) |
| sdd/tasks/tasks.md | 399 KB | `status.py` reads its task rows and status words |
| sdd/plan/plan.md | 361 KB | 32 sections (§1 to §31, and §24a) |
| sdd/plan/adr/ADR-001 to ADR-019 | 284 KB | ADR-016 76 KB, ADR-007 30 KB, ADR-019 27 KB, ADR-013 25 KB, ADR-017 21 KB; the others 1 to 17 KB |
| docs/constitution.md | 60 KB | adoption under C-31 as well as Gate 1 |
| sdd/plan/architecture.md | 17 KB | |

## 2. Content first: C-37 with revision v0.47

The four standards (DEC-409) and the lows rule (DEC-408) are a change of content, not of words (DEC-411 Q3 A). They go first and apart from the rewrite: revision v0.47 adds them to C-37, and Stephen adopts constitution v0.20 with its Gate 1. The STE rewrite of the constitution then starts from v0.20.

## 3. File groups and their order

The rule for the order: a group takes only text that no open branch and no revision in flight changes, and only sections that no task in flight cites (the freeze rule of the draft, section 4). Today no open implementation branch changes an approved file; revision v0.47 changes the constitution, spec, plan, tasks and ADR-019. The open tasks cite these ADRs: ADR-009 (ENT, T-ENT01-04), ADR-015 (MOD, T-MOD01-05, until the Gate 2 of SDD-MOD-01), ADR-010 (KEYS), ADR-012 (DAY, the notices), ADR-013 and ADR-007 (TEAM and STATE-02, the proofs), ADR-014 (MOD), ADR-016 (GOD-02 and GOD-03), ADR-017 (CH), ADR-018 (ENT) and ADR-019 (AGT, NOTE).

1. Group 0, the word list (`sdd/plan/ops/ste-word-list.md`, not approved text), and the check tool of section 4. Both come before any group.
2. Group 1, the quiet ADRs and the architecture: ADR-001 to ADR-006, ADR-008, ADR-011 and architecture.md, about 48 KB. No open task cites them, so they are the first Gate 1 of the rewrite and the test of the method.
3. Group 2, the constitution, after the Gate 1 of v0.47 (constitution v0.20). 60 KB, its own Gate 1 and adoption.
4. Group 3, the ADRs of the lanes, each after the binding rows of its lane land: ADR-007, ADR-009, ADR-010, ADR-012, ADR-013, ADR-014, ADR-015, ADR-016, ADR-017, ADR-018, ADR-019. About 253 KB; ADR-016 last, because most GOD branches cite it.
5. Group 4, the specification, section by section: first the sections that no task in flight cites (a citation map, made from the task rows of the lanes in flight, names them), then the others as their tasks land. One Gate 1 for the whole file when every section is done.
6. Group 5, the plan, in the same way as the specification.
7. Group 6, the tasks, in the same way. Its task rows, status words and every token that `status.py` reads stay byte for byte.

Groups 1 and 0 can run now. Groups 4 to 6 work in parallel on sections that are not frozen, each on its own branch with one writer (DEC-328 rule 5). A revision that changes a section (as v0.47 does) always goes first; the writer then rewrites that section again from the new approved text.

## 4. How a review proves that no meaning changes

The method of the draft's section 3 stays, with these points made exact:

1. A check tool in `sdd/tools/` (its own task and review under DEC-409) compares the old and the new text of each unit and fails when one of these differs: each identifier (C-, D-, REQ-, AC-, T-, DEC-, PRG-, ADR points, plan row ids) and its order; each backtick literal; each number; the count of headings, of table rows and of list items; each token and status word that a tool reads. It also runs `status.py`, `sdd_docs.py --check` and the tests that read the approved files.
2. The tool writes a pairing file: the old and the new text of each sentence group, side by side, under its identifier.
3. An independent reviewer (a session that did not write the text) marks each pair "same meaning" or writes a finding: a change of meaning is high, an unclear sentence medium, an STE miss low. Review and fix repeat until 0 high, 0 medium and 0 low.
4. A second reviewer takes a sample of the pairs of each unit and tries to show a change of meaning. One refuted pair sends the whole unit back to step 3.
5. A sentence that STE cannot say without a change of meaning stays as it is, and the manifest lists it with the reason.
6. Each group's Gate 1 question names the package commit, each file with its old and new SHA-256 and its new version, the result of the tool, the counts of the reviews and five pairs for Stephen to read.

## 5. What the version numbers need (DEC-372, DEC-373)

Each counter continues in the form `yyyy.m.n`: the next version of each document takes the month in which it is written and its own next counter. At main 46a9eb131 that is: spec `yyyy.m.55` (after v0.54), plan `yyyy.m.57`, tasks `yyyy.m.61`, constitution `yyyy.m.20`, architecture `yyyy.m.5`; each ADR has no version line today and gets one. If v0.47 passes Gate 1 first, the counters of the spec, the plan, the tasks and the constitution move one up. The numbers that DEC-373 gave as examples were the counters of 2026-12-04, not of today.

Before the first file changes its version line:

1. An inventory of every place that reads or writes a version: the frontmatter of the approved files; the generated blocks (`sdd_docs.py`: "CONST-SDD-001 v0.19"); `status.py`, `governed_paths.py`, `review_evidence.py`, `release_names.py` and their tests; the release workflows and the tag names; the kit's version; the baselines (frozen, they keep their numbers).
2. A baseline delta for D-035 and D-044 (DEC-372), accepted by Stephen.
3. The mapping table in the standing register (DEC-373).
4. A tool task that reads both forms, so that the rows, the tags and the frozen files keep their old numbers.
5. Each group then changes its own header once, with the rewrite (the draft's section 4 point 6).

## 6. The order of the steps (no dates)

DEC-628 changed this order. Steps 2 and 3 and the scope of step 2 are our proposal until Stephen confirms them (ste-scan-scope-order); only the quoted words of DEC-628 are Stephen's direction.

1. Revision v0.47 with C-37 (section 2), to its Gate 1 with constitution v0.20 (done, DEC-610).
2. The scan (DEC-628). Agents on the model fable at high effort read AGENTS.md, the constitution, the decision rows, the standing register, the baseline, the specification, the plan, the tasks, the ADRs and the guides (the coordinator's proposal of the scope to Stephen). They list logic faults, conflicts and possible merges. Each finding becomes a question to Stephen with its context, the options with their good and bad points, and a recommendation with its reason.
3. Stephen's answers, in batches. Each change of meaning goes into its own revision and gets its own Gate 1 before the rewrite of its group starts. This replaces section 6 of the draft for content changes that come after the scan.
4. Group 0 (the word list) and the check tool, each with its review.
5. The version inventory, the baseline delta for D-035 and D-044, and the tool task for both forms (section 5).
6. Group 1, to its Gate 1; it is the first file group in the new versions. The rewrite changes no meaning (section 4).
7. Groups 2 to 6 as section 3 orders, each to its own Gate 1.
8. Track B (AGENTS.md, the guides, the agent definitions, the templates) in ordinary pull requests beside them.
9. After the last group: the standing register and the guides point at the rewritten texts, and ste-revision, calver-revision and c37-four-standards-text close.

## 7. Risks of "now"

1. Each group needs a Gate 1 question to Stephen: seven of them, beside the Gate 2s of SDD.
2. A group waits for the lanes that cite its text, so groups 3 to 6 move only as the lanes merge.
3. The reviews of about 1.7 MB of pairs take many agent sessions; they run in parallel with the build and use the same review channel.
