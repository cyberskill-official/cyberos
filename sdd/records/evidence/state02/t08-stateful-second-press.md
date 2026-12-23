# T-STATE02-08: a stateful call pressed again with a new id

PRG-4610 cites this note. It gives each stateful call of the screens, and the result of a second press after the first press was recorded and its answer was lost.

## The case

A call is stateful when useAction gives it the page's read id as part of its version (`stateful: true`). After a lost answer, a new read of the page gives the same act a new request id. The server then does not replay the first answer. It runs the act again.

## How the list was made

1. The calls: `git grep -n "stateful: true" -- src`, without `src/ui/announce.tsx`. There are 35 calls. No call sets `stateful` in another way.
2. The SQL function of each route: a script read each route file and the domain function that it calls.
3. The result: the current body of each SQL function after all migrations (pg_proc on PGlite), read by hand. The column "second press" gives what the server does when the same act comes again with a new id.
4. What the screen offers: the component of each call, read by hand (review of 3892c33f5, M-2). A new id needs a new read of the page. When that read shows the first act, most screens no longer offer the same act. Then a second record or a misleading refusal needs a page read that ran before the first act was recorded. The column "after a read that shows the first act" gives what the screen offers then.

## Result

| Screen and key | Route | SQL function | Second press with a new id | What the screen offers after a read that shows the first act |
|---|---|---|---|---|
| AdminActions `admit:<user>` | POST /admin/users | admit_user | No second record: an upsert of the same row, answer `admitted` | Not needed: no second record in either case |
| AdminActions `attestation-revoke:<id>` | DELETE /attestations/:id | revoke_attestation | Misleading refusal: 404 `sdd:record_missing`, because the attestation is already revoked | No button |
| AdminActions `identity-answerable:<id>` | POST /admin/identities/:id/answerable | set_answerable_person | No second record: `unchanged` | Not needed: no second record in either case |
| AdminActions `god-revoke:<user>`, `god-grant:<user>` (3 calls, one of them a toggle) | POST /admin/god/revocations, /admin/god/grants | revoke_god, grant_god | No second record: `unchanged` | Not needed: no second record in either case |
| AdminActions `separation:<value>` | PUT /admin/separation | set_full_separation | No second record: `unchanged` | Not needed: no second record in either case |
| AdminActions `module:<id>:<state>` | PUT /admin/modules/:id | set_module_state | No second record: `unchanged` | Not needed: no second record in either case |
| AdminActions `entitlement-fetch:<state>` | PUT /admin/entitlement/fetch | set_entitlement_fetch | No second record: `unchanged` | Not needed: no second record in either case |
| AdminActions `approver:<project>` | POST /projects/:id/approver | appoint_approver | No second record: `unchanged` | Not needed: no second record in either case |
| AdminActions `evidence-reviewer:<project>` | POST /projects/:id/evidence-reviewer | designate_evidence_reviewer | No second record: `unchanged` | Not needed: no second record in either case |
| AdminActions `member-remove:<project>:<user>` (owner) | DELETE /admin/projects/:id/members/:user | remove_member_by_owner | No second record: `unchanged` | Not needed: no second record in either case |
| AdminActions `maintenance:<on>` | POST /admin/maintenance | set_maintenance | No second record: `unchanged` | Not needed: no second record in either case |
| AdminActions `member-remove:<project>:<user>` (approver) | DELETE /projects/:id/members/:user | remove_member | No second record: `unchanged` | Not needed: no second record in either case |
| AdminActions `member-add:<project>` | POST /projects/:id/members | add_member | No second record: `unchanged` | Not needed: no second record in either case |
| AdminActions `ai-pause:<project>`, `ai-resume:<project>` | POST /projects/:id/ai-pause | set_ai_pause | No second record: an upsert of the same setting | Not needed: no second record in either case |
| AdminActions `profile-enablement:<profile>:<on>` | POST /admin/profiles/:id/enablement | set_profile_enabled | No second record: `unchanged` | Not needed: no second record in either case |
| AdminActions `organization-key-remove:<profile>` | DELETE /admin/profiles/:id/organization-key | remove_provider_key | No second record: `none` (no key to remove) | Not needed: no second record in either case |
| AdminActions `member-keys:<profile>:<on>` | POST /admin/profiles/:id/member-keys | set_member_keys | No second record: `unchanged` | Not needed: no second record in either case |
| AdminActions `admission-end:<user>` | DELETE /admin/users/:id/admission | end_admission | Misleading refusal: 409 `core:admission_not_current`, because the admission already ended | The person is not in the list |
| AdminActions `member-key-remove:<profile>:<user>` | DELETE /admin/profiles/:id/member-keys/:user | remove_provider_key | No second record: `none` | Not needed: no second record in either case |
| KeyActions (no key) | DELETE /keys | remove_provider_key | No second record: `none` | Not needed: no second record in either case |
| AdapterSettings `adapter:<name>` | POST /projects/:id/adapters | set_adapter_config | Second record: a new settings version | The same act. The screen shows the new settings version. A real double record |
| ProfileSettings (no key) | POST /projects/:id/profiles | select_project_profile | No second record: an upsert, or a delete of a row already gone | Not needed: no second record in either case |
| ContextAndRequest `context-add` | POST /conversations/:id/context | select_context | Second record: a second context row; the AI request sends the material two times | After a refresh without a reload: the same act, and the list on the screen does not show the first one. A real double record. A full reload shows the first row |
| ContextAndRequest `context-remove:<id>` | DELETE /conversations/:id/context/:id | deselect_context | No second record: answer `removed` | Not needed: no second record in either case |
| Discovery `assumption:<id>:<status>` | PATCH /assumptions/:id | set_assumption_status | No second record: the same status again | Not needed: no second record in either case |
| PackageActions `authorization-pause` | POST /packages/:id/authorization | set_authorization | Second record: a second `authorizations` row | The same button, now "Resume external work": a second press records the opposite act |
| PackageActions `authorization-resume` | POST /packages/:id/authorization | set_authorization | Second record: a second `authorizations` row | The same button, now "Pause external work": a second press records the opposite act |
| ReviewActions `finding-resolution` | POST /findings/:id/resolutions | resolve_finding | Only when the page read ran before the first act was recorded: misleading refusal 422 `sdd:finding_state`, because the finding is already resolved | "Reopen the finding": the same button sends `reopened`, so a second press reopens the finding and records it |
| RevisionActions `finding-resolution:<key>` | POST /reviews/:id/findings/:seq/resolutions | resolve_review_finding | Misleading refusal: 422 `sdd:finding_state` | No button |
| RunnerList `runner-stop:<id>` | POST /runners/:id/stop | set_runner_stop | No second record: `unchanged` | Not needed: no second record in either case |
| RunnerList `runner-stop-clearance:<id>` | POST /runners/:id/stop/clearance | clear_runner_stop | No second record: `unchanged` | Not needed: no second record in either case |
| NoticeSetting (no key) | PUT /me/notices | set_notice_setting | No second record: `unchanged` | Not needed: no second record in either case |

## Summary

- A second record that is easy to reach (2 calls): context-add after a refresh without a reload (a full reload shows the first row), and adapter save. After that read, the screen offers the same act again.
- One button that changes its label (3 calls): authorization-pause, authorization-resume and ReviewActions finding-resolution. After a read that shows the first act, the same button sends the opposite act (resume, pause, `reopened`), so a second press records that opposite act.
- Only when the page read ran before the first act was recorded (3 calls): admission-end, attestation-revoke and RevisionActions finding-resolution give a misleading refusal. After a read that shows the first act, these screens show no button, or do not list the person.
- All other calls (27): no second record, and the answer is true.

## Not checked

- The result was read from the SQL. Only context-add, adapter save and the Gate 1 routes were run as a second press on PGlite here. The review of 3892c33f5 ran nine more on PGlite (authorization-pause, authorization-resume, ai-pause, notice, separation, admit, member-add, member-remove, admission-end), and all nine agree with this table.
- What each screen offers was read from the components, not seen in a browser.
- The words that each screen shows for the misleading refusals.
