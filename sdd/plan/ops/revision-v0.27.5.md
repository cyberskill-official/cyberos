---
id: REV-SDD-027-5
title: Revision v0.27.5 - change manifest (the not-party refusal of the approval inbox, agent:not_request_party; the paired credential's functions outside the GOD act)
date: 2026-12-09
status: approved at Gate 1 on candidate 4, commit 1042fe97b (DEC-462, Stephen's verdict of 2026-12-09 17:38 +07)
derives_from: DEC-461 (Stephen's answer of 2026-12-09 01:31 +07, as the coordinator reported it, PRG-3186; the open item agt01-not-request-party-text); the open item ch01-pairing-outside-ops (PRG-3163, revision v0.27.4 section 4); REQ-INB-04; REQ-GOD-05; AC-89; ADR-016 point 4; ADR-019 point 6
owner: Stephen Cheng (Gate 1); Claude (analyst, draft)
branch: analyst/gate2-path-2026-12-09
---

# Revision v0.27.5 - the not-party refusal and the paired credential's functions

This branch is made from origin/impl/first-wave at 832b81649. It records DEC-461. Its rows are provisional until the merge slot (DEC-178). If another branch takes those numbers first, the pull request that merges second records its rows again with the next free numbers.

This package has two parts. Both bring the approved texts up to code that is already merged. Neither part asks for new behaviour.

1. The not-party refusal of the approval inbox (DEC-461, open item agt01-not-request-party-text). Revision v0.27.4 section 4 found a defect in `request_decide` and `withdraw_request`. They answered "no such request" with one not-a-rule raise, for a missing request and for an actor who is not a party. REQ-GOD-05 (DEC-385) asks for a fact raise and a rule raise. The review of T-AGT01-02 split them in migration 0167 (open item agt01-inbox-notfound-split). Stephen chose the code and the sentence on 2026-12-09 at 01:31 +07 (PRG-3186). `withdraw_request` and `request_decide` refuse an actor who is not a party with the rule code `agent:not_request_party`. The sentence is "This is refused because only the person who raised the request and the person the rule names see it." The answer stays 404 with no reason. The fact `core:record_missing` comes first, then the rule. In the `god_act` branch of `raise_request`, `core:record_missing` comes first, then the existing `god:not_act_party`. No approved text names the code. This revision names it in REQ-INB-04, REQ-GOD-05, AC-89 and ADR-019. An actor is a person or an agent account.
2. The paired credential's functions are outside the GOD act's operations (open item ch01-pairing-outside-ops). `god.ts` (T-CH01-01) declares `resolve_paired_credential`, `approve_pairing`, `redeem_pairing_code` and `revoke_paired_credential` in `GOD_OUTSIDE_OPERATIONS.credential`, so no GOD act runs them. Their guards do not call `god_set_aside` (for example `channel:approval_needs_session` and `core:not_admitted` in `approve_pairing`, migration 0163). REQ-CH-06 and ADR-017 point 4 call `approval_needs_session` an ordinary rule code: for a function that no act runs, a used act sets it aside, and how is the open item ch01-session-setaside-mechanism. This revision states that the pairing guards wait for that item, as `approve_god_act` does. It does not make a new rule that nothing sets aside. REQ-GOD-05, AC-89, ADR-016 point 4 and plan row 89 do not list them. Revision v0.27.4 Q10 listed the inbox's functions in the same way. This revision lists the pairing functions.

## 1. Changes to the approved subject

| File | Change | Source |
|---|---|---|
| `sdd/specs/sdd-first-gui/spec.md` | version 0.33. REQ-INB-04: the not-party refusal, its code, its 404 with no reason, the fact first, and the `god_act` branch of the raise. REQ-GOD-05: the paired credential's functions added to the functions outside the GOD act, their guards not calling the set-aside function; `not_request_party` added to the inbox's settable rule codes. AC-89: `agent:not_request_party` added to the examples of the inbox's guards; the guards of the paired credential's functions added as an exception. Section 16: one "Decided for SPEC v0.33" paragraph and two rows of the trace table | DEC-461; ch01-pairing-outside-ops |
| `sdd/plan/plan.md` | version 0.38 (derives from spec v0.33). Section 1: one order bullet for revision v0.27.5. Row 89: the guards of the paired credential's functions listed by function | DEC-461; ch01-pairing-outside-ops |
| `sdd/tasks/tasks.md` | version 0.38 (derives from spec v0.33 and plan v0.38). Section 1: the row "v0.27.5 package". T-CH01-01: one test change, `tests/god_declaration` lists the guards of the paired credential's functions by function | ch01-pairing-outside-ops |
| `sdd/plan/adr/ADR-016-god-record.md` | status: point 4 qualified by revision v0.27.5; derives_from: ch01-pairing-outside-ops, DEC-461, spec v0.33. Point 4: the paired credential's functions added to the functions declared outside the act's operations, their guards not calling `god_set_aside` | ch01-pairing-outside-ops |
| `sdd/plan/adr/ADR-017-access-channels.md` | status: point 4 qualified by revision v0.27.5; derives_from: spec v0.33 REQ-GOD-05 and AC-89. Point 4: the rule codes of the paired credential's functions (`approval_needs_session` and `core:not_admitted` of `approve_pairing`) join the codes that a used act sets aside when a revision settles ch01-session-setaside-mechanism | ch01-pairing-outside-ops; review round 2 M1 |
| `sdd/plan/adr/ADR-019-agent-account-inbox-runner.md` | status: point 6 and the paragraph "GOD and these rules" amended in revision v0.27.5; derives_from: DEC-461, spec v0.33. Point 6: `not_request_party` added to the declared codes. "GOD and these rules": `not_request_party` an ordinary rule code; the order of the fact and the rule in `withdraw_request`, `request_decide` and the `god_act` branch of `raise_request`; agt01-inbox-setaside covers the new code | DEC-461 |

The constitution, the architecture and ADRs other than ADR-016, ADR-017 and ADR-019 do not change.

## 2. Readings for Stephen to confirm at Gate 1

- Q1. Who is a party for a withdrawal. The built `withdraw_request` refuses every actor other than the raiser with `agent:not_request_party`, also the person the rule names as the granter. That person sees the request but cannot withdraw it. The inbox screen offers the withdrawal only in the list of requests that the person raised (`app/src/app/inbox/RequestList.tsx`), so the granter does not meet this 404 through the screen. The sentence says "only the person who raised the request and the person the rule names see it", which stays true: it speaks of who sees the request, and the answer is 404 with no reason in both cases. Recommended: A, keep the code and the sentence as built and as Stephen chose them; the texts say that only the raiser withdraws. Option B: a separate code for the granter's withdrawal (for example `agent:not_request_raiser`, 403). B tells the granter why, but adds a code and a migration, and Stephen's answer of 01:31 named one code.
- Q2. The paired credential's functions stay outside the GOD act's operations. No GOD act runs `resolve_paired_credential`, `approve_pairing`, `redeem_pairing_code` or `revoke_paired_credential`. Their rule codes stay ordinary and settable (REQ-CH-06, ADR-017 point 4). A used act will set them aside when a revision settles the open item ch01-session-setaside-mechanism (due with the SDD-GOD-03 package), as for `approve_god_act`. Until then nothing sets aside, for example, `channel:approval_needs_session` of `approve_pairing`. Recommended: A, state this, as built in T-CH01-01. Option B: declare the four functions as GOD operations in a later revision. B gives a GOD act direct reach over pairing, but then a GOD act could approve a pairing outside the person's signed-in session, which the approval rule of ADR-017 point 4 exists to stop.

## 3. Path to governing (one-person mode)

Independent agent review rounds until none of medium or higher is open; then the Gate 1 question to Stephen naming the package commit, the scope (SDD-AGT-01, T-AGT01-02 as changed in text only; SDD-CH-01, T-CH01-01 as changed; SDD-GOD-02, the outside list of ADR-016 point 4), one-person mode with the overrides of DEC-283, the risks of section 5 and the readings Q1 and Q2. His verdict is recorded with gate and override tokens and `risks:`. spec-debt-DEC-461 closes with the row that brings the package to Gate 1.

## 4. Build work after Gate 1

1. T-CH01-01: `tests/god_declaration` lists the guards of the four paired-credential functions by function, as guards that do not call `god_set_aside` (plan row 89). The implementer of the next SDD-CH-01 pull request adds it; T-CH01-06's audit checks it.
2. A new open item, ch01-revoke-notfound-split (review round 1, M1): `revoke_paired_credential` (migration 0164) sends a missing credential, an actor who is not admitted, and an actor who is neither the owner of the credential nor S, to one `core:record_missing` raise. REQ-GOD-05 (DEC-385) asks for the fact first, then a rule raise. Owner: the implementer of SDD-CH-01, due before its Gate 2. Until the split, the plan row 89 list for this function is empty.
3. T-AGT01-02: no change. Migration 0167 and `agents.ts` already carry the code, the sentence and the order of the raises. The 0167 header and the `agents.ts` comment point at the open item agt01-not-request-party-text; the next pull request that touches those files may point them at this revision. That is a comment change only.

No database push comes with this revision; each push keeps its own authorization (DEC-066).

## 5. Risks

- R1. The text follows the code, not the other way round. If a reviewer finds that the code and the text differ, the code is the subject of a finding against T-AGT01-02 or T-CH01-01, not this revision.
- R2. `agent:not_request_party` is a settable rule code that no guard passes to `god_set_aside` until a revision settles agt01-inbox-setaside. Until then a GOD act cannot let an actor who is not a party withdraw, grant or decline a request. This is the same limit that revision v0.27.4 Q10 accepted for `request_own_grant` and `not_request_granter`.

## 6. Review history

Candidate 1 (1a7c69e9d): drafted by the analyst session of 2026-12-09.

Review round 1 (independent agent, on 1a7c69e9d): 1 high, 2 medium, 5 low. H1: Q2 misquoted REQ-CH-06 and ADR-017 point 4, and AC-89 made the pairing refusals a case that nothing sets aside; fixed by option (b), the pairing guards wait for ch01-session-setaside-mechanism. M1: the hidden rule in `revoke_paired_credential`; a new open item, section 4 item 2. M2: plan row 89 and T-CH01-01 now name the list for each function and leave out status-form refusals. L1: ADR-019 names the three codes. L2: the two trace rows. L3: "actor" for a person or an agent account. L4: shorter sentences, active voice. L5: DEC-461 is committed on this branch; batch 12 is its own commit (the coordinator may move it to its own pull request).

Candidate 2 (650b6a320). Review round 2 (independent agent, on 650b6a320): 0 high, 1 medium, 4 low. M1: ADR-017 point 4 now names the pairing codes among those a used act sets aside, and the table lists ADR-017. L1: plan row 89 and T-CH01-01 name the exception for `revoke_paired_credential`. L2: a progress row opens ch01-revoke-notfound-split. L3: "actor" in R2. L4: the active voice ("until a revision settles"), and plan row 89 has no sentence inside a parenthesis. Batching: the coordinator splits the other records commits into their own pull request or keeps them with this one; the manifest does not decide it.

Candidate 3 (8b409bdc1). Review round 3 (independent agent, on 8b409bdc1): 0 high, 0 medium, 2 low. L1: ADR-017 point 4 says who uses the act for `core:not_admitted` of `approve_pairing`. L2: PRG-3230 is committed with candidate 4.

Candidate 4 (this commit): the two lows of round 3 fixed; no finding of medium or higher is open. A confirmation round on this commit may run before the Gate 1 question.
