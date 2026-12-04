---
id: BASELINE-SDD-001
version: 0.9
status: accepted with the merged text (DEC-383, subject sha256 8e47644904d9cff91ea5db5b6f890f07bd598bd1f108cd2e46fcc6649b0ff9ef); the readable list of the v0.9 deltas
derives_from: v0.8 accepted subject sha256 381a2830ed596611edeeae064f26abf56670cf2a1ad122e2429963607189d62d (docs/product/baseline-v0.8.md, DEC-380)
revision_scope: DEC-381 and DEC-382 - working through CyberOS: the agent account, the approval inbox and the runner contract in the core; LUMI a module on top
open_item: spec-debt-DEC-382 (owner analyst for the draft, Stephen for acceptance); questions batch 9 answered by DEC-382
owner: Stephen Cheng
prepared: 2026-12-04 (Claude, analyst)
merged_text: docs/product/baseline-v0.9.md (accepted, DEC-383)
---

# CyberOS Product Baseline v0.9 - working through CyberOS (draft)

**What this is.** v0.9 = accepted v0.8 plus the additive deltas below, the same pattern as v0.3 to v0.8. No sentence of v0.8 is removed; where v0.9 departs from one, a qualifying clause appended to it says so (section 3 below). The merged full text is `docs/product/baseline-v0.9.md`, with the byte count and SHA-256 of its subject in its header, and Stephen accepts it by a statement naming that SHA-256 and confirming the items marked P. Accepting v0.9 is not Gate 1 and authorizes no implementation, provisioning, spending, release, push or deployment. The runner's host is a separate spending approval.

**Source labels.** **H** recorded decision (a DEC row). **P** proposal or reading of this draft, which Stephen confirms or changes at acceptance. "v0.9 proposal N" means proposal N of the new §6 subsection (section 4 below).

## 1. Why a revision is needed

- **H - DEC-381 (2026-12-04):** Stephen's work moves from running an agent tool on his own machine to CyberOS, with agents running around the clock on a hosted runner. The runner acts under the cyberskill-agent account, with least privilege and never GOD ("ghi handoff-7": "write it into handoff 7"). Every point where an agent stops today becomes an approval request that only Stephen's own identity can grant, and each grant is recorded. The agent account, the approval inbox, the CLI and MCP surface and the runner belong to the CyberOS core, not to a module; LUMI is a module on top that approves nothing ("thêm vào handoff-7": "add it to handoff 7"). It is foundation work, as DEC-377: not after 1.0.
- **H - DEC-382 (2026-12-04):** questions batch 9 answered "as recommended" (W1, A1, A2, I1 to I3, R1, R2, L1, all A).

v0.8 says nothing of an agent account, an approval inbox or a runner, and several of its sentences need a clause: D-068 says the CLI and MCP act only with a person's paired credential; D-001, §1, §8 and AC-01 say coding and testing stay outside and results are not taken in; §3 and the key-source subsection say AI has no permission or authority; D-050 says no runner service is hosted by CyberOS or CyberSkill; D-061 says the application gives EVOLVE no answer or approval; D-046 and the module-core subsection say nothing in the baseline decides LUMI; the non-goal on hosting keeps every host other than the customer's Supabase Cloud and Vercel projects out of 1.0. REQ-HND-01's "no MCP server is required" stays true: files and a prompt still suffice.

## 2. New decisions (§2 of the baseline)

| ID | Decision | Consequence |
|---|---|---|
| D-075 | **The agent account (H, DEC-382: A1 A, A2 A)**: an agent that works through CyberOS acts under an agent account: a service identity of the installation that S registers with an answerable person (the person who answers for what it does). S, or a project's designated approver for that project, gives it rights per project, as few as its work needs. Every act it makes is recorded under it, so the record shows which acts an agent made. It never approves anything a person must approve (D-004), and it never grants an approval request (D-076). In CyberSkill's own installation it is the cyberskill-agent account (DEC-342 answer 3). Stephen's standing choice is that this account never holds GOD in CyberSkill's own installation or in this repository; the product keeps D-065, so a customer's S may still grant GOD to their own agent, with the risks stated (R-54) | Distinct from a paired credential (D-068), whose acts are recorded as the person's. It is not a person: it does not count among the people on a project for D-045 and needs no admission (D-015). Agents in this repository still never invoke, assume or anticipate a GOD override |
| D-076 | **The approval inbox (H, DEC-382: I1 A, I2 A, I3 A)**: the core keeps an approval inbox that lists every pending request: every point where an agent stops and a person must act. What granting does: it opens the act the person would make anyway (a gate verdict, an acceptance, a GOD act with its statement of the risks), made in their signed-in browser session and recorded as today. New kinds of request: those with no act of their own today get a grant record naming the request, the person and the time. They are spending, a database push (staging included), a tag or a release, a change to approved text or the constitution, a choice the approved text does not settle, and an action a rule refused. Who grants: whoever the rule for the act names, such as the designated approver for a gate, S for spending and the module switch, and the approver a GOD act needs for that act. In CyberSkill's own installation that is Stephen for every kind. The agent account never grants, its own requests included. No approval is a tool, as D-068 says. How this repository records a grant: for work here, the analyst session quotes the grant, with its record id, in the decision row, as it quotes Stephen's words from a session today; no other writer of decision rows is added | A gate verdict keeps one form, the gate's own. The inbox is a list and a way in, not a second way to approve. It is called the approval inbox to keep it apart from EVOLVE's finding inbox (§6) |
| D-077 | **The runner contract (H, DEC-382: R1 A, R2 A)**: the core declares a runner contract. A runner takes work from CyberOS through the CLI and MCP (D-068), under the agent account (D-075); works in its own worktree; pushes branches only; writes its results back; runs one heavy run at a time; and stops at its stop switch in CyberOS before its next push, merge or record write. It holds only its own tokens and its own AI key, never a production database credential and never a right to change rulesets, so a database push is always an approval request a person carries out (v0.9 proposal 7: no database credential that can push, staging included). Spending caps per day and per month in CyberOS pause it when reached, until a grant. A runner runs on a host the organization runs: a cloud machine, an office machine, or its code host's CI. CyberSkill runs only its own runner, on a host Stephen approves as spending | No runner service is hosted for customers by CyberOS or CyberSkill (D-050 clause). What a runner writes back is reported progress and submitted evidence for a person's assessment; it never accepts or approves anything (D-075, D-076). The application itself still starts nothing and runs no test. The rules for the runner's AI key are v0.9 proposal 8 |

## 3. Qualifying clauses appended to v0.8 sentences

Each clause is appended in the merged text to the end of the named row cell or sentence, or, where the key names a phrase, right after that phrase; nothing is removed.

| Where | Clause appended |
|---|---|
| D-068, "The CLI and both MCP forms act with a paired credential per person and device." | Under v0.9 the CLI and MCP also act with an agent account's credential (D-075); its acts are recorded under that account, it never approves, and its stops go to the approval inbox (D-076). |
| D-001, consequence cell | Under v0.9 a runner on a host the organization runs pulls work from CyberOS and writes back reported progress and submitted evidence under its agent account (D-077); the application itself still starts no agent, round, test or job, and the runner accepts and approves nothing. |
| §1, "Coding, generation and test execution remain external." | Under v0.9 they may run on a runner the organization runs, which takes work from CyberOS and writes back progress and evidence for a person's assessment (D-077); the application still runs none of them. |
| §1, "bidirectional artifact/result ingestion is not included." | Under v0.9 a runner writes reported progress and submitted evidence back through the API under its agent account (D-077); general import of outside results stays out. |
| §8, the initially excluded items, "automated Git/CI result ingestion, general structured result import, ... unspecified additional CyberOS modules." | Under v0.9 a runner's reported progress and submitted evidence, written through the API under its agent account, are in (D-077); other automated result ingestion stays out. |
| §9, AC-01, criterion cell | Under v0.9 coding and testing may also run on a runner the organization runs; its results are submitted evidence that a person reviews and accepts (D-077). |
| §3, "AI has no admission, permission, approval or acceptance authority." | Under v0.9 an agent account holds the per-project rights S or a designated approver gave it, and never admits, approves or accepts (D-075). |
| §6 key-source subsection, "Context selection (D-021). AI has no authority (D-004)." | Under v0.9 an agent account holds only the per-project rights S or a designated approver gave it, and never approves (D-075). |
| D-061, "No start of a round, no answer and no approval from the application in the first release." | Under v0.9 EVOLVE's pauses and questions show in the approval inbox as links to where they are answered; the answer itself stays outside the application in the first release (v0.9 proposal 6). |
| D-020, consequence cell | Under v0.9 a runner's AI key is for a profile in this catalog, evaluated before it is enabled as any profile is (v0.9 proposal 8). |
| D-023, consequence cell | Under v0.9 the catalog and the shared budget also cover a runner's key, which is a profile of the catalog (v0.9 proposal 8); EVOLVE's agents stay outside it. |
| D-004, consequence cell | Under v0.9 an agent working through CyberOS acts under its own agent account (D-075), with the rights S or a designated approver gave it; it never approves, and its stops go to a person through the approval inbox (D-076). |
| D-046, "BRAIN, OBSERVER and LUMI are working names of a recorded direction (DEC-330) and nothing in this baseline decides them." | Under v0.9 one thing is decided about LUMI: when it comes, it is a module on top of the core's agent account, approval inbox, CLI, MCP and runner (D-075 to D-077); it is the conversational front that takes work, summarizes the modules' state, hands work to the runner and brings approval requests up, and it approves nothing. Nothing else about LUMI is decided, and no work on it is authorized. |
| §6 module-core subsection, "stream and the read operations is decided with that module's baseline." | Under v0.9 LUMI's place on top of the core is decided (D-046 clause); everything else about it stays open. |
| D-050, consequence cell | Under v0.9 the core's runner contract (D-077) adds runners that an organization runs on its own host; CyberSkill runs only its own, so no runner service is hosted for customers. |
| §6 non-goals of 1.0, the "Hosting other than the customer's own Supabase Cloud and Vercel projects" item | Under v0.9 a runner host the organization runs (D-077) is not hosting of CyberOS: the installation stays on the customer's Supabase Cloud and Vercel projects. |
| §3 GOD subsection, v0.7 proposal 6, "until constitution v0.11 is adopted, no agent session holds it." | Under v0.9 Stephen's standing choice is that the agent account never holds GOD here (D-075). |

## 4. New subsection at the end of §6: Working through CyberOS - v0.9 (D-075 to D-077)

**What changes.** Before v0.9 an agent worked from a person's own machine, and its stops reached the person only in that session. From v0.9 agents can work through CyberOS under an agent account, a runner can keep working around the clock on a host the organization runs, and every stop reaches the person who must act through one approval inbox. Approvals themselves do not change: each is still the person's own act in their browser session.

**Proposals (P, Stephen to confirm at acceptance).**

1. **What a request holds.** The kind, what the agent wants to do and why, the exact subject (a commit, a file and its digest, an amount), what happens if it is granted and if it is declined, and the agent account that asks. A request stays until it is granted, declined or withdrawn by the agent; a decline is recorded as a grant is.
2. **Grant records are append-only.** A grant or a decline is never changed or deleted; a correction is a new record citing the one it corrects, as the GOD record's entries are (D-066).
3. **Telling the person.** A new request shows in the inbox at once, and the email notices of D-040 carry a content-free line when they are on.
4. **The runner's state.** CyberOS shows each runner's state (working, paused at a cap, stopped, not heard from), its current work and its spending against the caps; a runner not heard from for 15 minutes is shown as such.
5. **Who sets the caps.** S sets the runner's daily and monthly caps; no run starts without both set.
6. **EVOLVE's pauses and questions.** They show in the approval inbox as requests that link to where the answer is given; the answer stays where D-057 says and, in the first release, outside the application (D-061). Raising an EVOLVE ceiling stays the repository owner's change to the rules file (D-055), not an inbox grant by S.
7. **No database credential that can push.** A reading of R2 A: the runner holds no database credential that can push, staging included, so every database push, staging's too, is a request a person carries out (D-076).
8. **The runner's AI key.** It must be for a profile in S's approved catalog (D-020), its record on outside services is that profile's entry in the catalog (D-022), and its spending counts against the runner's own caps and against the organization's shared AI budget (D-023). S evaluates a runner profile before enabling it, as any profile (D-020). Reaching the shared budget pauses the runner as its own caps do, and pauses the application's discovery AI as D-023 already says; S sets the runner's caps so that discovery keeps room.

**Does not change.** The two gates and who gives each verdict; the GOD record and D-065 for customers' S; v0.8's access channels and paired credentials; EVOLVE's own loop on the code host's CI (D-050), which keeps working without a runner; the kit-only path, in which files and a prompt suffice.

## 5. New criteria (§9): working through CyberOS - v0.9 (proposed, P)

| ID | Criterion | Source |
|---|---|---|
| AC-AGT-01 | S registers an agent account with an answerable person and gives it rights on one project; its acts there are recorded under it; it is refused on another project; it is refused when it tries to give a gate verdict, an acceptance, a GOD act's approval or a grant of any request, its own included. | D-075, D-076 |
| AC-INB-01 | An agent account raises a request of each new kind; each shows in the inbox of the person the rule names and in no one else's; granting a gate request opens the gate's own verdict screen, and the verdict is recorded as the gate records it, with no second verdict record; granting a spending request writes one grant record naming the request, the person and the time; declining writes one decline record; neither can be changed or deleted. | D-076, v0.9 proposals 1 and 2 |
| AC-RUN-01 | A runner under an agent account takes one piece of work, works in its own worktree, pushes a branch and writes its result back as reported progress and submitted evidence; a second heavy piece waits; the stop switch set during the run stops it before its next push; at the daily cap it pauses until S grants more; it holds no database credential that can push, and a database push it needs, staging's included, becomes a request; a key for a profile outside S's catalog is refused. | D-077, v0.9 proposals 4, 5, 7 and 8 |

## 6. New risks (§11)

| ID | Risk | Mitigation | Residual |
|---|---|---|---|
| R-62 | The runner's host is taken over, and its tokens and AI key with it | Least privilege; branches only; no database credential that can push (v0.9 proposal 7); no ruleset right; the stop switch and the caps; tokens revocable at once | What the agent account's rights allow until the tokens are revoked |
| R-63 | A person grants requests without reading them, because there are many | Each request states its subject and both outcomes; gate requests open the gate's own screen with its conditions | Accepted by the person who grants |
| R-64 | A runner spends more than intended between checks | Daily and monthly caps that pause it; spending shown against the caps | Up to the daily cap |

## 7. What acceptance of v0.9 leads to

Revision v0.27 carries v0.8 and v0.9 together: specification, plan, ADRs for entitlement, for the access channels and for the agent account, the approval inbox and the runner, and tasks, with the agent account and the approval inbox built first beside the CLI and MCP. The runner's host is a separate spending approval. Gate 1 on v0.27 is a separate act.
