## Revision v0.26, review round 7 (package 9da73ccdc, head 6ef1ca3a9, base c5f2c1a94)

This review was read-only. I ran `git fetch` and read every file with `git show`/`git archive`. I changed no repository file and switched no branch. Scratch files are under /tmp/r7: the package extracts in pkg/, the base schema and app in base/, and scripts/cg.py, reach*.py and checks.py, which build the call graph of `schema.snapshot.sql`. The graph has 292 functions, 82 tables, 13 trigger functions and one policy helper, `is_member_here`. Line numbers are at 9da73ccdc for the package and c5f2c1a94 for the code.

### 1. Round 6 findings: I tried to show each one is still open
| R6 | Status |
|---|---|
| H1 | Fixed: the pure helpers are the core's in ADR-014:24, plan:553, tasks:453 and manifest:73. The schema test now also fails a guard in a function named in a CHECK constraint, a column default or an index expression. Only two CHECK constraints call a function (l.1203, l.1340), both IMMUTABLE and pure. No column default or index expression calls one. |
| M1 | Fixed: "granted to `service_role` or to no role" is in ADR-014:20, plan:549, row MOD-01 and T-MOD01-01, and `drop_provider_keys` is on the list. |
| M2 | Asked as Q2 (not reported). Its text and tests agree, except low 2 below. |
| M3 | Fixed: the revokes are in ADR-015:13-14, plan:555 and T-MOD01-04, and row MOD-05 tests both. `set_module_state` is `SECURITY DEFINER` in ADR-014:22, plan:551 and T-MOD01-02. The line numbers cited are off by one (low 3). |
| L1 | Fixed: row 85 now uses `off = "yes"`. |
| L2 | Partly fixed: the "41 today" copy names a function that is not a direct caller (low 4). |

**Exempt list against the real call graph.** I took the core as:
- every function that reads or writes no table, directly or through the functions it calls (35 functions);
- the functions that touch only core tables (44);
- the functions the package names as the core's: `end_admission`, `import_project_archive`, `recovery_imports_view`, the mirror and export functions, and `ops_freshness`.

From those, the 13 trigger functions and `is_member_here`, the only `sdd` functions reached are:
- `is_current_member` (from `end_admission` and `is_member_here`);
- `request_log_project` (from `request_log_set_project`);
- `drop_provider_keys` (from `end_admission`).

That is exactly the list. `import_project_archive` writes only `recovery_imports` and `recovery_claims`, so it changes no `sdd` record. All three exempt functions are absent from `app/src` except `is_current_member` (`load.ts:23`), which is the one marked as callable.

### 2. New findings

**High:** none.

**Medium**

**M1. "Reads or writes no table" does not say whether it counts the functions a function calls, and the schema test's result depends on it.**
- **Where:** ADR-014:20 and :24, plan:549 and :553, T-MOD01-01 and -03 (tasks:451, :453), manifest:73. Against spec:666, REQ-MOD-02 ("touches no module's records").
- **Evidence:** eleven functions read no table themselves but call functions that do. Eight of them reach `sdd` tables and are granted to `service_role`:
  - `acceptance_blockers` (l.1989; its body is only `acceptance_blockers_unscoped(..) || scope_blockers(..)`);
  - `connector_held_job` (l.3432; only `return job_held(...)`);
  - `staged_attachment`, `check_result_assurance`, `coverage_inventory_version`, `generated_changes` and `generated_units_changed`;
  - `is_member_here`, which is also the policy helper.

  If "reads no table" means the body only, these are the core's and carry no guard. Then:
  - The schema test fails on today's code: for example, `job_held` (granted to no role, reads `inference_jobs`) is reached from a core function and is not on the list.
  - If the implementer "fixes" that by adding `job_held` to the list, `connector_held_job` serves an inference job to the connector while `sdd` is off. The connector path has no session and relies on the function guard alone (ADR-014:26).

  If the rule counts called functions, all eight are `sdd`'s guarded entry points and the test passes. Nothing in the package says which.
- **Fix:** in every copy, write "a function that reads or writes no table, itself or through the functions it calls, is the core's".

**M2. The core's operator jobs write `sdd` records while `sdd` is off, but REQ-MOD-02 covers only reads, REQ-MOD-04 names one exception, and row MOD-03 expects equal digests.**
- **Where:** spec:666 (REQ-MOD-02: the operator's work is the core's "even where it reads a module's records"), spec:668 (REQ-MOD-04: "No record of it is changed or deleted", "One exception"), spec:670 (REQ-MOD-06), plan:549, plan:338 (row MOD-03: `cron/mirror` and `ops/journal-check` "still run", and the counts and digests of every `sdd` table are equal "when no admission ended meanwhile").
- **Evidence:**
  - `cron/mirror` calls `record_object_mirror` (`domain/mirror.ts:68`). That function runs `update objects set mirror_status …` and inserts into `object_mirror_log` (schema l.7468-7469). `objects` is one of the 50 `sdd` tables granted to `authenticated` (ADR-014:25).
  - `ops/journal-check` appends `journal` entries for decisions not yet journaled (`ops/journal.ts:267`, `journalStore.ts:44`).
  - So an object uploaded just before the switch-off and mirrored while `sdd` is off changes the digest of `objects`. The implementer must either guard `record_object_mirror` (it writes `sdd` records, so REQ-MOD-02 makes it `sdd`'s), which breaks row MOD-03's "`cron/mirror` still runs", or leave it unguarded, which breaks REQ-MOD-04's single exception and row MOD-03's equal digests.
- **Fix:**
  - In REQ-MOD-02, write "reads or writes".
  - In REQ-MOD-04 and REQ-MOD-06, add the operator's bookkeeping (an object's mirror status and its log, the journal's appends) as a stated exception.
  - In row MOD-03, leave `objects.mirror_status`, `object_mirror_log` and `journal` out of the digest comparison, or run it with no pending object or unjournaled decision.

**Low**
1. **`module_states` keeps `service_role`'s INSERT (ADR-014:21, plan:551, tasks:452).**
   - **Evidence:** the copies say only "no update or delete privilege". The default privileges grant `service_role` DELETE, INSERT, SELECT and UPDATE on every new table (schema l.9913).
   - **Effect:** a direct insert switches a module with no S check and no `core.module_switched` event. The package closes this path for `module_events` and `module_registry`.
   - **Fix:** "revoke insert, update, delete on `module_states` from `service_role`; only `set_module_state` writes it". Add that case to row MOD-02.
2. **REQ-MOD-04's exception names fewer acts than `end_admission` does (spec:668, plan:339, tasks:453).**
   - **Evidence:** the exception says "refuses their queued jobs" and "settles their reservations". The code refuses jobs in `('queued','claimed')`, settles the reservations of claimed server jobs and releases the rest (l.4214-4221). §4 Q2 says "settles and releases".
   - **Fix:** write "refuses their queued and claimed jobs, settles or releases their reservations".
3. **Wrong default-privilege line numbers (ADR-015:13, ADR-015:14, plan:555).**
   - **Evidence:** l.9911 is the grant to `postgres`; the functions grant is l.9912 and the tables grant is l.9913. ADR-015:13 cites l.9912 for tables, ADR-015:14 cites l.9911 for functions, and plan:555 cites l.9911-9912. Plan:549 has it right (l.9913).
   - **Fix:** tables l.9913, functions l.9912.
4. **`bootstrap_load` is not one of the 41 (ADR-014:24).**
   - **Evidence:** `is_current_approver` has 41 direct callers, and `bootstrap_load` is not among them. It reaches `is_current_approver` through `acceptance_blockers_unscoped`.
   - **Fix:** write "41 direct callers, `gate1_approve`, `gate2_accept` and `export_project_archive` among them; `bootstrap_load` reaches it through `acceptance_blockers_unscoped`".
5. **The schema test in row MOD-03 (plan:338) is a subset of what T-MOD01-03 asks.**
   - **Evidence:** the row checks the guard in entry points and its absence from trigger functions and policy helpers. It does not check the exempt list against the graph, the CHECK, default and index rule, or the string-literal rule, although T-MOD01-03 is judged by "the schema test of row MOD-03".
   - **Fix:** add those three checks, each with a planted failure.
6. **Wording in tasks:452-454.**
   - T-MOD01-02 names `set_module_state` twice, and "granted to service_role only" follows `module_state_public (… granted to authenticated)`.
   - In T-MOD01-03, the inserted exception clause sits inside "patches every entry point … reads and exports included, to call `module_guard('sdd')`" and breaks that sentence.
   - T-MOD01-04 lists `read_module_events` twice.
   - **Fix:** remove the duplicates, say which functions are granted to whom, and move the exception clause to its own sentence.

### 3. Things I checked and found sound
- **CHECK/default/index rule:** consistent across ADR-014, plan and tasks.
- **Restore:** the triggers on `module_registry` do not stop the restore's delete of seeded rows, because it runs under replica. The restore inserts into tables where `service_role` has only SELECT (`installation_decisions`), so it already runs as the owner, and the revokes on `module_events` do not affect it.
- **Revokes:** the built-in EXECUTE to PUBLIC is removed by migration 0025's default-privilege revokes. `module_on` and `module_state_public` are covered by `privilege-catalog.ts` in the files of T-MOD01-02 and -03.
- **`set_module_state` as `SECURITY DEFINER`:** it can call `publish_event`, which no role may execute. Its EXCLUSIVE lock conflicts with `module_guard`'s ROW SHARE but not with `module_on`'s plain reads.
- **Policies:** the policies on the four core tables use only `auth.uid()`, so the restrictive policies on `sdd` tables do not affect them. The 54 tables granted to `authenticated` are 4 core and 50 `sdd` tables, `org_policy` included.

### 4. Hash table
- All six values in §8 of 6ef1ca3a9 match `git show 9da73ccdc:<path> | shasum -a 256`:
  - constitution `9cc841cc…aa80`
  - spec `5d04b6cd…e2ee`
  - plan `7748529a…5232`
  - ADR-014 `81671653…6495`
  - ADR-015 `ab6a71be…69f7`
  - tasks `a978e622…0012`
- 6ef1ca3a9 changes only the manifest. Its parent is 9da73ccdc, whose parent is f409e2eaf. Both are signed (`%G?` = U).
- `SHA256SUMS-round-6` matches the stored round 6 report (`a7ccd6f7…3b2c`).
- Candidate 6's plan value `bd8ee766…5b11` is correct; round 6's report had a typo, "5b91".

**Counts:** high 0, medium 2, low 6. Of round 6's findings, H1, M1, M3 and L1 are fixed, L2 is partly fixed (low 4) and M2 is asked as Q2. The `<agent-account>` placeholder, round 1's L4 and Q2 stay open as intended.

Files: /tmp/r7/pkg/{ADR-014.md,ADR-015.md,plan.md,spec.md,tasks.md,manifest.md,manifest-head.md}, /tmp/r7/base/schema.sql, /tmp/r7/base/c5/app/src/{domain/mirror.ts,ops/journal.ts,ops/journalStore.ts}, /tmp/r7/scripts/{cg.py,reach.py,reach2.py,reach3.py,checks.py}, /tmp/r7/cg.json.
