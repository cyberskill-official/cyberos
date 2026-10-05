---
id: ADR-007
title: Delivery controls and evidence custody
status: proposed (revision v0.4; amended in revisions v0.5 and v0.6)
derives_from: constitution C-36, C-37 (v0.5); DEC-041, DEC-066, DEC-069, DEC-070, DEC-071, DEC-077, DEC-078, DEC-080, DEC-086; REC-AUDIT-002 F-02, F-04, F-05, F-06; REC-AUDIT-003; PLAN-RW-001 RW-SAFE-03, RW-SAFE-04, RW-ENF-01, RW-ENF-03; plan §1, §3.1a, §3.1b
---

# ADR-007 — Delivery controls and evidence custody

**Context.** Until 2026-10-04 nothing stopped a bad merge: the ruleset on `impl/first-wave` blocked deletion and force pushes only, no product change had gone through a pull request, and nobody reviewed implementation commits (REC-AUDIT-002 F-02, slide 12.9–12.10). Completion was not bound to commits (F-04). CI reports expired after 30 days and staging reports were overwritten on Stephen's machine (F-06). One person holds every authority (F-05), so the controls must make a second person's review binding. They must also stay within what the pilot pays for: GitHub's paid security add-ons stay off (DEC-071), and CI minutes are billed per job, rounded up to a whole minute. The workflows `sdd-gate.yml`, `review-evidence.yml`, `review-evidence-rerun.yml` and `CODEOWNERS` were merged in remediation batch 1. This ADR records them as the planned mechanism, so the approved subject describes what the team does.

**Decision (proposed).**
1. **One pull request per feature or work package, one commit per task (DEC-086).** The tasks of one feature or work package go on one branch and one pull request into `impl/first-wave`; each task, or other distinct piece of work, is its own commit with its id first in the subject, so task binding rows (`commit:`) keep pointing at the commit that did the work. Other related work (records of the same session, a fix found while building) joins the same pull request; unrelated work gets its own. A light-path bug or gap fix (C-33) may ride in the batch it was found in or go alone. The PR names its tasks, their criteria and their evidence (PR template). A batch that adds migrations gets one staging run after it merges.
2. **Who does what (DEC-069, DEC-080, DEC-086).** Stephen opens pull requests. A pull request opened under his account merges once the required checks pass; a human review happens when he requests one (a requested review names what it examined and its findings or an explicit none, C-36). A pull request opened by anyone else needs an approval by someone other than its author; GitHub never lets an author approve their own PR. Before Stephen merges a pull request that changes `app/`, `sdd/tools/` or `.github/`, an independent agent review is posted on it: a separate session that has not seen the work reads the diff against the tasks and criteria and posts its findings or an explicit none as a PR comment headed "Agent review — not a human review, not an approval". It is evidence for Stephen and for the evidence reviewer at Gate 2, never an approval (C-08). Second-person review stays at the gates (C-11). In a local session the agent commits locally and Stephen pushes the branch. In a cloud session the agent pushes the session's own branch (`claude/…`) so that Stephen can open the PR from it; it never pushes `impl/first-wave`, another branch or a tag, never force-pushes or deletes, and never opens, approves or merges (DEC-041). The ruleset's pull-request and required-check rules (3, 4) already reject a direct push to `impl/first-wave`, so the protected branch does not rely on the agent's restraint. Commits are attributed to Stephen, with the agent's co-author trailer as the tool identity (C-09). Dependabot PRs are approved by Stephen or Demo.
3. **Required status checks** in the branch ruleset:
   - `gate` (`sdd-gate.yml`). The `app` job runs typecheck and Vitest on PGlite and uploads the report. The `gate` job runs the records check (`status.py --check`), the generated-docs check (`sdd_docs.py --check`), the unit tests of the tools with seeded faults, `npm audit` (high and critical fail) and gitleaks over the SDD-era history. It fails unless `app` succeeded. ESLint, the schema snapshot and Semgrep join this job as they land. They are not added as separate required checks.
   - `review-evidence` (`review-evidence.yml`). For a pull request whose author is listed under `[review] approval_optional_authors` in `sdd/sdd.toml` (Stephen's account), the check passes without an approval (DEC-086). For any other author it passes only when someone other than the author has approved the current head commit (DEC-070 as amended by DEC-077); the message is optional, and an approval that still holds an unfilled template slot is not counted. The rule and the list are read from the base branch's copies of `sdd/tools/review_evidence.py` and `sdd/sdd.toml`, so a PR cannot change the rule that judges it. The check runs only on pull-request events, so GitHub sees one required check per commit. When a review is submitted, edited or dismissed, `review-evidence-rerun.yml` re-runs that same run (fix for the duplicate-check defect, PRG-224).
4. **Pull-request rule of the ruleset.** A pull request is required for every change to `impl/first-wave`, with conversation resolution and merge commits only; the ruleset requires no approving review and no code-owner review, because `review-evidence` (3) decides which pull requests need an approval. `CODEOWNERS` stays as the reviewer list GitHub suggests.
5. **Merge commits only.** Squash and rebase merges are disabled, and "require linear history" is off on purpose. Both rewrite commit ids, so task binding rows (`commit:`) and evidence named by commit would cite ids that are not on the branch. The push run of the merge commit is the evidence for the merged tree. Push runs are never cancelled.
6. **No bypass actor.** Re-running a failed check is allowed and is not a bypass. The Repository-admin bypass configured with RW-ENF-03 (PRG-200) and used once, for PR #201 with a failing `review-evidence` check (PRG-396), is removed when the ruleset is set to this revision. If a bypass is ever configured again, using it is a GOD override recorded under C-32, which is impossible before the GOD-role Gate 2 (DEC-051).
7. **CI cost controls (Stephen's choice B, PRG-201):**
   - Two jobs instead of five.
   - The `app` job succeeds immediately with "skipped: no app/ change" when the diff touches neither `app/` nor the workflow, so the required check never hangs.
   - Superseded pull-request runs are cancelled.
   - Runners and actions are pinned (`ubuntu-24.04`; action commit SHAs).
   - Changes are rehearsed locally before a push with `sdd/tools/precheck.sh`, and with `act` when a workflow changes.
   - No workflow deploys, provisions or reads secrets.
8. **Evidence custody (plan §3.1a):**
   - Report artifacts are kept for 90 days.
   - Before an artifact expires, its report is copied byte-exact, with its SHA-256, into `sdd/records/evidence/ci/<commit>/`, and a row is added to `MANIFEST.md` (RW-SAFE-03; open item `ci-evidence-archive`, due 2026-12-15).
   - Staging reports go under `sdd/records/evidence/staging/<commit>/`, and each staging check row names the tested commit.
   - Playwright screenshots go under `sdd/records/evidence/e2e/<commit>/`.
   - Archived files are never edited.
   - The repository is the long-term store for test evidence. It inherits the custody of ADR-006: tags and the organization-controlled second copy.

**Alternatives considered.**
- *One pull request per task, each approved by a person other than its author* (v0.4–v0.5). In the 54 pull requests merged under it, the approvals carried no review comments and no requested changes (REC-AUDIT-003), stacked per-task PRs fought the merge-base dismissal of approvals (LSN-021), and the second person's time went to clicks rather than to the gate reviews. Replaced by Decisions 1–4 (DEC-086).
- *A GOD override for pull-request review.* Not available: C-32 lists the process rules a GOD override may bypass, and C-37 is not among them; no override can be recorded before the GOD-role Gate 2 in any case (DEC-051).
- *Direct pushes, one commit per task, advisory CI.* This was the practice until 2026-10-04. Nothing could block a merge, and there was no second-person review (F-02).
- *Five separately required jobs.* This gives clearer signals, but costs about 2.5× the billed minutes, and the list of required checks churns whenever jobs change.
- *Squash or rebase with linear history.* This gives a tidy history but breaks the bindings between tasks, commits and evidence.
- *Agent-opened PRs through the session's GitHub connection.* This was blocked by the session's safety check, and it would make the tool the PR author (DEC-069).
- *A required `Checked:` line on every pull-request approval* (DEC-070). In force from 2026-10-04 until DEC-077 made the message optional: it slowed records-only PRs, and C-11 gate reviews and evidence reviews still state what was checked (C-36).
- *Stephen pushes cloud session branches with Create PR* (DEC-078). Create PR is only offered for a branch the agent has already pushed (PRG-319), so cloud commits could not reach GitHub. Replaced by the cloud-branch push in Decision 2 (DEC-080).
- *A git bundle per cloud session, carried to Stephen's machine.* Keeps the agent from pushing at all, but adds a manual step at the Mac for every cloud session (offered with DEC-080, not chosen).
- *GitHub Secret Protection and Code Security.* These are billed per committer and were declined (DEC-071). gitleaks and Semgrep are used instead.
- *GitHub artifacts or an external bucket as the evidence store.* Artifacts expire. A bucket adds a credential and spend, and becomes a second authoritative location.

**Consequences.**
- Every merged change has a green `gate` result on the exact head commit. A pull request by anyone other than Stephen also has a non-author's approval of that commit; Stephen's own pull requests carry no human approval unless he requested a review, and code pull requests carry the independent agent review as evidence (Decisions 2–4, DEC-086).
- Human second-person review sits at the gates: Gate 1 and Gate 2 cannot proceed without another member's review of the exact subject when the approver contributed (C-11), so Demo is on the critical path of every gate, not of every merge. A second reviewer is a roster decision (C-34).
- Residual risk accepted in DEC-071: a secret can reach a GitHub branch before the gate rejects it. It must then be rotated.
- Records-only changes still cost about one billed minute.
- The repository grows by a few kilobytes per report.
- Archiving is a manual step until it is automated. Expiry dates are tracked as an open item.
- Ruleset settings are Stephen's change. They count as evidence only when read back from the Rules API.
- This ADR is revisited when a second person starts committing, at SETUP-01 (DEC-071), or when CyberOS gate records drive GitHub enforcement (PLAN-RW-001 POST-01).
