---
id: PLAN-MAIN-PUSH-001
kind: plan (dated annex, not approved subject)
date: 2026-10-16
status: draft for Stephen's per-push authorization under DEC-066; nothing in it has been run against main or staging
derives_from: DEC-066, DEC-079, DEC-120, DEC-122; PRG-294, PRG-378, PRG-474, PRG-514 (earlier main pushes); PRG-794, PRG-855, PRG-892 (staging guards); staging checks PRG-804, PRG-813, PRG-823, PRG-859, PRG-893
owner: Stephen Cheng (authorization, push); Claude (plan, guard, checks)
---

# Plan: migrations 0036 to 0082 to the main Supabase project

Main (project `prkbpllelbuiuqntyelk`, pre-pilot under DEC-066) is at schema 0035 (PRG-514). Staging is at 0082 (PRG-892). This plan proposes how the 47 files 0036 to 0082 reach main: what Stephen authorizes, the read-only checks before, the guard, the push, the checks after and what is recorded. It was prepared read-only on 2026-10-16 at impl/first-wave `ca3d4038`; no file under `app/supabase/` has changed since staging received 0081 and 0082 at `43c60c18`.

## 1. What the authorization covers

DEC-066 requires Stephen's per-push authorization naming the files, after they pass staging, with each file's SHA-256, the schema version and the configuration digest recorded. Proposed wording for Stephen to answer in a session on his Mac (DEC-079):

> Push the 47 migrations 0036_replay_scope.sql to 0082_acknowledge_runs_owner_versions.sql, with the SHA-256 values of plan PLAN-MAIN-PUSH-001 section 2, to the main project prkbpllelbuiuqntyelk, under the guard of section 5, after the read-only checks of section 4 come back go and a data dump of main is taken (section 4.3). This includes creating the private storage bucket `evidence` on main (0051, DEC-120) and the one-time backfills of 0040, 0049, 0058, 0059 and 0070.

The authorization covers only those files and that project; any change to a file, a no-go result, or a stop part-way ends it.

## 2. The files

Configuration digest (SHA-256 of `app/supabase/config.toml`, the definition in use since PRG-294): `5812a40a9e5bcc025a51eca101ad8a6ccd025d28aeb6cb6b55dc6357d14702ca`, unchanged since PRG-514. Pinned CA `app/supabase/prod-ca-2021.crt`: `700723581420dd1ac98fd7e9ac529f0ef210eadcaf87fc868a3ad7d114c2f3b7`.

| File | Bytes | SHA-256 |
|---|---|---|
| `0036_replay_scope.sql` | 4713 | `4579ec7ee3632d14a08479d990a0d91f824b37ab3db4469cda61f49163465e85` |
| `0037_gate_membership_first.sql` | 2588 | `3c2210e5d9be1137fd49cb46d091a3b13f0b973b770ccf5c469863a162498633` |
| `0038_gate1_attribution_not_overridable.sql` | 2571 | `22868349ccb28fe9b10317887b312e3020d9741d8fd4ee3ce636671475d502b8` |
| `0039_gate1_chain_immutable.sql` | 3883 | `199f5648de06466c36877263ea59cefff75afe7c569191964263f19b48ccf5ea` |
| `0040_membership_one_current.sql` | 2391 | `b5bb0936c613880d5feeaf3dd9cfeff3284f9944de503c21eb6efc54dcfd24ba` |
| `0041_remove_member_project_lock.sql` | 2106 | `1fafe795cda09786465c1316bff1071f77cfaf5a715b2610add658df2109f672` |
| `0042_gate_lock_order.sql` | 5820 | `7e85ba873780d867aa07261afd8ac30dbf9fba66a8373477b5d02ae9e5aac214` |
| `0043_apply_proposal_row_lock.sql` | 1957 | `d979b4beab14aff0cffc04f03a527ed5472b9c0c08c423737117dc8feaf25140` |
| `0044_inference_request_conversation_lock.sql` | 2348 | `7f58087a58236f1f16d4a536626668cc66509e2def06680c72551bd141a0d302` |
| `0045_evidence_reviewer_both_ways.sql` | 2863 | `2e2c62d17956e7f635993547b9a54bad88a6f5b11ef17e7e455b1fc5b1de73a2` |
| `0046_org_reads_need_admission.sql` | 1391 | `d998a0d9544069447f60b8da71a8e45029313dce660ff06bc56be51ba0d74842` |
| `0047_member_check_self_only.sql` | 2786 | `2287332b94aef057874a125a229f43eaac17ce4dba4e8c2d4d52a768ab7ea246` |
| `0048_pairing_attempt_limit.sql` | 4224 | `b46df8bfa277a1a8af7139610953d331263100dd6168b5667c524bb423ffacfe` |
| `0049_latest_row_order.sql` | 5739 | `1d8a6d8c86709f5593a8cda3ab49273a29c03ccd76efd0931c5133795b76270c` |
| `0050_trace_deliveries.sql` | 8963 | `9cc1567d8a26d6e0c61dd3200177598f9b52b9427855a097172998766cdb7ff1` |
| `0051_attachment_stage_bind.sql` | 13131 | `ce36cd8660f791be16afa7643dd2bf2ff2c36495b9e0f66c0c390502c6837b63` |
| `0052_bind_record_fields.sql` | 2377 | `878768c15a608688ff456d4061d488f793c7e7aaa5314d0f22a3975990157922` |
| `0053_gate2_attachment_recheck.sql` | 2852 | `29b789fe937566bed2061b43c7d8543436a329b0036d5e0e1a1ec4bcd3d3c247` |
| `0054_admin_views.sql` | 4071 | `9e5eec0fb64737c64ff5b2c3e2402c014853856b4f460a3e50b32a96a40bc265` |
| `0055_attachment_integration.sql` | 1736 | `5a7bbee57c60cd3bffca9649472893400e9b0f06d268dde6f524b7ee8caca8b4` |
| `0056_history_immutable.sql` | 5496 | `164e14257134a46dce6a3fe5f4832d4d7a41ab1a31474a0cfffccd7877805736` |
| `0057_revision_out_of_date.sql` | 3323 | `4d7e2110c41656578f862d971fdda60c9b6637bb3fe985301416e07e772dcd13` |
| `0058_reservation_settlement.sql` | 5374 | `1369c1471c4205ccffc64cd1b70adc496db8235b0d94e1a57fc5e2e95955ba3c` |
| `0059_export_log_pointer.sql` | 8422 | `6c2c2a0959c4a0095679ea02e8c00ea3d91671e08eb3eb28482769247e3e3940` |
| `0060_maintenance_flag.sql` | 9866 | `ecd51b81aa10d0550ef9035131807eb5c1bbe91492eadf61aa87eae40255716d` |
| `0061_maintenance_disclosure.sql` | 2977 | `9692f3fd4001f019fb82c9b1307b4a11adf51e7f86ee5f07434ebdb807b55c6b` |
| `0062_storage_no_client_read.sql` | 1328 | `4265b9b2deb2bad59d324c6658e778eda92c0dcefe41b9df9a1a3f5d8fb60b25` |
| `0063_settlement_bounded.sql` | 2766 | `ca2a18bd2c70f51c2934e7f3e9b32e695d6a28740d413f07792c419110addd0c` |
| `0064_immutable_no_truncate.sql` | 2584 | `5d60301c45a5353eec0dbc3fa5868fbf199580e3adfcf6577c9362cb82241d92` |
| `0065_pairing_lock_per_prefix.sql` | 7615 | `6cf105653c4f5843dc07cda0fedc69b966a924f4bfa939dbc48aeede89e43ae7` |
| `0066_member_change_lock_order.sql` | 3421 | `f3847581b5db6693052272cf913ff02a2119c0eb1fac556efd8eb96bc4622280` |
| `0067_member_check_before_lock.sql` | 3663 | `1c50ffa49ef1cb38bdc27728315a130d67952720028efca09c87ff7b93725282` |
| `0068_maintenance_reads_and_switch.sql` | 2721 | `c5cb611944e98e636d7f890598018c624e8cba42b7e31315c389eccd38864cbe` |
| `0069_attachment_no_html.sql` | 1583 | `da6940645caab376d86182d5427e1e1fffe73c1465b5b94fea499c03ff6a2333` |
| `0070_latest_row_order_rest.sql` | 3244 | `c5483a45cdb698d1e23a5448efabcf7aa9e07c3aca9277b60234469893497b98` |
| `0071_settle_at_estimate.sql` | 1335 | `035b49680f48fc981b32f0721abd8fec7d8a3482d8e96d8aad11b4a99303d5e6` |
| `0072_pairing_no_global_lock.sql` | 4153 | `1534dc08f7091511fdfa7149754d8af64ced4348f2b6deb96ecd8c598775beb5` |
| `0073_attestations_no_truncate.sql` | 1292 | `bfc4658aeaaaf960624ef12ec2054b27cb6145e691976aea074a95ac562102e7` |
| `0074_attestations_history_guard.sql` | 1862 | `87a2869932977a4e9e1ec23991600027054e0cb4ffc8c2b1f6ecc0498ec7d58f` |
| `0075_acceptance_scope.sql` | 3704 | `25c32a9f04ee6922155ad031aae78045c222484317fb9e4e9c56065d64e97f1c` |
| `0076_scope_never_overridden.sql` | 15838 | `04706a32c53f22eb10a386ca8eb665002a182051ece9e1366e653971932bef86` |
| `0077_scope_runs_declared.sql` | 12839 | `ff47577062e059bf02b07b23cfea47b679f8109a75db0edf95f2cd18927c03b2` |
| `0078_trace_counts_gate_runs.sql` | 18610 | `e575e89135b6df86ec65c132d41bb4a6c16ca305a4c511875fc49b80b9bb87c8` |
| `0079_delivery_names_runs.sql` | 46770 | `4f842f3d55b23e2938c0c3c70b14ab570fff5a13626d5a8b2e4fba5938474441` |
| `0080_submission_runs_no_truncate.sql` | 818 | `7e4ed045a7c2395783450612ad3895e3628725ee0e758106a56f4171a5649635` |
| `0081_scope_binding_lows.sql` | 37278 | `5ecf4c5aedceb63148ab22e3b2f1ad1562f7c16956d283385840ecf749e658ad` |
| `0082_acknowledge_runs_owner_versions.sql` | 38674 | `4ebc7777ba370ce13a9c4f451c86a42ee0a3f47f7b4e0b770abe0ab4ffbf7bfd` |

## 3. Staging evidence

| Batch on staging | Applied | Passing remote suite after it |
|---|---|---|
| 0036 to 0074 | PRG-794 (b963c924) | PRG-802, PRG-803, PRG-804: 95/95 files, 697 passed, 1 skipped (PRG-795 failed on a test defect, fixed) |
| 0075 | PRG-810 | none of its own (PRG-811 failed on a test pattern); covered by later runs at 0076 and above |
| 0076 | PRG-812 | PRG-813 rerun: 100/100 files, 717 passed |
| 0077 | PRG-821 | none of its own (run stopped); covered by PRG-823 |
| 0078 | PRG-822 | PRG-823: 100/100 files, 720 passed |
| 0079, 0080 | PRG-855 (0079's own run failed; 0080 is its fix) | PRG-859: 100/100 files, 729 passed |
| 0081, 0082 | PRG-892 | PRG-893: 101/101 files, 746 passed, 1 skipped |

Every file has passed the full remote suite at a later schema on staging; 0075, 0077 and 0079 have no passing run of their own. Staging tables are truncated by every test run, so the backfills below ran there on almost no data, and the DEC-139/140 data pre-check of PRG-892 found 0 rows. That is the main difference between staging and main, and it is what section 4 checks.

## 4. Before the push

### 4.1 Risks on main's existing rows (from a read of all 47 files)

No migration in the range adds a CHECK, foreign key or unique constraint to an existing table, sets NOT NULL on an existing column or changes a column type, so existing rows are not validated. The risks are:

- Text-match rewrites: about 25 files rewrite functions by matching their exact current definition, and 0060 rewrites every service-role writer. They fail, and stop the push at that file, if any public function on main differs from what 0001 to 0035 produce.
- One-time data rewrites: 0040 closes duplicate open memberships, then adds a unique index; 0049 and 0070 backfill `seq` columns; 0058 settles reservations of completed jobs with its own rule, which settles a paid job at its reported cost (the bound of 0063 and DEC-128's settle-at-estimate in 0071 come later); 0059 trims stored export responses in request_log; 0065 drops pairing_failures and refuses 8-character codes; 0069 removes text/html from the bucket's types.
- Storage: 0051 creates the private bucket `evidence` and a storage policy; 0055, 0062 and 0069 leave a private bucket with no client policy. This is DEC-120's intent for main, which is why the authorization names it.
- Immutability: from 0039, 0056, 0064, 0073 and 0074 the existing test rows (decisions, reviews, contributions, memberships, request_log, attestations and others) can no longer be updated, deleted or truncated, manual fixes included.
- The app used against main (run locally on Stephen's Mac, DEC-084) must be at impl/first-wave or later after the push: 0048 and 0065 change pair_device's answers, 0079 and 0082 change submit_delivery's and gate2_accept's arguments. Open pairing codes must be reissued.

### 4.2 Read-only checks on main (go / no-go)

Run in a READ ONLY transaction over the guarded connection, by the agent with Stephen's go-ahead (DEC-066: anything on main needs its own authorization; these reads are part of the authorization asked in section 1). Each result is recorded.

1. Applied versions: `select version from supabase_migrations.schema_migrations order by version;` Go: exactly 0001 to 0035.
2. Function fingerprints (protects every text-match rewrite and 0060): `select p.oid::regprocedure::text, md5(pg_get_functiondef(p.oid)) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.prokind = 'f' order by 1;` run on main and on a fresh local database with 0001 to 0035 applied. Go: identical lists.
3. 0060's rewrite set: the query that selects service-role writers in public that are not plpgsql or already call maintenance_guard (as 0060:103-135 selects them). Go: zero rows.
4. 0047's policy rewrite: `select schemaname, tablename, policyname, qual, with_check from pg_policies where qual ~ 'is_current_member' or with_check ~ 'is_current_member';` Go: every qual is `is_current_member(<column>, auth.uid())` and every with_check is null.
5. 0040: `select project_id, user_id, count(*) from memberships where effective_to is null group by 1, 2 having count(*) > 1;` Go: no rows, or only known test duplicates.
6. 0049 and 0070: triggers on authorizations, proofs, adapter_migrations and projections are only adapter_migrations_immutable and projections_immutable; no existing `seq` column on those tables. Go: as stated.
7. 0058: completed jobs holding a 'reserved' reservation, with the profile's paid flag and the reported cost. No-go if any paid job reports a cost other than its reserved amount; under DEC-021 (cap USD 0, local profiles) none is expected.
8. 0059: the count of request_log rows of the two export operations that still hold manifest, files or history. Informational (rows to be trimmed).
9. 0051 and 0069: `select id, public, file_size_limit, allowed_mime_types from storage.buckets where id = 'evidence';` and the storage policies. Informational (an existing bucket is forced private).
10. 0065: open pairing codes. Informational (they must be reissued).
11. 0081 and 0082 (DEC-139, DEC-140; the PRG-892 pre-check): run manifests whose output commit is not printable ASCII or not trimmed, run manifests whose task scope is not an object of string tasks, and submissions whose output reference is not printable ASCII or not trimmed. Informational: such rows stay readable, and the second kind becomes an unreadable-scope Gate 2 blocker.
12. Open deliveries without a Gate 2 decision (they need the new acceptance form after 0079 and 0082), and the attestation count before 0074 freezes them. Informational.

### 4.3 A dump of main before the push

PITR is off (DEC-027) and the daily backup's restore into a new project is unverified (runbook). Before the push, the agent takes a dump of main's schema and data (`supabase db dump --db-url`, or `pg_dump` with the pinned CA if the CLI needs Docker) to a git-ignored local file over the guarded connection, records its SHA-256 and size, and keeps it until the post-push checks pass. It holds labelled test data only (DEC-043, DEC-084), never committed.

## 5. The guard

As PRG-514 (main) with the additions of PRG-794, PRG-855 and PRG-892 (staging), written in the scratchpad, its SHA-256 recorded in the push row. It refuses before any connection unless:

- HEAD is the named commit and `app/` has nothing uncommitted or untracked;
- each of the 47 files has its SHA-256 from section 2, 0082 is the latest file, and config.toml and the CA have their digests;
- STAGING_DATABASE_URL and DATABASE_URL are unset, and PRODUCTION_DATABASE_URL, the only line read from app/.env.local, names user `postgres.prkbpllelbuiuqntyelk` on `aws-0-ap-southeast-1.pooler.supabase.com:5432` with no parameters (not port 6543, not the staging user);
- the connection uses sslmode=verify-full with the pinned CA.

In push mode it reruns `supabase db push --dry-run` and refuses unless the list is exactly the 47 files, in order. The refusal path is tested offline first (each condition broken once, exit 3), as in PRG-892.

## 6. The push and the checks after

1. Migration list (read-only): 0001 to 0035 local = remote, 0036 to 0082 local only.
2. Dry run under the guard: exactly the 47 files.
3. `supabase db push --yes` under the guard, one run. Each file is expected to run in its own transaction (to be confirmed for the installed CLI version before the push), so a failure stops at that file and leaves the earlier ones applied: then stop, record exactly how far it got, and decide the next step with Stephen; nothing is retried blind.
4. After: migration list local = remote (82); `node scripts/readonly-checks.mjs` against PRODUCTION_DATABASE_URL (RLS on every table, only the intended functions executable by clients, table count, labelled row count, compared with PRG-514's 57 tables and 56 labelled rows); the bucket row; the schema snapshot of main compared with `app/supabase/schema.snapshot.sql`'s hash at the tested commit; HEAD and hashes unchanged.
5. The local app against main: sign in, open a project, load a delivery (smoke only, no writes beyond labelled test data).

## 7. What is recorded

One progress row for the checks of section 4 (each result), one for the dump (SHA-256, size, kept where), one for the push (guard SHA-256, the 47 file SHA-256 values by reference to this annex, CLI version, timestamps, output lines), and one for the post-push checks, with schema version 0082, the snapshot hash and the configuration digest `5812a40a...`; the generated status line "Main Supabase project schema" then reads 0082 (the row carries `main-schema:0082_acknowledge_runs_owner_versions` for sdd_docs.py). environment.md's schema row follows.

## 8. Choices for Stephen before the authorization

- One push of all 47 files (recommended: one guard, one dry run, the order staging used; a failure stops at a file and is diagnosed), or several pushes in batches (more checkpoints, but `supabase db push` applies every pending file, so batches need a trimmed copy of the migrations folder, a method not used before).
- When: any time Stephen is at the Mac for about an hour; main holds test data only, so no users are affected.
