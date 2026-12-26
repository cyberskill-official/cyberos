---
id: REC-AUDIT-008
kind: audit-record
title: State audit of GOD (T-GOD03-09; DEC-248)
date: 2026-12-26
status: dated record; facts as of the joint GOD branch impl/god-joint-2026-12-26 (local worktree wt-gall) at 4df5829a5. Read-only audit by an independent agent: 0 high, 4 medium, 9 low. The body is the agent's report as it gave it. A name "wt-<x>" is a local worktree of the coordinating session.
derives_from: T-GOD03-09; DEC-248; REQ-GOD-01 to REQ-GOD-11
author: an independent agent (read-only), started by the coordinating session; Claude (analyst, recording)
---

# Agent review - not a human review, not an approval: state audit of GOD (T-GOD03-09, REQ-GOD-*, DEC-248)

The agent did not write a report file, because its role does not let it write one. The text below is its complete message.

Audited head: wt-gall 4df5829a5e99574bb7d1a4dc5a9d589d54d83e14. The branch is now at c4f0f5447c813ff214067094b6dd5db51652110f. That commit changes only two test files (`tests/api/god_check.test.ts`, `tests/modules_off.test.ts`), so the findings stay valid there. This audit is no review of c4f0f5447.

**Counts: 0 high, 4 medium, 9 low.** The audit does not pass yet. The phase close of SDD-GOD-03 wants no finding open. The phase close of SDD-GOD-02 wants no medium or high finding open.

Paths are under `app/` of the branch if no other folder is given. "Snapshot" is `supabase/schema.snapshot.sql`. "Joint branch" is wt-gall.

## 1. Each state

| State | Function that decides | Result |
|---|---|---|
| GOD holding | `is_current_god`, `god_owner_holds`, `god_holding_ref` | One function. One role list is not complete: M-3 |
| GOD act | column `state`, `god_acts_guard`, `god_act_stale_reason` | Good. Words for an unattended act: L-1 |
| Approval of an act | `god_act_approval_state` | The guard, My work and the act's screen use it. The inbox does not: M-2. One value has two meanings: M-4 |
| Use of an applied act | `god_act_use_state` | No finding. `use_god_act` and the screen use the same function |
| Direction token | `direction_token_state`, `may_direct` | One function and one set of words. One case is wrong: L-4. Texts: L-7, L-8 |
| Workstation pairing code | none | L-5 |
| Approved pairing (CLI, MCP) | inline check in `redeem_pairing_code` | No finding. No screen shows this state |
| Paired credential | `paired_credential_state` | No finding in the states |
| Admission end | `end_admission_rights` for the effect, the `admission-ended` decision for the display | The effect is the same on each path. The display is not: M-1. Words: L-9 |
| Notice of unattended acts | `god_unattended_entries`, `ops_god_unattended`, `god_notice_people` | Two definitions: L-2. One repeated rule: L-3 |
| Standing statement | the open `god_holders` row | No new finding. The open item `god03-old-standing-statements` stays open with Stephen |

## 2. Medium

**M-1. An admission that a GOD change ended shows as "waiting", not as "ended".**
- Place: snapshot `god_admission_ended()`; `src/domain/membership.ts:186-216`; `src/app/admin/page.tsx:80-81`; `src/app/page.tsx:56-58`.
- Wrong: `membership.ts` declares two states, waiting and ended. Only an `admission-ended` decision tells them apart. `end_admission` writes that decision. The trigger for a GOD change calls `end_admission_rights` and writes no decision.
- Proof:
  - A GOD change cleared the owner's `admitted_at`. There were 0 `admission-ended` decisions. The People tab said "2 people wait for admission." and offered "Admit this person". The same end by an `end_admission` act showed "The admission of one person ended." and "Admit this person again".
  - Person x had an ordinary end, a new admission, and then an end by a GOD change. The only decision was the first end, so the screen gives the time of the first end.
- Effect: `docs/guide/operator.md:712` and `docs/guide/org-admin.md:84` tell a locked-out owner to press "Admit this person again". That button is not there in this case.
- Fix: `god_admission_ended()` inserts the `admission-ended` decision, with the holder as actor, `run_request_id` as request id, and a reason that names the act. The migration adds the decision for applied GOD changes that ended an admission before. Add the GOD change case to `tests/ui/admission_ended.test.ts`. REQ-KEY-09 needs one clause, because its text for a GOD change does not name the decision.
- Owner: joint branch (T-GOD02-12); the analyst for the clause.

**M-2. A request for the approval of a GOD act stays "Waiting" when nobody can approve the act.**
- Place: snapshot `request_state`, `requests_waiting`, `requests_view`; `src/app/inbox/RequestList.tsx:69-90`.
- Wrong: My work and the act's guard use `god_act_approval_state`. The inbox and the email count use `request_state`, which reads only the stored digest and the raiser. So two surfaces answer the same question differently (DEC-248 clause 2). REQ-GOD-09 says that a directed act is a My work item "only while its token is valid". REQ-INB-03 and ADR-019 point 3 say nothing for this case.
- Proof: an agent proposed a directed act and raised a request. I revoked the token, and in a second run I revoked the holding. In both runs My work went from 1 to 0, `requests_waiting` stayed 1, the inbox state stayed `pending`, and the approval state was `token_not_valid` or `holding_changed`. The inbox still offered "Open the act's own screen", which offers no approval.
- Refutation tried: a stale, cancelled or deleted act does close its request or make it stale. Only these approval states are open.
- Fix: one sentence in REQ-INB-03 and ADR-019 point 3, then `request_state` reads a pending `god_act` request as stale when its act is proposed and `god_act_approval_state` for the approver gives `holding_changed`, `token_not_valid` or `secret_in_input`. The analyst must also decide what follows when a token becomes valid again after a change of the answerable person. My recommendation: derive the state and store no mark.
- Owner: the analyst for the text; wt-agt5 (T-AGT01-05 changes the same function).

**M-3. The role list and the handover list do not name an owner whose admission ended.**
- Place: `src/app/admin/page.tsx:151`; `src/app/admin/AdminActions.tsx:188`; snapshot `org_admin_view`.
- Wrong: both lists read `users`, which holds only admitted people. An owner who is not admitted still holds GOD. REQ-GOD-01 says "The role list names every holder". REQ-DIST-14 wants the current holders on the handover screen.
- Proof: with the owner's admission ended, `is_current_god` was true. "Rule override right" had no row for the owner. "People who may record rule overrides now" named only the other holder.
- Severity: a holder is missing, but no access is wrong and the case is rare. So I give medium, not high.
- Fix: `org_admin_view` adds `is_god` and `is_org_admin` to its `pending` rows. Both lists add the pending people who hold GOD, with "(organization owner, admission ended)".
- Owner: joint branch.

**M-4. An owner who is not admitted sees no reason why they cannot approve their own act.**
- Place: snapshot `god_act_approval_state`, state `not_approver`; `src/app/god/statement.ts` `ACT_APPROVAL_STATE_TEXT.not_approver`; `approve_god_act`, snapshot line 3420.
- Wrong: `not_approver` has two meanings: "you are not the approver" and "you are the approver, but you are not admitted". The screen shows no line for it.
- Proof: the owner with an ended admission proposed an act, and the answer named the owner as approver. The screen gave the owner as holder and approver, said "The act runs only when its approver approves the statement below", and offered only "Cancel the act". The approval call answered `god:statement_not_approved` with "Its approver approves it, signed in themselves". That was the owner, signed in.
- Fix: a new state `approver_not_admitted` after the actor check, in `GOD_ACT_APPROVAL_STATES` and in the database function. Its text: "Your admission ended, so you cannot approve it. Admit yourself again on the Organization screen." The refusal's detail says the same.
- Owner: joint branch.

## 3. Low

**L-1. The act's screen says that the approver approved the statement of an unattended act.** `src/app/god/statement.ts`, `ACT_STATE_TEXT.applied`: "Applied: its approver approved the statement". Proof: the screen of an unattended act shows this line with the owner as approver. The email of the same act says "No person approved it at the time" (`src/domain/notices.ts:87`), and spec row 188 says "Applied at once under the standing statement". Fix: a second text when `unattended` is true: "Applied at once under the standing statement of the agent's override right." Owner: joint branch.

**L-2. Two definitions of "an unattended act".** The email uses `god_unattended_entries()`. The alert uses its own rule in `ops_god_unattended`. Proof: a GOD act deleted the row of a directed act that a person had approved. The email count stayed 0, and the alert count became 1, so the alert says "1 GOD act of agents that run unattended". ADR-012 point 8 accepts "no longer exists", so this is no error against the ADR. But the entry's `cites_seq` tells the two cases apart. Fix: `ops_god_unattended` counts the entries of `god_unattended_entries()` in its time range. That function must also count a deleted act with no `cites_seq` when the holder is a service identity. If the analyst keeps the ADR text, say in `operator.md:654` that the act of a deleted row counts too. Owner: joint branch (T-GOD02-11).

**L-3. `god_notice_people` repeats the rule of `god_reads_record`.** Snapshot line 9303: `is_current_god(u.id, 'session') or is_org_admin(u.id)`. The answer is the same today. Revision v0.46 item B makes `god_reads_record` the one function. Fix: call `god_reads_record(u.id)`. Owner: joint branch.

**L-4. A token reads "valid" when its agent runs unattended.** Proof: a GOD change set `unattended` to true on an agent with a token. `direction_token_state` stayed `valid`. The next proposal with that token failed with `core:input_shape`, "it carries no direction token". The Organization screen then hides the agent's tokens (`src/app/admin/page.tsx:171`, `!i.unattended`), and with them the owner's control for the acts that wait. `create_direction_token` checks this rule at the write, but the token's state does not check it at the use (clause 3). Fix: `direction_token_state` gives `not_directable` when the identity runs unattended, and the screen shows the list when tokens exist. Do not put the check in `may_direct`: `create_direction_token` would then lose its answer `identity_unattended`. Owner: joint branch.

**L-5. The pairing code has no declared states and no deciding function.** `src/app/devices/page.tsx:45-47` compares `used_at` and `expires_at` itself, with the clock of the application. `pair_device` (two times), `end_admission_rights` and migration 0250 repeat the condition. `used_at` now also means "ended with the admission", so the row cannot say which. `create_pairing_code` writes `interval '10 minutes'` although `pairing_code_expiry()` exists. Nothing is refused or allowed wrongly today. Fix: one function `pairing_code_state(used_at, expires_at)` with `used`, `expired` and `open`, called by `pair_device` and by a read for the page; use `pairing_code_expiry(now())` in `create_pairing_code`; one comment that `used` includes an ended code. Owner: joint branch (T-GOD02-16).

**L-6. The tool text for AI clients says too much.** `src/domain/modules.ts:213`, `god_act_cancel`: "Cancels a GOD act that is not applied, for its holder, its approver or the organization owner." A cancelled or stale act is refused, and the owner cancels only when `god_act_owner_cancels` says so. Fix: "Cancels a proposed GOD act, for its holder or its approver. The organization owner cancels one only when its direction token is not valid or its holding changed." Owner: joint branch.

**L-7. The state table does not name each end of a token.** `sdd/specs/sdd-first-gui/spec.md:190`: "revoked by its person or S". Since revision v0.46 the end of the person's admission and the end of the identity also revoke it (REQ-KEY-09, `org-admin.md:15`). "Valid again" stays correct only for a change of the answerable person. Fix: add "or by the end of its person's admission or of the identity (REQ-KEY-09)", and limit "Valid again" to "when its person is the answerable person or S again". Owner: the analyst, next revision.

**L-8. The restore step does not name tokens and admissions.** `docs/guide/operator.md:734`, step 5, says that the override right and a revoked credential are valid again. A direction token that somebody revoked after the export is valid again too, for up to 90 days, and a person whose admission ended after the export is admitted again. Line 423 names the token only for a maintenance window. Fix: name both in step 5, with the controls "Revoke this token" and "End admission of ...". Add the same to `docs/guide/org-admin.md:87`. Owner: joint branch (T-GOD03-09, guide part).

**L-9. My workstation gives the wrong way out after an ended admission.** `src/app/devices/page.tsx:59`: "Your account is not admitted yet ... ask your organization owner to admit it." The account was admitted before, and the reader can be the owner. The home page handles the owner (`src/app/page.tsx:78-80`). `src/app/keys/page.tsx:23` has the same words. This one I read in the code; I did not render it. Fix: "not admitted now", and for the owner the link to the Organization screen, from one shared text. Owner: joint branch.

## 4. Candidates that I refuted

- A later GOD change can hide an unattended act from the alert: no. `god_acts_guard` lets a GOD change alter only `request_id` of another act.
- "Decide on the override act" differs between the guide and My work: no, they agree.
- A stale act leaves its request open: no. `god_acts_close_requests` also runs for `stale`.
- A token becomes valid again after an ended admission: no, 0250 revokes it. After a change of the answerable person it can, as spec row 190 and task T-GOD02-16 say.

## 5. Seen, not counted

- `redeem_pairing_code` replaces an earlier credential of the same person and label without reading `source`. ADR-017 point 2 (revision v0.43) wants the source compared. That belongs to SDD-CH-01. I did not check if a CH branch has it.

## 6. What I ran

- Three runs of one probe file on PGlite through a slot, at 4df5829a5, with the real functions and the rendered screens. M-1 to M-4, L-1, L-2 and L-4 come from these runs. Some cases failed in the first two runs because of errors in my own calls. I corrected them, and each case has a result.
- L-3 and L-5 to L-9 come from reading the code and the texts.
- I read the GOD rows of the specification, ADR-012 point 8, ADR-017 points 1 to 7 and ADR-019 point 3. I read the deciding functions, the GOD routes, the screens, the tool declaration, the notice job, the health check and the guides.

## 7. What I did not check

- Nothing on PostgreSQL 17 in this audit, no races, and no existing test file.
- No browser run and no real CLI or MCP client. I read the tool declaration only.
- The restore was not run. L-8 comes from the export function and the guide.
- Attestations, runners and the entitlement are outside this subject.
- wt-ent6 is at ad6583ddfed0ad9babc849441eef7a67d2b04df6. I did not check that head or the new head of wt-gall. I also did not look for the L-4 sentence in the row of the join. That low of the join review stays open until I see the row.

I changed no file of a branch. I connected to no staging and no shared stack. I deleted my clone, and no program of mine runs.
