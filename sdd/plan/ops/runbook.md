---
id: OPS-RUNBOOK-001
title: Recovery runbook (draft)
version: 0.1-draft
status: draft — must be rehearsed in the pre-live drill (T-PLAN02-09) before it counts as evidence
derives_from: PLAN-SDD-001 §3; DEC-002, DEC-011, DEC-016, DEC-018, DEC-023 (its PITR deferral superseded), DEC-026, DEC-027; baseline D-025, §4 "Restore after incident"
---

# Recovery runbook v0.1 (draft)

Roles (DEC-018): **primary operator / detection owner** Stephen Cheng; **backup operator** Demo; escalation to Stephen as organization authority. Coverage: Saigon business hours, best effort outside. Every incident gets a record in `sdd/records/decisions.md` afterwards with its true detection time, decisions, recovery point and what was lost (C-17).

Targets (D-025): ≤ 1 hour of lost saved changes; usable GUI ≤ 4 hours after detection. PITR is permanently off (DEC-026); D-025 is kept by 30-minute logical exports of the production database to the private Blob store `cyberos-blob` (DEC-027, ADR-004). Until that export runs (T-PLAN02-06; its runner is not chosen yet, T-PLAN02-06-runner), the database recovery point is the last **daily** Supabase backup, acceptable only while the project holds test data.

## 0. Before any incident (setup checklist)
- [ ] Compute Small confirmed; PITR stays off (DEC-026); the 30-minute logical export runs and one export has been restored into a scratch project **before the pre-live drill** (T-PLAN02-06, DEC-027).
- [ ] Spend Cap on; Vercel spend alert set.
- [ ] Two owners on the Supabase organization and the Vercel team; 2FA recovery codes in the password manager.
- [ ] Blob store credentials in the password manager; mirror job and sweeper deployed (T-PLAN02-05); the 30-minute logical export running (T-PLAN02-06, DEC-027).
  - Mirror job and sweeper (T-PLAN02-05, built, not yet deployed): set `BLOB_READ_WRITE_TOKEN` (the `cyberos-blob` read-write token, server-only) and `CRON_SECRET` in the Vercel production environment; `app/vercel.json` schedules `GET /api/v1/cron/mirror` hourly (minute 17). Copy-on-bind runs after each bind; without the token objects stay `pending` and the route answers 503. Verify once against the real stores: bind a test object, see `objects/<sha256>` in the store and `mirror_status = mirrored`, run the cron route and read the newest row of `mirror_parity_runs` (`parity` true, `unresolved` 0).
- [ ] Health probe and alerts live (T-PLAN02-08); nightly decision-journal hash check. The repository side is built (migration 0090, `app/src/ops/`); the operator steps, none done yet:
  - [ ] **Uptime monitor** on `GET /api/v1/health` (public; 200 when the app, the database and Supabase Auth answer, 503 otherwise; the body is check states only), alerting Stephen and Demo (interval proposed: 5 minutes).
  - [ ] **Scheduled jobs** (runner not chosen, as T-PLAN02-06-runner; Vercel cron sends the bearer itself): `GET /api/v1/ops/health-check` (proposed every 15 minutes) and `GET /api/v1/ops/journal-check` nightly (proposed 02:00 Saigon, 19:00 UTC), each with `Authorization: Bearer $CRON_SECRET`. Without `CRON_SECRET` (at least 16 characters, production environment only) they answer 401 and run nothing.
  - [ ] **Alert channel**: `ALERT_WEBHOOK_URL` (https) in the production environment, an incoming webhook of a channel both operators watch, or an email relay; it receives `{text}`. Without it, alerts reach only the function log. Fire one test alert (a seeded failure on a preview) and record it.
  - [ ] **Status feeds** subscribed by both operators (email or RSS): Supabase <https://status.supabase.com> (components: the project's region ap-southeast-1, Database, Auth, Storage, API) and Vercel <https://www.vercel-status.com> (Functions, Edge Network, Builds, Cron Jobs). A provider incident there is class (d).
  - [ ] **Error-rate alert**: Vercel's own alerting on 5xx rate for the production project (plan tier permitting), to the same channel.
- [ ] Reconciliation and disclosure templates (§7) reviewed by the approver.

## 1. Detection and triage
**Who (DEC-018):** Stephen Cheng is the primary operator and detection owner: he receives every alert, triages and leads recovery. Demo is the backup operator: receives the same alerts and acts when Stephen is unavailable (an acknowledgement time is not decided). Coverage is Saigon business hours (UTC+7); outside them, best effort, and the incident record states when the alert arrived and when it was first seen.

**Sources:** the uptime monitor on `/api/v1/health` (app, database or Auth unreachable); the scheduled health check (`health-probe` alert naming the failed check); the nightly journal check (`journal-check` alert: a break in the decision journal, with its kind `row_changed`, `row_missing`, `chain_mismatch`, `prev_mismatch` or `seq_gap` and the journal position, or a run that could not complete); the hourly mirror sweeper (`mirror-sweeper` alert: a sweep that left findings unresolved, naming the lost or altered source objects, the mirror copies not repaired and the orphans, class (c), §4; or a sweep that could not run); the Supabase and Vercel status feeds; the error-rate alert; a user report. A journal break is class (b) until shown otherwise: the first broken position dates the pre-incident point (§3 step 1), and the chain is not extended until the incident record settles it.

**Journal heartbeat (the chain's external anchor):** every nightly journal check that finds no break posts a `CyberOS HEARTBEAT [info] journal-check` message to the alert channel (and the function log) with the chain head: `head_seq` and `head_chain_sha256` (seq 0 and 64 zeros while nothing is journaled), plus `checked`, `appended`, `pending`. The hashes live in the same database as the decisions, so whoever can bypass both immutability triggers can remove the tail of the journal (with or without its decision rows) or recompute the whole chain, and the check alone cannot see it; the heartbeats kept in the channel are the record it cannot rewrite. Each morning the operator compares the latest heartbeat with the previous one:
- the new `head_seq` is lower than the previous one: **break** (truncation);
- a heartbeat shows another `head_chain_sha256` at a `head_seq` already announced (same seq, other hash), or the chain no longer passes through an announced head: **break** (rewrite);
- no heartbeat for the night (and no `journal-check` alert either): **alert**, the job did not run or could not report; treat it as a failed check until a run succeeds.
A break found this way is handled as a journal break above (class (b), the last head both heartbeats agree on dates the pre-incident point). The job itself cannot detect a truncated tail: a decision not yet journaled and one whose entry was removed look the same inside the database.

1. Note **T-detect** (first human awareness) and the source (alert, probe, user report).
2. Classify: (a) bad release, (b) logical corruption / bad migration, (c) attachment loss or corruption, (d) provider or regional outage, (e) credential or JWT compromise, (f) account lockout, (g) project deletion.
3. Freeze writes if data integrity is in doubt (S starts recovery at /admin, "Recovery in progress (maintenance)": every database write function refuses, and the GUI shows the read-only notice on every page - spec §13, DEC-126, migration 0060; cron and the connector are refused too until S ends it).
4. Open the incident record (draft) with T-detect and classification.

## 2. Class (a) — bad release, no data damage
1. Vercel → Instant Rollback to the last known-good production deployment (environment variables are **not** rolled back; cron jobs revert with the deployment).
2. Verify the health probe and one full read/write path with a test project.
3. Later: fix forward, then **Undo rollback** so production auto-assignment resumes.
4. Because migrations are expand/contract (plan §3.1), the previous release runs against the current schema; if a contracting migration already ran, treat as class (b).

## 3. Class (b) — logical corruption or bad migration (DEC-011)
1. Establish the **pre-incident point** from evidence (journal hash check, logs, first bad write).
2. Decide the path with the approver:
   - **Restore point:** there is no point-in-time restore (PITR permanently off, DEC-026). Use the newest 30-minute logical export taken before the pre-incident point (DEC-027); until the export runs (T-PLAN02-06), the newest daily Supabase backup before it. Legitimate writes after that point are lost and must be disclosed.
   - **Where:** **restore to a new project** (database-only copy) and keep the damaged project **read-only** as the source for reconciliation. Whether a daily backup can be restored into a new project rather than in place is unverified; confirm it in the pre-live drill, and restore in place only with the approver, when nothing in the damaged copy needs reconciling.
3. In the restored/new project: disable **pg_cron / pg_net** jobs immediately (they auto-execute after restore), re-create the Google Auth provider and redirect URLs, rotate API keys into Vercel, rebuild buckets and rehydrate attachments **by hash** from the Blob mirror, re-apply Realtime and extension settings, custom domains if any. JWT rotation invalidates all sessions: members sign in again.
4. Reconcile post-incident **immutable** records (decisions, submissions, evidence bindings, findings) from the damaged copy where each is demonstrably valid (hash chain intact, actor and subject consistent). Drafts and mutable state are not reconstructed; list them as lost.
5. Run the functional checks (§6), record **T-restore-complete** and **T-functional-OK**, publish the disclosure (§7).

## 4. Class (c) — attachment loss or corruption
1. For each affected evidence record, fetch the object by SHA-256 from the Blob mirror; verify hash; restore to Storage; mark any object missing in both places explicitly in the record (never fabricate).
2. Re-run the parity sweeper (`GET /api/v1/cron/mirror` with `Authorization: Bearer $CRON_SECRET`, after S ends maintenance: the sweeper is refused while it is open); record the count restored and count missing from its report (`counts`, `mismatches`; also the newest row of `mirror_parity_runs`). The sweeper repairs only the mirror, from a source whose SHA-256 it verified; a missing or altered **source** object is reported (`side: source`) for step 1 and never rewritten automatically; mirror entries without an object row are reported as `orphans` and never deleted.

## 5. Classes (d)–(g)
- **(d) Provider/regional outage:** wait with the GUI in the unavailable state, or — if the outage is prolonged and backups are reachable — restore to a new project in another region from the latest logical export and the Blob mirror (feasibility unverified; disclose). D-025 covers recoverable incidents; a prolonged provider outage may exceed 4 h.
- **(e) Credential/JWT compromise:** rotate Supabase keys and JWT secret, the Google OAuth client secret and Vercel tokens; revoke workstation pairings; review access logs; no data restore unless tampering is found (then class (b)).
- **(f) Account lockout / owner unavailable:** second owner or break-glass credentials from the password manager; record the use.
- **(g) Project deletion:** only the logical exports (30-minute and daily, DEC-027) and the mirror cover this class: create a new project, import the latest export, rehydrate attachments, reconfigure as in §3.3; disclose the loss window.

## 6. Functional checks before declaring "usable"
Google sign-in for two admitted members · cross-project denial via GUI and direct API · records and relationships for a test project · attachment bytes hash-match and links · decision-history hash chain verified · task-bundle export readable · health probe green.

## 7. Templates
**Incident record (append to decisions.md):** ID · T-detect · class · decision path and who decided · recovery point · T-restore-complete · T-functional-OK · records reconciled / lost (counts and IDs) · evidence links.
**Disclosure to members:** what happened (one paragraph) · what was restored and to which point · what was lost (drafts, unbound uploads, records that could not be validated) · what members must redo · who to contact.

## 8. Drill protocol
See PLAN-SDD-001 §3.5: isolated preview with synthetic data; canary records and attachments every 5 minutes; at least classes (b) and (c) plus (a) via rollback; timings and checks recorded; repeated quarterly and after schema, plan or region changes (DEC-018).
