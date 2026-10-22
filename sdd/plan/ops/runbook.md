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
  - Mirror job and sweeper (T-PLAN02-05, built, not yet deployed): set `BLOB_READ_WRITE_TOKEN` (the `cyberos-blob` read-write token, server-only) and `CRON_SECRET` in the Vercel production environment, and restrict the Blob store's connected environments to Production (the journal check also keeps its stored heads there, §1); `app/vercel.json` schedules `GET /api/v1/cron/mirror` hourly (minute 17). Copy-on-bind runs after each bind; without the token objects stay `pending` and the route answers 503. Verify once against the real stores: bind a test object, see `objects/<sha256>` in the store and `mirror_status = mirrored`, run the cron route and read the newest row of `mirror_parity_runs` (`parity` true, `unresolved` 0).
- [ ] Health probe and alerts live (T-PLAN02-08); nightly decision-journal hash check. The repository side is built (migration 0090, `app/src/ops/`); the operator steps, none done yet:
  - [ ] **Uptime monitor** on `GET /api/v1/health` (public; 200 when the app, the database and Supabase Auth answer, 503 otherwise; the body is check states only), alerting Stephen and Demo (interval proposed: 5 minutes).
  - [ ] **Scheduled jobs** (runner not chosen, as T-PLAN02-06-runner; Vercel cron sends the bearer itself): `GET /api/v1/ops/health-check` (proposed every 15 minutes) and `GET /api/v1/ops/journal-check` nightly (proposed 02:00 Saigon, 19:00 UTC), each with `Authorization: Bearer $CRON_SECRET`. Without `CRON_SECRET` (at least 16 characters, production environment only) they answer 401 and run nothing.
  - [ ] **Alert channel**: `ALERT_WEBHOOK_URL` (https) in the production environment, an incoming webhook of a channel both operators watch, or an email relay; it receives `{text}`. Without it, alerts reach only the function log. Fire one test alert (a seeded failure on a preview) and record it.
  - [ ] **Status feeds** subscribed by both operators (email or RSS): Supabase <https://status.supabase.com> (components: the project's region ap-southeast-1, Database, Auth, Storage, API) and Vercel <https://www.vercel-status.com> (Functions, Edge Network, Builds, Cron Jobs). A provider incident there is class (d).
  - [ ] **Error-rate alert**: Vercel's own alerting on 5xx rate for the production project (plan tier permitting), to the same channel.
- [ ] Reconciliation and disclosure templates (§7) reviewed by the approver.

## 1. Detection and triage
**Who (DEC-018):** Stephen Cheng is the primary operator and detection owner: he receives every alert, triages and leads recovery. Demo is the backup operator: receives the same alerts and acts when Stephen is unavailable (an acknowledgement time is not decided). Coverage is Saigon business hours (UTC+7); outside them, best effort, and the incident record states when the alert arrived and when it was first seen.

**Sources:** the uptime monitor on `/api/v1/health` (app, database or Auth unreachable); the scheduled health check (`health-probe` alert naming the failed check); the nightly journal check (`journal-check` alert: a break in the decision journal, with its kind `row_changed`, `row_missing`, `chain_mismatch`, `prev_mismatch`, `seq_gap`, `format_unknown`, `head_truncated` or `head_changed` and the journal position; a column of `decisions` that no journal format covers, which blocks appending (§3, "Journal formats"); or a run that could not complete); the hourly mirror sweeper (`mirror-sweeper` alert: a sweep that left findings unresolved, naming the lost or altered source objects, the mirror copies not repaired and the orphans, class (c), §4; a sweep that stopped at its own deadline (700 s, below the 800 s function limit; `MIRROR_SWEEP_DEADLINE_MS`) with objects unchecked, its partial report recorded; or a sweep that could not run, including a store call that did not answer within its timeout). A mirror copy written by copy-on-bind while the sweeper runs is verified by hash, not reported; the Supabase and Vercel status feeds; the error-rate alert; a user report. A journal break is class (b) until shown otherwise: the first broken position dates the pre-incident point (§3 step 1), and the chain is not extended until the incident record settles it.

**Journal anchor and heartbeat:** the hashes live in the same database as the decisions, so whoever can bypass both immutability triggers can remove the tail of the journal (with or without its decision rows) or recompute the whole chain; the check alone cannot see that. Two records outside the database cover it:
- **Stored heads (mechanical; needs `BLOB_READ_WRITE_TOKEN`):** every run without a break writes the chain head `{identity, seq, chain_sha256, at}` to the Blob store `cyberos-blob` at `journal/heads/<identity>/<seq, 12 digits>-<run time>.json`, never overwritten. `<identity>` is derived from the Supabase project (`NEXT_PUBLIC_SUPABASE_URL` host, hashed), so a preview or a local run with the same token but another database writes elsewhere and is never the reference; restrict the store's environments to Production all the same (§0). The reference is the stored head with the **highest seq** (ties: the latest run), taken from a name-only listing (the names sort by seq, then time; only the chosen file is read and must match its name), so a later seq-0 or lower head, or a lost companion write, cannot disable or freeze the check. **No stored head while the journal is not empty** (a new identity after a URL change, an emptied directory, a first run on a live journal) is a critical `journal-check` alert "anchor restarted": a truncation before that run cannot be seen; compare the journal head it reports with the last heartbeats by hand. Each run first reads that head and checks that the journal still passes through it: no entry at that seq (`head_truncated`, the journal is shorter than announced) or another chain hash there (`head_changed`, the chain was recomputed) is a break, alerted as any other, and the anchor is not moved past it. A rewrite that goes unseen then needs the Blob token as well as database ownership.
- **Heartbeat:** every run without a break posts a `CyberOS HEARTBEAT [info] journal-check` message to the alert channel (and the function log) with `head_seq` and `head_chain_sha256` (seq 0 and 64 zeros while nothing is journaled), `checked`, `appended`, `pending`, and `anchor`: `blob` with the stored head it was checked against ("passes through the stored head seq N of <time>", or "first stored head"), or `none`.
- **Without the Blob token** (`anchor: none`, the heartbeat says "no external head store"), nothing is stored and the comparison is the operator's, each morning, latest heartbeat against the previous one: a lower `head_seq` is a **break** (truncation); another `head_chain_sha256` at a `head_seq` already announced is a **break** (rewrite). A recompute on a night that also appends is not visible this way; only the stored heads catch it.
- In both modes, **no heartbeat for the night** (and no `journal-check` alert either) is an **alert**: the job did not run or could not report; treat it as a failed check until a run succeeds.
A break found either way is handled as a journal break above (class (b); the stored head with the highest seq, or the last head both heartbeats agree on, dates the pre-incident point). While a column is unknown or gone, or a key column is gone, no heartbeat is sent; those alerts carry `head_seq` and `head_chain_sha256` instead, for the same comparison.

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
**Journal formats:** each journal entry records the hash format its row hash was made under (`journal.format`; `cyberos/decision/v2` covers the 14 columns of `decisions` as of migration 0077) and is verified under that format only, as a projection of the current row on the format's columns. New entries are appended under `CURRENT_FORMAT` only while its columns are exactly the table's (the suite compares them). A migration that changes the columns of `decisions`:
- **adds a column:** existing entries keep verifying; appending stops, with one critical `journal-check` alert naming the column each night, until a new format covering it is added to `FORMATS` in `app/src/ops/journal.ts` and made current. A release fault, not corruption. A column added later is not part of earlier entries' hashes, so its values on rows journaled before it existed are not covered.
- **drops or renames `id` or `decided_at`:** never. They are the journal's key columns (rows are matched by `id` and ordered by `decided_at`, `id`). If either is gone the run checks nothing, stores no head and sends one critical alert ("key column X of decisions is gone; the journal check cannot run; restore it"); restore the column (class (b) if it was not a release).
- **drops or renames any other column:** the entries of every format naming the old column can no longer be verified. Each run reports them once per format as one critical alert ("format F needs column X, which is gone", with the count and first seq), still checks the chain, the rows' presence and every entry of the other formats, and appends nothing until a new format matching the table is made current. A drop or rename therefore needs a new format **and a recorded decision** accepting that those entries' row hashes are no longer checked; the alert repeats each night until the settle step exists (#348 L-1).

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

## 9. Pilot preview environment (T-PILOT01-10, REQ-OPS-04, DEC-158, DEC-159)
The pilot runs on a deployed preview, never a laptop development server (AC-56). Test data and pilot records only; no release, no live use.
- **What it is:** Vercel project `cyberos-preview` (CyberSkill Pro team, root `app/`, function region `sin1`), URL `cyberos-preview.vercel.app`, serving `X-Robots-Tag: noindex` with the app's security headers (`app/src/security/headers.ts`). Its Supabase variables and auth redirects point at the persistent branch `pilot` of the main project (DEC-159; PRG-1084, PRG-1087); no production values.
- **Who:** Stephen sets Vercel and Supabase settings by hand (DEC-158); the agent never changes them. Pilot members are the admitted accounts in `environment.md` (Google sign-in).
- **Schema:** `pilot` is migrated only after staging passes, under Stephen's per-push authorization naming the files (as DEC-066); the remote test suite never runs against it. Each push gets a dated annex (first: `pilot-0083-0085-2026-10-19.md`).
- **Deploys:** every merge to `impl/first-wave` redeploys the preview. After a deploy, check: sign-in works, `curl -sI https://cyberos-preview.vercel.app` shows HTTPS, CSP, HSTS and `x-robots-tag: noindex`, and `x-vercel-id` ends in `::sin1`.
- **Bad deploy:** Vercel → Instant Rollback on `cyberos-preview` (§2). **Bad pilot data:** freeze writes (§1 step 3) and ask Stephen how to restore; the 30-minute export does not cover `pilot` yet (T-PLAN02-06).
- **AC-56 run:** the pilot members (Stephen, Demo) each sign in on the preview and complete one change end to end in the GUI; the run is recorded in a progress row with the preview URL, the commit deployed and the records created.

