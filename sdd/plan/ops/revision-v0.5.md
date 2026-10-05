---
id: REV-SDD-005
title: Revision v0.5 — change manifest and review guide
status: draft (living annex; not part of the approved subject)
derives_from: DEC-080 (revise C-37); DEC-077 (spec-debt-DEC-077); DEC-078, DEC-079; PRG-310, PRG-319
owner: Stephen Cheng
---

# Revision v0.5 — change manifest

Revision v0.5 lets the coding agent push the branch of its own cloud session, because Create PR is only offered for a branch that is already on GitHub (PRG-319) and C-37 v0.4 forbids every agent push (DEC-080). It also states the optional pull-request approval message decided in DEC-077, which C-36 and ADR-007 still contradict (`spec-debt-DEC-077`). It is drafted on branch `rev/v0.5`. Nothing here governs until Stephen adopts constitution v0.5 (C-31); the other changed files govern only after a Gate 1 verdict names the package commit.

## 1. Changes

| File | Change | Source |
|---|---|---|
| `sdd/constitution.md` | Header 0.5. **C-37**: Stephen opens each PR; in a local session the agent commits and Stephen pushes; in a cloud session the agent may push that session's branch and nothing else, without per-push authorization; never `impl/first-wave`, another branch or a tag, no force push or deletion, never opens, approves or merges. **C-36**: the review standard (sections cited, findings or an explicit none, `Checked: …`) applies to C-11 and evidence reviews; a pull-request approval by a non-author on the head commit counts with or without a message, unless it holds an unfilled template slot. Traceability rows cite DEC-077, DEC-078, DEC-080 | DEC-080, DEC-077 |
| `sdd/plan/adr/ADR-007-…` | Decision 2 (who does what) and 3 (`review-evidence` rule) restated; three alternatives added (required `Checked:` line, Create PR without an agent push, bundle per session) | DEC-080, DEC-077, PRG-319 |
| `sdd/plan/plan.md` | Header 0.5, constitution v0.5; §1 delivery-controls row restated | DEC-080, DEC-077 |
| `sdd/tasks/tasks.md` | Header 0.5; §17 first common rule restated | DEC-080, DEC-077 |

Unchanged: the specification (no product requirement changes; it keeps citing constitution v0.4, whose product clauses are identical), architecture, ADR-001…006 and ADR-008. No identifiers are added or renumbered. No new work package or task: the tools already follow DEC-077 (`review_evidence.py`, PR template), and the cloud push needs no code.

## 2. Controls that do not depend on the agent

- The `impl/first-wave` ruleset (pull request with code-owner approval, required checks `gate` and `review-evidence`, no force push, no deletion, no bypass) rejects a direct push to the protected branch whatever the agent does. Read it back from the Rules API before adoption.
- The cloud GitHub proxy rejects tag pushes and branch deletions (Claude Code docs, "Configure cloud environments", GitHub proxy).
- The approval still comes from someone other than the author on the exact head commit; the agent cannot approve its own branch because commits are attributed to Stephen and the approver is Demo.

## 3. Path to governing

1. Readiness: Stephen reads this annex and the diff of `rev/v0.5` against `impl/first-wave`.
2. Adoption of constitution v0.5 (Stephen, C-31), recorded with the file's SHA-256 at the package commit. Following DEC-074, adoption governs process from then on: the agent may push its cloud session branch from that row.
3. C-11 review RV5 by Demo of the package commit (C-36 depth: sections cited, findings or an explicit none).
4. Gate 1 verdict by Stephen naming the package commit. No new scope token: v0.5 adds no work package (the verdict row says so).
5. Merge of `rev/v0.5` into `impl/first-wave`. Until the Gate 1 row exists, `status.py --check` reports the approved files as edited on this branch; that is expected for a revision branch.

## 4. Follow-ups once adopted (living records, no revision needed)

- `AGENTS.md` cloud-session rule and `sdd/plan/ops/cloud-sessions.md` working rules: the agent pushes its session branch at the end of each cloud session; Stephen opens the PR with Create PR.
- `sdd/records/standing.md` §3: DEC-078's no-push route marked superseded by the adopted C-37.
- `spec-debt-DEC-077` resolved by the row that records the Gate 1 of v0.5.

## 5. Correction (2026-10-05, REC-AUDIT-003)

- §2 says the ruleset has "no bypass". It has a bypass actor (Repository admin, pull requests only), recorded in PRG-200 and used once (PR #201, PRG-396). Revision v0.6 removes it (DEC-086); this annex is otherwise unchanged.
