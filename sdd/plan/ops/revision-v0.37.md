---
id: REV-SDD-037
title: Revision v0.37 - change manifest (texts that do not agree with the code, and three small rule choices)
date: 2026-12-23
status: draft, candidate 0. No package commit and no Gate 1 subject yet. The texts of revision v0.36 (spec v0.45, plan v0.50, tasks v0.50; DEC-547) govern. This draft starts from the head of pull request #726 (1dc991d4e) and merges that branch again after its rows get their new numbers.
derives_from: PRG-4255 (key-action-term, branch impl/lows-n1-2026-12-17); PRG-4260 (ui04-blocked-revision, branch impl/v036-build-2026-12-23); REC-AUDIT-006 DB2-11 (sdd/plan/ops/audit-2026-12-06-state-machines.md:358); owner01-review-lows R1#3 (PRG-1969); pr364-review-lows N8 (PRG-3346); governed-paths-gitmodules (lows batch D1, commits dbac72aa4 and 5d738072b); the open items team12-latest-version (PRG-2540), adr013-holder-id-migration (PRG-3841) and agt01-inbox-setaside (PRG-3162)
owner: Stephen Cheng (Gate 1); Claude (analyst, draft)
branch: analyst/revision-v037-2026-12-23
---

# Revision v0.37 - texts that do not agree with the code, and three small rule choices

## 0. Id, versions and what governs until Gate 1

Id REV-SDD-037. Proposed versions: spec v0.46, plan v0.51, tasks v0.51. Proposed scope for the Gate 1 verdict: SDD-KEY-01, SDD-UI-01, SDD-GOD-02, SDD-OWNER-01 and SDD-TEAM-01 (only the parts that section 2 names). Until a Gate 1 verdict names this revision, the texts of revision v0.36 govern, and no build work of this revision starts.

The PRG and DEC numbers of this revision are provisional. Pull request #726 gets new row numbers after N1 (#727), N2b and N2 merge. This branch then merges the new head of #726 and takes the next free numbers.

## 1. The items

Each item was checked again against its source and against the code of the branch named. A point that changes nothing for a user or for a rule is out (section 7).

| # | Item | Kind | Stephen's choice |
|---|---|---|---|
| R1 | Key actions without a key-encryption key (key-action-term) | Correction toward the code | No |
| R2 | The Revision row of REQ-UI-04 and a blocking finding (ui04-blocked-revision) | Correction toward the code | No |
| R3 | Queued AI jobs of a retired service identity or a revoked GOD holder (DB2-11) | Rule choice | Yes (Q1) |
| R4 | One lock order for the owner's acts (owner01 R1#3) | Correction of the text, and a rule choice for the code | Yes (Q2) |
| R5 | Which run awaits a proof in full separation (team12-latest-version) | Correction toward the code | No |
| R6 | The migration number of `holder_id` in ADR-013 (adr013-holder-id-migration) | Correction | No |

## 2. The change

### R1. Key actions without a key-encryption key

Problem. REQ-KEY-07 and ADR-010 point 2 say that without a configured key-encryption key "every key action" answers `key_unavailable`. The code does not do this for two acts of S: allowing and withdrawing member keys (`setMemberKeys` calls `set_member_keys` with no check of the key-encryption key; `app/tests/keys_authority.test.ts:91-92` expects 200). These two acts hold no key material. A withdrawal removes the members' keys, so it is a safety act that must stay possible when the key-encryption key is lost.

Options.
- (a) The text follows the code. Benefit: S can always stop members' own keys, also when the key-encryption key is missing or lost. No code change. Harm: none found; the two acts read and write no key material.
- (b) The code follows the text. Benefit: one simple sentence. Harm: S cannot withdraw members' keys while the key-encryption key is missing, which is the time when S most needs to stop their use.

Recommendation: (a). One correct answer, because (b) blocks a safety act.

Text of (a):
- spec.md:755. Old: "Without a configured key-encryption key the application serves as before and every key action and key-using request answers `key_unavailable` (ADR-010 point 2)." New: "Without a configured key-encryption key the application serves as before, and every key action and key-using request answers `key_unavailable` (ADR-010 point 2), except that S can allow and withdraw member keys: these acts hold no key material, and a withdrawal removes the members' keys as REQ-KEY-10 records." Source: PRG-4255; app/src/domain/keys.ts (setMemberKeys).
- ADR-010-provider-keys.md:26. Old: "and every key action and every request that would use a key answers `key_unavailable`," New: "and every key action and every request that would use a key answers `key_unavailable`, except S's allowing and withdrawal of member keys, which hold no key material (revision v0.37)," Source: as above.

### R2. The Revision row of REQ-UI-04 and a blocking finding

Problem. Revision v0.35 (DEC-541) made a revision with an open blocking finding a *your turn* item of the approver and of the raisers of the findings (REQ-J01-06). The screen does this for the approver: `RevisionActions.tsx:110-112` makes "resolve the finding" the approver's primary act when the revision is ready and a blocking finding is open that the approver can resolve (REQ-J03-06, AC-66). The Revision row of REQ-UI-04 does not name this case. A reader of REQ-UI-04 expects "approve" as the approver's primary act also while Gate 1 cannot pass.

Recommendation: add the case. One correct answer.

Text:
- spec.md:335. Old: "| Revision (`…/revisions/[id]`) | Reading one exact revision and approving it (Gate 1) | — | Member: mark ready; reviewer, when a review is required: record the review; approver, when ready: approve; after approval: export the handoff |" New: "| Revision (`…/revisions/[id]`) | Reading one exact revision and approving it (Gate 1) | — | Member: mark ready; reviewer, when a review is required: record the review; approver, when ready and a blocking finding is open: resolve the finding (REQ-J01-06, REQ-J03-06); approver, when ready and no blocking finding is open: approve; after approval: export the handoff |" Source: PRG-4260; app/src/app/projects/[projectId]/packages/[packageId]/revisions/[revisionId]/RevisionActions.tsx:110-112 on impl/v036-build-2026-12-23.

### R3. Queued AI jobs of a retired service identity or a revoked GOD holder (DB2-11)

Problem. When S retires a service identity, its memberships end at once (the trigger `service_identity_retired_memberships`, a declared core writer), but its queued and claimed AI jobs stay. They cannot run: a workstation that claims one ends it. They expire after at most 10 minutes, and their budget reservation is held until then. When S ends a person's admission, `end_admission` ends that person's jobs at once with `requester_not_member`. A revoked GOD holder is a similar case: a job that a GOD act of the holder queued cannot run after the revocation (the claim refuses an act that cannot be used), and it also waits for expiry.

Options.
- (a) The retirement ends the retired identity's queued and claimed jobs at once, refused `requester_not_member`, inside the trigger that already ends its memberships. A revocation of a GOD holding changes nothing; those jobs expire. Benefit: the budget is free at once and the queue is correct at once, for the usual case (an agent account that is retired). The trigger is already a declared core writer, so this works also while SDD is off, and no new refusal reason is needed. Harm: a small migration (an ordinary pull request); a revoked holder's jobs still wait up to 10 minutes.
- (b) Both acts end the jobs at once; `revoke_god` and `retire_service_identity` become declared core writers. Benefit: the same behavior in both cases. Harm: a revoked holder who is still a member has no fitting refusal reason, so this needs a new reason in the closed list of reasons (a rule change seen on screens and in the API); `revoke_god` names `org_admins`, so the pull request is dangerous and needs Stephen's approval and his push.
- (c) No change. Benefit: no work. Harm: for up to 10 minutes after a retirement, the shared AI budget shows money held by jobs that can never run, and the queue lists them.

Recommendation: (a). It is the smallest change that has an effect a person can see, and it matches what `end_admission` does.

Text of (a):
- ADR-014-module-declaration-and-switch.md:22. Old: "   - *A function* (`end_admission`, the owner handover and, by revision v0.26.8, turning one's own notices off):" New: "   - *A function* (`end_admission`, the owner handover, the end of a retired service identity's memberships and its queued and claimed AI jobs (`service_identity_retired_memberships`, ADR-019 point 1; jobs by revision v0.37) and, by revision v0.26.8, turning one's own notices off):" Source: REC-AUDIT-006 DB2-11; app/src/domain/modules.ts:248-249; schema.snapshot.sql:16401-16411.
- The task text: tasks.md, the row T-GOD02-05 or a new row in section 31 (its id taken in the package). New: "The trigger `service_identity_retired_memberships` also ends the retired identity's queued and claimed inference jobs, refused `requester_not_member`, and frees their reservations, as `end_admission` does for a person; a test retires an identity with a queued and a claimed job, also while SDD is off." (exact place set in candidate 1)

### R4. One lock order for the owner's acts (owner01 R1#3)

Problem, part 1 (text). ADR-015 point 2 says that the GOD record's lock is always first. The code takes the owner lock (`installation_settings` in exclusive mode) before it: `hand_over_org_admin`, `move_org_admin` and an act of a handover in `approve_god_act` take the owner lock, then the GOD record's lock (schema.snapshot.sql:3288-3297, 10022-10028). `end_admission` takes the GOD record's lock, then the current owner row `for update`, then the project rows in id order, then the `users` row (:5878-5879; ADR-013, line 22). The approved text states neither the owner lock nor the owner row.

Problem, part 2 (code). Six functions that only S may call check that the actor is S with no lock: `admit_user`, `grant_god` (both overloads), `revoke_god`, `appoint_approver` and `create_project`; `approve_god_act` does the same for an act that is not a handover. So when a handover commits while one of these runs, the former S can finish one act after the handover. The window is short and needs S to act at the same moment as a handover of S's own role.

Options for part 2.
- (a) Each function that checks that its actor is S takes the current owner row `for share` right after the GOD record's lock (or first, when it takes no GOD record lock), and checks again under that lock. Benefit: an act of S and a handover never overlap; the order agrees with `end_admission`, so no deadlock. Harm: one migration that names `org_admins`, so a dangerous pull request (Stephen approves its head and pushes the migration); two acts of S at the same moment still run together (`for share`).
- (b) No code change; the text records the window as accepted. Benefit: no migration. Harm: the rare case stays: the former S's last act counts as an act of S.

Recommendation: part 1 is a correction with one answer. Part 2: (a), because the order is then one rule for every function, and the migration can ride with the next dangerous migration.

Text (part 1, and part 2 if (a)):
- ADR-015-module-publication-stream.md:14. Old: "Lock order (revision v0.26 review, L6; restated by revision v0.26.1): a transaction takes the locks it needs in one order, the GOD record's lock first (ADR-016 points 2, 3 and 5), then the module switch's lock `module:switch` (ADR-014 points 2 and 4: shared for a write of a declared record kind, exclusive for `set_module_state`), then the stream's lock `module:events`; so the stream's lock is always the last taken." New: "Lock order (revision v0.26 review, L6; restated by revisions v0.26.1 and v0.37): a transaction takes the locks it needs in one order, each only if it needs it. First the owner lock (`installation_settings` in exclusive mode), which the owner handover, the owner move and an act of a handover take. Then the GOD record's lock (ADR-016 points 2, 3 and 5). Then the current owner row (`org_admins` where `effective_to` is null): `for update` by a function that ends or moves it, `for share` by each other function that checks that its actor is S, which checks again under that lock. Then the rows of the subject: the project rows in id order, then the `users` rows (ADR-013, the gates' locks). Then the module switch's lock `module:switch` (ADR-014 points 2 and 4: shared for a write of a declared record kind, exclusive for `set_module_state`), then the stream's lock `module:events`; so the stream's lock is always the last taken." Source: owner01 R1#3 (PRG-1969); the snapshot lines above.
- ADR-016-god-record.md:28 (point 3). Old: "`approve_god_act(p_act, p_statement_sha256, p_actor)` takes the GOD record's lock first (point 5;" New: "`approve_god_act(p_act, p_statement_sha256, p_actor)` takes the GOD record's lock first, after the owner lock for an act of a handover (point 5;" Source: schema.snapshot.sql:3288-3297.
- The task text (part 2 only): a new row in section 31 (its id taken in the package). New: "`admit_user`, `grant_god` (both overloads), `revoke_god`, `appoint_approver`, `create_project` and `approve_god_act` for an act that is not a handover take the current owner row `for share` in the order of ADR-015 point 2 and check their actor again under it; a database test runs each against a handover in a second session and shows that the act either finishes before the handover or is refused after it."

### R5. Which run awaits a proof in full separation (team12-latest-version)

Problem. REQ-TEAM-04 and ADR-013 point 3 say that "in every case" a run named by a delivery version awaits a proof while that version has no proof that counts. In full separation the code offers the control only on the latest version of the delivery, and only while that version has no Gate 2 decision (`proof_offered`, schema.snapshot.sql:12642-12667; migration 0141). The delivery manifest of SDD-TEAM-01 recorded this as deviation (4), and Gate 2 accepted the package with it (DEC-344). REQ-J05-08 already uses the latest undecided version for the queues.

Recommendation: the text follows the code. One correct answer: a superseded or decided version cannot get a counted proof that changes a gate.

Text:
- spec.md:809. Old: "In every case a run named by a delivery version awaits a proof while that version has no proof that counts (the proof Gate 2 would count for it), so in full separation," New: "In every case a run named by a delivery version awaits a proof while that version has no proof that counts (the proof Gate 2 would count for it); in full separation only the latest version of its delivery, while it has no Gate 2 decision, offers the control (as REQ-J05-08; revision v0.37, deviation 4 of the SDD-TEAM-01 delivery), so in full separation," Source: PRG-2540; sdd/records/gate2-team01-delivery.md:29 deviation (4).
- ADR-013-team-size-review-rules.md:24. Old: "the views offer the control only to the current evidence reviewer)." New: "the views offer the control only to the current evidence reviewer, and in `full` only on the latest version of its delivery while it has no Gate 2 decision; revision v0.37)." Source: as above.

### R6. The migration number of `holder_id` in ADR-013

Problem. ADR-013 line 17 says that format v4 of the decision journal adds `holder_id` in migration 0183. The renumbering of PRG-3841 moved that migration to 0185 (`0185_holder_acts_of_owner.sql`); 0183 is now `0183_god_rule_scope.sql`.

Text:
- ADR-013-team-size-review-rules.md:17. Old: "v4 adds `holder_id`, migration 0183)" New: "v4 adds `holder_id`, migration 0185)" Source: PRG-3841; app/supabase/migrations/0185_holder_acts_of_owner.sql:22.

### V. Versions and headers

Spec 0.45 to 0.46, plan 0.50 to 0.51, tasks 0.50 to 0.51, with one changelog line each in candidate 1.

## 3. Changes to the approved subject (applied in the package commit; they govern after its Gate 1 verdict)

| File | Items |
|---|---|
| sdd/specs/sdd-first-gui/spec.md | R1, R2, R5, V |
| sdd/plan/adr/ADR-010-provider-keys.md | R1 |
| sdd/plan/adr/ADR-013-team-size-review-rules.md | R5, R6 |
| sdd/plan/adr/ADR-014-module-declaration-and-switch.md | R3 |
| sdd/plan/adr/ADR-015-module-publication-stream.md | R4 |
| sdd/plan/adr/ADR-016-god-record.md | R4 |
| sdd/plan/plan.md | V |
| sdd/tasks/tasks.md | R3, R4 (part 2), V |

Code: none in the package. The build work is in section 8.

Proposed rows (numbers provisional): one progress row for this draft, one for each candidate, and one decision row for Stephen's answers to Q1 and Q2. They are written when the numbers are free.

## 4. Readings

- R1 "key material": a key, a part of a key, or a value made from a key. Allowing or withdrawing member keys reads and writes none.
- R4 "checks that its actor is S": the function refuses its call unless `is_org_admin(p_actor)` or a GOD act sets that refusal aside.

## 5. Questions for Stephen

- Q1 (R3). When S retires an agent account, its waiting AI jobs can never run. Today they stay for up to 10 minutes and hold part of the shared AI budget. Options: (a) end them at once on retirement (recommended; benefit: budget free at once; harm: one small ordinary change); (b) end them also when S takes back a GOD holding (benefit: one rule for both; harm: a new refusal reason that people see, and a change that needs your approval and your push); (c) no change (benefit: no work; harm: up to 10 minutes of held budget and a wrong queue).
- Q2 (R4). The owner's acts (admit a person, grant or take back GOD, appoint an approver, create a project, approve a GOD act) do not wait for a handover of the owner role at the same moment. So the former owner can finish one act just after the handover. Options: (a) these acts wait for a handover in progress (recommended; benefit: the rule is exact and the same in every function; harm: one change that needs your approval and your push of its migration); (b) no change, and the texts say that the window is accepted (benefit: no work; harm: in that rare case the act counts as an act of the owner).

## 6. What text cannot settle, and the analyst's choices

- R2 uses the screen's rule: the approver's primary act goes to the first open blocking finding that the approver can resolve. A raiser of a finding has the item in *your turn* (REQ-J01-06) and the resolve control of REQ-J03-06, but the row gives the raiser no primary act, as the screen does. Batch D2's commit 9b305aeff (`revision_view` returns the count of unresolved blocking findings) agrees with this reading.
- R3 (a) keeps the closed list of refusal reasons unchanged.

## 7. Items reviewed and not included

- pr364 N8 (a new cause of `owner_identity_refusal`). The function has four causes (`not-a-person`, `unverified`, `other-email`, `other-identity`; tasks.md:517 lists them). `unverified` covers two checks (no confirmed address; no verified Google identity for that address), and `other-identity` covers two (an identity that is not Google; a password). In each pair the remedy that the person sees is the same (god.ts:365-372). A split changes nothing that a person can do. Out; the item can close as kept by design.
- `.gitmodules` in the kit's checks (governed-paths-gitmodules). Batch D1 makes each diff of the tools list every submodule change, so a moved submodule pin under a governed path is a dangerous change of its kind (sdd/tools/test_governed_paths.py:1553-1566 on impl/lows-d1-2026-12-23). No workflow of the gate checks out submodules (each `actions/checkout` step in `sdd/required-workflows/gate.yml` and `.github/workflows/sdd-gate.yml` keeps the default), so `.gitmodules` does not decide what the gate job runs, also when `[implementation] dir` is ".". Out. If a workflow starts to check out submodules, `.gitmodules` becomes a gate input in that change.
- agt01-inbox-setaside. ADR-019 already records that revision v0.29 (Q32 A, DEC-507) settles it: the inbox functions are declared operations of the act and ask `god_set_aside` for the three codes. No text change; the open item can close with a resolves row.
- The other open items of the analyst that wait for "the next revision" in status.py are closed (spec-ux-pinned-wording, spec-debt-DEC-416), or they wait for another event (ux-round: before the release candidate; v027-evolve-directions: the EVOLVE drafts).
- Batch D2 (impl/lows-d2-2026-12-23): its records are not written yet. Its commits to this time ask for no text change. Check again before candidate 1.

## 8. Path to governing and the build work (ordered, no dates; DEC-359)

1. Stephen answers Q1 and Q2.
2. Pull request #726 gets its new numbers and merges; this branch merges its new head and takes the next free row numbers.
3. Candidate 1: the package commit with the texts of section 2, then an independent review to 0 high, 0 medium and 0 low.
4. Gate 1 question to Stephen, naming the package commit.
5. Build, after Gate 1: R3 (a) in one ordinary pull request (one migration, a test); R4 (a) in one dangerous pull request (one migration that names `org_admins`; Stephen approves its head and pushes the migration under DEC-066). R1, R2, R5 and R6 need no code.

## 9. Review history

- Candidate 0 (this draft): written from the sources in the header; no review yet.
