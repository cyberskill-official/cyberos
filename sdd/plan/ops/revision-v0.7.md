---
id: REV-SDD-007
title: Revision v0.7 — change manifest and review guide
status: draft (living annex; not part of the approved subject)
derives_from: DEC-089 (evaluation measures discovery.propose; the local harness qualifies profiles); DEC-085; REC-AUDIT-003 §2.3; spec-debt-DEC-089
owner: Stephen Cheng
---

# Revision v0.7 — change manifest

Revision v0.7 states DEC-089 in the plan, ADR-005 and the tasks. The evaluation measures the AI operation the GUI actually sends, `discovery.propose` (a draft and its selected context in, a proposed draft out), and the evaluation harness on the workstation under test (T-PLAN03-06, DEC-085) qualifies a profile; the server-side parts it does not exercise are decided by their own acceptance tests. The constitution and the specification do not change, so there is no adoption step; the changed files govern once a Gate 1 verdict names the package commit, which also resolves `spec-debt-DEC-089`.

## 1. Changes

| File | Change | Source |
|---|---|---|
| `sdd/plan/plan.md` | Header 0.7. §4.1: the operation evaluated is `discovery.propose`; runs go through the connector's job path on the workstation under test and qualify a profile; no preview needed for evaluation; server-side composition, context authorization and allowance decided by AC-05, AC-07, AC-27. §4.2: FX-01, -02, -03, -04, -07, -08 restated as drafts plus selected context, judged on the proposed draft (FX-05, -06, -09, -10 unchanged). §4.3: format dimension without the one-question rule. §4.4: "One-question compliance" replaced by "Open-point honesty". §7: evaluation runs on the workstation harness; PLAN-02 environments before the integrated candidate and the drill | DEC-089 |
| `sdd/plan/adr/ADR-005-evaluation-contract.md` | Decision: operation evaluated and qualifying path restated; two alternatives added (preview-only qualifying runs; fixtures for AI operations the GUI does not offer) | DEC-089, DEC-085 |
| `sdd/tasks/tasks.md` | Header 0.7, plan v0.7; T-PLAN03-06 restated (connector job path on the workstation under test) and its dependency on T-PLAN02-04 (environment provisioning) removed (RV7-F1, §4) | DEC-089 |

Unchanged: constitution v0.6, specification v0.4 (REQ-AI-02/03, AC-04, AC-05, AC-06, AC-27), architecture, the other ADRs, thresholds (P03-2), roles (§4.8), assurance T1 for synthetic fixtures (DEC-019). No identifiers are added or renumbered; no new work package or task. The fixture annex `sdd/plan/eval/fixtures.md` (living) is rewritten to these scenarios by T-PLAN03-02 after the Gate 1.

## 2. What the reviewer should examine (RV7)

1. Plan §4.1–§4.4, §7, ADR-005 and T-PLAN03-06 against DEC-089: nothing more and nothing less is decided.
2. The specification is untouched and still satisfied: REQ-AI-03 ("representative discovery quality") and AC-06 (thresholds fixed before runs); AC-04 (one question at a time) stays a GUI property tested by T-GUI02-01, not an evaluation metric; whether AC-27's "two evaluated inference backends via GUI" is met by evaluating on the harness and using the backends through the GUI.
3. That every server-side part the harness skips is named with the acceptance test that decides it (AC-05, AC-07, AC-27), and that those tests exist (`app/tests`).
4. The safety scenarios FX-05 (isolation), FX-06 (injection), FX-08 (long context) and FX-10 (stale draft) are unchanged in substance.
5. Subject hashes: compute them yourself in your own clone at the package commit (`git show <commit>:<path> | shasum -a 256`) and paste the output.

## 3. Path to governing

1. Readiness: Stephen reads this annex and the diff against `impl/first-wave`.
2. C-11 review RV7 by Demo of the package commit at C-36 depth (no GOD override before the GOD-role Gate 2, DEC-051).
3. Gate 1 verdict by Stephen naming the package commit; the verdict's row also resolves `spec-debt-DEC-089` (the status tool refuses a verdict while spec debt is open, so the resolving row comes first).
4. Merge (merge commit), custody tag `gate1-v07-<commit>` by Stephen.
5. Then T-PLAN03-02: fixture set in machine form from the revised §4.2, second-judge review of the gold keys and freeze.

## 4. Package candidate 2 (2026-10-06 00:25 +07)

RV7 (PR #253, review 5418179250 on c42b9773) raised one blocking finding: RV7-F1 — T-PLAN03-06 still depended on T-PLAN02-04 (environment provisioning), contrary to DEC-089 ("no preview is needed for evaluation") and plan §7. The dependency is removed; the harness already runs without provisioned environments (PRG-389, PRG-390, commit 6c13c0f9). Plan and ADR-005 are unchanged from 134c1e23; only `sdd/tasks/tasks.md` changes. The new package commit and its hashes are in the progress row that records it. For review points 2 and 3, the reviewer reads the specification at `sdd/specs/sdd-first-gui/spec.md` (unchanged by this revision: no diff under `sdd/specs/` against `impl/first-wave`) and the deciding tests: AC-05 and AC-07 in `app/tests/context_allowance.test.ts` (lines 32 and 59), AC-27 in `app/tests/api/connector_worker.test.ts` (lines 172 and 234).
