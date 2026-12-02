---
id: BASELINE-SDD-001
version: 0.7
status: draft - the readable list of the v0.7 deltas; the merged full text is docs/product/baseline-v0.7.md; not accepted
derives_from: v0.6 accepted subject sha256 422033b3491710fbf618f19f18f8d2037c27861cd74db91a99d0bac7ec7e553d (docs/product/baseline-v0.6.md, DEC-341)
revision_scope: DEC-350 - GOD becomes a role with authority over every rule, held by the organization owner and granted by them to a person or, on their own responsibility, an agent; the risks are stated before each act and responsibility rests with the approver and the holder; DEC-352 - the record of GOD acts is append-only, for GOD too
open_item: god-unrestricted (DEC-350; owner analyst for the draft, Stephen for acceptance); inputs U-59 and U-60 answered A and A (DEC-357)
owner: Stephen Cheng
prepared: 2026-12-03 (Claude, analyst)
merged_text: docs/product/baseline-v0.7.md (not accepted)
---

# CyberOS Product Baseline v0.7 - GOD over every rule (draft)

**What this is.** v0.7 = accepted v0.6 plus the additive deltas below, the same pattern as v0.3 to v0.6. No sentence of v0.6 is removed; where v0.7 departs from one, a qualifying clause appended to it says so (§3 below). The merged full text is `docs/product/baseline-v0.7.md`, with the byte count and SHA-256 of its subject in its header, and Stephen accepts it by a statement naming that SHA-256. Accepting v0.7 is not Gate 1, not adoption of constitution v0.11, and authorizes no implementation, provisioning, spending, release, push or deployment. Until constitution v0.11 is adopted and revision v0.26 passes Gate 1, the adopted constitution governs this repository: no agent holds GOD (C-05a), and a GOD override bypasses only what C-32 lists.

**Source labels.** **H** recorded decision (a DEC row). **P** proposal of this draft, which Stephen confirms or changes at acceptance.

## 1. Why a revision is needed

- **H - DEC-350 (2026-12-02):** GOD becomes a role with authority over every rule, in the product and in this repository. The organization owner holds it and grants it to whomever they choose, a person or, on their own responsibility, an agent. Before each act that a rule would otherwise forbid, the risks are stated to the person who approves it, and responsibility for the act rests with that person and the holder of the role. The role itself carries no restriction. Stephen's words: "toàn quyền đồng nghĩa với việc cảnh báo những rủi ro trước khi approve, trách nhiệm thuộc về người approve và người giữ quyền đó chứ không cần có hạn chế cho quyền GOD" ("full authority means warning of the risks before approval; responsibility belongs to the approver and the holder, with no restriction on GOD") and "quyền này gần như chỉ đặc thù cho chủ doanh nghiệp (hoặc họ muốn gán cho ai họ tự chịu trách nhiệm)" ("this role belongs to the business owner, or to whoever they grant it to on their own responsibility"). It is a disclosed role of the product, not a hidden one. Claude had recommended limits on an agent holding it (irreversible acts waiting for the owner, no role while reading outside text, because of prompt injection); Stephen declined them.
- **H - DEC-352 (2026-12-02):** the record of GOD acts is append-only, for GOD too: a GOD act may change or delete anything else, data included, but never rewrites or deletes an entry of that record (option A). Each entry names the act, the approver, the holder, the time, the subject and the risks stated before approval. Declined: B (deletion leaving a mark "deleted by X at T" without the content) and C (deletion after a risk warning).

v0.6 states the opposite in several places: D-026 lists the rules GOD may bypass and excludes the integrity rules; §3 says the role is never held by an AI, agent or service identity and that only S grants it; D-004 says AI has no authority; the non-goals of 1.0 keep the GOD integrity limits; and the module-core subsection says GOD overrides nothing of EVOLVE. Each of these gets a qualifying clause.

## 2. New decisions (§2 of the baseline)

| ID | Decision | Consequence |
|---|---|---|
| D-065 | **GOD over every rule (H, DEC-350)**: the organization owner (S) holds GOD for as long as they are S and grants it to whomever they choose: a person, or, on S's own responsibility, an agent or service identity. A GOD act may set aside any rule of the product and of this repository (DEC-350): D-026's process rules, the rules D-026 excluded as integrity rules (D-004, the decision record's actor, time, verdict and immutable subject, a missing approval never reconstructed as fact, byte-exact custody), EVOLVE's rules and guardrails, and the data itself, which it may change or delete. It cannot set aside D-066, nor DEC-350's own terms as U-60 A states them: only S grants and revokes the role, and no GOD act skips the statement of the risks (H, DEC-357). Before each act that a rule would otherwise forbid, the risks are stated to the person who approves it (proposal 2), that person approves the act explicitly, and responsibility for it rests with that person and the holder. The role carries no restriction: no list of excluded rules, no wait for anyone other than the act's approver, no second approval. It is disclosed: the product's role list names every holder and says which are agents, and each act is shown where the rule it set aside would have shown its evidence (D-026, AC-16) | Replaces D-026's limits and §3's rule that only humans hold the role. Anyone S grants it to can do anything the product or the repository can do, other than D-066; what protects the organization is the statement of the risks, the record and S's revocation, not a limit on the role (R-54, R-55). In a self-hosted installation the installation's S holds and grants it (§3, v0.3 paragraph). Other repositories the kit governs outside an installation are not changed by v0.7 |
| D-066 | **The GOD record is append-only, for GOD too (H, DEC-352, option A)**: every GOD act, every grant and every revocation adds one entry to the GOD record. An entry names the act, the rule set aside, the approver, the holder (and, for an agent, the person who granted it the role), the time, the exact subject by digest, the risks stated before approval and, for a change or a deletion, the digest of what was there before (proposal 3). No act, a GOD act included, rewrites or deletes an entry; an attempt is refused, naming the rule. A correction is a new entry that cites the one it corrects | The record proves who answered for each act even when the act deleted what it acted on. Deletion of an entry with a mark (B) or after a warning (C) was declined. Someone with direct access to the database, outside the application, can still alter the stored rows; proposal 4 makes that detectable (R-56) |

## 3. Qualifying clauses appended to v0.6 sentences

Each clause is appended to the end of the named sentence or row cell in the merged text; nothing is removed.

| Where | Clause appended |
|---|---|
| D-004, consequence cell | Under v0.7 one exception: an agent or service identity that S has granted GOD holds that role's authority, on S's responsibility (D-065); any other AI, agent or service identity still has none. |
| D-026, consequence cell | Under v0.7 D-065 replaces this row's limits: no rule is excluded, the role may be granted to an agent or service identity, and S holds it while S; "visible decisions, never silent" and "revocable without rewriting history" stand, now held by the GOD record (D-066). |
| §3, the GOD paragraph | Under v0.7 (D-065, D-066) the limits of this paragraph are lifted: S holds GOD while S and grants it to a person or, on S's responsibility, an agent or service identity; a GOD act may set aside any rule, an integrity rule included, and may change or delete data, once the risks are stated to the person who approves it; the only rule it cannot set aside is that the GOD record is append-only. Membership stays necessary for a holder to read a project's content only until a GOD act sets that aside, which the record then shows. |
| §3, the self-hosted paragraph | Under v0.7 the installation's S holds GOD and grants it as D-065 says, to whomever that S chooses, a CyberSkill person included; no CyberSkill person holds it there unless that S grants it. |
| §3 first-day subsection, "The GOD integrity limits (D-026)." | Under v0.7 there are none beyond the append-only GOD record (D-065, D-066). |
| §6 self-hosted subsection, "No AI or service identity is ever S or GOD (§3)." | Under v0.7 an AI or service identity may hold GOD when S grants it (D-065); none is ever S. |
| §6 non-goals of 1.0, the "GOD integrity limits" item | Under v0.7 the GOD integrity limits are lifted (D-065), save the append-only GOD record (D-066); the rest of this non-goal stands. |
| D-027, decision cell, "holds no role in it (DEC-157 A)" | Under v0.7 the installation's S may grant GOD to a CyberSkill person (D-065), who then holds that role there and no other. |
| §4 team-size subsection, "the GOD role and its limits (D-026)," | (under v0.7, D-065 and D-066 replace those limits) |
| §6 self-hosted subsection, the first "Does not change" paragraph | Under v0.7 a GOD act may set aside an integrity rule in an installation as anywhere else (D-065), save the append-only GOD record (D-066). |
| §6 key-source subsection, "AI has no authority (D-004)." | Under v0.7 save an agent or service identity holding GOD (D-065). |
| §6 module-core subsection, the event stream's "an event is never changed or removed." | Under v0.7 a GOD act may change or remove one (D-065), and the GOD record keeps the act (D-066). |
| §6 module-core subsection, "GOD overrides nothing of EVOLVE." | Under v0.7 the role and its list change (D-065), and a GOD act may set aside EVOLVE's rules and guardrails too (D-065), with the risks stated first and the act in the GOD record; switching a module on or off stays S's act, not a GOD act. |

## 4. New subsection at the end of §3: GOD over every rule - v0.7 (D-065, D-066)

**What changes.** Before v0.7 GOD was a human role that bypassed a listed set of process rules and nothing else. From v0.7 it is the owner's role over everything the product and a governed repository do, granted by the owner to people or agents, with no limit on what it can do except that its own record cannot be rewritten. What replaces the limit is a statement of the risks before each act, a named person who approves it and answers for it, and a record that keeps both.

**Proposals (P, Stephen to confirm at acceptance).**

1. **Grants and revocations.** S grants and revokes GOD; each is one entry in the GOD record and takes effect at the holder's next request (as membership changes do, §3). A grant is the whole role: there is no narrower grant. A grant to an agent carries the standing statement of U-59 A, which S approves with it. S's own holding ends only when S changes (owner handover, SDD-OWNER-01). A holder who is not S cannot grant or revoke the role, S's included (U-60 A, DEC-357).
2. **The statement of the risks.** Before a GOD act runs, the person who approves it sees, in plain words: the rule set aside, what will change, whether it can be undone and how, who and what it affects, and what the GOD record will keep. The approval is an explicit action naming that statement (its digest is in the entry). Without it nothing changes. Who approves: when a person holds GOD and acts, that person; when an agent holds GOD and acts in a session a person directs, that person; when an agent acts where no person directs the session (a scheduled job), S, when granting it the role, approved a standing statement of the risks of its acting unattended; each such act's entry cites that statement and names S as approver, and the act does not wait (U-59 A, DEC-357).
3. **What was there before.** For a change or a deletion the entry keeps the digest of what was there before and, when the act deletes it, says that the content itself is gone. It does not keep a copy: keeping one would defeat a deletion the owner chose to make.
4. **Detecting a rewrite outside the application.** Each entry carries the digest of the entry before it, so that a row changed or removed by direct database access breaks the chain; the status check and an export both verify the chain and name the first entry that does not match.
5. **Who reads the record.** S and every holder read the whole GOD record; a project's members read the entries whose subject is in that project, wherever the set-aside rule's evidence would have shown.
6. **In this repository.** The decision log is the GOD record of this repository: a GOD act is a decision row carrying the `override:` tokens and the risks stated, and the log is already append-only (no row edited or deleted, AGENTS.md); D-066 makes that binding on GOD too, and DEC-178's correction of a row before its branch's first merge does not apply to a GOD act's row: a mistake in one is corrected by a new row. A rewrite of the log's history is refused by the working branch's protection against force-pushes. An agent session holds GOD only after a decision row in Stephen's words grants it to a named agent identity (the agent account of DEC-342 answer 3); until constitution v0.11 is adopted, no agent session holds it.

**Does not change.** S's other powers (D-014, D-019, U-04). The two gates and every other rule while no GOD act sets it aside: a person or agent without GOD meets the rules as today, and an AI suggestion is still only an editable proposal (D-004). An act shown wherever the bypassed evidence would have appeared (D-026, AC-16). One organization per installation (§6).

## 4a. Inputs answered before acceptance (§10)

| ID | Question | Options | Recommendation |
|---|---|---|---|
| U-59 | An agent holding GOD acts in a job no person directs (a scheduled job). DEC-350 asks that the risks be stated to the person who approves before each act; Stephen declined making such acts wait for the owner. Who approves? | **A** At the grant, S approves a standing statement of the risks of the agent acting unattended; each unattended act's entry cites it and S is its approver of record. **B** An unattended GOD act waits until a person (S or the granter) approves it. **C** No GOD act runs in an unattended job; the agent holds the role only in sessions a person directs. | A: it keeps DEC-350's "risks stated before approval" without the wait Stephen declined. **Answered A** (DEC-357) |
| U-60 | Can a GOD holder who is not S grant or revoke the role (S's own included), or skip the statement of the risks, by a GOD act? | **A** No: S alone grants and revokes, and no GOD act skips the statement; these terms of DEC-350 join D-066 as what GOD cannot set aside. **B** A holder may grant or revoke by a GOD act, recorded and shown to S; S's own holding and the statement stay outside GOD's reach. **C** Every rule, these included, as D-065's wording reads. | A: DEC-350 rests responsibility on the owner who grants; a holder granting onward, agent to agent, breaks that chain. **Answered A** (DEC-357) |

## 5. New criteria (§9): GOD criteria - v0.7 (proposed, P)

| ID | Criterion | Source |
|---|---|---|
| AC-GOD-01 | A synthetic S grants GOD to a synthetic person and to a synthetic service identity. The role list names both and marks the service identity as an agent; each grant is one GOD record entry. S revokes one; at its next request the identity acts without the role, and the revocation is one more entry. | D-065, proposal 1 |
| AC-GOD-02 | A holder starts three acts a rule forbids: accepting a delivery with a required criterion unsatisfied, deleting a decision of a closed package, and deleting a project's attachment. Before each runs, the statement names the rule, the change, whether it can be undone and what the record keeps; cancelled, nothing changes and no entry is added; approved, the act runs, one entry holds every field of D-066 with the statement's digest and the digest of what was there before, and the set-aside is shown where its evidence would have appeared. | D-065, D-066, proposals 2, 3 |
| AC-GOD-03 | Changing or deleting a GOD record entry through the application is refused, naming the rule, for S, for a GOD holder and for an agent holding GOD; the entry reads back unchanged and a new entry can still be added. A row altered by direct database access in a fixture breaks the chain at that entry, and the check names it. A project member reads the entries whose subject is in their project and no other; S and a holder read every entry. | D-066, proposals 4, 5 |
| AC-GOD-04 | A service identity holding GOD acts once in a session a synthetic person directs and once in a scheduled job with no person: the first entry names that person as approver; the second cites the standing statement S approved at the grant and names S as approver, and runs without waiting; without such a statement on the grant, the unattended act is refused, naming the rule; both name the holder and the granter. | D-065, proposal 2, U-59 A |
| AC-GOD-05 | A person and a service identity without GOD each get the rule's refusal, naming the rule, for the acts of AC-GOD-02; an AI suggestion applied by a member without GOD changes only a draft. | D-004, D-065 |

## 6. New risks (§11)

| ID | Risk | Mitigation | Residual |
|---|---|---|---|
| R-54 | An agent holding GOD reads hostile outside text (an issue, a web page, a dependency's notes) and is led to act with the role, with no wait and no second person (prompt injection) | The statement of the risks and the GOD record for every act; S revokes at once; S decides whom to grant it to and answers for it (DEC-350). Not adopted as rules, by Stephen's choice: irreversible acts waiting for the owner, and no role while reading outside text | Accepted by S when S grants the role to an agent |
| R-55 | A GOD act deletes data, a decision or an accepted record that cannot be recovered | The statement says that it cannot be undone; the entry keeps the digest of what was there; recovery (§8, continuity and recovery) restores from a backup only where a backup still holds it | Accepted by the approver of each act |
| R-56 | The GOD record is altered by direct access to the database, outside the application | The chained digests make an altered or missing entry visible to the status check and the export (proposal 4); database access stays with the operator of the installation | Detected, not prevented |

## 7. What acceptance of v0.7 leads to

Revision v0.26 then carries, beside DEC-342's first group (the module core, the kit's off setting, the name): constitution v0.11 with C-05a, C-08 and C-32 restated for D-065 and D-066 and the other clauses that name GOD's limits (C-07, C-14, C-17, C-30 as excluded by C-32 today), and the specification, plan and tasks for the GOD record and the statement of the risks. Gate 1 on that package is a separate act.
