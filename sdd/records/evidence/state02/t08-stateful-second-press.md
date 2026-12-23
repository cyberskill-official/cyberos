# T-STATE02-08: a stateful call pressed again with a new id

PRG-4440 cites this note. It gives each stateful call of the screens, and the result of a second press after the first press was recorded and its answer was lost.

## The case

A call is stateful when useAction gives it the page's read id as part of its version (`stateful: true`). After a lost answer, a new read of the page gives the same act a new request id. The server then does not replay the first answer. It runs the act again.

## How the list was made

1. The calls: `git grep -n "stateful: true" -- src`, without `src/ui/announce.tsx`. There are 35 calls. No call sets `stateful` in another way.
2. The SQL function of each route: a script read each route file and the domain function that it calls.
3. The result: the current body of each SQL function after all migrations (pg_proc on PGlite), read by hand. The column "second press" gives what the server does when the same act comes again with a new id.

## Result

| Screen and key | Route | SQL function | Second press with a new id |
|---|---|---|---|
| AdminActions `admit:<user>` | POST /admin/users | admit_user | No second record: an upsert of the same row, answer `admitted` |
| AdminActions `attestation-revoke:<id>` | DELETE /attestations/:id | revoke_attestation | Misleading refusal: 404 `sdd:record_missing`, because the attestation is already revoked |
| AdminActions `identity-answerable:<id>` | POST /admin/identities/:id/answerable | set_answerable_person | No second record: `unchanged` |
| AdminActions `god-revoke:<user>`, `god-grant:<user>` (3 calls, one of them a toggle) | POST /admin/god/revocations, /admin/god/grants | revoke_god, grant_god | No second record: `unchanged` |
| AdminActions `separation:<value>` | PUT /admin/separation | set_full_separation | No second record: `unchanged` |
| AdminActions `module:<id>:<state>` | PUT /admin/modules/:id | set_module_state | No second record: `unchanged` |
| AdminActions `entitlement-fetch:<state>` | PUT /admin/entitlement/fetch | set_entitlement_fetch | No second record: `unchanged` |
| AdminActions `approver:<project>` | POST /projects/:id/approver | appoint_approver | No second record: `unchanged` |
| AdminActions `evidence-reviewer:<project>` | POST /projects/:id/evidence-reviewer | designate_evidence_reviewer | No second record: `unchanged` |
| AdminActions `member-remove:<project>:<user>` (owner) | DELETE /admin/projects/:id/members/:user | remove_member_by_owner | No second record: `unchanged` |
| AdminActions `maintenance:<on>` | POST /admin/maintenance | set_maintenance | No second record: `unchanged` |
| AdminActions `member-remove:<project>:<user>` (approver) | DELETE /projects/:id/members/:user | remove_member | No second record: `unchanged` |
| AdminActions `member-add:<project>` | POST /projects/:id/members | add_member | No second record: `unchanged` |
| AdminActions `ai-pause:<project>`, `ai-resume:<project>` | POST /projects/:id/ai-pause | set_ai_pause | No second record: an upsert of the same setting |
| AdminActions `profile-enablement:<profile>:<on>` | POST /admin/profiles/:id/enablement | set_profile_enabled | No second record: `unchanged` |
| AdminActions `organization-key-remove:<profile>` | DELETE /admin/profiles/:id/organization-key | remove_provider_key | No second record: `none` (no key to remove) |
| AdminActions `member-keys:<profile>:<on>` | POST /admin/profiles/:id/member-keys | set_member_keys | No second record: `unchanged` |
| AdminActions `admission-end:<user>` | DELETE /admin/users/:id/admission | end_admission | Misleading refusal: 409 `core:admission_not_current`, because the admission already ended |
| AdminActions `member-key-remove:<profile>:<user>` | DELETE /admin/profiles/:id/member-keys/:user | remove_provider_key | No second record: `none` |
| KeyActions (no key) | DELETE /keys | remove_provider_key | No second record: `none` |
| AdapterSettings `adapter:<name>` | POST /projects/:id/adapters | set_adapter_config | Second record: a new settings version |
| ProfileSettings (no key) | POST /projects/:id/profiles | select_project_profile | No second record: an upsert, or a delete of a row already gone |
| ContextAndRequest `context-add` | POST /conversations/:id/context | select_context | Second record: a second context row; the AI request sends the material two times |
| ContextAndRequest `context-remove:<id>` | DELETE /conversations/:id/context/:id | deselect_context | No second record: answer `removed` |
| Discovery `assumption:<id>:<status>` | PATCH /assumptions/:id | set_assumption_status | No second record: the same status again |
| PackageActions `authorization-pause` | POST /packages/:id/authorization | set_authorization | Second record: a second `authorizations` row |
| PackageActions `authorization-resume` | POST /packages/:id/authorization | set_authorization | Second record: a second `authorizations` row |
| ReviewActions `finding-resolution` | POST /findings/:id/resolutions | resolve_finding | Misleading refusal: 422 `sdd:finding_state`, because the finding is already resolved |
| RevisionActions `finding-resolution:<key>` | POST /reviews/:id/findings/:seq/resolutions | resolve_review_finding | Misleading refusal: 422 `sdd:finding_state` |
| RunnerList `runner-stop:<id>` | POST /runners/:id/stop | set_runner_stop | No second record: `unchanged` |
| RunnerList `runner-stop-clearance:<id>` | POST /runners/:id/stop/clearance | clear_runner_stop | No second record: `unchanged` |
| NoticeSetting (no key) | PUT /me/notices | set_notice_setting | No second record: `unchanged` |

## Summary

- Second record (4 calls): context-add, adapter save, authorization-pause, authorization-resume.
- Misleading refusal after a first press that worked (4 calls): admission-end, attestation-revoke, and the two finding-resolution forms.
- All other calls (27): no second record, and the answer is true.

## Not checked

- The result was read from the SQL. Only context-add, adapter save and the Gate 1 routes were run as a second press on PGlite.
- The words that each screen shows for the misleading refusals.
