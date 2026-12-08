---
id: REV-SDD-027-1
title: Revision v0.27.1 - change manifest (ten more session-only acts; the channel of a GOD act's operation; five GOD spec debts and DEC-421's lock)
date: 2026-12-08
status: package candidate 14 (questions Q1 to Q7 answered by DEC-449, Q8 open; review rounds 1 to 12 answered, round 13 zero high or medium), for review rounds and Gate 1; not approved
derives_from: DEC-448 (Stephen: "Both, via revision (Recommended)"); DEC-449 (Stephen: "Accept all (Recommended)" for Q1 to Q7); DEC-421; DEC-434 to DEC-437; DEC-384 (Gate 1 of revision v0.27, SDD-CH-01); DEC-415 (Gate 1 of revision v0.26.8, REQ-CH-06 as qualified); DEC-433; DEC-427 (the GOD developer mode direction); PRG-2838 (opens ch01-session-setaside-mechanism); the independent agent review of lane 1's T-CH01-01 (reported by the coordinator on 2026-12-08); lane 1's build e16e86670 on impl/sdd-ch-01
owner: Stephen Cheng (Gate 1); Claude (analyst, draft)
branch: analyst/revision-v0.27.1-2026-12-08
---

# Revision v0.27.1 - ten more session-only acts

Numbers (DEC-178): this branch first recorded its decisions as DEC-444 to DEC-447 and its rows as PRG-3030 to PRG-3034. SDD-MERGE-01 PR 2 merged first and holds those numbers for other records. So the merge of impl/first-wave records them again as DEC-448 to DEC-451 and PRG-3054 to PRG-3058 (PRG-3059). This manifest uses the new numbers. The approved spec, plan, tasks and ADRs are not edited (C-13): where they cite DEC-444 or DEC-445, read DEC-448 or DEC-449.

A paired credential (the CLI or MCP token on a device) can do every act its person can do, except the approvals of REQ-CH-06. Two gaps follow. First, it can make a workstation pairing code. So a stolen token can make a device token that stays valid after the paired credential is revoked or expires. Second, it can hand over the owner role, appoint an approver, admit a person, end an admission or switch a module, with no browser session. Stephen chose to close both gaps by a revision (DEC-448). This package makes those six acts session-only, with the mechanism that REQ-CH-06 already states. It also states how a GOD act's operation gets its channel, because T-CH01-01 as first built passes none. Stephen then accepted the recommendations of Q1 to Q7 of section 3 (DEC-449). So the package also makes four more acts session-only (Q7), and it states five GOD spec debts as built and the lock of DEC-421 (Q1 A). Review round 10 found that the lock order of DEC-421 can deadlock. Q8 asks Stephen to confirm the corrected order. Every new sentence follows ASD-STE100 (DEC-410).

## 1. Changes to the approved subject

| File | Change | Source |
|---|---|---|
| `sdd/specs/sdd-first-gui/spec.md` | version 0.29. REQ-GOD-11: the channel guard beside the two declared exceptions. REQ-CH-06: one passage after the list of S's session-only acts. It names the six acts, makes their routes approval routes and makes their functions refuse another channel with `approval_needs_session`. A GOD act runs such a function only when the act names `channel:approval_needs_session`; that act's approval is as REQ-GOD-04 says. No GOD act runs a function that refuses with `god:session_only`. The approved sentence "Apart from the `god:session_only` refusal" also names the refusal of `hand_over_org_admin`. AC-CH-01: two sentences (SPEC v0.29). AC-89: the channel guard joins the declared exceptions, and `approval_needs_session` of `hand_over_org_admin`, which nothing sets aside (REQ-GOD-05, DEC-393). §16: the line "Decided for SPEC v0.29". §17: one traceability row (REQ-CH-06, REQ-GOD-11, AC-CH-01, AC-89) | DEC-448; Q3 |
| `sdd/specs/sdd-first-gui/spec.md` (DEC-449) | REQ-CH-06: four more acts (`cancel_owner_recovery`, `create_project`, `designate_evidence_reviewer`, `set_full_separation`), and only the writing method of a path that also has a read method is the approval route. AC-CH-01: the four acts, and the reads that still answer. REQ-GOD-02: the refusal of a person not admitted has `core:answerable_not_admitted`, which a GOD act may set aside (DEC-433). REQ-GOD-09 and AC-99: the token of a retired identity is not valid (DEC-434). REQ-GOD-05: the refusal with the cause `act-party` and the kinds no act names (DEC-435); a record of another project as a fact, also in the split rule (DEC-436); the admission check of `set_answerable_person` as an exception, and that function as a declared operation (DEC-433). REQ-GOD-11 (two places) and AC-89: that admission check asks `god_set_aside` (DEC-433). §16: three sentences. §17: one more row | DEC-449; DEC-433; DEC-435; DEC-436 |
| `sdd/plan/adr/ADR-017-access-channels.md` | status: point 4 also qualified by revision v0.27.1; derives_from adds DEC-448. Point 4: the six acts join the approval routes and the list of functions. The used-act sentence now covers `paired_not_god` and `approval_needs_session` of `approve_god_act`, `create_direction_token` and `revoke_direction_token`. New sentences state the channel of an act's operation, the check at the proposal and the rule that every call names the channel. "A GOD act approved in a session" becomes "a GOD act approved as REQ-GOD-04 says", the words of REQ-CH-06 | DEC-448; section 3, Q3, Q5 |
| `sdd/plan/adr/ADR-017-access-channels.md` (DEC-449) | derives_from adds DEC-449. Point 4: the four acts join the approval routes and the list of functions; the marking names the writing method of `/api/v1/projects` and `/api/v1/projects/[projectId]/evidence-reviewer` | DEC-449; Q7 |
| `sdd/plan/adr/ADR-013-team-size-review-rules.md` | status: amended by revision v0.27.1; derives_from adds DEC-421. Point 1: `end_admission` locks each project where the person has a current membership, in id order, after `god:record` and the `org_admins` rows and before the `users` row | DEC-421; Q1; Q8 |
| `sdd/plan/adr/ADR-016-god-record.md` | status: points 1a and 4 also qualified by revision v0.27.1; derives_from adds DEC-448. Point 1a, pairing: the act of `create_pairing_code` also names `channel:approval_needs_session`. Point 4: the channel guard is a declared exception to `god_set_aside`. Points 1, 3 and 4 (DEC-449, Q1): one settable code for the answerable person (DEC-433); the token of a retired identity is not_directable (DEC-434); `set_answerable_person` is a declared operation that no act reaches yet (DEC-433); the act of `record_override` names `C-06-membership` for a holder who is not a member (DEC-437); the cause `act-party` (DEC-435) and a record of another project (DEC-436); in the "Nor do" sentence and the exception of the never list, the admission check of `set_answerable_person` (DEC-433). Status: points 1, 1a, 3 and 4 | DEC-448; DEC-433 to DEC-437; Q1, Q3 |
| `sdd/plan/plan.md` | version 0.34 (derives from spec v0.29). §1: one order bullet for revision v0.27.1. §6 row GOD-05: the pairing act names the code. Row 89: the used-act mechanism is due with the SDD-GOD-03 package (Q3 (c)), and the test lists the channel guard beside the two declared exceptions. The summary row of the GOD record (§2 table) and §25 (Mechanism): the channel guard beside the two declared exceptions. Row CH-01: the ten acts, the act's channel, the check at the proposal and the call that names no channel. §25: the paragraph "Revision v0.27.1", with the four acts, the marked method and the lock of DEC-421; the v0.26.8 paragraph and row 89 name `set_answerable_person` as a declared operation whose admission check asks `god_set_aside` (DEC-433) | DEC-448; DEC-449 |
| `sdd/tasks/tasks.md` | version 0.34 (derives from spec v0.29 and plan v0.34). §1: the row "v0.27.1 package". T-CH01-01: the ten functions gain `p_channel` and their routes are marked, with the method for the two shared paths; `end_admission` locks each project where the person has a current membership (DEC-421); `god_run_operation` gives the channel explicitly; `propose_god_act` refuses at the proposal; which codes only a used act sets aside, and that nothing sets aside `approval_needs_session` of `hand_over_org_admin`; plan rows GOD-05 and 89 and the test files of the GOD acts join it. T-GOD02-04a: the declaration test lists the channel guard (built by T-CH01-01). T-GOD02-09: DEC-433 and DEC-434 as built (migrations 0160 and 0161), in its parts (2), (5) and (7) | DEC-448; DEC-449 |

The characters § and — stay as the fixed tokens these files already use.

Not changed: the constitution, the architecture, the baselines, every ADR other than ADR-013, ADR-016 and ADR-017, and every requirement, criterion, plan row and task not named above. REQ-GOD-05's never-set-aside list stays as it is, and the general path of `god_set_aside` stays as it is; REQ-GOD-05 gains the two narrowings of DEC-435 and DEC-436 and the statements of DEC-433, which the build has already. The §3 permission rows of the ten acts do not change, because REQ-CH-06 states the channel rule for each of them. The §3 row "Switch a module on or off" still lets a GOD holder who is not S switch a module by a GOD act; that act now names `channel:approval_needs_session` too (ADR-017 point 4). No file under `app/` or `sdd/tools/` changes in this package. ADR-016's Context sentence "`record_override` refuses a non-holder, a non-member and any other rule" describes the schema snapshot before the GOD acts, so it stays true; DEC-437 goes in point 4. The GOD developer mode draft (sdd/plan/ops/revision-god-dev-mode-draft.md) planned the same five debts in its rows A18 to A21, A24, S47 and T8; when this package passes Gate 1, that draft drops those rows, as it did after revision v0.28.

## 2. The exact changed text

Section 2 carries the recommendations of Q1 to Q7, which Stephen accepted (DEC-449). Section 2 also carries Q8 A, which waits for Stephen's answer.

Spec REQ-CH-06, the passage added after "and turning remote MCP, the update check or the entitlement fetch on.":

> (P; revision v0.27.1, DEC-448, DEC-449) Ten more acts are session-only. As a result, a paired credential that leaks cannot keep access after its revocation. It also cannot hand over the owner role, admit a person or appoint an approver. The ten acts are making a workstation pairing code (`create_pairing_code`), handing over the organization owner role (`hand_over_org_admin`), admitting a person (`admit_user`), ending a person's admission (`end_admission`), appointing a project's approver (`appoint_approver`), switching a module on or off (`set_module_state`), cancelling a pending owner recovery (`cancel_owner_recovery`), creating a project (`create_project`), designating a project's evidence reviewer (`designate_evidence_reviewer`) and turning "Require full separation" on or off (`set_full_separation`). Their routes are approval routes. In this requirement, an approval route is a route that refuses any bearer, also the credential of an agent that REQ-GOD-02 accepts on other routes. When the path of such a route also has a read method, as `/api/v1/projects` and `/api/v1/projects/[projectId]/evidence-reviewer` have, only the writing method is the approval route. The functions behind them refuse another channel with `approval_needs_session`, as the function behind the approval of a GOD act does. A GOD act runs a function that refuses with `approval_needs_session` only when the act names that code, `channel:approval_needs_session`, among its rule codes. That act's approval is as REQ-GOD-04 says. No GOD act changes who is S, so nothing sets aside the refusal of `hand_over_org_admin` (REQ-GOD-05, DEC-393). No GOD act runs a function that refuses with `god:session_only` (revision v0.27.1).

Spec AC-CH-01, the sentences added at the end of its text:

> (SPEC v0.29) Also: a paired and an agent-account credential are refused `approval_needs_session` when they make a workstation pairing code, hand over the owner role, admit a person, end an admission, appoint an approver, switch a module, cancel an owner recovery, create a project, designate an evidence reviewer or set full separation. They still read the project list and a project's evidence reviewer. A GOD act that does not name `channel:approval_needs_session` does not run a function that refuses with that code.

Spec AC-89, the words added after "`revoke_direction_token` (REQ-GOD-05; revision v0.26.8),":

> and except the channel guard of a function that a GOD act runs as its operation, which `god_run_operation` sets aside by the channel it gives and which the test lists by its code and by the function lists of `channels.ts` (ADR-017 point 4; revision v0.27.1), and except `approval_needs_session` of `hand_over_org_admin`, a function that no GOD act runs, so nothing sets that code aside (REQ-GOD-05, DEC-393; revision v0.27.1),

ADR-017 point 4, the sentences that replace the approved last sentence ("`approval_needs_session` and `paired_not_god` are ordinary rule codes ... nothing else lifts them."):

> `approval_needs_session` and `paired_not_god` are ordinary rule codes (v0.8 proposal 12): a GOD act approved as REQ-GOD-04 says may set either aside for one named subject. For `paired_not_god`, and for `approval_needs_session` of `approve_god_act`, `create_direction_token` and `revoke_direction_token`, which no act runs, the bearer then uses that applied act once in its own transaction, as ADR-016 point 1a's used act. How it does this is open (ch01-session-setaside-mechanism). That item is due with the SDD-GOD-03 package. Until that package, nothing sets aside `approval_needs_session` of `hand_over_org_admin`, because no GOD act does the owner's handover (REQ-GOD-05, DEC-393); that package states whether this changes (DEC-427). For a function that an act runs as its operation, the act sets `approval_needs_session` aside as it applies (revision v0.27.1). `god_run_operation` gives an operation that takes `p_channel` its channel explicitly. That channel replaces any `p_channel` in the act's arguments. The channel is `session` when the act names `channel:approval_needs_session` among its rule codes. Else the channel is `agent`. The two-argument `is_current_god` reads `agent` as it reads `session`, so the channel `agent` changes only the channel guard. A function that refuses with `god:session_only` always gets `agent`, so no act runs it. The function then raises its own refusal, and `god_run_operation` passes it on as the operation's refusal. So `god_run_operation` raises no new code. The function's channel guard does not call `god_set_aside`, and the test of plan row 89 lists that guard by its code and by the function lists of `channels.ts`. `propose_god_act` checks the same rule at the proposal. It refuses an act whose operation refuses with `god:session_only`. It also refuses an act whose operation refuses with `approval_needs_session` when the act does not name that code. Each refusal is `core:input_shape`, and its detail names the cause. `channels.ts` declares the approval functions and, as a part of that list, the functions that refuse with `god:session_only`. The other approval functions refuse with `approval_needs_session`. A test keeps `god_run_operation`'s list of the functions that refuse with `god:session_only`, and the two lists of `propose_god_act`, equal to them. The pairing act of ADR-016 point 1a also names `channel:approval_needs_session`. Every call of a function that takes `p_channel` from the application (`app/src`) or from another SQL function names the channel. The transition client adds the reader's channel, and `god_run_operation` gives its own. A test fails a call from `app/src` that does not go through the transition client, and a call from a SQL function that names no channel. Tests and the scripts under `app/scripts` may use the default `session` (revision v0.27.1). Nothing else lifts these codes.

ADR-016 point 4, the sentences added at its end:

> As the guards of the job routes' gate and of `pair_device` do not call `god_set_aside`, the channel guard of a function that an act runs as its operation does not call it. `god_run_operation` sets it aside by the channel it gives. The test lists it by its code and by the function lists of `channels.ts` (ADR-017 point 4; revision v0.27.1). The channel guard of `hand_over_org_admin` does not call `god_set_aside` either, and nothing sets it aside (REQ-GOD-05, DEC-393). The test lists it by function (revision v0.27.1).

Plan row 89, the words added after "are listed as the two declared exceptions, by function,":

> and the channel guard of a function that an act runs as its operation, which does not call `god_set_aside` because `god_run_operation` sets it aside by the channel it gives, is listed by its code and by the function lists of `channels.ts` (ADR-017 point 4; revision v0.27.1), and the channel guard of `hand_over_org_admin`, which nothing sets aside (REQ-GOD-05, DEC-393), is listed by function (revision v0.27.1),

The function raises its own refusal, so `god_run_operation` raises no new code, and the never-set-aside lists of REQ-GOD-05, ADR-016 point 4 and plan row 89 do not change. The channel guard does not call `god_set_aside`, and nothing sets aside `approval_needs_session` of `hand_over_org_admin`. So AC-89's test lists the operation's channel guard by its code and by the function lists of `channels.ts`, and the guard of `hand_over_org_admin` by function, beside the two declared exceptions, the job gate and `pair_device`. REQ-GOD-11, plan §25 (Mechanism), the plan's summary row of the GOD record and T-GOD02-04a name it beside those two.

Spec REQ-GOD-02, the sentences that replace "the refusal of a person not admitted has a new `god:` code" (DEC-433):

> (Revision v0.27.1, DEC-433, as built in migration 0160) The refusal of a person not admitted has `core:answerable_not_admitted`, the code of the same rule at registration, which a GOD act may set aside. No act reaches `set_answerable_person` until the SDD-GOD-03 package.

Spec REQ-GOD-05, the words added after "the statement naming that row;" (DEC-435):

> (revision v0.27.1, DEC-435) a GOD delete of a person whom a GOD act or a direction token names, or a delete whose dependents include such a person, is refused the same way, with the cause `act-party`; no act changes or deletes `god_acts` or `god_direction_tokens`, which are, with `god_record`, the kinds no act names;

Spec REQ-GOD-05, the sentences added before its references (DEC-436):

> (P; revision v0.27.1, DEC-436) A record of another project is a fact. When an operation names one (the revision and runs of `submit_delivery`, the previous handoff of `record_handoff`, the cited run of `gate2_accept`, the report upload of `record_independent_review`, the override of `gate_override_rule`), the answer is the answer for a missing record. Its code is declared not a rule (for example `sdd:run_not_of_project`), and no act sets it aside, so the answer shows no id of another project. A record of another package of the same project stays a rule that a GOD act may set aside.

ADR-016 point 1, the sentences that replace "It refuses anyone but S and a person not admitted with two new `god:` codes ... stays settable." (DEC-433):

> It refuses anyone but S with a `god:` code. It refuses a retired identity with `god:identity_retired`, and a channel other than `session` with `god:session_only`. These `god:` codes are on the never list, because only S changes who directs an identity's acts, as only S grants the role. (Revision v0.27.1, DEC-433, as built in migration 0160) The answerable person must be an admitted person. `register_service_identity` and `set_answerable_person` refuse one who is not with one code, `core:answerable_not_admitted`, which a GOD act may set aside. That the person exists and is a person, not a service identity, is a fact of the data: both functions refuse it first with `core:answerable_not_person`, a not-a-rule code. `god:new_answerable_not_admitted` is no longer raised and leaves the never list.

ADR-016, the words added to the `may_direct` sentence (DEC-434):

> ; no person while the identity is retired (revision v0.27.1, DEC-434, as built in migration 0161). So the token of a retired identity is not_directable.

ADR-016 point 4, the sentence added after the gates' one-override rule (DEC-437):

> When the GOD holder is not a member of the project, the act of `record_override` also names `C-06-membership`, so the membership check of `record_override` is set aside and the act applies (revision v0.27.1, DEC-437, as built by PR #660).

ADR-013 point 1, the words that replace ", so the admission end of T-KEYS01-06 needs no lock here;" (DEC-421), up to the next writer, `declare_contribution`:

> . (Revision v0.27.1, DEC-421) But the admission end (`end_admission`) locks each project where the person has a current membership. It locks them in id order, so two calls that lock the same projects take them in one order. It takes them after `god:record` and the `org_admins` rows, and before the `users` row and its refusal checks (revision v0.27.1, question Q8). `appoint_approver`, `add_member` and `designate_evidence_reviewer` lock the project and then the `users` row. So this order agrees with theirs, and the calls cannot deadlock. These locks also make sure that nobody appoints the person approver while their admission ends.

ADR-017 point 4 also adds the ten acts to its two lists, and the marking of the method. The spec's §16 line, ADR-016 point 1a, plan §1, plan rows GOD-05 and CH-01, plan §25, tasks §1 and T-CH01-01 say the same in their own words. `git diff origin/impl/first-wave -- sdd/specs sdd/plan/plan.md sdd/plan/adr sdd/tasks` on this branch shows every changed line.

## 3. Questions for Gate 1

Answered for Q1 to Q7: Stephen accepted every recommendation (DEC-449, "Accept all (Recommended)"). This is not the Gate 1 verdict. The questions stay here as asked; the text of section 2 carries the answers.

### Q1. Open spec debts block the verdict row (blocking)

`status.py` check 9e fails a gate verdict row while any `spec-debt-*` item is open. It reads the open debts before the tokens of the verdict row, so an earlier row must resolve each debt. Six are open now. `spec-debt-DEC-448` is this package's own: the progress row of this candidate resolves it, as PRG-2838 did for v0.26.8. The other five, `spec-debt-DEC-433` to `spec-debt-DEC-437`, each say that the GOD developer mode package (SDD-GOD-03) states them. The open item `revision-db1-11-lock` (DEC-421: `end_admission` locks the person's projects) is due "the next revision" too. It is not a spec debt, so it does not block.

- A. A later candidate also states the five debts as built, and DEC-421's lock. This is the v0.28 precedent: v0.28 stated DEC-422 and DEC-426, which the GOD draft had planned, and the GOD draft then dropped them. Trade-off: a larger package and more review rounds, but SDD-CH-01 does not wait for SDD-GOD-03.
- B. This package waits and goes to Gate 1 together with SDD-GOD-03. Trade-off: no work is done twice, but T-CH01-01's six acts wait for the whole GOD developer mode revision, which still needs a baseline delta.
- C. A later candidate states the five debts only, and DEC-421 waits for the next revision. Trade-off: as A, a little smaller.

Recommendation: A. The five debts are short, and most are built already: DEC-433 in migration 0160, DEC-435 in 0158 (the cause `act-party`), DEC-436 as its row says, and DEC-437 in the application (PR #660, `godActs.ts`). That candidate checks DEC-434 against the build. `end_admission` is in this package already. Until Stephen answers, section 2 does not carry these texts.

### Q2. The pairing code

A paired credential can make a workstation pairing code, and with it a device token (`cyb_`) that outlives the credential.

- A. `create_pairing_code` is session-only, through an approval route (the text, DEC-448). Trade-off: a person pairs a workstation only from the browser, as the devices page already does. The CLI cannot start a workstation pairing.
- B. The device is tied to the paired credential that made its code, and the device token is refused once that credential is revoked or expired. Trade-off: the CLI can still pair a workstation, but this needs a new column, a new state and a new check on every connector request.
- C. Both. Trade-off: the most work, for little more safety than A.

Recommendation: A. It is what Stephen chose, it adds no state, and the browser already offers the pairing.

### Q3. The channel of a GOD act's operation (open item ch01-session-setaside-mechanism, opened in PRG-2838)

T-CH01-01 as first built (PRG-2990) calls an act's operation with no channel, so the default `session` applies. An applied act whose operation is `gate1_approve`, `gate2_accept` or `register_service_identity` then passes `approval_needs_session` without naming that code, and the GOD record does not show that the rule was set aside. The same holds for `retire_service_identity` and `rotate_service_credential`.

Lane 1's build e16e86670 on `impl/sdd-ch-01` (not merged) already fails closed here, in another form: `god_run_operation` itself refuses an operation of S's four session-only functions with `god:session_only`, refuses an approval function with `approval_needs_session` when the act does not name the code, and else passes `session`. It has no check for unattended acts. The text of section 2 asks for a different form: `god_run_operation` gives the channel and the function raises its own refusal. With this Gate 1, T-CH01-01 changes the build to the text, or Stephen accepts the build's form (part (a) option B).

Part (a), who raises the refusal:

- A. `god_run_operation` gives the channel `session` when the act names `channel:approval_needs_session`, else `agent`, and `agent` always for a function that refuses with `god:session_only`. The function raises its own refusal (the text). Trade-off: one place for each refusal, the function's own; T-CH01-01 changes e16e86670's `god_run_operation`.
- B. `god_run_operation` raises the two codes itself and passes `session` (e16e86670). Trade-off: no change to the build, but each code then has two raisers, and REQ-GOD-05 must then name `god_run_operation` as a raiser of a `channel:` code.
- C. Keep the call with no channel, and state it. Trade-off: no change to T-CH01-01 as first built, but an act gets through with no named code.

Recommendation: A.

Part (b), an unattended act (an agent's act that applies at its proposal, from the agent's credential, under the standing statement of its grant). No person approves it in a session.

- A. An unattended act never sets aside `approval_needs_session`: its operation always gets `agent`. Trade-off: an agent cannot run these six acts, a gate verdict or the register of an identity unattended. But REQ-CH-06 says "that act's own approval is as REQ-GOD-04 says", REQ-AGT-03 and ADR-019 let an unattended act do what a grant allows, and baseline D-065 and v0.8 proposal 12 make this an ordinary rule. So A narrows approved text and needs a baseline delta.
- B. An unattended act that names the code may run the function, as any act that names the code (the text). Its approval is as REQ-GOD-04 says. Trade-off: an agent with a standing grant can admit a person or approve a gate with no session, and the GOD record shows the code it set aside. ADR-017's words "a GOD act approved in a session" become "a GOD act approved as REQ-GOD-04 says", which are the words of REQ-CH-06.

Recommendation: B. It follows the baseline and REQ-CH-06 as approved. Stephen can choose A with a baseline delta.

Part (c), how a used act sets aside `approval_needs_session` of `approve_god_act`, `create_direction_token` and `revoke_direction_token`. No act runs these three, so parts (a) and (b) do not reach them. The item's due point was "before T-CH01-01 starts", and T-CH01-01 is built (PRG-2990), so the item is overdue.

- A. The item stays open, due with the SDD-GOD-03 package, which changes the act functions anyway (plan row 89 says so in the text). Until then no act sets aside the channel rule of these three. Trade-off: the rule is settable in the text, but not yet in the build.
- B. A declared operation whose applied act the bearer uses once in its own transaction, with the three functions as declared exceptions beside the job gate and `pair_device`. Trade-off: one more operation and three exceptions, so that an agent can approve a GOD act.
- C. One `god_set_aside` call for this code alone in each of the three functions (revision v0.26.8, reading 15). Trade-off: `god_set_aside` reads an act that applies in the current transaction. A bearer's call of `approve_god_act` has no such act, so this works only with B's used act under it.

Recommendation: A, with the due point moved to the SDD-GOD-03 package.

Part (d), the check at the proposal:

- A. `propose_god_act` refuses, with `core:input_shape` and a detail that names the cause, an act whose operation refuses with `god:session_only`, and an act whose operation refuses with `approval_needs_session` when the act does not name the code (the text). Trade-off: one more check, but a person never approves an act that cannot apply.
- B. No check at the proposal. Trade-off: less code, but such an act fails only as it applies, after a person approves it.

Recommendation: A.

### Q4. `set_answerable_person`

REQ-CH-06 says that no GOD act runs `set_answerable_person`, and the function refuses another channel with `god:session_only`. Migration 0160 made it a declared GOD operation (DEC-433), so that an act can set aside its admission check. With the call that has no channel (T-CH01-01 as first built), it passes `god:session_only` inside an act. No act reaches it today, because `god_kind_named` refuses `service_identities` as a subject (0160, review H-2).

- A. Leave it to SDD-GOD-03, which makes `god:session_only` settable and lets an act run these functions (draft rows S40, A17, A23 and P9). Until then, ADR-017 point 4 gives it `agent`, and `propose_god_act` refuses such an act, so the build is fail-closed. Trade-off: the declared operation cannot run until SDD-GOD-03.
- B. State now that it leaves the `god:session_only` set and refuses with `approval_needs_session`. Trade-off: it follows DEC-433 now, but SDD-GOD-03 rewrites the same sentences.
- C. Remove it from `god_operations()`, and it keeps `god:session_only`. Trade-off: it follows REQ-CH-06 as approved, but it takes back the part of DEC-433 that lets an act set aside its admission check.

Recommendation: A.

### Q5. A call that names no channel

The build gives `p_channel` the default `session`, for internal callers and tests. In the build, `p_channel` comes last, after parameters that have defaults (for example `gate1_approve` after `p_override` and `p_rationale`). A caller that forgets the channel is treated as a session.

- A. Keep the default. Every call from the application (`app/src`) or from another SQL function names the channel: the transition client adds the reader's channel, and `god_run_operation` gives its own. A test fails such a call that names none. Tests and `app/scripts` may use the default (the text). Trade-off: no change of signatures and no change to tests or scripts; the test, not the database, catches a missed channel in the application.
- B. The default becomes null, and each function refuses a null channel with a new declared not-a-rule code. Trade-off: the database fails closed with no change of parameter order, but one new code, and every test and script that calls these functions with no channel changes (for example `app/scripts/bootstrap-demo.sql`, which calls `admit_user` with four arguments).
- C. No default, with `p_channel` moved before the parameters that have defaults. Trade-off: fail-closed, but every signature and every positional caller changes.

Recommendation: A. The functions are granted to the service role only, and lane 1's build e16e86670 adds the channel in one place (`app/src/db/channel.ts`).

### Q6. The code of `hand_over_org_admin`

No GOD act runs `hand_over_org_admin` today. It is declared outside `god_operations()`, in the category `owner`. Revision v0.26.8 gave such S acts the never-set-aside code `god:session_only`.

- A. `approval_needs_session`, as for the other five (the text; DEC-448 as the coordinator stated it). REQ-GOD-05 and DEC-393 say that no GOD act does the owner's handover, so the text says that nothing sets this code aside until the SDD-GOD-03 package (ADR-017 point 4, AC-89, T-CH01-01). Trade-off: the code is ordinary in name but not settable until SDD-GOD-03 lets an act change who is S (DEC-427), and then it fits. REQ-CH-06's sentence "a GOD act may set them aside" then has this one more exception, which REQ-GOD-05 already makes.
- B. `god:session_only`, as `grant_god`. Trade-off: it matches v0.26.8 today, and SDD-GOD-03 makes that code settable anyway.

Recommendation: A.

### Q7. Other acts that move or keep authority

A paired credential can reach these functions, and the text does not name them. Each is an option. None is added without Stephen's answer.

| Function | What a stolen credential can do | Recommendation |
|---|---|---|
| `cancel_owner_recovery` | S's credential cancels the operator's owner recovery, so the attacker keeps the access of S's credential. It is a declared GOD operation until SDD-GOD-03; then DEC-429 keeps this cancel outside GOD acts, and Q6's code question applies | add, with `approval_needs_session` |
| `create_project` | makes a project and names its approver, as `appoint_approver` names one. Its path `/api/v1/projects` also has a GET, which the tool `projects_list` uses (lane 1's build e16e86670), and the marking works by path, so the GET would refuse every bearer and a tool would name an approval route (ADR-017 point 3), unless the marking learns methods | add, with a method on the marking |
| `designate_evidence_reviewer` | names the person who approves evidence in a project. Its path `/api/v1/projects/[projectId]/evidence-reviewer` also has a GET, and the marking works by path, so the GET would refuse every bearer too, unless the marking learns methods | add, with a method on the marking |
| `set_full_separation` | turns off "Require full separation", a review control | add |
| `set_maintenance` | starts a maintenance window, which stops other people's work; it moves no authority | do not add |
| `add_member` | an approver adds an admitted person to a project; admission itself is session-only by this package | do not add |
| `set_authorization` | an approver pauses or resumes a package's authorization; the Gate 1 verdict that grants it is already session-only | do not add |
| `revoke_paired_credential`, `revoke_device`, `remove_member`, `remove_member_by_owner` | take authority away; a person must be able to revoke a credential from that credential | do not add |
| `save_provider_key` (the organization's key) | S's credential replaces the organization's AI key; this moves no authority, but it can send AI traffic to another account | ask in the next security batch |

Recommendation: add the first four.

### Q8. The lock order of `end_admission` (opened by review round 10, after DEC-449)

DEC-421, as recorded, says that `end_admission` locks the person's projects "after god:record and the org_admins and users rows, before the refusal checks". The build of `end_admission` locks the `users` row for update (migration 0158). `appoint_approver`, `add_member` and `designate_evidence_reviewer` lock the project for update and then the `users` row for share (migration 0156). With the order of DEC-421, a concurrent `end_admission` and `appoint_approver` on the same person and project can deadlock, and PostgreSQL then stops one with an error that is not a declared answer.

- A. `end_admission` locks `god:record`, the `org_admins` rows, each project where the person has a current membership in id order, and then the `users` row (the text). A test runs the calls at the same time. Trade-off: it moves one step of DEC-421, but its aim (no approver appointment while the admission ends) stays, and no deadlock is possible.
- B. Keep the order of DEC-421, and retry on a deadlock. Trade-off: the order stays as recorded, but a retry is new code and a deadlock still costs a failed attempt.

Recommendation: A. The analyst asks Stephen to confirm it with the Gate 1 verdict. The analyst records his answer as a decision, and ADR-013 point 1, plan §25 and T-CH01-01 then cite that decision next to DEC-421.

## 4. Where it lands, and the in-flight effect

SDD-CH-01 only: T-CH01-01. Lane 1 builds T-CH01-01 on the local branch `impl/sdd-ch-01` (PRG-2990 to PRG-2994, not merged). Its build e16e86670 has the fail-closed part of Q3 in the form of Q3 (a) B; Q3 (a) says how T-CH01-01 changes it after this Gate 1. The six acts and the rest of ADR-017 point 4 wait for this Gate 1. They go in T-CH01-01's pull request when that has not merged yet, else in a later pull request and a later migration under the same task. The routes of the first six acts are `POST /api/v1/devices/pairing-codes`, `POST /api/v1/admin/owner/handover`, `POST /api/v1/admin/users`, `DELETE /api/v1/admin/users/[userId]/admission`, `POST /api/v1/projects/[projectId]/approver` and `PUT /api/v1/admin/modules/[module]`. Each of these paths has one method, so to mark the path marks only the act. The routes of the four acts of DEC-449 are `POST /api/v1/admin/owner/recovery/cancel`, `PUT /api/v1/admin/separation`, `POST /api/v1/projects` and `POST /api/v1/projects/[projectId]/evidence-reviewer`. The last two paths also have a GET (the project list and the read of the evidence reviewer), so the marking names the method. The lock of DEC-421 and the four acts go in T-CH01-01 too.

Gate 1 scope: SDD-CH-01 (T-CH01-01 as changed).

## 5. Risks

The lane 1 agent review rated the six acts as they are now, without this package. This is an agent review, not a decision:

- `hand_over_org_admin`: high. S's paired credential, used by an agent that follows hostile text (R-57), can hand the root of authority to another account.
- `admit_user`: medium. It can admit an account that an attacker controls.
- `appoint_approver`: medium.
- `create_pairing_code`: medium. A paired credential can make a device token that outlives the credential.
- `end_admission`: low to medium. It can lock people out; `god:not_owner` protects S.
- `set_module_state`: low to medium.

After this package:

- No second person reads the package. An error that the agent review rounds miss reaches the build.
- A CLI or MCP client that calls one of the ten routes gets `approval_needs_session` (403). No such client exists yet: T-CH01-04 and T-CH01-05 are not built.
- An agent with a standing grant can run one of these acts unattended when the act names `channel:approval_needs_session` (Q3 (b) B). The GOD record shows the code, and the grant's own limits apply.
- A GOD act of the kind `god_change` or `god_delete` writes the same rows as some of the six acts without calling their functions. This package does not change that path; REQ-GOD-05 and the act's own approval govern it.
- Until SDD-GOD-03, no act runs `set_answerable_person` (Q4 A), and no act sets aside the channel rule of the three act functions (Q3 (c) A).

## 6. Package candidate hashes

SHA-256 of each changed approved file at the package commit, as `git show <commit>:<path> | shasum -a 256` computes it (the bytes of the committed file). The manifest is not hashed here; the progress row of the candidate gives its hash.

| File | SHA-256 |
|---|---|
| `sdd/specs/sdd-first-gui/spec.md` | 6554b5613f8b7e7662cecf64e187878d68a1e27775dbe9ff0438a99a3a27688f |
| `sdd/plan/plan.md` | a80fe99282b103a931e4f2b1b709e3736e96f7afb98653586346cec0ce7fe666 |
| `sdd/tasks/tasks.md` | 53a7ec30d33c5579f4662132a3c3c408fc1d30a3393f2ca18e8ecbfbfdc2fb5c |
| `sdd/plan/adr/ADR-017-access-channels.md` | a76c5b0baf416d903545f623b4c83a6f9ea47983baad1756f47372bca30f0275 |
| `sdd/plan/adr/ADR-016-god-record.md` | 5be2192f45dfe0773d1ef0d15eb3ea6bb795d8fa5d6132881efe24a61c7006aa |
| `sdd/plan/adr/ADR-013-team-size-review-rules.md` | 2b7ea6362d77b8c165163b58a1ef7a9eac1ded2aa0eabdbb624864af89e6978c |

## 7. Review history

- Round 1 (independent agent review, candidate 1 at 52d875c46): 1 high, 7 medium, 11 low, answered in candidate 2. H1: an unattended act could lift the channel rule; the used-act sentence now covers only the three act functions, and Q3 (b) asks about unattended acts. M1: `god_run_operation` only gives a channel, so the refusal stays the function's. M2, M3: the "no default" text is replaced by "every call names the channel" in all places (Q5). M4: ADR-016 point 1a, plan row GOD-05 and T-CH01-01's files named; a later migration allowed. M5: plan row 89 names SDD-GOD-03. M6: the fail-closed part is described as in progress. M7: the declaration, the test and the replaced `p_channel` named. L1 to L11: spec-debt-DEC-448 in Q1; the built places of the debts; DEC-427 cited; Q7 extended; Q3 (c) option C; PRG-2838 and the overdue item; "sentences"; the qualified code in AC-CH-01; row CH-01 wording; short sentences; this section.
- Round 2 (independent agent review, candidate 2 at 9bd45ba9b): 0 high, 7 medium, 8 low, answered in candidate 3. M1: lane 1's build e16e86670 cited, and its form is Q3 (a) B. M2: the channel guard is a declared exception in AC-89, ADR-016 point 4 and plan row 89. M3: Q3 (b) A narrowed REQ-CH-06, REQ-AGT-03 and ADR-019; the text now carries B, and A needs a baseline delta. M4: one condition, "the act names the code". M5: T-CH01-01 says which codes only a used act sets aside, and that nothing sets aside `approval_needs_session` of `hand_over_org_admin`. M6: the `god_change` and `god_delete` path is a stated risk. M7: the check at the proposal (Q3 (d)) replaces the misleading refusal sentence. L1: section 2 says which recommendations it carries. L2: `retire_service_identity` and `rotate_service_identity` named (read `rotate_service_credential`, round 3 L4). L3: the act of `gate2_accept` is no longer singled out. L4: "these functions" replaced. L5: plan rows GOD-05 and 89 and the test files in T-CH01-01. L6: `cancel_owner_recovery` is a declared operation until SDD-GOD-03. L7: the DEC-448 row is committed in the records commit after the last review round. L8: sentences split, and "approval route" defined in REQ-CH-06.
- Round 3 (independent agent review, candidate 3 at 02c2be6ca): 0 high, 3 medium, 8 low, answered in candidate 4. M1: REQ-GOD-11, plan row 89, plan §25, the plan's summary row and T-GOD02-04a name the channel guard beside the two declared exceptions; the test lists it by its code and by the function lists of `channels.ts`. M2: ADR-017 point 4's used-act sentence covers `paired_not_god` again. M3: the call rule covers `app/src` and SQL functions; tests and `app/scripts` may use the default; Q5 A's trade-off says so. L1: the clause of row 89 moved after the list of codes. L2: the §17 row names REQ-GOD-11 and AC-89. L3: REQ-CH-06 names the code, not "such a function". L4: `rotate_service_credential`. L5: "T-CH01-01 as first built (PRG-2990)". L6: the DEC-448 row is committed with the records. L7: REQ-CH-06 says that an approval route refuses also an agent's credential. L8: ADR-016 point 4 split; the lists of ADR-017 named; the code's full name given once.
- Round 4 (independent agent review, candidate 4 at eaa46b7aa): 0 high, 1 medium, 7 low, answered in candidate 5. M1: `hand_over_org_admin` joins the functions that no act runs, in ADR-017 point 4, AC-89, plan row 89 and T-CH01-01; its code is settable only by a used act, due with SDD-GOD-03 (DEC-427); Q6 A says so. L1: "cannot move authority" replaced by the three acts. L2: plan §1, the tasks §1 row and T-GOD02-04a name the extra places, and T-CH01-01 builds the T-GOD02-04a part. L3: "an operation that takes `p_channel`". L4: the test fails a call from `app/src` that does not go through the transition client. L5: REQ-GOD-11's clause moved after DEC-368. L6: round 2 L2 corrected. L7: "As a result".
- Round 5 (independent agent review, candidate 5 at a9d01db01): 0 high, 2 medium, 4 low, answered in candidate 6. M1: nothing sets aside the channel rule of `hand_over_org_admin` until SDD-GOD-03 (REQ-GOD-05, DEC-393), in ADR-017 point 4, AC-89 and T-CH01-01; plan row 89 is back to its approved list; Q6 A says so. M2: Q7's `create_project` row names the GET of `/api/v1/projects` and `projects_list`, and recommends a method on the marking. L1: `is_current_god` reads `agent` as `session`. L2: Q3 (a) B's trade-off is a condition. L3: ADR-017's sentence of the functions that keep the code names `hand_over_org_admin`. L4: the call rule and AC-89 reworded.
- Round 6 (independent agent review, candidate 6 at 340a54e9e): 0 high, 2 medium, 4 low, answered in candidate 7. M1: REQ-CH-06 says that nothing sets aside the refusal of `hand_over_org_admin` (REQ-GOD-05, DEC-393). M2: REQ-GOD-11, plan row 89, plan §25 (Mechanism), the GOD summary row, ADR-016 point 4, T-GOD02-04a and T-CH01-01 name the channel guard of `hand_over_org_admin` as listed by function. L1: plan §25 gives the `god:session_only` rule. L2: section 1 and section 2 name the handover's code. L3: Q5 cites e16e86670 for `channel.ts`. L4: ADR-017 says that the `god:session_only` list is a part of the approval list.
- Round 7 (independent agent review, candidate 7 at ac9ce74f4): 0 high, 0 medium, 7 low, answered in candidate 8. L1: REQ-CH-06's approved sentence names the refusal of `hand_over_org_admin` as an exception. L2: the reason is "no GOD act changes who is S". L3: REQ-GOD-11, plan §25 and the GOD summary row say which guard each clause means. L4: ADR-016 point 4 names the two guards it compares with. L5: section 1 and section 2 updated. L6: `projects_list` is in e16e86670. L7: active voice; "already fails closed here".
- Round 8 (independent agent review, candidate 9 at 4c140e723): 0 high, 2 medium, 6 low, answered in candidate 10. M1: the section 2 quote of DEC-436 corrected. M2: every list of functions that call no `god_set_aside` or that are declared outside `god_operations()` now says that the admission check of `set_answerable_person` asks `god_set_aside` and that it is a declared operation (spec REQ-GOD-05, REQ-GOD-11, AC-89; ADR-016 point 4; plan row 89 and §25; T-GOD02-09). L1: ADR-016 points 1, 1a, 3 and 4. L2: plan §25 says ten acts. L3: the ADR-017 test reads the route and the method. L4: T-GOD02-09's sentence of `set_answerable_person` written again. L5: the split rule names the DEC-436 exception. L6: ADR-013 and REQ-GOD-05 sentences split; derives_from and the §16 count corrected.
- Round 9 (independent agent review, candidate 10 at 60a17dd69): 1 high, 0 medium, 6 low, answered in candidate 11. H1: REQ-GOD-02 states DEC-433 (the refusal of a person not admitted has `core:answerable_not_admitted`, which a GOD act may set aside), and §16, §17, plan §1, tasks §1 and section 1 name it. L1: T-GOD02-09 says that the three `god:` codes are on the never list. L2: REQ-GOD-05 and ADR-016 point 4 name two exceptions. L3: the tasks §1 row names ADR-016 point 3 and the spec requirements. L4: section 1 records every place of the round 8 fix. L5: the ADR-013 sentence ends before `declare_contribution`. L6: one parenthesis in plan row 89.
- Round 10 (independent agent review, candidate 11 at 93824bfea): 1 high, 1 medium, 7 low, answered in candidate 12. H1: the lock order of DEC-421 could deadlock against `appoint_approver` and `add_member`; the text now locks the projects before the `users` row, with a test, and Q8 asks Stephen to confirm. M1: T-GOD02-09 (7) leaves `set_answerable_person` out of `GOD_ACT_PATH_FUNCTIONS`, as built. L1: REQ-GOD-02 says that no act reaches `set_answerable_person` until SDD-GOD-03. L2: REQ-GOD-09 and AC-99 name a retired identity (DEC-434). L3: DEC-436 cites migrations 0156, 0158 and 0160. L4: section 1 says why ADR-016's Context sentence stays. L5: section 2 quotes REQ-GOD-02. L6: the §16 line names ADR-016 once. L7: plan row 89 has one exception per clause.
- Round 11 (independent agent review, candidate 12 at 933e81145): 0 high, 1 medium, 5 low, answered in candidate 13. The reviewer tried to refute the corrected lock order and found no cycle. M1: sections 1 and 3 said that Stephen accepted every recommendation, but Q8 is open; they now name Q1 to Q7, and the approved files cite revision v0.27.1 question Q8. L1: no bare "Q8". L2: ADR-013 no longer says that `appoint_approver` locks projects in id order. L3: `designate_evidence_reviewer` joins the sentence, Q8 and the test. L4: "the person's projects" are the projects where the person has a current membership. L5: the section 1 row of ADR-013 gives the order and Q8. L6: one idea per sentence.
- Round 12 (independent agent review, candidate 13 at e0293e80e): 0 high, 1 medium, 4 low, answered in candidate 14. The reviewer again found no lock cycle, also when a membership starts during the call. M1: the §16 line of the spec names Q1 to Q7. L1: Q8 names plan §25 among the citing places. L2: the plan §1 bullet, the tasks §1 row and section 1 and Q8 A of this manifest name each project where the person has a current membership. L3: ADR-013 says that the locks stop an approver appointment. L4: T-CH01-01 names the test file `app/tests/admission_end_locks.test.ts`.
- Round 13 (independent agent review, candidate 14 at 626631213): 0 high, 0 medium, 6 low. The lows stay open for the Gate 1 review and the next change of these files; they change no rule. L1: section 1 should name part (8) of T-GOD02-09 too. L2: the tasks §1 row should name REQ-GOD-09 and AC-99. L3: T-GOD02-09 (7) should say that `correct_god_entry` gets the category `owner`. L4: the plan §25 v0.26.8 paragraph should place the DEC-433 sentence after "Its migration" and name the `god_set_aside` check. L5: a plan row should name the lock test of T-CH01-01. L6: Q1 counts six open items; with `spec-debt-DEC-449` there are seven, and the records row of the final candidate (PRG-3057) resolves all of them and `revision-db1-11-lock` before the Gate 1 verdict row.
