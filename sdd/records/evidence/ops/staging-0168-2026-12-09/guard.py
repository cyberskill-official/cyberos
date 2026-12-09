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
import tempfile

ROOT = Path(__file__).resolve().parents[5]
# EXPECTED_HEAD is the PR #681 merge on impl/first-wave. It adds no migration after 0168.
# Authorization (DEC-066): Stephen's word of 2026-12-09 11:51 +07 (AskUserQuestion, the recommended option "Đẩy 0168")
# is: push 0168_god_change_admission.sql to staging only, through a new guard that an independent review checks before
# it runs. Then the GOD record readback and the staging suite again. Not production.
# Staging holds 0001 to 0167 since the guarded push of 2026-12-09 02:44 +07 (../staging-0146-0167-2026-12-09/). The suite
# after that push changed god_operations(); the guarded repair of ../staging-probe-repair-2026-12-09/ set it back.
# This guard pushes only when staging is in that repaired state ("before") and the dry run lists only 0168.
# The suite mode is a separate step after the postcheck. It pushes nothing and repairs nothing.
EXPECTED_HEAD = '69d40fe7bc79f0f21bb1d44e6931399df6268d1f'
EXPECTED_TREE = 'cd51b0315db28928d91c72e9fe9c10573b175d5a'
EXPECTED_BRANCH = 'impl/staging-0168-2026-12-09-run'   # a worktree branch at that merge, no commit of its own while the guard runs
STAGING_REF = 'aizqfuyuyghzzwgyiffm'
HOST = 'aws-0-ap-southeast-1.pooler.supabase.com'
# the reviewed migration and its SHA-256 at that merge (two lists, so the secret scan reads no file name as a key)
NAMES = ['0168_god_change_admission.sql']
PINS = ['4591c29d91d3c28ea79886ad55535b5d15e5eb2c1015fb306c78091462ebf3cd']
FILES = dict(zip(NAMES, PINS))
NAME_0168 = NAMES[0]
BEFORE = 167   # staging must hold 0001 to 0167 before the push; any other state is refused (no other migration is authorized)
AFTER = 168    # and 0001 to 0168 after it
# The schema at 0167 is schema.snapshot.sql at a0cfaec1f, the PR #679 merge (an ancestor of EXPECTED_HEAD). The guard reads
# this blob from git; it writes no file of the tree. The schema at 0168 is schema.snapshot.sql of EXPECTED_HEAD.
# Between the two commits only 0168 and the snapshot changed in supabase/ and scripts/ (checked when this guard was made).
SNAPSHOT_0167_COMMIT = 'a0cfaec1fb191792272fac6ac3b88d071997db12'
SNAPSHOT_0167_BLOB = '6da83836ca1bd7267ef90f2c4f9b66337c0ee01f'
SNAPSHOT_0167_SHA = '78877a9374a16b7b4b799db21421835f28521ac2abd1e87fc99469ea95ece665'
SNAPSHOT_0168_SHA = '3bb4940cd6fe6565fbf24aefdf67556c7b51534331fcf9e4311b104957ddaeba'
# The worktree has no env file of its own. The guard reads the env file of the main checkout and never sources it.
# Only the key of each line is read. Only the STAGING_DATABASE_URL value is kept. No line is printed.
ENV_FILE = Path('/Users/stephencheng/Projects/CyberSkill/cyberos/app/.env.local')
ENV_KEY = 'STAGING_DATABASE_URL'
CA_SHA = '700723581420dd1ac98fd7e9ac529f0ef210eadcaf87fc868a3ad7d114c2f3b7'
CONFIG_SHA = '5812a40a9e5bcc025a51eca101ad8a6ccd025d28aeb6cb6b55dc6357d14702ca'
# The guard calls the installed Supabase CLI 3.5.0 by its full path and pins it by hash. Nothing is downloaded.
# In 3.5.0, --db-url is deprecated but accepted. Its help says "use --remote=<db-url>".
# --agent no and --output-format text keep the text table that listed() reads and the dry-run list.
# Without them, agent detection can change the output to JSON.
CLI = Path('/opt/homebrew/Cellar/supabase/3.5.0/bin/supabase')
CLI_VERSION = '3.5.0'
CLI_SHA = '124d96159873a5f64d060cee3bb0bce054af513e0ef568a37fe717b1a6ec7232'
CLI_FLAGS = ['--agent', 'no', '--output-format', 'text']
MODES = {'validate', 'list', 'dry-run', 'push', 'readonly', 'postcheck', 'godchange-readback', 'suite'}
# god_record as postcheck read it after the push of 0168 (postcheck.txt): 0168 adds no entry. godchange-readback requires
# this count, these seq and the recompute with 0 problems, so its read covers the record as it was before 0168.
# The suite appends entries, so godchange-readback runs before the suite.
GOD_RECORD_AT_PUSH = {'n': '212', 'lo': '1', 'hi': '212',
                      'kinds': [{'entry_kind': 'act', 'n': 99}, {'entry_kind': 'correction', 'n': 1},
                                {'entry_kind': 'credential', 'n': 1}, {'entry_kind': 'grant', 'n': 92},
                                {'entry_kind': 'revocation', 'n': 19}]}
# god_operations() at 0167: the body that 0160 wrote and 0161 to 0167 kept (repair guard DECLARED_BODY_SHA).
# At 0168: the same body with v_old4 replaced by v_new4, as 0168 does it. The header and the ACL do not change.
# 0168 also changes god_not_owner_cause, god_not_owner_cause_text and god_raise_not_owner; the compare with the 0168 snapshot checks them.
DECLARED_BODY_SHA = 'b02d05cb185421f96e5cff3b97ff6b0eb1a1afa6b2d9654714b611ce90a5b5f1'
DECLARED_0168_BODY_SHA = '7d6fb297e0e650e46b9f8e0cce5c328ae234ff359ae80432e5320aadf29e3b1e'
DECLARED_RESULT = ('TABLE(name text, fn text, subject_kind text, id_arg text, kind_arg text, change text, effect text, '
                   'undo text)')
V_OLD4 = ("'The record changes in place: the person is admitted again on the Organization screen; "
          "the GOD record keeps the fingerprint of what was there before.'")
V_OLD4_SHA = '52edb6f11d04a0f78aa094957bc8f4bb2da32808921372593e63699d8d4deb83'
V_NEW4 = ("'The record changes in place: the organization owner''s admit act admits the person again, and the revoked "
          "paired credentials stay revoked; the GOD record keeps the fingerprint of what was there before.'")
V_NEW4_SHA = '988184550a8e80597cd136bacc865238229b6e797bd5b5ce5b0cf8a8e27b584e'
# The allow-list, the triggers and the entry hash below are those of the repair guard at f81ba3157
# (../staging-probe-repair-2026-12-09/guard.py), with the same values.
# The triggers that the migrations enable ALWAYS (0146 lines 93 and 94, 0148 line 262, 0149 line 98). validate checks
# this list against every enable or disable statement of the migrations (0001 to 0168); all other triggers end enabled ('O').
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
# The read. Node, through scripts/pg-connect.mjs: TLS verify-full with the pinned CA. The password comes only from
# PGPASSWORD. One READ ONLY transaction. The script prints hashes and catalog facts, never a function body.
# PROBE_MODE read: print the facts and the state. expect-before and expect-pushed: as read, and exit 1 unless the state is
# that state. godchange: as read, and in the same transaction the godchange readback (GODCHANGE_SQL). It prints the
# readback only in the state "pushed", and exits 1 unless god_record is as at the push of 0168 (GOD_RECORD_AT_PUSH).
# Each state needs, in the same transaction:
# - the migrations 0001 to 0167 (before) or 0001 to 0168 (pushed) in supabase_migrations.schema_migrations;
# - schema public, as the snapshot generator's own render() gives it from staging, equal to the snapshot of that state in
#   the sections Types, Tables (columns, constraints, row-level security, policies, indexes, triggers, grants), Views,
#   Sequences and Functions (definitions and EXECUTE grants). Both states allow only the environment differences
#   (GRANT_PAIRS, rls_auto_enable and the Functions title with 1 name and 1 signature more). The header, Extensions and
#   Default privileges are printed, not compared: they hold the Supabase environment;
# - god_operations() alone of its names, with the body of that state, its header facts and no EXECUTE beyond the owner,
#   and the anchor v_old4 once (before) or v_new4 once (pushed);
#   0168 also changes god_not_owner_cause, god_not_owner_cause_text and god_raise_not_owner; the compare with the 0168
#   snapshot checks them. The 0167 snapshot holds them as 0167 left them.
# - every trigger in schema public enabled as the migrations set it: ALWAYS ('A') for TRIGGERS_ALWAYS, else 'O';
# - the event triggers exactly EVENT_TRIGGERS;
# - god_record, recomputed without any function of schema public: seq 1 to N, each entry hash and each link.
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
// Two snapshots: the schema at 0167 (schema.snapshot.sql at a0cfaec1f, a file that the guard writes from git and pins by
// sha256) and the schema at 0168 (schema.snapshot.sql of this tree, pinned by the app tree).
const SNAP = { before: readFileSync(process.env.PROBE_SNAPSHOT_0167, 'utf8'), after: readFileSync('supabase/schema.snapshot.sql', 'utf8') };
if (sha(SNAP.before) !== X.snapBefore || sha(SNAP.after) !== X.snapAfter) throw new Error('a snapshot is not the pinned file');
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
function schemaDiff(rendered, snapshot) {
  const a = sections(snapshot), b = sections(rendered), diffs = [], info = [];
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
// The allowed differences in both states: the environment differences, and the Functions title with 1 name and 1 signature
// more (rls_auto_enable). 0168 changes no function count.
const allowed = (F) => (d) => allowedEnv(d, F) || titlePlus(d, 1);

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
    return { ...rest, src_sha256: sha(src), def_sha256: sha(def), anchor_old: def.split(X.anchorOld).length - 1,
             anchor_new: def.split(X.anchorNew).length - 1 };
  });
  const [mig] = await q('select count(*)::int as n, max(version) as latest from supabase_migrations.schema_migrations');
  const [rec] = await q('select count(*)::bigint::text as n, min(seq)::text as lo, max(seq)::text as hi from god_record');
  const kinds = await q('select entry_kind, count(*)::int as n from god_record group by 1 order by 1');
  const gaps = await q(`select s::text from generate_series(1, coalesce((select max(seq) from god_record), 0)) s
                        where not exists (select 1 from god_record g where g.seq = s) order by s limit 20`);
  const [rls] = await q(`select relrowsecurity as rls, relforcerowsecurity as force_rls from pg_class where oid = 'public.god_record'::regclass`);
  const triggers = await q(TRIGGERS_SQL);
  const triggerBad = triggers.filter((t) => t.enabled !== (X.always.includes(`${t.table}.${t.name}`) ? 'A' : 'O'))
    .map((t) => `${t.table}.${t.name} is '${t.enabled}', expected '${X.always.includes(`${t.table}.${t.name}`) ? 'A' : 'O'}'`);
  for (const a of X.always) if (!triggers.some((t) => `${t.table}.${t.name}` === a)) triggerBad.push(`${a} is missing`);
  const rendered = await render(c, FILES);
  const schema = { before: schemaDiff(rendered, SNAP.before), after: schemaDiff(rendered, SNAP.after) };
  // verify_god_chain is called only when its definition is the one of the snapshots (0168 does not change it)
  const chain = [...schema.before.diffs, ...schema.after.diffs].some((d) => d.key === '-- verify_god_chain') ? { first_bad: 'not called' }
    : (await q('select verify_god_chain(null, null)::text as first_bad'))[0];
  const events = await q(`select evtname, evtevent, evtenabled, evttags, evtfoid::regprocedure::text as fn
    from pg_event_trigger order by 1`);
  const rlsAuto = (await q(`select pg_get_function_identity_arguments(p.oid) as args, pg_get_userbyid(p.proowner) as owner,
      p.prosecdef as security_definer, l.lanname as language, p.provolatile as volatility, p.proconfig as config,
      pg_get_function_result(p.oid) as result, p.proacl::text[] as acl, pg_get_functiondef(p.oid) as def
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace join pg_language l on l.oid = p.prolang
    where n.nspname = 'public' and p.proname = 'rls_auto_enable' order by 1`)).map(({ def, ...f }) => ({ ...f, def_sha256: sha(def) }));
  const ent = await entries();
  return { fns, mig, rec, kinds, gaps: gaps.map((g) => g.s), chain: chain.first_bad, rls, triggers, triggerBad, schema, ent, rlsAuto, events };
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
    console.log(`  sha256 of pg_get_functiondef ${f.def_sha256}; sha256 of the body ${f.src_sha256}; 0168 anchor v_old4 in the definition: ${f.anchor_old}; v_new4: ${f.anchor_new}`);
  }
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
  for (const [k, title] of [['before', 'schema.snapshot.sql at a0cfaec1f (0167)'], ['after', 'schema.snapshot.sql of this tree (0168)']]) {
    const D = F.schema[k];
    for (const d of D.diffs.filter((d) => d.key === '-- rls_auto_enable')) console.log(`sha256 of the rendered rls_auto_enable block ${d.block_sha256 ?? '(not only on staging)'}; pinned ${X.rlsDefSha} and ${X.rlsBlockSha}`);
    console.log(`schema public against ${title} (Types, Tables, Views, Sequences, Functions): ${D.diffs.length} difference(s)`);
    for (const d of D.diffs.slice(0, LIMIT)) console.log('  ' + JSON.stringify(d));
    console.log(`not compared (the Supabase environment: header, Extensions, Default privileges): ${D.info.length} difference(s)`);
    for (const d of D.info.slice(0, LIMIT)) console.log('  ' + JSON.stringify(d));
  }
}

// god_operations() as a migration left it: the body (0160 to 0167, or 0168), result, sql, immutable, search_path, not
// security definer, owner postgres, no EXECUTE beyond the owner (0150 revokes it from public, anon, authenticated, service_role)
function isDeclared(f, body) {
  const r = [];
  if (f.src_sha256 !== body) r.push(`body sha256 ${f.src_sha256} is not the pinned body (${body})`);
  if (f.result !== X.result) r.push(`result ${f.result}`);
  if (f.owner !== 'postgres') r.push(`owner ${f.owner}`);
  if (f.language !== 'sql' || f.volatility !== 'i' || f.security_definer) r.push('not sql, immutable, security invoker');
  if (JSON.stringify(f.config) !== JSON.stringify(['search_path=public'])) r.push(`config ${JSON.stringify(f.config)}`);
  if (f.default_acl || f.grants.length || f.anon || f.authenticated || f.service_role) r.push('EXECUTE beyond the owner');
  return r;
}

// The checks of one state: the migrations, schema public against its snapshot, the triggers, the event triggers, god_record.
function common(F, k, n, latest) {
  const r = [];
  if (!(F.mig.n === n && F.mig.latest === latest)) r.push(`the migrations are not 0001 to ${latest} (${F.mig.n} applied, latest ${F.mig.latest})`);
  for (const d of F.schema[k].diffs.filter((d) => !allowed(F)(d))) {
    r.push('schema differs from the snapshot: ' + JSON.stringify(d));
    if (d.key === '-- rls_auto_enable' && d.kind === 'only on staging') for (const x of rlsAutoReasons(F, d)) r.push('  ' + x);
  }
  for (const t of F.triggerBad) r.push('trigger: ' + t);
  if (JSON.stringify(F.events) !== JSON.stringify(X.events)) r.push('the event triggers are not the pinned list: ' + JSON.stringify(F.events));
  for (const e of F.ent.bad) r.push('god_record: ' + e);
  return r;
}

// before: staging at 0167 in the repaired state (the state that the repair guard calls "repaired").
// pushed: staging at 0168, with god_operations() as 0168 left it and nothing else different from the 0168 snapshot.
// 0168 also changes god_not_owner_cause, god_not_owner_cause_text and god_raise_not_owner;
// the compare with the 0168 snapshot checks them.
function classify(F) {
  const key = (f) => `${f.schema}.${f.name}(${f.args})`;
  const W = F.fns.find((f) => key(f) === 'public.god_operations()');
  const only = F.fns.length === 1 && W ? [] : [`the functions are not exactly god_operations(): ${F.fns.map(key).join(', ')}`];
  const before = [...common(F, 'before', 167, '0167'), ...only];
  if (W) for (const r of isDeclared(W, X.declared)) before.push('god_operations(): ' + r);
  if (W && (W.anchor_old !== 1 || W.anchor_new !== 0)) before.push(`god_operations() holds v_old4 ${W.anchor_old} times and v_new4 ${W.anchor_new} times, not 1 and 0`);
  const pushed = [...common(F, 'after', 168, '0168'), ...only];
  if (W) for (const r of isDeclared(W, X.declared0168)) pushed.push('god_operations(): ' + r);
  if (W && (W.anchor_old !== 0 || W.anchor_new !== 1)) pushed.push(`god_operations() holds v_old4 ${W.anchor_old} times and v_new4 ${W.anchor_new} times, not 0 and 1`);
  const state = !before.length ? 'before' : !pushed.length ? 'pushed' : 'other';
  return { state, before, pushed };
}

function report(C) {
  const tail = 'nothing else differs in the compared sections (Types, Tables, Views, Sequences, Functions), except the allowed environment differences';
  if (C.state === 'before') console.log('STATE: before, staging at 0167 in the repaired state (god_operations() with the 0160 body, its ACL and the 0168 anchor v_old4 once); ' + tail);
  else if (C.state === 'pushed') console.log('STATE: pushed, staging at 0168 (god_operations() with the 0168 body, its ACL and v_new4 once); ' + tail);
  else {
    console.log("STATE: other, neither staging at 0167 in the repaired state nor staging at 0168. Stephen's word of 11:51 +07 does not cover it.");
    for (const r of C.before.slice(0, LIMIT)) console.log('  not before: ' + r);
    for (const r of C.pushed.slice(0, LIMIT)) console.log('  not pushed: ' + r);
  }
}

// godchange-readback (PRG-3194, item ch01-admission-godchange-readback, revision v0.27.3 section 5): every god_record
// entry of an applied god_change of a users row whose fields name admitted_at or admitted_by. An applied act appends one
// entry: entry_kind 'act', operation 'god_change', subject_kind 'users', act_id the act (god_apply_act). The changed fields
// are the keys of p_fields (god_change(p_kind, p_id, p_fields, ...), and god_not_owner_cause reads p_args->'p_fields').
// The first source is the entry itself: its statement holds the act's arguments on the line "With: <canonical json>"
// (god_statement). The second source is god_acts.args, a cross-check: the two must agree. No id is printed; act_id and
// subject_id are printed only as a 12-character sha256 prefix.
const GODCHANGE_SQL = `with e as (
    select r.*, (substring(r.statement from E'\\nWith: ([^\\n]*)\\n'))::jsonb -> 'p_fields' as stmt_fields from god_record r
    where r.entry_kind = 'act' and r.operation = 'god_change' and r.subject_kind = 'users')
  select r.seq::text as seq, r.entry_kind, r.operation, r.subject_kind, r.occurred_at::text as occurred_at,
    a.created_at::text as act_created_at, a.state as act_state, a.id is not null as act_found,
    left(encode(sha256(convert_to(coalesce(r.act_id::text, ''), 'UTF8')), 'hex'), 12) as act_ref,
    left(encode(sha256(convert_to(coalesce(r.subject_id::text, ''), 'UTF8')), 'hex'), 12) as subject_ref,
    r.stmt_fields is not null as stmt_found,
    coalesce(r.stmt_fields ? 'admitted_at', false) as stmt_admitted_at,
    coalesce(r.stmt_fields ? 'admitted_by', false) as stmt_admitted_by,
    coalesce(a.args->'p_fields' ? 'admitted_at', false) as act_admitted_at,
    coalesce(a.args->'p_fields' ? 'admitted_by', false) as act_admitted_by
  from e r left join god_acts a on a.id = r.act_id
  order by r.seq`;
async function godchange() {
  const rows = (await q(GODCHANGE_SQL)).map((r) => ({ ...r,
    names_admitted_at: r.stmt_admitted_at || r.act_admitted_at, names_admitted_by: r.stmt_admitted_by || r.act_admitted_by }));
  const hits = rows.filter((r) => r.names_admitted_at || r.names_admitted_by);
  // the cross-check: an entry whose statement has no p_fields, or whose two sources do not agree
  const disagree = rows.filter((r) => !r.stmt_found || (r.act_found && (r.stmt_admitted_at !== r.act_admitted_at || r.stmt_admitted_by !== r.act_admitted_by)));
  const [head] = await q('select max(seq)::text as hi, count(*)::bigint::text as n from god_record');
  return { rows, hits, missing: rows.filter((r) => !r.act_found), disagree, head };
}
function showGodchange(G, F) {
  console.log(`\nGODCHANGE READBACK (in the same READ ONLY transaction)`);
  console.log(`god_record: ${G.head.n} entries, head seq ${G.head.hi}`);
  const same = F.rec.n === X.atPush.n && F.rec.lo === X.atPush.lo && F.rec.hi === X.atPush.hi &&
    JSON.stringify(F.kinds) === JSON.stringify(X.atPush.kinds) && F.ent.bad.length === 0 && F.ent.n === +X.atPush.n;
  console.log(same ? `god_record has the same ${X.atPush.n} entries (seq ${X.atPush.lo} to ${X.atPush.hi}, the same count per entry_kind, recompute 0 problems) as at the push of 0168, which adds no entry; so this read covers the record as it was before 0168`
    : `DIFFERENT: god_record is not as at the push of 0168 (${F.rec.n} entries, seq ${F.rec.lo} to ${F.rec.hi}, kinds ${JSON.stringify(F.kinds)}, recompute problems ${F.ent.bad.length}); this read does not cover only the record before 0168`);
  console.log(`applied god_change entries of a users row: ${G.rows.length}; without their god_acts row: ${G.missing.length}`);
  console.log(`of them, a change that names admitted_at or admitted_by: ${G.hits.length}`);
  for (const r of G.hits) console.log(`  seq ${r.seq}; entry_kind ${r.entry_kind}; operation ${r.operation}; subject kind ${r.subject_kind}; occurred_at ${r.occurred_at}; act created_at ${r.act_created_at}; act state ${r.act_state}; names ${[r.names_admitted_at && 'admitted_at', r.names_admitted_by && 'admitted_by'].filter(Boolean).join(' and ')}; act ref ${r.act_ref}; subject ref ${r.subject_ref}`);
  for (const r of G.missing) console.log(`  seq ${r.seq}: no god_acts row for act ref ${r.act_ref}; the guard cannot make the cross-check; it reads the statement`);
  console.log(`the statement's p_fields and god_acts.args agree: ${G.disagree.length === 0 ? 'yes' : 'NO'}`);
  for (const r of G.disagree) console.log(`  seq ${r.seq}: statement p_fields ${r.stmt_found ? 'read' : 'not found'}; statement names admitted_at ${r.stmt_admitted_at}, admitted_by ${r.stmt_admitted_by}; god_acts names admitted_at ${r.act_admitted_at}, admitted_by ${r.act_admitted_by}`);
  return same;
}

async function readOnly(title, extra) {
  await c.query('begin transaction read only');
  try {
    await c.query("set local statement_timeout = '60s'");
    console.log(`read only: ${(await q('show transaction_read_only'))[0].transaction_read_only}; session role ${(await q('select session_user::text as u'))[0].u}; at ${(await q('select now()::text as t'))[0].t}`);
    const F = await facts();
    show(F, title);
    if (extra) F.extra = await extra();
    return F;
  } finally { await c.query('rollback'); }
}

let code = 0;
await c.connect();
try {
  const F = await readOnly('READ', mode === 'godchange' ? godchange : null);
  const C = classify(F);
  report(C);
  if (mode === 'godchange') {
    if (C.state !== 'pushed') { console.log('RESULT: refused, the state is not "pushed"; the readback is not printed'); code = 1; }
    else {
      const same = showGodchange(F.extra, F);
      if (!same || F.extra.disagree.length) code = 1;   // a missing god_acts row is information only
      console.log(code === 0 ? 'RESULT: readback complete' : 'RESULT: readback printed, but the record is not as at the push or the statement and god_acts.args do not agree; see above');
    }
  }
  const want = { 'expect-before': 'before', 'expect-pushed': 'pushed' }[mode];
  if (want && C.state !== want) { console.log(`RESULT: refused, the state is not "${want}"`); code = 1; }
  else if (want) console.log(`RESULT: the state is "${want}"`);
} finally { await c.end(); }
// exitCode, not exit(): exit() can end the process before a long output to a pipe is written
process.exitCode = code;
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


def probe_pins(app, snap_before):
    """Offline: the pins agree with the two snapshots and with the migrations at EXPECTED_HEAD."""
    snap_after = (app / 'supabase/schema.snapshot.sql').read_text(encoding='utf-8')
    require(text_sha(snap_after) == SNAPSHOT_0168_SHA and text_sha(snap_before) == SNAPSHOT_0167_SHA, 'a snapshot is not the pinned file')
    snap = snap_before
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
    # the 0168 body: the 0160 body with v_old4 replaced by v_new4, as 0168 does it; the same header and ACL
    m0168 = (app / 'supabase/migrations' / NAME_0168).read_text(encoding='utf-8')
    require(text_sha(V_NEW4) == V_NEW4_SHA and m0168.count('v_old4 constant text := $a$' + V_OLD4 + '$a$;') == 1 and
            m0168.count('v_new4 constant text := $a$' + V_NEW4 + '$a$;') == 1, 'v_old4 or v_new4 is not in 0168 as pinned')
    head1, body1 = snapshot_function(snap_after, 'god_operations', 'FUNCTION public.god_operations()')
    require(head1 == head and body1 == body.replace(V_OLD4, V_NEW4) and text_sha(body1) == DECLARED_0168_BODY_SHA,
            'the god_operations of the 0168 snapshot is not the 0160 body with v_new4')
    require(snap_after.count('-- no EXECUTE beyond the owner: FUNCTION public.god_operations()\n') == 1, 'the 0168 snapshot ACL of god_operations changed')
    # the triggers enabled ALWAYS: replay every create, drop, enable and disable of a trigger in migration order
    state = {}
    stmt = re.compile(r'create\s+(?:or\s+replace\s+)?(?:constraint\s+)?trigger\s+(\w+)[^;]*?\son\s+(?:public\.)?(\w+)'
                      r'|drop\s+trigger\s+(?:if\s+exists\s+)?(\w+)\s+on\s+(?:public\.)?(\w+)'
                      r'|alter\s+table\s+(?:only\s+)?(?:public\.)?(\w+)\s+(enable|disable)(\s+always|\s+replica)?\s+trigger\s+(\w+)',
                      re.IGNORECASE)
    for f in sorted((app / 'supabase/migrations').glob('*.sql')):  # 0001 to 0168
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
    for one in (snap_before, snap_after):
        for table, old, new in GRANT_PAIRS:
            block = one.split('\nCREATE TABLE public.' + table + ' (\n', 1)[1].split('\n\n', 1)[0]
            require(one.count('\n' + old + '\n') == 1 and ('\n' + old) in ('\n' + block) and
                    old.endswith(' ON TABLE public.' + table + ' TO service_role;') and
                    new.endswith(' ON TABLE public.' + table + ' TO service_role;'), 'GRANT_PAIRS does not agree with a snapshot: ' + table)
    require(all(re.fullmatch(r'[0-9a-f]{64}', v) for v in (RLS_AUTO_ENABLE_DEF_SHA, RLS_AUTO_ENABLE_BLOCK_SHA)),
            'the rls_auto_enable pins are not sha256 values')
    require('\n-- rls_auto_enable\n' not in snap and '\n-- rls_auto_enable\n' not in snap_after, 'a snapshot has an rls_auto_enable block')
    # the entry hash helpers, the same in both snapshots
    require(all(snapshot_function(snap, n, 'FUNCTION public.' + n + '(r god_record)') ==
                snapshot_function(snap_after, n, 'FUNCTION public.' + n + '(r god_record)')
                for n in ('god_entry_canonical', 'god_entry_sha256')), 'an entry hash helper differs between the snapshots')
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
    snap = (app / 'supabase/schema.snapshot.sql').read_text(encoding='utf-8')   # the same in both snapshots (validate)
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
            local[BEFORE:] == list(FILES), 'local migrations are not exactly 0001 to 0168')
    for name, expected in FILES.items():
        require(digest(migrations / name) == expected, 'migration hash changed: ' + name)
    ca = app / 'supabase/prod-ca-2021.crt'
    require(digest(ca) == CA_SHA, 'CA hash changed')
    require(digest(app / 'supabase/config.toml') == CONFIG_SHA, 'config hash changed')
    require(CLI.is_file() and digest(CLI) == CLI_SHA, 'Supabase CLI binary missing or changed')
    snap_before = snapshot_0167(root)
    probe_pins(app, snap_before)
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
    return {'snap_before': snap_before, 'root': root, 'app': app, 'ca': ca, 'env': env, 'node_url': base, 'password': password,
            'secrets': secret_pattern(secrets), 'cli_url': cli_url}


def secret_pattern(secrets):
    # longest first, so that a form which holds a shorter form is replaced whole
    return re.compile('|'.join(re.escape(s) for s in sorted(secrets, key=len, reverse=True)), re.IGNORECASE)


def redact(ctx, text):
    return ctx['secrets'].sub('[REDACTED]', text)


def save_report(ctx, report, prefix, what):
    # A vitest report goes into the evidence folder only after the redaction.
    # The guard refuses to save it if a form of the secret is still in it.
    # The name keeps the SHA-256 of the file as it was in tests/reports.
    # A report that is not valid UTF-8 is not saved, for the same reason as a withheld line in run().
    if not report.exists():
        return
    try:
        text = redact(ctx, report.read_bytes().decode('utf-8'))
    except UnicodeDecodeError:
        raise Refusal(what + ' is not valid UTF-8; it is not saved')
    require(not ctx['secrets'].search(text), what + ' still holds a secret after redaction')
    saved = Path(__file__).parent / (prefix + digest(report) + '.json')
    if not saved.exists():
        saved.write_bytes(text.encode('utf-8'))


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


def snapshot_0167(root):
    """schema.snapshot.sql at a0cfaec1f, read from git (not from the tree), pinned by blob id and sha256."""
    require(subprocess.run(['git', '-C', str(root), 'merge-base', '--is-ancestor', SNAPSHOT_0167_COMMIT, 'HEAD'],
                           env={**os.environ, 'GIT_OPTIONAL_LOCKS': '0'}).returncode == 0, 'a0cfaec1f is not an ancestor of HEAD')
    require(git(root, 'rev-parse', SNAPSHOT_0167_COMMIT + ':app/supabase/schema.snapshot.sql') == SNAPSHOT_0167_BLOB,
            'the 0167 snapshot blob changed')
    data = subprocess.check_output(['git', '-C', str(root), 'cat-file', 'blob', SNAPSHOT_0167_BLOB],
                                   env={**os.environ, 'GIT_OPTIONAL_LOCKS': '0'})
    require(sha256(data).hexdigest() == SNAPSHOT_0167_SHA, 'the 0167 snapshot is not the pinned file')
    return data.decode('utf-8')


def at_before(ctx):
    want = [(f'{i:04d}', f'{i:04d}') for i in range(1, BEFORE + 1)] + [(n[:4], '') for n in FILES]
    require(listed(ctx) == want, 'staging is not at 0167 with only 0168 pending')
    print('AT 0167: 0001 to 0167 local = remote, only 0168 pending', flush=True)


def at_after(ctx):
    want = [(f'{i:04d}', f'{i:04d}') for i in range(1, AFTER + 1)]
    require(listed(ctx) == want, 'staging is not at 0168 with nothing pending')
    print('AT 0168: 0001 to 0168 local = remote, nothing pending', flush=True)


def exact_dry_run(ctx):
    out = cli(ctx, 'db', 'push', '--dry-run', '--skip-vault')
    names = re.findall(r'\b\d{4}_[A-Za-z0-9_]+\.sql\b', out)
    require(names == list(FILES), 'dry run did not list exactly 0168')
    print('EXACT DRY RUN: 1/1 reviewed file, 0168 only', flush=True)


def probe(ctx, env, mode):
    expr, settings = canonical_parts(ctx['app'])
    expect = {'declared': DECLARED_BODY_SHA, 'declared0168': DECLARED_0168_BODY_SHA, 'result': DECLARED_RESULT,
              'anchorOld': V_OLD4, 'anchorNew': V_NEW4, 'snapBefore': SNAPSHOT_0167_SHA, 'snapAfter': SNAPSHOT_0168_SHA,
              'always': TRIGGERS_ALWAYS, 'canonicalExpr': expr, 'canonicalSettings': settings,
              'grantPairs': GRANT_PAIRS, 'rlsDefSha': RLS_AUTO_ENABLE_DEF_SHA, 'rlsBlockSha': RLS_AUTO_ENABLE_BLOCK_SHA,
              'rlsFacts': RLS_AUTO_ENABLE_FACTS, 'events': EVENT_TRIGGERS, 'atPush': GOD_RECORD_AT_PUSH}
    # the 0167 snapshot goes to the node child in a private temporary file, removed after the read
    with tempfile.TemporaryDirectory() as tmp:
        path = Path(tmp) / 'schema.snapshot.0167.sql'
        path.write_bytes(ctx['snap_before'].encode('utf-8'))
        run(ctx, ['node', '--input-type=module', '-e', PROBE_SCRIPT],
            env={**env, 'PROBE_MODE': mode, 'PROBE_EXPECT': json.dumps(expect), 'PROBE_SNAPSHOT_0167': str(path)})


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
    elif mode == 'godchange-readback':
        at_after(ctx)                       # read only
        probe(ctx, env, 'expect-pushed')    # read only: refuse unless the state is "pushed"
        probe(ctx, env, 'godchange')        # one READ ONLY transaction: the state again, and the readback
    elif mode == 'suite':
        at_after(ctx)                       # read only, before anything is written: the suite runs only on staging at 0168
        probe(ctx, env, 'expect-pushed')    # read only: and only in the state "pushed"
        report = ctx['app'] / 'tests/reports/vitest.json'
        save_report(ctx, report, 'previous-vitest-', 'the earlier vitest report')
        failure = None
        try:
            run(ctx, ['npm', 'test', '--', '--no-file-parallelism'], env=env)
        except Refusal as e:
            failure = e                     # the read after the suite runs also when tests fail
        # The report of this run, saved by the same rule as the earlier one. A refusal here is reported with the suite result.
        try:
            save_report(ctx, report, 'suite-vitest-', 'the vitest report of this run')
        except Refusal as e:
            failure = Refusal(str(e) + ('; the suite also failed: ' + str(failure) if failure else ''))
        # The tests now pin what they change. The state must stay "pushed". If it does not, the guard reports it and
        # refuses; it repairs nothing.
        print('AFTER THE SUITE: the read again (read only)', flush=True)
        try:
            probe(ctx, env, 'expect-pushed')
        except Refusal:
            # The probe printed STATE other (or before). Report it with the suite result; do not repair.
            raise Refusal('after the suite the state is not "pushed"; nothing is repaired'
                          + ('; the suite also failed: ' + str(failure) if failure else ''))
        if failure:
            raise failure
    elif mode == 'postcheck':
        at_after(ctx)                       # read only: 0001 to 0168 local = remote, nothing pending
        probe(ctx, env, 'expect-pushed')    # read only: refuse unless the state is "pushed"
    elif mode in ('dry-run', 'push'):
        at_before(ctx)                      # read only: 0001 to 0167 local = remote, only 0168 pending
        probe(ctx, env, 'expect-before')    # read only: refuse unless staging is at 0167 in the repaired state
        exact_dry_run(ctx)
        if mode == 'push':
            validate()                      # check again immediately before mutation
            at_before(ctx)                  # and the remote state again, read only
            probe(ctx, env, 'expect-before')
            try:
                cli(ctx, 'db', 'push', '--yes', '--skip-vault')
            except Refusal:
                # Show the state after the failed push in the evidence (read only), then refuse.
                print('PUSH FAILED: migration list after it, read only:', flush=True)
                try:
                    cli(ctx, 'migration', 'list')
                except Refusal as listing:
                    print('the list after the failed push also failed: ' + str(listing), flush=True)
                raise
            at_after(ctx)                   # read only: 0001 to 0168 local = remote
            probe(ctx, env, 'expect-pushed')


if __name__ == '__main__':
    try:
        main()
    except Refusal as e:
        print('REFUSED: ' + str(e), file=sys.stderr)
        sys.exit(3)
