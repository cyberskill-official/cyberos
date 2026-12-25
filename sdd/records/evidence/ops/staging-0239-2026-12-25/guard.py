#!/usr/bin/env python3
"""The guarded push of migrations 0174 to 0239 to staging only. STOPS.md lists each stop and what the operator does."""
from hashlib import sha256
from pathlib import Path
from urllib.parse import quote, unquote, urlencode, urlsplit
import json
import os
import re
import signal
import subprocess
import sys
import tempfile
import time

ROOT = Path(__file__).resolve().parents[5]
# Authorization: DEC-464, in force until the last Gate 2 of SDD (DEC-575). It has four conditions:
# - The migrations are merged into the integration branch. Its name is main since 2026-12-24 (DEC-567).
# - The push runs through a guard. An independent review finds 0 high and 0 medium findings in that guard.
# - The run stops at once when a state is wrong.
# - The coordinator reports each result.
# DEC-571 allows 0175 (the entitlement) on staging. The entitlement comes only from the test harness (app/tests/db.ts).
# This guard installs no entitlement. It does not allow a push to production.
#
# EXPECTED_HEAD is the merge commit of pull request 739 on main. It holds 0238 and 0239, the last files of this push.
# `python3 -B make_pins.py <commit>` prints the pins of this block for a commit.
EXPECTED_HEAD = 'baa9092573df208c57647a46eaa5a47ffb023c8a'
EXPECTED_TREE = 'b6ed5d08479667a113ae2c14fdc14fb8d4be41a6'   # the tree of app/ at EXPECTED_HEAD
AFTER = 239    # staging must hold 0001 to 0239 after the push
SNAPSHOT_AFTER_SHA = '76c5c7f5853686291888bce55151551a706668a1a82f862342c21d65fd5ee531'   # app/supabase/schema.snapshot.sql at EXPECTED_HEAD
# The SHA-256 and the name of each migration that this guard pushes, in order.
PINNED = """
328707323bab0ee7e44c3213ace3484a80d5ec35893034ce026bbc460a725a9a 0174_paired_credential_lists.sql
8aaec70e41a68668ceb25ccc6c8cc0c56e5b859976e0fd190f299c3dde517f41 0175_entitlement.sql
3d41fc3597ff590c023db1c0fa905e81fb43ab7792085ede90c70c3a8f86c7b6 0176_god_declared_codes.sql
af88172f20e30b29c64578f495e0604338c4ef850da1f0be0552795165318b27 0177_god_owner_acts.sql
86c9b87eaa5b7a555addd0b89c735c7f9c9ef52552842e436cce605c1ccfe959 0178_god_role_rows.sql
b27180717c9717dd22895364a78079d64f098d138ef3e6daeb16d883d5012416 0179_god_role_rows_guards.sql
81711829d02bdf1546cc1de5ade608356090fb653efeeffd8fa629fdcc2bdad1 0180_god_owner_act_review.sql
db81dcfb76c4f8e3575d6abf211c3327ab503d937c3f77decdbd1d23b58da51d 0181_god_role_rows_guards2.sql
14329e85a4001b22d668f8ebf751a411113d24e031f800fd1dc4822c6b3895af 0182_god_subject_keys.sql
707074f02360091800e3d7f7ffb9b80c65cad3982d68c134afe9dcee5adae4cf 0183_god_rule_scope.sql
3a9053863aa375db0d67e08a401027673562adc0de64f2b7b92f940e5e906978 0184_owner_chain_rule.sql
c429eeb72ede2977d64a5770a9f742a9b39056a2b758987a6409e11128225f96 0185_holder_acts_of_owner.sql
250ae331b24555ed8f89ab9ed8968d7fe08dd01c2277ead418a13509abd32994 0186_god_owner_acts_review.sql
0af24ddfa1c2524afdaf5a86169ddd89e298a32051d97475644c74269acf214a 0187_god_subjects_review.sql
3068ad202104c59bda52fa344b903f2832422edbdc0ca94cc27ecce8433a2f49 0188_god_subject_keys_review.sql
0b0a64a47fba0961e14a910dc231a94c7d34f1df7566904da33e49074639d147 0189_god_statement_text_review.sql
de1af10b7bd9adb5b2111cefb3d1e3ab23203b00eccaffbbb551f96a832d2e93 0190_god_holder_separation.sql
9620c4668ed4d6d1990a7d94a6936b66974c2227ea801598ee372c13099271b1 0191_owner_recovery_users_row.sql
8f5437d36039a33d4cdbf236a22e51e73634dd810cbb333ed057c35b459faf39 0192_god_holding_entries.sql
31d8e3473cf83acb977d98625ae3e11126da8dd6a2676e2aa67206fd07738e22 0193_pairing_code_replay.sql
725eaa884d90817b6ef91b7b9acee9de7b9737e036ba7f61e137ac5d9143f475 0194_god_holder_review_fixes.sql
86625c55e92df5d9e4166bce043df18acd60fee2b047e2dfb594463399aabb50 0195_god_owner_row_holds.sql
03748853faa8fd986258f2fdd1ab6fce76aa12bfc4e3a9f8a12766bc5f48a7fb 0196_holder_own_grant_detail.sql
9aa3da2731a806431d9cd59a4999119892bcd6660361f1a3423f0718a4bd4d70 0197_god_holding_triggers_operation.sql
9bbbb1933b020eb2b03217b778a82c3cb8c74a817d916e94fe0bdac53a932a28 0198_god_entitlement_merge.sql
2f6c1bf7fd817079fc1b02309d5889d28d0c4d789e3e3536fde44bfcb4beb065 0199_god_acts_guard_no_into.sql
4eba982b0f5e0d91e45bd66a8a2317b13fb8e77cccb84cf4db056ed3bd352630 0200_installation_settings_no_truncate.sql
e3d11bde96449eaba5372582fc07af63aac50c90d71fbe686caf77b0bab65f9d 0201_god_used_act_named.sql
dedd2ea9404b5152dedc08e35cf53f0c83405be13286a33b0be7120bd77afa6b 0202_owner_chain_two_states.sql
356f7f7e8cec2e2e6ee10ba62df68445ebf64475763479211bfffd9d6a359f20 0203_owner_recovery_address_moved.sql
393e3349bd2a22d6275f51c09bfa26f35dc87b15ec3e8ef31a24ca8307abb94e 0204_handover_decision_by_its_act.sql
271dcf748fc1b038df1da160c4b1cec82ad59ad585f8bc3ef7ec57f1fd6802de 0205_god_entry_approver.sql
5aa1a02cd61f4d969d1ce2fabf0f6333d4d06c2d02e43ddaa6283ac1194b14a2 0206_holder_review_team_case.sql
2171e85526919986dff7622d8ac4537b49a0d6462fd0c17b0b12dd23fbc9d063 0207_runners.sql
3ca92b74804207db8fe2dcc15cf39ea01611de0ad7593dbc86a9148c0246ce9a 0208_runner_stopped_runners.sql
0059b6eb18e1b6a8c62f9c3d83f53cbf9355b2e70dcb2e09cf04f9bbffd88e62 0209_runner_state_audit.sql
94b9f68eec6f8dabc20b54a221b783513b5464dba4689698c1498408d4ac61d4 0210_heartbeat_runners.sql
42d17eae81d3978406122ce792a432f0d1d2355035ddb94bce0850eee183033a 0211_state_audit_class4.sql
763b68ff36e9223b6dc463e7c4d3c17359ced24741e452a1807aad142ea58e97 0212_recovery_import_lows.sql
ef3e8c4a9484c7cfc3617502ef85337c57b24df0a59d34d7ed1296e6dbb5d399 0213_admission_attribution.sql
a5f8718a70ee6070156792a4e27dec01478195fd24afb21be0a81d2a1444e290 0214_retirement_mark_cleared.sql
0d3640e5ce8b7e7c550de9fdbe0d11366d5d889665b322f62e60e6dbeea5aca1 0215_core_write_mark_ends.sql
7b1bb69a9ac14b303ee7da5a3236cfc5a15b0e90492ea99efd442e3bddca0a39 0216_resume_review_condition.sql
ee222f15abe9f55c33e3261d08574ea0dd5738cab28d9e82c215d6c782cd4e3e 0217_god_act_stale_reason.sql
344969f8e1af6bbcac932ce816324377ffc280bd17f24768622983f8ebf0ffda 0218_revision_view_past_people.sql
6972299944d4e83693d5003e47c0b16775e22e4ee146b1cd1d546c0ffc55bf70 0219_job_view_maintenance_reason.sql
7b90d2fdb30c5590120d2e766d600de38619db4134336b1da8154c060d232da4 0220_counted_proof_decided.sql
f602f471b9994815a514441ba3155ca5633d7cf47b8f0a5438b9482a7c8d229e 0221_journal_settle_anchor.sql
d52d9692e2e18ebec0dc62b83694f76812c1be6f1c1c91010008ad1748233cb9 0222_allowance_sum.sql
0f4625b547b3114e4d608ff0c654e87a9bd7aa74a526031bc740543a2af5219e 0223_ops_schema_migration.sql
af1ddc58a35d9c6b805c31e108a0b73fd4188435462cab5e48dd38c1e0ef3ad4 0224_run_names.sql
a16f10f746bc05fb1c1ecb7ccbfaa0705b260bd669707d1436c598cf53ea2291 0225_owner_term.sql
2b227d113f830d0f1c2dccd02020ae4a35cf825dd144b93070bd5df5a3542e13 0226_provenances_batch.sql
1d1b1a0b185b19d8522471ac1d350fee4efac5a254f5545054eba6cb6f030628 0227_provenance_ids.sql
818cdb88500547f2786049e94a050b25ef4523d5aa6a09eacde3758b0a8fbfdf 0228_gate2_run_names.sql
7f1eebcc31be039bfdfd8f52c7bcb1cccf53945a20df4014b80d79c12b2a8a1c 0229_evidence_not_applicable.sql
24af80746c6d03aae3602d92b7b4eb394a72ee40c0e0e7975e18be163e092f16 0230_replay_args_hash.sql
c04eef52a1d190dc20363745d3ed4151b4ab6e7212e115ef70231c6f69d9b7b1 0231_owner_lock.sql
774ea40f337f5403317faf24a2d8b919a26f52f632cf0d03352543ee9d7fefd3 0232_holder_requests.sql
b275edc584cab11b05703aa213c9666e4a3cbd2f9e89b78c30038d7bca4ad2fa 0233_journal_settle_owner.sql
d824c9027fa31bf54d78418014310593332ae3bd735a4854acc74937b7695a88 0234_mark_ready_out_of_date.sql
4d971a5f88911eeb2b11d74a628268478cd6edf97afe94710acab924dd8b3f9d 0235_identical_save_and_selection.sql
a69ac00a7c860225998d3e62356484aa417f6f028154919653f296247dda9c04 0236_direction_before_owner_lock.sql
642f8576841aa4d36578f1ee3c104c515604f11b2e1950e17f32ff40675f1388 0237_second_copy_first_answer.sql
2fe1af8d618e54dc10d4951a695fcbab8857febb99a4b6a6fb169dfb16c4acb4 0238_own_settings_core.sql
9e21114655287373f446df29ed84d7780cdf7cd21f6a4c373314238192e37bfa 0239_inbox_and_identity_state.sql
"""
FILES = {name: value for value, name in (line.split() for line in PINNED.strip().split('\n'))}

# The pins that stay.
BEFORE = 173   # staging must hold exactly 0001 to 0173 before the push (PRG-3325)
EXPECTED_BRANCH = 'impl/staging-0239-run'   # the branch of the run worktree, at EXPECTED_HEAD, with no commit of its own
# command.txt fetches origin/main before the guard runs. The guard does not fetch. The full ref name cannot match a local
# branch or tag. The old name origin/impl/first-wave is not used: its local copy is out of date.
MERGED_REF = 'refs/remotes/origin/main'
STAGING_REF = 'aizqfuyuyghzzwgyiffm'
HOST = 'aws-0-ap-southeast-1.pooler.supabase.com'
# The schema at 0173 is schema.snapshot.sql at 71b38d3b8, the commit that the 0173 guard pushed. The guard reads it from git.
SNAPSHOT_BEFORE_COMMIT = '71b38d3b8f3fd0b7590c5e2286ee049221355715'
SNAPSHOT_BEFORE_BLOB = '3190270d323c71eba838909996374b31e6b70c33'
SNAPSHOT_BEFORE_SHA = 'c51cc6db0602740e2a7df1f5986d7c8a65ed01009d904135df6ab2c655f4878c'
# The number of GOD record entries at the last read of staging (../staging-0173-2026-12-10/suite-file.txt, its last read).
# Another number means that something wrote to staging after that read.
GOD_RECORD_BEFORE = 428
# The rows that the test harness installs (app/tests/test-entitlement.mjs). validate checks this copy against that file.
HARNESS_INSTALLATION = '00000000-0000-4000-8000-00000000e171'
HARNESS_FINGERPRINT = 'e' * 64
HARNESS_RELEASE = 'test'
# The run worktree has no env file of its own (validate() refuses one). The guard reads the env file of the main checkout and
# never sources it. It reads each line and keeps only the STAGING_DATABASE_URL value. It prints no line.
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
MODES = {'validate', 'list', 'dry-run', 'push', 'postcheck', 'readonly', 'suite'}
# The full remote suite: `npm test` of app/package.json, one file at a time. The guard adds no filter.
SUITE = ['npm', 'test', '--', '--no-file-parallelism']
# The four privileges that service_role never holds on a public table. The one declaration is
# SERVICE_ROLE_FORBIDDEN_TABLE_PRIVILEGES in app/scripts/privilege-catalog.mjs; validate checks this copy against it.
# The probe does not use this copy: it imports the helpers of privilege-catalog.mjs.
FORBIDDEN = ['MAINTAIN', 'REFERENCES', 'TRIGGER', 'TRUNCATE']
# The triggers that the migrations enable ALWAYS (0146, 0148 and 0149). validate checks
# this list against every enable or disable statement of the migrations (0001 to 0239); all other triggers end enabled ('O').
TRIGGERS_ALWAYS = ['god_acts.god_acts_guard', 'god_record.god_record_no_change', 'god_record.god_record_no_truncate']
# The Supabase platform function rls_auto_enable is only on staging. It is allowed in both states only when the sha256 of its
# pg_get_functiondef and the sha256 of its rendered snapshot block are these values. The 0169 to 0173 postchecks read them.
# The facts are checked one by one too, so that the output names a difference.
RLS_AUTO_ENABLE_DEF_SHA = 'dd9ce3fd3905d621611cf0ea2e7591bada6d61f827445cfa2afe27e69b03f271'
RLS_AUTO_ENABLE_BLOCK_SHA = 'a278279793c09ca21bb772cfdd8b64f5c7367ccea965ece436a9242a0bbe640c'
RLS_AUTO_ENABLE_FACTS = {'args': '', 'owner': 'postgres', 'security_definer': True, 'language': 'plpgsql',
                         'volatility': 'v', 'config': ['search_path=pg_catalog'], 'result': 'event_trigger',
                         'acl': ['postgres=X/postgres', 'service_role=X/postgres']}
# The event triggers of staging (all schemas), in the order of evtname, as the 0169 to 0173 postchecks read them.
# Both states require exactly this list. ensure_rls calls rls_auto_enable.
EVENT_TRIGGERS = [
    {'evtname': 'ensure_rls', 'evtevent': 'ddl_command_end', 'evtenabled': 'O', 'evttags': ['CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO'], 'fn': 'rls_auto_enable()'},
    {'evtname': 'issue_graphql_placeholder', 'evtevent': 'sql_drop', 'evtenabled': 'O', 'evttags': ['DROP EXTENSION'], 'fn': 'set_graphql_placeholder()'},
    {'evtname': 'issue_pg_cron_access', 'evtevent': 'ddl_command_end', 'evtenabled': 'O', 'evttags': ['CREATE EXTENSION'], 'fn': 'grant_pg_cron_access()'},
    {'evtname': 'issue_pg_graphql_access', 'evtevent': 'ddl_command_end', 'evtenabled': 'O', 'evttags': ['CREATE EXTENSION'], 'fn': 'grant_pg_graphql_access()'},
    {'evtname': 'issue_pg_net_access', 'evtevent': 'ddl_command_end', 'evtenabled': 'O', 'evttags': ['CREATE EXTENSION'], 'fn': 'grant_pg_net_access()'},
    {'evtname': 'pgrst_ddl_watch', 'evtevent': 'ddl_command_end', 'evtenabled': 'O', 'evttags': None, 'fn': 'pgrst_ddl_watch()'},
    {'evtname': 'pgrst_drop_watch', 'evtevent': 'sql_drop', 'evtenabled': 'O', 'evttags': None, 'fn': 'pgrst_drop_watch()'},
]
# The read. Node reads staging through scripts/pg-connect.mjs, with TLS verify-full and the pinned CA. The password comes only
# from PGPASSWORD. The read is one READ ONLY transaction. It prints hashes and catalog facts, and never a function body.
# PROBE_LIB holds the comparison and makes no connection.
# PROBE_MAIN connects and reads. PROBE_MODE is one of:
# - before: staging at 0173, before the push;
# - fresh: staging at 0239 with no row that the push did not make (no installation, no key, no entitlement file);
# - tested: staging at 0239 after a test file opened the database (the rows of the test harness);
# - after: fresh or tested, no third form;
# - grants: only the service_role privilege facts.
# Each state needs, in the same transaction:
# - exactly the versions 0001 to 0173 (before) or 0001 to 0239 in supabase_migrations.schema_migrations, and after the push the
#   names of 0174 to 0239 as the files have them;
# - schema public, as the snapshot generator's own render() gives it from staging, equal to the snapshot of that state in the
#   sections Types, Tables, Views, Sequences and Functions (definitions and grants). Only rls_auto_enable and the Functions
#   title with 1 name and 1 signature more are allowed. The header, Extensions and Default privileges hold the Supabase
#   environment: they are printed, not compared;
# - each table, view, sequence and function of schema public owned by postgres;
# - every trigger of schema public enabled as the migrations set it: ALWAYS ('A') for TRIGGERS_ALWAYS, else 'O';
# - the event triggers exactly EVENT_TRIGGERS;
# - god_record, recomputed without any function of schema public: seq 1 to N, each entry hash and each link;
# - service_role holds none of the four privileges on a public relation, by a grant, PUBLIC, ownership or a membership;
# - before the push and right after it: no live GOD holding of a holder who is not admitted and is not a current identity;
# - the rows of the state (rowReasons).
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
      // a Functions block key that is not a '-- name' header is a body line: it is not printed, only 8 characters of its sha256
      const id = name === 'Functions' && !k.startsWith('-- ') ? { body_line_sha8: sha(k).slice(0, 8) } : { key: k };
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
// The schema checks of one state, against the snapshot of that state. Only rls_auto_enable and the Functions title with 1 more
// than the snapshot are allowed (rls_auto_enable is 1 name and 1 signature). No GRANT difference is allowed.
const allowed = (d, F) => rlsOnly(d, F) || titlePlus(d, 1);
function schemaReasons(F) {
  const r = [];
  for (const d of F.schema.diffs.filter((d) => !allowed(d, F))) {
    r.push('schema differs from the snapshot: ' + JSON.stringify(d));
    if (d.key === '-- rls_auto_enable' && d.kind === 'only on staging') for (const x of rlsAutoReasons(F, d)) r.push('  ' + x);
  }
  return r;
}
// The migration history: exactly 0001 to n, with no gap and no other version. After the push the names of the pushed files too.
function historyReasons(F, n, names) {
  const want = Array.from({ length: n }, (_, i) => String(i + 1).padStart(4, '0')), have = F.history.map((m) => m.version), r = [];
  const missing = want.filter((v) => !have.includes(v)), extra = have.filter((v) => !want.includes(v));
  if (missing.length) r.push(`the history has a gap or is behind, missing: ${missing.join(', ')}`);
  if (extra.length) r.push(`the history has other versions: ${extra.join(', ')}`);
  if (have.length !== want.length && !missing.length && !extra.length) r.push(`the history has ${have.length} rows, not ${n}`);
  for (const [v, name] of Object.entries(names)) {
    const m = F.history.find((x) => x.version === v);
    if (m && m.name !== name) r.push(`version ${v} on staging is "${m.name}", the file is "${name}"`);
  }
  return r;
}
// The rows of one state. R holds the counts that the read made; entitled is null when it was not read.
function rowReasons(R, state) {
  const r = [], n = R.god_record;
  // before the push and right after it. The state "tested" only shows the number, because the tests write such rows themselves.
  if (state !== 'tested' && R.god_not_current !== 0) r.push(`god_holders holds ${R.god_not_current} live holding(s) of a holder who is not admitted and is not a current identity`);
  if (state === 'before') {
    if (n !== X.godBefore) r.push(`god_record holds ${n} entries, not ${X.godBefore}: something wrote to staging after the last read`);
    return r;
  }
  if (state === 'fresh') {
    if (n !== X.godBefore) r.push(`god_record holds ${n} entries, not ${X.godBefore}: the push must add none`);
    for (const t of ['installation', 'entitlement_signers', 'entitlement_files']) if (R[t].length) r.push(`${t} holds ${R[t].length} row(s), not 0`);
    if (R.entitled !== false) r.push(`is_entitled('sdd') is ${R.entitled}, not false`);
    return r;
  }
  if (n < X.godBefore) r.push(`god_record holds ${n} entries, less than ${X.godBefore}`);
  if (JSON.stringify(R.installation) !== JSON.stringify([{ id: X.harness.installation }])) r.push(`installation is not the one row of the test harness: ${R.installation.length} row(s)`);
  if (JSON.stringify(R.entitlement_signers) !== JSON.stringify([{ fingerprint: X.harness.fingerprint, release: X.harness.release }])) r.push(`entitlement_signers is not the one key of the test harness: ${R.entitlement_signers.length} row(s)`);
  if (!R.entitlement_files.length) r.push('entitlement_files holds no file');
  for (const f of R.entitlement_files) if (f.installation !== X.harness.installation || f.fingerprint !== X.harness.fingerprint) r.push(`entitlement file ${f.serial} is not a file of the test harness`);
  if (R.entitled !== true) r.push(`is_entitled('sdd') is ${R.entitled}, not true`);
  return r;
}
// Why the read is not the state; empty when it is.
function stateReasons(F, state) {
  const [n, names] = state === 'before' ? [X.before, {}] : [X.after, X.names];
  const r = [...historyReasons(F, n, names), ...schemaReasons(F)];
  for (const o of F.owners) r.push(`${o.kind} ${o.name} is owned by ${o.owner}, not postgres`);
  for (const t of F.triggerBad) r.push('trigger: ' + t);
  if (JSON.stringify(F.events) !== JSON.stringify(X.events)) r.push('the event triggers are not the pinned list: ' + JSON.stringify(F.events));
  for (const e of F.ent.bad) r.push('god_record: ' + e);
  for (const b of F.grants.bad) r.push('service_role: ' + b);
  if (F.rows) r.push(...rowReasons(F.rows, state)); else r.push('the rows were not read, because the schema differs');
  return r;
}

// What service_role holds, from the facts that grantsFacts() reads: the forbidden privileges on a relation and in the
// default privileges (outside the platform owner); empty when there is none.
// A membership counts also without INHERIT: SET ROLE gives the privileges of the role (the 0169 guard).
// serviceRoleForbiddenTableGrants also counts a membership route and ownership (PRG-3247). Thus a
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

function show(F) {
  console.log(`\nREAD\nmigrations applied: ${F.history.length}, latest ${F.history.at(-1)?.version}`);
  console.log(`god_record: ${F.rec.n} entries, seq ${F.rec.lo} to ${F.rec.hi}; by entry_kind ${JSON.stringify(F.kinds)}`);
  console.log(`god_record recomputed without schema public functions: ${F.ent.n} entries, last seq ${F.ent.last}; problems ${F.ent.bad.length}`);
  for (const b of F.ent.bad.slice(0, LIMIT)) console.log('  ' + b);
  console.log(`verify_god_chain(null, null): ${F.chain === null ? 'null (the chain is whole)' : F.chain}`);
  console.log(`rows (non-empty tables of schema public): ${F.counts.map((t) => `${t.name} ${t.n}`).join(', ')}`);
  console.log(`live GOD holdings: ${F.rows ? `${F.rows.god_live}; of a holder who is not admitted and is not a current identity: ${F.rows.god_not_current}` : 'not read, because the schema differs'}`);
  if (F.rows?.installation) console.log(`entitlement: installation ${F.rows.installation.length}, keys ${F.rows.entitlement_signers.length} (release ${F.rows.entitlement_signers.map((s) => s.release).join(', ') || 'none'}), files ${F.rows.entitlement_files.length}; is_entitled('sdd') ${F.rows.entitled}`);
  console.log(`event triggers (all schemas): ${F.events.map((e) => e.evtname).join(', ')}`);
  console.log(`triggers in schema public: ${F.triggers}; enabled state not as the migrations set it: ${F.triggerBad.length}`);
  console.log(`objects of schema public that postgres does not own: ${F.owners.length}`);
  for (const f of F.rlsAuto) console.log(`function public.rls_auto_enable(${f.args}) (the body is not printed): owner ${f.owner}; security definer ${f.security_definer}; ACL ${JSON.stringify(f.acl)}; sha256 of pg_get_functiondef ${f.def_sha256}`);
  showGrants(F.grants);
  console.log(`schema public against the snapshot (Types, Tables, Views, Sequences, Functions): ${F.schema.diffs.length} difference(s), 2 are allowed (rls_auto_enable, the Functions title)`);
  for (const d of F.schema.diffs.slice(0, LIMIT)) console.log('  ' + JSON.stringify(d));
  console.log(`not compared (the Supabase environment: header, Extensions, Default privileges): ${F.schema.info.length} difference(s)`);
  for (const d of F.schema.info) console.log('  ' + JSON.stringify({ section: d.section, key: d.key, kind: d.kind }));
}
// The state that a mode asks for: its name, or null with the reasons.
function judge(F, mode) {
  const tries = mode === 'after' ? ['fresh', 'tested'] : [mode], reasons = {};
  for (const s of tries) { reasons[s] = stateReasons(F, s); if (!reasons[s].length) return { state: s, reasons: {} }; }
  return { state: null, reasons };
}
'''
PROBE_MAIN = r'''
const { pathToFileURL } = await import('node:url');
const { readFileSync, readdirSync } = await import('node:fs');
const mode = process.env.PROBE_MODE;
const { connectClient } = await import(pathToFileURL(process.cwd() + '/scripts/pg-connect.mjs').href);
// The one declaration of the forbidden service_role privileges and its helpers, as readonly-checks.mjs
// uses them. serviceRoleForbiddenMemberHolds is the one query of the roles of service_role that own a public relation or
// hold a forbidden privilege on one.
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
// One snapshot: that of the state. before: schema.snapshot.sql at 71b38d3b8, which the guard writes from git. Else: this tree.
const SNAP = mode === 'grants' ? null : mode === 'before' ? readFileSync(process.env.PROBE_SNAPSHOT_BEFORE, 'utf8') : readFileSync('supabase/schema.snapshot.sql', 'utf8');
if (SNAP !== null && sha(SNAP) !== (mode === 'before' ? X.snapBefore : X.snapAfter)) throw new Error('the snapshot is not the pinned file');
const FILES = readdirSync('supabase/migrations').filter((f) => f.endsWith('.sql')).sort();

const TRIGGERS_SQL = `select c.relname as table, t.tgname as name, t.tgenabled as enabled, p.proname as function
  from pg_trigger t join pg_class c on c.oid = t.tgrelid join pg_namespace n on n.oid = c.relnamespace join pg_proc p on p.oid = t.tgfoid
  where n.nspname = 'public' and not t.tgisinternal order by c.relname, t.tgname`;
// The objects of schema public that postgres does not own (tables, views, sequences, functions and types of their own).
const OWNERS_SQL = `select 'relation' as kind, c.relname::text as name, pg_get_userbyid(c.relowner)::text as owner
  from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p', 'v', 'm', 'f', 'S') and pg_get_userbyid(c.relowner) <> 'postgres'
  union all select 'function', p.oid::regprocedure::text, pg_get_userbyid(p.proowner)::text
  from pg_proc p where p.pronamespace = 'public'::regnamespace and pg_get_userbyid(p.proowner) <> 'postgres' order by 1, 2`;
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

// The rows that the states need. The entitlement tables exist only after 0175.
// god_not_current counts the live GOD holdings that is_current_god does not accept: the holder is not an admitted person and not
// an identity that is not retired. No migration ends such a holding, and a new admission of the holder would give GOD back with
// no grant. The query reads the tables, not a function of schema public. The columns are the same at 0173 and at 0239.
async function rows(after, counts) {
  const R = { god_record: counts.find((t) => t.name === 'god_record')?.n ?? 0 };
  const [god] = await q(`select count(*)::int as live, count(*) filter (where not exists (select 1 from users u where u.id = h.user_id and u.admitted_at is not null)
      and not exists (select 1 from service_identities s where s.user_id = h.user_id and s.retired_at is null))::int as not_current
    from god_holders h where h.effective_to is null`);
  R.god_live = god.live; R.god_not_current = god.not_current;
  if (!after) return R;
  R.installation = await q('select id::text as id from installation');
  R.entitlement_signers = await q('select fingerprint, release from entitlement_signers order by 1');
  R.entitlement_files = await q(`select body ->> 'serial' as serial, body ->> 'installation_id' as installation, key_fingerprint as fingerprint from entitlement_files order by seq`);
  R.entitled = (await q(`select is_entitled('sdd') as ok`))[0].ok;
  return R;
}

async function facts() {
  const history = await q('select version, name from supabase_migrations.schema_migrations order by version');
  const [rec] = await q('select count(*)::bigint::text as n, min(seq)::text as lo, max(seq)::text as hi from god_record');
  const kinds = await q('select entry_kind, count(*)::int as n from god_record group by 1 order by 1');
  const T = await q(TRIGGERS_SQL);
  const mode4 = (t) => (X.always.includes(`${t.table}.${t.name}`) ? 'A' : 'O');
  const triggerBad = T.filter((t) => t.enabled !== mode4(t)).map((t) => `${t.table}.${t.name} is '${t.enabled}', expected '${mode4(t)}'`);
  for (const a of X.always) if (!T.some((t) => `${t.table}.${t.name}` === a)) triggerBad.push(`${a} is missing`);
  const counts = [];
  for (const { t } of await q(`select tablename::text as t from pg_tables where schemaname = 'public' order by 1`)) {
    const n = (await q(`select count(*)::int as n from public."${t}"`))[0].n;
    if (n) counts.push({ name: t, n });
  }
  const schema = schemaDiff(await render(c, FILES), SNAP);
  const events = await q(`select evtname, evtevent, evtenabled, evttags, evtfoid::regprocedure::text as fn
    from pg_event_trigger order by 1`);
  const rlsAuto = (await q(`select pg_get_function_identity_arguments(p.oid) as args, pg_get_userbyid(p.proowner) as owner,
      p.prosecdef as security_definer, l.lanname as language, p.provolatile as volatility, p.proconfig as config,
      pg_get_function_result(p.oid) as result, p.proacl::text[] as acl, pg_get_functiondef(p.oid) as def
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace join pg_language l on l.oid = p.prolang
    where n.nspname = 'public' and p.proname = 'rls_auto_enable' order by 1`)).map(({ def, ...f }) => ({ ...f, def_sha256: sha(def) }));
  const F = { history, rec, kinds, triggers: T.length, triggerBad, counts, schema, events, rlsAuto, owners: await q(OWNERS_SQL),
    ent: await entries(), grants: await grantsFacts() };
  // the functions of schema public are called only when the schema is the pinned one
  const same = schemaReasons(F).length === 0;
  F.chain = same ? (await q('select verify_god_chain(null, null)::text as v'))[0].v : 'not called, because the schema differs from the snapshot';
  F.rows = same ? await rows(mode !== 'before', counts) : null;
  if (F.rows && F.chain !== null) F.ent.bad.push(`verify_god_chain names seq ${F.chain}`);
  return F;
}

async function readOnly(work) {
  await c.query('begin transaction read only');
  try {
    await c.query("set local statement_timeout = '120s'");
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
    show(F);
    const J = judge(F, mode);
    if (J.state) console.log(`RESULT: the state is "${J.state}"`);
    else {
      code = 1;
      for (const [s, rs] of Object.entries(J.reasons)) {
        for (const r of rs.slice(0, LIMIT)) console.log(`  not "${s}": ${r}`);
        if (rs.length > LIMIT) console.log(`  not "${s}": ${rs.length - LIMIT} more reason(s)`);
      }
      console.log(`RESULT: refused, the state is not "${mode}"`);
    }
  }
} finally { await c.end(); }
// exitCode, not exit(): exit() can end the process before a long output to a pipe is written
process.exitCode = code;
'''
PROBE_SCRIPT = PROBE_LIB + PROBE_MAIN


class Refusal(Exception):
    pass


# What this run did to staging. The last lines of a stop print it, so that the operator knows if staging changed.
NOTHING = 'STAGING: this run started no write. Staging is as it was.'
PUSHED = 'STAGING: this run started the push. Files can be applied. Do not push again. Run the mode list first, then see STOPS.md.'
DONE = 'STAGING: the push ended and all files are applied. A check after it failed. Do not run a test on staging. See STOPS.md.'
TESTED = 'STAGING: this run started the test suite. The suite empties the tables of staging and adds test rows.'
STATUS = {'now': NOTHING}


def stop(code, reason):
    raise Refusal(code + ': ' + reason)


def require(ok, code, reason):
    if not ok:
        stop(code, reason)


def reason_of(refusal):
    """The reason of a stop without its code, for use in the text of another stop."""
    return str(refusal).split(': ', 1)[1]


def git(root, *args):
    return subprocess.check_output(['git', '-C', str(root), *args], text=True,
                                   env={**os.environ, 'GIT_OPTIONAL_LOCKS': '0'}).strip()


def digest(path):
    return sha256(path.read_bytes()).hexdigest()


def text_sha(text):
    return sha256(text.encode('utf-8')).hexdigest()


GRANT_LINE = re.compile(r'GRANT ([A-Z, ]+) ON TABLE public\.(\w+) TO service_role;')


def snapshot_before(root):
    """schema.snapshot.sql at 71b38d3b8, read from git (not from the tree), pinned by blob id and sha256."""
    require(git(root, 'rev-parse', SNAPSHOT_BEFORE_COMMIT + ':app/supabase/schema.snapshot.sql') == SNAPSHOT_BEFORE_BLOB,
            'S11', 'the blob of the 0173 snapshot is not the pinned one')
    data = subprocess.check_output(['git', '-C', str(root), 'cat-file', 'blob', SNAPSHOT_BEFORE_BLOB],
                                   env={**os.environ, 'GIT_OPTIONAL_LOCKS': '0'})
    require(sha256(data).hexdigest() == SNAPSHOT_BEFORE_SHA, 'S11', 'the 0173 snapshot is not the pinned file')
    return data.decode('utf-8')


def own_pins(app, before):
    """Offline: the pins of this guard agree with the two snapshots, the migrations and the code at EXPECTED_HEAD."""
    after = (app / 'supabase/schema.snapshot.sql').read_text(encoding='utf-8')
    require(text_sha(after) == SNAPSHOT_AFTER_SHA, 'S11', 'schema.snapshot.sql is not the pinned file')
    for snap, n in ((before, BEFORE), (after, AFTER)):
        require(snap.count('-- Migrations applied in order to an empty database: ' + str(n) + ' files, ') == 1, 'S11', 'a snapshot is not of ' + str(n) + ' files')
        require('\n-- rls_auto_enable\n' not in snap, 'S11', 'a snapshot has an rls_auto_enable block')
        require(not any(re.search(r'\b(' + '|'.join(FORBIDDEN) + r')\b', line) for line in snap.split('\n') if GRANT_LINE.fullmatch(line)),
                'S11', 'a snapshot gives service_role a forbidden privilege on a table')
    # the four privileges: the same as the one declaration in scripts/privilege-catalog.mjs
    catalog = (app / 'scripts/privilege-catalog.mjs').read_text(encoding='utf-8')
    found = re.findall(r'^export const SERVICE_ROLE_FORBIDDEN_TABLE_PRIVILEGES = Object\.freeze\(\[([^\]]*)\]\);$', catalog, re.M)
    require(len(found) == 1 and re.findall(r'"([A-Z]+)"', found[0]) == FORBIDDEN, 'S11',
            'FORBIDDEN is not SERVICE_ROLE_FORBIDDEN_TABLE_PRIVILEGES of scripts/privilege-catalog.mjs')
    # the rows of the test harness: the same as tests/test-entitlement.mjs
    harness = (app / 'tests/test-entitlement.mjs').read_text(encoding='utf-8')
    require('export const TEST_INSTALLATION = "' + HARNESS_INSTALLATION + '";' in harness and
            'export const TEST_SIGNER_FINGERPRINT = "e".repeat(64);' in harness and
            "values ($1, '" + HARNESS_RELEASE + "')" in harness, 'S11', 'the test harness installs other entitlement rows than the pinned ones')
    # the triggers enabled ALWAYS: replay every create, drop, enable and disable of a trigger in migration order
    state = {}
    stmt = re.compile(r'create\s+(?:or\s+replace\s+)?(?:constraint\s+)?trigger\s+(\w+)[^;]*?\son\s+(?:public\.)?(\w+)'
                      r'|drop\s+trigger\s+(?:if\s+exists\s+)?(\w+)\s+on\s+(?:public\.)?(\w+)'
                      r'|alter\s+table\s+(?:only\s+)?(?:public\.)?(\w+)\s+(enable|disable)(\s+always|\s+replica)?\s+trigger\s+(\w+)',
                      re.IGNORECASE)
    for f in sorted((app / 'supabase/migrations').glob('*.sql')):  # 0001 to 0239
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
            all(state.get(t) == 'A' for t in TRIGGERS_ALWAYS), 'S11', 'the migrations enable other triggers than TRIGGERS_ALWAYS ALWAYS')
    # the entry hash helpers are the same in both snapshots, so one recompute serves both states
    for n in ('god_entry_canonical', 'god_entry_sha256', 'canonical_sha256'):
        old, new = (snap.split('\n-- ' + n + '\n', 1)[1].split('\n\n', 1)[0] for snap in (before, after))
        require(old == new, 'S11', 'the entry hash helper ' + n + ' differs between the snapshots')
    canonical_parts(app)


def snapshot_function(snap, name, signature):
    """The header and the body of a function of the snapshot that has no EXECUTE beyond the owner."""
    block = snap.split('\n-- ' + name + '\n', 1)[1].split('\n-- no EXECUTE beyond the owner: ' + signature, 1)[0]
    head, body = block.split('\nAS $function$', 1)
    require(body.endswith('$function$;'), 'S11', 'the snapshot block of ' + name + ' has another shape')
    return head, body[:-len('$function$;')]


def canonical_parts(app):
    """The expression and the settings of god_entry_canonical, as the snapshot holds them (own_pins checks them)."""
    snap = (app / 'supabase/schema.snapshot.sql').read_text(encoding='utf-8')   # the same in both snapshots (own_pins)
    head, body = snapshot_function(snap, 'god_entry_canonical', 'FUNCTION public.god_entry_canonical(r god_record)')
    expr = body.strip()
    require(expr.startswith('select jsonb_build_object(') and expr.endswith(')'), 'S11', 'god_entry_canonical has another shape')
    settings = ['set local ' + line.strip()[len('SET '):].replace(' TO ', ' to ', 1)
                for line in head.split('\n') if line.startswith(' SET ') and not line.startswith(' SET search_path ')]
    require(len(settings) == 5, 'S11', 'god_entry_canonical sets other settings')
    return expr[len('select '):], settings


def probe_expect(app):
    """The expectations that the probe reads from PROBE_EXPECT."""
    expr, settings = canonical_parts(app)
    return {'snapBefore': SNAPSHOT_BEFORE_SHA, 'snapAfter': SNAPSHOT_AFTER_SHA, 'always': TRIGGERS_ALWAYS,
            'canonicalExpr': expr, 'canonicalSettings': settings, 'events': EVENT_TRIGGERS,
            'rlsDefSha': RLS_AUTO_ENABLE_DEF_SHA, 'rlsBlockSha': RLS_AUTO_ENABLE_BLOCK_SHA, 'rlsFacts': RLS_AUTO_ENABLE_FACTS,
            'before': BEFORE, 'after': AFTER, 'names': {n[:4]: n[5:-len('.sql')] for n in FILES}, 'godBefore': GOD_RECORD_BEFORE,
            'harness': {'installation': HARNESS_INSTALLATION, 'fingerprint': HARNESS_FINGERPRINT, 'release': HARNESS_RELEASE}}


def staging_url():
    """The value of the one STAGING_DATABASE_URL line. Each line is read. Only this value is kept."""
    require(ENV_FILE.is_file() and not ENV_FILE.is_symlink(), 'S12', 'env file missing or a link')
    entries = []
    with ENV_FILE.open() as f:
        for line in f:
            key, sep, _ = line.partition('=')
            if sep and key.strip() == ENV_KEY:
                value = line.split('=', 1)[1].strip()
                if len(value) > 1 and value[0] in ('"', "'") and value[-1] == value[0]:
                    value = value[1:-1]
                entries.append(value)
    require(len(entries) == 1, 'S12', 'expected exactly one ' + ENV_KEY + ' line')
    return entries[0]


def ls_migrations(root, commit):
    """{file name: git entry (mode, type, blob)} of the migrations folder of a commit."""
    out = {}
    for line in git(root, 'ls-tree', commit + ':app/supabase/migrations').splitlines():
        entry, name = line.split('\t', 1)
        if name.endswith('.sql'):
            out[name] = entry
    return out


def merged_check(root):
    """The pushed files are the merged files. EXPECTED_HEAD is on origin/main. The migrations of origin/main have each number
    once and no gap. Its 0001 to 0239 are the files of EXPECTED_HEAD, name by name and blob by blob. origin/main can hold more
    migrations after 0239. This guard does not push them."""
    require(subprocess.run(['git', '-C', str(root), 'merge-base', '--is-ancestor', EXPECTED_HEAD, MERGED_REF],
                           env={**os.environ, 'GIT_OPTIONAL_LOCKS': '0'}, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL).returncode == 0,
            'S03', 'commit ' + EXPECTED_HEAD[:9] + ' is not on origin/main: the pull request is not merged, or the fetch of command.txt did not run')
    main = ls_migrations(root, MERGED_REF)
    numbers = sorted(n[:4] for n in main)
    twice = sorted({n for n in numbers if numbers.count(n) > 1})
    require(not twice, 'S04', 'origin/main has two migrations with the number ' + ', '.join(twice))
    gap = [f'{i:04d}' for i in range(1, max(AFTER, len(numbers)) + 1) if f'{i:04d}' not in numbers]
    require(not gap, 'S04', 'origin/main has a gap in the migration numbers: ' + ', '.join(gap[:20]))
    ours = ls_migrations(root, EXPECTED_HEAD)
    main = {n: e for n, e in main.items() if int(n[:4]) <= AFTER}
    differ = sorted(n for n in {*main, *ours} if main.get(n) != ours.get(n))
    require(not differ, 'S05', 'origin/main and commit ' + EXPECTED_HEAD[:9] + ' do not have the same files: ' + ', '.join(differ[:20]))


def validate(root=ROOT, ambient=None):
    ambient = os.environ if ambient is None else ambient
    # PRODUCTION_DATABASE_URL and all other database or TLS variables must not be in the environment.
    # The guard and its children see only the staging values that the guard reads itself.
    forbidden = {'DATABASE_URL', 'PRODUCTION_DATABASE_URL', 'STAGING_DATABASE_URL', 'THROWAWAY_DATABASE',
                 'SUPABASE_DB_URL', 'SUPABASE_DB_PASSWORD', 'SUPABASE_CA_FILE', 'NODE_TLS_REJECT_UNAUTHORIZED'}
    found = sorted(k for k in ambient if k in forbidden or k.startswith('PG'))
    require(not found, 'S02', 'the shell has database or TLS variables: ' + ', '.join(found))
    merged_check(root)
    require(git(root, 'rev-parse', 'HEAD') == EXPECTED_HEAD, 'S06', 'the worktree is not at commit ' + EXPECTED_HEAD[:9])
    require(git(root, 'rev-parse', 'HEAD:app') == EXPECTED_TREE, 'S06', 'the tree of app/ is not the pinned one')
    require(git(root, 'branch', '--show-current') == EXPECTED_BRANCH, 'S06', 'the branch is not ' + EXPECTED_BRANCH)
    require(not git(root, 'status', '--porcelain', '--untracked-files=all', '--', 'app'), 'S06', 'app/ has uncommitted or untracked files')
    app = root / 'app'
    # git ignores these files, so the status above does not show them. A program of app/ could read a wrong address from one.
    env_files = sorted(p.relative_to(root).as_posix() for d in (app, app / 'supabase') for p in d.glob('.env*') if p != app / '.env.example')
    require(not env_files, 'S06', 'the run worktree has an env file: ' + ', '.join(env_files))
    migrations = app / 'supabase/migrations'
    local = sorted(p.name for p in migrations.glob('*.sql'))
    require([n[:4] for n in local] == [f'{i:04d}' for i in range(1, AFTER + 1)] and local[BEFORE:] == list(FILES),
            'S07', f'the local migrations are not exactly 0001 to {AFTER:04d} with the pinned names')
    for name, expected in FILES.items():
        require(digest(migrations / name) == expected, 'S08', 'the SHA-256 of ' + name + ' is not the pinned one')
    ca = app / 'supabase/prod-ca-2021.crt'
    require(digest(ca) == CA_SHA, 'S09', 'the CA file is not the pinned one')
    require(digest(app / 'supabase/config.toml') == CONFIG_SHA, 'S09', 'config.toml is not the pinned one')
    require(CLI.is_file() and digest(CLI) == CLI_SHA, 'S09', 'the Supabase CLI is missing or is not the pinned ' + CLI_VERSION)
    require((app / 'node_modules/.package-lock.json').is_file(), 'S10', 'the packages are not installed (step "once" of command.txt)')
    before = snapshot_before(root)
    own_pins(app, before)
    return {'snap_before': before, 'root': root, 'app': app, 'ca': ca, **target(ca, ambient)}


def target(ca, ambient):
    """The connection to staging, and only to staging."""
    raw = staging_url()
    try:
        u = urlsplit(raw)
        # Only the staging session pooler: user postgres.<staging ref>, the pinned host, port 5432, database postgres.
        # Any other project or host (production included) is refused here, before a connection is made.
        valid = (u.scheme in ('postgres', 'postgresql') and
                 unquote(u.username or '') == 'postgres.' + STAGING_REF and
                 u.hostname == HOST and u.port == 5432 and u.path == '/postgres' and
                 '?' not in raw and '#' not in raw and bool(u.password) and
                 not any(c.isspace() for c in raw))
    except ValueError:
        valid = False
    require(valid, 'S13', 'STAGING_DATABASE_URL in the env file is not the session pooler of the staging project; no connection was made. The staging project is ' + STAGING_REF)
    segment = u.password   # the password as written in the URL (percent-encoded or not)
    password = unquote(segment)
    require(not any(c in password for c in '\r\n\x00'), 'S13', 'invalid password encoding')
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
    return {'env': env, 'node_url': base, 'password': password, 'secrets': secret_pattern(secrets), 'cli_url': cli_url}


def secret_pattern(secrets):
    # longest first, so that a form which holds a shorter form is replaced whole
    return re.compile('|'.join(re.escape(s) for s in sorted(secrets, key=len, reverse=True)), re.IGNORECASE)


def redact(ctx, text):
    return ctx['secrets'].sub('[REDACTED]', text)


WITHHELD = '[a line that is not valid UTF-8 is withheld]'


def end_group(process):
    """End the child and each program of its process group. A program that starts during the kill can miss it, so it repeats."""
    for i in range(200):
        try:
            os.killpg(process.pid, signal.SIGKILL)
        except (ProcessLookupError, PermissionError):   # none is left to end (macOS gives PermissionError for ended programs)
            if i >= 10:
                break
        time.sleep(0.05)
    process.wait()


def run(ctx, args, *, env=None):
    process = subprocess.Popen(args, cwd=ctx['app'], env=env or ctx['env'], encoding='utf-8', errors='replace',
                               stdout=subprocess.PIPE, stderr=subprocess.STDOUT, start_new_session=True)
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
        # The read loop failed or a signal came. End the child and the programs it started (npm starts vitest), so that
        # none continues without the guard.
        end_group(process)
        raise
    code = process.wait()
    require(code == 0, 'S20', 'the command failed with exit ' + str(code))
    return ''.join(lines)


def cli(ctx, *args):
    return run(ctx, [str(CLI), *args, *CLI_FLAGS, '--db-url', ctx['cli_url']])


def listed(ctx):
    """The (local, remote) version pairs of `migration list`, from its text table (cells in backquotes, '|' between)."""
    out = cli(ctx, 'migration', 'list')
    cells = [[x.strip(' `') for x in line.split('|')] for line in out.splitlines() if line.count('|') == 2]
    return [(a, b) for a, b, _ in cells if a.isdigit() or b.isdigit()]


def at(ctx, n):
    """Read only: staging holds exactly 0001 to n, and only the files after n are pending."""
    want = [(f'{i:04d}', f'{i:04d}') for i in range(1, n + 1)] + [(f'{i:04d}', '') for i in range(n + 1, AFTER + 1)]
    have = listed(ctx)
    if have != want:
        remote = [b for _, b in have if b]
        missing = [v for v in (f'{i:04d}' for i in range(1, n + 1)) if v not in remote]
        extra = [v for v in remote if v not in {f'{i:04d}' for i in range(1, n + 1)}]
        stop('S14' if n == BEFORE else 'S18', f'staging does not hold exactly 0001 to {n:04d}. Versions on staging: {len(remote)}, latest '
             + (max(remote) if remote else 'none') + '; missing: ' + (', '.join(missing[:20]) or 'none') + '; not expected: ' + (', '.join(extra[:20]) or 'none'))
    print(f'AT {n:04d}: 0001 to {n:04d} local = remote, {AFTER - n} files pending', flush=True)


def exact_dry_run(ctx):
    out = cli(ctx, 'db', 'push', '--dry-run', '--skip-vault')
    names = re.findall(r'\b\d{4}_[A-Za-z0-9_]+\.sql\b', out)
    require(names == list(FILES), 'S16', f'the dry run lists {len(names)} files, not exactly the {len(FILES)} pinned files in their order')
    print(f'EXACT DRY RUN: {len(names)}/{len(FILES)} pinned files, 0174 to {AFTER:04d} only', flush=True)


def probe(ctx, env, mode):
    # the 0173 snapshot goes to the node child in a private temporary file, removed after the read
    with tempfile.TemporaryDirectory() as tmp:
        path = Path(tmp) / 'schema.snapshot.before.sql'
        path.write_bytes(ctx['snap_before'].encode('utf-8'))
        try:
            run(ctx, ['node', '--input-type=module', '-e', PROBE_SCRIPT],
                env={**env, 'PROBE_MODE': mode, 'PROBE_EXPECT': json.dumps(probe_expect(ctx['app'])), 'PROBE_SNAPSHOT_BEFORE': str(path)})
        except Refusal:
            stop('S15' if mode == 'before' else 'S20' if mode == 'grants' else 'S19',
                 'service_role can get a forbidden privilege, or the read failed; see the lines above' if mode == 'grants' else
                 'the read of staging does not show the state "' + mode + '", or the read failed; see the lines above')


def suite_report(ctx, report):
    """The vitest report of this run: it names each test file of the tree once, and no test failed. It is saved after the redaction."""
    require(report.is_file(), 'S22', 'the suite wrote no report')
    raw = report.read_bytes()
    try:
        text = redact(ctx, raw.decode('utf-8'))
    except UnicodeDecodeError:
        stop('S22', 'the report is not valid UTF-8; it is not saved')
    require(not ctx['secrets'].search(text), 'S22', 'the report still holds a secret after the redaction; it is not saved')
    # the name holds the start of the hash, so a second run does not replace the report of the first one
    saved = Path(__file__).parent / ('suite-vitest-' + text_sha(text)[:8] + '.json')
    saved.write_bytes(text.encode('utf-8'))
    print('SAVED: ' + saved.name + ' sha256 ' + digest(saved), flush=True)
    try:
        data = json.loads(text)
    except ValueError:
        stop('S22', 'the report is not complete JSON')
    skipped = {}
    for f in data['testResults']:
        n = sum(1 for t in f['assertionResults'] if t['status'] != 'passed' and t['status'] != 'failed')
        if n:
            skipped[f['name'].split('/app/', 1)[-1]] = n
    print(f"SUITE: {len(data['testResults'])} files; {data['numPassedTests']} passed, {data['numFailedTests']} failed, {sum(skipped.values())} not run", flush=True)
    for name, n in sorted(skipped.items()):
        print(f'  not run: {n} in {name}', flush=True)
    failed = sorted(f['name'].split('/app/', 1)[-1] for f in data['testResults'] if f['status'] != 'passed')
    require(data['success'] is True and data['numFailedTests'] == 0 and not failed, 'S21', 'failed test files: ' + ', '.join(failed[:20]))
    have = sorted(f['name'].split('/app/', 1)[-1] for f in data['testResults'])
    require(have == test_files(ctx['app']), 'S22', 'the report does not name each test file once')


def test_files(app):
    return sorted(p.relative_to(app).as_posix() for p in (app / 'tests').rglob('*.test.ts'))


def main():
    require(len(sys.argv) == 2 and sys.argv[1] in MODES, 'S01', 'the mode must be one of ' + ', '.join(sorted(MODES)))
    mode = sys.argv[1]
    ctx = validate()
    print('GUARD PASSED: commit ' + EXPECTED_HEAD + ' is on origin/main; app clean; staging ' + STAGING_REF, flush=True)
    print('TLS verify-full; pinned CA ' + CA_SHA + '; config ' + CONFIG_SHA, flush=True)
    print('Supabase CLI ' + CLI_VERSION + ' ' + CLI_SHA, flush=True)
    for name, value in FILES.items():
        print(value + '  ' + name, flush=True)
    if mode == 'validate':
        return
    # The node children get the password-free URL, the password in PGPASSWORD and the pinned CA. No other PG variable.
    env = {k: v for k, v in ctx['env'].items() if not k.startswith('PG')}
    env.update(STAGING_DATABASE_URL=ctx['node_url'], PGPASSWORD=ctx['password'], SUPABASE_CA_FILE=str(ctx['ca']))
    if mode == 'list':                      # read only: what staging holds. It judges nothing
        cli(ctx, 'migration', 'list')
    elif mode in ('dry-run', 'push'):
        at(ctx, BEFORE)                     # read only: exactly 0001 to 0173
        probe(ctx, env, 'before')           # read only
        exact_dry_run(ctx)
        if mode == 'push':
            ctx = validate()                # check again immediately before the write
            at(ctx, BEFORE)
            probe(ctx, env, 'before')
            STATUS['now'] = PUSHED
            try:
                cli(ctx, 'db', 'push', '--yes', '--skip-vault')
            except Refusal as e:
                # Show the state after the failed push in the evidence (read only), then refuse. Nothing is repaired.
                print('PUSH FAILED: the migration list after it, read only:', flush=True)
                try:
                    cli(ctx, 'migration', 'list')
                except Refusal as listing:
                    print('the list after the failed push also failed: ' + str(listing), flush=True)
                stop('S17', 'the push failed (' + reason_of(e) + '); the CLI applies each file in its own transaction, so the files before the failed one can stay')
            at(ctx, AFTER)                  # read only: exactly 0001 to 0239, nothing pending
            STATUS['now'] = DONE
            probe(ctx, env, 'fresh')        # read only: the state after the push, with no other row
            print('PUSHED: staging holds 0001 to ' + f'{AFTER:04d}', flush=True)
    elif mode == 'postcheck':
        at(ctx, AFTER)                      # read only
        probe(ctx, env, 'after')            # read only
    elif mode == 'readonly':
        at(ctx, AFTER)                      # read only
        failure = None
        try:
            run(ctx, ['node', 'scripts/readonly-checks.mjs', 'STAGING_DATABASE_URL'], env=env)   # read only; must pass
        except Refusal as e:
            failure = e                     # the grants facts are printed also when the check fails
        print('SERVICE_ROLE PRIVILEGE FACTS (read only):', flush=True)
        probe(ctx, env, 'grants')           # read only
        if failure:
            stop('S20', 'readonly-checks.mjs failed: ' + reason_of(failure))
    elif mode == 'suite':
        at(ctx, AFTER)                      # read only, before anything is written: the suite runs only on staging at 0239
        probe(ctx, env, 'after')            # read only
        report = ctx['app'] / 'tests/reports/vitest.json'
        report.unlink(missing_ok=True)      # git ignores it; an older report must not stand in for this run
        STATUS['now'] = TESTED
        failure = None
        try:
            run(ctx, SUITE, env=env)
        except Refusal as e:
            failure = e                     # the report and the read come also when a test failed
        try:
            suite_report(ctx, report)
            if failure:
                stop('S21', 'npm test failed: ' + reason_of(failure))
        except Refusal as e:
            failure = e
        print('AFTER THE SUITE: the read again (read only)', flush=True)
        try:
            probe(ctx, env, 'after' if failure else 'tested')
        except Refusal as e:
            stop('S19', reason_of(e) + ('; the suite also stopped: ' + str(failure) if failure else ''))
        if failure:
            raise failure


def interrupted(number, frame):
    raise KeyboardInterrupt('the signal ' + signal.Signals(number).name + ' ended the run')


def program():
    for s in (signal.SIGINT, signal.SIGTERM, signal.SIGHUP):
        if s != signal.SIGHUP or signal.getsignal(s) != signal.SIG_IGN:   # nohup stays in force
            signal.signal(s, interrupted)
    try:
        main()
    except Refusal as e:
        print('STOP ' + str(e), flush=True)
        print(STATUS['now'], flush=True)
        sys.exit(3)
    except BaseException:
        # an interruption or a fault of the guard itself: the operator still sees if this run started a write
        print('STOPPED WITHOUT A STOP CODE: see the error below', flush=True)
        print(STATUS['now'], flush=True)
        raise


if __name__ == '__main__':
    program()
