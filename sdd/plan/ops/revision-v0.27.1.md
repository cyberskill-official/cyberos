---
id: REV-SDD-027-1
title: Revision v0.27.1 - change manifest (six more session-only acts; the channel of a GOD act's operation)
date: 2026-12-08
status: package candidate 1, for review rounds and Gate 1; not approved
derives_from: DEC-439 (Stephen: "Both, via revision (Recommended)"); DEC-384 (Gate 1 of revision v0.27, SDD-CH-01); DEC-415 (Gate 1 of revision v0.26.8, REQ-CH-06 as qualified); DEC-433; DEC-427 (the GOD developer mode direction); PRG-2842 (ch01-session-setaside-mechanism); the independent agent review of lane 1's T-CH01-01 (reported by the coordinator on 2026-12-08)
owner: Stephen Cheng (Gate 1); Claude (analyst, draft)
branch: analyst/revision-v0.27.1-2026-12-08
---

# Revision v0.27.1 - six more session-only acts

A paired credential (the CLI or MCP token on a device) can do every act its person can do, except the approvals of REQ-CH-06. Two gaps follow. First, it can make a workstation pairing code, so a stolen token makes a device token that stays valid after the paired credential is revoked or expires. Second, it can hand over the owner role, appoint an approver, admit a person, end an admission or switch a module, with no browser session. Stephen chose to close both by a revision (DEC-439). This package makes those six acts session-only with the mechanism that REQ-CH-06 already states. It also states how a GOD act's operation gets its channel, because the build passes none today. Every new sentence follows ASD-STE100 (DEC-410).

## 1. Changes to the approved subject

| File | Change | Source |
|---|---|---|
| `sdd/specs/sdd-first-gui/spec.md` | version 0.29. REQ-CH-06: one passage after the list of S's session-only acts names the six acts, makes their routes approval routes, and makes their functions refuse another channel with `approval_needs_session`; a GOD act runs a function that refuses with `approval_needs_session` only when the act names that code, and never runs a function that refuses with `god:session_only`. AC-CH-01: one sentence (SPEC v0.29). §16: the line "Decided for SPEC v0.29". §17: one traceability row | DEC-439 |
| `sdd/plan/adr/ADR-017-access-channels.md` | status: point 4 also qualified by revision v0.27.1; derives_from adds DEC-439. Point 4: the six acts join the approval routes and the list of functions; `p_channel` has no default; new sentences on the channel of an act's operation | DEC-439; section 3, Q3, Q5 |
| `sdd/plan/plan.md` | version 0.34 (derives from spec v0.29). §1: one order bullet for revision v0.27.1. §6 row CH-01: the six acts, the act's channel and the call with no channel. §25: the paragraph "Revision v0.27.1" | DEC-439 |
| `sdd/tasks/tasks.md` | version 0.34 (derives from spec v0.29 and plan v0.34). §1: the row "v0.27.1 package". T-CH01-01: the six functions gain `p_channel`, their routes are marked, `p_channel` has no default, `god_run_operation` passes the channel explicitly | DEC-439 |

The characters § and — stay as the fixed tokens these files already use.

Not changed: the constitution, the architecture, the baselines, every ADR other than ADR-017, and every requirement, criterion, plan row and task not named above. The §3 permission rows of the six acts do not change; REQ-CH-06 states the channel rule for each of them. No file under `app/` or `sdd/tools/` changes in this package.

## 2. The exact changed text

Spec REQ-CH-06, the passage added after "and turning remote MCP, the update check or the entitlement fetch on.":

> (P; revision v0.27.1, DEC-439) Six more acts are session-only, so that a paired credential that leaks cannot keep access after its revocation and cannot move authority: making a workstation pairing code (`create_pairing_code`), handing over the organization owner role (`hand_over_org_admin`), admitting a person (`admit_user`), ending a person's admission (`end_admission`), appointing a project's approver (`appoint_approver`) and switching a module on or off (`set_module_state`). Their routes are approval routes. The functions behind them refuse another channel with `approval_needs_session`, as the function behind the approval of a GOD act does. A GOD act runs a function that refuses with `approval_needs_session` only when the act names that code among its rule codes, and it never runs a function that refuses with `god:session_only` (revision v0.27.1).

Spec AC-CH-01, the sentence added at the end of its text:

> (SPEC v0.29) Also: a paired and an agent-account credential are refused `approval_needs_session` when they make a workstation pairing code, hand over the owner role, admit a person, end an admission, appoint an approver or switch a module; a GOD act that does not name `approval_needs_session` does not run a function that refuses with that code.

ADR-017 point 4, the sentence added at its end:

> The channel of an act's operation (revision v0.27.1): `god_run_operation` passes `p_channel` explicitly to a function that takes it. It refuses an act whose operation is a function that refuses with `god:session_only`, with that code, so no act runs those functions. It passes `session` to a function that refuses with `approval_needs_session` only when the act names `channel:approval_needs_session` among its rule codes, and otherwise refuses with that code before the function runs; the act's entry in the GOD record then names the code set aside. How a used act sets aside `approval_needs_session` of `approve_god_act`, `create_direction_token` and `revoke_direction_token`, which no act runs, stays open (ch01-session-setaside-mechanism).

ADR-017 point 4 also adds the six acts to its two lists, and says that `p_channel` has no default, "so a call that names no channel fails". The spec's §16 line, plan §1, plan row CH-01, plan §25, tasks §1 and T-CH01-01 say the same in their own words; `git diff origin/impl/first-wave -- sdd/specs sdd/plan/plan.md sdd/plan/adr sdd/tasks` on this branch shows every changed line.

## 3. Questions for Gate 1

Each question has options, the main trade-off of each, and a recommendation. The text of section 2 carries the recommendations. Another answer makes a new candidate.

### Q1. Open spec debts block the verdict row (blocking)

`status.py` check 9e fails a gate verdict row while any `spec-debt-*` item is open. Five are open: `spec-debt-DEC-433` to `spec-debt-DEC-437`. Each of their decisions says that the GOD developer mode package (SDD-GOD-03) states it. The open item `revision-db1-11-lock` (DEC-421: `end_admission` locks the person's projects) is also due "the next revision", and it is not a spec debt, so it does not block.

- A. Candidate 2 of this package also states the five debts, as built, and DEC-421's lock. This is the v0.28 precedent: v0.28 stated DEC-422 and DEC-426 that the GOD draft had planned, and the GOD draft then dropped them. Trade-off: a larger package and more review rounds, but SDD-CH-01 is not held behind SDD-GOD-03.
- B. This package waits and goes to Gate 1 together with SDD-GOD-03. Trade-off: no duplicated work, but T-CH01-01's six acts wait for the whole GOD developer mode revision, which still needs a baseline delta.
- C. Candidate 2 states the five debts only; DEC-421 waits for the next revision. Trade-off: as A, a little smaller.

Recommendation: A. The debts are short and already built (migrations 0160 to 0162), and `end_admission` is in this package already.

### Q2. The pairing code

A paired credential can make a workstation pairing code and so a device token (`cyb_`) that outlives the credential.

- A. `create_pairing_code` is session-only (the text, DEC-439). Trade-off: a person pairs a workstation only from the browser, as the devices page already does; the CLI cannot start a workstation pairing.
- B. The device is tied to the paired credential that made its code: the device token is refused once that credential is revoked or expired. Trade-off: the CLI can still pair a workstation, but a new column, a new state and a new check on every connector request.
- C. Both. Trade-off: the most work, for little more safety than A.

Recommendation: A. It is what Stephen chose, it adds no state, and the browser already offers the pairing.

### Q3. The channel of a GOD act's operation (pending ch01-session-setaside-mechanism, PRG-2842; part (a))

`god_run_operation` calls an act's operation with no channel, so the default `session` applies. An applied act whose operation is `gate1_approve`, `gate2_accept` or `register_service_identity` then passes `approval_needs_session` without naming that code, and the GOD record does not show that the rule was set aside. An unattended act applies at its proposal, from an agent's credential, so no session exists anywhere in that path.

- A. `god_run_operation` passes the channel explicitly; it refuses an act on a function that refuses with `god:session_only`; it passes `session` to a function that refuses with `approval_needs_session` only when the act names `channel:approval_needs_session`, and otherwise refuses (the text; the lane 1 reviewer's proposal). Trade-off: an act on an approval must name one more rule code, and the record shows it.
- B. The act's own channel: `session` when `approve_god_act` applies the act, the proposer's channel when an unattended act applies at its proposal. Trade-off: an attended act sets the channel rule aside with no code named, so the GOD record does not show it.
- C. Keep `session` for every act's operation, and state it: the act's approval, or the standing statement of an unattended act, counts as the session. Trade-off: no change to the build, but an agent's unattended act then makes or moves authority with no session and no named code.

Recommendation: A. Lane 1 already builds its fail-closed part (the refusal of the session-only functions in acts, and no reliance on the default).

Part (b): how a used act sets aside `approval_needs_session` of `approve_god_act`, `create_direction_token` and `revoke_direction_token`. No act runs these three, so part (a) does not reach them.

- A. The item stays open. Its due point moves to the SDD-GOD-03 package, which changes the act functions anyway. Until then no act sets aside the channel rule of these three. Trade-off: the rule is settable in the text but not yet in the build.
- B. This package names a declared operation whose applied act the bearer uses once in its own transaction, with the three functions as declared exceptions beside the job gate and `pair_device`. Trade-off: one more operation and three exceptions, for a use that lets an agent approve a GOD act.

Recommendation: A.

### Q4. `set_answerable_person`

REQ-CH-06 says that no GOD act runs `set_answerable_person`, and the function refuses another channel with `god:session_only`. Migration 0160 made it a declared GOD operation (DEC-433), so that its admission check can be set aside. Inside an act with the default channel it passes `god:session_only`. No act reaches it today, because `god_kind_named` refuses `service_identities` as a subject (0160, review H-2).

- A. Leave it to SDD-GOD-03, which makes `god:session_only` settable and lets an act run these functions (draft rows S40, A17, A23 and P9). Until then, Q3 A refuses an act on it with `god:session_only`, so the build is fail-closed. Trade-off: the declared operation cannot run until SDD-GOD-03.
- B. State now: it leaves the `god:session_only` set and refuses with `approval_needs_session`, which an act that names the code sets aside. Trade-off: it follows DEC-433 now, but SDD-GOD-03 rewrites the same sentences.
- C. Remove it from `god_operations()`; it keeps `god:session_only`. Trade-off: it follows REQ-CH-06 as approved, but it takes back the part of DEC-433 that lets an act set aside its admission check.

Recommendation: A.

### Q5. The default of `p_channel`

The functions that take `p_channel` default it to `session`, for internal callers and tests. A caller that forgets the channel is then treated as a session.

- A. No default: a call that names no channel fails (the text; the lane 1 reviewer's suggestion). Trade-off: every internal caller and test names the channel.
- B. Keep the default `session`. Trade-off: less change, but a missed channel opens an approval.

Recommendation: A.

### Q6. The code of `hand_over_org_admin`

No GOD act runs `hand_over_org_admin` today (it is declared outside `god_operations()`, category `owner`). Revision v0.26.8 gave such S acts the never-set-aside code `god:session_only`.

- A. `approval_needs_session`, as for the other five (the text; DEC-439 as the coordinator stated it). Trade-off: the code is settable in name only until SDD-GOD-03 lets an act change who is S (DEC-429), and then it fits.
- B. `god:session_only`, as `grant_god`. Trade-off: it matches v0.26.8 today, and SDD-GOD-03 makes that code settable anyway.

Recommendation: A.

### Q7. Other acts that move or keep authority

These functions are reachable from a paired credential and are not in the text. Each is an option; none is added without Stephen's answer.

| Function | What a stolen credential can do | Recommendation |
|---|---|---|
| `cancel_owner_recovery` | S's credential cancels the operator's owner recovery, so the attacker keeps the owner role | add |
| `designate_evidence_reviewer` | names the person who approves evidence in a project, as `appoint_approver` names the approver | add |
| `set_full_separation` | turns off "Require full separation", a review control | add |
| `add_member` | an approver adds an admitted person to a project; admission itself is session-only by this package | do not add |
| `set_authorization` | an approver pauses or resumes a package's authorization; the Gate 1 verdict that grants it is already session-only | do not add |
| `revoke_paired_credential`, `revoke_device`, `remove_member`, `remove_member_by_owner` | take authority away; a person must be able to revoke a credential from that credential | do not add |
| `save_provider_key` (the organization's key) | S's credential replaces the organization's AI key; this moves no authority, but it can redirect AI traffic | ask in the next security batch |

Recommendation: add the first three, with the mechanism of the six acts.

## 4. Where it lands, and the in-flight effect

SDD-CH-01 only: T-CH01-01. Lane 1 builds T-CH01-01 on the local branch `impl/sdd-ch-01` (PRG-2990 to PRG-2993, not merged). It builds the fail-closed part that the approved text settles already. The six acts, the explicit channel with the named code and the removal of the default wait for this Gate 1: in T-CH01-01's pull request when it has not merged yet, else in a later pull request under the same task. The routes of the six acts are `POST /api/v1/devices/pairing-codes`, `POST /api/v1/admin/owner/handover`, `POST /api/v1/admin/users`, `DELETE /api/v1/admin/users/[userId]/admission`, `POST /api/v1/projects/[projectId]/approver` and `PUT /api/v1/admin/modules/[module]`. Each of these paths has one method, so marking the path marks only the act.

Gate 1 scope: SDD-CH-01 (T-CH01-01 as changed).

## 5. Risks

The lane 1 agent review rated the six acts as they are now, without this package (an agent review, not a decision):

- `hand_over_org_admin`: high. S's paired credential, used by an agent that follows hostile text (R-57), can hand the root of authority to another account.
- `admit_user`: medium. It can admit an account that an attacker controls.
- `appoint_approver`: medium.
- `create_pairing_code`: medium. A paired credential can make a device token that outlives the credential.
- `end_admission`: low to medium. It can lock people out; `god:not_owner` protects S.
- `set_module_state`: low to medium.

After this package:

- No second person reads the package. An error that the agent review rounds miss reaches the build.
- A CLI or MCP client that calls one of the six routes gets `approval_needs_session` (403). No such client exists yet (T-CH01-04 and -05 are not built).
- Until SDD-GOD-03, no act runs `set_answerable_person` (Q4 A) and no act sets aside the channel rule of the three act functions (Q3 (b) A).

## 6. Package candidate hashes

SHA-256 of each changed approved file at the package commit, as `git show <commit>:<path> | shasum -a 256` computes it (the bytes of the committed file). The manifest is not hashed here; the progress row of the candidate gives its hash.

| File | SHA-256 |
|---|---|
| `sdd/specs/sdd-first-gui/spec.md` | 756312d08e93d5430685926ea854bfc768b6aff307d077ad7f943f5653f3d33a |
| `sdd/plan/plan.md` | a855710f11ad623a891a8d475dc533d1124187952aeb987411a3e0c5c2a09bcb |
| `sdd/tasks/tasks.md` | 33d93acef3d3bf1be906be7fe26c3229d3e22db774d6e192fc018611e38e9f31 |
| `sdd/plan/adr/ADR-017-access-channels.md` | f9e7fbd5a27615249113ad2b66d2b5eadb37cbc8674852bb35829bfdbb2cc778 |

## 7. Review history
