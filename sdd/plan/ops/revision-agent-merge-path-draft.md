---
id: REV-SDD-AGENT-MERGE-DRAFT
title: Plan for the agent merge path revision - automated merge after Gate 1 (draft manifest)
date: 2026-12-07
status: DRAFT. Not a package. It waits for an independent agent review and then for Gate 1. No approved file is changed by this plan. The revision gets its number when it goes to Gate 1.
derives_from: DEC-424 (Stephen: after Gate 1, the agent implements, reviews to zero and merges its own pull requests), DEC-423 (DEC-391 held; the narrowing goes to a revision), DEC-391 (cyberskill-agent exempt from approval), DEC-389 (the agent account), DEC-362 (Stephen approves the agent's .github/ changes), DEC-340 (U-57 B), DEC-150 (code-owner review), DEC-097 (access control), DEC-086 (approval optional for Stephen's pull requests), DEC-408 (lows before Gate 2), DEC-409 (four standards), DEC-410 (ASD-STE100), DEC-122 (settings changes), DEC-066 (database pushes)
owner: Stephen Cheng (Gate 1; adoption under C-31 for the constitution; acceptance of the baseline delta); Claude (analyst, draft)
branch: analyst/dec-391-hold-2026-12-06
---

# Plan for the agent merge path revision

Stephen gave a direction (DEC-424): questions and discussion happen while a feature is brainstormed, and after he settles the plan at Gate 1, the implementation is fully automated. The agent implements, reviews its work to zero findings and merges its own pull requests. Stephen does not approve each pull request. Changes that the text keeps for a person stay with a person.

Today two things stop this. First, each pull request by `cyberskill-agent` needs Stephen's approval, because DEC-391 is held (DEC-423). Second, the held change had a gap: an exempt author could change the gate itself with no approval. This plan designs the narrowing that DEC-423 asked for and the automated merge that DEC-424 asks for. It does not contain the changed texts. The package that goes to Gate 1 contains them.

## 1. What the revision decides

1. The approval exemption covers the agent account, which `[roles] agent_account` names (`cyberskill-agent`). It covers every pull request by that account, except a pull request that is a gate change or that changes a path under `/.github/`.
2. A gate change is a change that `governed_paths.py` reports as an enforcement change: the set that needs the `[gate-change]` token. This set includes the `[repository]`, `[implementation]`, `[kit]`, `[roles]`, `[review]` and `[enforcement]` tables of `sdd/sdd.toml`, `governed_paths.py` and `sdd_config.py`, the governed parts of `sdd-gate.yml`, and every other workflow. A `[kit]` change is in the set, so the pull request that turns the kit off is a gate change.
3. A gate change or a `/.github/` change by the agent account needs Stephen's approval on its head commit. For `/.github/`, Stephen also approves as code owner (DEC-150, DEC-362).
4. The other exempt owners keep U-57 B with no change. Today this is `zintaen`. A pull request by `zintaen` that turns the kit off passes `review-evidence` with no approval, as AC-MOD-07 says.
5. One place decides "is a gate change" (DEC-248 clause 2): `governed_paths.enforcement_changes`. The review-evidence check calls it. It does not copy the list.
6. When the check cannot tell whether a pull request by the agent account is a gate change, the pull request needs an approval (fail closed).

## 2. Changes to the approved texts

| File | Change | Source |
|---|---|---|
| `sdd/constitution.md` (the next version, adopted under C-31) | C-37: the paragraph "The agent sessions' own account": the pull requests of that account count as opened under Stephen's account, except a gate change (as `governed_paths.py` reads it) and a change under `/.github/`, which need Stephen's approval on the head commit. C-37, the delivery sentences: the agent may turn on GitHub auto-merge for its own pull request under section 4 of this plan; the list of "never" acts gets "never merges a pull request of another author" and "never merges a gate change or a `.github/` change without Stephen's approval on its head commit". C-37, the kit's off setting: no change in meaning (CyberOS does not use the setting). C-34, the last sentence: the same exception as C-37. | DEC-424 (a), (e) |
| `sdd/plan/adr/ADR-007-delivery-controls-and-evidence-custody.md` | The sentences that repeat C-37's delivery steps and the `review-evidence` point: the exemption of the agent account and its two exceptions; auto-merge; the head fetch and the full history of `review-evidence.yml`. | DEC-424 (a), (c), (e) |
| `sdd/specs/sdd-first-gui/spec.md` | REQ-KITOFF-03: while the kit is off, `review-evidence` applies the review rule, with no author exempt, to a change of any workflow under `.github/workflows/`, not only the kit's three workflow files. REQ-KITOFF-05 and AC-MOD-07: a pull request by the account that `[roles] agent_account` names, and that turns the kit off, needs an approval; the other exempt authors keep U-57 B. A new requirement and criterion: the exemption of the agent account does not cover a gate change or a `.github/` change, and the check fails closed when it cannot tell, also when `governed_paths.py` is missing. A sentence that the kit ships `governed_paths.py`. | DEC-424 (a), (b), (d) |
| `sdd/plan/plan.md` | Section 23 (the kit's off setting): the wider guard while off. A new section for the agent merge path: the mechanism of sections 1, 3 and 4 of this plan, and the order of section 6. | DEC-424 |
| `sdd/tasks/tasks.md` | A new package (the analyst proposes the key SDD-MERGE-01) with the tasks of section 6. | DEC-424 (g) |
| `docs/product/baseline-v0.10-draft.md` (new delta), then baseline v0.10 accepted by Stephen | The baseline governs every `sdd/` text, so the departure from U-57 B needs a baseline delta first: a new D-row (the agent account is not exempt for a gate change or a `.github/` change; U-57 B holds for the other exempt authors), proposal 35 of D-064 widened to every workflow file, AC-MOD-07 amended to match, and a new R-row for the risk of section 7. | DEC-424 (a), (d) |

Changes outside the approved texts (track B; no Gate 1, ordinary pull requests under DEC-409):

1. `sdd/records/standing.md`: the line of DEC-391 and DEC-423 and the line of DEC-424 change when the package is built.
2. `AGENTS.md`: the delivery bullet and the bullet "Every pull request is opened under Stephen's account" describe the exemption, its two exceptions and auto-merge.
3. `.github/CODEOWNERS`, the header comment only (a described change: a `.github/` change, so it needs Stephen's approval as code owner). The sentence "The agent never approves or merges." changes to: "The agent never approves. It merges only its own pull requests, and only when they change nothing under /.github/ and are no gate change (DEC-424); a /.github/ change needs a code owner's approval other than its author's." The owner line does not change.
4. `.claude/agents/*.md` and `docs/guide/*.md`: the steps of section 4.

Not changed: the baselines up to v0.9 (frozen), every ADR other than ADR-007, the architecture, the other requirements and tasks, and the review rule for authors that are not exempt.

## 3. The review-evidence check

1. `review_evidence.decide()` asks for the gate changes only when the author is the account that `[roles] agent_account` names on the base branch. For another exempt author it does not ask, and U-57 B holds.
2. `review_evidence.gate_changes(base, head, root)` gives the gate changes between each merge base of the base tip and the head commit, and the head commit, by `governed_paths.enforcement_changes(root, base, head)`. It also gives each changed path under `.github/`. It gives `[]` when there are none.
3. Fail closed. When git cannot read the head commit or a merge base, when a git command fails, or when `governed_paths.py` is not installed, the check raises its "cannot tell" error, and a pull request by the agent account needs an approval. For a missing `governed_paths.py` the log has one line: `review-evidence: governed_paths.py is not installed, so a pull request by the agent account needs an approval`.
4. The kit ships `governed_paths.py`. It joins `sdd_init.TOOLS`, so an installed project can decide "gate change". The kit's release test checks that the file is in the release.
5. `review-evidence.yml` in this repository checks out the base branch with `fetch-depth: 0` and fetches the head commit before the run, as the installed template `review-evidence-installed.yml` does. Its time limit becomes 10 minutes. This is a `.github/` change and a gate change: Stephen approves it as code owner.
6. Close kit-off-workflow-gap. While the kit is off, `review_evidence.judge()` treats a change of any file under `.github/workflows/` as guarded, as well as the files in `KIT_GUARDED`. Such a pull request does not pass with no approval, for every author. This matches `governed_paths.py`, which counts every workflow as the gate.

## 4. Auto-merge of the agent's own pull requests

1. The agent turns on GitHub auto-merge for its own pull request (`gh pr merge --auto --merge`) only when all of these are true on the current head commit:
   - The independent agent review covers the head commit and has zero open findings, lows included (DEC-408, stricter than rule A of C-37).
   - `python3 sdd/tools/status.py --check` has zero failures, and the records rows of the work are in the pull request.
   - The pull request is not a gate change and changes nothing under `/.github/`.
2. GitHub merges the pull request only when the required checks `gate` and `review-evidence` pass. The merge is a merge commit.
3. Before the agent pushes a new commit to a pull request with auto-merge on, it turns auto-merge off (`gh pr merge --disable-auto`). It turns auto-merge on again only after the review covers the new head commit with zero findings.
4. The agent never approves a pull request. It never merges a pull request of another author. It never merges a gate change or a `/.github/` change without Stephen's approval on its head commit. It never changes a setting, a ruleset or a protection.
5. Stephen turns on the repository setting "Allow auto-merge" himself. A decision row names the change before he makes it, and a read-back row follows it (DEC-122).

## 5. What stays with a person

These stay with a person, whatever the automation does:

1. Gate verdicts: Gate 1 and Gate 2 (C-10, C-32 one-person mode).
2. Database pushes: a migration reaches the main database only by Stephen's per-push authorization (DEC-066).
3. Spending and provisioning.
4. Tags and releases.
5. Changes to approved texts: only a Gate 1 verdict lets them in. The agent may merge the pull request of a package only after the verdict row names its exact commit; the `gate` check fails on approved-content drift.
6. Choices the approved text does not settle: the agent asks them as questions (DEC-104).
7. A gate change and a `/.github/` change: Stephen approves each one (section 1).

## 6. Implementation tasks (an ordered list, no dates)

The coordinator's draft patches (dec391-narrowing-draft.patch and dec391-sddtoml-commit.patch, kept outside the repository) are the starting point. They narrow the exemption for every exempt author. The tasks below narrow it for the agent account only.

1. `governed_paths.enforcement_changes(root, base, head)`: a `head` parameter, default `HEAD`, so a caller can judge a commit that is not checked out. Tests.
2. `review_evidence.gate_changes(base, head, root)`: the gate changes over each merge base and the head commit, the changed `.github/` paths, the "cannot tell" error and its fail-closed result, the one-line message when `governed_paths.py` is missing. Tests.
3. `review_evidence.decide()` and `judge()` take the gate callable and ask it only for the account that `[roles] agent_account` names. Tests: the agent's gate change fails with no approval and passes with Stephen's approval on the head commit; the agent's `.github/` change the same; the agent's ordinary change passes with none; `zintaen` turns the kit off with none (U-57 B); an author who is not exempt does not change; "cannot tell" fails closed.
4. Kit-off guard: `judge()` guards every workflow file while the kit is off (kit-off-workflow-gap). Tests, and the AC-MOD-07 fixture with the agent account.
5. The kit ships `governed_paths.py` (`sdd_init.TOOLS`), with its release test and the kit documents.
6. `review-evidence.yml`: `fetch-depth: 0`, the head fetch and the time limit (a `[gate-change]` pull request; Stephen approves as code owner).
7. `sdd/sdd.toml`: `cyberskill-agent` joins `[review] approval_optional_authors` and becomes `[roles] agent_account` (a `[gate-change]` pull request; Stephen approves). This task comes after tasks 1 to 6 merge, so the exemption never exists without its narrowing. It closes agent-approval-exempt.
8. Track B texts: AGENTS.md, `.claude/agents/*.md`, `docs/guide/*.md`, and the CODEOWNERS header (Stephen approves as code owner).
9. Stephen turns on "Allow auto-merge", with the decision row before and the read-back after (DEC-122).
10. Probe and read-back: one agent pull request with a gate change fails `review-evidence` with no approval; one ordinary agent pull request merges by auto-merge after its checks pass. Both are read back from the API and recorded.

## 7. Risks and their controls

| Risk | Control |
|---|---|
| Code that no human reviewed reaches `impl/first-wave`. | An independent agent review (a session that did not see the work) covers each head commit, and the agent turns on auto-merge only at zero findings, lows included. The required checks `gate` and `review-evidence` must pass. Gate changes and `.github/` changes still need Stephen's approval. Stephen accepts each package at Gate 2 on its exact delivery, so nothing is accepted without him. |
| The agent weakens its own gate in an ordinary-looking pull request. | Every change to the enforcement set or under `/.github/` is a gate change and needs Stephen's approval. The list comes from `governed_paths.py` only, and the check runs from the base branch. |
| The check cannot tell whether a pull request is a gate change (no history, no head commit, an installed project without `governed_paths.py`). | Fail closed: the pull request by the agent account needs an approval. |
| A new commit lands after the review and merges by auto-merge. | The agent turns auto-merge off before each push and on again only after a new review of the new head. `review-evidence` and `gate` run on each new head. |
| `zintaen`, an exempt owner, still turns the kit off alone (U-57 B). | Kept on purpose: the direction is about the agent account. CyberOS does not use the kit's off setting (C-37). |
| A missed error reaches the build. | Gate 2 acceptance by Stephen; DEC-408 (no Gate 2 candidate while a low is open); the staging run after a batch with migrations. |
| Stephen withdraws the direction. | C-37 already says how: a decision row, after which the agent commits locally and Stephen pushes, opens and merges. |

## 8. Questions before Gate 1

1. Where the departure from U-57 B lands. (A) A baseline v0.10 delta, accepted before this Gate 1 (recommended: the baseline governs, so the spec cannot differ from it). (B) Spec debt: the spec states the departure and a later baseline revision accepts it. Trade-off: A is one more acceptance step; B leaves the spec in conflict with the baseline until then.
2. The package key. The analyst proposes SDD-MERGE-01.
3. The merge of an approved package (section 5 item 5). (A) The agent merges it after the verdict row names its exact commit (recommended: the verdict is the human act). (B) Stephen merges each package himself.

## 9. Order of steps (an ordered list, no dates)

1. An independent agent review of this draft, then fixes until zero findings.
2. Stephen answers section 8.
3. The baseline delta (if 8.1 is A), reviewed and accepted.
4. The analyst writes the package: the approved texts of section 2, reviewed to zero findings.
5. Gate 1 (one-person mode), and adoption of the constitution version under C-31.
6. The tasks of section 6, in order.
7. The open items close: revision-agent-merge-path at Gate 1; agent-approval-exempt with task 7; kit-off-workflow-gap with task 4.
