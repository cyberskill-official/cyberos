---
id: REV-SDD-037
title: Revision v0.37 - change manifest (texts that do not agree with the code, and Stephen's answers DEC-548)
date: 2026-12-23
status: candidate 1. Package commit named in section 9 after this commit; it is the subject for Gate 1 after an independent review to 0 high, 0 medium and 0 low. Stephen answered Q1 to Q5 and the resend question (DEC-548). The texts of revision v0.36 (spec v0.45, plan v0.50, tasks v0.50; DEC-547) govern until a Gate 1 verdict names this revision. The branch merged impl/first-wave at e689710a3 (pull request #726 merged).
derives_from: PRG-4255 (key-action-term, branch impl/lows-n1-2026-12-17); PRG-4260 (ui04-blocked-revision, branch impl/v036-build-2026-12-23); REC-AUDIT-006 DB2-11 (sdd/plan/ops/audit-2026-12-06-state-machines.md:358); owner01-review-lows R1#3 (PRG-1969); pr364-review-lows N8 (PRG-3346); governed-paths-gitmodules (lows batch D1, commits dbac72aa4 and 5d738072b); the open items team12-latest-version (PRG-2540), adr013-holder-id-migration (PRG-3841) and agt01-inbox-setaside (PRG-3162); lows batch D2 (branch impl/lows-d2-2026-12-23): the review of migration 0221 (settle), answer 3 and low L-2, and the design replay-args-hash; DEC-548 (Stephen's answers of 2026-12-23, 11:52 and 11:53 +07)
owner: Stephen Cheng (Gate 1); Claude (analyst, draft)
branch: analyst/revision-v037-2026-12-23
---

# Revision v0.37 - texts that do not agree with the code, and Stephen's answers DEC-548

## 0. Id, versions and what governs until Gate 1

Id REV-SDD-037. Proposed versions: spec v0.46, plan v0.51, tasks v0.51. Proposed scope for the Gate 1 verdict: SDD-KEY-01, SDD-UI-01, SDD-PILOT-01 (the Revision screen), SDD-GOD-02, SDD-OWNER-01, SDD-TEAM-01 and SDD-PLAN-02 (only the parts that section 2 names). Until a Gate 1 verdict names this revision, the texts of revision v0.36 govern, and no build work of this revision starts.

The PRG and DEC numbers of this revision are provisional: batches D1 and D2 and the v0.36 build hold rows that are not merged yet, and the branch that merges second takes the next free numbers.

What depends on work that is not merged. Each "Old" text in section 2 is quoted from the approved texts at e689710a3, not from code on other branches. Three items describe code that is only on other branches: R2 states 1 and 2 (the Revision screen of the v0.36 build, branch impl/v036-build-2026-12-23); R7 (the settle function `settle_journal_break` of migration 0221, branch impl/lows-d2-2026-12-23); R8 (the replay-args-hash design of batch D2). Their texts are true when that work merges. If that work changes before it merges, the item is read again before Gate 1.

## 1. The items

Each item was checked again against its source and against the code of the branch named. A point that changes nothing for a user or for a rule is out (section 7).

| # | Item | Kind | Stephen's answer |
|---|---|---|---|
| R1 | Key actions without a key-encryption key (key-action-term) | Correction toward the code | No |
| R2 | The Revision row of REQ-UI-04: a blocking finding, an overridden draft, an out-of-date revision (ui04-blocked-revision, ui04-overridden-draft) | Correction toward the code (states 1 and 2); rule choice (state 3) | State 3: Q5 (a), DEC-548 |
| R3 | Waiting AI requests of a retired service identity or a revoked GOD holder (DB2-11) | Rule choice | Q1 (b), DEC-548 (not the recommended option) |
| R4 | One lock order for the owner's acts (owner01 R1#3) | Correction of the text, and a rule choice for the code | Q2 (a), DEC-548 |
| R5 | Which run awaits a proof in full separation (team12-latest-version) | Correction toward the code | No |
| R6 | The migration number of `holder_id` in ADR-013 (adr013-holder-id-migration) | Correction | No |
| R7 | What a settle of the decision journal stops checking, and who may settle (D2, 0221) | Rule choice | Q3 (a) and Q4 (a), DEC-548 |
| R8 | A request id used again with other inputs (replay-args-hash) | The text is silent; Stephen chose the words of the screen | Resend question, DEC-548 |

## 2. The change

### R1. Key actions without a key-encryption key

Problem. REQ-KEY-07 and ADR-010 point 2 say that without a configured key-encryption key "every key action" answers `key_unavailable`. The code does not do this for two acts of S: allowing and withdrawing member keys (`setMemberKeys` calls `set_member_keys` with no check of the key-encryption key; `app/tests/api/keys_authority.test.ts:104-106` expects 200). These two acts hold no key material. A withdrawal removes the members' keys, so it is a safety act that must stay possible when the key-encryption key is lost.

Options.
- (a) The text follows the code. Benefit: S can always stop members' own keys, also when the key-encryption key is missing or lost. No code change. Harm: none found; the two acts read and write no key material.
- (b) The code follows the text. Benefit: one simple sentence. Harm: S cannot withdraw members' keys while the key-encryption key is missing, which is the time when S most needs to stop their use.

Recommendation: (a). One correct answer, because (b) blocks a safety act.

Text:
- spec.md:755. Old: "Without a configured key-encryption key the application serves as before and every key action and key-using request answers `key_unavailable` (ADR-010 point 2)." New: "Without a configured key-encryption key the application serves as before, and every key action and key-using request answers `key_unavailable` (ADR-010 point 2), except that S can allow and withdraw member keys: these acts hold no key material, and a withdrawal removes the members' keys as REQ-KEY-10 records (revision v0.37)." Source: PRG-4255; app/src/domain/keys.ts; app/tests/api/keys_authority.test.ts:104-106.
- ADR-010-provider-keys.md:26. Old: "and every key action and every request that would use a key answers `key_unavailable`," New: "and every key action and every request that would use a key answers `key_unavailable`, except S's allowing and withdrawal of member keys, which hold no key material (revision v0.37)," Source: PRG-4255; app/src/domain/keys.ts; app/tests/api/keys_authority.test.ts:104-106.

### R2. The Revision row of REQ-UI-04 (ui04-blocked-revision, ui04-overridden-draft)

Problem. The Revision row names four acts: mark ready, record the review, approve when ready, export the handoff. The v0.36 build (branch impl/v036-build-2026-12-23 at 9b1bc0ebe, `RevisionActions.tsx:95-133, 196-198`) has three states that the row does not decide. The pending items ui04-blocked-revision and ui04-overridden-draft name them.
1. Ready, with an open blocking finding. Revision v0.35 (DEC-541) made this a *your turn* item of the approver and of the members who raised the findings (REQ-J01-06). The screen makes "resolve the finding" the primary act of each of them, for the first open blocking finding that the viewer can resolve (`firstOpen`). Built; the row must say it.
2. A draft that a readiness override (C-10) makes decidable. The screen offers the same acts as on a ready revision (`decidable`). One exception: when the approver contributed to the draft and no other member reviewed it, the verdict would need two overrides (readiness and review), and a verdict names one, so `gate1_approve` refuses it and Approve is not primary (`twoOverrides`). The act on the draft stays primary (declare the contribution, write a new revision, or mark ready). The row has the approver's act only for "ready". Built; the row must say it.
3. Out of date (a newer revision is approved). `gate1_approve` refuses it (`revision_out_of_date`, 0109), and the screen offers no Approve; it says why and gives a plain link to the package page. But `mark_ready` does not refuse it, so on an out-of-date draft with no readiness blockers the screen still marks "Mark ready" as primary, and that act leads only to a refusal at Gate 1. The stage function leaves out an out-of-date revision (`app/src/ui/steps.ts:73`), so the package states the next step of the current approved revision (delivery work, for example). A mark on "write a new revision" on this screen would then disagree with the package. The texts do not decide this state: REQ-UI-03 (3) asks for exactly one primary act "when the viewer may act there in that state", and today the viewer may mark the revision ready. So this is Q5.

Recommendation: states 1 and 2 are corrections with one answer. State 3 is Q5; the recommended answer (a) makes the revision closed for acts that move it forward, so REQ-UI-03 (3) then asks for no primary act there, and the screen, the queue and the package state one next step (DEC-248 clause 2).

Answer (DEC-548, header "Ban loi thoi"): Q5 (a), the recommended option.

Text:
- spec.md:335. Old: "| Revision (`…/revisions/[id]`) | Reading one exact revision and approving it (Gate 1) | — | Member: mark ready; reviewer, when a review is required: record the review; approver, when ready: approve; after approval: export the handoff |" New: "| Revision (`…/revisions/[id]`) | Reading one exact revision and approving it (Gate 1) | — | Member, on a draft with readiness blockers: the act that clears them (declare the contribution, else write a new revision with the missing content); member, on a draft with none: mark ready; reviewer, when a review is required: record the review; when the revision can be decided (ready, or a draft that a readiness override makes decidable) and a blocking finding is open: resolve the finding, for the approver and for the member who raised it (REQ-J01-06, REQ-J03-06); approver, when it can be decided and no blocking finding is open: approve, except on a draft that the approver contributed to with no review by another member (that verdict would need two overrides, and a verdict names one: the member's act on the draft stays primary); out of date (a newer revision is approved): none, because `mark_ready` and Gate 1 refuse it; the screen says why and links to the package page (revision v0.37, DEC-548); after approval: export the handoff |" Source: ui04-blocked-revision, ui04-overridden-draft; DEC-548 Q5.
- tasks.md, a new row after T-PILOT01-12. New: "| T-PILOT01-13 | An out-of-date revision (revision v0.37, DEC-548): `mark_ready` refuses an out-of-date revision with `revision_out_of_date`, the code that `gate1_approve` gives, read by the same function `revision_out_of_date` under the package lock; the Revision screen marks no primary act on it and keeps its link to the package page (spec REQ-UI-04) | T-PILOT01-03 | AC-50: mark ready on an out-of-date draft is refused and stores nothing; the screen marks no primary act there | QA → A | app/supabase/migrations, app/supabase/schema.snapshot.sql, app/src/app/projects, app/tests/package_revision_screens.test.ts |" Source: ui04-blocked-revision, ui04-overridden-draft; DEC-548 Q5.

### R3. Waiting AI requests of a retired service identity or a revoked GOD holder (DB2-11)

Problem. When S retires a service identity, its memberships end at once (the trigger `service_identity_retired_memberships`, a declared core writer), but its queued and handed-out AI requests stay. They cannot run: a workstation that claims one ends it. They expire after at most 10 minutes, and their budget reservation is held until then. When S ends a person's admission, `end_admission` ends that person's requests at once with `requester_not_member`. A revocation of a GOD holding (`revoke_god`) is a similar case. A service identity acts only while it holds GOD, and REQ-KEY-06 already reads `requester_not_member` for it as "no longer holds GOD"; but its waiting requests also wait for the send or for expiry. A person who stays a member keeps the requests that they made as a member, but a request that a GOD act of the revoked holding queued cannot be used after the revocation (the claim refuses an act that cannot be used), and it waits for expiry too.

Options as asked (DEC-548 Q1).
- (a) The retirement ends the retired identity's waiting requests at once; a revocation changes nothing.
- (b) Both the retirement and S's revocation of a GOD holding end the holder's waiting requests at once; `revoke_god` and `retire_service_identity` become declared core writers.
- (c) No change.

Answer (DEC-548, header "Viec AI cho"): (b), not the recommended option.

Correction of the question. The question said that (b) needs a new refusal reason. That is true only for one kind of request. A request whose requester no longer passes the check of REQ-KEY-06 (a service identity that no longer holds GOD, or an agent account whose membership ended) already has its reason, `requester_not_member`. A request of a person who stays a member, queued by a GOD act of the revoked holding, has no true reason in the closed list today, so it gets the new reason `holding_revoked`. The other harm of (b) stands: `revoke_god` names `org_admins`, so its pull request is dangerous.

Who sees the new reason, and in which words. Each person who reads the discovery conversation of that request (the project's members who can open it) sees, where the request's outcome is shown: "the GOD holding under which this request was queued was taken back, so nothing was proposed; a current holder can make the request again". A client of the API (a CLI, an MCP client or a workstation) reads the code `sdd:holding_revoked` in the request's answer. `holding_revoked` is a fact and is never set aside, as `requester_not_member` is not. No mail and no other screen changes.

What the answer changes in the approved texts. REQ-GOD-01 states the new behavior; REQ-KEY-07's list of declared refusal codes gets `holding_revoked`; ADR-014 point 4 names `revoke_god` and `retire_service_identity` among the declared core writers, so the ending works also while SDD is off; T-GOD03-11 is the build.

Text:
- spec.md:755. Old: "`not_owner`, and for a request whose requester is no longer an admitted member of its project, `requester_not_member`) are declared once" New: "`not_owner`, for a request whose requester is no longer an admitted member of its project, `requester_not_member`, and (revision v0.37) for a request that a GOD act of a revoked holding queued, `holding_revoked`) are declared once" Source: REC-AUDIT-006 DB2-11; DEC-548 Q1.
- spec.md:849. Old: "rotating a holder's credential does not end the holding (REQ-GOD-02). " New: "rotating a holder's credential does not end the holding (REQ-GOD-02). (Revision v0.37, DEC-548) A revocation by `revoke_god` and the retirement of a service identity end at once, in the same transaction, each queued or handed-out AI request of the holder, and release its reservation: a request whose requester no longer passes the check of REQ-KEY-06 ends refused `requester_not_member`, and another request that a GOD act of the revoked holding queued ends refused `holding_revoked`. The other requests of a person who stays a member do not change. Both functions are declared core writers, so this works also while SDD is off (ADR-014 point 4). `holding_revoked` is a fact and is never set aside. The discovery screen of the request names it to each person who reads that conversation, in the words "the GOD holding under which this request was queued was taken back, so nothing was proposed; a current holder can make the request again", and the API answers `sdd:holding_revoked`. " Source: REC-AUDIT-006 DB2-11; DEC-548 Q1.
- ADR-014-module-declaration-and-switch.md:22. Old: "   - *A function* (`end_admission`, the owner handover and, by revision v0.26.8, turning one's own notices off):" New: "   - *A function* (`end_admission`, the owner handover, by revision v0.26.8 turning one's own notices off, and by revision v0.37 `revoke_god` and `retire_service_identity`, which end the holder's waiting AI requests, spec REQ-GOD-01):" Source: REC-AUDIT-006 DB2-11; DEC-548 Q1.
- tasks.md, a new row after T-GOD03-10. New: "| T-GOD03-11 | Waiting AI requests at a revocation and a retirement (revision v0.37, DEC-548): one migration changes `revoke_god` and `retire_service_identity`: each sets `cyberos.core_write` to its name (both declared core writers in `modules.ts`, ADR-014 point 4) and ends, in its own transaction, each queued or handed-out inference job of the holder: refused `requester_not_member` when its requester no longer passes the check of REQ-KEY-06, else refused `holding_revoked` when a GOD act of the revoked holding queued it; each reservation released. `holding_revoked` joins the refusal reasons (the database check and `inference.ts`; never set aside), with its words on the discovery screen (spec REQ-GOD-01). The pull request is dangerous: `revoke_god` names `org_admins` | T-GOD03-10 | AC-GOD-01 (plan §6 row GOD-01): a holder revoked with a queued and a handed-out request of each kind, and an identity retired with both, also while SDD is off: each request ends with its reason and its reservation released; the other requests of a person who stays a member do not change | QA → A | app/supabase/migrations, app/supabase/schema.snapshot.sql, app/src/domain/modules.ts, app/src/domain/inference.ts, app/src/app/projects/[projectId]/discovery/[conversationId]/ContextAndRequest.tsx, app/tests/api/god_grants.test.ts, app/tests/api/service_identities.test.ts |" Source: REC-AUDIT-006 DB2-11; DEC-548 Q1.

### R4. One lock order for the owner's acts (owner01 R1#3)

Problem, part 1 (text). ADR-015 point 2 says that the GOD record's lock is always first. The code takes the owner lock (`installation_settings` in exclusive mode) before it: `hand_over_org_admin`, `move_org_admin` and an act of a handover in `approve_god_act` take the owner lock, then the GOD record's lock (schema.snapshot.sql:3288-3297, 10022-10028). `end_admission` takes the GOD record's lock, then the current owner row `for update`, then the project rows in id order, then the `users` row (:5878-5879; ADR-013, line 22). The approved text states neither the owner lock nor the owner row.

Problem, part 2 (code). Six functions that only S may call check that the actor is S with no lock: `admit_user`, `grant_god` (both overloads), `revoke_god`, `appoint_approver` and `create_project`; `approve_god_act` does the same for an act that is not a handover. So when a handover commits while one of these runs, the former S can finish one act after the handover. The window is short and needs S to act at the same moment as a handover of S's own role.

Options for part 2.
- (a) Each function that checks that its actor is S takes the current owner row `for share` right after the GOD record's lock (or first, when it takes no GOD record lock), and checks again under that lock. Benefit: an act of S and a handover never overlap; the order agrees with `end_admission`, so no deadlock. Harm: one migration that names `org_admins`, so a dangerous pull request (Stephen approves its head and pushes the migration); two acts of S at the same moment still run together (`for share`).
- (b) No code change; the text records the window as accepted. Benefit: no migration. Harm: the rare case stays: the former S's last act counts as an act of S.

Recommendation: part 1 is a correction with one answer. Part 2: (a), because the order is then one rule for every function, and the migration can ride with the next dangerous migration.

Answer (DEC-548, header "Ban giao chu"): part 2 (a), the recommended option.

Text:
- ADR-015-module-publication-stream.md:14. Old: "Lock order (revision v0.26 review, L6; restated by revision v0.26.1): a transaction takes the locks it needs in one order, the GOD record's lock first (ADR-016 points 2, 3 and 5), then the module switch's lock `module:switch` (ADR-014 points 2 and 4: shared for a write of a declared record kind, exclusive for `set_module_state`), then the stream's lock `module:events`; so the stream's lock is always the last taken." New: "Lock order (revision v0.26 review, L6; restated by revisions v0.26.1 and v0.37): a transaction takes the locks it needs in one order, each only if it needs it. First the owner lock (`installation_settings` in exclusive mode), which the owner handover, the owner move and an act of a handover take. Then the GOD record's lock (ADR-016 points 2, 3 and 5). Then the current owner row (`org_admins` where `effective_to` is null): `for update` by a function that ends or moves it, `for share` by each other function that checks that its actor is S, which checks again under that lock (revision v0.37, DEC-548). Then the rows of the subject: the project rows in id order, then the `users` rows (ADR-013, the gates' locks). Then the module switch's lock `module:switch` (ADR-014 points 2 and 4: shared for a write of a declared record kind, exclusive for `set_module_state`), then the stream's lock `module:events`; so the stream's lock is always the last taken." Source: owner01 R1#3 (PRG-1969); DEC-548 Q2.
- ADR-016-god-record.md:28. Old: "`approve_god_act(p_act, p_statement_sha256, p_actor)` takes the GOD record's lock first (point 5;" New: "`approve_god_act(p_act, p_statement_sha256, p_actor)` takes the GOD record's lock first, or second after the owner lock for an act of a handover (revision v0.37; point 5;" Source: owner01 R1#3 (PRG-1969); DEC-548 Q2.
- tasks.md, a new row after T-OWNER01-02. New: "| T-OWNER01-03 | One lock order for the owner's acts (revision v0.37, DEC-548): one migration changes `admit_user`, `grant_god` (both overloads), `revoke_god`, `appoint_approver`, `create_project` and `approve_god_act` for an act that is not a handover: each takes the current owner row (`org_admins` where `effective_to` is null) `for share` in the order of ADR-015 point 2 and checks its actor again under it. The pull request is dangerous: the migration names `org_admins` | T-OWNER01-01 | AC-64 (plan §6 row 64): a database test runs each function against a handover in a second session; the act either finishes before the handover or is refused after it | QA → A | app/supabase/migrations, app/supabase/schema.snapshot.sql, app/tests/api/owner_handover.test.ts |" Source: owner01 R1#3 (PRG-1969); DEC-548 Q2.

### R5. Which run awaits a proof in full separation (team12-latest-version)

Problem. REQ-TEAM-04 and ADR-013 point 3 say that "in every case" a run named by a delivery version awaits a proof while that version has no proof that counts. In full separation the code offers the control only on the latest version of the delivery, and only while that version has no Gate 2 decision (`proof_offered`, schema.snapshot.sql:12642-12667; migration 0141). The delivery manifest of SDD-TEAM-01 recorded this as deviation (4), and Gate 2 accepted the package with it (DEC-344). REQ-J05-08 already uses the latest undecided version for the queues.

Recommendation: the text follows the code. One correct answer: a superseded or decided version cannot get a counted proof that changes a gate.

Text:
- spec.md:809. Old: "In every case a run named by a delivery version awaits a proof while that version has no proof that counts (the proof Gate 2 would count for it), so in full separation," New: "In every case a run named by a delivery version awaits a proof while that version has no proof that counts (the proof Gate 2 would count for it); in full separation only the latest version of its delivery, while it has no Gate 2 decision, offers the control (as REQ-J05-08; revision v0.37, deviation 4 of the SDD-TEAM-01 delivery), so in full separation," Source: PRG-2540; sdd/records/gate2-team01-delivery.md:29 deviation (4).
- ADR-013-team-size-review-rules.md:24. Old: "the views offer the control only to the current evidence reviewer)." New: "the views offer the control only to the current evidence reviewer, and in `full` only on the latest version of its delivery while it has no Gate 2 decision; revision v0.37)." Source: PRG-2540; sdd/records/gate2-team01-delivery.md:29 deviation (4).

### R6. The migration number of `holder_id` in ADR-013

Problem. ADR-013 line 17 says that format v4 of the decision journal adds `holder_id` in migration 0183. The renumbering of PRG-3841 moved that migration to 0185 (`0185_holder_acts_of_owner.sql`); 0183 is now `0183_god_rule_scope.sql`.

Text:
- ADR-013-team-size-review-rules.md:17. Old: "v4 adds `holder_id`, migration 0183)" New: "v4 adds `holder_id`, migration 0185)" Source: PRG-3841; app/supabase/migrations/0185_holder_acts_of_owner.sql:22.

### R7. What a settle of the decision journal stops checking, and who may settle (D2, migration 0221)

Problem, part 1 (what is checked). Revision v0.35 (DEC-540 Q1) lets an operator settle a break of the decision journal's chain with a new anchor. The approved text says that the nightly check "verifies the chain from the newest anchor" (plan.md:99). The code does this (branch impl/lows-d2-2026-12-23: 0221_journal_settle_anchor.sql; app/src/ops/journal.ts:24-28). So after a settle, no entry before the anchor is checked again: not the entries before the break (`from_seq`), and not the entries between the break and the anchor. The function also does not ask if a break exists. The reviewer of D2 settled a clean journal with `from_seq` 0, then changed two old decisions, and the check stayed ok (scratchpad review of D2, answer 3; low L-3). This is the approved rule, so a change needs this revision.

Options for part 1.
- (a) The check still compares each entry before the anchor with its decision, and lists each difference as a warning every night. It also still verifies the chain from the genesis hash up to `from_seq`, because the break is after that entry. Benefit: a change of an old decision is always seen, also after a settle. A restore from a logical export gives no warning, because it brings back the same decisions. Harm: if the incident itself left a decision different from its entry, that warning shows every night; it names the entries, so it is known and can be read. One change in the nightly check.
- (b) The function refuses when the journal has no break, and the check keeps the chain before `from_seq`. Benefit: nobody settles a healthy journal by mistake. Harm: the database must compute the same hashes as the nightly check, which is a second copy of the hash rule that must stay equal to the first; the entries between the break and the anchor are still not compared.
- (c) Both (a) and (b). Benefit: the most protection. Harm: the costs of both.
- (d) No change; the texts state the risk. Benefit: no work. Harm: after any settle, a later change of an old decision is not seen.

Recommendation for part 1: (a). It keeps every decision under check at low cost, and it makes (b) unnecessary: a settle of a healthy journal then hides nothing.

Problem, part 2 (who may settle). The approved text grants the function to service_role (plan.md:99). The application's server also uses the service_role key. So whoever has that key can write an anchor, by the function or by a plain insert into `journal` (D2 review, low L-2). The operator is the only person the runbook names for a settle.

Options for part 2.
- (a) Only the database owner role writes an anchor, as for the restore (ADR-014 point 4): the function is not granted to service_role, and a trigger on `journal` refuses an anchor that any other role writes. Benefit: a leaked or misused application key cannot hide a break. Harm: the operator needs the database password for a settle, as for a restore; one migration.
- (b) No change: service_role, as approved. Benefit: no work. Harm: the application's key can settle a break, and so can stop the alert that would show a change of the records.

Recommendation for part 2: (a).

Answer (DEC-548, headers "Quyet dinh cu" and "Ai xac nhan"): part 1 (a) and part 2 (a), the recommended options.

Text:
- plan.md:99. Old: "Only one function writes it; that function is granted to service_role, and an operator runs it under the runbook. The nightly check verifies the chain from the newest anchor and lists every anchor." New: "Only one function writes it. Only the database owner role can run that function, and a trigger on the journal refuses an anchor that another role writes, so the application's server key cannot write an anchor; an operator runs it under the runbook with the database password, as for a restore (revision v0.37, DEC-548). The nightly check verifies the chain from the genesis hash up to the entry from which the newest anchor starts again, and from the newest anchor to the last entry, and lists every anchor. It still compares each entry before the newest anchor with its decision, and lists each difference as a warning on each run, so a change of a settled decision stays visible (revision v0.37, DEC-548)." Source: D2 review, answer 3 and low L-2; DEC-548 Q3 and Q4.
- tasks.md, a new row after T-PLAN02-09. New: "| T-PLAN02-10 | Settle rules (revision v0.37, DEC-548): one migration: `settle_journal_break` is not granted to service_role, and a trigger on `journal` refuses an anchor that a role other than the database owner writes; the nightly check (`app/src/ops/journal.ts`) verifies the chain up to the newest anchor's `from_seq`, compares each entry before the newest anchor with its decision and lists each difference as a warning; the runbook's settle step uses the database password (plan detection row) | T-PLAN02-08 | A settle and a direct anchor insert by service_role are refused; after a settle, a changed old decision gives a warning that names its entry; a restore from a logical export that an anchor settles gives no warning | S names; A verifies |" Source: D2 review, answer 3 and low L-2; DEC-548 Q3 and Q4.

### R8. A request id used again with other inputs (replay-args-hash)

Problem. REQ-UI-03 (7) says: "A retry of the same intent sends the same id, so the server gives its first answer again." No approved text says what a request gets when it uses an id again with other inputs. Today `replay` refuses the id only when the operation or the actor is different (schema.snapshot.sql:14479-14493); with the same operation and actor and other inputs, it gives the first answer and does nothing with the new inputs. A screen sends one id for each intent, so a correct screen never does this. But an API client that uses an id again by mistake gets a success for an act that was not done. Batch D2's design (replay-args-hash) refuses this with the conflict refusal that exists today.

Recommendation: one sentence, as a correction. The other reading (the first answer for other inputs) tells a person that an act was done when it was not.

Answer (DEC-548, header "Gui lai"): "Bao va yeu cau tai lai (Recommended)": the changed request is refused, the screen says that the first request was saved and asks for a reload. So the sentence also names what the screen says.

Text:
- spec.md:325. Old: "A retry of the same intent sends the same id, so the server gives its first answer again." New: "A retry of the same intent sends the same id, so the server gives its first answer again. A request that uses an id again with another operation, another actor or other inputs is refused as a conflict (`core:invariant`) and changes nothing; the screen then says that the first request was saved and asks the person to reload the page (revision v0.37, DEC-548)." Source: replay-args-hash (D2); schema.snapshot.sql:14479-14493; DEC-548 Q6.

### V. Versions and headers

Spec 0.45 to 0.46 (with the paragraph "Decided for SPEC v0.46" after the one of v0.45, and one row of the source table), plan 0.50 to 0.51 and tasks 0.50 to 0.51 (each with its derives_from; tasks with one row of its changelog table).

## 3. Changes to the approved subject (applied in the package commit; they govern after its Gate 1 verdict)

| File | Items |
|---|---|
| sdd/specs/sdd-first-gui/spec.md | R1, R2, R3, R5, R8, V |
| sdd/plan/adr/ADR-010-provider-keys.md | R1 |
| sdd/plan/adr/ADR-013-team-size-review-rules.md | R5, R6 |
| sdd/plan/adr/ADR-014-module-declaration-and-switch.md | R3 |
| sdd/plan/adr/ADR-015-module-publication-stream.md | R4 |
| sdd/plan/adr/ADR-016-god-record.md | R4 |
| sdd/plan/plan.md | R7, V |
| sdd/tasks/tasks.md | R2, R3, R4, R7, V |

Code: none in the package. The build work is in section 8.

Rows (numbers provisional): DEC-548 (the answers), with its standing line, its business summary entry and the evidence; progress rows for the candidates.

## 4. Readings

- R1 "key material": a key, a part of a key, or a value made from a key. Allowing or withdrawing member keys reads and writes none.
- R4 "checks that its actor is S": the function refuses its call unless `is_org_admin(p_actor)` or a GOD act sets that refusal aside.

## 5. Questions for Stephen

All answered on 2026-12-23 by DEC-548; the questions and options as Stephen saw them are in sdd/records/evidence/stephen-questions-2026-12-23.md. Q1 "Viec AI cho": (b). Q2 "Ban giao chu": (a). Q3 "Quyet dinh cu": (a). Q4 "Ai xac nhan": (a). Q5 "Ban loi thoi": (a). The resend question "Gui lai": refuse, and ask for a reload. No question is open.

## 6. What text cannot settle, and the analyst's choices

- R2 uses the screen's rule: the primary act goes to the first open blocking finding that the viewer can resolve, for the approver and for a member who raised one. A viewer who can resolve none gets no primary act for the findings; the screen names who resolves them. Batch D2's commit 9b305aeff (`revision_view` returns the count of unresolved blocking findings) agrees with this reading.
- R3: the new reason is used only where `requester_not_member` would be false. The analyst chose the words of the discovery screen; they follow the words of the other reasons on that screen.
- R3: an owner recovery also ends GOD holdings (REQ-GOD-01). The question named only a retirement and S's revocation, so a recovery does not end waiting requests; they expire as before.

## 7. Items reviewed and not included

- pr364 N8 (a new cause of `owner_identity_refusal`). The function has four causes (`not-a-person`, `unverified`, `other-email`, `other-identity`; tasks.md:517 lists them). `unverified` covers two checks (no confirmed address; no verified Google identity for that address), and `other-identity` covers two (an identity that is not Google; a password). In each pair the remedy that the person sees is the same (god.ts:365-372). A split changes nothing that a person can do. Out; the item can close as kept by design.
- `.gitmodules` in the kit's checks (governed-paths-gitmodules). Batch D1 makes each diff of the tools list every submodule change, so a moved submodule pin under a governed path is a dangerous change of its kind (sdd/tools/test_governed_paths.py:1553-1566 on impl/lows-d1-2026-12-23). No workflow of the gate checks out submodules (each `actions/checkout` step in `sdd/required-workflows/gate.yml` and `.github/workflows/sdd-gate.yml` keeps the default), so `.gitmodules` does not decide what the gate job runs, also when `[implementation] dir` is ".". Out. If a workflow starts to check out submodules, `.gitmodules` becomes a gate input in that change.
- agt01-inbox-setaside. ADR-019 already records that revision v0.29 (Q32 A, DEC-507) settles it: the inbox functions are declared operations of the act and ask `god_set_aside` for the three codes. No text change; the open item can close with a resolves row.
- The other open items of the analyst that wait for "the next revision" in status.py are closed (spec-ux-pinned-wording, spec-debt-DEC-416), or they wait for another event (ux-round: before the release candidate; v027-evolve-directions: the EVOLVE drafts).
- Batch D2 (impl/lows-d2-2026-12-23): R7 and R8 come from its review and design. Its other commits ask for no text change.

## 8. Path to governing and the build work (ordered, no dates; DEC-359)

1. An independent review of candidate 1 to 0 high, 0 medium and 0 low.
2. Gate 1 question to Stephen, naming the package commit.
3. Build, after Gate 1 and after the work in section 0 that this revision depends on merges:
   - T-GOD03-11 (R3): one dangerous pull request (`revoke_god` names `org_admins`); Stephen approves its head and pushes the migration (DEC-066).
   - T-OWNER01-03 (R4): one dangerous pull request (it names `org_admins`), the same approval and push; it can go with T-GOD03-11.
   - T-PLAN02-10 (R7): one migration, the nightly check and the runbook, after batch D2.
   - T-PILOT01-13 (R2 state 3): one small migration (`mark_ready`) and the screen, after the v0.36 build.
   - R8: built by batch D2's replay-args-hash, with the screen words of DEC-548 (pending resend-reload-words).
   - R1, R5 and R6, and R2 states 1 and 2, need no new code.

## 9. Review history

- Candidate 0 (cb73d2571): items R1 to R6, from the sources in the header; no review yet.
- Candidate 0, update (446a90ab5): items R7 and R8 added at the coordinator's request, from batch D2's review and design; no review yet.
- Candidate 0, update (7af8960f8): R2 rewritten for the three states of the Revision screen in the v0.36 build (9b1bc0ebe), with Q5 for the out-of-date revision; no review yet.
- Candidate 1 (this commit, on the merge 9c30b804a of impl/first-wave e689710a3): Stephen's answers DEC-548 applied; R3 rewritten for answer (b), with the correction of the question about the new reason; the texts of section 2 applied to the approved files; no review yet.

Package candidate 1: commit 81e43887de7182dfeab7f062797d75f93f28d6bf. It holds the texts of section 2 and this manifest; it is the subject for the Gate 1 question after the review.
