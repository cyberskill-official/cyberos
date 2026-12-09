---
id: REV-SDD-027-5
title: Revision v0.27.5 - change manifest (the not-party refusal of the approval inbox, agent:not_request_party; the paired credential's functions outside the GOD act)
date: 2026-12-09
status: package candidate 1, for review rounds and Gate 1; not approved
derives_from: DEC-461 (Stephen's answer of 2026-12-09 01:31 +07, as the coordinator reported it, PRG-3186; the open item agt01-not-request-party-text); the open item ch01-pairing-outside-ops (PRG-3163, revision v0.27.4 section 4); REQ-INB-04; REQ-GOD-05; AC-89; ADR-016 point 4; ADR-019 point 6
owner: Stephen Cheng (Gate 1); Claude (analyst, draft)
branch: analyst/gate2-path-2026-12-09
---

# Revision v0.27.5 - the not-party refusal and the paired credential's functions

This branch is made from origin/impl/first-wave at 832b81649. It records DEC-461. Its rows are provisional until the merge slot (DEC-178). If another branch takes those numbers first, the pull request that merges second records its rows again with the next free numbers.

This package has two parts. Both bring the approved texts up to code that is already merged. Neither part asks for new behaviour.

1. The not-party refusal of the approval inbox (DEC-461, open item agt01-not-request-party-text). Revision v0.27.4 section 4 found that `request_decide` and `withdraw_request` answered "no such request" with one not-a-rule raise, for a missing request and for a caller who is not a party. REQ-GOD-05 (DEC-385) asks for a fact raise and a rule raise. The review of T-AGT01-02 split them (migration 0167, open item agt01-inbox-notfound-split). Stephen chose the code and the sentence on 2026-12-09 at 01:31 +07 (PRG-3186): `withdraw_request` and `request_decide` refuse a caller who is not a party with the rule code `agent:not_request_party`, sentence "This is refused because only the person who raised the request and the person the rule names see it.", still 404 with no reason; the fact `core:record_missing` comes first, then the rule. In the `god_act` branch of `raise_request`: `core:record_missing`, then the existing `god:not_act_party`. No approved text names the code. This revision names it in REQ-INB-04, REQ-GOD-05, AC-89 and ADR-019 point 6.
2. The paired credential's functions are outside the GOD act's operations (open item ch01-pairing-outside-ops). `god.ts` (T-CH01-01) declares `resolve_paired_credential`, `approve_pairing`, `redeem_pairing_code` and `revoke_paired_credential` in `GOD_OUTSIDE_OPERATIONS.credential`, so no GOD act runs them. Their guards do not call `god_set_aside` (for example `channel:approval_needs_session` and `core:not_admitted` in `approve_pairing`, migration 0163). REQ-GOD-05, AC-89, ADR-016 point 4 and plan row 89 do not list them. Revision v0.27.4 Q10 listed the inbox's functions in the same way. This revision lists the pairing functions.

## 1. Changes to the approved subject

| File | Change | Source |
|---|---|---|
| `sdd/specs/sdd-first-gui/spec.md` | version 0.33. REQ-INB-04: the not-party refusal, its code, its 404 with no reason, the fact first, and the `god_act` branch of the raise. REQ-GOD-05: the paired credential's functions added to the functions outside the GOD act, their guards not calling the set-aside function; `not_request_party` added to the inbox's settable rule codes. AC-89: `agent:not_request_party` added to the examples of the inbox's guards; the guards of the paired credential's functions added as an exception. Section 16: one "Decided for SPEC v0.33" paragraph and two rows of the trace table | DEC-461; ch01-pairing-outside-ops |
| `sdd/plan/plan.md` | version 0.38 (derives from spec v0.33). Section 1: one order bullet for revision v0.27.5. Row 89: the guards of the paired credential's functions listed by function | DEC-461; ch01-pairing-outside-ops |
| `sdd/tasks/tasks.md` | version 0.38 (derives from spec v0.33 and plan v0.38). Section 1: the row "v0.27.5 package". T-CH01-01: one test change, `tests/god_declaration` lists the guards of the paired credential's functions by function | ch01-pairing-outside-ops |
| `sdd/plan/adr/ADR-016-god-record.md` | status: point 4 qualified by revision v0.27.5; derives_from: ch01-pairing-outside-ops, DEC-461, spec v0.33. Point 4: the paired credential's functions added to the functions declared outside the act's operations, their guards not calling `god_set_aside` | ch01-pairing-outside-ops |
| `sdd/plan/adr/ADR-019-agent-account-inbox-runner.md` | status: point 6 and the paragraph "GOD and these rules" amended in revision v0.27.5; derives_from: DEC-461, spec v0.33. Point 6: `not_request_party` added to the declared codes. "GOD and these rules": `not_request_party` an ordinary rule code; the order of the fact and the rule in `withdraw_request`, `request_decide` and the `god_act` branch of `raise_request`; agt01-inbox-setaside covers the new code | DEC-461 |

The constitution, the architecture and the other ADRs do not change.

## 2. Readings for Stephen to confirm at Gate 1

- Q1. Who is a party for a withdrawal. The built `withdraw_request` refuses every caller other than the raiser with `agent:not_request_party`, also the person the rule names as the granter. That person sees the request but cannot withdraw it. The sentence says "only the person who raised the request and the person the rule names see it", which stays true: it speaks of who sees the request, and the answer is 404 with no reason in both cases. Recommended: A, keep the code and the sentence as built and as Stephen chose them; the texts say that only the raiser withdraws. Option B: a separate code for the granter's withdrawal (for example `agent:not_request_raiser`, 403). B tells the granter why, but adds a code and a migration, and Stephen's answer of 01:31 named one code.
- Q2. The paired credential's functions stay outside the GOD act. No GOD act runs `resolve_paired_credential`, `approve_pairing`, `redeem_pairing_code` or `revoke_paired_credential`. So a GOD act cannot set aside, for example, `channel:approval_needs_session` in `approve_pairing`: a pairing is approved only in the person's signed-in browser session. Recommended: A, keep this, as built in T-CH01-01 and as ADR-017 point 4 requires for approvals. Option B: declare them as GOD operations in a later revision. B gives GOD reach over pairing, but a GOD act would then approve a pairing without the person's session, which REQ-CH-06 forbids.

## 3. Path to governing (one-person mode)

Independent agent review rounds until none of medium or higher is open; then the Gate 1 question to Stephen naming the package commit, the scope (SDD-AGT-01, T-AGT01-02 as changed in text only; SDD-CH-01, T-CH01-01 as changed; SDD-GOD-02, the outside list of ADR-016 point 4), one-person mode with the overrides of DEC-283, the risks of section 5 and the readings Q1 and Q2. His verdict is recorded with gate and override tokens and `risks:`. spec-debt-DEC-461 closes with the row that brings the package to Gate 1.

## 4. Build work after Gate 1

1. T-CH01-01: `tests/god_declaration` lists the guards of the four paired-credential functions by function, as guards that do not call `god_set_aside` (plan row 89). The implementer of the next SDD-CH-01 pull request adds it; T-CH01-06's audit checks it.
2. T-AGT01-02: no change. Migration 0167 and `agents.ts` already carry the code, the sentence and the order of the raises. The 0167 header and the `agents.ts` comment point at the open item agt01-not-request-party-text; the next pull request that touches those files may point them at this revision. That is a comment change only.

No database push comes with this revision; each push keeps its own authorization (DEC-066).

## 5. Risks

- R1. The text follows the code, not the other way round. If a reviewer finds that the code and the text differ, the code is the subject of a finding against T-AGT01-02 or T-CH01-01, not this revision.
- R2. `agent:not_request_party` is a settable rule code that no guard passes to `god_set_aside` until agt01-inbox-setaside is settled. Until then a GOD act cannot let a person who is not a party withdraw, grant or decline a request. This is the same limit that revision v0.27.4 Q10 accepted for `request_own_grant` and `not_request_granter`.

## 6. Review history

Candidate 1 (this commit): drafted by the analyst session of 2026-12-09. Review rounds follow on this branch.
