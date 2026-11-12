---
id: OPS-DRILL-SCRIPT-20261113
kind: operating-script (living annex)
status: draft for the first run; not evidence
date: 2026-11-12
baseline: Product Baseline v0.3, docs/product/baseline-v0.3.md (DEC-165)
authority: plan section 3.5 (AC-21); DEC-209 as restated by DEC-220, DEC-210, DEC-212, DEC-245; DEC-018
---

# Recovery drill script: sdd 1.0.0-candidate.2 on cyberos-drill (T-PLAN02-09)

The order of the drill, what each person does, and the sheet the timings go on. Operators: Stephen (primary), Demo (backup); Demo also assesses the evidence afterwards (C-35), so everything Demo does during the drill is written down as an operator action. The agent guides one step at a time, reads back from the database and the logs, and records. Settings changes, pushes and commands that change the environment are Stephen's. Synthetic data only.

State at the start (PRG-2010, `drill-env-2026-11-12.md`): `cyberos-drill.vercel.app` runs the signed candidate.2 on branch `drill` (`cwwtyvfktiwhxioxdqkt`, schema 0111), healthy, exporting every 30 minutes to `cyberos-drill-blob` under `exports/7a9f3f9c0520d4a2/`. Installer, archive, signature and `install.env` are in the ignored folder `.sdd/runs/drill-2026-11-12/install/`.

## 0. Before the day (agent, read-only)

- Health 200; the newest `export_runs` row is under 45 minutes old; the Cron Jobs page shows invocations for all four jobs.
- The nightly journal check ran (19:00 UTC) and stored a head.
- Demo has been told the address and that it is a test environment.

## 1. Data set: the two-member walk-through (about 40 minutes)

The same journeys as the walk-through of 2026-11-02 (`sdd/records/evidence/ops/walkthrough-ac01-2026-11-02/`), because an attachment exists only on a delivery of an approved package, which needs a second member.

| # | Who | Action | Leaves behind |
|---|---|---|---|
| 1.1 | Demo | signs in on cyberos-drill | a user, not admitted |
| 1.2 | Stephen | admits Demo; creates project "Drill project A (synthetic)"; adds Demo; designates Demo evidence reviewer | membership, reviewer assignment |
| 1.3 | Demo | discovery: one question answered, one assumption confirmed, a draft saved | drafts, conversation records |
| 1.4 | Stephen | creates package 1 and its revision, marks it ready | package, revision |
| 1.5 | Demo | reviews the revision (no blocking finding) | review |
| 1.6 | Stephen | approves Gate 1 | decision 1 (journal) |
| 1.7 | Demo | exports a handoff, downloads the task bundle | export records; the zip is kept for the check in section 7 |
| 1.8 | Stephen | submits delivery 1 with **attachment A** (a small text file whose SHA-256 is noted first) | object, binding, mirror copy |
| 1.9 | Demo | assesses the delivery | assessment |
| 1.10 | Stephen | accepts at Gate 2 | decision 2 (journal) |
| 1.11 | Demo, then Stephen | Demo creates package 2 on the same project; Stephen approves Gate 1 | decision 3; an approved package with no delivery yet, kept for canary B |

The agent reads the row counts back after 1.11 and notes them as the baseline.

## 2. Canaries (plan 3.5 item 2)

- **Record canary, every 5 minutes:** Stephen creates a project named `canary HH:MM` (the minute on his clock). It is one click path, goes through the real write path, and its name carries its time.
- **Attachment canaries, two:** attachment A (step 1.8) lies before the last export before the incident. **Attachment B** is submitted on package 2 after that export and before the incident (`canary-B.txt`, SHA-256 noted first).
- **Deviation from plan 3.5 item 2, stated:** attachments are not written every 5 minutes, because each needs an approved package and a delivery. Two attachments on either side of the recovery point show the same thing: what an export restores and what happens to a file bound after it (its bytes are in the mirror, its row is not in the export).
- Canaries run from the end of section 1 until the incident, across at least one scheduled export (`:00` or `:30`), with at least two canaries after it.

## 3. Class (a): bad release, by rollback (runbook section 2)

1. Stephen: Vercel → cyberos-drill → Deployments → the `3a378eed` deployment of 16:55 on 2026-11-12 (`dpl_DfLJFX6KdFa1jBe6LR83zRWuk9jP`) → **Instant Rollback**: an application older than the schema, the "bad release". (Stephen's choice A, 2026-11-12 22:30: the local prebuilt build was lost with a cleaned scratchpad; the deployment Vercel kept is the same commit, so no rebuild. Deviation: the incident is induced through the rollback feature, not a fresh deploy.)
2. **T-detect:** the first wrong page or failed health check either operator sees. Classify (a).
3. Stephen: Vercel → cyberos-drill → Deployments → the candidate.2 deployment of 18:24 (`dpl_FwP9GvtBWDCQfYZ47YXaKdXpTbsw`) → **Instant Rollback** (or Promote).
4. Check: health 200, one project page opens, one canary created. Record **T-functional-OK (a)**.
5. Read back: no row lost, the cron jobs registered on the restored deployment.

## 4. Class (b): logical corruption (runbook section 3)

1. Stephen runs, in the Supabase SQL editor on branch `drill`, the corruption statement the agent gives him on the day after reading the live rows: it renames every project and, with the immutability trigger disabled as a bad migration would, changes one decision row. **T-incident** is the time it commits.
2. **T-detect:** the first wrong name an operator sees in the GUI. Stephen runs the journal check from Cron Jobs → Run; its `row_changed` alert in the function log confirms class (b).
3. Stephen starts "Recovery in progress (maintenance)" at /admin. **T-decision** when both operators agree: restore the newest export before T-incident onto a new project (DEC-210, DEC-212).
4. **New project (the spend DEC-210 names, under USD 5):** Stephen creates Supabase project `cyberos-drill-restore` in the CyberSkill organization, `ap-southeast-1`, as the operator guide section 2 step 1; Google provider and URLs as step 3; its callback added to the OAuth client.
5. **Export and files:** the newest complete export before T-incident under `exports/7a9f3f9c0520d4a2/`, and the `objects/` folder, downloaded from `cyberos-drill-blob` into a new local folder keeping the layout (`manifest.json`, `tables/`; `objects/` beside it). The operator guide's way is the dashboard's Blob browser; with about 75 files the agent first checks on the day whether the browser downloads a folder, and otherwise proposes a small download script as drill tooling (a guide gap either way).
6. Stephen points the three Supabase variables of cyberos-drill (Production) at the new project and writes `restore.env` (the new project's URL, keys, connection string, CA; the rest as `install.env`).
7. Stephen runs the installer:
   `node installer/cli.mjs restore --archive sdd-1.0.0.tar.gz --signature sdd-1.0.0.tar.gz.sig --operator "Stephen Cheng" --backup <export folder> --manifest-sha256 <shasum of its manifest.json> --objects <objects folder> --config restore.env`
   Running it is his authorization for the release's 111 migrations on the new, empty project and for the production deploy. **T-restore-complete** is its last line `restored: …`; the per-step times come from `restore-report.json`.
8. Expected and to be shown: canaries up to the export are there; later canaries are lost and listed; attachment A is restored with its hash; attachment B's bytes are in the mirror with no row (reported, never fabricated).

## 5. Class (c): attachment loss (runbook section 4), on the restored project

1. Stephen deletes attachment A's object from the bucket `evidence` in the Storage browser of the restored project. **T-incident (c)**.
2. **T-detect (c):** opening the attachment in the GUI fails; the mirror sweep (Cron Jobs → Run) reports `side: source`.
3. Restore by hash: the file `objects/<sha256 of A>` from the mirror, its SHA-256 checked, uploaded back to the object's storage path in the bucket by Stephen. The sweep is run again: parity true, unresolved 0. **T-functional-OK (c)** when the attachment opens and its bytes hash to the noted value.

## 6. Functional checks (plan 3.5 item 4, runbook section 6), both operators

| Check | Who | Passes when |
|---|---|---|
| Google sign-in, two members | Stephen, Demo | each lands in the application as themself (this closes restore-auth-storage-live) |
| Cross-project denial, GUI and API | Demo | a project Demo is not a member of is refused in the GUI and by a direct API call |
| Records and relationships | both | project A shows its package, revision, review, delivery and assessment, linked as before |
| Attachment bytes and links | Stephen | attachment A downloads and its SHA-256 equals the noted one |
| Decision history hash chain | Stephen | the journal check, run from Cron Jobs, reports no break |
| Task-bundle export | Demo | a new task bundle downloads and opens; its content equals the one kept at 1.7 where the export covers it |
| Health probe | agent | `/api/v1/health` 200, all checks ok |

**T-functional-OK** is the time the last row passes.

## 7. Timing sheet (filled during the drill)

| Mark | Class (a) | Class (b) | Class (c) |
|---|---|---|---|
| T-incident | | | |
| T-detect | | | |
| T-decision | | | |
| Last export before T-incident | n/a | | n/a |
| T-restore-complete | | | |
| T-functional-OK | | | |
| Loss: T-incident minus the export (target at most 1 h) | n/a | | n/a |
| Elapsed: T-functional-OK minus T-detect (target at most 4 h) | | | |

Also recorded: the canaries present and lost by name, the restore report's SHA-256, the database size, each person's actions.

## 8. After the drill

1. The agent writes the dated evidence annex and the task rows (T-PLAN02-09, T-READY01-03); Demo assesses against AC-21; the Gate 2 on the candidate is Stephen's (DEC-216).
2. Teardown by Stephen, guided, each item read back (list in `environment.md`): the restore project, branch `drill` (switch to ephemeral, then delete), `cyberos-drill-blob`, the Vercel project, the three OAuth callbacks, the Vercel token and the keychain item, the two `DRILL…` lines of `app/.env.local`. The agent prunes its two scratch worktrees (already cleaned from disk) and the local `install` folder. This closes drill-env.

## Known gaps going in

- The corruption statement and the download of the export are settled on the day, on the live data (sections 4.1 and 4.5).
- No alert webhook is set: alerts reach only the function log, so detection in this drill is by an operator looking, which the timing sheet states.
- The uptime monitor of runbook section 0 is not set up for the drill environment.
