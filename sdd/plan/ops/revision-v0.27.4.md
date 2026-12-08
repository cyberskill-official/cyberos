---
id: REV-SDD-027-4
title: Revision v0.27.4 - change manifest (the AGT-01 inbox answers - the staleness of a dangerous merge request by raiser, no grant of one's own request, the frame's link to the approval inbox, no unattended agent account; the paired-credential kinds of REQ-GOD-05)
date: 2026-12-08
status: package candidate 2 (Q5 added), for review rounds and Gate 1; not approved
derives_from: DEC-459 (Stephen's answers to the AGT-01 inbox questions, as the coordinator reported them, 21:30 +07, PRG-3119); DEC-458 Q6 A (the open item god-paired-credential-kinds, PRG-3114); REQ-UI-03; REQ-AGT-01; REQ-INB-02; REQ-INB-04; REQ-RUN-01; REQ-GOD-05; ADR-016 point 4; ADR-019
owner: Stephen Cheng (Gate 1); Claude (analyst, draft)
branch: analyst/revision-v0.27.4-2026-12-08
---

# Revision v0.27.4 - the AGT-01 inbox answers and the paired-credential kinds

Numbers (DEC-178): this branch is made from the head of revision v0.27.3 (54ab6f45d) and merges after it. It records DEC-459 and its rows from PRG-3119, after the rows of revision v0.27.3 (PRG-3113 to PRG-3118). If another branch takes those numbers first, the pull request that merges second records its rows again with the next free numbers.

This package has six parts. Parts 1 to 4 are Stephen's answers of DEC-459. Part 5 is the open item god-paired-credential-kinds (DEC-458 Q6 A). Part 6 is a gap that the coordinator reported after DEC-459; Gate 1 question Q5 asks for its answer, and the texts carry the recommended one.

1. The staleness of a `dangerous_merge` request is limited to one raiser. Revision v0.27.3 says that a new request of that kind for the same repository and pull request makes each earlier pending one stale. Two agent accounts can work on one pull request; then a request of one account would make the request of the other stale. Stephen's answer: a new request makes stale only the pending requests that the same agent account raised for that repository and pull request. A runner uses only the requests that its own agent account raised.
2. A person never grants their own request. The texts say that the agent account never grants. They do not say what happens when a person raises a request and the rule names that same person as the granter (for example, a project's approver who raises an `approved_text_change` request on that project). Stephen's answer: `raise_request` refuses a request for which `who_grants` names the raiser.
3. The frame links to the approval inbox. REQ-UI-03 lists the frame's links; the inbox is not among them. Stephen's answer: add it.
4. No unattended agent account. REQ-GOD-02 lets S register an identity that runs unattended as a scheduled job. Under REQ-GOD-09 an unattended identity's GOD acts apply at once under the standing statement, with no person directing the session. ADR-019 makes an agent account an identity of purpose `agent`. No text says whether an agent account can be unattended. Stephen's answer: the registration of an identity of purpose `agent` with `unattended` true is refused until an approved text allows it.
5. The paired-credential kinds. Migration 0163 makes `paired_credentials` and `pairing_authorizations` kinds that no GOD change or delete applies to (`god_owner_record_kinds()`). REQ-GOD-05 and ADR-016 point 4 do not list them. This revision adds them, as DEC-458 Q6 A says.

6. The staleness of an `approved_text_change` request (the coordinator's report, after DEC-459). REQ-INB-03 and ADR-019 point 3 say that a request is stale when its subject changed. For an `approved_text_change` request the subject is a file of the repository. The database cannot read the repository, and no text names a step or a caller that reports the file's new digest, so such a request never becomes stale from its subject. The recommended fix follows DEC-456 Q2 and Stephen's 21:30 answer for `dangerous_merge`: a new `approved_text_change` request for the same file makes each earlier pending one of the same raiser stale, in the same transaction.

## 1. Changes to the approved subject

| File | Change | Source |
|---|---|---|
| `sdd/specs/sdd-first-gui/spec.md` | version 0.32. Section 2 role table, row "Grant or decline an approval request": one clause. REQ-UI-03 (1): the link to the Approval inbox. REQ-AGT-01: one sentence. REQ-INB-02: the staleness clause limited to the same agent account, and one sentence for the runner. REQ-INB-03: one sentence (Q5). REQ-INB-04: one sentence. REQ-RUN-01: one clause. REQ-GOD-05: one clause. AC-AGT-01, AC-INB-01, AC-RUN-01: one clause or sentence each. Section 16: the paragraph "Decided for SPEC v0.32". Section 17: rows DEC-459, DEC-458 Q6 and Q5 | DEC-459, DEC-458 Q6, Q5 |
| `sdd/plan/plan.md` | version 0.37 (derives from spec v0.32). Section 1: one order bullet for revision v0.27.4. Section 31 item 8: one clause. Rows AGT-01, INB-01, RUN-01 and 89: one clause each | DEC-459, DEC-458 Q6 |
| `sdd/tasks/tasks.md` | version 0.37 (derives from spec v0.32 and plan v0.37). Section 1: the row "v0.27.4 package". T-AGT01-01: the refusal of an unattended agent account. T-AGT01-02: the staleness by raiser, the refusal of one's own request and the staleness of an `approved_text_change` request (Q5). T-AGT01-03: the frame's link, and one more planned file. T-RUN01-03: the runner's own requests | DEC-459 |
| `sdd/plan/adr/ADR-016-god-record.md` | status: point 4 qualified by revision v0.27.4; derives_from: DEC-458 Q6 and spec v0.32. Point 4: the two kinds added to the list that a GOD change or delete does not touch | DEC-458 Q6 |
| `sdd/plan/adr/ADR-019-agent-account-inbox-runner.md` | status: points 1, 2, 3, 5 and 6 amended in revision v0.27.4; derives_from: DEC-459 and REQ-INB-03. Point 1: the refusal of an unattended agent account. Point 2: the refusal of one's own request, and the staleness by raiser. Point 3: the subject keys, the lock and the staleness of an `approved_text_change` request (Q5). Point 5: the runner's own requests. Point 6 and "GOD and these rules": the two new codes | DEC-459 |

The constitution, the architecture and the other ADRs do not change.

## 2. The exact changed text

Spec header: `version: 0.32`.

Spec section 2 role table, row "Grant or decline an approval request", after "never an agent account, its own requests included;": "(SPEC v0.32) never the person who raised the request;"

REQ-UI-03 (1), after "My AI keys (REQ-KEY-03; added by SPEC v0.14),": "the Approval inbox (`/inbox`, REQ-INB-01; added by SPEC v0.32),"

REQ-AGT-01, after "that S registers with an answerable person.": "(SPEC v0.32, DEC-459) It is not registered to run unattended: the registration of an agent account marked unattended is refused until an approved text allows it."

REQ-INB-02, in place of "and a new request of kind `dangerous_merge` for the same repository and pull request makes each earlier pending one stale in the same transaction.": "and a new request of kind `dangerous_merge` makes each earlier pending one of that kind that the same agent account raised for the same repository and pull request stale in the same transaction (revision v0.27.4, DEC-459: a pending request of another agent account stays pending). A runner uses only the requests that its own agent account raised."

REQ-INB-04, after "The agent account never grants, its own requests included.": "(SPEC v0.32, DEC-459) A person never grants their own request: a request for which the rule names the person who raises it as the person who grants it is refused."

REQ-INB-03, after "and the agent raises a new one.": "(SPEC v0.32, revision v0.27.4) The database cannot read the repository, so it cannot see that an approved file changed: the raiser of a request for a change to approved text raises a new request when the file changes, and a new request of that kind for the same file makes each earlier pending one that the same raiser raised for that file stale in the same transaction."

REQ-RUN-01, "S's grant of a dangerous merge request" becomes "S's grant of a dangerous merge request that its own agent account raised (SPEC v0.32)".

REQ-GOD-05, after "its credential or its answerable-person changes (revision v0.26.8),": "or to a row of a paired credential or a pairing authorization, which change only by pairing, revocation and the end of an admission (revision v0.27.4, DEC-458 Q6),"

AC-AGT-01, at the end of its text: "(SPEC v0.32) Its registration marked unattended is refused, and no identity is written."

AC-INB-01, in place of "and a new request of kind `dangerous_merge` for the same repository and pull request makes each earlier pending one stale in the same transaction (revision v0.27.3, DEC-456).": "and a new request of kind `dangerous_merge` makes each earlier pending one of that kind that the same agent account raised for the same repository and pull request stale in the same transaction (revision v0.27.3, DEC-456; revision v0.27.4, DEC-459), a pending one of another agent account staying pending. (SPEC v0.32) A request for which the rule names the person who raises it as the person who grants it is refused, and no request is written. A new request for a change to approved text makes each earlier pending one that the same raiser raised for the same file stale in the same transaction."

AC-RUN-01, "merges it only when S's grant and Stephen's approval both cover the head commit" becomes "merges it only when S's grant of a request its own agent account raised (SPEC v0.32) and Stephen's approval both cover the head commit".

Spec section 16, new paragraph: "Decided for SPEC v0.32 (revision v0.27.4; DEC-459, Stephen's answers as the coordinator reported them; DEC-458 Q6). A new request of kind `dangerous_merge` makes stale only the pending requests of that kind that the same agent account raised for the same repository and pull request, and a runner uses only the requests that its own agent account raised (REQ-INB-02, REQ-RUN-01). A person never grants their own request: a request for which the rule names the person who raises it as the person who grants it is refused (REQ-INB-04). The frame links to the Approval inbox (REQ-UI-03). An agent account is not registered to run unattended until an approved text allows it (REQ-AGT-01). A paired credential and a pairing authorization are kinds that no GOD change or delete applies to (REQ-GOD-05). The database cannot see that an approved file changed, so a new request for a change to approved text makes stale each earlier pending one that the same raiser raised for the same file (REQ-INB-03; revision v0.27.4 Q5)."

Spec section 17, three new rows:

| DEC-459 (SPEC v0.32, revision v0.27.4) | REQ-UI-03; REQ-AGT-01; REQ-INB-02; REQ-INB-04; REQ-RUN-01; AC-AGT-01; AC-INB-01; AC-RUN-01; §2 role table |
| DEC-458 Q6 (SPEC v0.32, revision v0.27.4) | REQ-GOD-05 |
| Revision v0.27.4 Q5 (SPEC v0.32) | REQ-INB-03; AC-INB-01 |

Plan header: `version: 0.37` and `derives_from: SPEC-SDD-001 v0.32;`. Tasks header: `version: 0.37` and `derives_from: SPEC-SDD-001 v0.32; PLAN-SDD-001 v0.37;`.

Plan section 1, new bullet: "- The package of revision v0.27.4 (DEC-459, DEC-458 Q6; plan v0.37) comes as an ordered list with no dates (DEC-359). SDD-AGT-01's T-AGT01-01 refuses the registration of an agent account marked unattended; T-AGT01-02 limits the staleness of a `dangerous_merge` request to the requests of the same agent account and refuses a request whose granter is its raiser, and makes the same raiser's earlier pending `approved_text_change` requests for the same file stale (Q5); T-AGT01-03 adds the frame's link to the approval inbox. SDD-RUN-01's T-RUN01-03 and row RUN-01 use only the runner's own requests. Row 89 names the paired-credential kinds that no GOD change or delete applies to, as migration 0163 already builds."

Plan section 31 item 8, "only when S's grant," becomes "only when S's grant of a request its own agent account raised (revision v0.27.4, DEC-459),".

Plan row AGT-01, after "AC-AGT-01": ", the registration of an agent account marked unattended refused `agent_unattended` (revision v0.27.4, DEC-459)"

Plan row INB-01, at the end of its test text: "; (revision v0.27.4, DEC-459) a new `dangerous_merge` request leaving another agent account's pending request pending, a request whose granter is its raiser refused `request_own_grant`, a new `approved_text_change` request making the same raiser's earlier pending one for the same project and path stale (revision v0.27.4 Q5), and the frame's link to the approval inbox on every signed-in screen"

Plan row RUN-01, in place of "which makes each earlier pending one stale (revision v0.27.3, DEC-456),": "which makes each earlier pending one of its own agent account stale (revision v0.27.3, DEC-456; revision v0.27.4, DEC-459), the runner using only its own agent account's requests,"

Plan row 89, after "the `installation_settings` and `shell_handovers` rows": ", the `paired_credentials` and `pairing_authorizations` rows (revision v0.27.4, DEC-458 Q6; migration 0163)"

Tasks section 1, new row:

| v0.27.4 package: within SDD-AGT-01's, SDD-RUN-01's and SDD-GOD-02's approved scope. T-AGT01-01 refuses the registration of an agent account marked unattended; T-AGT01-02 limits the staleness of a `dangerous_merge` request to the same agent account's requests and refuses a request whose granter is its raiser, and a new `approved_text_change` request makes the same raiser's earlier pending ones for the same file stale (Q5); T-AGT01-03 adds the frame's link to the approval inbox; T-RUN01-03 uses only its own agent account's requests (DEC-459). The paired-credential kinds that no GOD change or delete applies to are stated (DEC-458 Q6); migration 0163 already builds them. Places: spec v0.32 REQ-UI-03, REQ-AGT-01, REQ-INB-02, REQ-INB-03, REQ-INB-04, REQ-RUN-01, REQ-GOD-05, AC-AGT-01, AC-INB-01, AC-RUN-01, the §2 role table, section 16, section 17; plan v0.37 section 1, section 31 item 8, rows AGT-01, INB-01, RUN-01, 89; ADR-016 point 4; ADR-019 points 1, 2, 3, 5 and 6 | manifest sdd/plan/ops/revision-v0.27.4.md | tasks v0.37 section 1, T-AGT01-01, T-AGT01-02, T-AGT01-03 (section 36), T-RUN01-03 (section 37) |

T-AGT01-01, at the end of its task text: "; (tasks v0.37, revision v0.27.4, DEC-459) `register_service_identity` takes the purpose and refuses an identity of purpose `agent` with `unattended` true, raising `agent_unattended`, which `agents.ts` declares, with a test"

T-AGT01-02, "then marks each earlier pending request of that kind for the same repository and pull request `stale`, in the same transaction;" becomes "then marks each earlier pending request of that kind that the same agent account raised for the same repository and pull request `stale`, in the same transaction (tasks v0.37, revision v0.27.4, DEC-459: a pending request of another agent account stays pending, with a test);". After "and S where the request names no project.": "(tasks v0.37, revision v0.27.4, DEC-459) `raise_request` refuses a request for which `who_grants` names the raiser, raising `request_own_grant`, which `agents.ts` declares, with a test for a person whom the rule names; (tasks v0.37, revision v0.27.4 Q5) the `subject` of an `approved_text_change` request holds `path` and `sha256`, equal to `subject_sha256`, and `raise_request` of that kind takes a transaction advisory lock on the project (or none) and the path, then marks each earlier pending request of that kind that the same raiser raised for the same project and path `stale`, in the same transaction, with a test."

T-AGT01-03, after "S's registration of an agent account on the Organization screen": "; (tasks v0.37, revision v0.27.4, DEC-459) the frame's link to the approval inbox (REQ-UI-03), on every signed-in screen". Files column: "app/src/ui/Shell.tsx (tasks v0.37)" added.

T-RUN01-03, in place of "which makes each earlier pending one stale (DEC-456);": "which makes each earlier pending one of its own agent account stale (DEC-456, DEC-459); (tasks v0.37) the runner uses only the requests that its own agent account raised;"

ADR-016 status and derives_from: the status line ends `point 4 qualified by revision v0.27.3; point 4 qualified by revision v0.27.4)`; the derives_from line ends `; DEC-458 Q6 and SPEC v0.32 (revision v0.27.4)`.

ADR-016 point 4, "and every `shell_handovers` row (a sign-in handover, which starts a session as the person it names), is refused" becomes "every `shell_handovers` row (a sign-in handover, which starts a session as the person it names) and (revision v0.27.4, DEC-458 Q6) every `paired_credentials` and `pairing_authorizations` row (which change only by pairing, revocation and the end of an admission; migration 0163), is refused".

ADR-019 status and derives_from: the status line ends `points 2 and 3 amended in revision v0.27.3; points 1, 2, 3, 5 and 6 amended in revision v0.27.4)`; the derives_from line ends `; revision v0.27.4: DEC-459, spec v0.32 REQ-UI-03, REQ-AGT-01, REQ-INB-02, REQ-INB-03, REQ-INB-04, REQ-RUN-01`.

ADR-019 point 1, after "an agent account is an identity with `purpose = 'agent'`.": "(revision v0.27.4, DEC-459) `register_service_identity` refuses an identity of purpose `agent` with `unattended` true (`agent_unattended`) until an approved text allows it."

ADR-019 point 2, after "it requires the raiser to be a current member of that project.": "(revision v0.27.4, DEC-459) It refuses a request for which `who_grants` names the raiser (`request_own_grant`): a person never grants their own request." And "then marks each earlier pending request of that kind for the same repository and pull request `stale`, in the same transaction." becomes "then marks each earlier pending request of that kind that the same agent account raised for the same repository and pull request `stale`, in the same transaction (revision v0.27.4, DEC-459: a pending request of another agent account stays pending)."

ADR-019 point 3, after "is marked `stale` and cannot be granted.": "(revision v0.27.4) The database cannot read the repository, so for an `approved_text_change` request nothing reports the file's current digest: its `subject` holds `path` (the file's repository path) and `sha256`, equal to `subject_sha256`; the raiser raises a new request when the file changes; `raise_request` of that kind takes a transaction advisory lock on the project (or none) and the path, then marks each earlier pending request of that kind that the same raiser raised for the same project and path `stale`, in the same transaction."

ADR-019 point 5, after "both cover the head commit": "; (revision v0.27.4, DEC-459) it uses only the requests that its own agent account raised".

ADR-019 point 6, the code list gains "; revision v0.27.4, DEC-459: `request_own_grant`, `agent_unattended`". "GOD and these rules" names `request_own_grant` and `agent_unattended` among the ordinary rule codes.

## 3. Questions for Gate 1

Q1. What can a GOD act do with the two new refusals, `request_own_grant` and `agent_unattended`?
- A. They are ordinary rule codes, as `not_request_granter` is: a GOD act may set them aside with its statement of the risks and its entry (D-065, spec REQ-AGT-03). In CyberSkill's installation and this repository no agent account holds GOD. Trade-off: on a customer's installation, S, or a GOD holder, can make an unattended agent account or grant a request of their own, each by a recorded act.
- B. Both are never set aside (codes on the never list of `god.ts`). Trade-off: "until a text allows it" holds on every installation; the never list grows past who is S and the record's own rules.
Recommendation: A. The manifest carries A. D-065 keeps every product rule settable by a recorded act, and the never list holds only who is S and the GOD record's own terms.

Q2. When the rule names the raiser as the granter (for example a project's approver who raises an `approved_text_change` request on that project, or S who raises a `db_push` request), the request is refused. Is that the answer?
- A. Yes. No one else can grant it, so that person makes the act directly or does not make it. Trade-off: that person cannot use the inbox to record a request of their own.
- B. No: S's own request is allowed and S grants it. Trade-off: the record has a grant by the person who asked.
Recommendation: A. It is Stephen's answer as reported ("a person never grants their own request").

Q3. Who sees the frame's link to the approval inbox?
- A. Every signed-in person. A person with no request sees an empty list. Trade-off: one more link for members who never grant.
- B. Only a person whom a rule can name as granter (S and the designated approvers). Trade-off: the frame reads the person's roles for one link.
Recommendation: A. The manifest carries A. The frame stays the same for every person, and the count beside My work already shows waiting items.

Q4. Does this revision carry god-paired-credential-kinds?
- A. Yes, as part 5. Migration 0163 already builds it, so no task changes for it.
- B. No, a later revision.
Recommendation: A. DEC-458 Q6 A asks for a later revision; this is the next one.

Q5. How does an `approved_text_change` request become stale when its file changes? (The coordinator's report, after DEC-459.)
- A. As DEC-456 Q2 does for `dangerous_merge`: a new `approved_text_change` request for the same project and path makes each earlier pending one of the same raiser stale, in the same transaction, under an advisory lock on the project and the path. The raiser raises a new request when the file changes. Trade-off: a request goes stale only when its raiser raises again; a raiser that does not raise again leaves a request for an old digest pending, and the granter reads the digest in the request.
- B. A named caller reports the file's current digest: the analyst's or the runner's step calls a function that records the path's digest after each push, and the request is stale when the recorded digest differs. Trade-off: one more function and one more step to keep; a missed call leaves the request pending.
- C. The grant step checks the digest: the inbox shows the request's digest, and the granter's screen reads the file's digest at the head of the base branch through the code host before the grant. Trade-off: the application reads the code host for this kind; it is new access.
Recommendation: A. The manifest carries A. It uses the rule that Stephen approved for `dangerous_merge` (same raiser), and it needs no new access.

## 4. Where it lands, and the in-flight effect

The revision merges after revision v0.27.3. None of T-AGT01-01, T-AGT01-02, T-AGT01-03 and T-RUN01-03 is built yet, so each builds the new text from the start. Part 5 changes no task: migration 0163 (T-CH01-01, merged with PR #673) already refuses a GOD change or delete of the two kinds. No database push comes with this revision; each push keeps its own authorization (DEC-066).

## 5. Risks

- ADR-019 point 1 does not say which purpose T-AGT01-01's migration gives an existing identity. After this revision an unattended one cannot get the purpose `agent`. Before the migration, the implementer reads back the existing identities and reports each unattended one with the purpose it gets.
- `raise_request` refuses before it writes. A runner that is refused `request_own_grant` has a configuration fault (its agent account named as a granter), and it stops and reports; no request is written.
- Under Q5 A, a request whose raiser stops raising stays pending with an old digest. The granter sees the digest in the request; T-AGT01-03's screen shows it.
- Two agent accounts on one pull request can each hold a pending `dangerous_merge` request. S sees both in the inbox, and each runner merges only by its own grant.

## 6. Package candidate hashes

SHA-256 of each changed approved file at the package commit, as `git show <commit>:<path> | shasum -a 256` computes it. The manifest is not hashed here. Package commit: candidate 2 (a3e239dda; candidate 1 was b8ac63a3d, before Q5).

| File | SHA-256 |
|---|---|
| `sdd/specs/sdd-first-gui/spec.md` | 7b9c4b82d588393c93a442f0e99f9e4446469b1e64710413e517ce7a6accdcbd |
| `sdd/plan/plan.md` | f249d7623bad55f0d17b2a63caf8823622be7608ba7d5becad3aed6bd1e82a73 |
| `sdd/tasks/tasks.md` | 6716530930b87be707a0d799bc0ff3837469965466a55cd2556138b2e8ac2bb4 |
| `sdd/plan/adr/ADR-016-god-record.md` | 027175c7a67f6e7cbf45c76de75429464422c87b526fbb9dc3b057b0e89038b2 |
| `sdd/plan/adr/ADR-019-agent-account-inbox-runner.md` | 7d164fa4cbbecd644b0844bd7d7f62d70eefc62d69b47bff61066df9ca161190 |

## 7. Review history

No review round yet.
