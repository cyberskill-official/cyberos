## Revision v0.26, review round 9 (package 110e98403, head fbe697dd3, base c5f2c1a94)

The review was read-only. I fetched and read files through `git show` and `git archive` into /tmp/r9. I changed no repository file and switched no branch. Package line numbers are at 110e98403, schema line numbers at c5f2c1a94. For call-graph and table-touch queries I reused /tmp/r7/cg.json. The snapshot it was built from is byte-identical to c5f2c1a94's.

### 1. Round 8 findings: I tried to show each is still open. All six are fixed.
- **M1:** fixed. REQ-MOD-02 (spec:666) now has "(P, Stephen to confirm at Gate 1) Ending an admission is the core's".
- **M2:** fixed. §4 Q3 has options A and B, and REQ-MOD-04's second exception is marked "Stephen to confirm at Gate 1".
- **M3:** fixed. The core's tables are listed in ADR-014:20 (with "Every other table is SDD's"), plan:549 and manifest:73-76. The two recovery-import phrases now name `request_log_set_project` and `end_admission` (ADR-014:24, plan:553).
- **L1:** fixed. "a restore" is gone from ADR-014:24.
- **L2:** fixed. Plan:553 now reads "the exempt functions are declared to their module but carry no guard".
- **L3:** fixed. The operator-work sentence in REQ-MOD-02 is marked (P).

### 2. New findings

**High**

**H1. Shell sign-in becomes an `sdd` operation and is refused while `sdd` is off. This contradicts REQ-MOD-05.**
- **Where:** ADR-014:12, ADR-014:20 ("Every other table is SDD's"), plan:549, manifest:73-76. Against spec:669 (REQ-MOD-05: "Sign-in … always stays") and spec:673 (REQ-MOD-09: what the shells show is the installation's GUI).
- **Evidence:**
  - `shell_handovers` (snapshot l.1838) is not in the core list, so it falls to `sdd`.
  - `shell_handover_issue` (l.9226) and `shell_handover_take` (l.9255) are granted to `service_role` and touch only `shell_handovers` and `users`. Under REQ-MOD-02 they become `sdd` entry points and so call `module_guard('sdd')`.
  - `app/src/app/auth/shell/exchange/route.ts` calls `takeHandover`. Any error other than maintenance goes to `refuse("failed")`, so with `sdd` off no shell can sign in, S included.
  - ADR-014:12 gives `devices` to the core as "the shells' pairing". That is wrong: `devices` holds workstations paired for the AI connector (REQ-AI-08; `app/src/app/devices/page.tsx` header; `pair_device` and `create_pairing_code` work on `pairing_codes`). The shells' sign-in uses `shell_handovers`.
- **Fix:**
  - Add `shell_handovers` to the core's tables in ADR-014:20, plan:549 and manifest:73.
  - At ADR-014:12, change "the shells' pairing" to "the workstations' devices, which `end_admission` revokes".
  - Add to row MOD-04: "a shell's sign-in hand-over works while `sdd` is off".

**Medium**

**M1. REQ-MOD-02 assigns the recovery import to `sdd`, but plan:553 and row MOD-03 make it the core's. This is the same gap as round 8 M1, here for the recovery import.**
- **Where:** spec:666, against plan:553 ("`import_project_archive` and `recovery_imports_view` are the core's"), plan:338 (row MOD-03: "the recovery import works while `sdd` is off") and manifest:76 and :85.
- **Evidence:**
  - REQ-MOD-02 assigns an operation to the module whose records it "reads or writes". Its carve-outs are only the operator's work "(backup, attachment parity, health and integrity checks)" and ending an admission.
  - `import_project_archive` (l.5271) writes only `recovery_imports` and `recovery_claims`. It also reads eight SDD tables: `projects`, `exports`, `package_revisions`, `decisions`, `reviews`, `independent_reviews`, `draft_versions` and `objects` (lines 27, 68, 125-137 and 178 of its body).
  - `recovery_imports_view` (l.7768) reads `projects`.
  - Read literally, REQ-MOD-02 makes both `sdd` entry points, so they would be guarded and row MOD-03 would fail.
  - Plan:549 says "`import_project_archive` writes only the two recovery tables". That answers for writes, not for reads.
- **Fix:**
  - In REQ-MOD-02's (P) sentence, write "(backup, restore and the recovery import, attachment parity, health and integrity checks)". REQ-MOD-05 already lists "restore".
  - At plan:549, add "it reads SDD's records only to compare them".

**Low**
1. **Q3's mark is not carried to the texts that apply it, while Q2's is.**
   - Q2 is marked "Stephen to confirm at Gate 1" in the spec, plan row MOD-04 (plan:339), T-MOD01-03 (tasks:453) and the manifest.
   - Q3's second exception is marked only at spec:668 and in manifest §4. ADR-014:27 (point 5), plan:338 (row MOD-03) and plan:549 state it unmarked.
   - REQ-MOD-02's "even where it reads or writes" (spec:666) and plan:549 also depend on Q3 (under option B the jobs do not write), but Q3 does not say so. Q2, by contrast, names its REQ-MOD-02 consequence.
   - Separately, plan:339 and tasks:453 still say "REQ-MOD-04's exception", although there are now two.
   - **Fix:**
     - Add ", Stephen to confirm at Gate 1" at ADR-014:27, plan:338 and plan:549.
     - Add to Q3: "Under (B), REQ-MOD-02's 'or writes' and plan §22 change with it."
     - Write "first exception" at plan:339 and tasks:453.
2. **Whether an operation's module counts the tables its callees touch is stated only for functions that touch no table.**
   - With `devices` the core's, `connector_result` (l.3506), `connector_fail` (l.3410) and `connector_renew` (l.3469) write only `devices` themselves. They write `inference_jobs`, `drafts` and `allowance_reservations` through `store_job_result`, `fail_held_job` and `job_renew`. `trace_label_names` reads only `users` itself.
   - A direct reading makes the three connector functions the core's. `connector_claim`, which writes `inference_jobs` itself, would stay `sdd`'s.
   - The schema test then flags `store_job_result` as reachable from a core function. That leaves a guess between putting it on the exempt list, which would store results while `sdd` is off, and moving the connector functions to `sdd`.
   - **Fix:** in REQ-MOD-02 or ADR-014 point 1, write "an operation reads or writes what it touches itself or through the functions it calls".

### 3. Core tables against the schema snapshot
- The snapshot has 82 tables. The core list names 12 of them. The other 70 are `sdd`'s under ADR-014:20, and none is missing.
- **Misassigned:** `shell_handovers` (H1).
- **Checked and found sound:**
  - Of the 54 tables granted `SELECT` to `authenticated`, the core list holds exactly four: `users`, `org_admins`, `god_holders` and `devices`. `org_policy`, the AI allowance cap, is the fifth non-obvious one and is `sdd`'s, so the 4/50 split in ADR-014:12 and manifest:193 holds.
  - `end_admission`'s writes outside Q2's four acts (`users`, `god_holders`, `devices`, `installation_decisions`, `request_log`) are all core tables, so Q2's list is complete.
  - `pairing_codes`, `pairing_failures` and `device_attestations` as `sdd`'s are consistent with the connector being SDD's AI.
  - `journal`, `objects` and `object_mirror_log` as `sdd`'s match Q3.
  - `export_files` is written only by `export_archive_response` and `keep_archive_files`, not by `cron/export`.

### 4. Open items: are they stated the same way everywhere?
- **`<agent-account>`:** stated consistently at constitution:65 (C-37), manifest §4 Q1, §6 step 1 and §8. Q1(a) and §6 step 1 say it is filled "before the last review round". It is still a placeholder at round 9, which is known.
- **Round 1 L4:** stated in one place only (manifest:258).
- **Q2:** consistent across the spec, plan row MOD-04, tasks and manifest; only "exception" versus "first exception" differs (low 1).
- **Q3:** not marked the same way everywhere (low 1).

### 5. Hash table
- All six values in §8 of fbe697dd3 match `git show 110e98403:<path> | shasum -a 256`:
  - constitution `9cc841cc…aa80`
  - spec `d52bb764…ade1`
  - plan `a9171f95…2843`
  - ADR-014 `d944b1f3…8f0a`
  - ADR-015 `162a850c…a11c`
  - tasks `f9da2486…c884`
- fbe697dd3 changes only `sdd/plan/ops/revision-v0.26.md`. All three commits fbe697dd3, 110e98403 and 7bb949e72 are signed (`%G?` = U).
- `SHA256SUMS-round-8` (`9ea763f6…eed6`) matches the stored round 8 report.

**Counts:** high 1, medium 1, low 2. All six of round 8's findings are fixed.

Files: /tmp/r9/pkg/sdd/{plan/adr/ADR-014-module-declaration-and-switch.md, plan/plan.md, specs/sdd-first-gui/spec.md, tasks/tasks.md, plan/ops/revision-v0.26.md}, /tmp/r9/manifest-head.md, /tmp/r9/base/app/supabase/schema.snapshot.sql, /tmp/r9/base/app/src/app/auth/shell/exchange/route.ts, /tmp/r9/base/app/src/app/devices/page.tsx
