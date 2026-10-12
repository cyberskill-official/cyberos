---
id: REV-SDD-008
title: Revision v0.8 — change manifest and review guide (draft)
date: 2026-10-07
status: draft (living annex; not part of the approved subject). Change list only — no approved file is edited until Stephen asks for the package
derives_from: DEC-097 (repository access control, B2 through revision v0.8); DEC-098 (agent identity); DEC-099 (named approvers); PRG-546 (read-back); DEC-086; DEC-071; spec-debt-DEC-097; DEC-121 and REC-AUDIT-004 (section 6, proposed, added 2026-10-12)
owner: Stephen Cheng
---

# Revision v0.8 — change manifest (draft, 2026-10-07)

Revision v0.8 states DEC-097. Pull requests by anyone but Stephen keep needing another person's approval (`review-evidence`, DEC-086). What changes is that `review-evidence` can no longer be satisfied by the pull request itself. The ruleset requires code-owner review, and `CODEOWNERS` owns `/.github/` only, naming `@zintaen` and `@cyberskill-demo`. So any change to a workflow, including one that would fake `review-evidence` or `gate`, needs a code owner's approval. Stephen cannot approve his own pull requests, so his `.github/` pull requests then need Demo's approval. His other pull requests still merge on the required checks.

The constitution changes (C-34, C-37), so constitution v0.7 needs adoption under C-31. ADR-007, plan §1 and tasks §17 govern only after a Gate 1 verdict names the package commit. No product requirement changes and no work package is added.

Why a revision is needed: ADR-007 Decision 4 says the ruleset requires "no approving review and no code-owner review". C-37 says a pull request opened under Stephen's account "merges when the required checks `gate` and `review-evidence` pass". B2 contradicts both.

## 0. Facts this draft rests on (read back 2026-10-07, PRG-546)

- One ruleset, `protect-impl-first-wave` (24409527), on `refs/heads/impl/first-wave`. Its rules:
  - `deletion` and `non_fast_forward`.
  - Required checks `gate` and `review-evidence` from integration 15368 (GitHub Actions), strict.
  - Pull-request rule: 0 approvals, `require_code_owner_review: false`, thread resolution on, `require_extra_approval_for_unattributed_changes: true`, merge only.
  - No bypass actor.
- `review-evidence.yml` runs on `pull_request`. It takes its workflow file from the pull request and checks out only `sdd/tools/` and `sdd/sdd.toml` from the base ref. So the rule script and the author list cannot be changed by the pull request they judge, but the job that runs them can.
- A `CODEOWNERS` file exists at the repository root (80abdca9): `* @zintaen @cyberskill-demo`. GitHub reports no errors in it, so it already acts as the suggested-reviewer list on every path. Its comment says the ruleset requires a code-owner approval, which has been stale since PRG-417. There is no `.github/CODEOWNERS`.
- The secret scan in `sdd-gate.yml` starts at `repository.legacy_tip` and, on a pull request, requires it to be an ancestor of the pull request's base commit (PR #275, M2 of agent review 6051592185 and N-M1 of 6053628761). It may also not move past the base's own value (P-L3 of agent review 6054409610). Both values are read as data from the commits' trees by an isolated `python3 -I` in the gate's first step, before any code from the pull request runs, so no change outside `/.github/` steers the read (Q-L1 of 6055432905, R-L1 of 6056200062), and gitleaks takes its rules from `.github/gitleaks.toml` only, with no allow-list keyed on a path, the line or the match, merge commits' own diffs scanned, and each commit object as stored (every header, the author, committer and any extra header, and the message) and the file names scanned behind a fixed prefix that no file-type sniff mistakes for binary (S-M1 of 6057732754, T-M1 and T-L1 of 6059142156, U-L1 and U-L3 of 6063180672, V-L1, V-L2 and V-L4 of 6064260444, L2 of 6066329394); a file that starts with a UTF-16 byte-order mark is refused, so is a commit object that is not UTF-8, or whose encoding header names another encoding or appears twice (L2-R of 6078274992, L2-R2 of 6083604295), the identities and message are also scanned as git log re-encodes them, and content in Git LFS or in an encoding the rules cannot read (UTF-16 without a byte-order mark, UTF-32, compressed or encoded data) is not scanned; the comparison is skipped only when the base's file cannot be read, so a broken value can be repaired. Every commit of the pull request therefore stays in the scan, and no pull request narrows later scans, so once `/.github/` has code owners `/sdd/sdd.toml` needs no code owner for the scan range. A value that could break later scans fails the pull request that sets it. The records check and the tool tests still run the pull request's own `sdd/tools/` and `sdd/sdd.toml`; the agent review at C-37 examines those changes.
- Tags `baseline-*` and `gate1-*` and the branch `legacy/v1` get their own rulesets under DEC-097 now; those are settings, not part of this revision.

## 1. Changes to the approved subject

| File | Change | Source |
|---|---|---|
| `sdd/constitution.md` | Header 0.7, adoption "v0.7 proposed under DEC-097 (REV-SDD-008)". **C-37**: after "merges when the required checks `gate` and `review-evidence` pass", add "and, when it changes `.github/`, when a code owner other than its author approves its current head commit (Demo)". Replace "The branch ruleset has no bypass actor." with "The branch ruleset requires code-owner review and has no bypass actor; `.github/CODEOWNERS` owns `/.github/` and names Stephen and Demo, so a change to the workflows that produce the required checks always carries a second person's approval." Cite DEC-097. **C-34**: change "Pull requests opened by Stephen need no human approval (DEC-086)" to "Pull requests opened by Stephen need no human approval unless they change `.github/` (DEC-086, DEC-097)". Traceability rows for C-34 and C-37 gain DEC-097 | DEC-097 |
| `sdd/plan/adr/ADR-007-delivery-controls-and-evidence-custody.md` | **Decision 2**: Stephen's pull requests merge on the required checks, except that a change to `.github/` also needs Demo's code-owner approval. **Decision 3**: correct "so a PR cannot change the rule that judges it". The rule script and list cannot be changed by the PR they judge, but the workflow file runs from the PR, and Decision 4 closes that. **Decision 4**: the ruleset requires code-owner review (approvals 0); `.github/CODEOWNERS` owns `/.github/` only (`@zintaen @cyberskill-demo`), including the `CODEOWNERS` file itself; the root `CODEOWNERS` is removed; elsewhere `review-evidence` alone decides. **Context**: add the gap. **Alternatives**: add A (native required approval plus an admin bypass for Stephen's merges: rejected because the bypass also skips `gate` and C-37 forbids a bypass actor) and "only the tag and legacy/v1 rules" (does not close the gap). **Consequences**: Stephen's `.github/` pull requests wait on Demo, and there is no fallback approver (DEC-099 names only Stephen and Demo); Dependabot's GitHub-Actions pull requests need Stephen's or Demo's approval, as they do now | DEC-097 |
| `sdd/plan/architecture.md` | Header: version and status restated (it still says "0.1-draft … nothing here is selected" although every Gate 1 since DEC-039 approved it); no content change (REC-AUDIT-001 F-2, closure ledger 2026-10-08) | REC-AUDIT-001 F-2 |
| `sdd/plan/plan.md` | Header 0.8. §1 table, delivery-controls row: "his pull requests merge on the required checks" becomes "…, and those that change `.github/` also need Demo's code-owner approval"; DEC-097 added to the citation | DEC-097 |
| `sdd/tasks/tasks.md` | Header 0.8, plan v0.8. §17 common rules: the same change to the sentence on Stephen's pull requests; DEC-097 added | DEC-097 |

Unchanged by the DEC-097 rows: specification v0.4, architecture, other ADRs, `review_evidence.py`, `sdd.toml` (`approval_optional_authors` stays `["zintaen"]`), no new identifiers. The DEC-099 block below changes `sdd.toml` after the Gate 1 (§2 step 2).

Added by DEC-099 (named approvers, 2026-10-08):

| File | Change | Source |
|---|---|---|
| `sdd/constitution.md` | **C-36**: "it counts when someone other than the author gives it on the current head commit" becomes "it counts when an account listed under `[review] approvers` in `sdd/sdd.toml`, other than the author, gives it on the current head commit". **C-37**: "also needs an approval by someone other than its author" becomes "…by a listed approver other than its author". DEC-099 added to both citations | DEC-099 |
| `sdd/plan/adr/ADR-007-delivery-controls-and-evidence-custody.md` | **Decision 3**: `review-evidence` counts approvals only from `[review] approvers`, read from the base branch with the exempt-author list; Consequences: a member with Read access cannot satisfy the check | DEC-099 |
| `sdd/plan/plan.md`, `sdd/tasks/tasks.md` | §1 row and §17 rule: "a non-author approval" becomes "a listed approver's approval" | DEC-099 |

After the Gate 1: §2 step 2 sets the approver list; the tool support landed before it (kit-config-verify, PR #271). The membership and the activation at this Gate 1 are the agent's derivation from C-36 v0.6 and the roster (DEC-010, DEC-013, DEC-067), recorded as such in PRG-571 and confirmed by Stephen (DEC-100).

DEC-098 (agent identity, 1C): C-37's "work reaches `impl/first-wave` only through pull requests opened by Stephen" changes only once `agent-account-check` is recorded and Stephen chooses the machine account. If that happens before this package is frozen, C-37, ADR-007 Decision 2 and `approval_optional_authors` are restated here; otherwise a later revision does it, and this revision states nothing about agent accounts.

## 2. Follow-ups outside the approved subject, after the Gate 1 (order matters)

1. Pull request (Stephen) that adds `.github/CODEOWNERS` with `/.github/ @zintaen @cyberskill-demo` and an accurate comment, and deletes the root `CODEOWNERS`. It changes `.github/`, so it gets the independent agent review (C-37). It merges on the required checks while the rule is still off.
   - Done first because turning the rule on with the root `*` line would make every pull request of Stephen's need Demo.
2. Pull request (Stephen) that sets `approvers = ["zintaen", "cyberskill-demo"]` in `sdd/sdd.toml` (DEC-099, DEC-100) and, in the same pull request, changes `test_review_evidence.test_repository_list_is_empty_until_the_v08_gate` to expect that list. It changes `sdd/tools/`, so it gets the independent agent review; it may ride with step 1.
3. Ruleset `protect-impl-first-wave`, Stephen, one step at a time: Require review from Code Owners on. Everything else unchanged. Read back through `gh api repos/cyberskill-official/cyberos/rulesets/24409527` (`require_code_owner_review: true`).
4. Probe: a pull request by Stephen that touches `.github/` shows the code-owner review requirement, and one that does not touch it merges on the checks. Read back and recorded.
5. Records:
   - `resolves:spec-debt-DEC-097` at the Gate 1 row.
   - `resolves:member-write-access` only after step 3's read-back.
   - Comments in `review-evidence.yml` and `sdd.toml` and AGENTS.md's PR paragraph restated (the AGENTS.md change runs through `sdd_docs.py`).

## 3. What the reviewer should examine (RV8, Demo)

1. C-34, C-37, ADR-007 Decisions 2–4, plan §1 and tasks §17 against DEC-097: nothing more and nothing less is decided.
2. That every route to a passing `review-evidence` or `gate` check without a second person passes through `/.github/`. Test one route by hand that this draft has **not** verified: can a workflow on a side branch that is never merged (for example `on: push`) use its token to create a check run named `review-evidence` on another pull request's head commit through the Checks API? If it can, code-owner review does not close it, and the Write role stays the boundary (`member-write-access`). The ADR then says so.
3. That `CODEOWNERS` in `.github/` covers itself, and that GitHub reads code owners from the base branch, so a pull request cannot remove its own requirement.
4. That Dependabot's GitHub-Actions pull requests stay mergeable (they already need a non-author approval).
5. Subject hashes: compute them yourself at the package commit (`git show <commit>:<path> | shasum -a 256`) and paste the output.

## 4. Path to governing

1. `agent-account-check` is recorded, or Stephen defers the agent account to a later revision (DEC-098); approver-list and agent-identity are answered (DEC-099, DEC-098). The agent then writes the package on a revision branch, edits only the files in §1, and records the subject hashes.
2. Readiness: Stephen reads this annex and the diff.
3. Adoption of constitution v0.7 (Stephen, C-31), recorded with the file's SHA-256 at the package commit.
4. C-11 review RV8 by Demo at C-36 depth.
5. Gate 1 verdict by Stephen naming the package commit; no new scope token.
6. Merge, then the follow-ups in §2.

## 5. Stale approved text noted for this revision (2026-10-12)

- `sdd/plan/plan.md` section 6 is headed "Verification map (deciding tests; all unrun)". That was true at the plan's approval and is now false for most rows: tests that name their criterion run at every gate and in stored reports (REC-AUDIT-004 F-031). The heading is approved text (C-13), so it stays until this revision. Until then, run state is derived from the progress log's binding rows (`commit:`, `checks:`, `report-sha256:`) and `status.py`, never from the heading. Proposed change for the v0.8 package: the heading becomes "Verification map (deciding tests)", followed by one sentence: "Whether a deciding test has run, and on which commit, is derived from the progress log and the stored reports, not stated here." No content of the table changes.

## 6. Proposed additions from REC-AUDIT-004 (DEC-121, token v08-audit4-gaps), added 2026-10-12

**Status: proposed draft text, not decided and not part of any package.** DEC-121 puts these five specification gaps into this revision, so one C-11 review and one Gate 1 settle them before the first Gate 2 (DEC-118). The wording below is a starting draft for the analyst session that writes the package; identifiers marked `xx` are assigned then. Until the v0.8 Gate 1 names its commit, each gap counts as awaiting Gate 1, never resolved (REC-AUDIT-004 section 6, G6). Code fixes that need no approved text go ahead now on the C-33 bug path (DEC-121): the pairing-code attempt limit and the admission check on org_policy and profiles. The evidence for each gap is in sdd/records/audit-2026-10-11-sdd-detail.md under its finding id.

| Gap | Proposed change (draft) | Files | Source |
|---|---|---|---|
| Accessibility (F-058) | Spec: new requirement REQ-UI-xx (B): "Every input, select and textarea in the GUI has a programmatic label (a visible label element or an accessible name); every status, error or result message an action produces is announced through a live region (role status or alert); after an action that refreshes the screen, focus stays on or returns to a defined element. The first wave does not claim conformance to WCAG 2.2 AA." New criterion AC-xx: "An automated accessibility scan run by the Playwright smoke on every screenshot state reports no control without a label or accessible name and no status message outside a live region; the report is stored with its SHA-256." Plan section 6: a row for AC-xx, due F. Tasks: one task for the label and live-region pass and the smoke scan, in an existing GUI package or a new one, as the package decides | spec.md, plan.md, tasks.md | DEC-121; F-058 |
| Pairing-code limits (F-034) | Spec: refinement (P) of REQ-AI-08: "A pairing code carries at least 48 bits of entropy, is valid for at most 10 minutes, is single-use, and is invalidated after 5 failed exchange attempts; the pairing endpoint limits attempts per client and answers 429 beyond the limit." New criterion AC-xx: "Five wrong codes against one issued code invalidate it and the correct code is then refused; a burst of pairing requests from one client beyond the limit is refused with 429." Plan section 6 row, due F | spec.md, plan.md | DEC-121; F-034 |
| Reads before admission (F-035) | Spec: AC-02 gains one sentence: "Organization policy (including the spend cap) and the inference profile catalog are protected records: an authenticated user who is not admitted reads none of them through the GUI or a direct request." No new identifier; the deciding test is an unadmitted-session read of org_policy and profiles that returns zero rows, while an admitted member still reads them. Alternative left to the package: state instead that both are organization metadata readable by any authenticated account (not recommended by the audit) | spec.md, plan.md (section 6 row of AC-02) | DEC-121; F-035 |
| Reject verdict and Changes requested (F-051) | Spec section 5, Delivery row: add "Changes requested is not a stored state: a delivery is in it while it has at least one open blocking finding (shown as an acceptance blocker). The database records Gate 2 acceptance only; a reject verdict is a decision-log row in the records-level Gate 2 format (`gate:2 verdict:reject`, sdd/records/gate2-record-and-review.md section 4), stating what would change it." Alternative left to the package: an explicit changes-requested decision kind written by the approver, which needs a migration and a criterion | spec.md | DEC-121; F-051 |
| The kit as a product (F-006) | Needs Stephen's choice before drafting the final text (open question for the package, not decided by DEC-121). Draft for option A, the audit's recommendation: plan section 1 (or the spec's scope section) states "sdd/tools, including the SDD kit and its releases, is process tooling (REC-AUDIT-002 F-13), not a product deliverable of the accepted baseline; its use in CyberSkill repositories, including the gam pilot (DEC-106, DEC-115), is a pilot of the method. Distribution to any organization outside CyberSkill (DEC-103) waits for a baseline revision that adds a kit package with criteria (install and verify, pin and signature, read-only view, update path, licence) and a Gate 1." Option B instead starts that baseline revision now; it is outside this revision's scope (a baseline change, D-008) | plan.md or spec.md; standing.md section 3 after the Gate 1 | DEC-121; F-006; DEC-101, DEC-103, DEC-123 |
