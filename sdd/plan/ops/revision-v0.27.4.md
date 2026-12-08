---
id: REV-SDD-027-4
title: Revision v0.27.4 - change manifest (the AGT-01 inbox answers - the staleness of a dangerous merge request by raiser, no grant of one's own request, the frame's link to the approval inbox, no unattended agent account; the paired-credential kinds of REQ-GOD-05)
date: 2026-12-08
status: package candidate 11 (review rounds 1 to 8 answered; Q5 to Q10 added), for review rounds and Gate 1; not approved
derives_from: DEC-459 (Stephen's answers to the AGT-01 inbox questions, as the coordinator reported them, 21:30 +07, PRG-3119); DEC-458 Q6 A (the open item god-paired-credential-kinds, PRG-3114); REQ-UI-03; REQ-AGT-01; REQ-INB-02; REQ-INB-04; REQ-RUN-01; REQ-GOD-05; ADR-016 point 4; ADR-019
owner: Stephen Cheng (Gate 1); Claude (analyst, draft)
branch: analyst/revision-v0.27.4-2026-12-08
---

# Revision v0.27.4 - the AGT-01 inbox answers and the paired-credential kinds

Numbers (DEC-178): this branch is made from the head of revision v0.27.3 (54ab6f45d) and merges after it. It records DEC-459 and its rows from PRG-3119, after the rows of revision v0.27.3 (PRG-3113 to PRG-3118). If another branch takes those numbers first, the pull request that merges second records its rows again with the next free numbers.

This package has ten parts. Parts 1 to 4 are Stephen's answers of DEC-459. Part 5 is the open item god-paired-credential-kinds (DEC-458 Q6 A). Part 6 is a gap that the coordinator reported after DEC-459 (PRG-3120); Gate 1 question Q5 asks for its answer, and the texts carry the recommended one. It replaces the last sentence of DEC-459, which kept that item out until the coordinator sent its wording. Q6 comes from review round 1: it asks whether the rule of part 2 also holds at the grant. Part 7 is a second gap that the coordinator reported (PRG-3121); Gate 1 question Q7 asks for its answer, and the texts carry the recommended one. Part 8 comes from review round 3: Q8 asks what a rotation of an agent account's credential does to its pending requests. Part 9 comes from review round 4: Q9 asks whether the inbox's two tables are kinds that no GOD change or delete applies to. Part 10 comes from review round 5: Q10 asks whether the inbox's functions are declared outside the GOD act's operations.

1. The staleness of a `dangerous_merge` request is limited to one raiser. Revision v0.27.3 says that a new request of that kind for the same repository and pull request makes each earlier pending one stale. Two agent accounts can work on one pull request; then a request of one account would make the request of the other stale. Stephen's answer: a new request makes stale only the pending requests that the same agent account raised for that repository and pull request. A runner uses only the requests that its own agent account raised.
2. A person never grants their own request. The texts say that the agent account never grants. They do not say what happens when a person raises a request and the rule names that same person as the granter (for example, a project's approver who raises an `approved_text_change` request on that project). Stephen's answer: `raise_request` refuses a request for which `who_grants` names the raiser.
3. The frame links to the approval inbox. REQ-UI-03 lists the frame's links; the inbox is not among them. Stephen's answer: add it.
4. No unattended agent account. REQ-GOD-02 lets S register an identity that runs unattended as a scheduled job. Under REQ-GOD-09 an unattended identity's GOD acts apply at once under the standing statement, with no person directing the session. ADR-019 makes an agent account an identity of purpose `agent`. No text says whether an agent account can be unattended. Stephen's answer: the registration of an identity of purpose `agent` with `unattended` true is refused until an approved text allows it.
5. The paired-credential kinds. Migration 0163 makes `paired_credentials` and `pairing_authorizations` kinds that no GOD change or delete applies to (`god_owner_record_kinds()`). REQ-GOD-05 and ADR-016 point 4 do not list them. This revision adds them, as DEC-458 Q6 A says.

6. The staleness of an `approved_text_change` request (the coordinator's report, after DEC-459, PRG-3120). REQ-INB-03 and ADR-019 point 3 say that a request is stale when its subject changed. For an `approved_text_change` request the subject is a file of the repository. The database cannot read the repository, and no text names a step or a caller that reports the file's new digest, so such a request never becomes stale from its subject. The recommended fix follows DEC-456 Q2 and Stephen's 21:30 answer for `dangerous_merge`: a new `approved_text_change` request for the same file makes each earlier pending one of the same raiser stale, in the same transaction. The raiser acts on a grant only while the file's SHA-256 at the commit that the raiser pushes equals the granted digest.
7. A request is stale when its raiser can no longer raise it (the coordinator's report, PRG-3121). REQ-INB-03 and ADR-019 point 3 give only one cause of a stale request: its subject changed. The T-AGT01-02 code (migration 0166 at 57f691c82) also reads a pending request stale when its raiser no longer passes the raiser checks of a new request: the raiser is a person whose admission ended, or an agent account that is retired or has no current credential, or the raiser is no longer a current member of the request's project. Triggers write the stale mark in the transaction that ends the check, so the request does not turn pending again. The check of who grants and the party check of a GOD act do not make a request stale. The recommended fix adds that cause to REQ-INB-03 and ADR-019 point 3, and states it in AC-INB-01, plan row INB-01 and T-AGT01-02.
8. A rotation leaves an agent account's pending requests pending (review rounds 3 and 4). `rotate_service_credential` (migration 0163) ends the old credential, then adds the new one, in one transaction. In the T-AGT01-02 code bound at 20a18a6d9, the trigger on the end of a credential runs at the commit (deferred). At the commit the account has a current credential, so its requests stay pending. A credential that had expired before it ended makes them stale. The recommended answer states this behaviour.
9. The inbox's two tables are kinds that no GOD change or delete applies to (review round 4). The T-AGT01-02 code adds `approval_requests` and `request_grants` to `god_owner_record_kinds()`. REQ-GOD-05, ADR-016 point 4 and plan rows GOD-02 and 89 do not list them, as they did not list the paired-credential kinds of part 5. The recommended answer lists them.
10. The inbox's functions are outside the GOD act (review round 5). REQ-GOD-05 and plan row 89 list the functions that a route calls and that are declared outside the GOD act's operations. The T-AGT01-02 code adds the inbox's functions to that list (`GOD_OUTSIDE_OPERATIONS.inbox` in god.ts), so no GOD act runs them. The texts do not list them. The recommended answer lists them in REQ-GOD-05, ADR-016 point 4 and plan row 89, and a new open item (agt01-inbox-setaside) asks how a GOD act sets aside `request_own_grant` and `not_request_granter`.

## 1. Changes to the approved subject

| File | Change | Source |
|---|---|---|
| `sdd/specs/sdd-first-gui/spec.md` | version 0.32. Section 2 role table, row "Grant or decline an approval request": one clause. REQ-UI-03 (1): the link to the Approval inbox, for every signed-in person. REQ-GOD-02: the registration names an agent account or another service identity, and the application refuses an agent account marked unattended. REQ-UI-04: the row "Approval inbox" names the requests raised and the primary action. REQ-GOD-05: one clause for the paired-credential kinds, one for the inbox kinds (Q9), one for the inbox's functions outside the GOD act and one for the exception of their two codes from the never list (Q10). REQ-AGT-01: two sentences. REQ-INB-02: the staleness clause limited to the same raiser, and one sentence for the runner. REQ-INB-03: a person can raise a request, the raiser withdraws it, the staleness of an `approved_text_change` request and the raiser's digest check (Q5), and the staleness when the raiser no longer passes the raiser checks of a new request (Q7), and the rotation (Q8); its stale words name the raiser. REQ-INB-04: the refusal at the raise and at the grant, and the gate kinds (Q6). REQ-RUN-01: one clause. AC-AGT-01, AC-RUN-01: one clause or sentence each; AC-INB-01: one clause and one sentence for DEC-459, one sentence each for Q5, Q6 and Q8, two for Q7. Section 16: the paragraph "Decided for SPEC v0.32". Section 17: rows DEC-459, DEC-458 Q6, Q1, Q3 and Q5 to Q10 | DEC-459, DEC-458 Q6, Q1, Q3, Q5 to Q10 |
| `sdd/plan/plan.md` | version 0.37 (derives from spec v0.32). Section 1: one order bullet for revision v0.27.4. Section 31 item 8: one clause. Rows GOD-02 and 89: one clause each for the paired-credential kinds and the inbox kinds (Q9). Row 89: the inbox's functions outside the GOD act (Q10). Rows AGT-01 and INB-01: one clause each; row RUN-01: two clauses | DEC-459, DEC-458 Q6, Q5 to Q10 |
| `sdd/tasks/tasks.md` | version 0.37 (derives from spec v0.32 and plan v0.37). Section 1: the row "v0.27.4 package". T-GOD02-05: one pointer. T-AGT01-01: the refusal of an unattended agent account through `god_set_aside`, the purpose of existing identities and two more planned files. T-AGT01-02: the staleness by raiser, the refusal of one's own request at the raise and at the grant (Q6), the staleness of an `approved_text_change` request (Q5), the staleness when the raiser no longer passes the raiser checks of a new request (Q7), the rotation (Q8), the inbox kinds (Q9), the inbox's functions outside the GOD act (Q10), and three more planned files. T-AGT01-03: the frame's link, the Organization screen without "runs unattended" for an agent account, and one more planned file. T-RUN01-03: the runner's own requests | DEC-459, DEC-458 Q6, Q5 to Q10 |
| `sdd/plan/adr/ADR-016-god-record.md` | status: point 4 qualified by revision v0.27.4; derives_from: DEC-458 Q6, revision v0.27.4 Q9 and Q10 and spec v0.32. Point 4: the two paired-credential kinds and the two inbox kinds (Q9) added to the list that a GOD change or delete does not touch, and the inbox's functions added to the functions declared outside the act's operations (Q10) | DEC-458 Q6, Q9, Q10 |
| `sdd/plan/adr/ADR-019-agent-account-inbox-runner.md` | status: points 1, 2, 3, 5 and 6 and the paragraph "GOD and these rules" amended in revision v0.27.4; derives_from: DEC-459, REQ-INB-03, REQ-GOD-02, Q5 (PRG-3120), Q6 (review round 1), Q7 (PRG-3121), Q8 and Q9 (review rounds 3 and 4; PRG-3122), Q10 (review round 5; PRG-3123). Point 1: the refusal of an unattended agent account and the purpose of existing identities. Point 2: the refusal of one's own request, and the staleness by raiser. Point 3: the refusal of a grant or decline by the raiser, the order of the two checks and the gate kinds (Q6), and the subject keys, the lock, the staleness and the raiser's digest check of an `approved_text_change` request (Q5), and the staleness when the raiser no longer passes the raiser checks of a new request (Q7), and the rotation (Q8). Point 5: the runner's own requests. Point 6 and "GOD and these rules": the two new codes, which of them a GOD act sets aside now, the inbox kinds (Q9) and the inbox's functions outside the GOD act (Q10) | DEC-459, Q5 to Q10 |

The constitution, the architecture and the other ADRs do not change.

## 2. The exact changed text

Each item below is one word-level change from the approved base (54ab6f45d) to the package commit, generated from the diff. "After" quotes the base words just before the change.

Spec header `version`, in place of "0.31" (after "version:"): "0.32"

Spec row "Grant or decline an approval request (SPEC v0.23)", after "never an agent account, its own requests included;": "(SPEC v0.32) never the person who raised the request, for the kinds whose grant the inbox records, and a decline of any kind;"

Spec REQ-UI-03, after "My AI keys (REQ-KEY-03; added by SPEC v0.14),": "the Approval inbox (`/inbox`, REQ-INB-01; for every signed-in person; added by SPEC v0.32),"

Spec, new line after the line that starts "| My account (`/account`; added by SPEC v0.27)": "| Approval inbox (`/inbox`; added by SPEC v0.32) | The requests that wait for this person, and the requests that this person raised (REQ-INB-01) | - | Grant the first waiting request, or open its act's own screen for an act kind; none when nothing waits |"

Spec row "AC-AGT-01", after "not counted among the project's people for §23.": "(SPEC v0.32) The application refuses its registration marked unattended and writes no identity."

Spec row "AC-INB-01", after "push, and a new request of kind `dangerous_merge`": "makes each earlier pending one of that kind that the same raiser raised"

Spec row "AC-INB-01", removed (after "`dangerous_merge` for the same repository and pull request"): "makes each earlier pending one"

Spec row "AC-INB-01", in place of "DEC-456)." (after "one stale in the same transaction (revision v0.27.3,"): "DEC-456; revision v0.27.4, DEC-459), a pending one of another raiser staying pending. (SPEC v0.32) A request for which the rule names the person who raises it as the person who grants it is refused, and no request is written. A new request for a change to approved text makes stale each earlier pending one that the same raiser raised for the same file of the same project (or of no project), in the same transaction (revision v0.27.4 Q5). The person who raised a request cannot grant or decline it; for a gate, acceptance or GOD act request, the gate's or the act's own rules govern the verdict, and only the decline is refused to its raiser (revision v0.27.4 Q6). A pending request whose raiser no longer passes the raiser checks of a new request (REQ-INB-03) is shown as stale and cannot be granted. It stays stale when the raiser passes them again (revision v0.27.4 Q7). A rotation of an agent account's credential that has not expired leaves its pending requests pending. After an expiry they stay stale (revision v0.27.4 Q8)."

Spec row "AC-RUN-01", after "request and merges it only when S's grant": "of a request its own agent account raised (SPEC v0.32)"

Spec, new line after the line that starts "Decided for SPEC v0.31 (revision v0.27.3; DEC-457, Stephen's": "Decided for SPEC v0.32 (revision v0.27.4; DEC-459, Stephen's answers as the coordinator reported them; DEC-458 Q6; Gate 1 questions Q1, Q3 and Q5 to Q10 of the manifest). A new request of kind `dangerous_merge` makes stale only the pending requests of that kind that the same raiser raised for the same repository and pull request. A runner uses only the `dangerous_merge` requests that its own agent account raised (REQ-INB-02, REQ-RUN-01). A person never grants their own request. The application refuses a request for which the rule names the person who raises it as the person who grants it. It also refuses a grant or a decline by the person who raised the request. The gate's or the act's own rules govern the verdict of a gate, acceptance or GOD act request (REQ-INB-04). The frame links to the Approval inbox (REQ-UI-03). S cannot register an agent account that runs unattended until an approved text allows it (REQ-GOD-02, REQ-AGT-01). A paired credential and a pairing authorization are kinds that no GOD change or delete applies to (REQ-GOD-05). The database cannot see that an approved file changed. Thus a new request for a change to approved text makes stale each earlier pending one that the same raiser raised for the same file of the same project (or of no project). The raiser acts on a grant only while the file's SHA-256 at the commit that the raiser pushes equals the granted digest (REQ-INB-03; revision v0.27.4 Q5). A request is also stale when its raiser no longer passes the raiser checks of a new request (admitted or a current agent account, and a current member of the request's project) (REQ-INB-03; revision v0.27.4 Q7). A rotation of an agent account's credential leaves its pending requests pending (REQ-INB-03; revision v0.27.4 Q8). An approval request and a request grant are kinds that no GOD change or delete applies to (REQ-GOD-05; revision v0.27.4 Q9). The approval inbox's functions are declared outside the GOD act's operations (REQ-GOD-05; revision v0.27.4 Q10). A GOD act of S can register an unattended agent account. How a GOD act sets aside `request_own_grant` and `not_request_granter` is open (agt01-inbox-setaside; ADR-019)."

Spec, new line after the line that starts "| DEC-456 (SPEC v0.31, revision v0.27.3) | REQ-INB-02;": "| DEC-459 (SPEC v0.32, revision v0.27.4) | REQ-UI-03; REQ-UI-04; REQ-GOD-02; REQ-AGT-01; REQ-INB-02; REQ-INB-04; REQ-RUN-01; AC-AGT-01; AC-INB-01; AC-RUN-01; section 2 role table |"

Spec, new line after the line that starts "| DEC-459 (SPEC v0.32, revision v0.27.4) | REQ-UI-03;": "| DEC-458 Q6 (SPEC v0.32, revision v0.27.4) | REQ-GOD-05 |"

Spec, new line after the line that starts "| DEC-458 Q6 (SPEC v0.32, revision v0.27.4) |": "| Revision v0.27.4 Q5 (SPEC v0.32) | REQ-INB-03; AC-INB-01 |"

Spec, new line after the line that starts "| Revision v0.27.4 Q5 (SPEC v0.32) | REQ-INB-03;": "| Revision v0.27.4 Q1 (SPEC v0.32) | REQ-AGT-01; REQ-INB-04; section 16 |"

Spec, new line after the line that starts "| Revision v0.27.4 Q1 (SPEC v0.32) | REQ-AGT-01;": "| Revision v0.27.4 Q3 (SPEC v0.32) | REQ-UI-03 |"

Spec, new line after the line that starts "| Revision v0.27.4 Q3 (SPEC v0.32) | REQ-UI-03": "| Revision v0.27.4 Q6 (SPEC v0.32) | REQ-INB-04; AC-INB-01; section 2 role table |"

Spec, new line after the line that starts "| Revision v0.27.4 Q6 (SPEC v0.32) | REQ-INB-04;": "| Revision v0.27.4 Q7 (SPEC v0.32) | REQ-INB-03; AC-INB-01 |"

Spec, new line after the line that starts "| Revision v0.27.4 Q7 (SPEC v0.32) | REQ-INB-03;": "| Revision v0.27.4 Q8 (SPEC v0.32) | REQ-INB-03; AC-INB-01 |"

Spec, new line after the line that starts "| Revision v0.27.4 Q8 (SPEC v0.32) | REQ-INB-03;": "| Revision v0.27.4 Q9 (SPEC v0.32) | REQ-GOD-05 |"

Spec, new line after the line that starts "| Revision v0.27.4 Q9 (SPEC v0.32) | REQ-GOD-05": "| Revision v0.27.4 Q10 (SPEC v0.32) | REQ-GOD-05; ADR-016 point 4 |"

Spec REQ-GOD-02, in place of "credential)" (after "a scheduled job, and the expiry of its"): "credential; (SPEC v0.32, DEC-459) also its purpose, which is not its kind: `agent` for an agent account (REQ-AGT-01) or `job` for another service identity)"

Spec REQ-GOD-02, after "shown once and stored only as its hash.": "(SPEC v0.32) The application refuses an agent account marked unattended (REQ-AGT-01)."

Spec REQ-GOD-05, in place of "list;" (after "never set aside, its code on the never"): "list (revision v0.27.4 Q10: except `request_own_grant` and `not_request_granter`, which only the approval inbox's functions raise and which stay settable rule codes until the open item agt01-inbox-setaside is settled);"

Spec REQ-GOD-05, after "its credential or its answerable-person changes (revision v0.26.8),": "or to a row of a paired credential or a pairing authorization, which change only by pairing, use, revocation and the end of an admission (revision v0.27.4, DEC-458 Q6), or to a row of an approval request, which changes only by the functions and the triggers of the approval inbox (ADR-019 point 3), or of a request grant, which changes only by `grant_request` and `decline_request` (revision v0.27.4 Q9),"

Spec REQ-GOD-05, in place of "lookup and" (after "device's and the identity's overloads alike), the credential"): "lookup,"

Spec REQ-GOD-05, in place of "call;" (after "lookup and the functions only the job routes"): "call and (revision v0.27.4 Q10) the approval inbox's functions (`raise_request`, `withdraw_request`, `grant_request`, `decline_request` and their views; T-AGT01-02);"

Spec REQ-AGT-01, after "(REQ-GOD-02) that S registers with an answerable person.": "(SPEC v0.32, DEC-459) S cannot register an agent account that runs unattended. The application refuses such a registration until an approved text allows it."

Spec REQ-INB-02, after "push, and a new request of kind `dangerous_merge`": "makes each earlier pending one of that kind that the same raiser raised"

Spec REQ-INB-02, removed (after "`dangerous_merge` for the same repository and pull request"): "makes each earlier pending one"

Spec REQ-INB-02, in place of "transaction." (after "each earlier pending one stale in the same"): "transaction (revision v0.27.4, DEC-459: a pending request of another raiser stays pending). A runner uses only the `dangerous_merge` requests that its own agent account raised."

Spec REQ-INB-03, after "if it is declined; and the agent account": "or the person"

Spec REQ-INB-03, in place of "asks." (after "it is declined; and the agent account that"): "asks (SPEC v0.32; ADR-019 point 2)."

Spec REQ-INB-03, in place of "the agent." (after "until it is granted, declined or withdrawn by"): "its raiser."

Spec REQ-INB-03, in place of "the agent" (after "shown as stale and cannot be granted, and"): "its raiser"

Spec REQ-INB-03, after "granted, and the agent raises a new one.": "(SPEC v0.32, revision v0.27.4 Q7) A request is also stale when its raiser no longer passes the raiser checks of a new request: the raiser is a person whose admission ended, or an agent account that is retired or has no current credential, or the raiser is no longer a current member of the request's project. The check of who grants and the party check of a GOD act do not make a request stale (REQ-INB-04). (SPEC v0.32, revision v0.27.4 Q8) A rotation of an agent account's credential leaves the account's pending requests pending. A credential that had expired before a rotation ends it makes them stale (ADR-019 point 3). (SPEC v0.32, revision v0.27.4 Q5) The database cannot read the repository. Thus it cannot see that an approved file changed. For a change to approved text, the raiser raises a new request when the file changes. A new request of that kind for the same file of the same project (or of no project) makes stale each earlier pending one that the same raiser raised for that file, in the same transaction. For this kind, the database knows of a change only when the raiser raises a new request. The raiser acts on a grant only while the file's SHA-256 at the commit that the raiser pushes equals the granted digest."

Spec REQ-INB-04, after "agent account never grants, its own requests included.": "(SPEC v0.32, DEC-459) A person never grants their own request. The application refuses a request for which the rule names the person who raises it as the person who grants it. (SPEC v0.32, revision v0.27.4 Q6) It also refuses a grant or a decline by the person who raised the request, when the rule names that person after the request was raised. For a gate, acceptance or GOD act request, the gate's or the act's own rules govern the verdict, and only the decline is refused to its raiser."

Spec REQ-RUN-01, after "when S's grant of a dangerous merge request": "that its own agent account raised (SPEC v0.32)"

Plan header `version`, in place of "0.36" (after "version:"): "0.37"

Plan header `derives_from`, in place of "v0.31;" (after "derives_from: SPEC-SDD-001"): "v0.32;"

Plan, new line after the line that starts "- The package of revision v0.27.3 (DEC-456, DEC-457;": "- The package of revision v0.27.4 (DEC-459, DEC-458 Q6; plan v0.37) comes as an ordered list with no dates (DEC-359). SDD-AGT-01's T-AGT01-01 refuses the registration of an agent account marked unattended. T-AGT01-02 limits the staleness of a `dangerous_merge` request to the requests of the same raiser. It refuses a request whose granter is its raiser, and a grant or a decline by the raiser (Q6). A new `approved_text_change` request makes the same raiser's earlier pending ones for the same file stale (Q5). A request is stale when its raiser no longer passes the raiser checks of a new request, and a rotation leaves it pending (Q7, Q8). T-AGT01-03 adds the frame's link to the approval inbox, and the Organization screen does not offer "runs unattended" for an agent account. Row 89 declares the inbox's functions outside the GOD act's operations (Q10). SDD-RUN-01's T-RUN01-03 and row RUN-01 use only the runner's own requests. Rows GOD-02 and 89 name the paired-credential kinds (migration 0163) and the inbox kinds (Q9) among the kinds that no GOD change or delete applies to; T-GOD02-05 points to the paired-credential kinds."

Plan row "GOD-02", after "(a case changing a handover's `user_id` to S's),": "or a `paired_credentials` or `pairing_authorizations` row (revision v0.27.4, DEC-458 Q6; migration 0163), or an `approval_requests` or `request_grants` row (revision v0.27.4 Q9; T-AGT01-02),"

Plan row "89", after "of who is S, the `installation_settings` and `shell_handovers`": "rows, the `paired_credentials` and `pairing_authorizations`"

Plan row "89", after "who is S, the `installation_settings` and `shell_handovers` rows": "(revision v0.27.4, DEC-458 Q6; migration 0163), the `approval_requests` and `request_grants` rows (revision v0.27.4 Q9)"

Plan row "89", in place of "(`resolve_service_credential`) and" (after "and the `p_actor` overloads alike), the credential lookup"): "(`resolve_service_credential`),"

Plan row "89", in place of "call)," (after "(`resolve_service_credential`) and the functions only the job routes"): "call and (revision v0.27.4 Q10) the approval inbox's functions `raise_request`, `withdraw_request`, `grant_request`, `decline_request`, `requests_view`, `request_view` and `requests_waiting`),"

Plan row "AGT-01", in place of "AC-AGT-01;" (after "| AGT-01 | The agent account (tests/api/agent_accounts, tests/agent_membership):"): "AC-AGT-01, the registration of an agent account marked unattended refused `agent_unattended` (revision v0.27.4, DEC-459);"

Plan row "INB-01", in place of "subject" (after "gate's own record is written for the same"): "subject; (revision v0.27.4, DEC-459) a new `dangerous_merge` request leaving another raiser's pending request pending, a request whose granter is its raiser refused `request_own_grant`, a grant or a decline by the raiser whom the rule names after the raise refused `request_own_grant`, and by a raiser whom it does not name refused `not_request_granter` (revision v0.27.4 Q6), a new `approved_text_change` request making the same raiser's earlier pending one for the same project and path stale, and another raiser's pending one for that path staying pending (revision v0.27.4 Q5), a pending request stale when its raiser no longer passes the raiser checks of a new request (admitted or a current agent account, and a current member of the request's project) and staying stale after the raiser is a member again (revision v0.27.4 Q7), an agent account's pending request staying pending after a rotation of its credential and stale after a rotation of an expired credential (revision v0.27.4 Q8), and the frame's link to the approval inbox on every signed-in screen, and the Organization screen offering no "runs unattended" for an identity of purpose `agent`"

Plan row "RUN-01", after "new request, which makes each earlier pending one": "of its own agent account"

Plan row "RUN-01", in place of "DEC-456)," (after "makes each earlier pending one stale (revision v0.27.3,"): "DEC-456; revision v0.27.4, DEC-459), the runner using only its own agent account's requests,"

Plan paragraph "8. The runner follows item 7", in place of "grant," (after "head commit, and it merges only when S's"): "grant of a request its own agent account raised (revision v0.27.4, DEC-459),"

Tasks header `version`, in place of "0.36" (after "version:"): "0.37"

Tasks header `derives_from`, in place of "v0.31;" (after "derives_from: SPEC-SDD-001"): "v0.32;"

Tasks header `derives_from`, in place of "v0.36;" (after "derives_from: SPEC-SDD-001 v0.31; PLAN-SDD-001"): "v0.37;"

Tasks, new line after the line that starts "| v0.27.3 package: within SDD-CH-01's, SDD-AGT-01's, SDD-RUN-01's and": "| v0.27.4 package: within SDD-AGT-01's, SDD-RUN-01's and SDD-GOD-02's approved scope. T-AGT01-01 refuses the registration of an agent account marked unattended (DEC-459). T-AGT01-02 limits the staleness of a `dangerous_merge` request to the same raiser's requests (DEC-459). It refuses a request whose granter is its raiser, and a grant or a decline by the raiser (DEC-459, Q6). A new `approved_text_change` request makes the same raiser's earlier pending ones for the same file stale (Q5). A request is stale when its raiser no longer passes the raiser checks of a new request, and a rotation leaves it pending (Q7, Q8). No GOD change or delete applies to the inbox's two tables (Q9). The inbox's functions are declared outside the GOD act's operations (Q10). T-AGT01-03 adds the frame's link to the approval inbox, and the Organization screen does not offer "runs unattended" for an agent account (DEC-459). T-RUN01-03 uses only its own agent account's requests (DEC-459). The paired-credential kinds that no GOD change or delete applies to are stated (DEC-458 Q6); migration 0163 already builds them. Places: spec v0.32 REQ-UI-03, REQ-AGT-01, REQ-INB-02, REQ-INB-03, REQ-INB-04, REQ-RUN-01, REQ-GOD-05, AC-AGT-01, AC-INB-01, AC-RUN-01, REQ-GOD-02, REQ-UI-04, the section 2 role table, section 16, section 17; plan v0.37 section 1, section 31 item 8, rows GOD-02, AGT-01, INB-01, RUN-01, 89; ADR-016 point 4; ADR-019 points 1, 2, 3, 5 and 6 and the paragraph "GOD and these rules"; T-GOD02-05 gets a pointer | manifest sdd/plan/ops/revision-v0.27.4.md | tasks v0.37 section 1, T-GOD02-05 (section 34), T-AGT01-01, T-AGT01-02, T-AGT01-03 (section 36), T-RUN01-03 (section 37) |"

Tasks row "T-GOD02-05", in place of "DEC-457)," (after "T-CH01-01 adds a `users` row's `admitted_at` and `admitted_by`,"): "DEC-457; tasks v0.37: migration 0163 of T-CH01-01 adds the `paired_credentials` and `pairing_authorizations` rows, DEC-458 Q6),"

Tasks row "T-AGT01-01", in place of "v0.26.8)" (after "an agent account's credential (AC-96, AC-97, AC-99; revision"): "v0.26.8); (tasks v0.37, revision v0.27.4, DEC-459) `register_service_identity` takes the purpose and refuses an identity of purpose `agent` with `unattended` true, raising `agent_unattended` through `god_set_aside`, with a test. `agents.ts` declares the code, and a migration adds it to `god_rule_texts()`; the migration gives each existing identity the purpose `job`"

Tasks row "T-AGT01-01", after "after T-GOD02-09 | QA → A | app/src/domain/agents.ts,": "app/src/domain/identities.ts and app/src/domain/god.ts (tasks v0.37),"

Tasks row "T-AGT01-02", after "marks each earlier pending request of that kind": "that the same raiser raised"

Tasks row "T-AGT01-02", in place of "transaction;" (after "repository and pull request `stale`, in the same"): "transaction (tasks v0.37, revision v0.27.4, DEC-459: a pending request of another raiser stays pending, with a test);"

Tasks row "T-AGT01-02", after "and S where the request names no project.": "(tasks v0.37, revision v0.27.4, DEC-459) `raise_request` refuses a request for which `who_grants` names the raiser, raising `request_own_grant`, with a test. `agents.ts` declares the code, and a migration adds it to `god_rule_texts()`. The test is for a person whom the rule names. (tasks v0.37, revision v0.27.4 Q6) `grant_request` and `decline_request` refuse the caller who raised the request (`request_own_grant`), after the `who_grants` check, for every kind they serve, with a test. (tasks v0.37, revision v0.27.4 Q5) The `subject` of an `approved_text_change` request holds `path` and `sha256`, equal to `subject_sha256`. `raise_request` of that kind takes a transaction advisory lock on the project (or none) and the path. Then it marks `stale` each earlier pending request of that kind that the same raiser raised for the same project and path, in the same transaction. A test covers it. (tasks v0.37, revision v0.27.4 Q7) The stale check also reads a pending request `stale` when its raiser no longer passes the raiser checks of a new request (admitted or a current agent account, and a current member of the request's project). The check of who grants and the party check of a GOD act do not make a request stale. Triggers write the stale mark in the transaction that ends the admission, ends the membership, retires the identity or ends a credential of the agent account, when the raiser fails the checks. A test covers it, also that the request stays stale when the raiser is a member again. (tasks v0.37, revision v0.27.4 Q8) The trigger on the end of a credential runs at the commit, so a rotation leaves the agent account's pending requests pending, and an ended credential that had expired makes them stale, with a test of each. (tasks v0.37, revision v0.27.4 Q9) `god_owner_record_kinds()` lists `approval_requests` and `request_grants`, so no GOD change or delete applies to them. (tasks v0.37, revision v0.27.4 Q10) `god.ts` declares the inbox's functions outside the GOD act's operations. `request_own_grant` and `not_request_granter` stay settable rule codes, not on the never list."

Tasks row "T-AGT01-02", after "part) | QA → A | app/supabase/migrations/*_approval_inbox.sql, app/src/app/api/v1/requests/**,": "app/src/domain/agents.ts (tasks v0.37), app/src/domain/god.ts (tasks v0.37),"

Tasks row "T-AGT01-02", after "| QA → A | app/supabase/migrations/*_approval_inbox.sql, app/src/app/api/v1/requests/**, app/tests/api/approval_requests.test.ts,": "app/tests/approval_requests_locks.test.ts (tasks v0.37),"

Tasks row "T-AGT01-03", after "registration of an agent account on the Organization": "screen; (tasks v0.37, revision v0.27.4, DEC-459) the Organization screen does not offer "runs unattended" for an identity of purpose `agent`; (tasks v0.37, revision v0.27.4, DEC-459) the frame's link to the approval inbox (REQ-UI-03), on every signed-in"

Tasks row "T-AGT01-03", after "| QA → A | app/src/app/inbox/**, app/src/app/admin/**, app/src/domain/notices.ts,": "app/src/ui/Shell.tsx (tasks v0.37),"

Tasks row "T-RUN01-03", after "new request, which makes each earlier pending one": "of its own agent account"

Tasks row "T-RUN01-03", in place of "(DEC-456);" (after "request, which makes each earlier pending one stale"): "(DEC-456, DEC-459); (tasks v0.37) the runner uses only the requests that its own agent account raised;"

ADR-016 header `status`, in place of "v0.27.3)" (after "by revision v0.27.1; point 4 qualified by revision"): "v0.27.3; point 4 qualified by revision v0.27.4)"

ADR-016 header `derives_from`, in place of "v0.27.3)" (after "v0.29 (revision v0.27.1); DEC-457 and SPEC v0.31 (revision"): "v0.27.3); DEC-458 Q6, revision v0.27.4 Q9 and Q10 and SPEC v0.32 (revision v0.27.4)"

ADR-016 point 4, removed (after "first owner's email and the pending owner recovery),"): "and"

ADR-016 point 4, in place of "names)," (after "which starts a session as the person it"): "names) and (revision v0.27.4, DEC-458 Q6) every `paired_credentials` and `pairing_authorizations` row (which change only by pairing, use, revocation and the end of an admission; migrations 0163 and 0164) and (revision v0.27.4 Q9) every `approval_requests` row (which changes only by the functions and the triggers of the approval inbox, ADR-019 point 3) and `request_grants` row (which changes only by `grant_request` and `decline_request`; T-AGT01-02),"

ADR-016 point 4, in place of "(`resolve_service_credential`) and" (after "and the `p_actor` overloads alike), the credential lookup"): "(`resolve_service_credential`),"

ADR-016 point 4, in place of "call;" (after "(`resolve_service_credential`) and the functions only the job routes"): "call and (revision v0.27.4 Q10) the approval inbox's functions `raise_request`, `withdraw_request`, `grant_request`, `decline_request`, `requests_view`, `request_view` and `requests_waiting` (T-AGT01-02);"

ADR-019 header `status`, in place of "v0.27.3)" (after "v0.28; points 2 and 3 amended in revision"): "v0.27.3; points 1, 2, 3, 5 and 6 and the paragraph "GOD and these rules" amended in revision v0.27.4)"

ADR-019 header `derives_from`, in place of "AC-INB-01" (after "REQ-INB-02 (v0.28); revision v0.27.3: DEC-456, spec v0.31 REQ-INB-02,"): "AC-INB-01; revision v0.27.4: DEC-459, spec v0.32 REQ-UI-03, REQ-AGT-01, REQ-INB-02, REQ-INB-03, REQ-INB-04, REQ-RUN-01, REQ-GOD-02; revision v0.27.4 Q5 (PRG-3120), Q6 (review round 1), Q7 (PRG-3121), Q8 and Q9 (review rounds 3 and 4; PRG-3122), Q10 (review round 5; PRG-3123)"

ADR-019 point 1, after "account is an identity with `purpose = 'agent'`.": "(revision v0.27.4, DEC-459) `register_service_identity` refuses an identity of purpose `agent` with `unattended` true (`agent_unattended`) until an approved text allows it. The migration that adds `purpose` gives each existing identity the purpose `job`."

ADR-019 point 2, after "to be a current member of that project.": "(revision v0.27.4, DEC-459) It refuses a request for which `who_grants` names the raiser (`request_own_grant`): a person never grants their own request."

ADR-019 point 2, after "marks each earlier pending request of that kind": "that the same raiser raised"

ADR-019 point 2, in place of "transaction." (after "repository and pull request `stale`, in the same"): "transaction (revision v0.27.4, DEC-459: a pending request of another raiser stays pending)."

ADR-019 point 3, after "4) and any caller who is not `who_grants`.": "(revision v0.27.4 Q6) Both also refuse the caller who raised the request (`request_own_grant`). Both check `who_grants` first (`not_request_granter`), then the raiser (`request_own_grant`). For the first four kinds, `decline_request` refuses the raiser too, and the gate's or the act's own rules govern the verdict."

ADR-019 point 3, after "digest is marked `stale` and cannot be granted.": "(revision v0.27.4 Q7) A pending request is also marked `stale` when its raiser no longer passes the raiser checks of a new request: the raiser is a person who is no longer admitted, or an agent account that is retired or has no current credential, or the raiser is no longer a current member of the request's project. The check of who grants and the party check of a GOD act do not make a request stale. The transaction that ends the admission, ends the membership, retires the identity or ends a credential of the agent account writes the stale mark when the raiser fails the checks. Thus the request does not turn pending again when the raiser passes the checks again. (revision v0.27.4 Q8) The trigger on the end of a credential runs at the commit (deferred). A rotation adds the new credential in the same transaction, so a rotation leaves the agent account's pending requests pending. A credential that had expired before it ended makes them stale, and a rotation does not make them pending again. No transaction writes the mark when a credential expires: the request reads `stale` from that time, and the next grant of a kind with no act of its own, the next decline, an act's trigger, a rotation, a retirement or the end of the account's membership of the request's project records the mark. (revision v0.27.4 Q5) The database cannot read the repository. Thus nothing reports the current digest of the file of an `approved_text_change` request. Its `subject` holds `path` (the file's repository path) and `sha256`, equal to `subject_sha256`. The raiser raises a new request when the file changes. `raise_request` of that kind takes a transaction advisory lock on the project (or none) and the path. Then it marks `stale` each earlier pending request of that kind that the same raiser raised for the same project and path, in the same transaction. The raiser acts on a grant only while the file's SHA-256 at the commit that the raiser pushes equals the granted digest."

ADR-019 point 5, in place of "commit." (after "Stephen's approval on GitHub both cover the head"): "commit; (revision v0.27.4, DEC-459) it uses only the requests that its own agent account raised."

ADR-019 point 6, in place of "`approval_needs_session`);" (after "with their refusal codes (`not_request_granter`, `request_stale`, `runner_stopped`, `runner_cap_reached`,"): "`approval_needs_session`; revision v0.27.4, DEC-459: `request_own_grant`, `agent_unattended`);"

ADR-019 paragraph "**GOD and these rules.** `not_request_granter`, `runner_stopped`,", in place of "`runner_cap_reached`" (after "**GOD and these rules.** `not_request_granter`, `runner_stopped`,"): "`runner_cap_reached`, `approval_needs_session`"

ADR-019 paragraph "**GOD and these rules.** `not_request_granter`, `runner_stopped`,", in place of "`approval_needs_session`" (after "**GOD and these rules.** `not_request_granter`, `runner_stopped`, `runner_cap_reached` and"): "(revision v0.27.4) `request_own_grant` and `agent_unattended`"

ADR-019 paragraph "**GOD and these rules.** `not_request_granter`, `runner_stopped`,", in place of "codes: for a customer's agent account that S granted GOD, a GOD act may set them aside with its statement of the risks and its entry," (after "`not_request_granter`, `runner_stopped`, `runner_cap_reached` and `approval_needs_session` are ordinary rule"): "codes,"

ADR-019 paragraph "**GOD and these rules.** `not_request_granter`, `runner_stopped`,", after "this repository the agent account holds no GOD.": "(revision v0.27.4) `register_service_identity` checks `agent_unattended` through `god_set_aside`, so a GOD act of S can register an unattended agent account. (revision v0.27.4 Q10) The approval inbox's functions (`raise_request`, `withdraw_request`, `grant_request`, `decline_request` and their views) are declared outside the act's operations (spec REQ-GOD-05), so no GOD act runs them. How a GOD act sets aside `request_own_grant` and `not_request_granter` is open (agt01-inbox-setaside). Until then the two codes stay settable rule codes in `god_rule_texts()`, not on the never list, though only functions declared outside the act's operations raise them (spec REQ-GOD-05). (revision v0.27.4 Q9) `god_owner_record_kinds()` lists `approval_requests` and `request_grants`: no GOD change or delete applies to them (ADR-016 point 4)."

## 3. Questions for Gate 1

Q1. What can a GOD act do with the two new refusals, `request_own_grant` and `agent_unattended`?
- A. They are ordinary rule codes, as `not_request_granter` is: a GOD act may set them aside with its statement of the risks and its entry (D-065, spec REQ-AGT-03). In CyberSkill's installation and this repository no agent account holds GOD. Trade-off: on a customer's installation, a GOD act of S can register an unattended agent account. No GOD act runs the inbox's functions yet, so no GOD act sets aside `request_own_grant` or `not_request_granter` until the open item agt01-inbox-setaside (Q10) is settled.
- B. Both are never set aside (codes on the never list of `god.ts`). Trade-off: "until a text allows it" holds on every installation; the never list grows by two product rules.
Recommendation: A. The manifest carries A. D-065 keeps every product rule settable by a recorded act. The never list holds who is S, the GOD record's own terms, codes that only functions outside the act's operations raise (for example `god:credential_expired`) and `agent:request_stale`; Q10 A keeps these two codes settable as a named exception.

Q2. When the rule names the raiser as the granter (for example a project's approver who raises an `approved_text_change` request on that project, or S who raises a `db_push` request), the request is refused. Is that the answer?
- A. Yes. No one else can grant it, so that person makes the act directly or does not make it. Trade-off: that person cannot use the inbox to record a request of their own. In CyberSkill's installation Stephen grants every kind (REQ-INB-04), so the application refuses every request that Stephen's session or his paired credential raises (a paired credential acts as the person); in CyberSkill's installation the agent account and the other members raise requests; Stephen does not.
- B. No: S's own request is allowed and S grants it. Trade-off: the record has a grant by the person who asked.
Recommendation: A. It is Stephen's answer as reported ("a person never grants their own request").

Q3. Who sees the frame's link to the approval inbox?
- A. Every signed-in person. A person with no request sees an empty list. Trade-off: one more link for members who never grant.
- B. Only a person whom a rule can name as granter (S and the designated approvers). Trade-off: the frame reads the person's roles for one link.
Recommendation: A. The manifest carries A. The frame stays the same for every person, and the count beside My work already shows waiting items.

Q4. Does this revision carry god-paired-credential-kinds?
- A. Yes, as part 5. Migration 0163 already builds it, so it needs no build work; T-GOD02-05 gets a pointer only. Trade-off: two more rows in the GOD exception lists, and no code change.
- B. No, a later revision. Trade-off: REQ-GOD-05 and ADR-016 stay behind migration 0163 for one more revision.
Recommendation: A. DEC-458 Q6 A asks for a later revision; this is the next one.

Q5. How does an `approved_text_change` request become stale when its file changes? (The coordinator's report, after DEC-459, PRG-3120.)
- A. As DEC-456 Q2 does for `dangerous_merge`: a new `approved_text_change` request for the same project and path makes each earlier pending one of the same raiser stale, in the same transaction, under an advisory lock on the project and the path. The raiser raises a new request when the file changes, and acts on a grant only while the file's SHA-256 at the commit that the raiser pushes equals the granted digest. Trade-off: a request goes stale only when its raiser raises again; a raiser that does not raise again leaves a request for an old digest pending, and the granter reads the digest in the request.
- B. A named caller reports the file's current digest: the analyst's or the runner's step calls a function that records the path's digest after each push, and the request is stale when the recorded digest differs. Trade-off: one more function and one more step to keep; a missed call leaves the request pending.
- C. The grant step checks the digest: the inbox shows the request's digest, and the granter's screen reads the file's digest at the head of the base branch through the code host before the grant. Trade-off: the application reads the code host for this kind; it is new access.
Recommendation: A. The manifest carries A. It uses the rule that Stephen approved for `dangerous_merge` (same raiser), and it needs no new access.

Q6. Does "a person never grants their own request" also hold at the grant? (Review round 1, M4.) `raise_request` checks `who_grants` when the request is raised. If the rule names the raiser later (for example `appoint_approver` makes the raiser the project's approver, or the owner role goes to the raiser), the raiser could grant their own pending request.
- A. Yes: `grant_request` and `decline_request` also refuse the caller who raised the request (`request_own_grant`), after the `who_grants` check. For a gate, acceptance or GOD act request, `decline_request` refuses its raiser too, and the gate's or the act's own rules govern the verdict; this revision does not change those rules. Trade-off: such a request waits until the rule names another person, or its raiser withdraws it.
- B. No: the texts say only what DEC-459 says, a refusal at the raise. Trade-off: the rule has a gap while a request is pending.
Recommendation: A. The manifest carries A. It makes the rule that Stephen stated hold at every step that the inbox controls.

Q7. Is a request also stale when its raiser can no longer raise it? (The coordinator's report, PRG-3121.) The T-AGT01-02 code already does this; the texts name only a changed subject.
- A. Yes: add "or its raiser no longer passes the raiser checks of a new request" to REQ-INB-03 and ADR-019 point 3 (the raiser is a person whose admission ended, or an agent account that is retired or has no current credential, or the raiser is no longer a current member of the request's project). The check of who grants does not make a request stale. The stale mark is written when the check ends, so the request does not turn pending again. Trade-off: a request of a person who leaves the project cannot be granted; the person, or another person, raises a new one.
- B. No: such a request stays pending, and the granter decides. Trade-off: a grant can go to a raiser who can no longer act on it, and the T-AGT01-02 code changes back.
Recommendation: A. The manifest carries A. It matches the code that T-AGT01-02 built, and a request from someone who cannot raise it now should not be granted.

Q8. What does a rotation of an agent account's credential do to its pending requests? (Review rounds 3 and 4.) The rotation ends the old credential, then adds the new one, in one transaction.
- A. They stay pending. The trigger on the end of a credential runs at the commit, when the new credential is current. A credential that had expired before it ended makes them stale. This is the T-AGT01-02 code bound at 20a18a6d9. Trade-off: a request raised under the old credential stays open under the new one.
- B. They become stale, and the runner raises them again. Trade-off: the trigger runs at once again, not at the commit, T-AGT01-02 changes its rotation test, and T-RUN01-03 must raise the requests again after a rotation.
Recommendation: A. The manifest carries A. It matches the built code, and a rotation does not change who asks.

Q9. Are the inbox's two tables, `approval_requests` and `request_grants`, kinds that no GOD change or delete applies to? (Review round 4.)
- A. Yes: REQ-GOD-05, ADR-016 point 4 and plan rows GOD-02 and 89 list them, as the T-AGT01-02 code builds. An approval request changes only by the functions and the triggers of the approval inbox (ADR-019 point 3); a request grant changes only by `grant_request` and `decline_request`. Trade-off: a wrong pending request is declined or withdrawn. A wrong grant or decline row stays, and no function writes a correction record yet (REQ-INB-02); the record shows it. A GOD delete of a project that has a request, or of a person who raised or decided one, is refused `god:not_owner` (REQ-GOD-05: a delete whose dependents include such a row).
- B. No: a GOD act can change or delete them like other rows. Trade-off: T-AGT01-02 removes them from `god_owner_record_kinds()`, and a GOD act can then change a grant record.
Recommendation: A. The manifest carries A. A grant record is an approval record, and a GOD change of it would remake an approval after the fact.

Q10. Are the inbox's functions declared outside the GOD act's operations? (Review round 5.)
- A. Yes: REQ-GOD-05, ADR-016 point 4 and plan row 89 list `raise_request`, `withdraw_request`, `grant_request`, `decline_request` and their views among the functions declared outside, as the T-AGT01-02 code builds. A new open item, agt01-inbox-setaside, asks how a GOD act sets aside `request_own_grant` and `not_request_granter`. REQ-GOD-05 puts a code that only functions outside the operations raise on the never list; these two codes are a named exception and stay settable rule codes, as the built code declares them. Trade-off: until that item is settled, no GOD act sets aside these two codes, though Q1 A calls them ordinary rule codes.
- B. No: they are declared operations, and a GOD act runs them with its statement. Trade-off: T-AGT01-02 moves them into `god_operations()` and adds the set-aside checks and their tests before it merges.
Recommendation: A. The manifest carries A. It matches the built code, and a GOD act that runs a grant would decide an approval; the open item keeps the question for a later revision.

## 4. Where it lands, and the in-flight effect

The revision merges after revision v0.27.3. T-AGT01-01 (bound at e4d004b0b), T-AGT01-02 (bound at 20a18a6d9, the lane's binding row) and T-AGT01-03 (bound at ccf3d291e) are built on the AGT-01 lane's branch (worktree-agent-aa860e42fc220aaad) and not merged. T-RUN01-03 is not built, so it builds the new text from the start. Before that branch merges, its tasks make these changes to the built code:

1. T-AGT01-02: a new `dangerous_merge` request marks stale only the pending requests of that kind that the same raiser raised (migration 0166 `raise_request` has no `raised_by` filter now; DEC-459 (1)).
2. T-AGT01-02: `raise_request` refuses a request for which `who_grants` names the raiser, with `request_own_grant`; `agents.ts` declares the code, and a migration adds it to `god_rule_texts()` (DEC-459 (2)).
3. T-AGT01-02: `grant_request` and `decline_request` check `who_grants` first (`not_request_granter`), then the raiser (`request_own_grant`); now one check refuses both with `not_request_granter` (Q6).
4. T-AGT01-02: the `approved_text_change` staleness by the same raiser, the same project and the same path, under the lock (Q5); the header of migration 0166 calls it an open question to the analyst.
5. T-AGT01-01: `register_service_identity` refuses purpose `agent` with `unattended` true (`agent_unattended`) through `god_set_aside`, `agents.ts` declares the code, and a migration adds it to `god_rule_texts()` (DEC-459 (4)).
6. T-AGT01-03: the frame's link to the approval inbox (DEC-459 (3)).
7. T-AGT01-03: the Organization screen does not offer "runs unattended" for an identity of purpose `agent` (DEC-459 (4)); now AdminActions.tsx offers both.
8. T-AGT01-02: the header of migration 0166 closes its open item on the raiser cause of a stale request (Q7) and on the `approved_text_change` staleness (Q5), and names the open item agt01-inbox-setaside in place of ch01-session-setaside-mechanism (Q10).

DEC-459 (3) and (4) answer the open item agt01-03-questions (the lane's row that opens `pending:agt01-03-questions`), so the merge can write `resolves:agt01-03-questions`.

The open item agt01-round2-questions (the lane's row that opens `pending:agt01-round2-questions`) has three parts. DEC-459 (1) answers the second (only the same raiser's `dangerous_merge` requests go stale). DEC-459 (2) and Q6 answer the third (the raiser rule stays). The first part stays open, owner the analyst session with Stephen, due before Gate 2 of SDD-AGT-01: whether S or a GOD holder raises a `god_act` request on a project without membership.

The staleness of Q7 and Q8, the inbox kinds of Q9 and the inbox's functions outside the GOD act of Q10 are already built (migration 0166 at 20a18a6d9). T-AGT01-02 already has the tests that a request stays stale after a new membership and after a new admission, and the two rotation tests of Q8; it adds the tests of plan row INB-01 that are not there yet. It changes four existing tests, each of which raises a request that the rule names its raiser to grant, now refused `request_own_grant` at the raise: S's own `spending` request (approval_requests.test.ts), the holder's `god_act` requests of the party test and of the test "god_act: a stale act makes its request stale" (approval_requests.test.ts), and S's `god_act` request of the staging case "a raise held open and the approval of its GOD act" (approval_requests_locks.test.ts). Part 5 needs no build work, and T-GOD02-05 gets a pointer only: migration 0163 (T-CH01-01, merged with PR #673) already refuses a GOD change or delete of the two kinds. No database push comes with this revision; each push keeps its own authorization (DEC-066).

## 5. Risks

- `raise_request` refuses in the same transaction, so no request stays written. A person whom the rule names as granter is refused `request_own_grant` when they raise. `who_grants` names only an admitted person, so a runner is never refused this way.
- Under Q7 A, no transaction writes the mark when an agent account's credential expires: the request reads stale from that time, and its stored state stays pending until the next grant of a kind with no act of its own, the next decline, an act's trigger, a rotation, a retirement or the end of the account's membership of the request's project records the mark. The inbox shows it as stale in the meantime.
- Under Q5 A, a request whose raiser stops raising stays pending with an old digest. The granter sees the digest in the request; T-AGT01-03's screen shows it.
- Two agent accounts on one pull request can each hold a pending `dangerous_merge` request. S sees both in the inbox, and each runner merges only by its own grant.

## 6. Package candidate hashes

SHA-256 of each changed approved file at the package commit, as `git show <commit>:<path> | shasum -a 256` computes it. The manifest is not hashed here. Package commit: candidate 11 (5d1c8a867; earlier candidates 8cdd64922, 8c189bbdb, 40b4a7c60, 816f9e5d8, f0d005e2e, 8d2ef0d77, 0a50a3512, f4aa84dbc, a3e239dda and b8ac63a3d).

| File | SHA-256 |
|---|---|
| `sdd/specs/sdd-first-gui/spec.md` | 632c588360f8ced858499e5f164aacd5af10599893a4ee194e3c5618243c2ad6 |
| `sdd/plan/plan.md` | 91a2bef8a294c78c743268549bfd306cb5c21362c17a3e87bf8b7b9bc1b660ea |
| `sdd/tasks/tasks.md` | e6a6f25529f25b3f23ba52e998d5e845a798a76b142ba8873da7f11838b36d6e |
| `sdd/plan/adr/ADR-016-god-record.md` | c0933e644d089f77c05f0bcad234f996a692ecd3a9e2ccfc4c96c0c565042cab |
| `sdd/plan/adr/ADR-019-agent-account-inbox-runner.md` | 2b4fc21441f778c6c2926b01acda1cb9e2b38f927d7c7f41aa50e322839b368e |

## 7. Review history

- Round 8 (independent agent review, candidate 10 at 8cdd64922): 0 high, 2 medium, 6 low, all answered in candidate 11. M1: ADR-016 point 4 lists the inbox's functions outside the act's operations (Q10). M2: REQ-GOD-05, ADR-019 and T-AGT01-02 make `request_own_grant` and `not_request_granter` a named exception to the never list, and the reason of Q1 names what the never list holds. L1: four existing tests change, and approval_requests_locks.test.ts is in the files of T-AGT01-02. L2: the writers of the stale mark after an expiry. L3: AC-INB-01 states the expiry case of Q8. L4: the section 1 counts. L5: the session row names Q1 to Q10. L6: standing.md says "an approved text".
- Round 7 (independent agent review, candidate 9 at 8c189bbdb): 0 high, 1 medium, 7 low, all answered in candidate 10. M1: the Q9 trade-off says that no function corrects a grant yet. L1: the two existing tests that change. L2: `request_own_grant` and `agent_unattended` go into `god_rule_texts()` by a migration. L3: the writers of the stale mark for an act kind. L4: the Q2 trade-off. L5: the section 17 row Q1. L6: "its purpose, which is not its kind". L7: T-AGT01-01 in separate sentences.
- Round 6 (independent agent review, candidate 8 at 40b4a7c60): 0 high, 2 medium, 12 low, all answered in candidate 9. M1: an approval request changes by the inbox's functions and triggers, a request grant only by `grant_request` and `decline_request` (REQ-GOD-05, ADR-016 point 4, Q9). M2: plan row INB-01 gives both codes of Q6. L1: the session row. L2: the sources Q1 and Q3 in sections 16 and 17. L3: REQ-INB-03 names the party check. L4: section 4 item 8 names agt01-inbox-setaside. L5: the rotation tests exist. L6: the section 1 counts and the Q6 row of section 17. L7: god.ts in the files of T-AGT01-02. L8: `god_rule_texts()` is the migration's. L9: plan row INB-01 tests the Organization screen. L10: another raiser's `approved_text_change` request stays pending. L11: REQ-INB-02 names `dangerous_merge`. L12: REQ-GOD-02 names the purpose.
- Round 5 (independent agent review, candidate 7 at 816f9e5d8): 0 high, 3 medium, 8 low, all answered in candidate 8. M1: Q10 and part 10, the inbox's functions outside the GOD act, and the open item agt01-inbox-setaside in place of ch01-session-setaside-mechanism. M2: the delete consequence in the Q9 trade-off. M3: T-AGT01-03 and section 4 item 7, no "runs unattended" for an agent account on the Organization screen. L1: ADR-016 derives_from. L2: agt01-03-questions answered by DEC-459 (3) and (4), and section 4 item 8. L3: record citations by token. L4: every writer of the stale mark after an expiry. L5: Q8 B. L6: part 5 needs no build work. L7: risk 1. L8: the section 16 paragraph in short sentences, "that the raiser pushes".
- Round 4 (independent agent review, candidate 6 at f0d005e2e): 1 high, 2 medium, 8 low, all answered in candidate 7. H1: the T-AGT01-02 code bound at 20a18a6d9 leaves requests pending at a rotation; Q8 recommends that, and every rotation text and section 4 follow it. M1: Q9 and part 9, the inbox kinds. M2: ADR-019 "GOD and these rules", T-AGT01-01 and the Q1 trade-off say which codes a GOD act sets aside now. L1: AC-INB-01 names every raiser cause and Q8. L2: "its raiser raises a new one". L3: REQ-GOD-02 refers to REQ-AGT-01. L4: the REQ-UI-04 row. L5: the ADR-019 derives_from sources and PRG-3122. L6: agt01-round2-questions in section 4. L7: the tests that exist. L8: the section 1 texts of plan and tasks split into sentences.
- Round 3 (independent agent review, candidate 5 at 8d2ef0d77): 1 high, 2 medium, 5 low, all answered in candidate 6. H1: section 4 names the bound commits of T-AGT01-01 to T-AGT01-03 and the six changes they make before they merge. M1: "the raiser checks of a new request" with the list in every place, and the check of who grants does not make a request stale. M2: Q8 and part 8, the rotation. L1: risk 1. L2: agents.ts in the files of T-AGT01-02. L3: the Q7 sentences made plain. L4: agt01-03-questions named in section 4. L5: plan row INB-01 tests that the stale mark stays.
- Candidate 5: part 7 and Q7 added (PRG-3121), before review round 3.
- Round 2 (independent agent review, candidate 3 at f4aa84dbc): 1 high, 3 medium, 6 low, all answered in candidate 4. H1: the check constraint on an unattended agent account removed from ADR-019 point 1 and T-AGT01-01, because a GOD act could not set it aside (Q1 A, REQ-GOD-05); the function refusal and the backfill to `job` stay. M1: the gate kinds of Q6 stated in REQ-INB-04, AC-INB-01, ADR-019 point 3 and the role table. M2: REQ-INB-03 names a person as a raiser. M3: the raiser's digest check removed from AC-INB-01 and plan row INB-01; REQ-INB-03 and ADR-019 point 3 name the commit that the raiser pushes. L1: the order of the two checks. L2: "another service identity". L3: the plan section 1 bullet. L4: the ADR-019 derives_from line. L5: the anchors of section 2. L6: two sentences made active or separate.
- Round 1 (independent agent review, candidate 2 at a3e239dda): 0 high, 6 medium, 10 low, all answered in candidate 3. M1: plan row GOD-02 and a pointer in T-GOD02-05. M2: REQ-GOD-02 names agent account or scheduled job. M3: the purpose of existing identities and a check constraint (ADR-019 point 1, T-AGT01-01); risk 1 removed. M4: Q6 added, the texts carry A. M5: the raiser's digest check for an `approved_text_change` request, and the general staleness sentence qualified for that kind. M6: PRG-3120 records the coordinator's report; part 6 cites it. L1: "pairing, use, revocation and the end of an admission", migrations 0163 and 0164. L2, L3, L4: the trade-offs of Q1, Q4 and Q2. L5: "the same raiser". L6: "the same file of the same project (or of no project)". L7: the lists of places and sources. L8: the REQ-UI-04 row "Approval inbox". L9: two more planned files for T-AGT01-01. L10: section 2 for the section sign, shorter sentences, and "for every signed-in person".
