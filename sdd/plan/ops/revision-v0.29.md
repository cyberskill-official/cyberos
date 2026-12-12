---
id: REV-SDD-029
title: Revision v0.29 - change manifest (a GOD grant to an agent account whose acts count as Stephen's own acts; what still goes to Stephen)
date: 2026-12-12
status: manifest with open questions for Stephen; no approved text and no baseline is changed yet; candidate 1 of the text changes follows his answers, as the outline of revision v0.26 did (REV-SDD-026-OUTLINE)
derives_from: DEC-497 (Stephen's direction, his answers in AskUserQuestion received 2026-12-12 at 14:42 and about 14:50 +07, as the coordinator relayed them); DEC-498 (his answers to the T-MERGE01-16 questions of the same messages); baseline v0.10 D-065, D-075, D-078, U-60 A; DEC-282, DEC-283, DEC-342, DEC-350, DEC-352, DEC-357, DEC-389, DEC-424 to DEC-430, DEC-440, DEC-479, DEC-489 to DEC-492, DEC-496; PRG-3443 to PRG-3447; constitution v0.15 C-05a, C-08, C-11, C-14, C-26, C-31, C-32, C-34, C-35, C-37, C-39, C-40, C-41; spec v0.37 REQ-AGT-03, REQ-MERGE-01 to REQ-MERGE-04; plan v0.42 section 31; tasks v0.42 T-MERGE01-15 to T-MERGE01-18; ADR-007, ADR-019; REV-SDD-GOD-DEV-MODE-DRAFT
owner: Stephen Cheng (answers, acceptance of the baseline delta, Gate 1, adoption of constitution v0.16); Claude (analyst, draft)
branch: analyst/god-role-2026-12-12
---

# Revision v0.29 - a GOD grant to an agent account

## 0. Id, versions and what governs until Gate 1

The id is REV-SDD-029 and the version is v0.29. The revisions v0.28.1 to v0.28.3 were follow-ups of SDD-MERGE-01 (the agent merge path). This revision changes who may act as Stephen. It needs a baseline delta and changes the constitution and the merge tools, so it opens a new minor version. The texts it would make are baseline v0.11 (a delta), constitution v0.16, spec v0.38, plan v0.43 and tasks v0.43. The open draft of the GOD developer mode (section 2 item 13) also claims baseline v0.11, and it names constitution v0.13, a number that is already used; Q16 asks the order.

Until Stephen accepts the baseline delta, approves this package at Gate 1 and adopts constitution v0.16 (C-31), nothing changes. Baseline v0.10 and constitution v0.15 govern. DEC-440 holds. `cyberskill-agent` holds no GOD role (baseline v0.10 D-075). The agent never approves, never changes a setting, ruleset or protection, and never merges a dangerous pull request before Stephen's approval covers its head commit (C-37). DEC-497 records the direction only.

## 1. Stephen's direction (DEC-497)

The coordinator relayed Stephen's answers in AskUserQuestion, received 2026-12-12 at 14:42 and about 14:50 +07. The coordinator gave them in English, translated from Vietnamese:

- With T-MERGE01-16 Q1 and Q6 (annex A): "I can give the agent (through cyberskill-agent) GOD rights to do everything; suggest more or interview me to fit my needs."
- The steps he wants an agent to do in his place: gate verdicts and decisions; committing workflow changes (`.github`, DEC-440, ruleset 27135947); running setting commands and read-backs; approving dangerous pull requests.
- "Not only cyberskill-agent; I mean any account that is granted GOD rights has supreme authority equal to myself."
- Level: M3, full GOD, which the interview described as organization owner and bypass of every ruleset. Stephen reads the records after the act. On GitHub an owner bypasses only the rulesets that list the Organization admin role as a bypass actor; an owner can also edit any ruleset (section 5 item 4). The cyberos branch ruleset and `org-commit-identity` (27433105) have no bypass actor.
- What must still ask him first: "only when spending money or when a logic conflict is found".

His answers to T-MERGE01-16 are in DEC-498: Q2 = A, Q3 to Q5 after his read, and Q6 = C, which the coordinator relayed as his selection. For Q1 he gave the direction above instead of an option, so Q1 is open again (Q13 below). Annex A holds the six questions as they were put to him.

## 2. How the texts define GOD today

The analyst read these texts on origin/impl/first-wave at 021da2eca.

1. Baseline v0.10 D-075 (H): "Stephen's standing choice is that this account never holds GOD in CyberSkill's own installation or in this repository". The product keeps D-065, so a customer's S may grant GOD to their own agent. Spec REQ-AGT-03, the ADR-019 paragraph "GOD and these rules" and `docs/guide/agent.md` repeat it. AGENTS.md says that where an artifact and the accepted baseline disagree, the baseline governs.
2. Baseline v0.10 also keeps these acts with a person. D-078 (H): a dangerous pull request of the agent account needs Stephen's approval on its head commit, and its rationale says "What stays with a person: gate verdicts, database pushes, spending, tags and releases, approved-text changes and open choices". D-079 (H): a pull request with a commit that is not its author's needs Stephen's approval. D-076 (H): in CyberSkill's own installation Stephen grants every kind of request, and the agent account never grants. D-004 (its v0.9 clause): the agent account never approves.
3. C-05a (v0.11, DEC-350, DEC-357). S holds GOD and grants it to whom S chooses, a person or, on S's own responsibility, an agent. "A grant is the whole role; there is no narrower grant." Only S grants and revokes it (U-60 A). A grant to an agent carries a standing statement of the risks, which S approves with the grant (U-59 A). The role list says which holders are agents.
4. C-08 (v0.11). AI has no authority, except an agent that S granted GOD. It uses that authority "only by GOD acts as C-32 states them".
5. C-32 (v0.11). A GOD act may set aside any rule, except three: the GOD record is append-only; only S grants and revokes; no GOD act skips the statement of the risks. Before each act that a rule would otherwise forbid, the approver of the act sees the statement and approves it. In a session that a person directs, that person approves each act of an agent holder. Only a scheduled run that a decision row names as unattended acts under the standing statement. A GOD act may set aside "what C-26, C-37 and C-39 forbid an agent". In this repository the decision log is the GOD record, a GOD act is a decision row with `override:` tokens, and "an agent session holds GOD only after a decision row in Stephen's words grants it to the agent account named by C-37". So the constitution already has a grant path; the baseline (D-075) and the spec (REQ-AGT-03) close it for this account.
6. One-person mode (C-32, DEC-283). Stephen's gate verdicts carry the overrides of C-11, C-12, C-35, C-36 and C-40. The controls that remain are the required checks, the independent agent review of C-37 and the listing of these verdicts at the monthly review (C-41).
7. C-11, C-14, C-34, C-35, C-39, C-40. The gate approver keeps the verdict. Each decision records the human actor. The role register names Stephen as approver and the only human committer; a dangerous pull request of the agent account needs Stephen's approval (DEC-425); evidence is never approved by the person who directs the agent (DEC-067). Decisions are recorded only in analyst sessions. A coding agent holds no authority (C-39 has no GOD exception).
8. C-26. Selecting an option does not authorize a consequential act. That needs an explicit authorization, or a standing authorization recorded by GOD that names the scope.
9. C-31. Changes are adopted by Stephen.
10. C-37 (v0.12 to v0.15). The `zintaen` account is Stephen's alone, and its approvals, merges and commits count as his own acts. The agent never approves, never posts the independent review of its own work, and never changes a setting, ruleset or protection. A runner's dangerous pull request merges only when S's grant in the approval inbox and Stephen's approval on GitHub both cover the head commit (DEC-430). The cyberos branch ruleset has no bypass actor. A setting change has a decision row before it and a read-back row after it (DEC-122).
11. DEC-440. The token of `cyberskill-agent` has no Workflows permission, so Stephen commits and pushes each change under `.github/workflows/`. T-MERGE01-18 ends it (plan section 31 item 8).
12. `sdd/sdd.toml` and the tools. `[roles] approver = "Stephen Cheng"`, `god = ["Stephen Cheng"]`, `agent_account = "cyberskill-agent"`; `[review] approvers = ["zintaen"]`. `status.py` fails a gate verdict row whose author cell does not name `roles.approver` (`held_by`, lines 663 to 676), fails an `override:` row whose author cell names no `roles.god` holder (lines 678 to 702), and fails a decision row written outside an analyst session (line 2204). `sdd_config.py` fails when `agent_account` is in `[review] approvers` (line 438). `review_evidence.py` fails a dangerous pull request of the agent account with no approval by an account in `[review] approvers` on its head commit. `governed_paths.records_act` makes every added decision row, gate verdict, constitution adoption and `override:` token a dangerous change. These four tools are kit tools (`sdd_init.TOOLS`), so a change to them reaches every installation.
13. The open draft REV-SDD-GOD-DEV-MODE-DRAFT (`sdd/plan/ops/revision-god-dev-mode-draft.md`, DEC-427, DEC-429, DEC-430, item `revision-god-dev-mode`) changes the product's GOD and also the same sentences of C-05a and C-32 (its rows C1 to C6), with its own baseline delta.

So today Stephen cannot grant GOD to `cyberskill-agent`: baseline D-075 forbids it, and spec REQ-AGT-03 follows it. The constitution's grant path (item 5) stays closed while D-075 stands. Seven things stop what Stephen asked for:

- G-0. Baseline v0.10 D-004 (v0.9 clause), D-075, D-076, D-078 and D-079, and the texts that follow them.
- G-1. A GOD act sets aside a rule. It does not make the holder Stephen. A gate verdict, a GitHub approval and a decision still need Stephen as the actor (C-11, C-14, C-37, `status.py`).
- G-2. In a session a person directs, that person approves each GOD act after a statement of the risks (C-32). Stephen asked to be asked only about spending and logic conflicts.
- G-3. C-37 forbids the agent to approve, to change a setting, ruleset or protection, and to merge a dangerous pull request without Stephen's approval. C-39 gives a coding agent no authority. After a grant, a GOD act can set these aside, but only by the per-act approval of G-2. C-05a allows no narrower grant.
- G-4. "Pull request authors cannot approve their own pull requests" (GitHub Docs, "Approving a pull request with required reviews"). So `cyberskill-agent` cannot satisfy `review-evidence` on its own dangerous pull request.
- G-5. DEC-440 keeps workflow changes with Stephen until T-MERGE01-18.
- G-6. The tools check names: `roles.approver`, `roles.god`, `[review] approvers`, and the rule that `agent_account` is never an approver.

## 3. The GOD grant (candidate definition, open where section 7 asks)

1. Who grants. Only Stephen, as organization owner, by a decision row (C-05a). The row carries his own words in the language he used, with an English gloss, as DEC-350 and DEC-440 do; a relayed translation alone does not grant. The row names one account, the standing statement of the risks (section 5) and the scope (Q2, Q3). C-05a changes if Q2 or Q3 narrows the grant, because today a grant is the whole role (DEC-350). A holder cannot grant or revoke the role (Q14).
2. Who holds it. Stephen, and each account that a grant row names and no later row revokes. `[roles] god` lists them, and the role list says which are agents.
3. What the holder's acts count as. In the scope of Q1, a GOD holder's gate verdicts, approvals, decisions and setting changes count as Stephen's own acts, as C-37 says today of the `zintaen` account. The actor cell names the holder and "for Stephen Cheng", for example "cyberskill-agent (GOD, for Stephen Cheng)". Responsibility rests with Stephen and the holder (DEC-350).
4. Two kinds of act. Kind (a): an act that Stephen himself may do under the rules (a verdict, an approval, a decision, a setting change). The holder does it as Stephen and records it as Stephen would. It is not an override, so C-08's "only by GOD acts" sentence changes. Kind (b): an act that sets aside a rule. It stays a GOD act of C-32, with `override:` tokens.
5. Acts kept for Stephen (Q15). Some acts exist only as rows that quote Stephen: a grant, a revocation, his acceptance of a baseline delta, a constitution adoption (C-31), the Gate 1 of a revision that changes GOD or the limits of a holder, and his answer in a case of section 4. If a holder can write and merge such a row, the holder can grant itself more, remove its own limits or answer its own question.
6. How it is revoked. Stephen revokes by a decision row. He may also remove the owner role and revoke the credentials on GitHub first and record the row after (Q11). A revocation rewrites no record.
7. Records kept, unless Stephen drops them by a later row. A decision row before each setting change and a read-back row after it (DEC-122). An independent agent review, by a session that has not seen the work, posted as evidence on each pull request that changes `app/`, `sdd/tools/` or `.github/` (C-37). Each act of kind (b) in the GOD record. The session end rows (C-35). Stephen reads them after the act. On arrival, `status.py` lists each row whose actor cell names a holder other than Stephen since the last monthly review, and the monthly review (C-41) lists them.

## 4. What still goes to Stephen

Before the act, the holder stops and asks Stephen in two cases (his words). In each case, when the holder cannot tell, the case applies.

1. Spending. Any act that creates, raises or commits a charge to CyberSkill or to Stephen. Examples: a paid plan or a plan change; a paid seat, an owner or member seat included; a paid add-on; a purchase; a new paid service or API key; use beyond a free quota. In this candidate the holder's own model use, the CI minutes of its pull requests and the sessions and subagents it starts are not spending while they stay inside the plans and quotas that Stephen already pays for; Q8 asks for the threshold and may change this.
2. A logic conflict. "Stephen's row" here means a decision row that merged under Stephen's own GitHub approval of the head commit, or that records his words in a session he directs, and whose actor cell names Stephen Cheng with no holder label. Q15 decides whether a holder can merge such rows. The holder finds a logic conflict when, for the act it is about to do, one of these is true:
   - (a) two texts in force (the constitution, an approved text, a row of Stephen's not superseded by a later row of Stephen's, `sdd/sdd.toml`) require results that no single act can satisfy together;
   - (b) a text in force requires something that a fact read from the system (an API read, a check result, a file) shows impossible or false;
   - (c) the act would undo or contradict a row of Stephen's that no later row of Stephen's supersedes;
   - (d) two records of Stephen's own words about the act disagree, and no later row of Stephen's settles it.

   It is not a logic conflict when the texts allow two or more acts and the holder chooses one (it records why), or when a check fails or a review has a finding (the holder fixes it). It is also not a logic conflict when this order settles it, and then the holder does not ask: the accepted baseline over every artifact (AGENTS.md), the constitution over the approved texts and over the rows, the approved texts over the living files, a later row of Stephen's over an earlier one. A row of Stephen's that conflicts with the constitution or the baseline is case (a), and the holder asks. A row of a holder never settles a conflict with a row of Stephen's. Q9 asks Stephen to accept or change this definition.

Q10 asks whether irreversible acts also go to him.

## 5. The standing statement of the risks (draft for the grant row; Gate 1 names these risks)

1. No independent human check. The agent can write its own work, request a review of it, merge it and record a gate verdict on it. The independent agent review is another session of the same kind of model, and the same account can post it. No GitHub setting makes it independent (G-4).
2. Prompt injection. Text that the agent reads (issues, pull request comments, web pages, dependency files, tool output) can carry instructions. With the owner role, an injected instruction can reach every repository and every organization setting.
3. Irreversible acts. An owner can delete repositories, branches, tags, rulesets, environments and secrets, change the visibility of a repository, and remove members and owners. Through the secrets and deploy settings it can also change production data. Some acts cannot be undone: a secret value removed is gone, and a production row deleted with no backup is gone.
4. GitHub facts. "Organization owners have complete administrative access to your organization" (GitHub Docs, "Roles in an organization"). So an owner can edit or delete each ruleset, its bypass list included; a ruleset with no bypass actor stops an owner only until the owner changes it. The Organization admin bypass actor covers every owner: the organization push ruleset 27135947 "owners-only-workflow-changes" and the `.github` repository ruleset 29248426 "protect-dotgithub-main" (mode "always", C-37 v0.15) both list it. An author cannot approve its own pull request. The same Docs page says the owner role "should be limited, but to no less than two people".
5. A runner or a scheduled run under the account holds the same rights, with no person watching (ADR-019 point 5, C-32).
6. The account's credentials. Whoever holds the account's login or any of its tokens holds the owner role. An owner who can sign in can make a new token with any permission. So the limits of Q2, Q3 and Q12 are rules that GitHub does not enforce unless the agent has no login and only narrow tokens (Q3 B or D). Q15 A has a check only with Q4 A, B or D and with no owner role (Q3 C). With Q4 C or an owner role, the holder can merge by bypass or change the ruleset, and Q15 A is a rule only.
7. Rows in Stephen's name and self-amendment. The only check today that Stephen gave the words of a decision row is his GitHub approval of the dangerous pull request that carries it. If a holder can merge such rows, it can write a grant, a revocation or a constitution adoption in his name, and remove its own limits (Q15).
8. Stephen's own owner role. An owner holder can remove or demote `zintaen` and the other human owners. Then Stephen cannot revoke the grant on GitHub (Q11 B), and no saved copy restores it (Q10 B). Q18 offers a safeguard.

## 6. What must change (by place)

Baseline (v0.11 delta, accepted by Stephen before Gate 1): D-075 (the account never holds GOD here); D-004 (its v0.9 clause: the agent account never approves); D-076 (Stephen grants every request in CyberSkill's installation; the agent never grants), if Q1 = B; D-078 (Stephen's approval on a dangerous pull request, and the rationale's list of what stays with a person), if Q4 is not D or Q5 is not C; D-079 (Stephen's approval when a commit is not the author's), if Q4 is not D; D-065 and U-60 A (the statement of the risks before each act; only S grants and revokes), if Q7 = A or Q14 = B.

Constitution (v0.16):
- C-05a: the grant row of this repository; "a grant is the whole role", if Q2 or Q3 narrows it; the acts of a holder count as Stephen's acts (Q1).
- C-08: "only by GOD acts as C-32 states them" (kind (a) acts). C-39: the exception of C-08.
- C-11 and C-40: who records a gate verdict (Q5); one-person mode with an agent holder.
- C-14: the actor of a decision may be a holder acting for Stephen, named in the actor cell.
- C-26: the grant row is the standing authorization, with its scope and the two cases of section 4.
- C-31: who adopts a change (Q15).
- C-32: the approval of each act in a directed session (Q7); the three exceptions, if Q14 = B; the "In this repository" paragraph (grant row, scope, actor cells, the two kinds of act).
- C-34: the role register (approver); the DEC-425 sentence on Stephen's approval; the DEC-067 sentence on evidence; Stephen stays the only human committer.
- C-35: which sessions of a holder record decisions (Q6).
- C-37: the limits of the agent (never approves, never changes a setting, ruleset or protection, never merges a dangerous pull request before Stephen's approval); the runner sentence of DEC-430; "The branch ruleset of this repository has no bypass actor", if Q4 = C; the `zintaen` sentence; DEC-429's withdrawal.
- C-41: the monthly review lists every act of a holder other than Stephen.

Spec (v0.38): REQ-AGT-03 (the agent account holds no GOD here); REQ-MERGE-01 ("needs Stephen's approval on its head commit"), REQ-MERGE-03 and AC-MERGE-01, if Q4 is not D; the other lines of spec sections 31 and 32 that name Stephen's approval. If Q1 = B, also the product's GOD acts and the approval inbox.

Plan (v0.43): section 31 "Required workflows" items 4, 5 (the organization ruleset of required workflows with no bypass actor, if Q4 = C), 6 and 8 (who makes the setting changes, DEC-440, 27135947 with its condition from PRG-3444, item `ruleset-27135947-texts`); the other plan lines that name Stephen's approval or the agent's limits (found by searching "Stephen's approval", "never approves", "never changes a setting" and "DEC-440").

ADR: ADR-007 Decision 2 (who does what), Decision 6 "No bypass actor" (if Q4 = C) and Decision 10, and its consequences on ruleset settings; ADR-019 point 5 (a runner under a GOD account, Q2) and its paragraph "GOD and these rules".

Tasks (v0.43): T-MERGE01-15 to T-MERGE01-18 (who does each step; DEC-440, Q12); a new task for the tools below (section 8).

Agent files and guides: AGENTS.md, the delivery and merge-path lines (the dangerous pull request waits for Stephen's approval; the agent's limits), the one-person-mode line, the line "Never write, invoke or anticipate a GOD override" and the GOD override line (which v0.11 already changed); `.claude/agents/sdd-implementer.md` and `sdd-reviewer.md`; `docs/guide/agent.md` (its GOD line), `approver.md`, `org-admin.md`, `kit-maintainers.md`.

`sdd/sdd.toml`: `[roles] god` adds each holder; the comments of `[roles]` and `[review]`; `approvers`, if Q4 = A; a new project setting, if Q1 A keeps the kit's behaviour off by default.

Tools and tests (kit tools; Q1 says how other installations see the change):
- `status.py`: `held_by` and the gate verdict check accept a holder labelled "for Stephen Cheng" (Q5), with the independent review token if Q5 = B; the override check reads the new holders; a new arrival list of the acts of holders other than Stephen; `KNOWN_NAMES` and the LSN-010 authorizer check read the holders. `sdd_config.signers()` already reads "cyberskill-agent (GOD, for Stephen Cheng)" as the signing name `cyberskill-agent`.
- `sdd_config.py`: the check that the agent account is never an approver (lines 437 and 438) stays, because under Q4 A the approver is a second login; its comment and C-37 change.
- `review_evidence.py`: `agent_exception` and `decide` for a dangerous pull request of a holder, if Q4 = B; the rows kept for Stephen (Q15) stay outside it.
- `governed_paths.py`: `records_act` keeps the decision rows and verdicts dangerous; for Q15 A it also tells the kept rows from other rows. `base_lists` puts `[roles] god` into the people list, so after the grant each progress row whose actor cell names the holder becomes a dangerous change (`_actor_names_person`); the task decides whether that stays.
- Tests: `test_status.py`, `test_sdd_config.py`, `test_review_evidence.py`, `test_governed_paths.py`.

Workflows: `review-evidence.yml` and the required copy under `sdd/required-workflows/` and in the `.github` repository, only if Q4 = B changes their inputs.

GitHub settings, each with a decision row before and a read-back after. Stephen makes the first ones, because the grant is not in force before them:
- The organization role of `cyberskill-agent` (owner, if Q3 = A or B) and its credentials (Q3).
- The bypass list of ruleset 27135947 (DEC-498 Q6 = C, if GitHub accepts a user account as an actor; an owner is already covered by the Organization admin actor).
- The bypass list of the cyberos branch ruleset, of `org-commit-identity` (27433105) and of the organization ruleset of required workflows (plan item 5, created in T-MERGE01-17), only if Q4 = C.
- "Allow GitHub Actions to create and approve pull requests" (Q13).
- The tag bypass teams of plan item 6, if the holder must create release tags.

Records: the grant row, the read-back rows, and a standing.md line for the grant and its holders.

## 7. Questions for Stephen

Each question has options, the trade-offs and a recommendation. None is decided here. "M3" marks the option that matches his answer as recorded.

- Q1. Scope. Each option needs the baseline delta of section 6. A (recommended): this repository only. CyberSkill's installation of the application keeps today's rules (D-075, D-076, REQ-AGT-03 there). The kit tools change behind a project setting in `sdd/sdd.toml` that is off by default, so other repositories keep today's rules. B: also CyberSkill's installation and the product for every installation. This touches D-076, REQ-AGT-03, SDD-GOD-02 and the approval inbox, and joins the open draft of the GOD developer mode.
- Q2. Which sessions under a holder account use the role. A (M3): every session and run under the account. Fastest. A runner or an event-triggered run then holds owner rights with no person watching. B (recommended): only sessions that Stephen starts or directs, and a scheduled run that a decision row names as unattended. A run started by an event (a pull request, an issue, a comment) or by the runner of ADR-019 keeps the rights of today. This is a rule only, unless those runs use other credentials (risk 6). C: only coordinator and analyst sessions. Safest, slower. B and C narrow the grant, so C-05a changes (DEC-350).
- Q3. The GitHub role and credentials. A (M3): organization owner, with tokens that have every permission. B (recommended): organization owner, but the agent has no password login, and each use has its own fine-grained token that expires. The grant row lists their permissions (repository administration, rulesets, Actions settings, secrets, environments, members read) and gives no Plan or billing permission. A later row widens them. Only a session signed in as the account can make its fine-grained tokens, so with no login Stephen makes each token, which costs him a step for each new use. This limits a leaked token. C: no owner role; repository admin on cyberos and `.github`; Stephen keeps the owner-only acts. D: a GitHub App that Stephen installs, owned by the organization, whose installation tokens the agent makes itself and which expire in one hour. The App's permissions are the grant's list; no login exists to sign in with. Speed close to A; Stephen changes the App's permissions when the grant widens. B, C and D narrow the grant (DEC-350).
- Q4. A dangerous pull request of a holder (GitHub blocks self-approval, G-4). A: a second holder account approves the pull requests of `cyberskill-agent` and is in `[review] approvers`. GitHub's own approval stays, but it is the same agent under another name. It costs a second account and its credentials. B (recommended): `review-evidence` passes a dangerous pull request of a holder when a review comment on the pull request, labelled as the independent agent review, reports 0 high, 0 medium and 0 low on its head commit. The check reads the comment through the API. Kit code changes. The holder account can post that comment itself, so the check is a form check only. C (M3): the Organization admin bypass is added to the cyberos branch ruleset, and the owner agent merges by bypass, with a read-back row after each merge. Fastest. No check stops a bypass merge. D: Stephen keeps approving dangerous pull requests. This keeps the only check that the agent cannot satisfy by itself, but it is a step that he asked to give away. With A, B or C, Q15 says which rows still need his approval.
- Q5. Gate verdicts by a holder. A (M3): allowed as Stephen's own verdict, with nothing more. B (recommended): allowed only when the verdict row names an independent review of the exact commit of the subject (the reviewer's kind and identity and the report's SHA-256, as C-11 asks of a one-person project) and that review reports 0 high, 0 medium and 0 low. C: Stephen keeps the gate verdicts.
- Q6. Decision rows by a holder. A (recommended): only an analyst session of the holder records decisions, as C-35 asks now. The actor cell names the holder "for Stephen Cheng". B: implementer sessions too. This ends the analyst and implementer split of C-35.
- Q7. The statement and approval before each act in a directed session (C-32). A (recommended, M3): the standing statement of the grant covers each act, with no per-act question. The row of each act of kind (b) cites the grant row. This needs the baseline delta for D-065 and U-60 A. B: per-act approval stays for acts of kind (b); the grant covers only acts of kind (a).
- Q8. Spending. A (recommended): every new or raised charge, with no threshold, goes to Stephen first. B: a monthly amount that Stephen names; above it, or for a new paid service, the holder asks.
- Q9. The definition of a logic conflict in section 4.2. A (recommended): accept it. B: Stephen changes it.
- Q10. Irreversible acts: deleting a repository, a protected branch, a tag, a ruleset, an environment or a secret; changing the visibility of a repository; removing an owner or a member; deleting or overwriting production data; transferring a repository. A (M3): no extra step; the records come after. B (recommended): no question to Stephen, but before each such act the holder saves what can be restored (a backup, an export, the JSON of a ruleset, a tag on the branch tip), and the decision row names the saved copy. When nothing can be saved (a secret value), the act goes to Stephen first. C: each such act goes to Stephen first.
- Q11. Revocation. A: by a decision row only. B (recommended): by a decision row, or at once on GitHub (remove the owner role, revoke the credentials) with the row after it on the same day. Each grant also comes up at each monthly review (C-41).
- Q12. DEC-440 and T-MERGE01-15 to T-MERGE01-18. A (recommended): DEC-440 holds until T-MERGE01-18, as plan item 8 says. The holder does Stephen's other steps (settings, read-backs, the probe reads), and Stephen still pushes the test branch of T-MERGE01-17, which needs the Workflows permission. The probe then still tests R-67. While the account is an owner with a login, this is a rule only (risk 6). B: the grant ends DEC-440, and the holder pushes workflow changes at once. Faster. The probe of T-MERGE01-17 then runs with a token that can write workflows, and R-67 stays open until the probe passes.
- Q13. T-MERGE01-16 Q1, "Allow GitHub Actions to create and approve pull requests". A (recommended): off, as plan item 6 says. B: on, so that a workflow can approve a holder's pull request. Then any workflow on a branch can create an approval, so an approval no longer shows that a person or a holder gave it.
- Q14. May a holder grant or revoke GOD? A (recommended): no, only Stephen (C-05a, U-60 A). B: yes. Then a holder can make more holders, and an injected instruction can too.
- Q15. Rows kept for Stephen (section 3 item 5, risk 7). A (recommended): a grant, a revocation, his acceptance of a baseline delta, a constitution adoption, the Gate 1 of a revision that changes GOD or the limits of a holder, and Stephen's answer in a case of section 4 stay dangerous and still need Stephen's own GitHub approval on the head commit. This is a check only with Q4 A, B or D and Q3 C; with Q4 C or an owner role it is a rule only (risk 6). B: a holder may also record and merge these. Then nothing stops a holder from widening its own grant, and Q14 A cannot be enforced.
- Q16. The order of this revision and the GOD developer mode draft, which change the same sentences of C-05a and C-32 and both claim baseline v0.11. A (recommended): this revision first, with baseline v0.11 and constitution v0.16; the draft is rebased on it and takes the next numbers (its constitution v0.13 is already used). B: the draft first. C: one revision for both.
- Q17. More safeguards (each optional). A (recommended): an alert to Stephen for each owner-level event of the organization audit log (a ruleset, a member, a repository deletion or visibility change). B (recommended): each grant ends at the next monthly review unless Stephen renews it by a row. C: neither.
- Q18. Stephen's own owner role (risk 8). A (recommended): a change to Stephen's organization role or to the list of owners goes to Stephen first, and at least one human owner other than a holder always stays. B: no extra step.

## 8. Build work after the answers (ordered, no dates; DEC-359)

1. The baseline v0.11 delta (D-075, and D-078, D-065, U-60 A as the answers need). Stephen accepts it.
2. The approved texts of section 6 (constitution v0.16 for adoption, spec v0.38, plan v0.43, ADR-007, ADR-019, tasks v0.43), as candidate 1, with independent reviews to 0 high and 0 medium. Then Gate 1 and the adoption, by Stephen.
3. The grant row by Stephen, with his words, the standing statement and the scope.
4. Stephen's setting changes, each with a decision row before and a read-back after: the owner role and the credentials of Q3, 27135947 (DEC-498), Q13, the ruleset changes of Q4 if any, and the alerts of Q17 A.
5. A new task for the tools (`status.py`, `sdd_config.py`, `review_evidence.py` if Q4 = B, `governed_paths.py` for Q15 A, their tests, `sdd/sdd.toml`), as one dangerous pull request with the independent agent review. Stephen approves it, because the grant has no effect in the tools before it merges.
6. AGENTS.md, the agent files and the guides.
7. From then on, the holder does the remaining steps of T-MERGE01-16 to T-MERGE01-18 as Q12 says.

## 9. Review history

Candidate 1 (ef56313b7): drafted by the analyst session of 2026-12-12 that starts at 14:51 +07.

Round 2 (independent agent, on 96650d1fa): 3 high, 10 medium, 6 low. Candidate 3 answers all of them: H-1 D-004, D-076, the D-078 rationale and D-079 in the delta; H-2 Q15 and risk 6 say when Q15 A is a rule only; H-3 Q6 = C is the coordinator's relay of his selection, and DEC-498 no longer says he gave the direction instead of Q6; M-1 the C-32 grant path quoted, G-3 tied to G-2; M-2 the order and its place; M-3 "Stephen's row" by approval; M-4 baseline acceptance in both lists; M-5 plan item 5; M-6 Q1 A is this repository only; M-7 risk 8 and Q18; M-8 Q3 B cost and Q3 D (an App); M-9 spending scope; M-10 Q14 B in the delta; L-1 seven gaps; L-2 C-41; L-3 Q13 B; L-4 sdd_config; L-5 `base_lists`; L-6 the draft's numbers.

Round 1 (independent agent, on d25ae6097): 4 high, 10 medium, 12 low. Candidate 2 answers all of them: H-1 baseline D-075 and D-078 named, a baseline delta added, REQ-AGT-03 and ADR-019 added; H-2 risk 7, C-31 and Q15; H-3 "Stephen's row" defined, a holder's row never settles a conflict, "cannot tell" counts; H-4 Q4 B reads a review comment and says that it is a form check only; M-1 C-08 and C-05a sentences, DEC-350 in Q2 and Q3; M-2 C-34, the C-37 runner sentence, ADR-007 and AGENTS.md lines; M-3 rulesets 27135947 and 29248426 named; M-4 DEC-498 says "by inference"; M-5 annex A; M-6 the standing line names no scope; M-7 Q1 A puts the kit change behind a setting; M-8 section 2 item 13 and Q16; M-9 risk 6 and the trade-offs of Q2, Q3 and Q12; M-10 section 1 and the M3 marks; L-1 to L-3 references; L-4 `signers()`; L-5 section 0 points to section 6; L-6 Q5 B; L-7 Q10 B; L-8 risk 1; L-9 the actor condition; L-10 Q17; L-11 shorter sentences, "approver of the act"; L-12 section 3 item 1.

## Annex A. The T-MERGE01-16 questions as put to Stephen (PRG-3445 preparation, 2026-12-12)

- Q1. Turn off "Allow GitHub Actions to create and approve pull requests" (plan item 6). A (recommended): off at organization level, and off at cyberos level if the repository has its own value. B: off for cyberos only. C: keep it on; this goes against plan item 6.
- Q2. Each environment with no policy (copilot, Preview, Production), decided per environment after the read shows its secret names. A (recommended): remove its secrets and keep the environment. B: give it a custom branch policy for `impl/first-wave` only. C: delete the environment.
- Q3. Tag bypass teams. A (recommended): if `cyberskill-agent` is in either team, remove it from that team; if it is in neither, a read-back only. B: keep it.
- Q4. The App of `COMMIT_IDENTITY_APP_KEY`. A (recommended): if the installation shows more than Members: read, reduce it to Members: read; if not, a read-back only. B: keep the wider permissions.
- Q5. Cloud identity trusts (OIDC). A (recommended): delete or narrow each trust that can accept a cyberos token. B: keep it.
- Q6. Ruleset 27135947 and a private cyberos. A (recommended): accept it as a residual risk; cyberos stays public, and the next revision names it. B: exclude cyberos from 27135947 now. C: add `cyberskill-agent` as a bypass actor of 27135947 (not recommended).
