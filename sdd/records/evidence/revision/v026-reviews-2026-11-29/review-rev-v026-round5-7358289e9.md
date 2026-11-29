## Revision v0.26, review round 5 (package 35c9c212e, head 7358289e9, base c5f2c1a94)

This review was read-only. I ran `git fetch`, read the package with `git show 35c9c212e:<path>` and the code with `git show c5f2c1a94:<path>`, and changed no repository file. My only writes were scratch files under /tmp/r5: extracts, plus a call-graph script over `app/supabase/schema.snapshot.sql` (292 functions, 282 granted to `service_role`, 13 trigger functions, one policy helper `is_member_here`).

### 1. Round 4 findings
| R4 | Status | Evidence |
|---|---|---|
| H1 | Fixed as asked, but the fix opens new H1, M1 and M2 | ADR-014:24 adds set (c), the functions reachable from core functions and policy helpers. |
| H2 | Fixed | ADR-015:13 makes `seq` a `nextval` default. ADR-014:20 adds `MIGRATION_SEEDED` `module_registry: 3`. `restore-export.mjs` is in the files of T-MOD01-01 and -04, and row MOD-04 restores an export that holds events. The delete at restore-export.mjs:153 and every insert run after `set local session_replication_role = replica` (l.149), so the registry triggers do not fire. `dependencyOrder` loads `module_registry` before `module_states`. `export_snapshot` is `SECURITY DEFINER`, so it reads the registry, which has no `service_role` privilege. What remains is new L1. |
| M1 | Fixed | REQ-KITOFF-01 (spec:677), plan:571, T-KITOFF01-01 and row MOD-07 refuse the key while a workflow stamp is older, and in vendored mode. The old `sdd-gate.yml` still runs `status.py --check` from the pinned kit, so the refusal reaches the pull request that sets the key. What remains is new L2 and L3. |
| L1 to L5 | Fixed | ADR-014:20, ADR-015:14, plan:340 and :571, spec:684, tasks:466-468. One stale copy is new L4. |

### 2. New findings

**High**

**H1. Set (c) makes the record operations exempt, while ADR-015 requires them to call the guard.**
- **Where:** ADR-014:24, plan:553 and tasks:453 against ADR-015:14-15 and tasks:454.
- **Evidence:**
  - `publish_event` is the core's (REQ-MOD-07: "the core appends").
  - It computes the digest "over the record operation's output … computed by `publish_event` through the same function body" (ADR-015:15). So it calls `decision_record`, `revision_record` and `submission_record`, which are `sdd`'s and granted to `service_role` (tasks:454).
  - Those functions are therefore reachable from a core function, so they fall in set (c). The schema test "fails when any function in it … calls `module_guard`" (ADR-014:24).
  - ADR-015:15 says each record operation "for `sdd`'s kinds, calls `module_guard('sdd')`".
- **Result:** if the call is static (a `CASE` on the kind), the test cannot pass as written. If the implementer follows the test, the record operations are not refused while `sdd` is off, which breaks AC-MOD-03 ("every operation of it, reads included"). A dynamic call (`execute` with the name from the registry) leaves no edge in the graph, so the "computed from function bodies" set no longer matches what runs.
- **This answers your question:** yes. Exempting what core functions reach lets an `sdd` entry point escape the guard, and the test then forbids the guard there.
- **Fix:** in ADR-014 point 4, plan §22 and T-MOD01-03, the graph leaves out `publish_event`'s calls to record operations. Record operations are entry points with the guard; `publish_event` calls one only inside that module's act. Row MOD-03 checks that `decision_record` is refused while `sdd` is off.

**Medium**

**M1. `is_current_approver` is named in set (c), but the call graph does not reach it.**
- **Where:** ADR-014:24, plan:553, tasks:453, manifest:78 and :265.
- **Evidence:**
  - None of these reach `is_current_approver`: `is_member_here` (only `is_current_member`), admission, roles, pairing, `import_project_archive`, `recovery_imports_view`, `export_snapshot`, maintenance, mirror or owner recovery.
  - Only `export_project_archive` and `bootstrap_load` reach it. `export_project_archive` is `sdd`'s (REQ-EXP-05, spec:217).
  - `bootstrap_load` is granted to `service_role` (snapshot l.2902), so the declaration must assign it. The package does not assign it.
  - The computed set therefore requires a guard in `is_current_approver`, while the text says it carries none. It cannot go on list (d), because `app/src/ui/load.ts:71` spells it out.
  - If `bootstrap_load` were assigned to the core, set (c) would also take 14 `sdd` helpers: `team_case`, `readiness_blockers`, `revision_criteria`, `submission_blockers`, `review_findings_of`, `unresolved_blocking_findings` and others.
- **Fix:**
  - Assign `bootstrap_load` to `sdd` (it writes SDD records; REQ-MOD-02).
  - Remove `is_current_approver` from the named set. With a guard it is harmless: no core function calls it, and `viewerRoles` runs only on `sdd` pages.

**M2. Nothing limits set (c), so a later core caller silently removes a guard.**
- **Where:** ADR-014:24 and :30 ("added later without its guard fails the coverage or schema test", R-54); plan:553.
- **Evidence:** set (c) grows with every core function that calls an `sdd` function. The test then requires that function to have no guard. Only list (d) is checked against `app/src`; set (c) has no such check. Today the reached `sdd` functions are the named three plus H1's record operations, and none of `bootstrap_load`'s closure is called from `app/src`. So nothing leaks now, but the R-54 claim does not hold.
- **Fix:** keep the reachability computation only as a check on a declared exempt list. The schema test fails when an `sdd` function reachable from a core function or policy helper is not on that list, so every addition is a reviewed change.

**M3. Plan and tasks also exempt what trigger functions reach; ADR-014 does not.**
- **Where:**
  - plan:553 and tasks:453: "reachable … from one of those [trigger functions, policy helpers] or from a core function".
  - ADR-014:24 (c) and manifest:78: "from a policy helper or from a core function".
- **What is at stake:** `request_log_project` (snapshot l.7918) reads `projects`, `drafts` and other SDD tables, so it is `sdd`'s and granted to `service_role`. The trigger `request_log_set_project` calls it on every `request_log` insert, including the core acts' `log_and_return`.
  - Under the plan's rule it is exempt.
  - Under the ADR's rule it needs list (d). Otherwise it gets the guard, and admission fails while `sdd` is off.
  - The same applies to `task_scope_ok`, `trim_commit` and `printable_ascii` (`run_manifests_shape` trigger) and `try_uuid`.
- **Fix:** add the trigger functions as roots in ADR-014 point 4 (c) and manifest:78.

**Low**
1. **ADR-015:13, plan:555, tasks:454, plan:339.** The DDL `default nextval('module_events_seq_seq')` does not make the sequence owned. `export_snapshot` exports only owned sequences (`deptype in ('a','i')`, snapshot l.4615). Without `OWNED BY`, a restore leaves the sequence at 1, so the next publish collides on the primary key. The restore's sequence check misses this, because both sides leave the sequence out. **Fix:** write `create sequence … owned by module_events.seq`, as migrations 0049 and 0032 do. Row MOD-04 publishes one event after the restore.
2. **plan:571, tasks:466, spec:419.** This repository matches the plan's definition of vendored mode (`sdd/tools` and no `sdd/kit.py`), and a non-boolean value is a configuration error. AC-85 requires the C-37 message "with any value". **Fix:** the kit-source check runs before the boolean validation and the vendored-mode refusal.
3. **plan:571, tasks:466.** The refusal applies when "a stamp names an older release". A workflow with no stamp (written before 0.2.0, `sdd_config.py:463`) is not covered. **Fix:** "a missing or older stamp".
4. **manifest:109.** It still says "taken as the act's last statement". **Fix:** "the last statement before its `log_and_return`".
5. **ADR-015:13-14, tasks:454.** `publish_event` is granted to `service_role`, so a direct call writes an event that no act made. This contradicts "an event exists exactly when its act committed". **Fix:** grant it to no role (the acts are `SECURITY DEFINER`), and make the schema or coverage test fail if `app/src` names it.

### 3. Hash table
- All six values in §8 of 7358289e9 match `git show 35c9c212e:<path> | shasum -a 256`: constitution `9cc841cc…aa80`, spec `74225e17…b8d7`, plan `eed3f5e2…716c`, ADR-014 `85ceea59…6a2f`, ADR-015 `5837c6d0…70e4`, tasks `1522a63a…6dd0`.
- 7358289e9 changes only the manifest.
- Its parent is 35c9c212e, and 35c9c212e's parent is 86758066b.
- `SHA256SUMS-round-4` matches the stored report (`c1211e2a…ad8f`).
- Candidate 4's tasks hash matches a8d12349e (`c63e515d…bfe3`).
- All three commits are signed (`%G?` = U).

**Counts:** high 1, medium 3, low 5. Of round 4's findings all 8 are fixed; H1's fix brings new H1, M1 and M2. The `<agent-account>` placeholder and round 1's L4 stay open, as intended. Nothing in the constitution text is affected.

Files read: `/tmp/r5/pkg/{ADR-014.md,ADR-015.md,plan.md,spec.md,tasks.md,constitution.md,manifest.md}` (from 35c9c212e and 7358289e9); `/tmp/r5/base/{schema.sql,restore-export.mjs}` (c5f2c1a94). I also read these at c5f2c1a94: `sdd/tools/sdd_config.py`, `sdd/tools/sdd_init.py`, `sdd/tools/templates/{sdd-gate.yml,review-evidence-installed.yml}`, `app/src/ui/load.ts`, `app/tests/api/export_freshness.test.ts`, `app/supabase/migrations/0049_latest_row_order.sql`, `docs/guide/kit.md`, `docs/product/baseline-v0.6.md` (D-047, D-064). Call-graph scripts: `/tmp/r5/scripts/cg.py`, `/tmp/r5/scripts/reach.py`.
