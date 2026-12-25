Agent audit - not a human review, not an approval

Commit audited: a2ec7c9e7c40a17dcce00d36e0baf7d096be8aab, in the detached worktree scratchpad/wt-ro. I changed no file in the worktree. I ran no test and no database. I read files and used git grep only.

Subject: task T-AGT01-04 (sdd/tasks/tasks.md lines 557 to 560, package SDD-AGT-01), the state audit part. The audit measures the agent account, the approval request, the grant record, the inbox lists, the single request read and the email notice against the five clauses of DEC-248 (sdd/records/decisions.md line 268; AGENTS.md line 113).

This is a state audit of a commit, not the review of a diff. Thus the four standards of AGENTS.md for a code change and the dangerous-change check do not apply to this text.

## What I read

- sdd/tasks/tasks.md rows T-AGT01-01 to T-AGT01-04.
- spec.md section 31: REQ-AGT-01 to REQ-AGT-03, REQ-INB-01 to REQ-INB-07 (lines 923 to 936), AC-INB-01 (line 529), REQ-UI-03 (line 325), the inbox row of the screen table (line 343).
- app/supabase/migrations/0166_approval_inbox.sql in full. The patches of 0167_v0274_approval_inbox.sql and 0177_god_owner_acts.sql to the inbox functions.
- app/supabase/schema.snapshot.sql, the latest definition of: raise_request, withdraw_request, request_decide, grant_request, decline_request, who_grants, request_state, request_subject_sha256, request_project_approver, request_holder_owner, request_json, request_view, requests_view, requests_waiting, approval_requests_close_by_decision, approval_requests_close_by_god_act, approval_requests_stale_by_raiser, agent_account_current, is_admitted, is_current_member, retire_service_identity, rotate_service_credential, appoint_approver (its locks), org_admin_view (the identities part), the decisions and god_acts tables, and the triggers on decisions, god_acts, memberships, users, service_identities and service_credentials.
- gate1_approve and gate2_accept (the checks and the decisions insert), to see if they read approval_requests.
- app/src/domain/agents.ts, app/src/domain/notices.ts (the inbox line and the run), app/src/db/channel.ts.
- app/src/app/api/v1/requests: _inbox.ts, route.ts, [requestId]/route.ts, grant, decline and withdrawal routes.
- app/src/app/inbox: page.tsx, RequestList.tsx, words.ts.
- app/src/ui/announce.tsx (useAction), app/src/ui/outcomes.ts (intentSender), app/src/ui/Shell.tsx (the inbox link).
- app/src/app/admin/page.tsx (the identity list), app/src/app/admin/AdminActions.tsx (IdentityRegister, AdminIdentity).
- The test names and the key cases of app/tests/api/approval_requests.test.ts, app/tests/ui/inbox.test.ts, app/tests/agents_declaration.test.ts, app/tests/agent_membership.test.ts, app/tests/api/agent_accounts.test.ts.
- The form of sdd/records/evidence/run01/state-audit-598bb4c6f-2026-12-16.md.

## Catalogue of the state surfaces

- S1. Agent account: purpose `agent` or `job` (agents.ts IDENTITY_PURPOSES; service_identities check; test agent_membership). Current or not: agent_account_current, one function over service_credential_state. S decides: register, rotate, retire. Readers: Organization screen, runners screen, raise_request, is_current_member, request_state.
- S2. Request: stored state pending, granted, declined, withdrawn, stale (agents.ts REQUEST_STATES; table check; test compares). Derived state: request_state, the one function for stale by digest and stale by raiser. Writers: raise_request, withdraw_request, request_decide, the act triggers, the raiser triggers. Readers: request_json (every view), requests_waiting, the inbox screen.
- S3. Grant record: granted or declined (GRANT_DECISIONS; table check; test compares). Append-only by trigger. One first record for each request (unique index). `corrects` has no writer yet, by design.
- S4. Who grants: who_grants, one derived function. The guard (request_decide), the raise check (request_own_grant) and every view call it.
- S5. Inbox lists: requests_view, inbox and raised, with `as_holder` for a current GOD holder.
- S6. One request: request_view, for the raiser, the granter, the person who decided and a current holder.
- S7. Email notice: requests_waiting, the number of derived-pending requests that wait for the person.
- S8. Client actions on /inbox: grant, decline, withdraw, through useAction. Busy until settled, one request id for each URL and body, failure announced.
- S9. Registration of an identity on the Organization screen: purpose and "runs unattended" (only for `job`).

## Findings

### High

None.

### Medium

AGT-1. medium. The request of an act kind and the act's own record can say opposite things.
Place: app/supabase/schema.snapshot.sql:3206-3240 (approval_requests_close_by_decision and approval_requests_close_by_god_act update only rows with `state = 'pending'`); :15136-15139 (request_decide writes a decline record and sets `declined` for an act kind too); app/src/app/inbox/RequestList.tsx:69-71 (decline is offered for an act kind).
Scenario 1: an agent raises a gate1 request for revision R. The approver declines it in the inbox. Later the same approver opens R's own screen and approves R. gate1_approve does not read approval_requests. The decision trigger skips the request because it is no longer pending. The request stays `declined`. The agent reads `declined` in its raised list and through GET /api/v1/requests/:id, while R is approved. The same occurs for gate2, acceptance and god_act (a later approval of the act gives `applied`, the request stays `declined`).
Scenario 2: an agent raises a gate1 request for revision R1. The approver approves a newer revision R2 that does not build on R1. gate1_approve then refuses R1 (sdd:revision_superseded). R1's content digest does not change, so request_state never reads the request stale. The request stays `pending` ("Waiting") in the approver's inbox and in requests_waiting, so each notice run counts it, until a person declines it.
Refutation attempt: I looked for a reader of approval_requests in gate1_approve, gate2_accept and approve_god_act (none). I looked for a trigger on package_revisions status (none for requests). I read test "a declined gate request has a decline record and no verdict; the gate's own records stay as they were" (approval_requests.test.ts:384). It checks the decline only, not a later act. ADR-019 point 3 says that the act's own record is the grant. Thus for scenario 1 two records of the same subject disagree. AC-INB-01 says only that a decline writes no verdict. The texts do not say what the request reads after a later act. The finding stands.
Smallest fix: a decision in approved text, then one of: (a) the act triggers also close a `declined` act-kind request as `granted` when the act's record comes (the decline record stays, append-only); or (b) a declined act-kind request blocks nothing, and request_json adds the act's own state beside the request state for the act kinds, so a reader sees both. For scenario 2, the text says if a gate1 request whose revision can no longer be approved reads stale. If yes, request_state reads it stale when a newer approved revision exists that does not build on it.
Size: M.
Needs approved text: yes. The spec and ADR-019 are silent on a later act after a decline, and on a gate subject that can no longer be approved.

AGT-2. medium. The Organization screen cannot read back an identity's purpose, and it labels each identity "(agent)".
Place: app/supabase/schema.snapshot.sql:12205-12229 (org_admin_view gives no `purpose` and gives `'kind', 'agent'` for each identity); app/src/app/admin/AdminActions.tsx:51 (AdminIdentity has no purpose); app/src/app/admin/page.tsx:149 and :156 ("(agent)" for each identity); AdminActions.tsx:79-82 (the form's words: `agent` is "An agent account").
Scenario: S registers "nightly-export" with purpose `job`. The success message says "a job identity". After the page reads again, the list shows "nightly-export (agent)". On the same screen the purpose list says that `agent` is an agent account. S cannot see which identities are agent accounts. Only an agent account can be added to a project, raise a request or get a runner. S must guess, and add_member then refuses the job identity.
Refutation attempt: I looked for `purpose` in every reader. Only the registration answer gives it (snapshot :14813, :14839). The runners screen lists agent accounts (snapshot :16656, purpose `agent`, not retired), but it does not list job identities and it does not show retired agent accounts. No test reads the purpose back on a screen (tests/ui/inbox.test.ts checks only the form). DEC-248 clause 4 says that every state can be read back from the server. The finding stands.
Smallest fix: org_admin_view adds `'purpose', s.purpose`. AdminIdentity adds `purpose: IdentityPurpose`. The list shows IDENTITY_PURPOSE_WORDS (or "agent account" and "job identity") in place of "(agent)". Keep "(agent)" in the GOD role list only if REQ-GOD-01 needs that word, and then say "(agent or service identity)". A test of org_admin_view reads the purpose of an agent and of a job identity.
Size: S.
Needs approved text: no. It is a bug fix under DEC-248 clause 4. The migration is a new migration.

### Low

AGT-3. low. After a grant that the server refuses as stale, the inbox still shows the request as "Waiting" with its Grant button.
Place: app/src/app/inbox/RequestList.tsx:66-67 (the grant `run` has no `refreshAfter`); app/src/ui/announce.tsx:221 (a refusal reads the page again only when `refreshAfter` says so); app/src/app/api/v1/requests/_inbox.ts:36-41 (412 for agent:request_stale); schema.snapshot.sql:15126-15133 (request_decide commits the stale mark before it answers).
Scenario: an approver opens the inbox. The agent account's credential then expires. The approver presses Grant. The database records the stale mark and answers `refused`. The route gives 412. The screen announces the refusal, but the row still reads "Waiting" with Grant and Decline, while the database holds `stale`. Only a reload shows the true state.
Refutation attempt: I looked for another refresh on this path. The decline and the withdrawal of a stale request answer 200 `unchanged`, so they read the page again. The GOD act screen uses `refreshAfter: actStateMoved` for the same case (app/god/acts/[actId]/StatementActions.tsx:32-34). The inbox does not. The finding stands.
Smallest fix: add `{ refreshAfter: (r) => r.status === 412 }` to the grant `run` in RequestList.tsx. Add a test that a 412 reads the page again.
Size: S.
Needs approved text: no. Bug fix (DEC-248 clauses 4 and 5).

AGT-4. low. A current GOD holder sees and is notified of a request that S raised and S now grants, but the guard always refuses the holder's grant.
Place: schema.snapshot.sql:15334-15364 (requests_view, `as_holder` and `inbox`); :15366-15375 (requests_waiting); :15111-15118 (request_decide refuses `r.raised_by = v_grant_owner` with agent:request_own_grant); app/src/app/inbox/RequestList.tsx:65-68 (Grant is shown for an `as_holder` request).
Scenario: S raises an open_choice request on project P, whose approver is A. Later S appoints S as P's approver. who_grants now names S, the raiser. A person holder H sees the request in "Waiting for you", marked for the owner, with a Grant button. requests_waiting counts it in H's email notice on each run. H presses Grant and gets 403 agent:request_own_grant. Nobody can grant the request. It stays in H's inbox and count until S withdraws it.
Refutation attempt: test approval_requests.test.ts:874-886 builds this case and checks only the refusal. It does not check the inbox or the count. The views and the guard do not call one function for "this holder may grant this request" (DEC-248 clause 2). REQ-INB-04 says that the inbox lists such a request to a holder, so the listing itself follows the text. The Grant control and the waiting count do not follow the guard. The finding stands as a low.
Smallest fix: one function, for example `request_holder_may_grant(r, actor, channel)`, that is request_holder_owner plus `r.raised_by is distinct from` its answer. requests_view uses it for the grant control flag, and requests_waiting uses it for the count. The inbox keeps the row (REQ-INB-04) and shows no Grant button for it. A test extends the case at :874.
Size: S.
Needs approved text: no for the count and the control; yes if the row must leave the holder's inbox (REQ-INB-04 says it is listed).

AGT-5. low. The raiser's list does not show that nobody can grant a waiting request now.
Place: app/src/app/inbox/RequestList.tsx:72-75 (the raised list shows "Waiting" and Withdraw only); app/src/app/api/v1/requests/_inbox.ts:13 and :18 (`granter` is null when no one grants it now); schema.snapshot.sql:18489-18516 (who_grants answers null with no current approver, for an unattended GOD act, or when S is not admitted).
Scenario: a person raises an approved_text_change request on project P. P's approver is removed and no new approver is appointed. who_grants answers null. The request is in no inbox and in no notice. The raiser's screen says "Waiting" and nothing more, so the raiser waits for a grant that cannot come.
Refutation attempt: the API answer gives `granter: null`, so an agent can read it. The screen gets the same field and does not show it. Test approval_requests.test.ts:142 confirms the null answer. No screen test covers it. The finding stands.
Smallest fix: in the raised list, when `waiting && r.granter === null`, show one line, for example "Nobody can grant this request now: the rule names no person. Withdraw it, or ask the organization owner." Add a test.
Size: S.
Needs approved text: no. Screen words under DEC-248 clause 4.

## Known items

- agt01-gate2-known-gap (PRG-3263, re-scoped by PRG-3577): still open in the records. Changed in the code: migration 0177 (T-GOD03-02) makes the guards of raise_request, withdraw_request, request_decide, grant_request and decline_request ask god_set_aside for their rule codes (snapshot :13580-13581, :13693, :15093-15118, :18535). agt01-inbox-setaside is thus built in the code under DEC-507. I did not check whether the Gate 2 of SDD-GOD-03 closed the item in the records.
- agt01-inbox-setaside (DEC-469, moved by DEC-507): see above. The comment of 0166 lines 93 to 95 still says that no GOD act runs the inbox functions. A migration is history, so I do not count it.
- inbox-constitution-path: at this commit the constitution is at sdd/constitution.md, and docs/constitution.md does not exist. raise_request (snapshot :13651) checks `sdd/constitution.md`. So the code matches the tree at this commit. The item applies when the move of DEC-563 lands on this branch.

## Checks that found nothing

- Clause 1: the kinds, the states and the decisions of the tables are compared with agents.ts (approval_requests.test.ts:89-93). The act kinds are tested by behaviour for each kind (:457-474). The words of the inbox are keyed by agents.ts (words.ts:7-28, inbox.test.ts:38).
- Two grants at once: both lock the request row (FOR UPDATE). The second sees `granted` and answers `unchanged`. The unique index request_grants_one_first also holds.
- Grant against withdraw: both lock the request row. The second answers `unchanged`.
- Grant after the subject changed: request_decide reads request_state under the row lock and refuses 412 with the stale mark.
- A new dangerous_merge or approved_text_change request against a grant of the earlier one: the stale update waits for the row lock. After a grant it skips the row, so the grant stays and the new request is pending. This follows REQ-INB-02 and REQ-INB-03.
- Grant against a change of approver: appoint_approver locks the project, request_decide does not. The grant reads the old approver and writes nothing that the appointment reads. So the order "grant, then appointment" is a valid serial order. Not a finding.
- Raise against the end of an admission or of a membership: the lock order of 0166 lines 61 to 71 holds in the latest raise_request.
- Raise against a retirement of the agent account: no lock covers it, so a request can be stored pending after the retirement trigger ran. request_state then reads it stale, and a retirement is final, so every reader says stale. Not a finding.
- The channel: the views get p_channel from the request reader (db/channel.ts). grant_request and decline_request refuse every channel but `session` first.
- The notice line is content-free (notices.ts:69-77, inbox.test.ts:104-114). requests_waiting and the inbox use the same derived pending state.
- Clause 5 on /inbox: one useAction for each list, `busy` disables every control, the intent key is the URL and body, so each row is its own intent.

## Counts

High 0. Medium 2 (AGT-1, AGT-2). Low 3 (AGT-3, AGT-4, AGT-5). Total 5.

## What I did not check

- I ran no test, no probe and no database. Each scenario comes from reading the code. The concurrency points come from reading the locks, not from a run.
- The use of a grant by the runner (app/cli/runner.mjs, runner_merge.mjs), which the RUN-01 audit covers.
- The CLI and MCP surface of the requests.
- How a GOD act sets aside the inbox codes (SDD-GOD-03), beyond the presence of the god_set_aside calls.
- The screen where an approver adds an agent account to a project, and which identities it offers.
- The guides of T-AGT01-04. docs/guide at this commit has no guide to agent accounts and the inbox, and no approver section on granting, so I could not check a guide for a false statement.
- Performance of requests_view (who_grants for each pending row).
- The older migrations between 0166 and the snapshot one by one. I took the snapshot as the latest definition.
