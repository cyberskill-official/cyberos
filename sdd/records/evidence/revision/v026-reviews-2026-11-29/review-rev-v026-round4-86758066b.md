## Revision v0.26, review round 4 (package a8d12349e, head 86758066b, base c5f2c1a94)

This review was read-only. I changed no files and did not switch branches. I read the package with `git show a8d12349e:<path>` and the code with `git show c5f2c1a94:<path>`. The only files I wrote were scratch files in /tmp: the schema snapshot extract and a call-graph script.

### 1. Round 3 findings: for each one I tried to show it is still open
| R3 | Status | Evidence |
|---|---|---|
| M1 | Partly fixed | The rule is now SQL-side. But it exempts only functions *named* in a policy expression, and it forbids putting on the helper list any name the app spells out. That puts the guard in `is_current_member`. See new H1. |
| M2 | Fixed | ADR-014:20, plan.md:549 and tasks.md:451 now catch any `.from("<t>")` and any embedded `t(`, whatever the variable. Every read at c5f2c1a94 matches the pattern. `storage.from(bucket)` takes a variable, not a literal, so it gives no false hit. |
| M3 | Fixed | ADR-015:15 sets `SET "TimeZone" TO 'UTC'` and uses `canonical_sha256`. `canonical_sha256` is IMMUTABLE `p::text` (snapshot l.3018). Row MOD-05 reads from a session in another time zone. |
| M4 | Fixed | The text now passes `p_advance => true` with no recipient or outcome. It matches `record_notice_reach` (snapshot l.7430-7448): the check `(p_outcome is null) <> (p_recipient is null)` passes and `last_count` becomes the current count. |
| L1 | Fixed | The owner is exempt. What remains is new L1. |
| L2 | Fixed | VOLATILE and ROW SHARE. A STABLE function can call it: `export_snapshot` is STABLE and already calls `maintenance_guard`, which runs `LOCK TABLE`. |
| L3 | Fixed | ADR-014:26 states what happens to a request without a session. |
| L4 | Fixed | ADR-014:21 gives `module_states` the `forbid_change` and `forbid_truncate` triggers. |
| L5 | Fixed | The baseline pass is in T-MOD01-03, and row MOD-03 has the case. |

### 2. New findings

**High**

**H1. The entry-point rule puts `module_guard` in `is_current_member`, which breaks policy reads and admission while `sdd` is off.**
- **Where:** ADR-014:24, plan.md:553, tasks.md:453.
- **Why the rule forces the guard:**
  - `is_member_here`, the helper used in 48 policies, is `select is_current_member(p_project, auth.uid())` (snapshot l.5706-5715).
  - `is_current_member` (l.5690) reads `memberships`, so under REQ-MOD-02 it is `sdd`'s. It is granted to `service_role`, does not return `trigger`, and no policy names it.
  - It is spelled out in `app/src/ui/load.ts:23` (`db.rpc("is_current_member", …)`), so it cannot go on the helper list. The test fails on any listed name that appears in `app/src`.
  - So the rule makes it an entry point that calls `module_guard('sdd')`.
- **Consequences:**
  - While `sdd` is off, every session read of the 48 tables raises `ERR_MODULE_OFF` inside the policy. Row MOD-03 expects those reads to return no row.
  - While `sdd` is on, every row a policy checks takes a `LOCK TABLE`.
  - `end_admission` (core, admission) calls `is_current_member` for an approver (l.4203). Admission must always work (REQ-MOD-05), but it fails while `sdd` is off.
- **The same gap with shared helpers:**
  - `replay` is spelled out in `app/src/domain/projections.ts:20`, so it cannot be on the helper list either.
  - `replay` and `log_and_return` are called by `admit_user`, `first_owner`, `create_pairing_code`, `grant_god`, `hand_over_org_admin` and `import_project_archive`.
  - The text gives no rule for assigning them. If they are assigned to `sdd`, sign-in, admission and the recovery import fail while `sdd` is off.
- **Gap in the test:** the schema test checks only that a policy helper's *own body* has no guard (plan.md:553), not what it calls.
- **Fix:** exempt every function reachable, in the schema's call graph, from a policy helper or from a core function. The schema test computes that set and fails when any function in it calls `module_guard`. Name `is_current_member`, `is_current_approver`, `replay` and `log_and_return` as exempt helpers the app may also call.

**H2. A backup taken after v0.26 cannot be restored.**
- **Where:** ADR-014:20, ADR-015:13, plan.md:549, plan.md:555, tasks.md:451, tasks.md:454.
- **Evidence:**
  - `export_snapshot` exports every public table and identity sequence (`deptype in ('a','i')`). So `module_registry`, `module_states` and `module_events` all go into the export.
  - `app/installer/restore-export.mjs:38` has `MIGRATION_SEEDED = { org_policy: 1 }`. At lines 134-137 it refuses with "the target is not empty" any table that holds more rows than that.
  - The new migration seeds `module_registry`, so every restore refuses.
  - `module_events.seq` is `generated always as identity`. The plain `insert … (seq, …)` at line 156, with no `OVERRIDING SYSTEM VALUE`, fails with "cannot insert a non-DEFAULT value". No table in the snapshot uses an identity column; all of them use a `nextval` default.
  - No task names `restore-export.mjs` in its files.
  - This breaks REQ-MOD-05 and AC-MOD-04 ("a backup and a restore include the records").
- **Fix:**
  - Give `seq` a sequence default (`bigint DEFAULT nextval(...)`, as `proofs.seq` has), or have the restore insert with `OVERRIDING SYSTEM VALUE`.
  - Add `module_registry` with its seeded row count to `MIGRATION_SEEDED`.
  - Add `app/installer/restore-export.mjs` to the files of T-MOD01-01 and T-MOD01-04.
  - Make the test of row MOD-04 restore an export that holds events.

**Medium**

**M1. The kit-off logic lives in workflow files that a kit update never rewrites.**
- **Where:** plan.md:569-573, tasks.md:467, spec.md:679-680.
- **Evidence:**
  - Plan §23 puts the off step in `sdd-gate.yml`, `review-evidence-installed.yml` and `kit-update.yml`. It says the templates "reach projects only through a kit release".
  - But an update changes only `sdd/sdd.toml` and `sdd/kit.py`. The workflows keep the release they were written from, and "no command updates them" (`docs/guide/kit.md:218`, `:252`; `kit-update.yml` refuses any other path).
  - So an existing project that updates and sets `off = true` gets no off behaviour, which contradicts REQ-KITOFF-01 ("one key … turns the kit off").
  - The opposite mix also fails. Hand-merged new workflows over a base whose `sdd/kit.py` has no `state` command fail on that step.
  - In vendored mode (`sdd/tools`, no `sdd/kit.py`; `sdd_init.py:309`), the step has no installer to run.
- **Fix:** state that the key takes effect only with workflows stamped from the release that adds it. `kit.py state` (or `status.py --check`) refuses `off = true` while any kit workflow's stamp is older, and in vendored mode. T-KITOFF01-03 says this in kit.md §6.

**Low**
1. **The owner exemption also exempts every `SECURITY DEFINER` function.**
   - **Where:** ADR-014:20, plan.md:549, plan.md:340.
   - **Evidence:**
     - The functions are owned by the migration role. Inside them `current_user` is the table owner, so the registry triggers never fire for them. The triggers add nothing beyond the revoked privileges.
     - Row MOD-05 tests only direct writes by `service_role`. Nothing checks AC-MOD-05's "no request grants that permission".
     - A synthetic module that was switched on leaves a `module_states` row that references it. That row cannot be deleted, so the synthetic registry row cannot be removed either. The ADR's "tests … remove synthetic rows" needs the existing pattern `disable trigger user` / `session_replication_role = replica`.
   - **Fix:** the schema test fails on any function body that writes `module_registry`. Say how tests clean up.
2. **"As the act's last statement" (ADR-015:14, plan.md:555).** The acts end with `return log_and_return(...)`, which writes `request_log` (gate1_approve; snapshot l.5014 area). **Fix:** "the last statement before its `log_and_return`".
3. **Row MOD-05 (plan.md:340).** "also by the owner of the table's privileges" is garbled. **Fix:** "also by the table's owner".
4. **The workflow-file protection while off (spec.md:681, spec.md:684, plan.md:571).** On `pull_request` GitHub runs the PR's own copy of the workflow. The template header says only the code-owner ruleset closes this. AC-MOD-07's fixture test cannot show it. **Fix:** REQ-KITOFF-06 and T-KITOFF01-03 state that this protection depends on the ruleset (kit.md §7).
5. **Push events (plan.md:571).** `kit.py state --base <ref>` "on the base branch", but `sdd-gate.yml` also runs on push, where there is no base. REQ-KITOFF-04 requires the first push after the kit is on again to check in full. **Fix:** "on push, the pushed commit".

None of the findings is against the constitution text. The C-02, C-06, C-18 and C-37 restatements agree with spec §24 and §25.

### 3. Hash table
- All six SHA-256 values in §8 of 86758066b match `git show a8d12349e:<path> | shasum -a 256`: constitution `9cc841cc…aa80`, spec `d0de1b36…110e`, plan `70e4d4ce…ca1b`, ADR-014 `cb22efed…97da`, ADR-015 `79048353…b35e`, tasks `c63e515d…fe3`.
- 86758066b changes only the manifest.
- a8d12349e's parent is bb66ce8e0.
- `SHA256SUMS-round-3` matches the stored report (`523c6e28…9ec0`).
- All three commits are signed (`%G?` = U).

**Counts:** high 2, medium 1, low 5. Of round 3's findings, 8 are fixed and M1 is partly fixed; what remains of M1 is counted as H1. The `<agent-account>` placeholder and round 1's L4 stay open, as intended.

Files read:
- Package at a8d12349e: `sdd/plan/adr/ADR-014-module-declaration-and-switch.md`, `sdd/plan/adr/ADR-015-module-publication.md`, `sdd/plan/plan.md` (§6 rows 85 and MOD-01 to MOD-07, §22, §23), `sdd/specs/sdd-first-gui/spec.md` (§15, §24, §25), `sdd/tasks/tasks.md` (§32, §33), `sdd/constitution.md`, `sdd/plan/ops/revision-v0.26.md`, `sdd/records/evidence/revision/v026-reviews-2026-11-29/review-rev-v026-round3-bb66ce8e0.md`.
- Code at c5f2c1a94: `app/supabase/schema.snapshot.sql`, `app/installer/restore-export.mjs`, `app/src/middleware.ts`, `app/src/ui/load.ts`, `app/src/domain/projections.ts`, `app/vercel.json`, `sdd/tools/templates/{sdd-gate.yml,review-evidence-installed.yml,kit-update.yml}`, `sdd/tools/sdd_init.py`, `sdd/tools/sdd_config.py`, `docs/guide/kit.md`.
