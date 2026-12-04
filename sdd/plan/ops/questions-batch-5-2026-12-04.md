# Questions batch 5: the open SDD-GOD-02 questions, and scoping revision v0.27 (2026-12-04)

Analyst session of 2026-12-04, started 00:17 +07, branch `analyst/settle-god02-questions-2026-12-04`. Source: the implementer session's notes (its scratchpad `rows.md`, every line marked "analyst") and Stephen's opening message, which ordered the items by the task they block. Approved subject: `fe17afc8` (DEC-369). Code read at `787dcf398` (branch `impl/sdd-god-02-record`, migrations 0146 to 0148, unmerged and applied to no shared database).

Each item ends in one of three forms. A clarification reads the approved text as it stands and settles the build now; Stephen may overrule it, and nothing waits for him. A question needs Stephen's answer and becomes a decision row. A revision item is an approved-text change, carried by revision v0.26.3 to Gate 1 (part C). Answer part B as "as recommended" or name the exceptions (DEC-333). Part D is for scoping v0.27 only: nothing there is decided.

## Part A. Clarifications, settled now within the approved text

### A1 (item 0a; blocks T-GOD02-03): the GOD record entry of a `run_job` act

Ruling: `god_record.subject_id` is `text` (option 1). Migration 0146 is changed in place before its first merge; it has reached no shared database. A record's subject is written as its uuid's text form, a job route's as its path.

Grounds: ADR-016 point 5 lists the record's columns without types, so the type is the build's choice. Point 1a says the `run_job` entry "records the approval: the identity, the approver and the route", and plan row GOD-02 asks for "one entry with every field". Option 2 (subject id null, the route only in the digest and the statement) leaves an entry with no subject a reader or `god_entries_for_project` can match, which fails both. The entry's digest does not change for any existing value: `jsonb_build_object` writes a uuid and its text form as the same JSON string, so every carried entry hashes as before. The carried overrides' `subject_id` is cast to text; `god_entries_for_project` (T-GOD02-06) compares the project's id as text.

Unblocks: `run_job`, the subject kind `job_route`, the declared text of each route, and `job:scheduler_only` in `god_rule_texts`.

### A2 (item 0b; blocks T-GOD02-03): `use_god_act` makes no maintenance check

Ruling: confirmed. `use_god_act` is the third named exemption of the maintenance test, beside `set_maintenance` and `authorize_object_access`.

Grounds: DEC-126 made every write function refuse while the recovery flag is set. ADR-016 point 1a and the T-GOD02-03 row, approved later by DEC-369, say `use_god_act` "makes no maintenance check of its own", so for that one function the approved text narrows DEC-126. Point 1a needs it. Among the refusals a pairing act may set aside is `maintenance_guard`'s in `pair_device`, which calls `use_god_act` first. The three ops checks (`health-check`, `journal-check`, `god-check`) run during maintenance for the scheduler too. Nothing runs that the scheduler could not run: the job gate makes the scheduler's 503 checks before the use, and the identity's claim keeps `maintenance_guard` before it (point 1a: "every other device check applies unchanged"). A refusal after the use rolls the use back in the same transaction, so a refused call spends no act. The test's comment cites ADR-016 point 1a and DEC-369.

### A3 (item 1, M3; blocks T-GOD02-04): which operations a GOD act may run

Ruling: the general path. Every protected operation is a declared GOD operation: each function granted to `service_role` that a route calls (spec section 6), and `god_read`, `god_change`, `god_delete`, `run_job`, `queue_inference`, `create_pairing_code` and `record_override`. The four entries in today's registry are the start of that list, not its end. `god_operations()` stays a declared list, equal to `god.ts`. A test over the schema fails on a function granted to `service_role` that is neither in the list nor declared outside it. Declared outside it: the act functions themselves, `grant_god` and `revoke_god` (U-60 A), and the read-only views.

Grounds: REQ-GOD-05 (P): "every refusal that a protected operation raises with a declared rule code can be set aside by a GOD act naming that operation, that code and the exact subject", and "no rule is left out by omission". Plan row 89 fails on a code `god_set_aside` does not accept in a fixture act, so every code must be reachable through some declared operation. A dispatcher that accepts any function by name is rejected: it would let an act call internal helpers such as `append_god_entry` that no route calls. Revision item C7 states the list rule in the T-GOD02-04 row.

### A4 (item 3, M-1; blocks T-GOD02-04): when an act goes stale

Ruling: the build stays as it is (spec section 6, line 197). At approval the holding, the subject's digest and the statement, built again, are compared with the proposal; any difference makes the act stale. Approved texts that name fewer causes (section 5, line 178: "its subject or the holding changed"; ADR-016 point 3 and the T-GOD02-03 row: "approver, holding and digest re-checked") are aligned by revision item C5.

Grounds: the approval names the statement's digest, and REQ-GOD-04 says that without that approval nothing changes. If the statement built at approval differs (another dependent, another affected person), the approver did not approve what would run. So the statement check is what REQ-GOD-04 requires, and it covers the subject and holding checks the other texts name. The cost: any write that changes a delete's dependents between proposal and approval stales it, a `request_log` row on the project included. The holder proposes again, and the refusal names `statement_stale`. The statement screen says so in plain words.

### A5 (L-c; T-GOD02-03 low): `create_direction_token` must not confirm that an identity exists

Ruling: answer `ERR_NOT_FOUND` to anyone who may not make a token for that identity, for an existing, retired or unknown id alike. DEC-160 and DEC-163 already say a per-id route does not confirm existence to someone it refuses. This needs no new decision. Who may make a token is question B5.

### A6 (M5; T-GOD02-06 low): one vocabulary

Ruling: "GOD act" and "GOD record", as spec section 26, section 13 and REQ-GOD-08's screen (`/god`) name them, on every screen, statement and guide. "Override" stays only where the approved text keeps it: the operation `record_override`, the gates' form, and the badge text of section 13 ("`<rule>` overridden by `<holder>`"). The screen's "override act" and "override record" become "GOD act" and "GOD record".

### A7 (L8): the controls that propose an act and make a direction token

Ruling: both are owed by SDD-GOD-02. Plan section 24 clause 5 lists the propose control, and REQ-GOD-09 has a signed-in person create the token, which in a GUI-first product means a control (baseline). T-GOD02-03's row owns "the statement screen and controls". If -03 closes without them, its completion row names them under `deviations:` and opens an item for T-GOD02-06, which builds the `/god` screens: the propose form on `/god`, and the token control on the identity's row of the People tab. They come before T-GOD02-08's guides, which describe them.

### A8 (L9) and the AC-GOD-01 act part (-02 r1 a): which task decides what

Ruling: AC-GOD-04 needs a real operation. Its directed half is decided at T-GOD02-04, with a real protected operation whose refusal has a declared code, and its unattended half ("once in a scheduled job with no person") with `run_job` through the job gate, which -04 builds. T-GOD02-03 reports AC-GOD-04 as partial, with the probe operation named as a test aid. The act part of AC-GOD-01 ("including by a GOD act whose statement was approved"; "an act ... whose approval does not name the statement's digest") is decided by row 89 at T-GOD02-04 (`god:not_owner` never accepted) and rows GOD-02 and GOD-04 at T-GOD02-03 (`statement_not_approved`). Each completion row cites its part. Revision item C8 makes plan row GOD-01 cite rows 89 and GOD-04 for that part.

### A9 (item 9, L1): who cancels a job a service identity requested

Ruling: no new rule. `cancel_inference_job` refuses a non-member and anyone but the requester. The identity queues only by a GOD act that sets aside the membership refusal's declared code (DEC-368), and it cancels the same way: a GOD act naming `cancel_inference_job` and that code, under the general path of A3. Any other GOD holder may cancel it by an act setting aside "only the requester cancels", once T-GOD02-04 gives that refusal its declared code. S stops an identity's work by revoking its holding: each later call of the identity is refused `not_god_holder`, and the job expires. Cancelling on holding GOD alone, without an act, would be a new exception in ADR-016 point 1a. It is not recommended, so it is not asked.

### A10 (item 10, first half): REQ-DIST-07 and REQ-DIST-15 read with REQ-GOD-01

Ruling: the build follows REQ-GOD-01, as the code and the guide already do. Three sentences contradict it and are not in the qualified list of section 16. REQ-DIST-07: "admits the first owner as S only, never as GOD ... becomes the first GOD holder by granting GOD to themselves" and "no AI or service identity is ever S or GOD". REQ-DIST-15: "Owner recovery grants nothing else: no GOD". Section 26's opening paragraph qualifies sentences that limit GOD to human holders, and DEC-358 accepted D-065 after them. Revision item C6 qualifies the three sentences in their own text. What owner recovery does with the outgoing owner's holding is question B6.

## Part B. Questions for Stephen, ordered by the task they block

### B1 (item 2; blocks T-GOD02-04): can a GOD act make someone S?

Context: T-GOD02-04 gives every refusal a declared code that a GOD act may set aside. Two refusals decide who is S. The handover's "S only" raises `core:not_owner`, and the trigger that keeps an identity out of `org_admins` raises `core:not_admitted`, the same code as an identity holding no project role, which the section 2 matrix row lets a GOD act set aside. If either refusal can be set aside, a holder who is not S makes themselves or an agent S by an act. S holds GOD as S and alone grants and revokes it, so that holder could then revoke S's own holding. U-60 A says only S grants and revokes the role, also not by a GOD act. D-065 says a GOD act may set aside any rule except U-60 A's terms, so this turns on whether these two refusals are part of those terms.

- A (recommended): never set aside. The handover's and the recovery cancel's "S only", and "an identity is never S", raise `god:not_owner`, already one of the three codes never accepted, so the approved list stays as it is. A holder who is not S may still switch a module or set aside any other "S only" refusal by an act, as the section 2 matrix row says. Trade-off: one more thing GOD cannot do, justified only as a guard of U-60 A.
- B: never set aside, with its own new code (`god:owner_person_only`) added to the never-accepted list. Clearer refusal text, but the approved list of three codes (REQ-GOD-11, plan row 89) grows, which is a larger revision.
- C: a GOD act may set both aside, the literal reading of D-065. Then U-60 A's term holds only on paper: a holder or an agent can become S, then grant and revoke.

Produces: a decision row and revision item C1 (the section 2 matrix row, REQ-GOD-02 and REQ-GOD-05, ADR-016 points 1 and 4, plan row 89's case list).

### B2 (item 4, `pending:god-directed-read-delivery`; blocks T-GOD02-05): how a directed agent act's GOD read reaches the identity

Context: REQ-GOD-05 and ADR-016 point 4 return a GOD read's result "only in the response to the holder and approver", and for an agent act "to the identity's next request on that act, which the act's approval answers in the same transaction". In a directed act the approval is the person's request in their own session, so no request of the identity is open in that transaction. Nothing may be kept (review round 2, N3). This is the gap DEC-368 closed for queued inference.

- A (recommended): the same once-only use as DEC-368. The approval applies the act and keeps in its entry the digest of each row read (the approver's response carries the rows, as now). The identity's next request on the act (`POST /api/v1/god/acts/{id}/read`, its credential) calls `use_god_act` (operation `god_read`, the caller as holder, within 15 minutes), reads the same rows again by `god_read` inside that use, and returns them only if each row's digest equals the one the entry keeps. Otherwise, or when the act is not usable, it answers `act_not_usable`, nothing is returned and the holder proposes again. Nothing is stored. Trade-off: one more operation for `use_god_act` and its trigger, and the content the identity receives is checked, not cached.
- B: the result goes only to the approver, who passes it on by hand. Smallest change, but a directed agent cannot read what it was allowed to read, which limits GOD for agents.
- C: the identity's request waits (a bounded long poll) until the approval. Declined for queuing in DEC-368 option B: no transport in the app, and a late approval loses the result.

Produces: a decision row, revision item C2 (ADR-016 points 1a, 3 and 4, REQ-GOD-05 and REQ-GOD-11, T-GOD02-05, plan row GOD-02), and `resolves:god-directed-read-delivery` when v0.26.3 is approved.

### B3 (item 5, M2; blocks T-GOD02-05): a GOD change or delete of the owner's and the holdings' records

Context: REQ-GOD-05 gives every record kind a GOD change and a GOD delete. Changing or deleting a `god_holders` row, S's `org_admins` row, a holder's `users` row, a holding identity's `service_identities` row or its credential would revoke or move a holding without S, against U-60 A. Interim build: all five kinds refused `[god:not_owner]`.

- A (recommended): refused `[god:not_owner]` where the change or delete would start, end or alter a holding or change who is S: every `god_holders` and `org_admins` row, every `service_identities` and `service_credentials` row, and the `users` row of S, of a current holder or of any service identity. A person's `users` row that is none of those may be changed or deleted by an act, like any record (D-065: "the data itself"). The check is made at proposal and again at approval, where a changed fact makes the act stale.
- B: all five kinds always refused (the interim). Simplest, but no GOD act can erase a person who never held anything, which D-065 allows.
- C: every kind allowed, the literal REQ-GOD-05. A holder who is not S could then revoke S's holding by deleting a row.

Produces: a decision row and revision item C3 (REQ-GOD-05's "every record kind ... has a GOD change and a GOD delete" qualified, ADR-016 point 4, plan row 89's exception list).

### B4 (item 6, M1; blocks T-GOD02-05): a file that another record still names

Context: ADR-016 point 4 has a delete remove "the files a removed attachment row names". Files are stored by content, so one file can back the attachments or evidence of other records that the act does not name. Interim build (`god_dependents`): a row that exists only for the file (today `object_mirror_log`) goes with the file, and the file stays when any row outside the delete still names it.

- A (recommended): the interim rule. The statement lists each file that stays and the record that keeps it; the holder can name those records in the same act or a later one.
- B: remove the file and every record that names it. The delete reaches records the act did not name, such as another package's evidence.
- C: remove the file and leave the references. Breaks byte-exact custody for the other records, and their checks fail later.

Produces: a decision row and revision item C4 (ADR-016 point 4 and REQ-GOD-05's delete sentence).

### B5 (item 7, M4; needed by T-GOD02-08's guide): who may make a direction token

Context: whoever makes a direction token approves the agent's directed acts (REQ-GOD-04), so making one is a GOD power. REQ-GOD-09 says only "a signed-in person". Interim: the identity's answerable person or S.

- A (recommended): the answerable person S named at registration, or S. S decides who answers for each agent.
- B: also any person who holds GOD. Wider, and a holder approves an agent's acts without S choosing them for that agent.
- C: any admitted person, the literal text. Anyone admitted would wield GOD through an agent.

Produces: a decision row and revision item C9 (REQ-GOD-09 and the org-admin guide).

### B6 (item 10, second half; T-GOD02-02 follow-up): owner recovery and the outgoing owner's GOD

Context: after a handover the outgoing owner keeps GOD as a holder until the new S revokes it (REQ-GOD-01). REQ-GOD-01 says nothing for owner recovery. REQ-DIST-15 says "every GOD holding stays as it is", but the outgoing owner held GOD as S, and that holding ends when S changes. The build carries it as a holding row, granter the outgoing S and approver the new S. The approved text names neither. Recovery runs because the owner can no longer sign in, and that account may be lost or taken over.

- A (recommended): at owner recovery the outgoing owner's holding as S ends, with a revocation entry naming the recovery (the new S's verified sign-in, the operator and reason recorded by the command); the new S may grant it again. For a handover, the carried holding names the outgoing S as granter and as approver, since the handover is that person's own act as S.
- B: carried as after a handover, as built. The new S must revoke it at once if the account is lost or taken over.

Produces: a decision row and revision item C6 (REQ-GOD-01 and REQ-DIST-15; the build of T-GOD02-02 follows the answer).

## Part C. Revision v0.26.3 (REV-SDD-026-3): the approved-text changes, after part B is answered

Within SDD-GOD-02's approved scope, adding work to T-GOD02-03 to -06 and -08 only. Drafted after the answers, reviewed by a separate agent session until nothing of medium or higher is open, then brought to Gate 1.

- C1 (B1): who is S is never set aside; REQ-GOD-02, REQ-GOD-05, the section 2 matrix row, ADR-016 points 1 and 4, plan row 89.
- C2 (B2): the directed read's once-only use; ADR-016 points 1a, 3 and 4, REQ-GOD-05, REQ-GOD-11, T-GOD02-05, plan row GOD-02.
- C3 (B3): the owner's and the holdings' record kinds; REQ-GOD-05, ADR-016 point 4, plan row 89.
- C4 (B4): a file another record names stays; ADR-016 point 4, REQ-GOD-05.
- C5 (A4): stale also when the statement built again differs; spec section 5 (GOD act row), ADR-016 point 3, T-GOD02-03.
- C6 (A10, B6): REQ-DIST-07 and REQ-DIST-15 qualified by REQ-GOD-01; owner recovery and the outgoing owner's holding in REQ-GOD-01.
- C7 (A3): the declared operations list and its schema test, in T-GOD02-04.
- C8 (A8): plan row GOD-01 cites rows 89 and GOD-04 for AC-GOD-01's act part.
- C9 (B5): who makes a direction token, REQ-GOD-09.
- C10 (carried notes): ADR-016 point 3's column list (`args`, `holder_ref`, `unattended`; the guard on insert, update, delete and truncate; -03 r1 L6), and T-MOD01-05's `publish_event` granted to no role (MOD r2 L6), stated as built.

## Part D. Scoping revision v0.27 (EVOLVE): options and a recommendation, not decided

### D1 (item 11): one EVOLVE loop per repository, or per module?

Today: D-049 has a round audit the whole repository; D-050 has one lease per repository; D-053 and D-055 give one stop rule and one set of ceilings. CyberOS holds every module in one repository, and SDD-MOD-01, SDD-KITOFF-01 and SDD-GOD-02 were built side by side in worktrees (DEC-359). One lease makes EVOLVE's rounds for different modules wait for each other.

- A: keep one loop per repository. No baseline change, and parallel module work queues behind one lease.
- B: one loop per repository, with a round's lanes split by module (D-049 already fixes in separate lanes). No baseline change, but the stop rule and ceilings stay per repository, so a noisy module holds the others in focused mode.
- C (recommended): a loop per scope. A scope is a module of the module declaration (REQ-MOD-02), with its own paths, lease, ceilings (inside the repository's) and stop rule. Shared paths (the core, migrations, the records files, CI) take a repository lease held only for the batch merge. The weekly whole-repository audit stays and sends each finding to the scope that owns its path, and a finding on shared paths to the shared scope. Trade-off: the parallel speed Stephen uses today, against a baseline v0.8 delta to D-049, D-050, D-053 and D-055 and a collision rule for migration numbers and the records files.

### D2 (item 12): one install contract for every module (greenfield, brownfield, bluefield)?

Today: the kit has its own install (DEC-105, DEC-107, DEC-108), EVOLVE its own (D-051, D-062, setup in proposal 32), and the approved text names none of the three cases. Vietlott (D-062) is in practice the bluefield case: an older committed copy is removed and replaced.

- A (recommended): the core declares one install contract, and each module fills it in its declaration: how the case is detected from facts in the repository (no code; code without the module; code with an older copy or a migration marker), a setup report before any write, the files the module writes, the refusals (for example uncommitted changes, an unknown copy of the module's files, a case the module does not support), and the undo (every install arrives as one pull request, so the undo is that pull request's revert, plus what the report lists outside the repository). SDD, EVOLVE and later modules then behave alike. Needs a baseline delta and REQ-MOD in v0.27.
- B: each module keeps its own setup, and the guide gives a shared checklist. No baseline change, but the modules drift apart.
- C: defer until after the first release. Vietlott's install is then the only proof of the bluefield case.

### D3 (item 13): declare each module's CLI, API and MCP surface?

Today: REQ-DIST-12 keeps API, CLI and MCP distribution channels out of 1.0. There are the kit's CLI (`sdd/tools`), the workstation connector's CLI, and `/api/v1`, which service identities reach under GOD (section 26). No MCP server exists.

- A (recommended): the module declaration (REQ-MOD-02) also lists each module's surfaces as data: its API routes (already governed by the switch, REQ-MOD-04), its CLI commands (repository-side, governed by the kit's off setting, D-064), and its MCP tools, marked "none" with the release that will decide them. Nothing new is built for 1.0, and REQ-DIST-12 stays. Trade-off: a declaration the tests compare with the routes and commands, which pays off once an MCP server is decided.
- B: declare the surfaces and build an MCP server in the first release. Needs a baseline change to REQ-DIST-12's non-goal, and adds a surface on which a GOD-holding credential could act.
- C: leave it as is. Surfaces stay undeclared until a later baseline.
