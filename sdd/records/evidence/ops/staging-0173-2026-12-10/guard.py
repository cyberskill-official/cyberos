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
# EXPECTED_HEAD is the head of PR #688. EXPECTED_HEAD adds migrations 0172 and 0173. It adds no other migration after 0171.
# The guard pushes the two files in one push.
# Authorization (DEC-066): Stephen's word of 2026-12-09 20:43 +07. He chose the recommended option "Cho phép trước
# (Recommended)" in AskUserQuestion. It allows each staging push of a new migration until Gate 2. It has four conditions:
# - The migration is merged into impl/first-wave.
# - The push runs through a guard. An independent review finds 0 high and 0 medium findings in that guard.
# - The run stops at once when a state is wrong.
# - The coordinator reports each result.
# It does not allow a push to production.
# The guard runs at EXPECTED_HEAD. The push runs only after PR #688 merges. command.txt checks that the app tree of the merge
# commit is EXPECTED_TREE. In dry-run and push, merged_check() checks that the merged 0172 and 0173 files are the pinned files.
# Staging holds 0001 to 0171 since the guarded push of 2026-12-10 (../staging-0171-2026-12-10/). Its postcheck.txt read the
# state "pushed" of that guard: the 0171 snapshot, except rls_auto_enable and the Functions title, no EXECUTE on
# move_org_admin beyond the owner, and no forbidden service_role privilege. This guard pushes only from that state ("before")
# and only when the dry run lists exactly 0172 and 0173.
# 0172 adds one function, agent_account_not_current_detail, with EXECUTE for service_role only. 0172 and 0173 replace seven
# functions and keep their grants. The snapshot of each state holds the grants of that state. Thus no state of this guard
# allows a GRANT difference from its own snapshot.
EXPECTED_HEAD = '71b38d3b8f3fd0b7590c5e2286ee049221355715'
EXPECTED_TREE = '5cd026d672f6f51a304e6d8cac25a9c47a363426'
EXPECTED_BRANCH = 'impl/staging-0173-2026-12-10-run'   # a worktree branch at that commit, no commit of its own while the guard runs
STAGING_REF = 'aizqfuyuyghzzwgyiffm'
HOST = 'aws-0-ap-southeast-1.pooler.supabase.com'
# the reviewed migrations and their SHA-256 at that commit (two lists, so the secret scan reads no file name as a key)
NAMES = ['0172_agent_account_refusals.sql', '0173_revoke_credential_refusals.sql']
PINS = ['361910bdaa3d2b32f34d0a0de130716058fda723624ef9d50cccaf50d51a84bb',
        'b52e96f2f3cab0b3600ca97bf59eae87a0b5143c55a4d517e5303bcb37ae6678']
FILES = dict(zip(NAMES, PINS))
BEFORE = 171   # staging must hold 0001 to 0171 before the push; any other state is refused (no other migration is authorized)
AFTER = 173    # and 0001 to 0173 after it
# The schema at 0171 is schema.snapshot.sql at 220d7b07b. 220d7b07b is the PR #687 merge.
# 220d7b07b is an ancestor of EXPECTED_HEAD. The 0171 guard pinned this snapshot (its SNAPSHOT_0171_SHA).
# The guard reads this blob from git. The guard writes no file of the tree.
# The schema at 0173 is schema.snapshot.sql of EXPECTED_HEAD.
# Between the two commits, these files of supabase/ and scripts/ changed: 0172, 0173, the snapshot,
# supabase/privilege-catalog.ts (moved from tests/), scripts/privilege-catalog.mjs (the catalog path and the check of the
# catalog file), its .d.mts, scripts/privilege-catalog-json.mjs and scripts/readonly-checks.mjs (comments only).
# The four helpers of privilege-catalog.mjs that the probe imports did not change. This was checked when the guard was made.
SNAPSHOT_0171_COMMIT = '220d7b07b1319ff5b11bf44a13a755dd8437cd5d'
SNAPSHOT_0171_BLOB = 'fc6810540e30c614c4429fd8dbb5f2b8c79a3c15'
SNAPSHOT_0171_SHA = '2220461563bf2267a2643eed9caf4016f61613a0e1882d7dd3c18fa37134b57f'
SNAPSHOT_0173_SHA = 'c51cc6db0602740e2a7df1f5986d7c8a65ed01009d904135df6ab2c655f4878c'
# The 0171 and 0173 snapshots, from 0172 and 0173 applied to the 0171 schema. snapshot_parts() splits a snapshot into the
# lines before the function blocks, the function blocks (each from its '-- name' line to the next one), and the lines after.
# The two snapshots differ in exactly these places, and in no other place:
# - two lines before the function blocks: the header line that counts the migrations, and the Functions title (1 name and
#   1 signature more);
# - the blocks of SNAPSHOT_BLOCKS: each old block and each new block has the pinned sha256. A block with no old sha256 is
#   new. Each new block follows the block of the name before it in the list of names. No block is removed.
# The lines after the function blocks are the same.
SNAPSHOT_LINES = [
    ('-- Migrations applied in order to an empty database: 171 files, 0001_schema_v0_people_and_drafts.sql … 0171_move_org_admin_no_service_role.sql.',
     '-- Migrations applied in order to an empty database: 173 files, 0001_schema_v0_people_and_drafts.sql … 0173_revoke_credential_refusals.sql.'),
    ('-- Functions (451 names, 465 signatures): final definitions after all migrations',
     '-- Functions (452 names, 466 signatures): final definitions after all migrations'),
]
SNAPSHOT_BLOCKS = {
    '-- add_member': ('18faa83693c28d697b08fce609e55bc795c06b57ae34db631800925c5192c878', 'dee41457cc612dfea4756552b4975cf4185797c7a41f56d11f09d7f3a0625526'),
    '-- agent_account_not_current_detail': (None, 'a8a1a21cea43f30065884533645fb271fca229930aa77228aaa416f3bac37b6c'),
    '-- create_inference_request': ('2f5472e7b63b335985b8331b6c29bf517676e97faef741bde58c4bacf00bbe30', 'bd9809f2ba9ae5df300389028c3195e27b79a23ebe1b607bdc9216056b3fe705'),
    '-- god_rule_texts': ('a0a30956c36f7d65dcfca8ebbc59d54a6b7ca00bde9ad8345e7f6603e9853855', '2ef5e51a7f578a95e4bdba9e60adafbcb3ef9b52d80390475ce568bcbdd98bca'),
    '-- job_held — 2 overloads': ('295be54b38ef6aad1b49b63f2c4efe434d8ccb6ac86a39f56f6d2f93b66baf5d', 'aa8277ee1667b430d7ee73cc8d65f49d5c29b87407b1cc21c2dec37ccd0570fe'),
    '-- job_renew — 2 overloads': ('21676855363ab6f1a21585b84c784ebfc656d8810623b0ca0809779743c6d99e', 'be531ff2f9190f3a7857b45e47e7f93ca713164d490819b170a76a49d5057d7b'),
    '-- revoke_paired_credential': ('de3090df555d87972bbb1bcb2b08069ac1d669464cd330fd5d4f4de99ca39673', 'a78b60dd7978e8554999f34b32e96f7e9a319df8770a6c678e4275fc5e781432'),
    '-- role_holder_person_only': ('0ebc0f5e30c88a8f76769ebaa43398e0bf2d67f27bba671e48febeb9f132c53c', 'd374028aec494563d3bb68894760f84f7fc96712717bc01d4eb8f7a26fb5fa3d'),
}
# The one EXECUTE line of the new function. A replaced block keeps the EXECUTE lines of its old block.
DETAIL_GRANT = 'GRANT EXECUTE ON FUNCTION public.agent_account_not_current_detail(p_user uuid) TO service_role;'
# The lines of each migration that start in column 1 and are not comments, in order. They show the statements of the file:
# 0172 creates agent_account_not_current_detail, revokes its EXECUTE from public, anon and authenticated, grants it to
# service_role, patches add_member, job_held, job_renew and god_rule_texts (one do block), replaces role_holder_person_only,
# and patches create_inference_request (one do block). 0173 replaces revoke_paired_credential and patches god_rule_texts.
MIGRATION_TOP = {
    '0172_agent_account_refusals.sql': [
        'create or replace function agent_account_not_current_detail(p_user uuid) returns text',
        'language sql stable security definer set search_path = public as $$', '$$;',
        'revoke execute on function agent_account_not_current_detail(uuid) from public, anon, authenticated;',
        'grant execute on function agent_account_not_current_detail(uuid) to service_role;',
        'do $patch$', 'declare', 'begin', 'end $patch$;',
        'create or replace function role_holder_person_only() returns trigger',
        'language plpgsql set search_path = public as $$', 'declare v_detail text;', 'begin', 'end $$;',
        'do $patch$', 'declare', 'begin', 'end $patch$;'],
    '0173_revoke_credential_refusals.sql': [
        'create or replace function revoke_paired_credential(p_credential uuid, p_actor uuid, p_request_id uuid) returns jsonb',
        'language plpgsql security definer set search_path = public as $$',
        'declare v_resp jsonb; v_person uuid; c paired_credentials;', 'begin', 'end $$;',
        'do $patch$', 'declare', 'begin', 'end $patch$;'],
}
# The functions that the probe reads by name (FACTS_SQL), with their facts in both states:
# - move_org_admin as 0171 left it: one signature (MOVE_ARGS), owner postgres, SECURITY DEFINER, no EXECUTE beyond the owner;
#   no role can call it. Its two callers (MOVE_CALLERS) are SECURITY DEFINER and owned by postgres.
# - revoke_paired_credential: one signature (REVOKE_ARGS), owner postgres, SECURITY DEFINER, EXECUTE for service_role only
#   (0164); 0173 keeps the grant.
# - agent_account_not_current_detail: in "before", no function of this name. In "pushed", one signature (DETAIL_ARGS), owner
#   postgres, SECURITY DEFINER, EXECUTE for service_role only; anon and authenticated cannot call it.
MOVE_SIGNATURE = 'FUNCTION public.move_org_admin(p_to uuid, p_method text, p_actor uuid, p_request_id uuid)'
MOVE_ARGS = 'p_to uuid, p_method text, p_actor uuid, p_request_id uuid'
MOVE_CALLERS = ['hand_over_org_admin', 'recover_owner']
REVOKE_ARGS = 'p_credential uuid, p_actor uuid, p_request_id uuid'
DETAIL_ARGS = 'p_user uuid'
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
MODES = {'validate', 'list', 'dry-run', 'push', 'postcheck', 'readonly', 'suite-file'}
# The test steps of the suite-file mode, in this order, one at a time: (file, vitest arguments, the exact vitest counts of
# the 'Tests' line). Each runs in remote mode: STAGING_DATABASE_URL is set only in its child's environment. npx --no refuses
# to download a package; vitest comes from app/node_modules (npm ci of the pinned lock). Each step needs exactly 1 test file
# passed and exactly its counts: a filter that matches other tests, a test that fails, is a todo or does not run refuses
# (require_counts). This closes the open low La of the 0171 guard: step 2 has its count too.
# - Step 1, tests/api/paired_credentials.test.ts, all of it: 0173 (the refusals of revoke_paired_credential in their order,
#   line 108) and 0170 (a revocation during a maintenance window). 28 tests: its 3 real-Postgres tests
#   (it.skipIf(!STAGING_DATABASE_URL)) run only in remote mode. Locally (PGlite) 25 pass and 3 skip.
# - Step 2, tests/agent_membership.test.ts, only the 9 tests of 0172 that grant no GOD (-t AGENT_FILTER; 24 of its 33 tests
#   skip, in PGlite and in remote mode): add_member and the memberships trigger (lines 136, 159, 169 and 201), and
#   create_inference_request, job_held and job_renew (lines 371, 386, 395, 407 and 418). The filter leaves out the test at
#   line 399: it calls grant_god, which appends to god_record.
# - Step 3, tests/service_role_grants.test.ts, all of it: 10 pass and 4 skip (it.skipIf(!LOCAL)) in remote mode, as on
#   2026-12-10 (../staging-0171-2026-12-10/suite-file.txt).
# What the steps write on staging:
# - Each file, when it opens (tests/db.ts open()): one reset. The reset truncates the public tables, except
#   schema_migrations, the module declaration tables and the GOD record (which refuses TRUNCATE). Then it inserts the
#   org_policy row 1 if it is not there.
# - paired_credentials.test.ts: synthetic rows in public tables (persons, pairings, credentials, request_log rows), which the
#   next reset removes. It appends nothing to god_record (the 0170 run read 428 entries before and after it).
# - agent_membership.test.ts with the filter: synthetic rows in public tables (persons, projects, service identities and their
#   credentials, memberships, drafts, conversations, profiles, inference jobs), which the next reset removes. Its fixture
#   acts are in withRollback transactions, which roll back. It grants and revokes no GOD, so it appends nothing to god_record.
# - service_role_grants.test.ts: its tests write only inside withRollback transactions, which roll back.
AGENT_FILTER = 'agent:account_not_current|agent_needs_god|profile_unavailable|C-06-membership|job_held and job_renew'
SUITE_STEPS = [('tests/api/paired_credentials.test.ts', [], {'passed': 28}),
               ('tests/agent_membership.test.ts', ['-t', AGENT_FILTER], {'passed': 9, 'skipped': 24}),
               ('tests/service_role_grants.test.ts', [], {'passed': 10, 'skipped': 4})]
SUITE_FILES = [name for name, _, _ in SUITE_STEPS]
ANSI = re.compile(r'\x1b\[[0-9;]*m')
VITEST_TESTS = re.compile(r'^\s*Tests\s+(.+?)\s+\((\d+)\)\s*$')
VITEST_FILES = re.compile(r'^\s*Test Files\s+(.+?)\s+\((\d+)\)\s*$')


def vitest_counts(out):
    """The counts of the one 'Test Files' and the one 'Tests' summary line of a vitest run (colors removed).
    It refuses when a line is missing, is there twice, or has a part that is not '<n> <word>'."""
    lines = [ANSI.sub('', line) for line in out.split('\n')]
    counts = []
    for pattern, what in ((VITEST_FILES, 'Test Files'), (VITEST_TESTS, 'Tests')):
        found = [pattern.match(line) for line in lines if pattern.match(line)]
        require(len(found) == 1, 'the vitest output has ' + str(len(found)) + ' "' + what + '" summary lines, not 1')
        parts = [p.strip() for p in found[0].group(1).split('|')]
        require(all(re.fullmatch(r'\d+ [a-z]+', p) for p in parts), 'the vitest "' + what + '" line has another shape')
        c = {p.split(' ')[1]: int(p.split(' ')[0]) for p in parts}
        require(len(c) == len(parts) and sum(c.values()) == int(found[0].group(2)), 'the vitest "' + what + '" counts do not add up')
        counts.append(c)
    return counts[0], counts[1]


def require_counts(out, want):
    """Exactly one test file passed, and the 'Tests' counts are exactly want (no other kind, no other number)."""
    files, tests = vitest_counts(out)
    require(files == {'passed': 1}, 'vitest test files: ' + json.dumps(files) + ', not 1 passed')
    require(tests == want, 'vitest tests: ' + json.dumps(tests) + ', not exactly ' + json.dumps(want))
# The four privileges that service_role never holds on a public table. The one declaration is
# SERVICE_ROLE_FORBIDDEN_TABLE_PRIVILEGES in app/scripts/privilege-catalog.mjs; validate checks this copy against it.
# The probe does not use this copy: it imports the helpers of privilege-catalog.mjs.
FORBIDDEN = ['MAINTAIN', 'REFERENCES', 'TRIGGER', 'TRUNCATE']
# god_operations() at 0168 to 0173: the 0160 body with v_old4 replaced by v_new4 (0168). 0169 to 0173 do not change it.
# The 0168 guard pinned this body (DECLARED_0168_BODY_SHA), and the 0168 to 0171 guards read it on staging in their postchecks.
DECLARED_BODY_SHA = '7d6fb297e0e650e46b9f8e0cce5c328ae234ff359ae80432e5320aadf29e3b1e'
DECLARED_RESULT = ('TABLE(name text, fn text, subject_kind text, id_arg text, kind_arg text, change text, effect text, '
                   'undo text)')
V_OLD4 = ("'The record changes in place: the person is admitted again on the Organization screen; "
          "the GOD record keeps the fingerprint of what was there before.'")
V_OLD4_SHA = '52edb6f11d04a0f78aa094957bc8f4bb2da32808921372593e63699d8d4deb83'
V_NEW4 = ("'The record changes in place: the organization owner''s admit act admits the person again, and the revoked "
          "paired credentials stay revoked; the GOD record keeps the fingerprint of what was there before.'")
V_NEW4_SHA = '988184550a8e80597cd136bacc865238229b6e797bd5b5ce5b0cf8a8e27b584e'
# The triggers, the entry hash and the environment allow-list below are those of the 0168 to 0171 guards, with the same values.
# The triggers that the migrations enable ALWAYS (0146 lines 93 and 94, 0148 line 262, 0149 line 98). validate checks
# this list against every enable or disable statement of the migrations (0001 to 0173); all other triggers end enabled ('O').
TRIGGERS_ALWAYS = ['god_acts.god_acts_guard', 'god_record.god_record_no_change', 'god_record.god_record_no_truncate']
# The entry hash as the migrations define it: god_entry_sha256(r) = canonical_sha256(god_entry_canonical(r)), and
# canonical_sha256(p) = encode(sha256(convert_to(p::text, 'UTF8')), 'hex'). The pinned bodies of the snapshot:
CANONICAL_BODY_SHA = '3af088e0cb2670e5f9f9b9d8b12f053763c52a0160d74703b929da5686ab036b'
CANONICAL_HEAD_SHA = 'b8a8f9555f0f7c0196d8fccad5adf9ab167154cf9de122c24e8dd11fcafa0ec3'
ENTRY_SHA_BODY = '\n  select canonical_sha256(god_entry_canonical(r))\n'
CANONICAL_SHA_BODY = "\n  select encode(sha256(convert_to(p::text, 'UTF8')), 'hex');\n"
# The Supabase platform function rls_auto_enable, only on staging. It is allowed in both states only when the sha256 of its
# pg_get_functiondef and the sha256 of its rendered snapshot block (the definition and its GRANT lines) are these values.
# The values and the header facts are from probe-read with guard a7197907 (probe-read-3.txt). The 0169, 0170 and 0171
# postchecks read the same values. The facts are checked one by one too, so that a difference is named, not only seen as another hash.
RLS_AUTO_ENABLE_DEF_SHA = 'dd9ce3fd3905d621611cf0ea2e7591bada6d61f827445cfa2afe27e69b03f271'
RLS_AUTO_ENABLE_BLOCK_SHA = 'a278279793c09ca21bb772cfdd8b64f5c7367ccea965ece436a9242a0bbe640c'
RLS_AUTO_ENABLE_FACTS = {'args': '', 'owner': 'postgres', 'security_definer': True, 'language': 'plpgsql',
                         'volatility': 'v', 'config': ['search_path=pg_catalog'], 'result': 'event_trigger',
                         'acl': ['postgres=X/postgres', 'service_role=X/postgres']}
# The event triggers of staging (all schemas), exactly as probe-read with guard 6295a79b read them (probe-read-5.txt,
# lines 54 to 60), in the order of evtname. The 0169 to 0171 postchecks read the same list. Both states require exactly this list.
# ensure_rls calls rls_auto_enable.
EVENT_TRIGGERS = [
    {'evtname': 'ensure_rls', 'evtevent': 'ddl_command_end', 'evtenabled': 'O', 'evttags': ['CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO'], 'fn': 'rls_auto_enable()'},
    {'evtname': 'issue_graphql_placeholder', 'evtevent': 'sql_drop', 'evtenabled': 'O', 'evttags': ['DROP EXTENSION'], 'fn': 'set_graphql_placeholder()'},
    {'evtname': 'issue_pg_cron_access', 'evtevent': 'ddl_command_end', 'evtenabled': 'O', 'evttags': ['CREATE EXTENSION'], 'fn': 'grant_pg_cron_access()'},
    {'evtname': 'issue_pg_graphql_access', 'evtevent': 'ddl_command_end', 'evtenabled': 'O', 'evttags': ['CREATE EXTENSION'], 'fn': 'grant_pg_graphql_access()'},
    {'evtname': 'issue_pg_net_access', 'evtevent': 'ddl_command_end', 'evtenabled': 'O', 'evttags': ['CREATE EXTENSION'], 'fn': 'grant_pg_net_access()'},
    {'evtname': 'pgrst_ddl_watch', 'evtevent': 'ddl_command_end', 'evtenabled': 'O', 'evttags': None, 'fn': 'pgrst_ddl_watch()'},
    {'evtname': 'pgrst_drop_watch', 'evtevent': 'sql_drop', 'evtenabled': 'O', 'evttags': None, 'fn': 'pgrst_drop_watch()'},
]
# The read. Node reads staging through scripts/pg-connect.mjs.
# The connection uses TLS verify-full with the pinned CA. The password comes only from PGPASSWORD.
# The read is one READ ONLY transaction. The script prints hashes and catalog facts. It never prints a function body.
# The script has two parts. PROBE_LIB holds the comparison and the classification. PROBE_LIB makes no connection.
# Thus guard_offline_test.py runs PROBE_LIB against fixtures. PROBE_MAIN connects and reads.
# The guard sends one of three values of PROBE_MODE:
# - expect-before and expect-pushed: print the facts and the state. Exit 1 unless the state is that state.
# - grants: print only the service_role privilege facts. Exit 1 when service_role can get a forbidden privilege.
# Each state needs, in the same transaction:
# - the migrations 0001 to 0171 (before) or 0001 to 0173 (pushed) in supabase_migrations.schema_migrations;
# - schema public, as the snapshot generator's own render() gives it from staging, equal to the snapshot of that state in
#   the sections Types, Tables (columns, constraints, row-level security, policies, indexes, triggers, grants), Views,
#   Sequences and Functions (definitions and EXECUTE grants). Both states allow only rls_auto_enable and the Functions title
#   with 1 name and 1 signature more. No GRANT difference from the snapshot of the state is allowed.
#   The header, Extensions and Default privileges are printed, not compared: they hold the Supabase environment;
# - god_operations() alone of its names, with the 0168 body, its header facts, no EXECUTE beyond the owner and v_new4 once;
# - move_org_admin, its callers, revoke_paired_credential and agent_account_not_current_detail as FACTS above says;
# - every trigger in schema public enabled as the migrations set it: ALWAYS ('A') for TRIGGERS_ALWAYS, else 'O';
# - the event triggers exactly EVENT_TRIGGERS;
# - god_record, recomputed without any function of schema public: seq 1 to N, each entry hash and each link;
# - service_role holds none of the four privileges on a public relation. This includes a direct grant, PUBLIC, ownership
#   and a role membership (pg_maintain, for example). No default privilege outside the platform owner gives them.
#   has_table_privilege does not see a membership without INHERIT. With SET, service_role can still take the privileges of
#   that role. Thus each state also needs these two facts:
#   - service_role is not a member of pg_maintain.
#   - No role of service_role (with or without INHERIT) owns a public relation or holds a forbidden privilege on one.
PROBE_LIB = r'''
const { createHash } = await import('node:crypto');
const X = JSON.parse(process.env.PROBE_EXPECT);
const sha = (t) => createHash('sha256').update(t, 'utf8').digest('hex');
const LIMIT = 200;   // the most differences printed per list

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
// rls_auto_enable only on staging, one function, with the pinned definition and block.
function rlsOnly(d, F) {
  return d.section === 'Functions' && d.key === '-- rls_auto_enable' && d.kind === 'only on staging' && rlsAutoReasons(F, d).length === 0;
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
// The schema checks of one state. before: against the 0171 snapshot. pushed: against the 0173 snapshot. Each state allows
// only rls_auto_enable and the Functions title with 1 more than its snapshot (rls_auto_enable is 1 name and 1 signature).
// No GRANT difference from the snapshot of the state is allowed: the EXECUTE grant of agent_account_not_current_detail is
// only in the 0173 snapshot.
function schemaReasons(F, state) {
  const D = F.schema[state], r = [];
  const ok = (d) => rlsOnly(d, F) || titlePlus(d, 1);
  for (const d of D.diffs.filter((d) => !ok(d))) {
    r.push('schema differs from the snapshot: ' + JSON.stringify(d));
    if (d.key === '-- rls_auto_enable' && d.kind === 'only on staging') for (const x of rlsAutoReasons(F, d)) r.push('  ' + x);
  }
  return r;
}

// god_operations() as 0168 left it (0169 to 0173 do not change it): the body, result, sql, immutable, search_path, not security
// definer, owner postgres, no EXECUTE beyond the owner (0150 revokes it from public, anon, authenticated, service_role)
function isDeclared(f) {
  const r = [];
  if (f.src_sha256 !== X.declared) r.push(`body sha256 ${f.src_sha256} is not the pinned body (${X.declared})`);
  if (f.result !== X.result) r.push(`result ${f.result}`);
  if (f.owner !== 'postgres') r.push(`owner ${f.owner}`);
  if (f.language !== 'sql' || f.volatility !== 'i' || f.security_definer) r.push('not sql, immutable, security invoker');
  if (JSON.stringify(f.config) !== JSON.stringify(['search_path=public'])) r.push(`config ${JSON.stringify(f.config)}`);
  if (f.default_acl || f.grants.length || f.anon || f.authenticated || f.service_role) r.push('EXECUTE beyond the owner');
  if (f.anchor_old !== 0 || f.anchor_new !== 1) r.push(`holds v_old4 ${f.anchor_old} times and v_new4 ${f.anchor_new} times, not 0 and 1`);
  return r;
}

// One function of F.facts by name: exactly one signature with these arguments, owner postgres, SECURITY DEFINER, not the
// built-in default ACL, no EXECUTE for anon or authenticated, the grants beyond the owner exactly `grants`, and service_role
// can call it exactly when `serviceRole` is true.
function oneFunction(F, name, args, grants, serviceRole) {
  const r = [], M = F.facts.filter((f) => f.name === name);
  if (M.length !== 1) return [`${M.length} functions named ${name} in schema public, not 1`];
  const m = M[0];
  if (m.args !== args) r.push(`${name} arguments ${m.args}`);
  if (m.owner !== 'postgres' || !m.security_definer) r.push(`${name} owner ${m.owner}, security definer ${m.security_definer}`);
  if (m.default_acl) r.push(`${name} has the built-in default ACL (EXECUTE to PUBLIC)`);
  if (m.anon || m.authenticated) r.push(`${name} execute: anon ${m.anon}, authenticated ${m.authenticated}`);
  if (JSON.stringify(m.grants) !== JSON.stringify(grants)) r.push(`${name} grants beyond the owner ${JSON.stringify(m.grants)}, expected ${JSON.stringify(grants)}`);
  if (m.service_role !== serviceRole) r.push(`${name} execute: service_role ${m.service_role}, expected ${serviceRole}`);
  return r;
}
// The function facts of one state (FACTS of the guard); empty when they are as the state needs.
function factReasons(F, state) {
  const SR = [{ grantee: 'service_role', privilege: 'EXECUTE' }];
  const r = [...oneFunction(F, 'move_org_admin', X.moveArgs, [], false),
             ...oneFunction(F, 'revoke_paired_credential', X.revokeArgs, SR, true)];
  for (const n of X.moveCallers) {
    const C = F.facts.filter((f) => f.name === n);
    if (C.length !== 1) r.push(`${C.length} functions named ${n} in schema public, not 1`);
    else if (C[0].owner !== 'postgres' || !C[0].security_definer) r.push(`${n} owner ${C[0].owner}, security definer ${C[0].security_definer}`);
  }
  const D = F.facts.filter((f) => f.name === 'agent_account_not_current_detail');
  if (state === 'before') { if (D.length) r.push(`${D.length} functions named agent_account_not_current_detail before 0172, not 0`); }
  else r.push(...oneFunction(F, 'agent_account_not_current_detail', X.detailArgs, SR, true));
  return r;
}

// The checks of one state: the migrations, schema public against its snapshot, god_operations(), the function facts,
// the triggers, the event triggers, god_record and the service_role privileges.
function stateReasons(F, state) {
  const [n, latest] = state === 'before' ? [X.before, X.beforeLatest] : [X.after, X.afterLatest];
  const r = [];
  if (!(F.mig.n === n && F.mig.latest === latest)) r.push(`the migrations are not 0001 to ${latest} (${F.mig.n} applied, latest ${F.mig.latest})`);
  r.push(...schemaReasons(F, state));
  const key = (f) => `${f.schema}.${f.name}(${f.args})`;
  const W = F.fns.find((f) => key(f) === 'public.god_operations()');
  if (!(F.fns.length === 1 && W)) r.push(`the functions are not exactly god_operations(): ${F.fns.map(key).join(', ')}`);
  if (W) for (const x of isDeclared(W)) r.push('god_operations(): ' + x);
  r.push(...factReasons(F, state));
  for (const t of F.triggerBad) r.push('trigger: ' + t);
  if (JSON.stringify(F.events) !== JSON.stringify(X.events)) r.push('the event triggers are not the pinned list: ' + JSON.stringify(F.events));
  for (const e of F.ent.bad) r.push('god_record: ' + e);
  // Both states: no forbidden privilege by any route, a membership included. Staging has none since 0169, and the push does
  // not remove one, so the guard refuses before the write.
  for (const b of F.grants.bad) r.push('service_role: ' + b);
  return r;
}
// before: staging at 0171, as the 0171 postcheck read it. pushed: staging at 0173, with nothing different from the 0173
// snapshot except rls_auto_enable and the Functions title. In both states, no forbidden service_role privilege.
function classify(F) {
  const before = stateReasons(F, 'before'), pushed = stateReasons(F, 'pushed');
  const state = !before.length ? 'before' : !pushed.length ? 'pushed' : 'other';
  return { state, before, pushed };
}

// What service_role holds, from the facts that grantsFacts() reads: the forbidden privileges on a relation and in the
// default privileges (outside the platform owner); empty when there is none.
// A membership counts also without INHERIT: SET ROLE gives the privileges of the role (M1 of the review of df445eefa).
// At EXPECTED_HEAD, serviceRoleForbiddenTableGrants also counts a membership route and ownership (PRG-3247). Thus a
// membership route can give two lines: one "holds" line and one line that names the role.
function grantsBad(G) {
  return [...G.forbidden.map((g) => `holds ${g.privilege} on ${g.object}`),
          ...G.defaults.filter((d) => !d.platform).map((d) => `the default privileges of ${d.owner} (schema ${d.scope}) give ${d.privilege} on new tables`),
          ...membershipBad(G)];
}
// The membership part of grantsBad.
function membershipBad(G) {
  return [...(G.maintainRole.member ? [`is a member of pg_maintain (privileges usable without SET ROLE: ${G.maintainRole.usage}); pg_maintain can MAINTAIN every relation`] : []),
          ...new Set(G.memberHolds.map((h) => h.owner ? `is a member of ${h.role}, which owns ${h.object}` : `is a member of ${h.role}, which holds ${h.privilege} on ${h.object}`))];
}
function showGrants(G) {
  console.log(`service_role privilege facts (server_version_num ${G.server}; forbidden privileges this server knows: ${G.known.join(', ')})`);
  console.log(`  service_role: inherit ${G.self.rolinherit}; bypass row-level security ${G.self.rolbypassrls}`);
  console.log(`  direct role memberships of service_role (pg_auth_members): ${G.memberships.length}`);
  for (const m of G.memberships) console.log(`    member of ${m.role}; grantor ${m.grantor}; admin ${m.admin_option}; inherit ${m.inherit_option}; set ${m.set_option}`);
  console.log(`  roles service_role is a member of, directly or not: ${G.memberOf.length}`);
  for (const m of G.memberOf) console.log(`    ${m.role}: privileges usable (USAGE) ${m.usage}`);
  console.log(`  pg_maintain: ${G.maintainRole.exists ? `exists; service_role is a member ${G.maintainRole.member}; its privileges usable ${G.maintainRole.usage}` : 'does not exist on this server'}`);
  for (const p of G.privs) console.log(`  ${p.privilege}: ${p.relations} public relations; has_table_privilege('service_role', ..., '${p.privilege}') true on ${p.effective}; by a direct grant ${p.direct}; through PUBLIC ${p.public}; by another way (a role membership or ownership) ${p.other}`);
  if (!G.known.includes('MAINTAIN')) console.log('  MAINTAIN: this server does not know the privilege (PostgreSQL before 17)');
  console.log(`  forbidden privileges that service_role holds or can get on a public relation (scripts/privilege-catalog.mjs): ${G.forbidden.length}`);
  for (const g of G.forbidden.slice(0, LIMIT)) console.log(`    ${g.object} ${g.privilege}`);
  console.log(`  roles of service_role (any membership) that own a public relation or hold a forbidden privilege on one: ${G.memberHolds.length} row(s)`);
  for (const h of G.memberHolds.slice(0, LIMIT)) console.log(`    ${h.role}: ${h.owner ? 'owns' : 'holds ' + h.privilege + ' on'} ${h.object}`);
  console.log(`  forbidden privileges in the default privileges for new tables: ${G.defaults.length}`);
  for (const d of G.defaults) console.log(`    ${d.platform ? 'platform owner, shown, not failed' : 'FAIL'}: owner ${d.owner} schema ${d.scope}: ${d.privilege}`);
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
    console.log(`  sha256 of pg_get_functiondef ${f.def_sha256}; sha256 of the body ${f.src_sha256}; v_old4 in the definition: ${f.anchor_old}; v_new4: ${f.anchor_new}`);
  }
  for (const f of F.facts) console.log(`function public.${f.name}(${f.args}) (the body is not printed): owner ${f.owner}; security definer ${f.security_definer}; ACL ${f.default_acl ? 'the built-in default (EXECUTE to PUBLIC)' : 'grants beyond the owner ' + JSON.stringify(f.grants)}; execute: anon ${f.anon}, authenticated ${f.authenticated}, service_role ${f.service_role}`);
  console.log(`god_record: ${F.rec.n} entries, seq ${F.rec.lo} to ${F.rec.hi}; by entry_kind ${JSON.stringify(F.kinds)}`);
  console.log(`god_record seq contiguous from 1: ${F.gaps.length === 0 && (F.rec.n === '0' || F.rec.lo === '1')}; first missing seq (up to 20): ${JSON.stringify(F.gaps)}`);
  console.log(`verify_god_chain(null, null): ${F.chain === null ? 'null (the chain is whole)' : F.chain === 'not called' ? 'not called, because its definition differs from a snapshot' : F.chain + ' (the first bad or missing seq)'}`);
  console.log(`event triggers (all schemas): ${F.events.length}`);
  for (const e of F.events) console.log(`  ${e.evtname}: event ${e.evtevent}; enabled '${e.evtenabled}'; tags ${JSON.stringify(e.evttags)}; function ${e.fn}`);
  console.log(`god_record row-level security ${F.rls.rls}, forced ${F.rls.force_rls}`);
  console.log(`god_record recomputed without schema public functions: ${F.ent.n} entries, last seq ${F.ent.last}; problems ${F.ent.bad.length}`);
  for (const b of F.ent.bad.slice(0, LIMIT)) console.log('  ' + b);
  console.log(`triggers in schema public: ${F.triggers.length}; enabled state not as the migrations set it: ${F.triggerBad.length}`);
  for (const t of F.triggers.filter((t) => t.table === 'god_record' || t.table === 'god_acts')) console.log(`  ${t.table}.${t.name} enabled '${t.enabled}' function ${t.function}`);
  for (const b of F.triggerBad.slice(0, LIMIT)) console.log('  ' + b);
  for (const f of F.rlsAuto) console.log(`function public.rls_auto_enable(${f.args}) (the body is not printed): owner ${f.owner}; security definer ${f.security_definer}; language ${f.language}; volatility ${f.volatility}; config ${JSON.stringify(f.config)}; result ${f.result}; ACL ${JSON.stringify(f.acl)}; sha256 of pg_get_functiondef ${f.def_sha256}`);
  showGrants(F.grants);
  for (const [k, title] of [['before', 'schema.snapshot.sql at 220d7b07b (0171)'], ['pushed', 'schema.snapshot.sql of this tree (0173)']]) {
    const D = F.schema[k];
    for (const d of D.diffs.filter((d) => d.key === '-- rls_auto_enable')) console.log(`sha256 of the rendered rls_auto_enable block ${d.block_sha256 ?? '(not only on staging)'}; pinned ${X.rlsDefSha} and ${X.rlsBlockSha}`);
    console.log(`schema public against ${title} (Types, Tables, Views, Sequences, Functions): ${D.diffs.length} difference(s)`);
    for (const d of D.diffs.slice(0, LIMIT)) console.log('  ' + JSON.stringify(d));
    console.log(`not compared (the Supabase environment: header, Extensions, Default privileges): ${D.info.length} difference(s)`);
    for (const d of D.info.slice(0, LIMIT)) console.log('  ' + JSON.stringify(d));
  }
}

function report(C) {
  if (C.state === 'before') console.log('STATE: before, staging at 0171: the 0171 snapshot except rls_auto_enable and the Functions title; no GRANT difference from it; no EXECUTE on move_org_admin beyond the owner; no agent_account_not_current_detail; service_role holds no forbidden privilege; god_operations() with the 0168 body');
  else if (C.state === 'pushed') console.log('STATE: pushed, staging at 0173: the 0173 snapshot except rls_auto_enable and the Functions title; no GRANT difference from it; agent_account_not_current_detail with EXECUTE for service_role only; no EXECUTE on move_org_admin beyond the owner; service_role holds no forbidden privilege');
  else {
    console.log("STATE: other, neither staging at 0171 as the 0171 postcheck read it nor staging at 0173. Stephen's word of 20:43 +07 does not cover it.");
    for (const r of C.before.slice(0, LIMIT)) console.log('  not before: ' + r);
    for (const r of C.pushed.slice(0, LIMIT)) console.log('  not pushed: ' + r);
  }
}
'''
PROBE_MAIN = r'''
const { pathToFileURL } = await import('node:url');
const { readFileSync, readdirSync } = await import('node:fs');
const mode = process.env.PROBE_MODE;
const { connectClient } = await import(pathToFileURL(process.cwd() + '/scripts/pg-connect.mjs').href);
// The one declaration of the forbidden service_role privileges and its helpers (0169, PRG-3247), as readonly-checks.mjs
// uses them. serviceRoleForbiddenMemberHolds is the one query of the roles of service_role that own a public relation or
// hold a forbidden privilege on one (the 0169 guard had its own copy of this query).
const { serviceRoleForbiddenKnown, serviceRoleForbiddenTableGrants, serviceRoleForbiddenMemberHolds, serviceRoleForbiddenDefaults } =
  await import(pathToFileURL(process.cwd() + '/scripts/privilege-catalog.mjs').href);
const c = connectClient(process.env.STAGING_DATABASE_URL);
const q = async (sql, params) => (await c.query(sql, params)).rows;

// The snapshot generator's own render(), taken from scripts/schema-snapshot.mjs at EXPECTED_HEAD (pinned by the app tree).
// It renders schema public from the database it is given; here, staging, in the READ ONLY transaction.
const gen = readFileSync('scripts/schema-snapshot.mjs', 'utf8');
const genStart = gen.indexOf('async function render(db, files) {'), genEnd = gen.indexOf('\nexport const sha256');
if (genStart < 0 || genEnd < genStart) throw new Error('render() not found in scripts/schema-snapshot.mjs');
const genSrc = gen.match(/^const GRANTEE = .*$/m)[0] + '\n' + gen.match(/^const PRIVS = .*$/m)[0] + '\n' +
  gen.slice(genStart, genEnd) + '\nexport { render };\n';
const { render } = await import('data:text/javascript;base64,' + Buffer.from(genSrc).toString('base64'));
// Two snapshots: the schema at 0171 (schema.snapshot.sql at 220d7b07b, a file that the guard writes from git and pins by
// sha256) and the schema at 0173 (schema.snapshot.sql of this tree, pinned by the app tree).
const SNAP = { before: readFileSync(process.env.PROBE_SNAPSHOT_0171, 'utf8'), pushed: readFileSync('supabase/schema.snapshot.sql', 'utf8') };
if (sha(SNAP.before) !== X.snapBefore || sha(SNAP.pushed) !== X.snapAfter) throw new Error('a snapshot is not the pinned file');
const FILES = readdirSync('supabase/migrations').filter((f) => f.endsWith('.sql')).sort();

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
// The functions of FACTS, all signatures of these names in schema public. No body is read.
const FACTS_SQL = `select p.proname as name, pg_get_function_identity_arguments(p.oid) as args,
    pg_get_userbyid(p.proowner) as owner, p.prosecdef as security_definer, p.proacl is null as default_acl,
    coalesce((select json_agg(json_build_object('grantee', case when a.grantee = 0 then 'PUBLIC' else pg_get_userbyid(a.grantee) end,
                                                'privilege', a.privilege_type) order by a.grantee, a.privilege_type)
              from aclexplode(p.proacl) a where a.grantee <> p.proowner), '[]'::json) as grants,
    has_function_privilege('anon', p.oid, 'execute') as anon,
    has_function_privilege('authenticated', p.oid, 'execute') as authenticated,
    has_function_privilege('service_role', p.oid, 'execute') as service_role
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname = any($1::text[])
  order by 1, 2`;
const TRIGGERS_SQL = `select c.relname as table, t.tgname as name, t.tgenabled as enabled, p.proname as function
  from pg_trigger t join pg_class c on c.oid = t.tgrelid join pg_namespace n on n.oid = c.relnamespace join pg_proc p on p.oid = t.tgfoid
  where n.nspname = 'public' and not t.tgisinternal order by c.relname, t.tgname`;
// god_record recomputed without any function of schema public: the body of god_entry_canonical (pinned) and
// sha256(convert_to(jsonb::text, 'UTF8')) as canonical_sha256 has it, under the settings god_entry_canonical sets.
const ENTRIES_SQL = `select r.seq::text as seq, r.entry_sha256 as stored, r.prev_sha256 as prev,
    encode(sha256(convert_to((${X.canonicalExpr})::text, 'UTF8')), 'hex') as computed
  from god_record r order by r.seq`;
// service_role: its direct role memberships (pg_auth_members; inherit_option and set_option exist from PostgreSQL 16), the
// roles it is a member of directly or not, pg_maintain, and per forbidden privilege the public relations where
// has_table_privilege is true, split by the way it holds the privilege.
const SR = `(select oid from pg_roles where rolname = 'service_role')`;
const MEMBERSHIPS_SQL = `select m.rolname as role, pg_get_userbyid(am.grantor) as grantor, am.admin_option,
    to_jsonb(am)->>'inherit_option' as inherit_option, to_jsonb(am)->>'set_option' as set_option
  from pg_auth_members am join pg_roles m on m.oid = am.roleid where am.member = ${SR} order by 1, 2`;
const MEMBER_OF_SQL = `select r.rolname as role, pg_has_role('service_role', r.oid, 'USAGE') as usage
  from pg_roles r where r.oid <> ${SR} and pg_has_role('service_role', r.oid, 'MEMBER') order by 1`;
const MAINTAIN_ROLE_SQL = `select exists (select 1 from pg_roles where rolname = 'pg_maintain') as exists,
    coalesce((select pg_has_role('service_role', oid, 'MEMBER') from pg_roles where rolname = 'pg_maintain'), false) as member,
    coalesce((select pg_has_role('service_role', oid, 'USAGE') from pg_roles where rolname = 'pg_maintain'), false) as usage`;
const PRIVS_SQL = `with x as (
    select p.priv, has_table_privilege('service_role', c.oid, p.priv) as eff,
      exists (select 1 from aclexplode(c.relacl) a where a.grantee = ${SR} and a.privilege_type = p.priv) as direct,
      exists (select 1 from aclexplode(c.relacl) a where a.grantee = 0 and a.privilege_type = p.priv) as pub
    from pg_class c join pg_namespace n on n.oid = c.relnamespace cross join unnest($1::text[]) as p(priv)
    where n.nspname = 'public' and c.relkind in ('r', 'p', 'v', 'm', 'f'))
  select priv as privilege, count(*)::int as relations, count(*) filter (where eff)::int as effective,
    count(*) filter (where direct)::int as direct, count(*) filter (where pub)::int as public,
    count(*) filter (where eff and not direct and not pub)::int as other
  from x group by 1 order by 1`;
async function grantsFacts() {
  const known = await serviceRoleForbiddenKnown(c);
  const G = { known, server: (await q(`select current_setting('server_version_num') as n`))[0].n,
    self: (await q(`select rolinherit, rolbypassrls from pg_roles where rolname = 'service_role'`))[0],
    memberships: await q(MEMBERSHIPS_SQL), memberOf: await q(MEMBER_OF_SQL), maintainRole: (await q(MAINTAIN_ROLE_SQL))[0],
    privs: await q(PRIVS_SQL, [known]), memberHolds: await serviceRoleForbiddenMemberHolds(c),
    forbidden: await serviceRoleForbiddenTableGrants(c), defaults: await serviceRoleForbiddenDefaults(c) };
  G.bad = grantsBad(G);
  return G;
}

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
  const schema = { before: schemaDiff(rendered, SNAP.before), pushed: schemaDiff(rendered, SNAP.pushed) };
  // verify_god_chain is called only when its definition is the one of the snapshots (0171 to 0173 do not change it)
  const chain = [...schema.before.diffs, ...schema.pushed.diffs].some((d) => d.key === '-- verify_god_chain') ? { first_bad: 'not called' }
    : (await q('select verify_god_chain(null, null)::text as first_bad'))[0];
  const events = await q(`select evtname, evtevent, evtenabled, evttags, evtfoid::regprocedure::text as fn
    from pg_event_trigger order by 1`);
  const rlsAuto = (await q(`select pg_get_function_identity_arguments(p.oid) as args, pg_get_userbyid(p.proowner) as owner,
      p.prosecdef as security_definer, l.lanname as language, p.provolatile as volatility, p.proconfig as config,
      pg_get_function_result(p.oid) as result, p.proacl::text[] as acl, pg_get_functiondef(p.oid) as def
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace join pg_language l on l.oid = p.prolang
    where n.nspname = 'public' and p.proname = 'rls_auto_enable' order by 1`)).map(({ def, ...f }) => ({ ...f, def_sha256: sha(def) }));
  const facts = await q(FACTS_SQL, [['move_org_admin', ...X.moveCallers, 'revoke_paired_credential', 'agent_account_not_current_detail']]);
  const ent = await entries();
  const grants = await grantsFacts();
  return { fns, mig, rec, kinds, gaps: gaps.map((g) => g.s), chain: chain.first_bad, rls, triggers, triggerBad, schema, ent, rlsAuto, events, grants, facts };
}

async function readOnly(work) {
  await c.query('begin transaction read only');
  try {
    await c.query("set local statement_timeout = '60s'");
    console.log(`read only: ${(await q('show transaction_read_only'))[0].transaction_read_only}; session role ${(await q('select session_user::text as u'))[0].u}; at ${(await q('select now()::text as t'))[0].t}`);
    return await work();
  } finally { await c.query('rollback'); }
}

let code = 0;
await c.connect();
try {
  if (mode === 'grants') {
    const G = await readOnly(grantsFacts);
    showGrants(G);
    if (G.bad.length) { code = 1; console.log(`RESULT: service_role can get a forbidden privilege (${G.bad.length}); see above`); }
    else console.log('RESULT: service_role cannot get a forbidden privilege: not by a grant, a default outside the platform owner or a role membership');
  } else {
    const F = await readOnly(facts);
    show(F, 'READ');
    const C = classify(F);
    report(C);
    const want = { 'expect-before': 'before', 'expect-pushed': 'pushed' }[mode];
    if (want && C.state !== want) { console.log(`RESULT: refused, the state is not "${want}"`); code = 1; }
    else if (want) console.log(`RESULT: the state is "${want}"`);
  }
} finally { await c.end(); }
// exitCode, not exit(): exit() can end the process before a long output to a pipe is written
process.exitCode = code;
'''
PROBE_SCRIPT = PROBE_LIB + PROBE_MAIN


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


GRANT_LINE = re.compile(r'GRANT ([A-Z, ]+) ON TABLE public\.(\w+) TO service_role;')


def migration_top(name, sql):
    """Offline: the lines of a migration that start in column 1 and are not comments are exactly MIGRATION_TOP[name]."""
    top = [line.rstrip() for line in sql.split('\n') if line and not line[0].isspace() and not line.startswith('--')]
    require(top == MIGRATION_TOP[name], 'the statements of ' + name + ' are not the pinned statements')
    return top


def snapshot_parts(snap):
    """The lines before the function blocks, the function blocks [(key, text)] in order, and the lines after them.
    A block starts at a '-- name' line (or '-- name — n overloads') after a blank line, in the Functions section."""
    lines = snap.split('\n')
    titles = [i for i, line in enumerate(lines) if line.startswith('-- Functions (')]
    require(len(titles) == 1, 'a snapshot has not exactly one Functions title')
    t = titles[0]
    end = next((i for i in range(t + 2, len(lines)) if lines[i].startswith('-- ====')), len(lines))
    starts = [i for i in range(t + 2, end) if lines[i - 1] == '' and re.fullmatch(r'-- [a-z_0-9]+( — \d+ overloads)?', lines[i])]
    require(starts, 'a snapshot has no function block')
    blocks = [(lines[a], '\n'.join(lines[a:b])) for a, b in zip(starts, starts[1:] + [end])]
    require(len({k for k, _ in blocks}) == len(blocks), 'a snapshot has a function block twice')
    return lines[:starts[0]], blocks, lines[end:]


def probe_pins(app, snap_before, snap_after=None):
    """Offline: the pins agree with the two snapshots, the migrations and the one declaration at EXPECTED_HEAD."""
    if snap_after is None:
        snap_after = (app / 'supabase/schema.snapshot.sql').read_text(encoding='utf-8')
    require(text_sha(snap_before) == SNAPSHOT_0171_SHA and text_sha(snap_after) == SNAPSHOT_0173_SHA, 'a snapshot is not the pinned file')
    # the four privileges: the same as the one declaration in scripts/privilege-catalog.mjs
    catalog = (app / 'scripts/privilege-catalog.mjs').read_text(encoding='utf-8')
    found = re.findall(r'^export const SERVICE_ROLE_FORBIDDEN_TABLE_PRIVILEGES = Object\.freeze\(\[([^\]]*)\]\);$', catalog, re.M)
    require(len(found) == 1 and re.findall(r'"([A-Z]+)"', found[0]) == FORBIDDEN,
            'FORBIDDEN is not SERVICE_ROLE_FORBIDDEN_TABLE_PRIVILEGES of scripts/privilege-catalog.mjs')
    require(re.search(r'^export async function serviceRoleForbiddenMemberHolds\(db\) \{$', catalog, re.M) is not None,
            'scripts/privilege-catalog.mjs has no serviceRoleForbiddenMemberHolds')
    # 0172 and 0173 themselves: their statements
    for name in NAMES:
        migration_top(name, (app / 'supabase/migrations' / name).read_text(encoding='utf-8'))
    # 0171 to 0173 in the snapshot: exactly SNAPSHOT_LINES and SNAPSHOT_BLOCKS, and no other difference
    (pa, ba, sa), (pb, bb, sb) = snapshot_parts(snap_before), snapshot_parts(snap_after)
    require(sa == sb, 'the lines after the function blocks differ between the 0171 and 0173 snapshots')
    require(len(pa) == len(pb) and [(x, y) for x, y in zip(pa, pb) if x != y] == SNAPSHOT_LINES,
            'the lines before the function blocks differ in other lines than SNAPSHOT_LINES')
    old, new = dict(ba), dict(bb)
    added = [k for k, _ in bb if k not in old]
    require([k for k, _ in ba if k not in new] == [], 'a function block of the 0171 snapshot is not in the 0173 snapshot')
    require(sorted(added) == sorted(k for k, (o, _) in SNAPSHOT_BLOCKS.items() if o is None), 'the new function blocks are not SNAPSHOT_BLOCKS')
    require([k for k, _ in bb if k in old] == [k for k, _ in ba], 'the function blocks are in another order')
    changed = sorted(k for k in old if old[k] != new[k])
    require(changed == sorted(k for k, (o, _) in SNAPSHOT_BLOCKS.items() if o is not None),
            'the changed function blocks are not SNAPSHOT_BLOCKS: ' + ', '.join(changed[:20]))
    keys = [k for k, _ in bb]
    for k, (o, n) in SNAPSHOT_BLOCKS.items():
        require(text_sha(new[k]) == n and (o is None or text_sha(old[k]) == o), 'the function block ' + k + ' is not the pinned block')
        grants = lambda text: [line for line in text.split('\n') if line.startswith(('GRANT ', '-- no EXECUTE '))]
        if o is None:
            require(grants(new[k]) == [DETAIL_GRANT] and keys[keys.index(k) - 1] in old, 'the new block ' + k + ' has other grants or another place')
        else:
            require(grants(old[k]) == grants(new[k]), 'the function block ' + k + ' changes its EXECUTE lines')
    # move_org_admin as 0171 left it, the same in both snapshots: no EXECUTE beyond the owner
    for lines in (snap_before.split('\n'), snap_after.split('\n')):
        require(lines.count('-- no EXECUTE beyond the owner: ' + MOVE_SIGNATURE) == 1 and
                not any(line.startswith('GRANT EXECUTE ON ' + MOVE_SIGNATURE) for line in lines), 'a snapshot gives EXECUTE on move_org_admin')
    # the two callers call move_org_admin, in both snapshots, and are SECURITY DEFINER (their blocks are the same in both)
    for n in MOVE_CALLERS:
        blocks = [snap.split('\n-- ' + n + '\n', 1)[1].split('\n\n', 1)[0] for snap in (snap_before, snap_after)]
        require(blocks[0] == blocks[1] and '\n SECURITY DEFINER\n' in blocks[0] and 'move_org_admin(' in blocks[0],
                'the caller ' + n + ' changed, is not SECURITY DEFINER or does not call move_org_admin')
    # no snapshot gives service_role a forbidden privilege on a table (0169 removed them; 0170 to 0173 add none)
    for snap in (snap_before, snap_after):
        require(not any(re.search(r'\b(' + '|'.join(FORBIDDEN) + r')\b', line) for line in snap.split('\n') if GRANT_LINE.fullmatch(line)),
                'a snapshot gives service_role a forbidden privilege on a table')
    # god_operations(): the 0168 body, the same in both snapshots, with v_new4 once and v_old4 not at all
    for snap in (snap_before, snap_after):
        head, body = snapshot_function(snap, 'god_operations', 'FUNCTION public.god_operations()')
        require(head == ('CREATE OR REPLACE FUNCTION public.god_operations()\n RETURNS ' + DECLARED_RESULT +
                         "\n LANGUAGE sql\n IMMUTABLE\n SET search_path TO 'public'"), 'the god_operations header of a snapshot changed')
        require(text_sha(body) == DECLARED_BODY_SHA, 'the god_operations body of a snapshot is not the pinned 0168 body')
        require(text_sha(V_OLD4) == V_OLD4_SHA and text_sha(V_NEW4) == V_NEW4_SHA and body.count(V_NEW4) == 1 and
                body.count(V_OLD4) == 0, 'v_new4 is not in the god_operations body once, or v_old4 is in it')
        require(snap.count('-- no EXECUTE beyond the owner: FUNCTION public.god_operations()\n') == 1,
                'the snapshot ACL of god_operations changed')
    # the triggers enabled ALWAYS: replay every create, drop, enable and disable of a trigger in migration order
    state = {}
    stmt = re.compile(r'create\s+(?:or\s+replace\s+)?(?:constraint\s+)?trigger\s+(\w+)[^;]*?\son\s+(?:public\.)?(\w+)'
                      r'|drop\s+trigger\s+(?:if\s+exists\s+)?(\w+)\s+on\s+(?:public\.)?(\w+)'
                      r'|alter\s+table\s+(?:only\s+)?(?:public\.)?(\w+)\s+(enable|disable)(\s+always|\s+replica)?\s+trigger\s+(\w+)',
                      re.IGNORECASE)
    for f in sorted((app / 'supabase/migrations').glob('*.sql')):  # 0001 to 0173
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
    require(all(re.fullmatch(r'[0-9a-f]{64}', v) for v in (RLS_AUTO_ENABLE_DEF_SHA, RLS_AUTO_ENABLE_BLOCK_SHA)),
            'the rls_auto_enable pins are not sha256 values')
    require('\n-- rls_auto_enable\n' not in snap_before and '\n-- rls_auto_enable\n' not in snap_after, 'a snapshot has an rls_auto_enable block')
    # the entry hash helpers, the same in both snapshots
    require(all(snapshot_function(snap_before, n, 'FUNCTION public.' + n + '(r god_record)') ==
                snapshot_function(snap_after, n, 'FUNCTION public.' + n + '(r god_record)')
                for n in ('god_entry_canonical', 'god_entry_sha256')), 'an entry hash helper differs between the snapshots')
    head, body = snapshot_function(snap_after, 'god_entry_canonical', 'FUNCTION public.god_entry_canonical(r god_record)')
    require(text_sha(body) == CANONICAL_BODY_SHA and text_sha(head) == CANONICAL_HEAD_SHA, 'god_entry_canonical changed')
    require(snapshot_function(snap_after, 'god_entry_sha256', 'FUNCTION public.god_entry_sha256(r god_record)')[1] == ENTRY_SHA_BODY,
            'god_entry_sha256 changed')
    canon = snap_after.split('\n-- canonical_sha256\n', 1)[1].split('\n$function$;', 1)[0].split('\nAS $function$', 1)[1] + '\n'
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


def probe_expect(app):
    """The expectations that the probe reads from PROBE_EXPECT."""
    expr, settings = canonical_parts(app)
    return {'declared': DECLARED_BODY_SHA, 'result': DECLARED_RESULT, 'anchorOld': V_OLD4, 'anchorNew': V_NEW4,
            'snapBefore': SNAPSHOT_0171_SHA, 'snapAfter': SNAPSHOT_0173_SHA, 'always': TRIGGERS_ALWAYS,
            'moveArgs': MOVE_ARGS, 'moveCallers': MOVE_CALLERS, 'revokeArgs': REVOKE_ARGS, 'detailArgs': DETAIL_ARGS,
            'canonicalExpr': expr, 'canonicalSettings': settings,
            'rlsDefSha': RLS_AUTO_ENABLE_DEF_SHA, 'rlsBlockSha': RLS_AUTO_ENABLE_BLOCK_SHA, 'rlsFacts': RLS_AUTO_ENABLE_FACTS,
            'events': EVENT_TRIGGERS, 'before': BEFORE, 'beforeLatest': f'{BEFORE:04d}', 'after': AFTER,
            'afterLatest': f'{AFTER:04d}'}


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


# command.txt fetches origin/impl/first-wave before the guard runs; the guard does not fetch. The full ref name cannot
# match a local branch or tag of the same short name (L4 of review round 2).
MERGED_REF = 'refs/remotes/origin/impl/first-wave'


def merged_check(root):
    """The migration that the guard pushes is the merged migration (L1 of the review of cb14efa9c).
    EXPECTED_HEAD must be an ancestor of MERGED_REF. Each file of NAMES at MERGED_REF must be the same blob as at EXPECTED_HEAD."""
    quiet = {'env': {**os.environ, 'GIT_OPTIONAL_LOCKS': '0'}, 'stdout': subprocess.DEVNULL, 'stderr': subprocess.DEVNULL}
    require(subprocess.run(['git', '-C', str(root), 'merge-base', '--is-ancestor', EXPECTED_HEAD, MERGED_REF], **quiet).returncode == 0,
            'EXPECTED_HEAD is not merged into origin/impl/first-wave. PR #688 is not merged, or the fetch of command.txt did not run.')
    for name in NAMES:
        path = 'app/supabase/migrations/' + name
        blobs = [subprocess.run(['git', '-C', str(root), 'rev-parse', '--verify', '--quiet', ref + ':' + path], text=True,
                                capture_output=True, env=quiet['env']) for ref in (MERGED_REF, EXPECTED_HEAD)]
        require(all(b.returncode == 0 for b in blobs) and blobs[0].stdout.strip() == blobs[1].stdout.strip(),
                'the ' + name + ' of origin/impl/first-wave is not the same blob as at EXPECTED_HEAD.')


def validate(root=ROOT, ambient=None, mode=None):
    ambient = os.environ if ambient is None else ambient
    # PRODUCTION_DATABASE_URL and all other database or TLS variables must not be in the environment.
    # The guard and its children see only the staging values that the guard reads itself.
    forbidden = {'DATABASE_URL', 'PRODUCTION_DATABASE_URL', 'STAGING_DATABASE_URL',
                 'SUPABASE_DB_URL', 'SUPABASE_DB_PASSWORD', 'SUPABASE_CA_FILE', 'NODE_TLS_REJECT_UNAUTHORIZED'}
    require(not (forbidden & ambient.keys()) and not any(k.startswith('PG') for k in ambient),
            'ambient database/TLS variables must be unset')
    # dry-run and push only: PR #688 is merged, with these 0172 and 0173 files. The other modes only read, and run also before the merge.
    if mode in ('dry-run', 'push'):
        merged_check(root)
    require(git(root, 'rev-parse', 'HEAD') == EXPECTED_HEAD, 'HEAD changed')
    require(git(root, 'rev-parse', 'HEAD:app') == EXPECTED_TREE, 'app tree changed')
    require(git(root, 'branch', '--show-current') == EXPECTED_BRANCH, 'wrong branch')
    require(not git(root, 'status', '--porcelain', '--untracked-files=all', '--', 'app'),
            'app has uncommitted or untracked files')
    app = root / 'app'
    migrations = app / 'supabase/migrations'
    local = sorted(p.name for p in migrations.glob('*.sql'))
    require(len(local) == AFTER and [n[:4] for n in local] == [f'{i:04d}' for i in range(1, AFTER + 1)] and
            local[BEFORE:] == list(FILES), 'local migrations are not exactly 0001 to 0173')
    for name, expected in FILES.items():
        require(digest(migrations / name) == expected, 'migration hash changed: ' + name)
    ca = app / 'supabase/prod-ca-2021.crt'
    require(digest(ca) == CA_SHA, 'CA hash changed')
    require(digest(app / 'supabase/config.toml') == CONFIG_SHA, 'config hash changed')
    require(CLI.is_file() and digest(CLI) == CLI_SHA, 'Supabase CLI binary missing or changed')
    snap_before = snapshot_0171(root)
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


def snapshot_0171(root):
    """schema.snapshot.sql at 220d7b07b, read from git (not from the tree), pinned by blob id and sha256."""
    require(subprocess.run(['git', '-C', str(root), 'merge-base', '--is-ancestor', SNAPSHOT_0171_COMMIT, 'HEAD'],
                           env={**os.environ, 'GIT_OPTIONAL_LOCKS': '0'}).returncode == 0, '220d7b07b is not an ancestor of HEAD')
    require(git(root, 'rev-parse', SNAPSHOT_0171_COMMIT + ':app/supabase/schema.snapshot.sql') == SNAPSHOT_0171_BLOB,
            'the 0171 snapshot blob changed')
    data = subprocess.check_output(['git', '-C', str(root), 'cat-file', 'blob', SNAPSHOT_0171_BLOB],
                                   env={**os.environ, 'GIT_OPTIONAL_LOCKS': '0'})
    require(sha256(data).hexdigest() == SNAPSHOT_0171_SHA, 'the 0171 snapshot is not the pinned file')
    return data.decode('utf-8')


def at_before(ctx):
    want = [(f'{i:04d}', f'{i:04d}') for i in range(1, BEFORE + 1)] + [(n[:4], '') for n in FILES]
    require(listed(ctx) == want, 'staging is not at 0171 with only 0172 and 0173 pending')
    print('AT 0171: 0001 to 0171 local = remote, only 0172 and 0173 pending', flush=True)


def at_after(ctx):
    want = [(f'{i:04d}', f'{i:04d}') for i in range(1, AFTER + 1)]
    require(listed(ctx) == want, 'staging is not at 0173 with nothing pending')
    print('AT 0173: 0001 to 0173 local = remote, nothing pending', flush=True)


def exact_dry_run(ctx):
    out = cli(ctx, 'db', 'push', '--dry-run', '--skip-vault')
    names = re.findall(r'\b\d{4}_[A-Za-z0-9_]+\.sql\b', out)
    require(names == list(FILES), 'dry run did not list exactly 0172 and 0173')
    print('EXACT DRY RUN: 2/2 reviewed files, 0172 and 0173 only', flush=True)


def probe(ctx, env, mode):
    # the 0171 snapshot goes to the node child in a private temporary file, removed after the read
    with tempfile.TemporaryDirectory() as tmp:
        path = Path(tmp) / 'schema.snapshot.0171.sql'
        path.write_bytes(ctx['snap_before'].encode('utf-8'))
        run(ctx, ['node', '--input-type=module', '-e', PROBE_SCRIPT],
            env={**env, 'PROBE_MODE': mode, 'PROBE_EXPECT': json.dumps(probe_expect(ctx['app'])), 'PROBE_SNAPSHOT_0171': str(path)})


def main():
    require(len(sys.argv) == 2 and sys.argv[1] in MODES, 'mode must be one of ' + ', '.join(sorted(MODES)))
    mode = sys.argv[1]
    ctx = validate(mode=mode)
    print('GUARD PASSED: HEAD ' + EXPECTED_HEAD + '; app clean; staging ' + STAGING_REF, flush=True)
    print('TLS verify-full; pinned CA ' + CA_SHA + '; config ' + CONFIG_SHA, flush=True)
    print('Supabase CLI ' + CLI_VERSION + ' ' + CLI_SHA, flush=True)
    for name, value in FILES.items():
        print(value + '  ' + name, flush=True)
    if mode == 'validate':
        return
    # The node children get the password-free URL, the password in PGPASSWORD and the pinned CA. No other PG variable.
    env = {k: v for k, v in ctx['env'].items() if not k.startswith('PG')}
    env.update(STAGING_DATABASE_URL=ctx['node_url'], PGPASSWORD=ctx['password'], SUPABASE_CA_FILE=str(ctx['ca']))
    if mode == 'list':
        cli(ctx, 'migration', 'list')
    elif mode == 'postcheck':
        at_after(ctx)                       # read only: 0001 to 0173 local = remote, nothing pending
        probe(ctx, env, 'expect-pushed')    # read only: refuse unless the state is "pushed"
    elif mode == 'readonly':
        at_after(ctx)                       # read only
        failure = None
        try:
            run(ctx, ['node', 'scripts/readonly-checks.mjs', 'STAGING_DATABASE_URL'], env=env)   # read only; must pass
        except Refusal as e:
            failure = e                     # the grants facts are printed also when the check fails
        print('SERVICE_ROLE PRIVILEGE FACTS (read only):', flush=True)
        try:
            probe(ctx, env, 'grants')       # read only: memberships, pg_maintain, has_table_privilege per privilege
        except Refusal as e:
            raise Refusal('service_role holds a forbidden privilege (' + str(e) + ')' +
                          ('; readonly-checks.mjs also failed: ' + str(failure) if failure else ''))
        if failure:
            raise Refusal('readonly-checks.mjs failed: ' + str(failure))
    elif mode == 'suite-file':
        at_after(ctx)                       # read only, before anything is written: the tests run only on staging at 0173
        probe(ctx, env, 'expect-pushed')    # read only: and only in the state "pushed"
        for name, extra, want in SUITE_STEPS:   # one file at a time, in the order of SUITE_STEPS
            failure = None
            try:
                # remote mode: STAGING_DATABASE_URL is set only in this child's environment (env); the test file opens it
                print('TEST FILE: ' + ' '.join([name, *extra]), flush=True)
                out = run(ctx, ['npx', '--no', 'vitest', 'run', name, *extra], env=env)
                require_counts(out, want)   # fail closed: each step needs its exact counts
            except Refusal as e:
                failure = e                 # the read after the test file runs also when the test file fails
            # The test files write as SUITE_STEPS says: the reset and synthetic rows only. The state must stay "pushed".
            # If it does not, the guard reports it and refuses; it repairs nothing.
            print('AFTER THE TEST FILE ' + name + ': the read again (read only)', flush=True)
            try:
                probe(ctx, env, 'expect-pushed')
            except Refusal:
                raise Refusal('after ' + name + ' the state is not "pushed"; nothing is repaired; no other test file runs'
                              + ('; the test file also failed: ' + str(failure) if failure else ''))
            if failure:
                # stop at the first failure: no later test file runs
                raise Refusal(name + ' failed (' + str(failure) + '); no other test file runs')
    elif mode in ('dry-run', 'push'):
        at_before(ctx)                      # read only: 0001 to 0171 local = remote, only 0172 and 0173 pending
        probe(ctx, env, 'expect-before')    # read only: refuse unless staging is at 0171 as the 0171 postcheck read it
        exact_dry_run(ctx)
        if mode == 'push':
            validate(mode=mode)             # check again immediately before mutation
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
            at_after(ctx)                   # read only: 0001 to 0173 local = remote
            probe(ctx, env, 'expect-pushed')


if __name__ == '__main__':
    try:
        main()
    except Refusal as e:
        print('REFUSED: ' + str(e), file=sys.stderr)
        sys.exit(3)
