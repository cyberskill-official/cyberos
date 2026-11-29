## Revision v0.26, review round 6 (package 2772ff39d, head f409e2eaf, base c5f2c1a94)

This was a read-only review. I ran `git fetch`, read every file with `git show <commit>:<path>`, and changed no repository file. I wrote scratch files only under /tmp/r6: extracts, a call-graph script over `schema.snapshot.sql` (292 functions, 283 signatures granted to `service_role`, 13 trigger functions, one policy helper `is_member_here`) and a closure script. Line numbers below are at 2772ff39d for the package and c5f2c1a94 for the code.

### 1. Round 5 findings: I tried to show each one is still open
| R5 | Status |
|---|---|
| H1 | Fixed. The graph leaves out `publish_event`'s calls to record operations. Record operations are guarded entry points. Row MOD-03 (plan:338) refuses `decision_record`. |
| M1 | Fixed. `bootstrap_load` is `sdd`'s and `is_current_approver` is guarded. No core function, trigger or policy helper reaches either. |
| M2 | Fixed: the exempt list is declared and the graph only checks it. But the list as written is not what the graph computes (new H1 and M1). |
| M3 | Fixed. Trigger functions are roots in ADR-014:24, plan:553, tasks:453 and manifest:78. |
| L1 to L4 | Fixed: ADR-015:13, plan:339 and :571, tasks:466, manifest:112. |
| L5 | Fixed in the text, but nothing enforces it (new M3). |

### 2. New findings

**High**

**H1. Two `sdd` functions that CHECK constraints call would get the guard, so a restore of a backup taken while `sdd` is off fails.**
- **Where:**
  - ADR-014:24, plan:553 and tasks:453 (the list holds `try_uuid`, `task_scope_ok`, `trim_commit` and `printable_ascii` as `sdd`'s functions).
  - spec:666, REQ-MOD-02: "one that touches no module's records is the core's".
- **Evidence:**
  - Those four helpers read no table. All are IMMUTABLE, `try_uuid` at schema l.9839, `printable_ascii` at l.6449. So the list declares functions to `sdd` that touch no records, against REQ-MOD-02.
  - By the same reading, two more such helpers are `sdd`'s:
    - `override_rules()` (l.6160), called by `record_override`, `delivery_view` and `revision_view`.
    - `cloud_adapter_host()` (l.3164), called by `add_catalog_profile`.
  - Both are granted to `service_role`. No core function, trigger function or policy helper reaches them, so the package makes them entry points with `module_guard('sdd')`.
  - Both are used in CHECK constraints:
    - `overrides_rule_in_closed_list` on `overrides` (l.1203).
    - `profiles_endpoint_check` on `profiles` (l.1340).
  - CHECK constraints still fire under `session_replication_role = replica`.
  - `restore-export.mjs` loads tables level by level, in name order within a level (l.89). So `module_states` (the `sdd`-off row) loads before `overrides` and `profiles`, and every row of those tables raises `ERR_MODULE_OFF`. Row MOD-04's restore of a backup taken while `sdd` is off then fails.
  - Under REQ-MOD-02's reading all six helpers are the core's and nothing breaks. The texts disagree, and following the list's precedent breaks the restore.
- **Fix:**
  - In ADR-014 point 4, plan §22 and T-MOD01-03, say that a function that reads or writes no table is the core's (REQ-MOD-02), and remove the four pure helpers from the list.
  - Add to the schema test: no function named in a CHECK constraint, column default or index expression calls `module_guard`.

**Medium**

**M1. The list misses `drop_provider_keys`, and ADR and plan disagree on which functions the declaration must assign.**
- **Where:** ADR-014:20 ("fails on any page, route, job, function or table … that the declaration does not assign") against plan:549 and row MOD-01, plan:336 ("`service_role` function"). The list itself is at ADR-014:24.
- **Evidence:**
  - `end_admission`, the core's admission, calls `drop_provider_keys` (l.4227). That function deletes `provider_keys` and writes `provider_key_events` (l.4164-4178), which are `sdd`'s records (the AI tab is `sdd`'s, plan:549). It is granted to no role (l.4179).
  - Under ADR-014:20 it must be assigned, to `sdd`. It is then a function of a module reachable from a core function, and it is not on the list, so the schema test fails on the list as written.
  - Under plan:549 it is not assigned at all, so the check cannot place it.
  - My closure of every core candidate (admission, roles, pairing, recovery, export, maintenance, mirror, owner recovery, `replay`, `log_and_return`), the 13 trigger functions and `is_member_here` reaches no other `sdd` function, apart from the pure helpers of H1.
- **Fix:** make ADR-014:20 match the plan ("`service_role` function"). Also say that functions granted to no role are assigned too, and add `drop_provider_keys` to the list. Alternatively, assign every function and add it to the list.

**M2. Ending an admission while `sdd` is off changes and deletes `sdd` records; the package does not say whether that is allowed.**
- **Where:**
  - spec:668, REQ-MOD-04 ("No record of it is changed or deleted").
  - spec:669, REQ-MOD-05 (admission always stays).
  - plan:338, row MOD-03 ("counts and digests of every `sdd` table are equal").
  - plan:339, row MOD-04 (admission works while `sdd` is off).
- **Evidence:**
  - `end_admission` (l.4211-4229) ends `memberships`, settles and releases `allowance_reservations`, refuses `inference_jobs`, and deletes `provider_keys` through `drop_provider_keys`. All of these are `sdd` tables.
  - Baseline v0.6 has the same tension: D-047 (l.137) "deletes no record", against l.686 and AC-KEY-03 "a member's key is removed when that member's admission ends".
  - No package text resolves it, so the implementer has to guess: refuse, skip the `sdd` part, or write it.
- **Fix:** Stephen decides, and REQ-MOD-04 states the exception. The recommendation is to keep the writes: they protect access and keys. Row MOD-04 then ends an admission while `sdd` is off and checks the memberships and keys.

**M3. Nothing enforces "granted to no role" or "no privilege for `service_role`".**
- **Where:** ADR-015:13-14, plan:555, tasks:454, row MOD-05 (plan:340).
- **Evidence:**
  - The schema sets `ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO service_role` and the same for INSERT, UPDATE, DELETE and SELECT on tables (l.9911-9912). So `publish_event` and `module_events` get `service_role` privileges unless the migration revokes them explicitly.
  - The package says "revoke" only for `module_registry` (T-MOD01-01).
  - The `module_events` triggers refuse update, delete and truncate, not insert.
  - `privilege-catalog.ts` leaves `service_role` out ("service_role is outside this catalog").
  - Row MOD-05 tests neither a `service_role` call of `publish_event` nor a `service_role` insert into `module_events`. A direct insert would write an event that no act made.
- **Fix:**
  - T-MOD01-04: "revoke all on `module_events` and execute on `publish_event` from `service_role`" (the default privileges grant both).
  - Row MOD-05: both are refused to `service_role`.

**Low**
1. **AC-85's order has no test (plan:335, row 85).**
   - Row 85 tests `off = true` and `off = false` only.
   - The order exists for a value that is not a boolean: `sdd_config.load` drops a mistyped key (sdd_config.py:329, `continue`). A check that reads `CFG` would then print no C-37 message, and no row catches it.
   - **Fix:** row 85 also uses `off = "yes"` and checks for the proposal 33 and C-37 message.
2. **Two copies in ADR-014:24 are wrong.**
   - "Because they run only inside an entry point or a write that an entry point guards" is false. `is_current_member` runs inside `end_admission` and is called by `app/src`. `request_log_project` runs on the core acts' `request_log` inserts.
   - "`is_current_approver`, reached only from `sdd` functions (`export_project_archive`, `bootstrap_load`)": it has 41 direct callers, `gate1_approve` and `gate2_accept` among them. All are `sdd`'s, so the conclusion stands.
   - **Fix:** say "they run inside an entry point, a core act or a trigger, and answer no record content". Write "reached only from `sdd` functions (41 today)".

### 3. Things I checked and found sound
- `replay` (l.7878) and `log_and_return` (l.5805) reach no `sdd` function: `log_and_return` reaches only `maintenance_guard`. Their `request_log` insert reaches `request_log_project` and `try_uuid` through the trigger root.
- The application calls `replay` only through `replayed`, from `sdd` routes (`projections.ts`, `adapterMigration.ts`).
- `publish_event` granted to no role works as designed. All four declared acts (`gate1_approve`, `gate2_accept`, `create_revision`, `submit_delivery`) are `SECURITY DEFINER` and check membership before they write, so the record operation run as the actor does not refuse.
  - `set_module_state` is not written as `SECURITY DEFINER` in ADR-014:22 or T-MOD01-02. If it is not, rows MOD-02 and MOD-05 fail it.
- The AC-85 order is buildable. `sdd/tools/kit_release.py` exists here (plan:571), and `sdd_init.py` does not vendor it (`TOOLS`, l.53), so a vendored project is not taken for the kit's source.
- Cited schema lines l.1719, 1802, 2902, 4203, 4615, 1472, 3018, 5838, 9058, 4773-4774 and 4966 match.

### 4. Hash table
- All six values in §8 of f409e2eaf match `git show 2772ff39d:<path> | shasum -a 256`: constitution `9cc841cc…aa80`, spec `25e666ce…8648`, plan `bd8ee766…5b91`, ADR-014 `972be485…c232`, ADR-015 `bc0dae4b…791b`, tasks `500968e4…51b4`.
- f409e2eaf changes only the manifest. Its parent is 2772ff39d, and 2772ff39d's parent is 7358289e9.
- All are signed (`%G?` = U).
- `SHA256SUMS-round-5` matches the stored round 5 report (`cf3d28a8…8a7f`).
- The constitution is unchanged since candidate 5.

**Counts:** high 1, medium 3, low 2. Of round 5's 9 findings, all are fixed. M2's fix leaves a list that is incomplete (M1) and inconsistent (H1). L5's text has no enforcement (M3). The `<agent-account>` placeholder and round 1's L4 stay open, as intended.

Files: /tmp/r6/pkg/{ADR-014.md,ADR-015.md,plan.md,spec.md,tasks.md,constitution.md,manifest.md,manifest-head.md}, /tmp/r6/base/{schema.sql,sdd_config.py,status.py,sdd_init.py,baseline.md}, /tmp/r6/scripts/{cg.py,reach.py}, /tmp/r6/cg.json.
