## Revision v0.26, review round 8 (package 6258e79ca, head 7bb949e72, base c5f2c1a94)

This review was read-only. I fetched, read files through `git show` and `git archive` into /tmp/r8, and reused round 7's call graph (/tmp/r7/cg.json). The schema snapshot it was built from is byte-identical to c5f2c1a94's. I changed no repository file and switched no branch. Line numbers are at 6258e79ca for the package and c5f2c1a94 for the code.

### 1. Round 7 findings: I tried to show each one is still open. All are fixed.
| R7 | Status |
|---|---|
| M1 | Fixed. "itself or through the functions it calls" is in ADR-014:20 and :24, plan:549 and :553, T-MOD01-01 and -03, and manifest:73. On the graph this gives 35 core functions, the six named pure helpers among them. The exempt list is still exactly `is_current_member`, `request_log_project` and `drop_provider_keys`. `is_current_approver` has 41 direct callers, all of them `sdd` functions. |
| M2 | Text added: REQ-MOD-02 now says "reads or writes", REQ-MOD-04 has a second exception, REQ-MOD-06, ADR-014 point 5 and row MOD-03 match it. It is incomplete, though (M2 and M3 below). |
| L1 | Fixed. The insert revoke is in ADR-014:21, plan:551 and T-MOD01-02, and row MOD-02 tests insert, update and delete. |
| L2 | Fixed. "Queued and claimed jobs, settles or releases" is in REQ-MOD-04, row MOD-04, T-MOD01-03 and Q2. It matches `end_admission` (l.4211-4229). |
| L3 | Fixed. Functions are l.9912 and tables l.9913 in ADR-015:13-14 and plan:555. I checked both against the snapshot. |
| L4 | Fixed (ADR-014:24). |
| L5 | Fixed. Row MOD-03 now plants a failure for each of the three checks. |
| L6 | Fixed (tasks:452-454). |

### 2. New findings

**High:** none.

**Medium**

**M1. REQ-MOD-02 still assigns `end_admission`, and so the People tab, to `sdd`. This contradicts the Q2 exception and the plan.**
- **Where:** spec:666, against spec:668 (the first exception), plan:549 ("the People and Maintenance tabs … are the core's") and ADR-014:24 (`end_admission` treated as a core act calling `drop_provider_keys`).
- **Evidence:**
  - REQ-MOD-02 says an operation "belongs to the module whose records it reads or writes". Its only carve-out is "the operator's work of REQ-MOD-05 (backup, attachment parity, health and integrity checks)".
  - `end_admission` writes `memberships`, `inference_jobs` and `allowance_reservations` (l.4211-4229), and through `drop_provider_keys` it writes `provider_keys` and `provider_key_events`. Admission is not in that carve-out.
  - Read literally, REQ-MOD-02 makes `end_admission` an `sdd` entry point, so it would be guarded and refused while `sdd` is off. That is option B of Q2, not the recommended A that the package writes in.
- **Fix:** add to REQ-MOD-02: "Ending an admission is the core's (REQ-MOD-04's exception)." Mark it with the same "Stephen to confirm at Gate 1".

**M2. The second exception relaxes text that governs, but it is not asked of Stephen.**
- **Where:** spec:668 (second exception, "(P, the analyst's reading …)"), spec:670, plan:338, manifest §4 ("No other question", line ~170).
- **Evidence:**
  - AC-MOD-03 (spec:478) says, with no exception, that the counts and digests of an off module's records are equal before switching off and after switching on. Spec:472 says that this AC text is the baseline's and "governs".
  - Baseline v0.6 D-047 (docs/product/baseline-v0.6.md:776) says: "No record of the module is changed or deleted."
  - The first exception has the same tension and is asked as Q2. This one is decided by the analyst alone.
- **Fix:** add it to §4 as Q3, or as part of Q2. The options are:
  - (A) as written;
  - (B) `cron/mirror` and `ops/journal-check` skip `sdd`'s objects and journal while `sdd` is off.

  Mark REQ-MOD-04's second exception "Stephen to confirm at Gate 1".

**M3. The package never says which module owns the other tables the operator's work writes, so whether the second exception is complete depends on a guess.**
- **Where:** ADR-014:20 and :24, plan:549, :553 and :338, spec:668.
- **Evidence:**
  - Besides `objects.mirror_status`, `object_mirror_log` and `journal`, the core's jobs and acts write four more tables:
    - `export_runs`: `record_export_run`, l.7152, every 30 minutes from `cron/export`;
    - `mirror_parity_runs`: `record_mirror_parity`, l.7421, every hour from `cron/mirror`;
    - `recovery_imports` and `recovery_claims`: `import_project_archive`, the only tables it writes.
  - `ops/health-check` writes nothing.
  - The coverage test needs every table assigned (ADR-014:20). Row MOD-03 runs `cron/export` and `cron/mirror` and the recovery import while `sdd` is off, then requires equal digests for "every `sdd` table", leaving out only the three named.
  - If an implementer assigns any of the four tables to `sdd`, row MOD-03 fails and REQ-MOD-04 is broken.
  - The package leans that way itself. ADR-014:24 says a trigger guard "would refuse the core's own writes to a module's tables (the recovery import, a restore)". Plan:553 says "the core's writes to `sdd` tables (`import_project_archive`, a restore)". So the recovery tables read as `sdd`'s.
- **Fix:**
  - In ADR-014 point 1 and plan:549, name these tables as the core's: `export_runs`, `mirror_parity_runs`, `recovery_imports`, `recovery_claims`, and also `request_log`, `maintenance_windows` and `installation_*`.
  - Change the two recovery-import phrases to say what the exemption actually protects: the request log through `request_log_set_project`, and `end_admission`.

**Low**
1. **ADR-014 contradicts itself on restores.**
   - ADR-014:24 says a guard in a trigger would refuse "a restore". ADR-014:20 says the restore loads under `session_replication_role = replica`, "so the triggers do not stop it"; ordinary triggers do not fire in that mode. Only CHECK constraints fire there, and :24 already handles those.
   - **Fix:** drop "a restore" from that clause.
2. **Plan:553 reads as if record operations carry no guard.**
   - "record operations are entry points with the guard; those are declared to their module but carry no guard": "those" grammatically points to the record operations, but it means the exempt functions.
   - **Fix:** write "the exempt functions are declared to their module but carry no guard".
3. **REQ-MOD-02's carve-out goes beyond the baseline but is marked (B).**
   - At spec:666 the operator's work is "(backup, attachment parity, health and integrity checks)" and is the core's "even where it reads or writes". Baseline D-047 (baseline-v0.6.md:779) and REQ-MOD-05 list "install, upgrade, backup, restore, health checks", and the baseline has no "even where it … writes".
   - **Fix:** mark that sentence (P), as the second exception already is.

### 3. Checked and found sound
- **The second exception against the operator jobs:**
  - `cron/mirror` writes `objects.mirror_status` and `object_mirror_log` (l.7468-7469) and `mirror_parity_runs`.
  - `cron/export` writes `export_runs`.
  - `ops/journal-check` inserts only into `journal` (journalStore.ts:44).
  - `ops/health-check` only reads (`ops_freshness`, and a select on `projects`).
  - Of the functions with admission, owner, device, maintenance, mirror or export names, only `end_admission` and `record_object_mirror` write `sdd` tables that the core uses. `remove_member_by_owner` and the `export_*` bundle functions are `sdd`'s.
- **The transitive rule against the graph:**
  - The core's operator functions (`record_object_mirror`, `mirror_objects`, `record_mirror_parity`, `mirror_parity_last`, `record_export_run`, `export_snapshot`, `ops_freshness`) call only `maintenance_guard` and `export_excluded_tables`.
  - Of the 35 pure functions, `app/src` calls only `canonical_sha256`, from `adapterMigration.ts`, which sits under an `sdd` route.
  - Only `export_snapshot` uses dynamic SQL, and it is the core's anyway.
- **Q2's consistency:** apart from M1, the exception says the same thing in REQ-MOD-04, REQ-MOD-06, row MOD-04, T-MOD01-03 and §4 Q2, and it matches `end_admission`.

### 4. Hash table
- All six values in §8 of 7bb949e72 match `git show 6258e79ca:<path> | shasum -a 256`:
  - constitution `9cc841cc…aa80`
  - spec `1b99aa44…38b3`
  - plan `a815563a…8399`
  - ADR-014 `21628d93…d45b`
  - ADR-015 `162a850c…a11c`
  - tasks `f9da2486…c884`
- 7bb949e72 changes only `sdd/plan/ops/revision-v0.26.md`. Its parent is 6258e79ca, whose parent is 6ef1ca3a9. All three are signed (`%G?` = U).
- `SHA256SUMS-round-7` matches the stored round 7 report (`4a38d33b…5300`).

**Counts:** high 0, medium 3, low 3. All of round 7's findings are fixed, but M2's fix is incomplete (M2 and M3 here). The `<agent-account>` placeholder, round 1's L4 and Q2 stay open as intended.

Files: /tmp/r8/pkg/sdd/{plan/adr/ADR-014-module-declaration-and-switch.md, plan/adr/ADR-015-module-publication.md, plan/plan.md, specs/sdd-first-gui/spec.md, tasks/tasks.md, plan/ops/revision-v0.26.md}, /tmp/r8/base/app/supabase/schema.snapshot.sql, /tmp/r8/base/app/src/{domain/mirror.ts, domain/export.ts, ops/journalStore.ts, ops/health.ts}, scripts /tmp/r8/{tp.py, w.py, c.py}.
