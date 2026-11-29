## Revision v0.26, review round 11 (package bdaa5bc7d, head 0d0487a44, base c5f2c1a94)

The review was read-only. I extracted files with `git archive` and `git show` into /tmp/r11 and changed nothing in the repository. Package line numbers below are at bdaa5bc7d; schema line numbers are at c5f2c1a94. I rebuilt the call graph with my own scripts, not round 10's: 292 functions, 82 tables, 283 `service_role` grant lines (282 names), 13 trigger functions, one policy helper (`is_member_here`), and two functions named in CHECK constraints.

### 1. Round 10 findings: I tried to show each is still open. All five are fixed.
- **M1 fixed.** The `publish_event` exclusion and the seven named core functions are now in the rule at ADR-014:20, plan:549 and T-MOD01-01 (tasks:451), and manifest §3:79-82 says the same.
- **M2 fixed.** spec:666 now says "the recovery import reads them only to compare them; a restore loads them into an empty installation". The manifest is corrected at :77-78 and :395, and the row at :407 matches. No text still says restore only compares.
- **L1 fixed.** The text now reads "read or write `devices` themselves" (ADR-014:20). That matches the code: only `connector_renew` writes `devices`.
- **L2 fixed.** ADR-014:20 now cites `app/src/ops/health.ts:62`. That line does read `projects` at c5f2c1a94, and no package file still names `domain/health`.
- **L3 fixed.** ADR-014:24 and plan:553 now name `mirror_objects` and `record_object_mirror` as the core's, with the correct line numbers (l.5958, l.7452, l.7468-7469).

### 2. Recomputing the assignment under the rule as now written
- **Result:** 73 functions are the core's and 219 are `sdd`'s. The 12 functions that transitivity moves are the same 12 round 10 listed, all to `sdd`. The new functions follow the rule: `module_switch_record` and `org_core_view` come out the core's, and `decision_record`, `revision_record`, `submission_record` and `org_projects_view` come out `sdd`'s.
- **Core work that stays the core's:** admission, roles, maintenance, owner recovery, export, mirror parity, health, the shell hand-over, `revoke_device`, `replay`, `log_and_return` and the guards.
- **Core work the rule puts in `sdd`, and what covers it:**
  - `end_admission`: REQ-MOD-02's Q2 sentence.
  - `import_project_archive`, `recovery_imports_view`, `mirror_objects` and `record_object_mirror`: named as the core's.
  - `export_snapshot`: not named anywhere. See low 4.
- **Exempt list.** I took the five carve-outs as core, and used every core function, the policy helper and all 13 trigger functions as roots. The `sdd` functions reachable from them, at any depth, are exactly these three:
  - `is_current_member`, reached from `end_admission` and `is_member_here`
  - `drop_provider_keys`, reached from `end_admission`
  - `request_log_project`, reached from `request_log_set_project`

  The list is exact.
- **Spot checks:**
  - 41 direct callers of `is_current_approver`, none of them core.
  - 114 calls of `perform maintenance_guard()`. In every `sdd` function that calls it, it is the first statement, so "right after `maintenance_guard`" also keeps REQ-MOD-04's "before every other check".
  - 54 tables granted to `authenticated`, of which 4 are the core's.
  - 108 `sdd` entry points are STABLE. A VOLATILE locking guard called from a STABLE function already works today: `export_snapshot` calls `maintenance_guard`.
  - The application calls no exempt name except `is_current_member` (`load.ts:23`).

### 3. New findings

**High:** none found.

**Medium:** none found.

**Low**
1. **The schema test checks more in ADR-014 than in the plan and the task.**
   - **Where:** ADR-014:24 against plan:553, plan:338 (row MOD-03) and tasks:453 (T-MOD01-03).
   - **Evidence:**
     - ADR-014:24: the test "also fails when a function on the list or in (a) or (b) calls `module_guard`", where (a) is the trigger functions and (b) the policy helpers.
     - Plan:553, row MOD-03 and T-MOD01-03 check only that no exempt function calls the guard.
     - A guard put into `request_log_set_project` or `is_member_here` would pass the test as the task writes it. A guard in `request_log_set_project` would refuse every core act's `request_log` insert while `sdd` is off.
   - **Fix:** at plan:553, row MOD-03 and T-MOD01-03, write "an exempt function, a trigger function or a policy helper calls `module_guard`".
2. **Spec §16 names one analyst rule; REQ-MOD-04 carries two more that depart from the governing text.**
   - **Where:** spec:515 says "One rule of REQ-MOD-03 is the analyst's and not the baseline's".
   - **Evidence:**
     - spec:668 marks the second exception "the analyst's reading of D-047".
     - Manifest §4 Q3 (:177-178) says AC-MOD-03, "the baseline's text, which governs", says no record of an off module is changed.
     - The Q2 exception departs from the same text.
     - §16 mentions neither exception nor its "Stephen to confirm at Gate 1" status.
   - **Fix:** add to spec:515: "REQ-MOD-04's two exceptions (an ended admission; the operator's bookkeeping), and REQ-MOD-02's matching sentences, are the analyst's, Stephen to confirm at Gate 1 (REV-SDD-026 §4 Q2, Q3)".
3. **Q2 is not carried everywhere it applies, and §4 Q2 does not say what changes under (B) or (C).**
   - **Where:** ADR-014:24 and plan:553.
   - **Evidence:**
     - Both rest the exempt entry `drop_provider_keys` on Q2 (A) with no mark. They also call `end_admission` "the core's own work".
     - Plan:563 says "nothing deleted" for R-40, yet under Q2 (A) `drop_provider_keys` deletes `provider_keys` while `sdd` is off.
     - Q3 does say what changes under its (B) (manifest :187-188). Q2 (manifest :162-175) only says what holds under (A).
     - Under (B), `end_admission` becomes a guarded `sdd` entry point and `drop_provider_keys` leaves the exempt list.
   - **Fix:**
     - Add "(Q2 (A), Stephen to confirm at Gate 1)" after `end_admission` at ADR-014:24 and plan:553.
     - At plan:563, write "nothing deleted except as REQ-MOD-04's first exception says".
     - Add to §4 Q2: "Under (B) or (C), `end_admission` is `sdd`'s guarded entry point, `drop_provider_keys` leaves the exempt list, and REQ-MOD-02's sentence, ADR-014 point 4, plan §22, row MOD-04 and T-MOD01-03 change with it."
4. **`export_snapshot` is backup work, but it is named the core's nowhere.**
   - **Where:** the named carve-outs at ADR-014:24 and plan:553.
   - **Evidence:**
     - `export_snapshot` (l.4563) reads every table of `public` through dynamic SQL (l.4605, `execute format(...)`; ADR-010:15). Under "reads … itself" it is `sdd`'s. A static parse makes it the core's only because it cannot see those reads.
     - It is called by `cron/export` (`domain/export.ts:160`), by the installer's backup (`backup.mjs:79`), and by the restore's check before commit (`restore-export.mjs:170`).
     - If it carried the guard, the restore of a backup taken while `sdd` is off would always fail, because the restored `module_states` says off. This is the same gap as round 10's low 3.
   - **Fix:** at ADR-014:24 and plan:553, name `export_snapshot` with the four functions already named, as the operator's backup work (REQ-MOD-02).

### 4. Open items: is each stated the same way everywhere?
- **`<agent-account>`:** consistent at constitution C-37 (l.65), manifest :144-147, Q1 (:153), §6 step 1 (:228) and §8 (:449).
- **Round 1 L4:** consistent at manifest :239 and :265 and plan:557.
- **Q2:** the same wording at spec:666 and :668, plan:339, tasks:453 and §4 Q2. It is missing at ADR-014:24, plan:553 and spec §16 (lows 2 and 3).
- **Q3:** the same wording at spec:666 and :668, ADR-014:27, plan:338, plan:549 and §4 Q3. It is missing in spec §16 (low 2).

### 5. Hash table
- All six values in §8 of 0d0487a44 (manifest :419-424) match `git show bdaa5bc7d:<path> | shasum -a 256`:
  - constitution `9cc841cc…aa80`
  - spec `5d870b5f…2c54`
  - plan `5d065770…603d`
  - ADR-014 `935b4b69…66d6`
  - ADR-015 `162a850c…a11c`
  - tasks `39b8f618…01c0`
- 0d0487a44 changes only `sdd/plan/ops/revision-v0.26.md`.
- Outside the six subject files, bdaa5bc7d changes only the review evidence.
- Candidate 10's tasks hash `9c7841ee…4e5b` matches e53c68641.
- `SHA256SUMS-round-10` (`1fa89f76…9bdd`) matches the stored round 10 report.
- Both commits show `%G?` = U: signed, with a key not known locally.

**Counts:** high 0, medium 0, low 4. All five round 10 findings are fixed.

Files:
- /tmp/r11/pkg/sdd/plan/adr/ADR-014-module-declaration-and-switch.md
- /tmp/r11/pkg/sdd/plan/plan.md
- /tmp/r11/pkg/sdd/specs/sdd-first-gui/spec.md
- /tmp/r11/pkg/sdd/tasks/tasks.md
- /tmp/r11/manifest-head.md
- /tmp/r11/base/app/supabase/schema.snapshot.sql
- /tmp/r11/base/app/installer/restore-export.mjs
- assignment scripts: /tmp/r11/scripts/{cg.py,assign.py,vol.py,order.py}
