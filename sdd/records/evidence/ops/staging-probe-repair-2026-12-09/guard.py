#!/usr/bin/env python3
"""Session guard: staging only, exact reviewed subject; scratch, not product code."""
from hashlib import sha256
from pathlib import Path
from urllib.parse import quote, unquote, urlencode, urlsplit
import json
import os
import re
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[5]
# EXPECTED_HEAD is the PR #679 merge on impl/first-wave (SDD-AGT-01, revision v0.27.4).
# Staging holds 0001 to 0167 since the guarded push of 2026-12-09 02:44 +07 (../staging-0146-0167-2026-12-09/).
# The suite run after the push changed the staging schema and committed the change.
# The beforeAll of tests/api/god_acts.test.ts renamed god_operations() to god_operations_declared().
# It then created a wrapper god_operations() that adds the operation 'probe', and the function god_probe(uuid, uuid, uuid).
# Authorization (DEC-066): Stephen's word of 2026-12-09 10:39 +07 is "repair staging only, through the guard, in one
# transaction". The repair drops the wrapper, renames god_operations_declared back to god_operations and drops god_probe.
# Then it reads back the grants and the 0168 anchor. Nothing else may be written.
# The probe entries in god_record stay, because god_record is append-only. This guard does not write god_record.
# This guard has no push, dry-run or suite mode: no migration and no test run is authorized now.
EXPECTED_HEAD = 'a0cfaec1fb191792272fac6ac3b88d071997db12'
EXPECTED_TREE = '5e61acdabfc20be8697dad20ad99cc8b7c56ab23'
EXPECTED_BRANCH = 'impl/staging-0163-0167-2026-12-09-run'   # a worktree branch at that merge, no commit of its own while the guard runs
STAGING_REF = 'aizqfuyuyghzzwgyiffm'
HOST = 'aws-0-ap-southeast-1.pooler.supabase.com'
# the reviewed migrations and their SHA-256 at that merge, in order (two lists, so the secret scan reads no file name as a key)
NAMES = [
    '0146_god_record.sql',
    '0147_service_identities.sql',
    '0148_god_acts.sql',
    '0149_god_record_read.sql',
    '0150_god_set_aside.sql',
    '0151_god_core_guards.sql',
    '0152_attestation_paired_devices.sql',
    '0153_cloud_sweep_lapsed_sends.sql',
    '0154_job_and_decision_order_lows.sql',
    '0155_independent_review_own_upload.sql',
    '0156_god_sdd_guards.sql',
    '0157_god_change_delete.sql',
    '0158_god_state_gaps.sql',
    '0159_god_audit_fixes.sql',
    '0160_god_answerable_rule.sql',
    '0161_god_retired_not_directable.sql',
    '0162_god_audit_lows.sql',
    '0163_paired_credentials.sql',
    '0164_admission_end_credentials.sql',
    '0165_agent_accounts.sql',
    '0166_approval_inbox.sql',
    '0167_v0274_approval_inbox.sql',
]
PINS = [
    '7952bd75e87d40b63bea36fe14fe5ec9b5965c4211d2efa67f4e5ab97b5cc7d8',
    'afc87af4f268d15350ef008fa3b9e35090ea7499ebcb904a8291958b2041e9c6',
    '1b115059a7b82b7cae2ac01e878fd7ccf1e374894f853e362fe1732ed6ec68c4',
    '1a354686c655ac05bb9326fee1e9b5e4fa435085495e32f53c04e6884535e87f',
    'e0999770f7da559b49105c084bd953d366ffdbd392cc6bec6070dcbd2f3aae05',
    'd67cbd98d63ab77422f1831e266c326950642ad1d61e12319a2031767521f191',
    '0fbccc4a536a64671a2a7dfa4188e33570cd6fa020d2b00c158eb5c4c54f7c13',
    '181674e0a3b32fda593e6d994b3fd03100caf494abbad2693de755c0e9a26109',
    'f5c510e3462ce30f7c28457058a5dbe5b4bd0d7c4b7e311ec82acadaee3b90d8',
    '0deeda22be97911c4a21c9a684a103ce6be7020bf06eeca2fa7889e3c0288ca0',
    '1461fd394ef76ce15de594f516a6c4ecea2c55374093b88ac01fe00ed5cfe51d',
    '0d139ba86c52c04de7ebf68e2975c869b6c11fd8b800ed505e13e02acfb14eb8',
    '13e0a88c4bb89c7d3f88bf16ef65224e14c6bc0e40fb647a7a98718f45c19fc3',
    '1ab71b09f2a30a5b6ac89ffe16d8131ed01731c852cc54e3a79d0c95b0c97efb',
    'd966f361c5f5d91f20686ab3b55596b42a88cdbdc9d82862ee01f2d358d0e653',
    'eed135182ad85a08aaaefa4a18af18a8ea3c1dc19cd0061db85cf65b1da7fce5',
    'f84280bd8451efdbdc3900e18599b215bac749ea87834b14db34771b692d5095',
    '5b17496d15044f2852b55b2f3e16f497138bdfe6cea97098f2ae4f099bab1830',
    'f6c9191dfbffd4a6d625d5f086cb2b4d1e249a2593722617cc6d8e5301f9bc1b',
    '4e8b5fb4b8e4902a48df376c913494425b303c2b3f227118489c5be2b8defe46',
    '29705b1496bcce6c23a5e2dbafa4fcc72fa599e2d8cf4574074cf99a5c97b094',
    '0a19a01c23be02ffde728b1b2220bb0e61d2106eb56d61ed107f9ab5eb8dd48f',
]
FILES = dict(zip(NAMES, PINS))
BEFORE = 145   # the local check of validate: 0146 to 0167 are the last 22 files
AFTER = 167    # staging must hold 0001 to 0167, local = remote, nothing pending
# The worktree has no env file of its own. The guard reads the env file of the main checkout and never sources it.
# Only the key of each line is read. Only the STAGING_DATABASE_URL value is kept. No line is printed.
ENV_FILE = Path('/Users/stephencheng/Projects/CyberSkill/cyberos/app/.env.local')
ENV_KEY = 'STAGING_DATABASE_URL'
CA_SHA = '700723581420dd1ac98fd7e9ac529f0ef210eadcaf87fc868a3ad7d114c2f3b7'
CONFIG_SHA = '5812a40a9e5bcc025a51eca101ad8a6ccd025d28aeb6cb6b55dc6357d14702ca'
# The Supabase CLI 2.119.0 of the earlier guards is no longer on this machine.
# The guard calls the installed binary 3.5.0 by its full path and pins it by hash. Nothing is downloaded.
# In 3.5.0, --db-url is deprecated but accepted. Its help says "use --remote=<db-url>".
# --agent no and --output-format text keep the text table that listed() reads.
# Without them, agent detection can change the output to JSON.
CLI = Path('/opt/homebrew/Cellar/supabase/3.5.0/bin/supabase')
CLI_VERSION = '3.5.0'
CLI_SHA = '124d96159873a5f64d060cee3bb0bce054af513e0ef568a37fe717b1a6ec7232'
CLI_FLAGS = ['--agent', 'no', '--output-format', 'text']
MODES = {'validate', 'list', 'readonly', 'probe-read', 'probe-repair'}
# The expected state, read offline from files at EXPECTED_HEAD and pinned by SHA-256 (validate checks them).
# The body (prosrc) of god_operations() that 0160 created and the migrations to 0167 left. Source: the god_operations
# block of app/supabase/schema.snapshot.sql. The same text is in 0160_god_answerable_rule.sql once.
DECLARED_BODY_SHA = 'b02d05cb185421f96e5cff3b97ff6b0eb1a1afa6b2d9654714b611ce90a5b5f1'
DECLARED_RESULT = ('TABLE(name text, fn text, subject_kind text, id_arg text, kind_arg text, change text, effect text, '
                   'undo text)')
# The bodies that tests/api/god_acts.test.ts gives the wrapper god_operations() and god_probe().
WRAPPER_BODY_SHA = '6b5a03e7dda572542dfe9023d79ba64fac91ecc3261c0f481ad86c0b4a51029c'
PROBE_BODY_SHA = '04a880f901200941226669471e12e41c989ce65c4f39009da8181f7ba762b374'
PROBE_ARGS = 'p_user uuid, p_actor uuid, p_request_id uuid'
# The anchor v_old4 of 0168_god_change_admission.sql (end_admission's undo note). 0168 is not at EXPECTED_HEAD.
# Source: 0168 at 0aaf41ccfaffbda4089fb416fd9cb0529fb74bbe (the PR #680 merge), file SHA-256
# 4591c29d91d3c28ea79886ad55535b5d15e5eb2c1015fb306c78091462ebf3cd. 0168 refuses unless the anchor is in
# pg_get_functiondef('god_operations()') exactly once. validate checks that the pinned body holds it exactly once.
V_OLD4 = ("'The record changes in place: the person is admitted again on the Organization screen; "
          "the GOD record keeps the fingerprint of what was there before.'")
V_OLD4_SHA = '52edb6f11d04a0f78aa094957bc8f4bb2da32808921372593e63699d8d4deb83'
# The triggers that the migrations enable ALWAYS (0146 lines 93 and 94, 0148 line 262, 0149 line 98). validate checks
# this list against every enable or disable statement of the migrations; all other triggers end enabled ('O').
TRIGGERS_ALWAYS = ['god_acts.god_acts_guard', 'god_record.god_record_no_change', 'god_record.god_record_no_truncate']
# The entry hash as the migrations define it: god_entry_sha256(r) = canonical_sha256(god_entry_canonical(r)), and
# canonical_sha256(p) = encode(sha256(convert_to(p::text, 'UTF8')), 'hex'). The pinned bodies of the snapshot:
CANONICAL_BODY_SHA = '3af088e0cb2670e5f9f9b9d8b12f053763c52a0160d74703b929da5686ab036b'
CANONICAL_HEAD_SHA = 'b8a8f9555f0f7c0196d8fccad5adf9ab167154cf9de122c24e8dd11fcafa0ec3'
ENTRY_SHA_BODY = '\n  select canonical_sha256(god_entry_canonical(r))\n'
CANONICAL_SHA_BODY = "\n  select encode(sha256(convert_to(p::text, 'UTF8')), 'hex');\n"
# Stephen allowed two environment differences at 11:10 +07. Probe-read with guard 922a844e read them on staging
# (probe-read-2.txt). Supabase's default privileges give service_role more table privileges than the snapshot shows.
# For each table: the exact GRANT line of the snapshot and the exact GRANT line of staging. The table block must have the
# same lines in the same order, except this one line at the same position. Any other difference stays a difference.
GRANT_PAIRS = [
    ('allowance_reservations',
     'GRANT DELETE, INSERT, SELECT, UPDATE ON TABLE public.allowance_reservations TO service_role;',
     'GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.allowance_reservations TO service_role;'),
    ('answers',
     'GRANT DELETE, INSERT, SELECT, UPDATE ON TABLE public.answers TO service_role;',
     'GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.answers TO service_role;'),
    ('approver_assignments',
     'GRANT DELETE, INSERT, SELECT, UPDATE ON TABLE public.approver_assignments TO service_role;',
     'GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, UPDATE ON TABLE public.approver_assignments TO service_role;'),
    ('assumptions',
     'GRANT DELETE, INSERT, SELECT, UPDATE ON TABLE public.assumptions TO service_role;',
     'GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.assumptions TO service_role;'),
    ('authorizations',
     'GRANT DELETE, INSERT, SELECT, UPDATE ON TABLE public.authorizations TO service_role;',
     'GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, UPDATE ON TABLE public.authorizations TO service_role;'),
    ('context_selections',
     'GRANT DELETE, INSERT, SELECT, UPDATE ON TABLE public.context_selections TO service_role;',
     'GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.context_selections TO service_role;'),
    ('contributions',
     'GRANT DELETE, INSERT, SELECT, UPDATE ON TABLE public.contributions TO service_role;',
     'GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, UPDATE ON TABLE public.contributions TO service_role;'),
    ('conversations',
     'GRANT DELETE, INSERT, SELECT, UPDATE ON TABLE public.conversations TO service_role;',
     'GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.conversations TO service_role;'),
    ('coverage_units',
     'GRANT DELETE, INSERT, SELECT, UPDATE ON TABLE public.coverage_units TO service_role;',
     'GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, UPDATE ON TABLE public.coverage_units TO service_role;'),
    ('decisions',
     'GRANT DELETE, INSERT, SELECT, UPDATE ON TABLE public.decisions TO service_role;',
     'GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, UPDATE ON TABLE public.decisions TO service_role;'),
    ('devices',
     'GRANT DELETE, INSERT, SELECT, UPDATE ON TABLE public.devices TO service_role;',
     'GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.devices TO service_role;'),
    ('draft_versions',
     'GRANT DELETE, INSERT, SELECT, UPDATE ON TABLE public.draft_versions TO service_role;',
     'GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, UPDATE ON TABLE public.draft_versions TO service_role;'),
    ('drafts',
     'GRANT DELETE, INSERT, SELECT, UPDATE ON TABLE public.drafts TO service_role;',
     'GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.drafts TO service_role;'),
    ('export_runs',
     'GRANT DELETE, INSERT, SELECT, UPDATE ON TABLE public.export_runs TO service_role;',
     'GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, UPDATE ON TABLE public.export_runs TO service_role;'),
    ('exports',
     'GRANT DELETE, INSERT, SELECT, UPDATE ON TABLE public.exports TO service_role;',
     'GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, UPDATE ON TABLE public.exports TO service_role;'),
    ('generation_contracts',
     'GRANT DELETE, INSERT, SELECT, UPDATE ON TABLE public.generation_contracts TO service_role;',
     'GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, UPDATE ON TABLE public.generation_contracts TO service_role;'),
    ('god_holders',
     'GRANT SELECT ON TABLE public.god_holders TO service_role;',
     'GRANT MAINTAIN, REFERENCES, SELECT, TRIGGER ON TABLE public.god_holders TO service_role;'),
    ('independent_reviews',
     'GRANT SELECT ON TABLE public.independent_reviews TO service_role;',
     'GRANT MAINTAIN, REFERENCES, SELECT, TRIGGER ON TABLE public.independent_reviews TO service_role;'),
    ('inference_jobs',
     'GRANT DELETE, INSERT, SELECT, UPDATE ON TABLE public.inference_jobs TO service_role;',
     'GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.inference_jobs TO service_role;'),
    ('lessons',
     'GRANT DELETE, INSERT, SELECT, UPDATE ON TABLE public.lessons TO service_role;',
     'GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.lessons TO service_role;'),
    ('maintenance_windows',
     'GRANT DELETE, INSERT, SELECT, UPDATE ON TABLE public.maintenance_windows TO service_role;',
     'GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, UPDATE ON TABLE public.maintenance_windows TO service_role;'),
    ('memberships',
     'GRANT DELETE, INSERT, SELECT, UPDATE ON TABLE public.memberships TO service_role;',
     'GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, UPDATE ON TABLE public.memberships TO service_role;'),
    ('mirror_parity_runs',
     'GRANT DELETE, INSERT, SELECT, UPDATE ON TABLE public.mirror_parity_runs TO service_role;',
     'GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, UPDATE ON TABLE public.mirror_parity_runs TO service_role;'),
    ('object_access_log',
     'GRANT DELETE, INSERT, SELECT, UPDATE ON TABLE public.object_access_log TO service_role;',
     'GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, UPDATE ON TABLE public.object_access_log TO service_role;'),
    ('object_bindings',
     'GRANT DELETE, INSERT, SELECT, UPDATE ON TABLE public.object_bindings TO service_role;',
     'GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, UPDATE ON TABLE public.object_bindings TO service_role;'),
    ('object_mirror_log',
     'GRANT DELETE, INSERT, SELECT, UPDATE ON TABLE public.object_mirror_log TO service_role;',
     'GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, UPDATE ON TABLE public.object_mirror_log TO service_role;'),
    ('object_uploads',
     'GRANT DELETE, INSERT, SELECT, UPDATE ON TABLE public.object_uploads TO service_role;',
     'GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.object_uploads TO service_role;'),
    ('objects',
     'GRANT DELETE, INSERT, SELECT, UPDATE ON TABLE public.objects TO service_role;',
     'GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, UPDATE ON TABLE public.objects TO service_role;'),
    ('org_admins',
     'GRANT DELETE, INSERT, SELECT, UPDATE ON TABLE public.org_admins TO service_role;',
     'GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, UPDATE ON TABLE public.org_admins TO service_role;'),
    ('org_policy',
     'GRANT DELETE, INSERT, SELECT, UPDATE ON TABLE public.org_policy TO service_role;',
     'GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.org_policy TO service_role;'),
    ('overrides',
     'GRANT DELETE, INSERT, SELECT, UPDATE ON TABLE public.overrides TO service_role;',
     'GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, UPDATE ON TABLE public.overrides TO service_role;'),
    ('package_revisions',
     'GRANT DELETE, INSERT, SELECT, UPDATE ON TABLE public.package_revisions TO service_role;',
     'GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, UPDATE ON TABLE public.package_revisions TO service_role;'),
    ('packages',
     'GRANT DELETE, INSERT, SELECT, UPDATE ON TABLE public.packages TO service_role;',
     'GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.packages TO service_role;'),
    ('pairing_codes',
     'GRANT DELETE, INSERT, SELECT, UPDATE ON TABLE public.pairing_codes TO service_role;',
     'GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.pairing_codes TO service_role;'),
    ('pairing_failures',
     'GRANT DELETE, INSERT, SELECT, UPDATE ON TABLE public.pairing_failures TO service_role;',
     'GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.pairing_failures TO service_role;'),
    ('profiles',
     'GRANT DELETE, INSERT, SELECT, UPDATE ON TABLE public.profiles TO service_role;',
     'GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.profiles TO service_role;'),
    ('progress_reports',
     'GRANT DELETE, INSERT, SELECT, UPDATE ON TABLE public.progress_reports TO service_role;',
     'GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, UPDATE ON TABLE public.progress_reports TO service_role;'),
    ('project_profiles',
     'GRANT DELETE, INSERT, SELECT, UPDATE ON TABLE public.project_profiles TO service_role;',
     'GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.project_profiles TO service_role;'),
    ('project_settings',
     'GRANT DELETE, INSERT, SELECT, UPDATE ON TABLE public.project_settings TO service_role;',
     'GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.project_settings TO service_role;'),
    ('projects',
     'GRANT DELETE, INSERT, SELECT, UPDATE ON TABLE public.projects TO service_role;',
     'GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.projects TO service_role;'),
    ('proofs',
     'GRANT DELETE, INSERT, SELECT, UPDATE ON TABLE public.proofs TO service_role;',
     'GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, UPDATE ON TABLE public.proofs TO service_role;'),
    ('proposals',
     'GRANT DELETE, INSERT, SELECT, UPDATE ON TABLE public.proposals TO service_role;',
     'GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.proposals TO service_role;'),
    ('provider_key_events',
     'GRANT SELECT ON TABLE public.provider_key_events TO service_role;',
     'GRANT MAINTAIN, REFERENCES, SELECT, TRIGGER ON TABLE public.provider_key_events TO service_role;'),
    ('questions',
     'GRANT DELETE, INSERT, SELECT, UPDATE ON TABLE public.questions TO service_role;',
     'GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.questions TO service_role;'),
    ('request_log',
     'GRANT DELETE, INSERT, SELECT, UPDATE ON TABLE public.request_log TO service_role;',
     'GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, UPDATE ON TABLE public.request_log TO service_role;'),
    ('review_finding_resolutions',
     'GRANT DELETE, INSERT, SELECT, UPDATE ON TABLE public.review_finding_resolutions TO service_role;',
     'GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, UPDATE ON TABLE public.review_finding_resolutions TO service_role;'),
    ('reviews',
     'GRANT DELETE, INSERT, SELECT, UPDATE ON TABLE public.reviews TO service_role;',
     'GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, UPDATE ON TABLE public.reviews TO service_role;'),
    ('run_manifests',
     'GRANT DELETE, INSERT, SELECT, UPDATE ON TABLE public.run_manifests TO service_role;',
     'GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, UPDATE ON TABLE public.run_manifests TO service_role;'),
    ('separation_settings',
     'GRANT SELECT ON TABLE public.separation_settings TO service_role;',
     'GRANT MAINTAIN, REFERENCES, SELECT, TRIGGER ON TABLE public.separation_settings TO service_role;'),
    ('submission_runs',
     'GRANT DELETE, INSERT, SELECT, UPDATE ON TABLE public.submission_runs TO service_role;',
     'GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, UPDATE ON TABLE public.submission_runs TO service_role;'),
    ('users',
     'GRANT DELETE, INSERT, SELECT, UPDATE ON TABLE public.users TO service_role;',
     'GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.users TO service_role;'),
]
# The Supabase platform function rls_auto_enable, only on staging. It is allowed only when the sha256 of its
# pg_get_functiondef and the sha256 of its rendered snapshot block (the definition and its GRANT lines) are these values.
# The values and the header facts are from probe-read with guard a7197907 (probe-read-3.txt). The facts are checked
# one by one too, so that a difference is named, not only seen as another hash.
RLS_AUTO_ENABLE_DEF_SHA = 'dd9ce3fd3905d621611cf0ea2e7591bada6d61f827445cfa2afe27e69b03f271'
RLS_AUTO_ENABLE_BLOCK_SHA = 'a278279793c09ca21bb772cfdd8b64f5c7367ccea965ece436a9242a0bbe640c'
RLS_AUTO_ENABLE_FACTS = {'args': '', 'owner': 'postgres', 'security_definer': True, 'language': 'plpgsql',
                         'volatility': 'v', 'config': ['search_path=pg_catalog'], 'result': 'event_trigger',
                         'acl': ['postgres=X/postgres', 'service_role=X/postgres']}
# The event triggers of staging (all schemas), exactly as probe-read with guard 6295a79b read them (probe-read-5.txt,
# lines 54 to 60), in the order of evtname. Both states require exactly this list. ensure_rls calls rls_auto_enable.
EVENT_TRIGGERS = [
    {'evtname': 'ensure_rls', 'evtevent': 'ddl_command_end', 'evtenabled': 'O', 'evttags': ['CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO'], 'fn': 'rls_auto_enable()'},
    {'evtname': 'issue_graphql_placeholder', 'evtevent': 'sql_drop', 'evtenabled': 'O', 'evttags': ['DROP EXTENSION'], 'fn': 'set_graphql_placeholder()'},
    {'evtname': 'issue_pg_cron_access', 'evtevent': 'ddl_command_end', 'evtenabled': 'O', 'evttags': ['CREATE EXTENSION'], 'fn': 'grant_pg_cron_access()'},
    {'evtname': 'issue_pg_graphql_access', 'evtevent': 'ddl_command_end', 'evtenabled': 'O', 'evttags': ['CREATE EXTENSION'], 'fn': 'grant_pg_graphql_access()'},
    {'evtname': 'issue_pg_net_access', 'evtevent': 'ddl_command_end', 'evtenabled': 'O', 'evttags': ['CREATE EXTENSION'], 'fn': 'grant_pg_net_access()'},
    {'evtname': 'pgrst_ddl_watch', 'evtevent': 'ddl_command_end', 'evtenabled': 'O', 'evttags': None, 'fn': 'pgrst_ddl_watch()'},
    {'evtname': 'pgrst_drop_watch', 'evtevent': 'sql_drop', 'evtenabled': 'O', 'evttags': None, 'fn': 'pgrst_drop_watch()'},
]
# The repair, word for word. It runs in one transaction with the checks of PROBE_SCRIPT before and after it.
REPAIR_SQL = [
    'drop function public.god_operations()',
    'alter function public.god_operations_declared() rename to god_operations',
    'drop function public.god_probe(uuid, uuid, uuid)',
]
# The read and the repair. Node, through scripts/pg-connect.mjs: TLS verify-full with the pinned CA.
# The password comes only from PGPASSWORD. The script prints hashes and catalog facts, never a function body.
# PROBE_MODE read: one READ ONLY transaction; exit 0 when the read is complete.
# PROBE_MODE expect-bad: as read, and exit 1 unless the state is the expected bad state.
# PROBE_MODE repair: in one transaction, check the bad state again, run REPAIR_SQL, and check the repaired state.
# It commits only when the repaired state holds. Otherwise it rolls back and exits 1.
# Then it reads back in a READ ONLY transaction.
# Both states need the same preconditions, read in the same transaction:
# - schema public, as the snapshot generator's own render() gives it from staging, equals schema.snapshot.sql in the
#   sections Types, Tables (columns, constraints, row-level security, policies, indexes, triggers, grants), Views,
#   Sequences and Functions (definitions and EXECUTE grants). Both states allow the two environment differences
#   (GRANT_PAIRS and rls_auto_enable). The bad state also allows the three known objects of the suite.
#   The Functions title counts exactly 3 names and 3 signatures more in the bad state, 1 and 1 in the repaired state.
#   The header, Extensions and Default privileges are printed, not compared: they hold the Supabase environment.
# - every trigger in schema public is enabled as the migrations set it: ALWAYS ('A') for TRIGGERS_ALWAYS, else 'O'.
# - god_record, recomputed without any function of schema public, has seq 1 to N, each entry hash and each link.
PROBE_SCRIPT = r'''
const { pathToFileURL } = await import('node:url');
const { createHash } = await import('node:crypto');
const { readFileSync, readdirSync } = await import('node:fs');
const X = JSON.parse(process.env.PROBE_EXPECT);
const mode = process.env.PROBE_MODE;
const sha = (t) => createHash('sha256').update(t, 'utf8').digest('hex');
const { connectClient } = await import(pathToFileURL(process.cwd() + '/scripts/pg-connect.mjs').href);
const c = connectClient(process.env.STAGING_DATABASE_URL);
const q = async (sql, params) => (await c.query(sql, params)).rows;
const LIMIT = 200;   // the most differences printed per list

// The snapshot generator's own render(), taken from scripts/schema-snapshot.mjs at EXPECTED_HEAD (pinned by the app tree).
// It renders schema public from the database it is given; here, staging, in the READ ONLY transaction.
const gen = readFileSync('scripts/schema-snapshot.mjs', 'utf8');
const genStart = gen.indexOf('async function render(db, files) {'), genEnd = gen.indexOf('\nexport const sha256');
if (genStart < 0 || genEnd < genStart) throw new Error('render() not found in scripts/schema-snapshot.mjs');
const genSrc = gen.match(/^const GRANTEE = .*$/m)[0] + '\n' + gen.match(/^const PRIVS = .*$/m)[0] + '\n' +
  gen.slice(genStart, genEnd) + '\nexport { render };\n';
const { render } = await import('data:text/javascript;base64,' + Buffer.from(genSrc).toString('base64'));
const SNAPSHOT = readFileSync('supabase/schema.snapshot.sql', 'utf8');
const FILES = readdirSync('supabase/migrations').filter((f) => f.endsWith('.sql')).sort();

// Sections of a snapshot text, each split into blocks at blank lines; a block's key is its first line.
function sections(text) {
  const lines = text.split('\n'), out = new Map();
  let name = '(header)', title = '', cur = [];
  const close = () => out.set(name, { title, lines: cur });
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].startsWith('-- ====') && lines[i + 2]?.startsWith('-- ====') && lines[i + 1]?.startsWith('-- ')) {
      close(); title = lines[i + 1].slice(3); name = title.split(' (')[0]; cur = []; i += 2; continue;
    }
    cur.push(lines[i]);
  }
  close();
  return out;
}
function blocks(lines) {
  const out = new Map(); let cur = [];
  const close = () => { if (cur.length) { const k = cur[0]; out.set(out.has(k) ? k + ' #' + out.size : k, cur); } cur = []; };
  for (const l of lines) { if (l === '') close(); else cur.push(l); }
  close();
  return out;
}
const COMPARED = ['Types', 'Tables', 'Views', 'Sequences', 'Functions'];
const HEADER_LINE = /^(CREATE OR REPLACE (FUNCTION|PROCEDURE) | RETURNS | LANGUAGE | (STABLE|IMMUTABLE|VOLATILE|SECURITY|STRICT|LEAKPROOF|PARALLEL|COST|ROWS|SET |WINDOW)|GRANT |-- no EXECUTE )/;
// The differences between the snapshot and a rendering, per section and block. Function bodies are not printed.
function schemaDiff(rendered) {
  const a = sections(SNAPSHOT), b = sections(rendered), diffs = [], info = [];
  for (const name of new Set([...a.keys(), ...b.keys()])) {
    const sa = a.get(name), sb = b.get(name);
    const into = COMPARED.includes(name) ? diffs : info;
    if (!sa || !sb) { into.push({ section: name, kind: sa ? 'section missing on staging' : 'section only on staging' }); continue; }
    if (sa.title !== sb.title) into.push({ section: name, kind: 'title', snapshot: sa.title, staging: sb.title });
    const ba = blocks(sa.lines), bb = blocks(sb.lines);
    for (const k of new Set([...ba.keys(), ...bb.keys()])) {
      const la = ba.get(k), lb = bb.get(k);
      // a Functions block key that is not a '-- name' header is a body line: it is not printed, only its sha256
      const id = name === 'Functions' && !k.startsWith('-- ') ? { key_sha256: sha(k) } : { key: k };
      if (!la) { into.push({ section: name, ...id, kind: 'only on staging', block_sha256: sha(lb.join('\n')) }); continue; }
      if (!lb) { into.push({ section: name, ...id, kind: 'missing on staging' }); continue; }
      if (la.join('\n') === lb.join('\n')) continue;
      const setA = new Set(la), setB = new Set(lb);
      const show = (l) => name !== 'Functions' || HEADER_LINE.test(l);
      const onlyA = la.filter((l) => !setB.has(l)), onlyB = lb.filter((l) => !setA.has(l));
      // one_swap: the same number of lines, and exactly one position where the lines differ
      const at = la.length === lb.length ? la.map((l, i) => i).filter((i) => la[i] !== lb[i]) : [];
      const oneSwap = at.length === 1;
      into.push({ section: name, ...id, kind: 'changed',
        snapshot_only: onlyA.filter(show), staging_only: onlyB.filter(show),
        hidden_body_lines: onlyA.filter((l) => !show(l)).length + onlyB.filter((l) => !show(l)).length,
        order_only: !onlyA.length && !onlyB.length, snapshot_lines: la.length, staging_lines: lb.length, one_swap: oneSwap,
        ...(oneSwap && name !== 'Functions' ? { swap_snapshot: la[at[0]], swap_staging: lb[at[0]] } : {}) });
    }
  }
  return { diffs, info };
}
// The Functions title, with exactly n names and n signatures more than the snapshot.
function titlePlus(d, n) {
  if (d.section !== 'Functions' || d.kind !== 'title') return false;
  const m = /^Functions \((\d+) names, (\d+) signatures\)(.*)$/;
  const s = m.exec(d.snapshot), t = m.exec(d.staging);
  return !!(s && t && +t[1] === +s[1] + n && +t[2] === +s[2] + n && s[3] === t[3]);
}
// The environment differences of Stephen's word of 11:10 +07: one exact GRANT pair for a listed table, and nothing else
// in that table block; rls_auto_enable only on staging, one function, with the pinned definition and block.
const PAIRS = new Map(X.grantPairs.map(([t, a, b]) => [`CREATE TABLE public.${t} (`, [a, b]]));
function allowedEnv(d, F) {
  if (d.section === 'Tables' && d.kind === 'changed' && PAIRS.has(d.key)) {
    const [a, b] = PAIRS.get(d.key);
    return d.one_swap === true && d.swap_snapshot === a && d.swap_staging === b &&
      d.snapshot_only.length === 1 && d.snapshot_only[0] === a && d.staging_only.length === 1 && d.staging_only[0] === b &&
      d.hidden_body_lines === 0 && !d.order_only && d.snapshot_lines === d.staging_lines;
  }
  if (d.section === 'Functions' && d.key === '-- rls_auto_enable' && d.kind === 'only on staging') {
    return rlsAutoReasons(F, d).length === 0;
  }
  return false;
}
// Why rls_auto_enable is not the pinned function; empty when it is.
function rlsAutoReasons(F, d) {
  const r = [];
  if (!X.rlsDefSha || !X.rlsBlockSha) r.push('rls_auto_enable is not pinned');
  if (F.rlsAuto.length !== 1) { r.push(`${F.rlsAuto.length} functions named rls_auto_enable`); return r; }
  const f = F.rlsAuto[0];
  for (const [k, v] of Object.entries(X.rlsFacts)) if (JSON.stringify(f[k]) !== JSON.stringify(v)) r.push(`rls_auto_enable ${k} ${JSON.stringify(f[k])}, pinned ${JSON.stringify(v)}`);
  if (f.def_sha256 !== X.rlsDefSha) r.push(`rls_auto_enable sha256 of pg_get_functiondef ${f.def_sha256}, pinned ${X.rlsDefSha}`);
  if (d.block_sha256 !== X.rlsBlockSha) r.push(`rls_auto_enable block sha256 ${d.block_sha256}, pinned ${X.rlsBlockSha}`);
  return r;
}
// The differences the suite left and Stephen's word of 10:39 covers: the wrapper in place of god_operations(), and the
// two extra functions; with rls_auto_enable, the Functions title counts 3 names and 3 signatures more.
const allowedBad = (F) => (d) => allowedEnv(d, F) || titlePlus(d, 3) ||
  (d.section === 'Functions' && ((d.key === '-- god_operations' && d.kind === 'changed') ||
    ((d.key === '-- god_operations_declared' || d.key === '-- god_probe') && d.kind === 'only on staging')));
const allowedRepaired = (F) => (d) => allowedEnv(d, F) || titlePlus(d, 1);

const FUNCTIONS_SQL = `select n.nspname as schema, p.proname as name, p.oid::bigint::text as oid,
    pg_get_function_identity_arguments(p.oid) as args, pg_get_function_result(p.oid) as result,
    pg_get_userbyid(p.proowner) as owner, p.prosecdef as security_definer, p.proconfig as config,
    p.provolatile as volatility, l.lanname as language, p.proacl is null as default_acl,
    coalesce((select json_agg(json_build_object('grantee', case when a.grantee = 0 then 'PUBLIC' else pg_get_userbyid(a.grantee) end,
                                                'privilege', a.privilege_type) order by a.grantee, a.privilege_type)
              from aclexplode(p.proacl) a where a.grantee <> p.proowner), '[]'::json) as grants,
    has_function_privilege('anon', p.oid, 'execute') as anon,
    has_function_privilege('authenticated', p.oid, 'execute') as authenticated,
    has_function_privilege('service_role', p.oid, 'execute') as service_role,
    p.prosrc as src, pg_get_functiondef(p.oid) as def
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace join pg_language l on l.oid = p.prolang
  where p.proname in ('god_operations', 'god_operations_declared') or p.proname like 'god\\_probe%'
  order by n.nspname, p.proname, 4`;
const TRIGGERS_SQL = `select c.relname as table, t.tgname as name, t.tgenabled as enabled, p.proname as function
  from pg_trigger t join pg_class c on c.oid = t.tgrelid join pg_namespace n on n.oid = c.relnamespace join pg_proc p on p.oid = t.tgfoid
  where n.nspname = 'public' and not t.tgisinternal order by c.relname, t.tgname`;
// god_record recomputed without any function of schema public: the body of god_entry_canonical (pinned) and
// sha256(convert_to(jsonb::text, 'UTF8')) as canonical_sha256 has it, under the settings god_entry_canonical sets.
const ENTRIES_SQL = `select r.seq::text as seq, r.entry_sha256 as stored, r.prev_sha256 as prev,
    encode(sha256(convert_to((${X.canonicalExpr})::text, 'UTF8')), 'hex') as computed
  from god_record r order by r.seq`;

async function entries() {
  // in a savepoint, so that the settings end with it and do not change the rest of the transaction
  await c.query('savepoint entries');
  let rows, failed;
  try {
    for (const s of X.canonicalSettings) await c.query(s);
    rows = await q(ENTRIES_SQL);
  } catch (e) {
    rows = null; failed = e.message.split('\n')[0];
  } finally { await c.query('rollback to savepoint entries'); await c.query('release savepoint entries'); }
  if (!rows) return { n: 0, last: null, bad: ['the recompute failed (the god_record columns may differ): ' + failed] };
  const bad = []; let prev = '0'.repeat(64), expect = 1n;
  for (const r of rows) {
    if (BigInt(r.seq) !== expect) { bad.push(`seq ${r.seq}: expected seq ${expect} (a gap)`); expect = BigInt(r.seq); }
    if (r.computed !== r.stored) bad.push(`seq ${r.seq}: the recomputed hash is not the stored one`);
    if (r.prev !== prev) bad.push(`seq ${r.seq}: prev_sha256 is not the hash of the entry before`);
    prev = r.stored; expect += 1n;
  }
  return { n: rows.length, last: rows.length ? rows[rows.length - 1].seq : null, bad };
}

async function facts() {
  const fns = (await q(FUNCTIONS_SQL)).map((f) => {
    const { src, def, ...rest } = f;
    return { ...rest, src_sha256: sha(src), def_sha256: sha(def), anchor_count: def.split(X.anchor).length - 1 };
  });
  const [mig] = await q('select count(*)::int as n, max(version) as latest from supabase_migrations.schema_migrations');
  const [rec] = await q('select count(*)::bigint::text as n, min(seq)::text as lo, max(seq)::text as hi from god_record');
  const kinds = await q('select entry_kind, count(*)::int as n from god_record group by 1 order by 1');
  const gaps = await q(`select s::text from generate_series(1, coalesce((select max(seq) from god_record), 0)) s
                        where not exists (select 1 from god_record g where g.seq = s) order by s limit 20`);
  const [rls] = await q(`select relrowsecurity as rls, relforcerowsecurity as force_rls from pg_class where oid = 'public.god_record'::regclass`);
  const wrapperProbe = fns.some((f) => f.schema === 'public' && f.name === 'god_operations' && f.args === '' && f.src_sha256 === X.wrapper)
    ? (await q(`select count(*)::int as n from god_operations() o where o.name = 'probe'`))[0].n : null;
  const triggers = await q(TRIGGERS_SQL);
  const triggerBad = triggers.filter((t) => t.enabled !== (X.always.includes(`${t.table}.${t.name}`) ? 'A' : 'O'))
    .map((t) => `${t.table}.${t.name} is '${t.enabled}', expected '${X.always.includes(`${t.table}.${t.name}`) ? 'A' : 'O'}'`);
  for (const a of X.always) if (!triggers.some((t) => `${t.table}.${t.name}` === a)) triggerBad.push(`${a} is missing`);
  const schema = schemaDiff(await render(c, FILES));
  // verify_god_chain is called only when its definition is the one of the snapshot
  const chain = schema.diffs.some((d) => d.key === '-- verify_god_chain') ? { first_bad: 'not called' }
    : (await q('select verify_god_chain(null, null)::text as first_bad'))[0];
  const events = await q(`select evtname, evtevent, evtenabled, evttags, evtfoid::regprocedure::text as fn
    from pg_event_trigger order by 1`);
  const rlsAuto = (await q(`select pg_get_function_identity_arguments(p.oid) as args, pg_get_userbyid(p.proowner) as owner,
      p.prosecdef as security_definer, l.lanname as language, p.provolatile as volatility, p.proconfig as config,
      pg_get_function_result(p.oid) as result, p.proacl::text[] as acl, pg_get_functiondef(p.oid) as def
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace join pg_language l on l.oid = p.prolang
    where n.nspname = 'public' and p.proname = 'rls_auto_enable' order by 1`)).map(({ def, ...f }) => ({ ...f, def_sha256: sha(def) }));
  const ent = await entries();
  return { fns, mig, rec, kinds, gaps: gaps.map((g) => g.s), chain: chain.first_bad, rls, wrapperProbe, triggers, triggerBad, schema, ent, rlsAuto, events };
}

function show(F, title) {
  console.log(`\n${title}`);
  console.log(`migrations applied: ${F.mig.n}, latest ${F.mig.latest}`);
  for (const f of F.fns) {
    console.log(`function ${f.schema}.${f.name}(${f.args}) oid ${f.oid}`);
    console.log(`  owner ${f.owner}; security definer ${f.security_definer}; language ${f.language}; volatility ${f.volatility}; config ${JSON.stringify(f.config)}`);
    console.log(`  result ${f.result}`);
    console.log(`  ACL: ${f.default_acl ? 'the built-in default (EXECUTE to PUBLIC)' : 'grants beyond the owner ' + JSON.stringify(f.grants)}`);
    console.log(`  execute: anon ${f.anon}, authenticated ${f.authenticated}, service_role ${f.service_role}`);
    console.log(`  sha256 of pg_get_functiondef ${f.def_sha256}; sha256 of the body ${f.src_sha256}; 0168 anchor v_old4 in the definition: ${f.anchor_count}`);
  }
  if (F.wrapperProbe !== null) console.log(`the wrapper god_operations() returns ${F.wrapperProbe} row(s) named 'probe'`);
  console.log(`god_record: ${F.rec.n} entries, seq ${F.rec.lo} to ${F.rec.hi}; by entry_kind ${JSON.stringify(F.kinds)}`);
  console.log(`god_record restore entries: ${(F.kinds.find((k) => k.entry_kind === 'restore') ?? { n: 0 }).n}`);
  console.log(`god_record seq contiguous from 1: ${F.gaps.length === 0 && (F.rec.n === '0' || F.rec.lo === '1')}; first missing seq (up to 20): ${JSON.stringify(F.gaps)}`);
  console.log(`verify_god_chain(null, null): ${F.chain === null ? 'null (the chain is whole)' : F.chain === 'not called' ? 'not called, because its definition differs from the snapshot' : F.chain + ' (the first bad or missing seq)'}`);
  console.log(`event triggers (all schemas): ${F.events.length}`);
  for (const e of F.events) console.log(`  ${e.evtname}: event ${e.evtevent}; enabled '${e.evtenabled}'; tags ${JSON.stringify(e.evttags)}; function ${e.fn}`);
  console.log(`god_record row-level security ${F.rls.rls}, forced ${F.rls.force_rls}`);
  console.log(`god_record recomputed without schema public functions: ${F.ent.n} entries, last seq ${F.ent.last}; problems ${F.ent.bad.length}`);
  for (const b of F.ent.bad.slice(0, LIMIT)) console.log('  ' + b);
  console.log(`triggers in schema public: ${F.triggers.length}; enabled state not as the migrations set it: ${F.triggerBad.length}`);
  for (const t of F.triggers.filter((t) => t.table === 'god_record' || t.table === 'god_acts')) console.log(`  ${t.table}.${t.name} enabled '${t.enabled}' function ${t.function}`);
  for (const b of F.triggerBad.slice(0, LIMIT)) console.log('  ' + b);
  for (const f of F.rlsAuto) console.log(`function public.rls_auto_enable(${f.args}) (the body is not printed): owner ${f.owner}; security definer ${f.security_definer}; language ${f.language}; volatility ${f.volatility}; config ${JSON.stringify(f.config)}; result ${f.result}; ACL ${JSON.stringify(f.acl)}; sha256 of pg_get_functiondef ${f.def_sha256}`);
  for (const d of F.schema.diffs.filter((d) => d.key === '-- rls_auto_enable')) console.log(`sha256 of the rendered rls_auto_enable block ${d.block_sha256 ?? '(not only on staging)'}; pinned ${X.rlsDefSha || '(none)'} and ${X.rlsBlockSha || '(none)'}`);
  console.log(`schema public against schema.snapshot.sql (Types, Tables, Views, Sequences, Functions): ${F.schema.diffs.length} difference(s)`);
  for (const d of F.schema.diffs.slice(0, LIMIT)) console.log('  ' + JSON.stringify(d));
  console.log(`not compared (the Supabase environment: header, Extensions, Default privileges): ${F.schema.info.length} difference(s)`);
  for (const d of F.schema.info.slice(0, LIMIT)) console.log('  ' + JSON.stringify(d));
}

// the declared operations as 0160 to 0167 left them: body, result, sql, immutable, search_path, not security definer,
// owner postgres, no EXECUTE beyond the owner (0150 revokes it from public, anon, authenticated, service_role)
function isDeclared(f) {
  const r = [];
  if (f.src_sha256 !== X.declared) r.push(`body sha256 ${f.src_sha256} is not the body 0160 to 0167 left (${X.declared})`);
  if (f.result !== X.result) r.push(`result ${f.result}`);
  if (f.owner !== 'postgres') r.push(`owner ${f.owner}`);
  if (f.language !== 'sql' || f.volatility !== 'i' || f.security_definer) r.push('not sql, immutable, security invoker');
  if (JSON.stringify(f.config) !== JSON.stringify(['search_path=public'])) r.push(`config ${JSON.stringify(f.config)}`);
  if (f.default_acl || f.grants.length || f.anon || f.authenticated || f.service_role) r.push('EXECUTE beyond the owner');
  return r;
}

// Preconditions of both the bad and the repaired state: nothing else differs from the snapshot.
function common(F, allowSchema) {
  const r = [];
  if (!(F.mig.n === 167 && F.mig.latest === '0167')) r.push(`staging is not at 0167 (${F.mig.n} applied, latest ${F.mig.latest}): a migration after 0167 may have re-created god_operations; this needs a different repair and a new word`);
  for (const d of F.schema.diffs.filter((d) => !allowSchema(d))) {
    r.push('schema differs from the snapshot: ' + JSON.stringify(d));
    if (d.key === '-- rls_auto_enable' && d.kind === 'only on staging') for (const x of rlsAutoReasons(F, d)) r.push('  ' + x);
  }
  for (const t of F.triggerBad) r.push('trigger: ' + t);
  if (JSON.stringify(F.events) !== JSON.stringify(X.events)) r.push('the event triggers are not the pinned list: ' + JSON.stringify(F.events));
  for (const e of F.ent.bad) r.push('god_record: ' + e);
  return r;
}

function classify(F) {
  const key = (f) => `${f.schema}.${f.name}(${f.args})`;
  const by = new Map(F.fns.map((f) => [key(f), f]));
  const W = by.get('public.god_operations()'), D = by.get('public.god_operations_declared()');
  const P = by.get(`public.god_probe(${X.probeArgs})`);
  const bad = common(F, allowedBad(F));
  if (F.fns.length !== 3 || !W || !D || !P) bad.push(`the functions are not exactly the wrapper, god_operations_declared() and god_probe(${X.probeArgs}): ${F.fns.map(key).join(', ')}`);
  if (W && (W.src_sha256 !== X.wrapper || W.language !== 'sql')) bad.push('god_operations() is not the test wrapper');
  if (W && W.src_sha256 === X.wrapper && F.wrapperProbe !== 1) bad.push(`the wrapper does not declare 'probe' once (${F.wrapperProbe})`);
  if (D) for (const r of isDeclared(D)) bad.push('god_operations_declared(): ' + r + (r.startsWith('body') ? ': a migration after the rename may have re-created god_operations, so god_operations_declared holds an older body; this needs a different repair and a new word' : ''));
  if (D && D.anchor_count !== 1) bad.push(`god_operations_declared() holds the 0168 anchor ${D.anchor_count} times`);
  if (P && (P.src_sha256 !== X.probe || P.language !== 'sql')) bad.push('god_probe() is not the test function');
  const fixed = common(F, allowedRepaired(F));
  if (F.fns.length !== 1 || !W) fixed.push(`the functions are not exactly god_operations(): ${F.fns.map(key).join(', ')}`);
  if (W) for (const r of isDeclared(W)) fixed.push('god_operations(): ' + r);
  if (W && W.anchor_count !== 1) fixed.push(`the 0168 anchor is in pg_get_functiondef('god_operations()') ${W.anchor_count} times`);
  const state = !bad.length ? 'bad' : !fixed.length ? 'repaired' : 'other';
  return { state, reasons: bad, repairedReasons: fixed, declaredOid: D?.oid ?? null, operationsOid: W?.oid ?? null };
}

function report(C) {
  if (C.state === 'bad') console.log('STATE: bad, exactly the expected state after the suite (wrapper, god_operations_declared with the 0160 body, god_probe); nothing else differs in the compared sections (Types, Tables, Views, Sequences, Functions), except the allowed environment differences');
  else if (C.state === 'repaired') console.log('STATE: repaired (god_operations() with the 0160 body, its ACL and the 0168 anchor once; no wrapper, no god_probe, no god_operations_declared); nothing differs in the compared sections (Types, Tables, Views, Sequences, Functions), except the allowed environment differences');
  else {
    console.log('STATE: other, neither the expected bad state nor the repaired state. Stephen\'s word of 10:39 +07 does not cover it.');
    for (const r of C.reasons.slice(0, LIMIT)) console.log('  not the bad state: ' + r);
    for (const r of C.repairedReasons.slice(0, LIMIT)) console.log('  not repaired: ' + r);
  }
}
const reasonsText = (C) => `state ${C.state}; not the bad state: ${C.reasons.join(' | ') || '-'}; not repaired: ${C.repairedReasons.join(' | ') || '-'}`;

async function readOnly(title) {
  await c.query('begin transaction read only');
  try {
    await c.query("set local statement_timeout = '60s'");
    console.log(`read only: ${(await q('show transaction_read_only'))[0].transaction_read_only}; session role ${(await q('select session_user::text as u'))[0].u}; at ${(await q('select now()::text as t'))[0].t}`);
    const F = await facts();
    show(F, title);
    return F;
  } finally { await c.query('rollback'); }
}

let code = 0;
await c.connect();
try {
  const F = await readOnly('READ');
  const C = classify(F);
  report(C);
  if (mode === 'expect-bad' && C.state !== 'bad') { console.log('RESULT: refused, staging is not in the expected bad state; nothing written'); code = 1; }
  if (mode === 'repair') {
    if (C.state !== 'bad') { console.log('RESULT: refused, staging is not in the expected bad state; nothing written'); code = 1; }
    else {
      let committed = false;
      await c.query('begin');
      try {
        await c.query("set local statement_timeout = '60s'");
        await c.query("set local lock_timeout = '10s'");
        const pre = classify(await facts());
        if (pre.state !== 'bad') throw new Error('in the transaction, the state is not the expected bad state: ' + reasonsText(pre));
        for (const sql of X.repair) { console.log('RUN: ' + sql); await c.query(sql); }
        const postF = await facts();
        show(postF, 'IN THE TRANSACTION, AFTER THE REPAIR');
        const post = classify(postF);
        if (post.state !== 'repaired') throw new Error('after the repair, the state is not the repaired state: ' + reasonsText(post));
        if (post.operationsOid !== pre.declaredOid) throw new Error(`god_operations() has oid ${post.operationsOid}, not the oid ${pre.declaredOid} of god_operations_declared() before the repair`);
        await c.query('commit');
        committed = true;
        console.log('COMMITTED');
      } catch (e) {
        if (!committed) { await c.query('rollback').catch(() => {}); console.log('ROLLED BACK: ' + e.message); }
        code = 1;
      }
      const after = classify(await readOnly('READ BACK'));
      report(after);
      if (after.state !== 'repaired') code = 1;
      console.log(code === 0 ? 'RESULT: repaired and read back' : 'RESULT: refused or failed; see above');
    }
  }
} finally { await c.end(); }
process.exit(code);
'''


class Refusal(Exception):
    pass


def require(ok, reason):
    if not ok:
        raise Refusal(reason)


def git(root, *args):
    return subprocess.check_output(['git', '-C', str(root), *args], text=True,
                                   env={**os.environ, 'GIT_OPTIONAL_LOCKS': '0'}).strip()


def digest(path):
    return sha256(path.read_bytes()).hexdigest()


def text_sha(text):
    return sha256(text.encode('utf-8')).hexdigest()


def probe_pins(app):
    """Offline: the pinned bodies and the anchor agree with the files at EXPECTED_HEAD."""
    snap = (app / 'supabase/schema.snapshot.sql').read_text(encoding='utf-8')
    block = snap.split('\n-- god_operations\n', 1)[1].split('\n-- no EXECUTE beyond the owner: FUNCTION public.god_operations()', 1)[0]
    head, body = block.split('\nAS $function$', 1)
    require(body.endswith('$function$;'), 'the god_operations block of the snapshot has another shape')
    body = body[:-len('$function$;')]
    require(text_sha(body) == DECLARED_BODY_SHA, 'the god_operations body of the snapshot changed')
    require(head == ('CREATE OR REPLACE FUNCTION public.god_operations()\n RETURNS ' + DECLARED_RESULT +
                     "\n LANGUAGE sql\n IMMUTABLE\n SET search_path TO 'public'"), 'the god_operations header of the snapshot changed')
    require(snap.count('-- no EXECUTE beyond the owner: FUNCTION public.god_operations()\n') == 1, 'the snapshot ACL of god_operations changed')
    m0160 = (app / 'supabase/migrations/0160_god_answerable_rule.sql').read_text(encoding='utf-8')
    require(m0160.count(body) == 1, 'the god_operations body is not in 0160 once')
    require(text_sha(V_OLD4) == V_OLD4_SHA and body.count(V_OLD4) == 1, 'the 0168 anchor is not in the body once')
    test = (app / 'tests/api/god_acts.test.ts').read_text(encoding='utf-8')
    wrapper = test[test.index('create function god_operations() returns table'):].split('$f$')[1]
    probe = test[test.index('create function god_probe(' + PROBE_ARGS + ')'):].split('$f$')[1]
    require(text_sha(wrapper) == WRAPPER_BODY_SHA and text_sha(probe) == PROBE_BODY_SHA, 'the test wrapper or god_probe changed')
    # the triggers enabled ALWAYS: replay every create, drop, enable and disable of a trigger in migration order
    state = {}
    stmt = re.compile(r'create\s+(?:or\s+replace\s+)?(?:constraint\s+)?trigger\s+(\w+)[^;]*?\son\s+(?:public\.)?(\w+)'
                      r'|drop\s+trigger\s+(?:if\s+exists\s+)?(\w+)\s+on\s+(?:public\.)?(\w+)'
                      r'|alter\s+table\s+(?:only\s+)?(?:public\.)?(\w+)\s+(enable|disable)(\s+always|\s+replica)?\s+trigger\s+(\w+)',
                      re.IGNORECASE)
    for f in sorted((app / 'supabase/migrations').glob('*.sql')):
        for m in stmt.finditer(f.read_text(encoding='utf-8')):
            if m.group(1):
                state[m.group(2).lower() + '.' + m.group(1).lower()] = 'O'
            elif m.group(3):
                state.pop(m.group(4).lower() + '.' + m.group(3).lower(), None)
            else:
                how = (m.group(7) or '').strip().lower()
                state[m.group(5).lower() + '.' + m.group(8).lower()] = (
                    'D' if m.group(6).lower() == 'disable' else {'always': 'A', 'replica': 'R'}.get(how, 'O'))
    require(sorted(k for k, v in state.items() if v != 'O') == TRIGGERS_ALWAYS and
            all(state.get(t) == 'A' for t in TRIGGERS_ALWAYS), 'the migrations enable other triggers than TRIGGERS_ALWAYS ALWAYS')
    # the allowed GRANT pairs: each snapshot line is in the snapshot exactly once, in the block of its table
    require(len(GRANT_PAIRS) == len({t for t, _, _ in GRANT_PAIRS}), 'GRANT_PAIRS names a table twice')
    for table, old, new in GRANT_PAIRS:
        block = snap.split('\nCREATE TABLE public.' + table + ' (\n', 1)[1].split('\n\n', 1)[0]
        require(snap.count('\n' + old + '\n') == 1 and ('\n' + old) in ('\n' + block) and
                old.endswith(' ON TABLE public.' + table + ' TO service_role;') and
                new.endswith(' ON TABLE public.' + table + ' TO service_role;'), 'GRANT_PAIRS does not agree with the snapshot: ' + table)
    require(all(re.fullmatch(r'[0-9a-f]{64}', v) for v in (RLS_AUTO_ENABLE_DEF_SHA, RLS_AUTO_ENABLE_BLOCK_SHA)),
            'the rls_auto_enable pins are not sha256 values')
    require('\n-- rls_auto_enable\n' not in snap, 'the snapshot has an rls_auto_enable block')
    # the entry hash helpers
    head, body = snapshot_function(snap, 'god_entry_canonical', 'FUNCTION public.god_entry_canonical(r god_record)')
    require(text_sha(body) == CANONICAL_BODY_SHA and text_sha(head) == CANONICAL_HEAD_SHA, 'god_entry_canonical changed')
    require(snapshot_function(snap, 'god_entry_sha256', 'FUNCTION public.god_entry_sha256(r god_record)')[1] == ENTRY_SHA_BODY,
            'god_entry_sha256 changed')
    canon = snap.split('\n-- canonical_sha256\n', 1)[1].split('\n$function$;', 1)[0].split('\nAS $function$', 1)[1] + '\n'
    require(canon == CANONICAL_SHA_BODY, 'canonical_sha256 changed')


def snapshot_function(snap, name, signature):
    """The header and the body of a function of the snapshot that has no EXECUTE beyond the owner."""
    block = snap.split('\n-- ' + name + '\n', 1)[1].split('\n-- no EXECUTE beyond the owner: ' + signature, 1)[0]
    head, body = block.split('\nAS $function$', 1)
    require(body.endswith('$function$;'), 'the snapshot block of ' + name + ' has another shape')
    return head, body[:-len('$function$;')]


def canonical_parts(app):
    """The expression and the settings of god_entry_canonical, as the snapshot holds them (pinned by validate)."""
    snap = (app / 'supabase/schema.snapshot.sql').read_text(encoding='utf-8')
    head, body = snapshot_function(snap, 'god_entry_canonical', 'FUNCTION public.god_entry_canonical(r god_record)')
    expr = body.strip()
    require(expr.startswith('select jsonb_build_object(') and expr.endswith(')'), 'god_entry_canonical has another shape')
    settings = ['set local ' + line.strip()[len('SET '):].replace(' TO ', ' to ', 1)
                for line in head.split('\n') if line.startswith(' SET ') and not line.startswith(' SET search_path ')]
    require(len(settings) == 5, 'god_entry_canonical sets other settings')
    return expr[len('select '):], settings


def staging_url():
    """The value of the one STAGING_DATABASE_URL line. Only the key of each line is read. Only this value is kept."""
    require(ENV_FILE.is_file() and not ENV_FILE.is_symlink(), 'env file missing or a link')
    entries = []
    with ENV_FILE.open() as f:
        for line in f:
            key, sep, _ = line.partition('=')
            if sep and key.strip() == ENV_KEY:
                value = line.split('=', 1)[1].strip()
                if len(value) > 1 and value[0] in ('"', "'") and value[-1] == value[0]:
                    value = value[1:-1]
                entries.append(value)
    require(len(entries) == 1, 'expected exactly one ' + ENV_KEY + ' line')
    return entries[0]


def validate(root=ROOT, ambient=None):
    ambient = os.environ if ambient is None else ambient
    # PRODUCTION_DATABASE_URL and all other database or TLS variables must not be in the environment.
    # The guard and its children see only the staging values that the guard reads itself.
    forbidden = {'DATABASE_URL', 'PRODUCTION_DATABASE_URL', 'STAGING_DATABASE_URL',
                 'SUPABASE_DB_URL', 'SUPABASE_DB_PASSWORD', 'SUPABASE_CA_FILE', 'NODE_TLS_REJECT_UNAUTHORIZED'}
    require(not (forbidden & ambient.keys()) and not any(k.startswith('PG') for k in ambient),
            'ambient database/TLS variables must be unset')
    require(git(root, 'rev-parse', 'HEAD') == EXPECTED_HEAD, 'HEAD changed')
    require(git(root, 'rev-parse', 'HEAD:app') == EXPECTED_TREE, 'app tree changed')
    require(git(root, 'branch', '--show-current') == EXPECTED_BRANCH, 'wrong branch')
    require(not git(root, 'status', '--porcelain', '--untracked-files=all', '--', 'app'),
            'app has uncommitted or untracked files')
    app = root / 'app'
    migrations = app / 'supabase/migrations'
    local = sorted(p.name for p in migrations.glob('*.sql'))
    require(len(local) == AFTER and [n[:4] for n in local] == [f'{i:04d}' for i in range(1, AFTER + 1)] and
            local[BEFORE:] == list(FILES), 'local migrations are not exactly 0001 to 0167')
    for name, expected in FILES.items():
        require(digest(migrations / name) == expected, 'migration hash changed: ' + name)
    ca = app / 'supabase/prod-ca-2021.crt'
    require(digest(ca) == CA_SHA, 'CA hash changed')
    require(digest(app / 'supabase/config.toml') == CONFIG_SHA, 'config hash changed')
    require(CLI.is_file() and digest(CLI) == CLI_SHA, 'Supabase CLI binary missing or changed')
    probe_pins(app)
    raw = staging_url()
    try:
        u = urlsplit(raw)
        # Only the staging session pooler: user postgres.<staging ref>, the pinned host, port 5432, database postgres.
        # Any other ref or host (the main project included) is refused here, before a connection is made.
        valid = (u.scheme in ('postgres', 'postgresql') and
                 unquote(u.username or '') == 'postgres.' + STAGING_REF and
                 u.hostname == HOST and u.port == 5432 and u.path == '/postgres' and
                 '?' not in raw and '#' not in raw and bool(u.password) and
                 not any(c.isspace() for c in raw))
    except ValueError:
        valid = False
    require(valid, 'staging URL is not the exact allowed session pooler')
    segment = u.password   # the password as written in the URL (percent-encoded or not)
    password = unquote(segment)
    require(not any(c in password for c in '\r\n\x00'), 'invalid password encoding')
    # These are the forms of the secret that output or a report can hold.
    # The match is case-insensitive (secret_pattern).
    secrets = {password, segment, raw,
               quote(password, safe=''), quote(password), quote(password, safe="!$&'()*+,;="),
               quote(password, safe="!'()*-._~"),
               json.dumps(password)[1:-1], json.dumps(password, ensure_ascii=False)[1:-1]}
    secrets.discard('')
    env = {k: ambient[k] for k in ('PATH', 'HOME', 'TMPDIR', 'LANG', 'LC_ALL') if k in ambient}
    env.update(PGPASSWORD=password, PGSSLMODE='verify-full', PGSSLROOTCERT=str(ca),
               SUPABASE_TELEMETRY_DISABLED='1', DO_NOT_TRACK='1', SUPABASE_NO_UPDATE_NOTIFIER='1')
    # No child gets the URL from the env file.
    # Each child gets the password only in PGPASSWORD, and a connection string without a password.
    # The CLI string has sslmode=verify-full and the pinned CA.
    # The node children use scripts/pg-connect.mjs, and node-postgres reads PGPASSWORD.
    # Their string has no TLS parameters, because pg-connect sets verify-full with the pinned CA itself.
    base = 'postgresql://' + quote('postgres.' + STAGING_REF, safe='') + '@' + HOST + ':5432/postgres'
    cli_url = base + '?' + urlencode({'sslmode': 'verify-full', 'sslrootcert': str(ca)})
    return {'root': root, 'app': app, 'ca': ca, 'env': env, 'node_url': base, 'password': password,
            'secrets': secret_pattern(secrets), 'cli_url': cli_url}


def secret_pattern(secrets):
    # longest first, so that a form which holds a shorter form is replaced whole
    return re.compile('|'.join(re.escape(s) for s in sorted(secrets, key=len, reverse=True)), re.IGNORECASE)


def redact(ctx, text):
    return ctx['secrets'].sub('[REDACTED]', text)


WITHHELD = '[a line that is not valid UTF-8 is withheld]'


def run(ctx, args, *, env=None):
    process = subprocess.Popen(args, cwd=ctx['app'], env=env or ctx['env'], encoding='utf-8', errors='replace',
                               stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
    lines = []
    try:
        for line in process.stdout:
            if '\ufffd' in line:
                # Bytes that are not valid UTF-8 can hold the password in a form the redaction does not match.
                # The line is not printed and not kept, so it goes into no evidence file.
                line = WITHHELD + '\n'
            line = redact(ctx, line)
            lines.append(line)
            print(line, end='', flush=True)
    except BaseException:
        # The read loop failed. Stop the child, so that it does not continue without the guard.
        process.kill()
        process.wait()
        raise
    code = process.wait()
    require(code == 0, 'child command failed with exit ' + str(code))
    return ''.join(lines)


def cli(ctx, *args):
    return run(ctx, [str(CLI), *args, *CLI_FLAGS, '--db-url', ctx['cli_url']])


def listed(ctx):
    """The (local, remote) version pairs of `migration list`, from its text table (cells in backquotes, '|' between)."""
    out = cli(ctx, 'migration', 'list')
    cells = [[x.strip(' `') for x in line.split('|')] for line in out.splitlines() if line.count('|') == 2]
    return [(a, b) for a, b, _ in cells if a.isdigit() or b.isdigit()]


def at_after(ctx):
    want = [(f'{i:04d}', f'{i:04d}') for i in range(1, AFTER + 1)]
    require(listed(ctx) == want, 'staging is not at 0167 with nothing pending')
    print('AT 0167: 0001 to 0167 local = remote, nothing pending', flush=True)


def probe(ctx, env, mode):
    expr, settings = canonical_parts(ctx['app'])
    expect = {'declared': DECLARED_BODY_SHA, 'result': DECLARED_RESULT, 'wrapper': WRAPPER_BODY_SHA,
              'probe': PROBE_BODY_SHA, 'probeArgs': PROBE_ARGS, 'anchor': V_OLD4, 'repair': REPAIR_SQL,
              'always': TRIGGERS_ALWAYS, 'canonicalExpr': expr, 'canonicalSettings': settings,
              'grantPairs': GRANT_PAIRS, 'rlsDefSha': RLS_AUTO_ENABLE_DEF_SHA, 'rlsBlockSha': RLS_AUTO_ENABLE_BLOCK_SHA,
              'rlsFacts': RLS_AUTO_ENABLE_FACTS, 'events': EVENT_TRIGGERS}
    run(ctx, ['node', '--input-type=module', '-e', PROBE_SCRIPT],
        env={**env, 'PROBE_MODE': mode, 'PROBE_EXPECT': json.dumps(expect)})


def main():
    require(len(sys.argv) == 2 and sys.argv[1] in MODES, 'mode must be one of ' + ', '.join(sorted(MODES)))
    mode = sys.argv[1]
    ctx = validate()
    print('GUARD PASSED: HEAD ' + EXPECTED_HEAD + '; app clean; staging ' + STAGING_REF, flush=True)
    print('TLS verify-full; pinned CA ' + CA_SHA + '; config ' + CONFIG_SHA, flush=True)
    print('Supabase CLI ' + CLI_VERSION + ' ' + CLI_SHA, flush=True)
    for name, value in FILES.items():
        print(value + '  ' + name, flush=True)
    if mode == 'validate':
        return
    env = {k: v for k, v in ctx['env'].items() if not k.startswith('PG')}
    env.update(STAGING_DATABASE_URL=ctx['node_url'], PGPASSWORD=ctx['password'], SUPABASE_CA_FILE=str(ctx['ca']))
    if mode == 'list':
        cli(ctx, 'migration', 'list')
    elif mode == 'readonly':
        run(ctx, ['node', 'scripts/readonly-checks.mjs', 'STAGING_DATABASE_URL'], env=env)
    elif mode == 'probe-read':
        probe(ctx, env, 'read')
    elif mode == 'probe-repair':
        at_after(ctx)              # read only: 0001 to 0167 local = remote, nothing pending
        probe(ctx, env, 'expect-bad')   # read only: refuse unless the state is exactly the expected bad state
        validate()                 # check again immediately before the write
        probe(ctx, env, 'repair')  # one transaction, checks before and after; read back


if __name__ == '__main__':
    try:
        main()
    except Refusal as e:
        print('REFUSED: ' + str(e), file=sys.stderr)
        sys.exit(3)
