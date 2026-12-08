---
id: REC-CH01-DEV-001
kind: completion annex
date: 2026-12-08
status: the parts of T-CH01-01 and T-CH01-03 that differ from their task rows, and the notes of the first review for the records, as at the review fix on branch impl/sdd-ch-01; cited by the tasks' completion rows
derives_from: DEC-415
owner: Claude (implementer per DEC-041)
---

# T-CH01-01 and T-CH01-03: deviations and notes for the records

Branch impl/sdd-ch-01. The rows are T-CH01-01 and T-CH01-03 in tasks.md (revision v0.26.8). The migration is `0163_paired_credentials.sql`. Its number is provisional and is taken at merge.

## Deviation: no create_paired_credential (review L5)

The planned migrations of plan.md (SDD-CH-01) name a function `create_paired_credential`. The build has no such function. It follows ADR-017 point 2: the person makes a pairing code in the session (`create_pairing_code`), approves the pairing in the session (`approve_pairing`), and the device redeems the code (`redeem_pairing_code`). The redeem makes the credential. Thus no single function makes a credential outside that flow. This is spec debt: the plan must name the functions of ADR-017 point 2. It is open for the analyst.

## Deviation: the scrub happens at the log site only (review L5)

REQ-CH-08 and the plan say that a paired credential and the flow's parameters are never logged. The build removes them at the one log site of the routes: `app/src/app/api/_lib.ts` logs `internal error: <method> <url>`, and `loggableUrl` replaces each parameter of FLOW_PARAMETERS in the URL with `[removed]`. No general scrubber runs on all log output. tests/security/credential_scan.test.ts checks that no console line of its tests holds a raw value. This is spec debt: the plan must say where the scrub happens. It is open for the analyst.

## Note: agent credentials and tools (review L6)

T-CH01-03 gives the tools to a person's paired credential. A service identity's credential (an agent credential) gets no tools from this task. That work is SDD-AGT-01's.

## Note: the GOD act runner refuses approval functions (review M1)

REQ-CH-06 and ADR-017 point 4 say that no GOD act runs S's session-only acts. `god_run_operation` now refuses each function in SESSION_ONLY_GOD_FUNCTIONS with `[god:session_only]`. It refuses each other approval function with `[channel:approval_needs_session]`, unless the act names the code `channel:approval_needs_session`. It passes `p_channel` explicitly, as `session`, and never by the default.

How a GOD act sets aside `approval_needs_session` is not built here. It is open (ch01-session-setaside-mechanism, PRG-2842) and goes into revision v0.27.1. `set_answerable_person` stays in `god_operations()`; whether it leaves that list is also for v0.27.1. Until that revision, an act cannot reach a session-only function, and it reaches an approval function only when it names the code.

## Note: the grant_god call rule and its DX cost (review L2)

The header of 0163 states the call rule. `grant_god` has a person form and an identity form. Both take `p_channel` last, with the default `session`. A call to the person form with four positional arguments also fits the identity form, so Postgres refuses it as not unique (review L-f). Thus a caller gives the person form five arguments, or uses named arguments, as the application does. The DX cost: tests and scripts that call the person form by position must give five arguments.

## Note: paired credential on a device route or a job route (review L3)

A paired credential on a connector route or a job route is refused 401 with the new code `[channel:credential_wrong_route]`. Before, the answer was 401 with a sentence and no declared code.

## Note: remote MCP off (review M2)

One function, `paired_credential_refusal`, gives the reason of a refusal: null, `remote_mcp_off` or `credential_invalid`. `is_valid_credential` is true when that reason is null. `resolve_paired_credential` reads the same reason (review M-c). So validity is decided in one place. A `remote_mcp` credential that is valid in all other ways is refused 403 `[channel:remote_mcp_off]` while the switch is off. A credential that is not valid stays 401 `credential_invalid`.

## Note: one credential per device (review L1)

`redeem_pairing_code` takes `pg_advisory_xact_lock` on the person and the device label before it revokes the earlier credential. The two-connection test runs only on staging (`STAGING_DATABASE_URL`). Here it skips, because no staging is set.

## Note: one commit for two tasks (review L-h)

Commit e16e86670 holds the review fixes of T-CH01-01 and of T-CH01-03 (M3, the input schemas). The first review named findings of both tasks in one list, and the fixes were made and tested together. That joined two tasks in one commit, against the rule of one commit for each task. Amend is not allowed, so the commit stays. Each later commit holds one task only.

## Revision v0.27.1 (DEC-450, DEC-451): deviations and notes

The build is commit 23dbfb00c. Commits 071da7e15, 736ca8df8, 8b9dc7e84, 911836703 and the commit of review round 5 hold the review fixes. The build follows T-CH01-01 as changed by revision v0.27.1. These parts differ from the task row or need a note.

Deviation: files outside the task row. `app/src/domain/export.ts` sets `SCHEMA_MIGRATION` to 0163. Without it, tests/logical_export.test.ts fails, because a newer migration is not named there. The signatures and the routes of the ten functions change. So the tests `tests/modules_switch.test.ts`, `tests/api/separation.test.ts`, `tests/api/service_device_routes.test.ts` and `tests/audit4_maintenance.test.ts` change. The headers of `app/src/app/api/v1/god/acts/route.ts` and `app/src/app/api/v1/god/acts/[actId]/approval/route.ts` change, because they name the new 412 case of `subject_stale`.

Deviation: the maintenance guard on the pairing functions. The first build of 0163 gave `approve_pairing`, `redeem_pairing_code` and `revoke_paired_credential` no maintenance guard. DEC-126 says that every write function refuses while a maintenance window is open. So these three now carry the guard. `resolve_paired_credential` has no guard. Each request with a credential calls it, and a read request too. While a window is open, it writes nothing (review M1). The sweep of tests/audit4_maintenance.test.ts exempts it by name, because its body has an update.

Note: the act path of `end_admission` (review H1). An act of `end_admission` locks the `org_admins` rows first. Then it locks the person's projects in id order. Then it locks its subject row, the `users` row. So the act path keeps the order of DEC-451. One function, `god_act_subject_lock`, holds these locks for `approve_god_act` and for `propose_god_act` (review of 736ca8df8, L-c). It is declared among the act-path functions in god.ts, and the privilege catalog has its row.

Note: the membership race. A membership of the person can start after the act's project locks and before its users row lock. Then the act refuses with `[god:subject_stale]` and the new sentence "A membership of the person started while the act ran." Nothing changes. At the approval, the act stays proposed, and the approver approves it again. For an act applied at once, no act is written, and the holder proposes it again. The act locks the users row FOR UPDATE, as `end_admission` does. So no membership starts after that lock (reviews of 071da7e15 and 736ca8df8).

Note: the owner lock (review of e10bed65c, M1). An act of `cancel_owner_recovery` takes the lock of `installation_settings` before the lock of the GOD record. `hand_over_org_admin` and `move_org_admin` take the two locks in this order too.

Note: acts proposed before 0163 (review of e10bed65c, L1). An act of S's session-only operations, or of an approval that does not name `channel:approval_needs_session`, can never apply now. At the end of 0163, each such act that is still proposed becomes stale.

Note: the concurrent part of tests/admission_end_locks.test.ts runs only on staging (`STAGING_DATABASE_URL`). PGlite has one connection. On PGlite, only the check of the lock order in the function bodies runs. The staging run waits for the migration on staging.

Open, outside the task row (review of e10bed65c, L4): `move_org_admin` is granted to the service role. It checks no actor and takes no channel. So it is a second SQL entry point for the effect of `hand_over_org_admin`. This task does not change it (pending:move-org-admin-grant).

Open for a revision (review M2): during a maintenance window nobody can revoke a paired credential, but the credential still reads. The coordinator reports Stephen's answer: allow the revocation. To build that, approved texts must change. The spec's row "Recovery in progress" (section 13) and its maintenance window text name the only writes that a window allows. ADR-014 says that every write function calls `maintenance_guard()` first. So this build does not change `revoke_paired_credential` (pending:ch01-revoke-during-maintenance). An analyst session records the decision and the revision.

## Security fix after PR #671: the end of an admission revokes paired credentials

The fix is on branch impl/sdd-ch-01-fix-credential-revival, in commit 90b515089 and the review fixes after it. Rows PRG-3090 to PRG-3099 record it. The task row of T-CH01-01 names one migration, `NNNN_paired_credentials.sql`. 0163 is merged, so the fix adds a second migration, `0164_admission_end_credentials.sql`. The merge gives its final number.

The fix also changes files that the task row of T-CH01-01 does not name: `app/src/domain/membership.ts` (the answer type of `end_admission` adds `credentials_revoked`), `app/src/app/admin/AdminActions.tsx` (S's confirmation names the paired CLI and MCP credentials), `app/tests/api/admission_end.test.ts` (it counts the credentials), `app/tests/admission_end_locks.test.ts` (the lock order), `app/supabase/schema.snapshot.sql` (generated), `app/src/domain/export.ts` (`SCHEMA_MIGRATION` names 0164), `docs/guide/org-admin.md`, and the generated migration-count line in `AGENTS.md`, `README.md` and `app/README.md`. `redeem_pairing_code`, `approve_pairing` and `revoke_paired_credential` now lock the person's users row FOR KEY SHARE first. Without this lock, a pairing at the same time as the end could make a credential after the end, or deadlock with it.

Open for the analyst (review of 08908d660, H1): a GOD change of an ordinary person's `users` row can set `admitted_at` to null without `end_admission`. That path does not revoke the credentials. REQ-GOD-05 says that such a row "is changed or deleted like any record", except its id and its email. So the build does not refuse it (pending:ch01-godchange-admission). The coordinator reports Stephen's decision (2026-12-08 20:08 +07): revision v0.27.3 refuses a GOD change of admitted_at and admitted_by.

Open for the analyst (review of 08908d660, L5): the undo sentence of the `end_admission` act in `god_operations()` and god.ts says "the person is admitted again". After 0164, a new admission does not bring back the revoked credentials. The build does not change the text (pending:ch01-end-admission-undo-text).
