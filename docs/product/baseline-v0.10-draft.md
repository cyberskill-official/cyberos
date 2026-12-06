---
id: BASELINE-SDD-001
version: 0.10
status: draft for Stephen's acceptance (proposal, not accepted), with the merged text (subject sha256 6525847d499bcb600117860fc038eec2ed9526e035f351aa953c8489a78eb437, 437610 bytes); the readable list of the v0.10 deltas. Named `yyyy.m.10` (for example `2026.12.10`) when the calver revision passes Gate 1 first (DEC-373)
derives_from: v0.9 accepted subject sha256 8e47644904d9cff91ea5db5b6f890f07bd598bd1f108cd2e46fcc6649b0ff9ef (docs/product/baseline-v0.9.md, DEC-383)
revision_scope: DEC-424, DEC-425, DEC-428, DEC-429 and DEC-430 - the agent merge path: after Gate 1 the agent merges its own pull requests, and only a dangerous pull request needs Stephen's approval
open_item: revision-agent-merge-path (owner analyst for the draft, Stephen for acceptance); plan sdd/plan/ops/revision-agent-merge-path-draft.md revision 8
owner: Stephen Cheng
prepared: 2026-12-07 (Claude, analyst)
merged_text: docs/product/baseline-v0.10.md (not accepted; subject_sha256 6525847d499bcb600117860fc038eec2ed9526e035f351aa953c8489a78eb437, subject_bytes 437610; built by sdd/records/evidence/baseline/v010-merge-2026-12-07/merge_v010.py)
---

# CyberOS Product Baseline v0.10 - the agent merge path (draft)

**What this is.** v0.10 = accepted v0.9 plus the additive deltas below, the same pattern as v0.3 to v0.9. No sentence of v0.9 is removed. Where v0.10 departs from one, a qualifying clause appended to it says so (section 3). The merged full text is `docs/product/baseline-v0.10.md`, with the byte count and SHA-256 of its subject in its header. Stephen accepts it by a statement that names that SHA-256 and confirms the items marked P. Accepting v0.10 is not Gate 1. It authorizes no implementation, setting change, push, merge or release. If Stephen accepts the GOD developer mode revision, it changes the baseline later, as v0.11, on top of v0.10.

**Source labels.** **H** recorded decision (a DEC row). **P** proposal or reading of this draft, which Stephen confirms or changes at acceptance. "v0.10 proposal N" means proposal N of the new §6 subsection (section 4).

## 1. Why a revision is needed

- **H - DEC-424 (2026-12-06):** after Stephen settles the plan at Gate 1, the implementation is fully automated. The agent implements, reviews its work to zero findings and merges its own pull requests.
- **H - DEC-425 (2026-12-07):** only a dangerous pull request of the agent account needs Stephen's approval, and the agent then merges it. GitHub does not enforce the independent review; Stephen accepts that risk. The rule holds in every project that installs SDD and sets the agent account.
- **H - DEC-428 (2026-12-07):** the runner merges by the same rule; the agent token keeps Workflows write; a commit by another account on a pull request of an exempt author needs an approval.
- **H - DEC-429 (2026-12-07):** in the withdrawal path Stephen commits the work again under his own name; the agent discipline files are dangerous.
- **H - DEC-430 (2026-12-07):** every exempt author signs his commits; a dangerous pull request of the runner merges only when S's grant in the inbox and Stephen's approval on GitHub both cover the head commit.

v0.9 says that an exempt author's pull request passes the review rule with no approval (U-57 B), and that the runner pushes branches only (D-077). The specification cannot differ from the baseline (it governs every `sdd/` text), so these departures need a baseline delta before the Gate 1 of the revision. DEC-423 holds until that revision is in force: each pull request of the agent account needs Stephen's approval.

## 2. New decisions (§2 of the baseline)

| ID | Decision | Consequence |
|---|---|---|
| D-078 | **The agent merge path (H, DEC-424, DEC-425, DEC-428, DEC-429, DEC-430)**: in a project that names an agent account (`[roles] agent_account`, its code-host login), that account is an exempt author of the review rule, except for a dangerous pull request. A dangerous pull request has one or more dangerous changes: a gate rule; any path under `.github/`; any part of `sdd/sdd.toml`; a tool that a required check runs, with its imports; an approved text; a records line of Stephen's act; the agent discipline files; the files that decide what the gate job runs, an added `nosem` line included; the controls of the runner's merge and of the inbox (v0.10 proposal 1). A dangerous pull request needs Stephen's approval on its head commit, and the agent then merges it. The agent turns on auto-merge for its other pull requests when its independent review covers the head commit with zero findings. When the check cannot tell whether a pull request is dangerous, the pull request needs Stephen's approval. A runner under the agent account merges by the same rule, where v0.10 proposal 6 allows it. The exceptions of the agent account also hold while the kit is off (v0.10 proposal 11). U-57 B holds for the other exempt authors | The agent never approves a pull request, never merges a pull request of another author, and never changes a setting, a ruleset or a protection. What stays with a person: gate verdicts, database pushes, spending, tags and releases, approved-text changes and open choices. One function decides "dangerous change", and the kit ships it, so the rule holds in every installed project. The independent review is agent discipline, not a check that GitHub enforces (R-65) |
| D-079 | **An exempt author's commits (H, DEC-428, DEC-430)**: the exemption of an exempt author, the agent account and an exempt person alike, covers a pull request only when each commit of the pull request is that author's commit: GitHub shows it as verified (signed), and its committer is the author. When one commit is not, or when the check cannot tell, the pull request needs Stephen's approval. Every exempt author signs his commits | An account with write access cannot add its commits to an exempt author's pull request and merge it with no approval. An author whose commit is not signed commits the work again, signed, on a new branch; nobody force-pushes. In the withdrawal path of DEC-429 Stephen commits the agent's work again under his own name and signs it |

## 3. Qualifying clauses appended to v0.9 sentences

Each clause is appended in the merged text to the end of the sentence that holds the quoted phrase, or to the end of the named table cell. At the end of a cell, which has no full stop, the clause follows a full stop, and its own final full stop is left out, as the cells of the table rows end. Nothing is removed.

| Where | Clause appended |
|---|---|
| D-064, "While it is off `review-evidence` still applies the review rule, with no author exempt, to any change of `sdd/sdd.toml` other than a change of the off setting alone, and any change of `sdd/kit.py` or the kit's workflow files" | Under v0.10 that rule covers a change of any workflow file under `.github/workflows/`, not only the kit's own (v0.10 proposal 3), and while the kit is off the exceptions of the agent account also hold (D-078). |
| D-064, the decision cell, ending "exempt authors included (U-57 B, DEC-340)" | Under v0.10 the agent account is not exempt for this pull request, because turning the kit off is a dangerous change (D-078); U-57 B holds for the other exempt authors, and only when each commit is theirs (D-079). |
| U-57, the answer cell | Under v0.10 the agent account is excepted (D-078), and an exempt author's exemption needs each commit to be that author's (D-079). |
| D-077, "pushes branches only" | Under v0.10 a runner pushes its branch, opens a pull request and merges it by the agent merge rule (D-078), where v0.10 proposal 6 allows it; elsewhere it pushes and opens the pull request only. |
| D-077, "never a right to change rulesets" | Under v0.10 its code-host token has Contents write and Pull requests write, with no administration right, and Workflows write only on CyberSkill's own runner (v0.10 proposal 7). |
| R-62, the mitigation cell | Under v0.10 a runner also merges its own pull requests that are not dangerous; a dangerous one waits for S's grant and Stephen's approval (D-078). |
| AC-MOD-07, "by an author in `review.approval_optional_authors` it passes with none (U-57 B)" | Under v0.10, by the agent account it fails without Stephen's approval, also while the kit is off (D-078); by another exempt author it passes with none only when each commit is that author's (D-079). |
| §6 non-goals of 1.0, the gates item, "except the review rule for `sdd/sdd.toml`, `sdd/kit.py` and its workflows" (docs/product/baseline-v0.9.md line 698) | Under v0.10 the review rule while off covers every workflow file, and the exceptions of the agent account hold while off (D-078); the GOD part of this item ("Under v0.7 the GOD integrity limits are lifted ...") is not changed by v0.10. |
| §6, "What stays checked while off (proposal 35)", "and any change of `sdd/kit.py` or the kit's workflow files" (docs/product/baseline-v0.9.md line 844) | Under v0.10 the rule also covers any change of a workflow file under `.github/workflows/` (v0.10 proposal 3), and every dangerous pull request of the agent account needs Stephen's approval (D-078). |

## 4. New subsection at the end of §6: The agent merge path - v0.10 (D-078, D-079)

**What changes.** Before v0.10 each pull request of the agent account needs Stephen's approval (DEC-423), and the runner pushes branches only. From v0.10 the agent and the runner merge their own pull requests after an independent review at zero findings, and Stephen approves only a dangerous pull request.

**Proposals (P, Stephen to confirm at acceptance).**

1. **The dangerous set.** A dangerous change is one of these:
   - a gate rule (an enforcement change that needs the `[gate-change]` token, a `[kit]` change included);
   - any path under `.github/`;
   - any part of `sdd/sdd.toml`;
   - a tool under `sdd/tools/` that a required check runs, each module that it imports, and the `.sdd/kit/` copy of each;
   - an approved text, by the approved paths of the base branch;
   - a records line of Stephen's act: a decision row; a progress row whose actor cell names Stephen or that has a gate verdict, an adoption, an `override:` token or a `main-schema:` token; a register line with an `authorized-packages:` token;
   - the agent discipline files (`AGENTS.md` and `CLAUDE.md` at any depth, every path under `.claude/` and the script of its SessionStart hook, `.mcp.json`, `docs/guide/agent.md`);
   - the files that decide what the gate job runs (`app/package.json`, `app/package-lock.json`, the test, lint and type configuration, the schema snapshot script, an `.npmrc` file at any path, a `.semgrepignore` file at any path, and an added line that contains `nosem` in any letter case, which covers `nosemgrep`). The gate's Semgrep command also gets `--disable-nosem`, so the gate ignores such a comment;
   - the files of the runner's grant check and of the inbox's `who_grants` and `grant_request`, which the tasks that write them add to the set;
   - an added line in a database migration that names `who_grants`, `grant_request`, `decline_request`, `request_grants`, `approval_requests`, `is_org_admin` or `org_admins`, because a new migration can replace these functions or change their tables.
2. **Tests and source stay ordinary.** A reading of DEC-429: "what the gate job runs from a pull request" means the files that decide what the gate runs, not every test and source file. A test or source change is an ordinary change; the independent review is its control (R-65).
3. **The kit-off guard.** While the kit is off, the review rule covers a change of any workflow file, for every author.
4. **Fail closed.** When the check cannot tell whether a pull request is dangerous, or whether each commit is the author's, the pull request needs Stephen's approval.
5. **The merge.** The agent turns on auto-merge for its own pull request that is not dangerous when the independent review covers the head commit with zero findings, lows included, and the records check has no failure. Before each push it reads the auto-merge state back and pushes only when auto-merge is off. It merges a dangerous pull request after Stephen's approval covers the head commit. Before a merge that it makes itself, it reruns the review check when the base branch has moved. Stephen turns on the repository setting "Allow auto-merge" himself.
6. **Where a runner may merge.** Only where its code-host login is the project's agent account, the base branch's ruleset requires the gate and review checks, and it decides "dangerous" by the same function. Elsewhere it pushes and opens the pull request only.
7. **The runner's token.** Contents write and Pull requests write, with no administration right. Workflows write only on CyberSkill's own runner (DEC-428 answer 2 is about that token).
8. **A dangerous merge by the runner.** The runner raises an approval request of a new kind, a dangerous merge, whose subject is the head commit. S grants it in the inbox (D-076); a push makes it stale. The runner merges only when S's grant and Stephen's approval on GitHub both cover the head commit (DEC-430).
9. **The withdrawal path.** Stephen withdraws the direction by a decision row. The agent then prepares the work locally, and Stephen commits it again under his own name, signed, and pushes, opens and merges (DEC-429).
10. **When it starts.** The exemption of the agent account and the constitution version that states it start together, in one pull request that Stephen approves. Until then DEC-423 holds.
11. **While the kit is off.** The exceptions of the agent account also hold while the kit is off: a dangerous pull request by the agent account still needs Stephen's approval.

**Does not change.** The two gates and who gives each verdict; the review rule for authors that are not exempt; U-57 B for the exempt persons, under D-079; the code-owner review of `.github/` changes; database pushes by Stephen's per-push authorization; the GOD record and D-065.

## 5. New criteria (§9): the agent merge path - v0.10 (proposed, P)

| ID | Criterion |
|---|---|
| AC-MERGE-01 | In a fixture project with an agent account, a pull request by that account with each kind of dangerous change of v0.10 proposal 1 fails `review-evidence` without Stephen's approval on its head commit and passes with it; an ordinary pull request by that account passes with none; a pull request by another exempt author whose commits are all that author's and signed, and that changes no workflow file while the kit is off, passes with none; the results for the agent account hold also while the kit is off; when the check cannot tell, the pull request fails without an approval. |
| AC-MERGE-02 | A pull request of an exempt author whose commits are all signed by that author passes with no approval; with one commit by another login, or one commit that is not signed, it fails without an approval and passes with one; a commit with no login, a failed commit listing and a listing that is incomplete each fail without an approval. |
| AC-MERGE-03 | A runner under the agent account, with a test double for the code host, turns on auto-merge only at zero review findings, reads the auto-merge state back before each push, raises a dangerous-merge request for a dangerous pull request and merges it only when S's grant and the approval both cover the head commit, raises a new request after a push, stops at its stop switch before a merge, and only pushes where v0.10 proposal 6 does not hold. |

## 6. New risks (§11)

| ID | Risk | Mitigation | Residual |
|---|---|---|---|
| R-65 | Code that no human reviewed reaches the working branch | An independent agent review at zero findings, lows included, before each merge; the required checks; Gate 2 on the exact delivery | Accepted by Stephen (DEC-425 answer 2): GitHub does not enforce the review, and a weakened test is not a dangerous change; an added `nosem` line is dangerous, and the gate ignores it |
| R-66 | A new commit lands after the review and merges by auto-merge | The agent reads the auto-merge state back before each push and pushes only when it is off; the checks run on each new head | Accepted by Stephen (DEC-425 answer 2): a push by an account with write access does not turn auto-merge off |
| R-67 | A workflow on an unmerged branch creates a check run with the name of a required check | A probe before the exemption; a new fact is put to Stephen again | Accepted by Stephen (DEC-428 answer 2) until the probe shows otherwise |
| R-68 | A check result is stale because the base branch moved after the run | The agent and the runner rerun the check before each merge that they make themselves | Auto-merge merges on the result of the earlier base |
| R-69 | An exempt person still turns the kit off alone (U-57 B) | Kept on purpose for the persons; each commit must be theirs and signed (D-079) | Accepted (DEC-340) |
| R-70 | The runner merges with no person present | The independent review run at zero findings; the stop switch and the write check before each merge; the spending caps; the conditions of v0.10 proposal 6; a dangerous pull request waits for S's grant and Stephen's approval | What an ordinary pull request that passed the review and the checks can do |

## 7. What acceptance of v0.10 leads to

The agent merge path revision (sdd/plan/ops/revision-agent-merge-path-draft.md) then writes its package: constitution v0.12, ADR-007, ADR-019, the specification, the plan and the tasks of SDD-MERGE-01, with the changes to the SDD-RUN-01 and SDD-AGT-01 task rows. Gate 1 on that package is a separate act. The rule is in force only when the pull request that sets the exemption and carries the adoption row of v0.12 merges.

Before Gate 1, Stephen accepts the merged text of v0.10 by a statement that names its SHA-256 and confirms proposals 1 to 11 (or changes them). Proposals 2 and 7 restate the coordinator's choices that the plan's section 8 lists as Gate 1 confirmations 5 and 3; proposal 1's last two items restate confirmation 6; proposal 11 restates the analyst's choice of confirmation 7.
