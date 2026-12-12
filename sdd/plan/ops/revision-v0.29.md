---
id: REV-SDD-029
title: Revision v0.29 - change manifest (a GOD grant to an agent account whose acts count as Stephen's own acts in this repository; what still goes to Stephen)
date: 2026-12-12
status: manifest with open questions for Stephen; no approved text is changed yet; candidate 1 of the text changes follows his answers, as the outline of revision v0.26 did (REV-SDD-026-OUTLINE)
derives_from: DEC-497 (Stephen's direction, his answers in AskUserQuestion received 2026-12-12 at 14:42 and about 14:50 +07, as the coordinator relayed them); DEC-498 (his answers to the T-MERGE01-16 questions of the same messages); DEC-282, DEC-283, DEC-350, DEC-352, DEC-357, DEC-389, DEC-424 to DEC-430, DEC-440, DEC-479, DEC-489 to DEC-492, DEC-496; PRG-3443 to PRG-3447; constitution v0.15 C-05a, C-08, C-11, C-14, C-26, C-32, C-34, C-35, C-37, C-39, C-41; spec v0.37 REQ-MERGE-01 to REQ-MERGE-04; plan v0.42 section 31; tasks v0.42 T-MERGE01-15 to T-MERGE01-18; ADR-007, ADR-019
owner: Stephen Cheng (answers, Gate 1, adoption of constitution v0.16); Claude (analyst, draft)
branch: analyst/god-role-2026-12-12
---

# Revision v0.29 - a GOD grant to an agent account

## 0. Id, versions and what governs until Gate 1

The id is REV-SDD-029 and the version is v0.29. The revisions v0.28.1 to v0.28.3 were follow-ups of SDD-MERGE-01 (the agent merge path). This revision changes who may act as Stephen, in the constitution (C-05a, C-08, C-14, C-26, C-32, C-34, C-35, C-37, C-39) and in the merge tools, so it opens a new minor version. The texts it would make are constitution v0.16, spec v0.38, plan v0.43 and tasks v0.43.

Until Stephen approves this package at Gate 1 and adopts constitution v0.16 (C-31), nothing changes. Constitution v0.15 governs. DEC-440 holds. `cyberskill-agent` holds no GOD role, and the agent never approves, never changes a setting, ruleset or protection, and never merges a dangerous pull request before Stephen's approval covers its head commit (C-37). DEC-497 records the direction only.

## 1. Stephen's direction (DEC-497)

The coordinator relayed Stephen's answers in AskUserQuestion, received 2026-12-12 at 14:42 and about 14:50 +07. Translated from Vietnamese:

- On T-MERGE01-16 Q1 and Q6: "I can give the agent (through cyberskill-agent) GOD rights to do everything; suggest more or interview me to fit my needs."
- The steps he wants an agent to do in his place: gate verdicts and decisions; committing workflow changes (`.github`, DEC-440, ruleset 27135947); running setting commands and read-backs; approving dangerous pull requests.
- "Not only cyberskill-agent; I mean any account that is granted GOD rights has supreme authority equal to myself."
- Level: M3, full GOD. The account is an organization owner and bypasses every ruleset. Stephen reads the records after the act.
- What must still ask him first: "only when spending money or when a logic conflict is found".

His answers to T-MERGE01-16 are in DEC-498: Q2 = A (remove the secrets of the environments `copilot`, `Preview` and `Production` after his read shows their names, and keep the environments), Q3 to Q5 after the read, and Q6 = C (add `cyberskill-agent` as a bypass actor of ruleset 27135947). Q1 is open again (Q13 below).

## 2. How the texts define GOD today

The analyst read these texts on origin/impl/first-wave at 021da2eca.

1. C-05a (v0.11, DEC-350, DEC-357). The organization owner S (here Stephen) holds GOD and grants it to whom S chooses, a person or, on S's own responsibility, an agent or service identity. A grant is the whole role. Only S grants and revokes it; a holder who is not S cannot grant or revoke it (U-60 A). A grant to an agent carries a standing statement of the risks of its acting where no person directs the session, which S approves with the grant (U-59 A). The role list names every holder and says which are agents.
2. C-08 (v0.11). AI has no authority, except an agent or service identity that S has granted GOD. It uses that authority only by GOD acts as C-32 states them.
3. C-32 (v0.11). A GOD act may set aside any rule, except three: the GOD record is append-only, only S grants and revokes, and no GOD act skips the statement of the risks. Before each act that a rule would otherwise forbid, the approver sees the statement of the risks and approves it explicitly. When an agent holding GOD acts in a session a person directs, that person is the approver. Only a scheduled run that a decision row names as unattended acts under the standing statement. "In this repository": the decision log is the GOD record; a GOD act is a decision row with `override:` tokens and the risks stated; an agent session holds GOD only after a decision row in Stephen's words grants it to the agent account of C-37, with the standing statement.
4. One-person mode (C-32, DEC-283). Stephen's gate verdicts carry the overrides of C-11, C-12, C-35, C-36 and C-40 in the verdict row. The remaining controls are the required checks and the independent agent review of C-37 with no finding of medium or higher open.
5. C-11, C-14, C-34, C-35, C-39. The approver retains the gate verdict. Each decision records the human actor (a GOD act may set this aside). Stephen is the only human committer. Decisions are recorded only in analyst sessions. A coding agent holds no authority (C-39 has no GOD exception).
6. C-26. Selecting an option does not authorize a consequential act. That needs an explicit authorization for the act and scope, or a standing authorization recorded by GOD that names the scope.
7. C-37 and the agent merge path (v0.12 to v0.15). The `zintaen` account is Stephen's alone, and its approvals, merges and commits count as his own acts. A dangerous pull request of the agent account needs Stephen's approval on its head commit. The agent never approves, never posts the independent review of its own work, never changes a setting, ruleset or protection. The branch ruleset of cyberos has no bypass actor. A setting change has a decision row before it and a read-back row after it (DEC-122).
8. DEC-440. The token of `cyberskill-agent` has no Workflows permission, so Stephen commits and pushes each change under `.github/workflows/`. T-MERGE01-18 ends it (plan section 31 item 8).
9. `sdd/sdd.toml`: `[roles] approver = "Stephen Cheng"`, `god = ["Stephen Cheng"]`, `agent_account = "cyberskill-agent"`; `[review] approvers = ["zintaen"]`, `approval_optional_authors = ["zintaen", "cyberskill-agent"]`.
10. Tools. `status.py` fails a gate verdict row whose author cell does not name `roles.approver` (lines 672 to 676), fails an `override:` row whose author cell names no `roles.god` holder (lines 678 to 702), and fails a decision row written outside an analyst session (line 2202). `sdd_config.py` fails when `agent_account` is in `[review] approvers` (line 438). `review_evidence.py` fails a dangerous pull request of the agent account without an approval by an account in `[review] approvers` on its head commit (`agent_exception`, `decide`). `governed_paths.records_act` makes every added decision row, gate verdict, constitution adoption, `override:` or `main-schema:` token and actor cell naming the approver a dangerous change.
11. The product (spec, SDD-GOD-01, SDD-GOD-02, ADR-016, ADR-019) already lets S grant GOD to an agent account in an installation, with the GOD record and the approval inbox. This revision changes none of that unless Q1 says otherwise.
12. The open draft REV-SDD-GOD-DEV-MODE-DRAFT (`sdd/plan/ops/revision-god-dev-mode-draft.md`, DEC-427, DEC-429, DEC-430, item `revision-god-dev-mode`) is about the product: a GOD act there may also set aside who grants and revokes GOD and who is S, and it needs a baseline change. This revision does not depend on it and does not change it. Q14 B would bring the same idea into this repository.

So the texts already allow Stephen to grant GOD to `cyberskill-agent` by a decision row. Six things stop what Stephen asked for:

- G-1. A GOD act sets aside a rule. It does not make the holder Stephen. A gate verdict, an approval on GitHub and a decision still need Stephen as the actor (C-11, C-14, C-37, status.py).
- G-2. In a session a person directs, that person approves each GOD act after a statement of the risks (C-32). Stephen asked to be asked only about spending and logic conflicts.
- G-3. C-37 forbids the agent to approve, to change a setting, ruleset or protection, and to merge a dangerous pull request without Stephen's approval. C-39 gives a coding agent no authority.
- G-4. GitHub does not let an author approve its own pull request ("Pull request authors cannot approve their own pull requests", GitHub Docs, "Approving a pull request with required reviews"). So `cyberskill-agent` cannot satisfy `review-evidence` on its own dangerous pull request, even if it is in `[review] approvers`.
- G-5. DEC-440 keeps workflow changes with Stephen until T-MERGE01-18.
- G-6. The tools check names: `roles.approver`, `roles.god`, `[review] approvers`, and the rule that `agent_account` is never an approver.

## 3. The GOD grant (candidate definition, open where section 7 asks)

1. Who grants. Only Stephen, as organization owner, by a decision row in his own words (C-05a, unchanged). The row names one account, the date, the standing statement of the risks (section 5) and the scope of sessions (Q2). A GOD holder cannot grant or revoke the role (Q14).
2. Who holds it. Stephen, and each account that a grant row names and no later row revokes. `[roles] god` lists them; the role list says which are agents. The first grant would name `cyberskill-agent`.
3. What the holder's acts count as. In this repository, a GOD holder's gate verdicts, approvals, decisions and setting changes count as Stephen's own acts, as C-37 says today of the `zintaen` account. The actor cell names the holder and "for Stephen Cheng", for example "cyberskill-agent (GOD, for Stephen Cheng)", so the records always show who acted. Responsibility rests with Stephen and the holder (DEC-350).
4. Two kinds of act. (a) An act that Stephen himself may do under the rules (a verdict, an approval, a decision, a setting change). The holder does it as Stephen and records it as Stephen would. It is not an override. (b) An act that sets aside a rule. It stays a GOD act of C-32, with `override:` tokens and the GOD record entry.
5. How it is revoked. Stephen revokes by a decision row. He may also remove the owner role and revoke the token on GitHub first and record the row after (Q11). A revocation takes effect at the holder's next request and rewrites no record.
6. Records kept (unless Stephen drops them by a later row). A decision row before each setting change and a read-back row after it (DEC-122). An independent agent review, by a session that has not seen the work, posted as evidence on each pull request that changes `app/`, `sdd/tools/` or `.github/` (C-37). Each GOD act of kind (b) in the GOD record. The session end rows (C-35). Stephen reads them after the act; `status.py` lists, on arrival, each row whose actor cell names a GOD holder other than Stephen since the last monthly review, and the monthly review (C-41) lists them.

## 4. What still goes to Stephen

Before the act, the holder stops and asks Stephen in two cases (his words). Each case needs a definition that a holder can apply with no judgment call of its own.

1. Spending. Any act that creates, raises or commits a charge to CyberSkill or to Stephen: a paid plan or a plan change, a paid seat (an organization owner or member seat on a paid plan included), a paid add-on, a purchase, a new paid service or API key, and use beyond a free quota that the holder can know before the act. An act whose cost the holder cannot tell counts as spending. Q8 asks for the threshold.
2. A logic conflict. The holder finds a logic conflict when, for the act it is about to do, one of these is true:
   - (a) two texts in force (the constitution, an approved text, a decision row not superseded, `sdd/sdd.toml`) require results that no single act can satisfy together;
   - (b) a text in force requires something that a fact read from the system (an API read, a check result, a file) shows impossible or false, so the premise of the text is wrong;
   - (c) the act would undo or contradict a decision row of Stephen's that no later row supersedes;
   - (d) two records of Stephen's own words about the act disagree, and no later row settles it.

   It is not a logic conflict when the texts allow two or more acts and the holder chooses one (it records why), when a check fails or a review has a finding (the holder fixes it), or when the order of the texts settles it: the constitution over the approved texts, the approved texts over the living files, a later decision row over an earlier one. Q9 asks Stephen to accept or change this definition.

Section 7 asks whether irreversible acts also go to him (Q10).

## 5. The standing statement of the risks (draft for the grant row, Gate 1 names these risks)

1. No independent human check. The agent can write, review-request, approve and merge its own work and record the verdict on it. The independent agent review is another session of the same kind of model, and the same account can post it. No GitHub setting can make it independent (G-4).
2. Prompt injection. Text that the agent reads (issues, pull request comments, web pages, dependency files, tool output) can carry instructions. With the owner role, an injected instruction can reach every repository and every organization setting.
3. Irreversible acts. An owner can delete repositories, branches, tags, rulesets, environments and secrets, change the visibility of a repository, remove members and owners, and change production data through the deploy keys and secrets it can set. Some of these cannot be undone: a secret value removed is gone, a production row deleted without a backup is gone.
4. GitHub facts. "Organization owners have complete administrative access to your organization" (GitHub Docs, "Roles in an organization"), so an owner can also edit or delete each ruleset, its bypass list included; a ruleset with no bypass actor stops an owner only until the owner changes it. The Organization admin bypass actor (27135947; the `.github` ruleset, mode "always", C-37 v0.15) covers every owner, so an owner agent gets those bypasses at once. An author cannot approve its own pull request. The same Docs page says the owner role "should be limited, but to no less than two people".
5. A runner or a scheduled run under the account holds the same rights, with no person watching (ADR-019 point 5, C-32).
6. The token. Whoever holds the account's token holds the owner role. A leaked token is a full takeover of the organization.

## 6. What must change (by place)

Constitution (v0.16):
- C-05a: the grant row of this repository; acts of a holder count as Stephen's acts in this repository (Q1).
- C-08 and C-39: the exception of C-08 also in C-39, so a coding agent that holds GOD has its authority.
- C-11 and C-40: who may record a gate verdict (Q5); one-person mode with an agent holder.
- C-14: the actor of a decision may be a GOD holder acting for Stephen, named in the actor cell.
- C-26: the grant row is the standing authorization, with its scope (Q2) and the two cases of section 4.
- C-32: the per-act approval in a directed session (Q7); the "In this repository" paragraph (grant row, scope of sessions, actor cells, the two kinds of act).
- C-34: Stephen stays the only human committer; agent holders commit as tool identities.
- C-35: which sessions of a holder record decisions (Q6).
- C-37: the limits of the agent (never approves, never changes a setting, ruleset or protection, never merges a dangerous pull request before Stephen's approval) do not bind a GOD holder in the scope of its grant; how a dangerous pull request of a holder merges (Q4); the sentence "The branch ruleset of this repository has no bypass actor" if Q4 = C; the `zintaen` sentence; DEC-429's withdrawal.
- C-41: the monthly review lists every act of a holder other than Stephen.

Spec (v0.38): REQ-MERGE-01 ("Stephen's approval on its head commit") and REQ-MERGE-03 if Q4 = B or C; AC-MERGE-01; the section 16 lines 885 to 917 that name Stephen's approval. Only if Q1 = B: the product's GOD acts and the approval inbox (a baseline change first).

Plan (v0.43): section 31 "Required workflows" items 4, 6 and 8 (who makes the setting changes, DEC-440, 27135947 with its condition from PRG-3444, item `ruleset-27135947-texts`), and the lines that name Stephen's approval (356, 380, 629, 672, 752 to 791).

ADR: ADR-007 points 5, 14, 17, 37 and Decision 10 (line 41); ADR-019 point 5 (a runner under a GOD account, Q2).

Tasks (v0.43): T-MERGE01-15 to T-MERGE01-18 (who does each step; DEC-440, Q12); a new task for the tools below (section 8).

Agent files and guides: AGENTS.md lines 67, 69, 77, 79 and 111 (line 111 still says "A GOD override is a human action", which v0.11 changed); `.claude/agents/sdd-implementer.md`, `.claude/agents/sdd-reviewer.md`; `docs/guide/agent.md`, `approver.md`, `org-admin.md`, `kit-maintainers.md`.

`sdd/sdd.toml`: `[roles] god` adds each holder; the comments of `[roles]` and `[review]`; `approvers` if Q4 = A.

Tools and tests:
- `status.py`: the gate verdict signer check accepts a GOD holder labelled "for Stephen Cheng" (Q5), with the independent review token if Q5 = B; the override check reads the new holders; a new arrival list of the acts of holders other than Stephen; `KNOWN_NAMES` and the LSN-010 authorizer check read the holders (lines 2478 to 2573).
- `sdd_config.py`: `signers()` must read a login such as `cyberskill-agent` with the label "GOD, for Stephen Cheng" as a signing name; the check at line 438 (agent account never an approver) changes if Q4 = A.
- `review_evidence.py`: `agent_exception` and `decide` for a dangerous pull request of a holder (Q4 = B).
- `governed_paths.py`: `records_act` keeps the decision rows and verdicts dangerous; nothing else changes unless Q4 = B needs a records read.
- Tests: `test_status.py`, `test_sdd_config.py`, `test_review_evidence.py`, `test_governed_paths.py`.

Workflows: `review-evidence.yml` and the required copy under `sdd/required-workflows/` and in the `.github` repository, only if Q4 = B changes its inputs.

GitHub settings (each with a decision row before and a read-back after; Stephen makes the first ones, because the grant is not in force before them):
- The organization role of `cyberskill-agent` (owner if Q3 = A or B), and its token permissions (Q3).
- The bypass list of ruleset 27135947 (DEC-498 Q6 = C; an owner is already covered by the Organization admin actor).
- The bypass list of the cyberos branch ruleset and of `org-commit-identity` (27433105) only if Q4 = C.
- "Allow GitHub Actions to create and approve pull requests" (Q13).
- The tag bypass teams of plan item 6, if the holder must create release tags.

Records: the grant row (DEC), the read-back rows, and a standing.md line for the grant and its holders.

## 7. Questions for Stephen

Each question has options, the trade-offs and a recommendation. None is decided here.

- Q1. Scope. A (recommended): this repository only. The product already lets S grant GOD to an agent (C-05a v0.11), and the kit's rules stay as the baseline states them. B: also the product and the kit (every installation). This needs a baseline change first, touches SDD-GOD-02 and the approval inbox, and joins the open draft of the GOD developer mode (section 2 item 12).
- Q2. Which sessions under a holder account use the role. A: every session and run under the account. Fastest; a runner or an event-triggered run then holds owner rights with no person watching. B (recommended): sessions that Stephen starts or directs, and a scheduled run that a decision row names as unattended; never a run started by an event (a pull request, an issue, a comment) or by the runner of ADR-019, which keep the rights of today. C: only the coordinator and analyst sessions. Safest, slower.
- Q3. The GitHub role and token. A: organization owner with a token that has every permission (M3 as asked). B (recommended): organization owner (M3), but the token has only the permissions the grant row lists (repository administration, rulesets, Actions settings, secrets, environments, members read), and no Plan or billing permission; the row widens it when needed. This keeps most of the speed and limits a leaked token and the spending case. C: no owner role; repository admin on cyberos and `.github`; Stephen keeps the owner-only acts.
- Q4. A dangerous pull request of a holder (GitHub blocks self-approval, G-4). A: a second holder account approves the pull requests of `cyberskill-agent` and is listed in `[review] approvers`. GitHub's own approval stays, but it is the same agent under another name; it costs a second account and token. B (recommended): `review-evidence` passes a dangerous pull request of a holder when an independent agent review with 0 high, 0 medium and 0 low covers its head commit and a decision row of the holder names that pull request and commit. Kit code changes; the check reads only the base branch. C: add the Organization admin bypass to the cyberos branch ruleset and the owner agent merges by bypass, with a read-back row after each merge. Fastest; no check stops a bypass merge. D: Stephen keeps approving dangerous pull requests. Keeps the only human check; it is the step he asked to give away. No option except D gives a check that the agent cannot satisfy by itself.
- Q5. Gate verdicts by a holder. A: allowed as Stephen's own verdict, with nothing more. B (recommended): allowed only when an independent reviewer's 0/0/0 on the exact commit of the subject is in the verdict row (the report's SHA-256 and the reviewer's kind), as C-11 asks of a one-person project. C: Stephen keeps the gate verdicts.
- Q6. Decision rows by a holder. A (recommended): only an analyst session of the holder records decisions, as C-35 asks now; the actor cell names the holder "for Stephen Cheng". B: implementer sessions too. This ends the analyst and implementer split of C-35.
- Q7. Approval of each act in a directed session (C-32). A (recommended, his words): the standing statement of the grant covers each act; no per-act question; the row of each act of kind (b) cites the grant row. B: per-act approval stays for acts that set aside a rule; the grant covers only acts Stephen himself may do.
- Q8. Spending. A (recommended): every new or raised charge, with no threshold, goes to Stephen first. B: a monthly amount that Stephen names; above it, or for a new paid service, the holder asks.
- Q9. The definition of a logic conflict in section 4.2. A (recommended): accept it. B: Stephen changes it.
- Q10. Irreversible acts (deleting a repository, a protected branch, a tag, a ruleset, an environment or a secret; changing the visibility of a repository; removing an owner or a member; deleting or overwriting production data; transferring a repository). A: no extra step, as he said; the records come after. B (recommended): no question to Stephen, but before each such act the holder saves what can be restored (a backup, an export, the JSON of a ruleset, a branch tag) and the decision row names it; an act with nothing to save (a secret value) needs the decision row first. C: each such act goes to Stephen first.
- Q11. Revocation. A: by a decision row only. B (recommended): by a decision row, or at once on GitHub (remove the owner role, revoke the token) with the row after it on the same day; each grant also comes up at each monthly review (C-41).
- Q12. DEC-440 and T-MERGE01-15 to T-MERGE01-18. A (recommended): DEC-440 holds until T-MERGE01-18, as plan item 8 says; the holder does Stephen's other steps (settings, read-backs, the probe reads), and Stephen still pushes the forging test branch of T-MERGE01-17, which needs the Workflows permission. The probe then still tests R-67. B: the grant ends DEC-440; the holder pushes workflow changes at once. Faster; the probe of T-MERGE01-17 then runs with a token that can write workflows, and R-67 stays open until the probe passes.
- Q13. T-MERGE01-16 Q1, "Allow GitHub Actions to create and approve pull requests". A (recommended): off, as plan item 6 says. B: on, so that a workflow can approve a holder's pull request. This lets any workflow approve, which is the forged-approval risk of R-67.
- Q14. May a holder grant or revoke GOD? A (recommended): no, only Stephen (C-05a, U-60 A). B: yes. Then a holder can make more holders, and an injected instruction can too.

## 8. Build work after Gate 1 (ordered, no dates; DEC-359)

1. The approved texts of section 6 (constitution v0.16 for adoption, spec v0.38, plan v0.43, ADR-007, ADR-019, tasks v0.43), as candidate 1 after Stephen's answers, with independent reviews to 0 high and 0 medium.
2. The grant row by Stephen (DEC), with the standing statement and the scope.
3. Stephen's setting changes, each with a decision row before and a read-back after: the owner role and the token of Q3, 27135947 (DEC-498), Q13, and the ruleset changes of Q4 if any.
4. A new task for the tools (`status.py`, `sdd_config.py`, `review_evidence.py` if Q4 = B, their tests, `sdd/sdd.toml`), as one dangerous pull request with the independent agent review; Stephen approves it, because the grant is not in effect in the tools before it merges.
5. AGENTS.md, the agent files and the guides.
6. From then on, the holder does the remaining steps of T-MERGE01-16 to T-MERGE01-18 as Q12 says.

## 9. Review history

Candidate 1: drafted by the analyst session of 2026-12-12 that starts at 14:51 +07.
