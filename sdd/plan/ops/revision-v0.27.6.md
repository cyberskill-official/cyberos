---
id: REV-SDD-027-6
title: Revision v0.27.6 - change manifest (three refusal codes from questions batch 13: agent:account_not_current, inference:agent_needs_god, channel:not_credential_party; the ADR-019 wording of approval_needs_session)
date: 2026-12-09
status: candidate for Gate 1 (not approved)
derives_from: DEC-468 (Stephen's answers to questions batch 13 A1, A2 and C1 of 2026-12-09 about 21:08 +07, as the coordinator relayed them); the open items agt01-analyst-m3-m5 (PRG-3123) and ch01-revoke-notfound-split (PRG-3230, PRG-3252); REQ-AGT-02; REQ-CH-03; REQ-GOD-02; AC-89; ADR-017 point 4; ADR-019 points 1 and 6
owner: Stephen Cheng (Gate 1); Claude (analyst, draft)
branch: analyst/questions-batch-13-2026-12-09
---

# Revision v0.27.6 - three refusal codes and one wording fix

This branch is made from origin/impl/first-wave at 37af3f785. It records DEC-468. Its rows are provisional until the merge slot (DEC-178). Pull request #686 (rows PRG-3250 to PRG-3255) merges before this branch, so this branch's rows start at PRG-3256.

This package has four parts. Parts 1 to 3 ask for new behaviour, each a refusal code with a test. Part 4 changes text only.

1. A retired agent account (DEC-468, A1; agt01-analyst-m3-m5 M3). `add_member` refuses an agent account that is retired or has no current credential with `[sdd:person_not_admitted]` (migration 0165 line 154). The sentence of that code names a person who is not admitted, which is the wrong state. The memberships trigger refuses the same state with `core:not_admitted`. Both now raise the new rule code `agent:account_not_current`, with the sentence "This is refused because the agent account is retired or has no current credential." It is a settable rule code, as the other agent codes are (REQ-AGT-03). Both places already call `god_set_aside` for their codes.
2. A local AI job of an agent account without GOD (DEC-468, A2; agt01-analyst-m3-m5 M4). An agent account that is a member can queue a local job through `create_inference_request`, but it can never claim it: the identity overloads of the connector functions need GOD (`connector_identity`, migration 0163), and the claim reads the job's material through the queuing act. Thus the job waits until it expires. `create_inference_request` now refuses such a job with the rule code `inference:agent_needs_god` and the sentence "A local AI job of an agent account runs only through a GOD act that the account holds." ADR-019 point 1 says that `connector_identity` stays GOD only, as an exception to "a current member, or holds GOD". A local job is a job whose profile's route is not `cloud`. The cloud path does not change.
3. The refusals of `revoke_paired_credential` (DEC-468, C1; ch01-revoke-notfound-split). The function sends a missing credential, an actor who is not admitted and an actor who is neither the credential's person nor S to one `core:record_missing` raise (migration 0164 lines 186 to 188). REQ-GOD-05 (DEC-385) asks for the fact first, then a rule raise. In the order of DEC-461: the fact `core:record_missing` (404); then `core:not_admitted` (403); then the new rule code `channel:not_credential_party` with the sentence "This is refused because only the credential's person and the organization owner see it.", 404 with no reason (DEC-160). The paired credential's functions stay outside the GOD act (revision v0.27.5), so these guards do not call `god_set_aside` until a revision settles ch01-session-setaside-mechanism.
4. The declaration of `approval_needs_session` (agt01-analyst-m3-m5 M5). ADR-019 point 6 lists `approval_needs_session` among the codes of `agents.ts`. T-CH01-01 declares it once, in `channels.ts`, and `agents.ts` points there. ADR-019 point 6 now says so. No code changes.

## 1. Changes to the approved subject

| File | Change | Source |
|---|---|---|
| `sdd/specs/sdd-first-gui/spec.md` | version 0.34. REQ-AGT-02: `agent:account_not_current` and `inference:agent_needs_god`, each with its sentence. REQ-CH-03: the order of the three refusals of `revoke_paired_credential` and the code `channel:not_credential_party`. AC-89: the two codes of `revoke_paired_credential` among the examples of guards that wait for ch01-session-setaside-mechanism. Section 16: one "Decided for SPEC v0.34" paragraph and one row of the trace table | DEC-468 |
| `sdd/plan/plan.md` | version 0.39 (derives from spec v0.34). Section 1: one order bullet for revision v0.27.6. Row 89: the codes of `revoke_paired_credential` | DEC-468 |
| `sdd/tasks/tasks.md` | version 0.39 (derives from spec v0.34 and plan v0.39). Section 1: the row "v0.27.6 package". T-AGT01-01: the two refusals, their declarations and tests, and one more migration. T-CH01-01: the split of `revoke_paired_credential`, its tests and the row 89 list | DEC-468 |
| `sdd/plan/adr/ADR-017-access-channels.md` | status: point 4 qualified by revision v0.27.6; derives_from: DEC-468, spec v0.34. Point 4: the two codes of `revoke_paired_credential` join the codes that a used act sets aside when ch01-session-setaside-mechanism is settled | DEC-468 |
| `sdd/plan/adr/ADR-019-agent-account-inbox-runner.md` | status: points 1 and 6 and "GOD and these rules" amended in revision v0.27.6; derives_from: DEC-468, spec v0.34. Point 1: the exception for `connector_identity`, the two refusals. Point 6: `account_not_current` added; `approval_needs_session` is declared in `channels.ts`. "GOD and these rules": `account_not_current` an ordinary rule code | DEC-468; M5 |

The constitution, the architecture and ADRs other than ADR-017 and ADR-019 do not change.

## 2. Readings for Stephen to confirm at Gate 1

- Q1. The name and sentence of `inference:agent_needs_god`, the sentence and the clears text of `channel:not_credential_party`, and the statuses of the two agent codes. DEC-468 already gives the names `agent:account_not_current` and `channel:not_credential_party`, the sentence of `agent:account_not_current` (batch 13 A1) and the statuses of part 3. The revision chose the rest: `inference:agent_needs_god` takes the `inference:` prefix of `inference:identity_unattested`, which `create_inference_request` raises for the same kind of actor, with the sentence of part 2; `channel:not_credential_party` has the sentence of part 3 and the clears text "The credential's person or the organization owner revokes it."; `agent:account_not_current` and `inference:agent_needs_god` answer 403 (ERR_FORBIDDEN), as `inference:identity_unattested` and the memberships trigger do today. Today `add_member` answers 422 for this state, so part 1 changes that status. Recommended: A, as written. Option B: other names, sentences or statuses, which Stephen gives.
- Q2. The scope of the refusal of part 2. DEC-468 refuses a local job of an agent account that holds no GOD. An agent account that holds GOD queues its local jobs through its GOD act (`queue_inference`, REQ-GOD-02), and this revision does not change what `create_inference_request` does for it. Recommended: A, as DEC-468 says. Option B: refuse every local job that an agent or service identity asks for outside a GOD act. B is wider than the answer, so it needs Stephen's word. Such an account is also a member, so it can call `create_inference_request` outside an act; its connector's claim then ends that job `invalid_request`, because the job has no queuing act (plan section 6, snapshot `connector_claim`). Option B removes that path too.

## 3. Path to governing (one-person mode)

Independent agent review rounds until none of medium or higher is open; then the Gate 1 question to Stephen naming the package commit, the scope (SDD-AGT-01, T-AGT01-01 as changed; SDD-CH-01, T-CH01-01 as changed), one-person mode with the overrides of DEC-283, the risks of section 5 and the readings Q1 and Q2. His verdict is recorded with gate and override tokens and `risks:`. spec-debt-DEC-468 closes with the row that brings the package to Gate 1.

## 4. Build work after Gate 1

1. T-AGT01-01, in a later AGT-01 pull request: a migration makes `add_member` and the memberships trigger raise `agent:account_not_current` for an agent account that is retired or has no current credential, and makes `create_inference_request` raise `inference:agent_needs_god` for a local job of an agent account without GOD, each through `god_set_aside`, each 403, each added to `god_rule_texts()`; `agents.ts` and `god.ts` declare them with their sentences; a test of each. The other refusals of the trigger keep `core:not_admitted`. The tasks row gives the place of the new guard in `create_inference_request`. The refusal message of `job_held` and `job_renew` for an agent account that is neither a member nor a GOD holder names both ways (PRG-3123 M4: the messages follow the answer). Then agt01-analyst-m3-m5 closes.
2. T-CH01-01, in a later SDD-CH-01 pull request: a migration replaces `revoke_paired_credential` with the three raises in order (after migration 0170 of pull request #686, which removes its maintenance check); `channels.ts` declares `not_credential_party` with its sentence and clears text and adds it to `CHANNEL_RULE_CODES`, and the migration adds `channel:not_credential_party` to `god_rule_texts()`; `tests/god_declaration` lists the two rule codes for the function (plan row 89); a test of each answer. Then ch01-revoke-notfound-split closes.
3. A change to an approved text's code is not a dangerous path by itself, but each migration line that names a function of the inbox or of the credential may be one (REQ-MERGE-01); the implementer checks `governed_paths.py` for each pull request.

No database push comes with this revision. The staging pushes follow DEC-464; each main push keeps its own authorization (DEC-066).

## 5. Risks

- R1. Part 2 removes a path that the code allows today: an agent account without GOD can no longer queue a local job. No planned client uses that path (a runner uses its own AI key, ADR-019 "Consequences"), and such a job could never run.
- R2. The two codes of part 3 are settable rule codes that no guard passes to `god_set_aside` until a revision settles ch01-session-setaside-mechanism. Until then a GOD act cannot let an actor who is not a party revoke another person's credential. This is the same limit that revision v0.27.5 accepted for the other paired-credential functions.
- R3. Parts 1 and 3 change the code of an answer that clients can read: in `add_member`, `sdd:person_not_admitted` (422) becomes `agent:account_not_current` (403) for an agent account; in the memberships trigger, `core:not_admitted` becomes `agent:account_not_current`; and `core:record_missing` becomes `core:not_admitted` or `channel:not_credential_party` for an actor who is not a party. No released client reads these codes yet.
- R4. The order of part 3 tells an actor who is admitted but not a party nothing, but tells an actor who is not admitted whether a credential id exists (404 for a missing one, 403 for an existing one). This is the order of DEC-461 that DEC-468 chose. Credential ids are random UUIDs that the application shows only to the credential's person and to S, so the risk is low. A different order needs a new decision that supersedes DEC-468 C1.

## 6. Review history

Candidate 1 (9eb48c440): drafted by the analyst session of 2026-12-09.

Round 1 (independent agent, on 9eb48c440): 0 high, 5 medium, 11 low. Candidate 2 answers all of them: M1 the register line of audit-exception-2027-01; M2 the status 403 of the two agent codes; M3 the `connector_identity` exception in T-AGT01-01; M4 the clears text, `CHANNEL_RULE_CODES` and `god_rule_texts()` for `not_credential_party`; M5 Q1 limited to what DEC-468 did not decide; lows: the ADR-019 wording, "memberships trigger", `request_stale`, the place of the guard, the other trigger refusals, the T-CH01-01 migration, R3, Q2, Q3 moved to R4, the `job_held` and `job_renew` message.
