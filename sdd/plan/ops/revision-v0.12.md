---
id: REV-SDD-012
title: Revision v0.12 — change manifest, readiness checklist and review guide (package candidate 1)
date: 2026-10-22
status: draft package for readiness, RV12 and Gate 1; not reviewed or approved
derives_from: DEC-157, DEC-162, DEC-165, DEC-166 (baseline v0.3, docs/product/baseline-v0.3.md; readable deltas docs/product/baseline-v0.3-draft.md); RV11-01 (PRG-1201)
owner: Stephen Cheng (readiness, Gate 1); Claude (analyst, draft); Demo (RV12)
branch: rev/v0.12-2026-10-22
---

# Revision v0.12 — SDD 1.0 as a self-hosted package

Revision v0.12 carries accepted baseline v0.3 into the approved subject: SDD 1.0 distributed as a self-hosted package, with install, upgrade, first owner without SQL, and licence (DEC-157, DEC-165). It states D-027 to D-035, AC-DIST-01 to 09, R-10 to R-17 and the U-07 to U-19 answers (DEC-162), and adds the work package SDD-DIST-01. U-11, the licence terms, stays open with Stephen: it is modelled as an open item and a dependency, and no licence term is stated anywhere. It also pays RV11-01 (Demo's non-blocking finding on revision v0.11), which was due in the next revision that touches the spec, plan, ADR-007 or tasks §17. The constitution and the baselines do not change.

## 1. Changes to the approved subject

| File | Change | Source |
|---|---|---|
| `sdd/specs/sdd-first-gui/spec.md` | version 0.8; derives from baseline v0.3 (and v0.2, which it extends), constitution v0.8, custody tag baseline-v0.3-accepted; REQ-SCOPE-05; new §18 REQ-DIST-01…13; §15 AC-DIST-01 to 09 with the baseline's text verbatim and a trace column; §16 the answered inputs and U-11 open; §17 one traceability row | DEC-157, DEC-162, DEC-165, DEC-166; RV11-01 (constitution line) |
| `sdd/plan/plan.md` | version 0.12; derives from SPEC v0.8 and baseline v0.3; constitution v0.8; §1 kit bullet: baseline v0.3 is the revision it waited for; §2 ADR-007 row restated to C-37 v0.8 and a new ADR-009 row; §6 rows DIST-01 to DIST-09 and a footnote; new §12 (what it adds, order, environments, preconditions of the first outside release, residual risks R-10 to R-17) | DEC-157, DEC-165; RV11-01 |
| `sdd/plan/adr/ADR-009-self-hosted-distribution.md` | new, proposed: release archive, installer (install and upgrade), upgrade order and failure handling, first owner without SQL, no CyberSkill defaults and no calls home, versions and CyberSkill's own installation; alternatives from the U-options not chosen | baseline v0.3 §3 to §10 |
| `sdd/plan/adr/ADR-007-delivery-controls-and-evidence-custody.md` | status names v0.12; derives from C-37 v0.8; Decision 2 restated to C-37 v0.8 (who opens, review before any merge whoever merges, the agent's delivery steps and what it never does) | RV11-01; DEC-169, DEC-170, DEC-176 |
| `sdd/tasks/tasks.md` | version 0.12; derives from SPEC v0.8, PLAN v0.12, baseline v0.3; §1 a v0.12 readiness row; §17 first bullet restated to C-37 v0.8; new §22 SDD-DIST-01, T-DIST01-01 to -12 with dependencies, deciding checks, judges and Files | DEC-157, DEC-165; RV11-01 |

Not changed: `sdd/constitution.md` (v0.8, adopted DEC-171), `sdd/plan/architecture.md`, ADR-001 to ADR-006 and ADR-008, the baselines, `docs/product/**`. No existing requirement, criterion, task or authorized scope is removed or narrowed; AC-43 stays unallocated.

## 2. Where baseline v0.3 is stated

| Baseline v0.3 | Spec | Plan / ADR | Tasks |
|---|---|---|---|
| D-027 one organization per installation, customer's accounts; DEC-102 narrowed (DEC-166) | REQ-SCOPE-05, REQ-DIST-01 | §12; ADR-009 | §22 preamble |
| Qualifying clauses (D-002, D-003, D-013 to D-015, D-018 to D-020, D-022, D-023, D-025, D-026, U-04) | REQ-DIST-02 | — | T-DIST01-01, -02, -07 |
| D-028 release; U-08 A | REQ-DIST-03, REQ-DIST-04 | ADR-009 Decision 1 | T-DIST01-03, -12 |
| D-029 install and configuration; U-07 A, U-10 A | REQ-DIST-05 | ADR-009 Decision 2 | T-DIST01-01, -04, -05 |
| D-030 upgrade; U-13 B, U-14 A | REQ-DIST-06 | ADR-009 Decision 3 | T-DIST01-06 |
| D-031 first owner without SQL; U-09 A | REQ-DIST-07 | ADR-009 Decision 4 | T-DIST01-02 |
| D-032 licence; U-12 A; **U-11 open** | REQ-DIST-10, §16 | §12 preconditions | T-DIST01-11 (blocked) |
| D-033 data ownership; U-16 B, U-18 A | REQ-DIST-02, REQ-DIST-08 | ADR-009 Decision 5 | T-DIST01-07 |
| D-034 security baseline carried over | REQ-DIST-09 | ADR-009 Decision 2 (verify) | T-DIST01-05, -06 |
| D-035 versioning, support, CyberSkill's own installation | REQ-DIST-04, REQ-DIST-10, REQ-DIST-11 | ADR-009 Decision 6 | T-DIST01-10, -12 |
| U-15 A recovery targets the operator's | REQ-DIST-02 | — | T-DIST01-08 |
| U-17 A (DEC-166), U-19 A | REQ-DIST-01; §16 | — | — |
| §12 AC-DIST-01 to 09 | §15 (verbatim) | §6 DIST-01 to DIST-09 | T-DIST01-09, -05, -05/-06, -06, -03/-04, -01/-03, -07, -02, -10 |
| §13 non-goals | REQ-DIST-12 | — | — |
| §14 R-10 to R-17 | — | §12 residual risks | — |

## 3. Open items this revision carries, not decides

- **U-11 licence terms** (`licence-terms-u11`, Stephen). Spec §16 and REQ-DIST-10 state that no term is stated; T-DIST01-11 is blocked on it; plan §12 makes it a precondition of the first outside release, not of this Gate 1 or of SDD-DIST-01's Gate 2. Until it is answered a release carries a placeholder notice that grants nothing and goes only to CyberSkill's own and test installations (plan §12, T-DIST01-11; a proposal for RV12 to examine, not a term).
- **`kit-licence`** (DEC-103) and **`kit-key-custody`** (DEC-123): preconditions of the first outside release; T-DIST01-12 depends on the second.
- **CyberSkill's changeover to releases** (REQ-DIST-11, AC-DIST-09): a separate decision of Stephen's; T-DIST01-10 waits on it, so AC-DIST-09 is decided after it rather than at SDD-DIST-01's first Gate 2.
- **Test installations, the release channel and any spend** keep their own authorizations (C-26); none is given by Gate 1.

## 4. RV11-01 paid

Demo's RV11 (review 5609292563, PRG-1201) found that ADR-007 Decision 2, tasks §17 and the `constitution:` lines of the spec and plan still described C-37 v0.7. This revision restates them to C-37 v0.8 (DEC-169, DEC-170, as restated by DEC-176), adding nothing C-37 does not say. Plan §2's ADR-007 row, which carried the same v0.7 wording ("the agent pushes only its own cloud session branch"; "agent-opened PRs (blocked)"), is restated with it. After the Gate 1 verdict the main session records `resolves:rv11-01`.

## 5. Readiness checklist (tasks §1, v0.12 row)

| Check | State at candidate 1 | Evidence |
|---|---|---|
| Constitution version referenced and adopted | v0.8, adopted DEC-171; unchanged by this revision | spec and plan frontmatter; DEC-171 |
| Baseline cited and custody intact | v0.3, SHA-256 aef1219a…53da, tag baseline-v0.3-accepted; `status.py` custody OK | spec, plan, tasks frontmatter; status output |
| Clarification exit: open inputs listed with owners and due points | U-11 (Stephen; due before the first outside release), `kit-licence`, `kit-key-custody`, the changeover decision; none silently defaulted | spec §16; section 3 above |
| Every D-027 to D-035 stated | yes | section 2 above |
| AC-DIST-01 to 09 each mapped to a task, a deciding check, planned files and a plan §6 row | yes; AC-DIST-09 after the changeover decision | tasks §22; plan §6 DIST-01 to DIST-09 |
| Plan/ADR consistency with the specification | ADR-009 against spec §18 and ADR-008 | RV12 point 3 |
| Tasks bounded, with dependencies and Files in the grammar of §0 | 12 tasks; `00NN` stands for the migration number taken at the first migration (§22 preamble) | tasks §22; RV12 point 4 |
| Nothing removed or narrowed | the diff adds sections and rows; restatements only in ADR-007, §17, plan §1 and §2 rows | `git diff <governing>..<package> -- sdd/` |
| Debts due in this revision | RV11-01 restated | section 4 above |
| Contribution attribution; RV review because the approver contributed | the drafting agent works under Stephen's direction (C-09: a tool identity), so the approver contributed; C-11 review RV12 by Demo | RV12 |
| Exact package hashes | section 8, recomputed by the reviewer | RV12 point 7 |

Readiness is Stephen's: he reads this annex and the diff and says "ready" in an analyst session, which records it.

## 6. What the reviewer should examine (RV12, Demo)

1. Scope: `git diff <governing>..<package commit> -- sdd/` changes only the files of section 1; the constitution, architecture, ADR-001 to ADR-006 and ADR-008 are byte-identical to `b2001c5c`.
2. Fidelity to the baseline: spec §18 and §15 against `docs/product/baseline-v0.3.md` (D-027 to D-035, the qualifying clauses, §3 to §13, AC-DIST-01 to 09). AC-DIST text is verbatim; nothing in §18 adds a product outcome the baseline does not state, and every P mechanism is marked P. No licence term is stated or implied.
3. ADR-009 against spec §18, ADR-008 and the kit's existing release practice (DEC-105, DEC-107, DEC-108, DEC-112): the decisions implement the B outcomes without weakening ADR-008 or C-37, and the alternatives are the ones the baseline weighed.
4. Tasks §22: each task bounded, with a deciding check that decides its criterion; dependencies acyclic and matching plan §12's order; Files real or plainly planned, in the grammar of §0. Whether `00NN` for the migration number is acceptable.
5. The three choices this draft makes that Stephen may want to change: (a) AC-DIST-09 decided after the changeover decision (T-DIST01-10), not at SDD-DIST-01's first Gate 2; (b) the placeholder licence notice that grants nothing until U-11 is answered; (c) the constitution left at v0.8, on the reading that its clauses govern how CyberSkill builds CyberOS and that REQ-DIST-02 states who holds S's powers inside a customer installation.
6. RV11-01: ADR-007 Decision 2, tasks §17 and plan §2's ADR-007 row against C-37 v0.8, restating it and adding nothing.
7. Subject hashes: run them yourself at the package commit (`git show <commit>:<path> | shasum -a 256`) for all 14 subject files and paste the output (DEC-147).

### Copy-ready review prompt (C-11, for Demo)

```text
RV12 — C-11 review of revision v0.12 (SDD 1.0 distribution), cyberskill-official/cyberos.
Package commit: <commit from section 8 of sdd/plan/ops/revision-v0.12.md>, on branch
rev/v0.12-2026-10-22, pull request <PR link>. Governing subject for comparison: b2001c5c (DEC-172).
Accepted input: baseline v0.3, docs/product/baseline-v0.3.md, subject SHA-256 aef1219a…53da (DEC-165);
readable deltas in docs/product/baseline-v0.3-draft.md; answers DEC-162; U-11 open.
Read sdd/plan/ops/revision-v0.12.md sections 1 to 6 and review the package at C-36 depth, point by
point as its section 6 lists: scope of the diff; fidelity of spec §18 and §15 to the baseline (no
added outcome, no licence term); ADR-009 against spec §18, ADR-008 and the kit release practice;
tasks §22 (bounded, deciding checks, dependencies, Files); the three choices in point 5; the RV11-01
restatement against C-37 v0.8. Run the 14 subject hashes yourself at the package commit and paste
the output. Post one review on the pull request at the package commit with: the commits checked,
findings by severity (blocking / non-blocking) each with file, section and evidence, or an explicit
"none", a "Checked:" line, and your hash output. Your review is the C-11 review; Gate 1 is Stephen's.
```

## 7. Path to governing

1. Readiness: Stephen reads this annex and the diff against `impl/first-wave`; an analyst session records it.
2. C-11 review RV12 by Demo at C-36 depth, with the hashes run by the reviewer.
3. Gate 1 verdict by Stephen naming the package commit, recorded in an analyst session; proposed tokens `gate:1 verdict:approve subject:<commit> scope:SDD-DIST-01` (the new package; the restatements govern all authorized work with the subject).
4. Merge (merge commit) only after that verdict; custody tag `gate1-v012-<commit>` by Stephen; the main session records `resolves:rv11-01`.
5. Implementation of SDD-DIST-01 in an implementer session, with test installations, the release channel and any spend authorized separately.

Until the Gate 1 verdict names the package commit, `status.py --check` on this branch reports the approved files as edited; that is expected for a package candidate and clears with the verdict, as on v0.10 and v0.11. The `gate` check fails on this pull request until then.

## 8. Package candidate 1 (2026-10-22)

Commit `ef1722a7` on `rev/v0.12-2026-10-22`, from `impl/first-wave` 7d525cde (approved subject identical to the governing `b2001c5c`). The commit is written here by a later records commit, since a commit cannot name itself; the full id is in the progress row that records the package. Subject SHA-256 at that commit (RV12 recomputes them):

| File | SHA-256 |
|---|---|
| `sdd/constitution.md` (unchanged, v0.8) | `76746cc6e87b659792a906db36d539c045683064e2ae5286237891f1743faa62` |
| `sdd/specs/sdd-first-gui/spec.md` | `8f74a22d208d64ec1ace8ad64740c8102f91a3db2f91b33e09652a247ebca674` |
| `sdd/plan/plan.md` | `0b2aab532810dd229ffefdbcae1bd09dadc34a2b7ab352a205f3de26cda943d0` |
| `sdd/plan/architecture.md` (unchanged) | `2f52906bed901e9896d4b91fcba46f60359d544b719516f0ce3396c57c1e5029` |
| `sdd/tasks/tasks.md` | `c6d099629feddad7bbb9d9dea437890b6c8d1cc276fec6822381bc9971728916` |
| `sdd/plan/adr/ADR-001-state-model.md` (unchanged) | `9c9cac70b226db3461a05db326791a71a7acb1c7e1656e0a299724d438339f16` |
| `sdd/plan/adr/ADR-002-adapters-as-projections.md` (unchanged) | `90cce64ebecde43a791ee71835e75611144f0c3f9183654ee6f5d30e64253bdd` |
| `sdd/plan/adr/ADR-003-workstation-connector.md` (unchanged) | `133788f3955ffa83b53c0a8044c2852eab35cb2ee279746a0aaa5f65173f4031` |
| `sdd/plan/adr/ADR-004-recovery-design.md` (unchanged) | `b6957f40680ea1f5530b58c683b242790eef56bad9b80ea9c55195f89ab99d7b` |
| `sdd/plan/adr/ADR-005-evaluation-contract.md` (unchanged) | `2792fbbbdbbe0285f5bb4080fca4e07c5c004fed035f4f170be77081839f294f` |
| `sdd/plan/adr/ADR-006-repository-layout-and-custody.md` (unchanged) | `657e3c68d30f5eb86b72344e8ba0e90046d8093cca02ca1040a45749dcdbf011` |
| `sdd/plan/adr/ADR-007-delivery-controls-and-evidence-custody.md` | `1eb9e211daf041f1a1b05abe209c516115b175336e57b5b4ef26fa76cca7ca86` |
| `sdd/plan/adr/ADR-008-security-baseline-and-database-privileges.md` (unchanged) | `7fdfbbda7bea48c11bbfa40c120750a91eb001fe6021fa84cad03619aee8e687` |
| `sdd/plan/adr/ADR-009-self-hosted-distribution.md` (new) | `2d31bc0b813bd4bad6c8ca0a434bad5cae342de5d246d7063c2be34eaf5b26a4` |
