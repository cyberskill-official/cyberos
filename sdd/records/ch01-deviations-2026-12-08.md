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
