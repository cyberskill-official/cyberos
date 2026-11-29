## Revision v0.26, review round 10 (package e53c68641, head e48be4d99, base c5f2c1a94)

The review was read-only: I read files through `git show` and `git archive` into /tmp/r10 and changed no repository file. Package line numbers are at e53c68641 and schema line numbers at c5f2c1a94. I rebuilt the call graph from the c5f2c1a94 snapshot: 292 functions, 82 tables, 283 grants to `service_role`.

### 1. Round 9 findings: I tried to show each is still open. All four are fixed.
- **H1 fixed.** `shell_handovers` is now in the core list at ADR-014:20, plan:549 and manifest:73-76. ADR-014:12 now calls `devices` "the workstations' devices, which `end_admission` revokes", which matches l.4216. Row MOD-04 (plan:339) now tests the shell sign-in hand-over. No text still says "shells' pairing".
- **M1 fixed** for the recovery import. REQ-MOD-02 (spec:666) now names "backup, restore and the recovery import". See new M2 for what this fix gets wrong about restore.
- **L1 fixed.** The Q3 mark is now at ADR-014:27, plan:338, plan:549 and on REQ-MOD-02. Q3 says what changes under (B). Plan:339 and tasks:453 now say "first exception".
- **L2 fixed.** The "itself or through the functions it calls" wording is now in REQ-MOD-02, ADR-014 points 1 and 4, plan:549 and :553, and T-MOD01-01 and -03. Low 1 below concerns the wording the fix added.

### 2. Recomputing the assignment under the transitive rule
- **Core tables used:** the 13 listed tables plus the three module tables.
- **Result:** 73 functions are the core's and 219 are `sdd`'s.
- **Changed by transitivity, all to `sdd`:**
  - `acceptance_blockers`, `check_result_assurance`, `connector_fail`, `connector_held_job`, `connector_renew`, `connector_result`
  - `coverage_inventory_version`, `generated_changes`, `generated_units_changed`, `is_member_here`, `staged_attachment`, `trace_label_names`
  - None of them is core work. `is_member_here` is a policy helper, which carries no guard.
- **Core work that stays the core's:**
  - admission: `admit_user`
  - roles: `grant_god`, `revoke_god`, `hand_over_org_admin`, `first_owner`, `recover_owner`, `start_owner_recovery`, `cancel_owner_recovery`
  - maintenance: `set_maintenance`, `maintenance_view`
  - export: `export_snapshot`, `record_export_run`
  - mirror: `record_mirror_parity`, `mirror_parity_last`
  - health: `ops_freshness`
  - shell hand-over: `shell_handover_issue`, `shell_handover_take`, `shell_handover_state`
  - devices: `revoke_device`
  - shared helpers: `replay`, `log_and_return`, `maintenance_guard`, `is_org_admin`, `is_admitted`, `is_current_god`
  - all six pure helpers.
- **Core work that the rule puts in `sdd`:**
  - `end_admission`: covered by REQ-MOD-02's Q2 sentence.
  - `import_project_archive` and `recovery_imports_view`: named as the core's.
  - `mirror_objects` (l.5958, reads `objects`) and `record_object_mirror`: covered only by the general "attachment parity" phrase (low 3).
  - `set_module_state`, through `publish_event`: not covered at all (M1).
- **Exempt list.** I took as core the five carve-outs above and treated policy helpers and trigger functions as roots. The `sdd` functions reachable from them are exactly `is_current_member`, `request_log_project` and `drop_provider_keys`. The list is right.
- **Spot checks:** 41 direct callers of `is_current_approver`, 114 `perform maintenance_guard()` calls, and 4 core tables among the 54 granted to `authenticated`. `shell_handovers` is not granted to `authenticated`, so the 4/50 split holds.

### 3. New findings

**Medium**

**M1. The transitive rule makes `publish_event`, and through it `set_module_state`, `sdd`'s. Only the exempt-list check leaves `publish_event`'s calls out.**
- **Where:** ADR-014:20 (the rule), plan:549, tasks:451 (T-MOD01-01). Against ADR-014:24 and plan:553 ("leaving out `publish_event`'s calls to record operations", which covers only the exempt-list check), REQ-MOD-05 (spec:669, "the switch itself"), and ADR-014:20 ("`core` … publishes `core.module_switched`").
- **Evidence:**
  - ADR-015:15: the digest is "computed by `publish_event` through the same function body". So `publish_event` runs `decision_record`, `revision_record` and `submission_record`, which read `decisions`, `package_revisions` and `submissions`.
  - Under "an operation reads or writes what it touches itself or through the functions it calls", `publish_event` is then `sdd`'s. So is `set_module_state` (ADR-014:22, "it calls `publish_event`").
  - `set_module_state` is granted to `service_role`, so it becomes a guarded `sdd` entry point. Switching `sdd` back on would be refused.
  - If `publish_event` is instead taken as the core's, it is a core function that reaches record operations. That is the case the exempt-list exclusion was written for. No text says which of the two it is.
- **Fix:** add to the rule at ADR-014:20, plan:549 and T-MOD01-01: "leaving out `publish_event`'s calls to record operations, as the exempt-list check does; `publish_event`, `set_module_state`, `module_guard`, `module_on`, `module_state_public`, `module_state_view` and `read_module_events` are the core's".

**M2. REQ-MOD-02 says restore reads SDD's records only to compare them. In fact restore writes every record.**
- **Where:**
  - spec:666 "(restore and the recovery import read them only to compare them; its writes on them are REQ-MOD-04's second exception …)"
  - manifest:77-78
  - the manifest §7 table row for round 9 M1 (manifest:392)
- **Contradicts:**
  - REQ-MOD-05 and AC-MOD-04 (the baseline's text): "a backup and a restore include the records of the modules that are off".
  - Row MOD-04 (plan:339): the restore "holds every `sdd` record".
- **Evidence:**
  - `app/installer/restore-export.mjs:154-157` inserts every exported table's rows into an empty target.
  - REQ-MOD-04's second exception (spec:668) covers only the mirror status and log and the journal appends. As written, a restore's writes fall under neither exception.
  - Only `import_project_archive` "reads … only to compare them" (it writes `recovery_imports` and `recovery_claims` only). ADR-014:20 and plan:549 state that correctly.
- **Fix:** at spec:666 write "(the recovery import reads them only to compare them; a restore loads them into an empty installation, REQ-MOD-05; the bookkeeping's writes on them are REQ-MOD-04's second exception …)". Make the same change at manifest:77-78 and :392.

**Low**
1. **ADR-014:20 says the three connector functions "write `devices` themselves". Only `connector_renew` does.** `connector_result` (l.3506) and `connector_fail` (l.3410) only `select … from devices`. The only device updates in that range are l.3390 (`connector_claim`) and l.3482 (`connector_renew`). The assignment does not change. **Fix:** "which read or write `devices` themselves".
2. **ADR-014:20 cites `app/src/domain/health.ts:62`.** That file does not exist at c5f2c1a94. The read is at `app/src/ops/health.ts:62` (`client().from("projects")`). The wrong path has been there since candidate 4 (a8d12349e). **Fix:** change it to `app/src/ops/health.ts:62`.
3. **`cron/mirror`'s functions are not named as the core's, while the recovery import's are.**
   - Plan:553 and ADR-014:24 name `import_project_archive` and `recovery_imports_view` as the core's.
   - `mirror_objects` (l.5958, reads `objects`) and `record_object_mirror` (l.7452, writes `objects` and `object_mirror_log`) are `sdd`'s by the rule. They are the core's only through REQ-MOD-02's general "attachment parity" phrase.
   - ADR-014:20 and plan:549 justify `cron/mirror` only by "writes `mirror_parity_runs`". `mirror_objects` is named nowhere in the package.
   - If either function got the guard, `cron/mirror` would be refused while `sdd` is off, and row MOD-03 would fail.
   - **Fix:** at plan:553 and ADR-014:24 write "`import_project_archive`, `recovery_imports_view`, `mirror_objects` and `record_object_mirror` are the core's (the operator's work, REQ-MOD-02)".

**High:** none found.

### 4. Open items: is each stated the same way everywhere?
- **`<agent-account>`:** consistent at constitution C-37, manifest §3 (l.144), Q1, §6 step 1 and §8.
- **Round 1 L4:** stated in one place only (manifest:262).
- **Q2:** marked in REQ-MOD-02, REQ-MOD-04, row MOD-04, T-MOD01-03 and §4 Q2. REQ-MOD-06 refers to "REQ-MOD-04's two exceptions" and takes the marks from there.
- **Q3:** marked in REQ-MOD-02, REQ-MOD-04, ADR-014 point 5, row MOD-03, plan:549 and §4 Q3.
- I found no inconsistency in any of them.

### 5. Hash table
- All six values in §8 of e48be4d99 match `git show e53c68641:<path> | shasum -a 256`: constitution `9cc841cc…aa80`, spec `8d7b7fab…980b`, plan `e3b4efd5…5e86`, ADR-014 `306496ed…591b`, ADR-015 `162a850c…a11c`, tasks `9c7841ee…e5b`.
- e48be4d99 changes only `sdd/plan/ops/revision-v0.26.md`. Both commits show `%G?` = U.
- `SHA256SUMS-round-9` (`4ab98dce…a35530`) matches the stored round 9 report.

**Counts:** high 0, medium 2, low 3. All four round 9 findings are fixed.

Files:
- /tmp/r10/pkg/sdd/plan/adr/ADR-014-module-declaration-and-switch.md
- /tmp/r10/pkg/sdd/plan/adr/ADR-015-module-publication.md
- /tmp/r10/pkg/sdd/plan/plan.md
- /tmp/r10/pkg/sdd/specs/sdd-first-gui/spec.md
- /tmp/r10/pkg/sdd/tasks/tasks.md
- /tmp/r10/manifest-head.md
- /tmp/r10/base/app/supabase/schema.snapshot.sql
- /tmp/r10/base/app/installer/restore-export.mjs
- /tmp/r10/base/app/src/ops/health.ts
- /tmp/r10/base/app/src/domain/mirror.ts
- assignment scripts: /tmp/r10/scripts/{cg.py,assign.py,reach.py}
