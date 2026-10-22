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
- [ ] Health probe and alerts live (T-PLAN02-08); nightly decision-journal hash check.
- [ ] Reconciliation and disclosure templates (§7) reviewed by the approver.

## 1. Detection and triage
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
2. Re-run the parity sweeper; record the count restored and count missing.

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

