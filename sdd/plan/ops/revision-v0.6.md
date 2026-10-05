---
id: REV-SDD-006
title: Revision v0.6 — change manifest and review guide
status: draft (living annex; not part of the approved subject)
derives_from: DEC-086 (pull-request approval optional on Stephen's PRs; batching of related work); REC-AUDIT-003; DEC-051, DEC-077, DEC-081
owner: Stephen Cheng
---

# Revision v0.6 — change manifest

Revision v0.6 states DEC-086: pull requests opened by Stephen merge on the required checks, with a human review when he requests one; pull requests by anyone else still need an approval by someone other than their author; code pull requests carry an independent agent review as evidence; the tasks of one feature or work package share one branch and one pull request, one commit per task; the ruleset's bypass actor goes. Second-person review stays where the baseline requires it, at Gate 1 and Gate 2 (C-11, U-06 A). Nothing here governs until Stephen adopts constitution v0.6 (C-31); ADR-007, plan §1 and tasks §17 govern only after a Gate 1 verdict names the package commit. No product requirement changes.

## 1. Changes

| File | Change | Source |
|---|---|---|
| `sdd/constitution.md` | Header 0.6. **C-37**: pull requests opened by Stephen; one branch and one pull request per feature or work package, one commit per task or distinct piece, related work batched, unrelated work separate; Stephen's PRs merge on `gate` and `review-evidence`, human review on request; others need a non-author approval; agent review on PRs touching `app/`, `sdd/tools/` or `.github/` before merge, evidence only (C-08); no bypass actor; a batch with migrations gets one staging run after merge; the cloud-push and per-push rules unchanged. **C-36**: the approval rule applies where C-37 requires an approval; a review Stephen requests names what it examined and its findings or an explicit none. Traceability rows cite DEC-086 and REC-AUDIT-003 | DEC-086 |
| `sdd/plan/adr/ADR-007-…` | Decision 1 (batch PR, one commit per task), 2 (who does what, agent review), 3 (`review-evidence` with the optional-author list), 4 (ruleset pull-request rule without required approval or code-owner review), 6 (bypass actor removed; PR #201 noted) restated; two alternatives added (one PR per task with required approval; GOD override for PR review — not available, C-32) | DEC-086, REC-AUDIT-003, PRG-396 |
| `sdd/plan/plan.md` | Header 0.6, constitution v0.6; §1 opening line and delivery-controls row restated | DEC-086 |
| `sdd/tasks/tasks.md` | Header 0.6, plan v0.6; §17 first common rule restated | DEC-086 |

Unchanged: the specification, architecture, ADR-001…006 and ADR-008. No identifiers are added or renumbered. No new work package or task.

Living files changed in the same pull request (no Gate 1 needed, effective when merged): `sdd/tools/review_evidence.py` (`decide`: the configured authors pass without an approval) with tests in `test_review_evidence.py`; `sdd/sdd.toml` and `sdd/tools/sdd_config.py` (`[review] approval_optional_authors = ["zintaen"]`), the scaffold template (`[]`) and `docs/guide/kit.md`; `.github/workflows/review-evidence.yml` (checks out the base branch's `sdd/sdd.toml` too); `AGENTS.md` conventions, `.github/pull_request_template.md` and `docs/guide/reviewer.md`. The tool change takes effect only when the ruleset stops requiring an approval (§3 step 6); until then GitHub still asks for one.

## 2. What the reviewer should examine (RV6)

1. C-37 and C-36 as written against DEC-086: nothing more and nothing less is decided.
2. C-11 and the baseline's U-06 A untouched: Gate 1 and Gate 2 still need another member's review of the exact subject when the approver contributed; C-32's list unchanged (C-37 not overridable).
3. ADR-007 Decisions 1–4 and 6 against the tool and workflow: `review_evidence.py` reads the list from the base branch; a pull request cannot add its own author to the list.
4. That one commit per task still lets `status.py` bind each task to its commit (task binding rows cite commits, not pull requests).
5. Subject hashes: compute them yourself at the package commit (`git show <commit>:<path> | shasum -a 256`) and paste the output.

## 3. Path to governing

1. Readiness: Stephen reads this annex and the diff against `impl/first-wave`.
2. Adoption of constitution v0.6 (Stephen, C-31), recorded with the file's SHA-256 at the package commit. Adoption governs process from that row (as DEC-074, DEC-081): batching starts then; approval stays required on GitHub until step 6.
3. C-11 review RV6 by Demo of the package commit at C-36 depth. No GOD override can stand in for it (DEC-051).
4. Gate 1 verdict by Stephen naming the package commit; no new scope token.
5. Merge of the pull request (merge commit). Until the Gate 1 row exists, `status.py --check` reports the approved files as edited on this branch; that is expected for a revision branch.
6. Ruleset `protect-impl-first-wave`, by Stephen, one step at a time with the agent, read back through the Rules API: pull-request rule — required approving reviews 0, code-owner review off, approval of the most recent push off, stale-approval dismissal off, conversation resolution on, merge commits only; required checks `gate` and `review-evidence` unchanged; bypass list empty (`bypass-actor`, PRG-399).

## 4. Follow-ups once governing (living records)

- `sdd/records/standing.md`: DEC-086 line marked in force; §6 `bypass-actor` removed once the read-back shows an empty bypass list.
- `sdd/records/lessons.md`: LSN-008 closed by the v0.6 controls (status-change line), LSN-021 noted as answered by batching.

## 5. Package candidate 2 (2026-10-05 22:48 +07)

RV6 (PR #251, reviews 5416947297 and 5417132865) raised two blocking findings, both corrected in commit `1d7e7b9a`, which is now the package commit: RV6-F1 — C-34 named "Demo's independent review of every pull request" as a compensating control; RV6-F2 — ADR-007's consequences said every merged change carries a non-author's statement and nothing merges without Demo. Subject hashes at `1d7e7b9a`: constitution `2d06dd7f6112b972587b45ae84e7a2273705b12dc23dc92a1c8c62b018b1cb1d`, ADR-007 `f5841296d581dd145d4dd4493f86a9ed6a705416d1f4190fa5b8114518496ba6`, plan and tasks unchanged from `0c95bcee`. RV6 continues on `1d7e7b9a`: the reviewer re-checks the two corrections and recomputes the four hashes.
