---
id: REV-SDD-011
title: Revision v0.11 — change manifest and review guide (package candidate 2)
date: 2026-10-22
status: draft package for readiness, RV11, Gate 1 and adoption (C-31); not adopted, reviewed or approved
derives_from: DEC-169, DEC-170
owner: Stephen Cheng (Gate 1, adoption); Claude (analyst, draft); Demo (RV11)
---

# Revision v0.11 — the coding agent carries its own work through delivery

Revision v0.11 states DEC-169 and DEC-170 in C-37 and changes nothing else. Under constitution v0.7 the agent commits and Stephen pushes, opens and merges every pull request from a local session; under v0.8 the agent does those steps itself, inside the same merge conditions. The specification, plan, architecture, ADRs and tasks do not change, and no work package is added or widened.

## 1. Changes to the approved subject

| File | Change | Source |
|---|---|---|
| `sdd/constitution.md` | version 0.8; adoption line names v0.7 DEC-148 and v0.8 proposed under DEC-169. C-37: (a) pull requests reach `impl/first-wave` opened under Stephen's account, by him or by the agent he directs, and one the agent opens there counts as opened by Stephen; the agent's delivery steps hold in any session Stephen directs under his GitHub account: local, Remote Control or cloud (DEC-170); (b) the independent agent review comes before any merge of `app/`, `sdd/tools/` or `.github/`, whoever merges; (c) the local/cloud push sentences and the "never pushes … never opens, approves or merges" sentence are replaced by the agent's delivery steps (push its branch, open, follow and fix checks, merge on the clause's conditions, delete the branch), with what it never does and how Stephen withdraws it; DEC-169 and DEC-170 added to the citations | DEC-169, DEC-170 |

Not changed: every other clause, including C-26 (per-action authorization for everything else), C-32 (GOD scope), C-34 (roles) and the DEC-066 rule for main-database pushes inside C-37; `sdd/specs/**`, `sdd/plan/plan.md`, `sdd/plan/architecture.md`, `sdd/plan/adr/**`, `sdd/tasks/**`; the baselines.

## 2. What stays the same in the merge conditions

The agent merges only where Stephen could merge today: the required checks `gate` and `review-evidence` pass on the head commit; for `app/`, `sdd/tools/` or `.github/`, an independent agent review by a session that has not seen the work is posted on that head commit with no finding of medium or higher open (rule A, DEC-122); for `.github/`, Demo's code-owner approval, which the ruleset enforces. The ruleset keeps no bypass actor and is not changed. Merge commits only. The agent never posts the independent review of its own work.

What changes in practice: there is no longer a human look at a pull request before it merges unless Stephen requests a review. The compensating controls are the ones C-34 already names: the required checks, the independent agent review, and Demo's approval of `.github/`.

## 3. Outside the subject, done after adoption

- `AGENTS.md` (remediation-wave conventions, "Cloud sessions", "Every pull request is opened by Stephen", hand-over message of DEC-109) restated to v0.8.
- The agent's GitHub token (`cyberos-agent`, owner cyberskill-official, repository cyberos) gains Contents read and write; its permissions are read back and recorded.
- Cloud sessions (DEC-170): a second fine-grained token, repository cyberos only, Contents read and write, Pull requests read and write, Actions read, set as `GH_TOKEN` in the cloud environment's variables by Stephen; its permissions read back and recorded. Every session in that environment can use it, as with the production keys already there (DEC-078).
- The agent's local tool permissions allow `git push`, `gh pr create`, `gh pr edit` and `gh pr merge` for this repository.

## 4. What the reviewer should examine (RV11, Demo)

1. That only C-37 and the header change (`git diff <governing>..<package commit> -- sdd/`), and that the change states DEC-169 and DEC-170, nothing more.
2. That the merge conditions are no weaker than v0.7's: checks, rule A on the head commit, Demo's `.github/` approval, merge commits only, no bypass actor.
3. That nothing in C-37 v0.8 lets the agent reach `impl/first-wave` directly, push a tag or another session's branch, force-push, approve, review its own work, or change a setting; and that main-database pushes stay under DEC-066.
4. Whether "one the agent opens there counts as opened by Stephen" is acceptable given that agent pull requests then need no non-author approval (C-37's second sentence on others' pull requests does not apply).
5. Subject hashes: run them yourself at the package commit (`git show <commit>:<path> | shasum -a 256`) and paste the output (DEC-147).

## 5. Path to governing

1. Readiness: Stephen reads this annex and the diff against `impl/first-wave`.
2. C-11 review RV11 by Demo at C-36 depth, with the hashes run by the reviewer.
3. Adoption of constitution v0.8 by Stephen (C-31), and the Gate 1 verdict naming the package commit, in an analyst session.
4. Merge (merge commit); custody tag `gate1-v011-<commit>` by Stephen. Until then C-37 v0.7 governs.
5. Section 3, each step recorded.

## 6. Package candidate 2 (2026-10-22)

At readiness Stephen chose how cloud sessions reach GitHub (DEC-170, option A: a token in the cloud environment) and stated that local, Remote Control and cloud sessions working under his GitHub account all carry his permission. C-37 now names the three session kinds; section 3 adds the cloud token. Nothing else changed from candidate 1 (c33f281e). The new package commit and its hash are in the progress row that records it.
