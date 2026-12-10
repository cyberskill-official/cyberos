#!/usr/bin/env python3
"""Offline checks of guard.py: no database, no env file, no network. Run: python3 guard_offline_test.py (exit 0 = pass).

It checks the pins against the tree, the comparison and the classification of the probe (PROBE_LIB) against the read of
staging at 0171 (../staging-0171-2026-12-10/postcheck.txt) and against renderings made from the two snapshots, the syntax of
the full probe script, and the order of the steps of main().
"""
from pathlib import Path
import contextlib
import importlib.util
import io
import json
import os
import subprocess
import sys
import tempfile

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('guard', HERE / 'guard.py')
guard = importlib.util.module_from_spec(spec)
spec.loader.exec_module(guard)
ROOT = guard.ROOT
APP = ROOT / 'app'
OPS = HERE.parent
FAILS = []


def check(ok, what):
    print(('ok   ' if ok else 'FAIL ') + what)
    if not ok:
        FAILS.append(what)


def refused(fn, *args, **kw):
    try:
        fn(*args, **kw)
    except guard.Refusal as e:
        return str(e)
    return None


# The env file is never read here: these stand-ins make any read fail loudly.
guard.ENV_FILE = Path('/nonexistent/offline-test/.env.local')
guard.staging_url = lambda: (_ for _ in ()).throw(AssertionError('the offline test must not read the env file'))

# 1. The pins against the tree.
git = lambda *a: guard.git(ROOT, *a)
check(git('rev-parse', guard.EXPECTED_HEAD + ':app') == guard.EXPECTED_TREE, 'EXPECTED_TREE is the app tree of EXPECTED_HEAD')
check(git('rev-parse', 'HEAD:app') == guard.EXPECTED_TREE, 'this branch has the same app tree')
for name, pin in guard.FILES.items():
    check(guard.digest(APP / 'supabase/migrations' / name) == pin, 'migration pin ' + name)
check(guard.digest(APP / 'supabase/prod-ca-2021.crt') == guard.CA_SHA, 'CA pin')
check(guard.digest(APP / 'supabase/config.toml') == guard.CONFIG_SHA, 'config pin')
check(guard.CLI.is_file() and guard.digest(guard.CLI) == guard.CLI_SHA, 'Supabase CLI pin')
local = sorted(p.name for p in (APP / 'supabase/migrations').glob('*.sql'))
check(len(local) == guard.AFTER and local[guard.BEFORE:] == list(guard.FILES), 'local migrations are 0001 to 0173')
for name in guard.SUITE_FILES:
    check((APP / name).is_file(), 'suite file exists: ' + name)
P, A, G = 'tests/api/paired_credentials.test.ts', 'tests/agent_membership.test.ts', 'tests/service_role_grants.test.ts'
check(guard.SUITE_FILES == [P, A, G], 'the suite files and their order')
check(guard.SUITE_STEPS == [(P, [], {'passed': 28}), (A, ['-t', guard.AGENT_FILTER], {'passed': 9, 'skipped': 24}),
                            (G, [], {'passed': 10, 'skipped': 4})],
      'the suite steps: each with its exact counts (La of the 0171 guard: no step without a count)')
# the -t filter of step 2 matches exactly the 9 test names of 0172 that grant no GOD, and no describe title
# (vitest matches the full name: the describe titles and the test name)
am = (APP / A).read_text(encoding='utf-8').split('\n')
TITLE = ('it(', 'it.', 'describe(', 'test(')
names = [n for n, line in enumerate(am, 1) if line.lstrip().startswith(TITLE) and guard.re.search(guard.AGENT_FILTER, line)]
check(names == [136, 159, 169, 201, 371, 386, 395, 407, 418], 'agent_membership.test.ts: the filter matches the titles at lines ' + str(names))
check(sum(1 for line in am if line.lstrip().startswith(('it(', 'it.'))) == 33, 'agent_membership.test.ts has 33 tests (9 run, 24 skip)')
check('grant_god' in '\n'.join(am[398:406]) and 399 not in names, 'the test at line 399 (grant_god) is not in the filter')
# In each filtered test (from its line to the next test or the end of its describe), a call that writes the GOD record
# (grant_god, revoke_god, a GOD act) comes only after the test opens withRollback, which rolls it back.
GOD_WRITE = ('grant_god', 'revoke_god', 'propose_god_act', 'approve_god_act', 'applyingAct(', 'record_god_restore', 'correct_god_entry')
for a, b in zip([136, 159, 169, 201, 371, 386, 395, 407, 418], [153, 169, 201, 217, 386, 395, 399, 418, 437]):
    body = am[a - 1:b - 1]
    first = next((i for i, line in enumerate(body) if 'withRollback(' in line), len(body))
    check(not any(w in line for line in body[:first] for w in GOD_WRITE), f'agent_membership.test.ts line {a}: no GOD record write outside withRollback')
pc = (APP / P).read_text(encoding='utf-8').split('\n')
check('0173' in pc[107] and pc[107].lstrip().startswith('it('), 'paired_credentials.test.ts: the 0173 test is at line 108')
check(sum(1 for line in pc if line.lstrip().startswith(('it(', 'it.'))) == 28 and
      sum(1 for line in pc if 'it.skipIf(!process.env.STAGING_DATABASE_URL)' in line) == 3,
      'paired_credentials.test.ts has 28 tests; 3 run only in remote mode')
# the suite files run in remote mode: they open the database through tests/db.ts (open() uses STAGING_DATABASE_URL when it is set)
for name in guard.SUITE_FILES:
    text = (APP / name).read_text(encoding='utf-8')
    check(('from "./db"' in text and 'open(' in text) or ('from "../db"' in text and 'from "./_harness"' in text), 'suite file opens the database through tests/db.ts: ' + name)
check('if (process.env.STAGING_DATABASE_URL) return openRemote(' in (APP / 'tests/db.ts').read_text(encoding='utf-8'),
      'tests/db.ts opens staging in remote mode')
snap0171 = guard.snapshot_0171(ROOT)
check(True, 'snapshot_0171: blob and sha256 pins')
check(refused(guard.probe_pins, APP, snap0171) is None, 'probe_pins: all offline pins agree')
snap0173 = (APP / 'supabase/schema.snapshot.sql').read_text(encoding='utf-8')
# both snapshots: no EXECUTE on move_org_admin beyond the owner; the new function and its grant only in the 0173 snapshot
MOVE_GRANT = 'GRANT EXECUTE ON ' + guard.MOVE_SIGNATURE + ' TO service_role;'
MOVE_NONE = '-- no EXECUTE beyond the owner: ' + guard.MOVE_SIGNATURE
for n, snap in (('0171', snap0171), ('0173', snap0173)):
    check(snap.count(MOVE_GRANT) == 0 and snap.count(MOVE_NONE) == 1, 'the ' + n + ' snapshot: no EXECUTE on move_org_admin beyond the owner')
check(snap0171.count('agent_account_not_current_detail') == 0 and snap0173.count(guard.DETAIL_GRANT) == 1,
      'the new function and its one grant are only in the 0173 snapshot')
check(len(guard.SNAPSHOT_BLOCKS) == 8 and [k for k, (o, _) in guard.SNAPSHOT_BLOCKS.items() if o is None] == ['-- agent_account_not_current_detail'],
      'SNAPSHOT_BLOCKS: 7 changed blocks and 1 new block')

# probe_pins refuses a changed input
check(refused(guard.probe_pins, APP, snap0171.replace('-- Migrations applied in order to an empty database: 171', '-- x', 1)) is not None,
      'probe_pins refuses another 0171 snapshot')
old = guard.FORBIDDEN
guard.FORBIDDEN = ['MAINTAIN', 'REFERENCES', 'TRIGGER']
check('privilege-catalog' in (refused(guard.probe_pins, APP, snap0171) or ''), 'probe_pins refuses a FORBIDDEN that is not the declaration')
guard.FORBIDDEN = old
# The difference check itself, with the snapshot pins out of the way (the pins alone would refuse any other file).
pins = (guard.SNAPSHOT_0171_SHA, guard.SNAPSHOT_0173_SHA)
def pins_for(before, after):
    guard.SNAPSHOT_0171_SHA, guard.SNAPSHOT_0173_SHA = guard.text_sha(before), guard.text_sha(after)
    try:
        return refused(guard.probe_pins, APP, before, after)
    finally:
        guard.SNAPSHOT_0171_SHA, guard.SNAPSHOT_0173_SHA = pins
def change_line(snap, find, new):
    lines = snap.split('\n')
    i = lines.index(find)
    return '\n'.join(lines[:i] + [new] + lines[i + 1:])
lines = snap0173.split('\n')
check(pins_for(snap0171, snap0173) is None, 'probe_pins with the pins recomputed: the real snapshots agree')
# a line before the function blocks, in a block that does not change, in a changed block, and after the blocks
fi = lines.index('-- god_operations')
check('differ in other lines' in (pins_for(snap0171, '\n'.join(lines[:10] + [lines[10] + ' '] + lines[11:])) or ''),
      'probe_pins refuses one more changed line before the function blocks')
check('changed function blocks are not SNAPSHOT_BLOCKS' in (pins_for(snap0171, '\n'.join(lines[:fi + 2] + [lines[fi + 2] + ' '] + lines[fi + 3:])) or ''),
      'probe_pins refuses a change in a function block that 0172 and 0173 do not change')
ai = lines.index('-- add_member')
check('-- add_member is not the pinned block' in (pins_for(snap0171, '\n'.join(lines[:ai + 3] + [lines[ai + 3] + ' '] + lines[ai + 3 + 1:])) or ''),
      'probe_pins refuses another changed block')
check('after the function blocks' in (pins_for(snap0171, snap0173 + '\n-- x') or ''), 'probe_pins refuses a change after the function blocks')
check('differ in other lines' in (pins_for(snap0171, snap0171) or ''), 'probe_pins refuses a 0173 snapshot without the 0172 and 0173 change')
# the new block: removed, or given another grant
di = lines.index('-- agent_account_not_current_detail')
de = lines.index('', di)
check('new function blocks are not SNAPSHOT_BLOCKS' in (pins_for(snap0171, '\n'.join(lines[:di] + lines[de + 1:])) or ''),
      'probe_pins refuses a 0173 snapshot without the new block')
saved_blocks = dict(guard.SNAPSHOT_BLOCKS)
try:
    anon = change_line(snap0173, guard.DETAIL_GRANT, guard.DETAIL_GRANT.replace('TO service_role', 'TO anon'))
    k = '-- agent_account_not_current_detail'
    guard.SNAPSHOT_BLOCKS[k] = (None, guard.text_sha(dict(guard.snapshot_parts(anon)[1])[k]))
    check('has other grants or another place' in (pins_for(snap0171, anon) or ''), 'probe_pins refuses the new block with EXECUTE for anon')
    guard.SNAPSHOT_BLOCKS = dict(saved_blocks)
    # a replaced block that changes its EXECUTE line (the block pin follows the change, so that only the grant check refuses)
    k = '-- revoke_paired_credential'
    grant = next(l for l in dict(guard.snapshot_parts(snap0173)[1])[k].split('\n') if l.startswith('GRANT '))
    moved = change_line(snap0173, grant, grant.replace('TO service_role', 'TO authenticated'))
    guard.SNAPSHOT_BLOCKS[k] = (saved_blocks[k][0], guard.text_sha(dict(guard.snapshot_parts(moved)[1])[k]))
    check('changes its EXECUTE lines' in (pins_for(snap0171, moved) or ''), 'probe_pins refuses a replaced block that changes its EXECUTE line')
finally:
    guard.SNAPSHOT_BLOCKS = saved_blocks
grant = next(i for i, l in enumerate(lines) if guard.GRANT_LINE.fullmatch(l))
bad = lines[grant].replace('GRANT ', 'GRANT TRUNCATE, ', 1)
check(pins_for(change_line(snap0171, lines[grant], bad), '\n'.join(lines[:grant] + [bad] + lines[grant + 1:])) == 'a snapshot gives service_role a forbidden privilege on a table',
      'probe_pins refuses a snapshot GRANT line with a forbidden privilege')
# move_org_admin with the 0170 EXECUTE grant again, in both snapshots (the same change, so that the block check passes)
regrant = lambda snap: snap.replace(MOVE_NONE, MOVE_GRANT, 1)
check('EXECUTE on move_org_admin' in (pins_for(regrant(snap0171), regrant(snap0173)) or ''), 'probe_pins refuses EXECUTE on move_org_admin')
# a caller that is not SECURITY DEFINER in both snapshots (the same change in both, so that the block check passes)
def invoker(snap):
    head, rest = snap.split('\n-- hand_over_org_admin\n', 1)
    return head + '\n-- hand_over_org_admin\n' + rest.replace('\n SECURITY DEFINER\n', '\n SECURITY INVOKER\n', 1)
check('the caller hand_over_org_admin' in (pins_for(invoker(snap0171), invoker(snap0173)) or ''),
      'probe_pins refuses a caller of move_org_admin that is not SECURITY DEFINER')
# the two migrations: their top-level statements
for name in guard.NAMES:
    mig = (APP / 'supabase/migrations' / name).read_text(encoding='utf-8')
    check(refused(guard.migration_top, name, mig) is None, 'the statements of ' + name + ' are the pinned statements')
    check(refused(guard.migration_top, name, mig + '\ngrant execute on function add_member(uuid) to anon;\n') is not None,
          'migration_top refuses one more statement in ' + name)
m2 = (APP / 'supabase/migrations' / guard.NAMES[0]).read_text(encoding='utf-8')
check(refused(guard.migration_top, guard.NAMES[0], m2.replace('to service_role;', 'to anon;', 1)) is not None,
      'migration_top refuses the grant of the new function to another role')
check(refused(guard.migration_top, guard.NAMES[0], m2.replace('from public, anon, authenticated;', 'from public;', 1)) is not None,
      'migration_top refuses a revoke that leaves anon and authenticated')

# validate refuses before it reads the env file: ambient database variables, and a HEAD that is not EXPECTED_HEAD
check(refused(guard.validate, ROOT, {'PGPASSWORD': 'x'}) == 'ambient database/TLS variables must be unset', 'validate refuses ambient PG variables')
check(refused(guard.validate, ROOT, {'PRODUCTION_DATABASE_URL': 'x'}) == 'ambient database/TLS variables must be unset', 'validate refuses PRODUCTION_DATABASE_URL')
if git('rev-parse', 'HEAD') != guard.EXPECTED_HEAD:
    check(refused(guard.validate, ROOT, {'PATH': os.environ['PATH']}) == 'HEAD changed', 'validate refuses another HEAD')
# L1 of the review of cb14efa9c: dry-run and push refuse until EXPECTED_HEAD is in origin/impl/first-wave with the same 0172
# and 0173 files. The other modes do not check it (here they refuse later, at 'HEAD changed', because this branch is not EXPECTED_HEAD).
merged = subprocess.run(['git', '-C', str(ROOT), 'merge-base', '--is-ancestor', guard.EXPECTED_HEAD, guard.MERGED_REF]).returncode == 0
amb = {'PATH': os.environ['PATH']}
for m in ('dry-run', 'push'):
    err = refused(guard.validate, ROOT, amb, mode=m) or ''
    if merged:
        check('not merged' not in err, f'validate {m}: EXPECTED_HEAD is merged, the merge check passes')
    else:
        check(err.startswith('EXPECTED_HEAD is not merged into origin/impl/first-wave'), f'validate {m} refuses while PR #688 is not merged: {err}')
for m in ('validate', 'list', 'readonly', 'postcheck', 'suite-file', None):
    err = refused(guard.validate, ROOT, amb, mode=m) or ''
    check('merged' not in err, f'validate {m} makes no merge check: {err}')
check(guard.MERGED_REF == 'refs/remotes/origin/impl/first-wave', 'the merge check reads the fetched origin/impl/first-wave (full ref name)')
if merged:
    check(refused(guard.merged_check, ROOT) is None, 'merged_check passes with the live ref')
else:
    check((refused(guard.merged_check, ROOT) or '').startswith('EXPECTED_HEAD is not merged'), 'merged_check refuses with the live ref: PR #688 is not merged yet')
# a ref that does not hold EXPECTED_HEAD (220d7b07b, before PR #688): dry-run and push refuse
saved_ref = guard.MERGED_REF
try:
    guard.MERGED_REF = guard.SNAPSHOT_0171_COMMIT
    for m in ('dry-run', 'push'):
        check((refused(guard.validate, ROOT, amb, mode=m) or '').startswith('EXPECTED_HEAD is not merged into origin/impl/first-wave'),
              f'validate {m} refuses when the ref does not hold EXPECTED_HEAD')
finally:
    guard.MERGED_REF = saved_ref
# merged_check with pins that are merged: 0171 at 220d7b07b passes; 0172 and 0173 at 220d7b07b (missing there) refuse,
# also when only the second file is not the same blob
saved = (guard.EXPECTED_HEAD, guard.NAMES)
try:
    guard.EXPECTED_HEAD, guard.NAMES = guard.SNAPSHOT_0171_COMMIT, ['0171_move_org_admin_no_service_role.sql']
    check(refused(guard.merged_check, ROOT) is None, 'merged_check passes for a merged commit with the same file')
    guard.NAMES = saved[1]
    check('0172_agent_account_refusals.sql of origin/impl/first-wave is not the same blob' in (refused(guard.merged_check, ROOT) or ''),
          'merged_check refuses when the file is not the same blob')
    guard.NAMES = ['0171_move_org_admin_no_service_role.sql', saved[1][1]]
    check('0173_revoke_credential_refusals.sql of origin/impl/first-wave is not the same blob' in (refused(guard.merged_check, ROOT) or ''),
          'merged_check checks each file, the second one too')
finally:
    guard.EXPECTED_HEAD, guard.NAMES = saved
sys.argv = ['guard.py', 'godchange-readback']
check((refused(guard.main) or '').startswith('mode must be one of'), 'main refuses a mode of the 0168 guard')
check(guard.MODES == {'validate', 'list', 'dry-run', 'push', 'postcheck', 'readonly', 'suite-file'}, 'the modes')
check(not hasattr(guard, 'BEFORE_GRANT_PAIRS') and 'beforePairs' not in guard.PROBE_SCRIPT and 'knownPair' not in guard.PROBE_SCRIPT,
      'no GRANT allowance is left in the guard')

# 2. The probe library, against the read of staging at 0171 and against renderings from the snapshots.
def json_lines(path, start, stop):
    lines = path.read_text(encoding='utf-8').split('\n')
    i = next(n for n, line in enumerate(lines) if line.startswith(start))
    out = []
    for line in lines[i + 1:]:
        if line.startswith(stop):
            break
        out.append(json.loads(line.strip()))
    return out


postcheck = OPS / 'staging-0171-2026-12-10/postcheck.txt'
at0171 = json_lines(postcheck, 'schema public against schema.snapshot.sql of this tree (0171)', 'not compared')
rls_line = next(line for line in postcheck.read_text(encoding='utf-8').split('\n') if line.startswith('function public.rls_auto_enable('))
rls_def = rls_line.split('sha256 of pg_get_functiondef ')[1].strip()
check(len(at0171) == 2 and rls_def == guard.RLS_AUTO_ENABLE_DEF_SHA, f'fixtures: {len(at0171)} differences in the 0171 postcheck; its rls_auto_enable is the pinned one')

# The rendered rls_auto_enable block of the synthetic renderings (not the staging body); the test pins its sha256.
RLS_BLOCK = ['-- rls_auto_enable', 'CREATE OR REPLACE FUNCTION public.rls_auto_enable()', ' RETURNS event_trigger',
             'AS $function$ synthetic $function$;', 'GRANT EXECUTE ON FUNCTION public.rls_auto_enable() TO service_role;']


def rendering(snap):
    """A snapshot as staging would render it: rls_auto_enable added and the Functions title +1."""
    title = guard.re.search(r'^-- Functions \((\d+) names, (\d+) signatures\)', snap, guard.re.M)
    t = snap.replace(title.group(0), f'-- Functions ({int(title.group(1)) + 1} names, {int(title.group(2)) + 1} signatures)', 1)
    return t.replace('\n-- god_operations\n', '\n' + '\n'.join(RLS_BLOCK) + '\n\n-- god_operations\n', 1)


expect = guard.probe_expect(APP)
synthetic_rls = guard.text_sha('\n'.join(RLS_BLOCK))
HARNESS = r'''
const out = {};
const ok = (name, v) => { out[name] = v; };
const fixtures = JSON.parse(readFileSync(process.env.FIXTURES, 'utf8'));
const rlsFact = (def) => [{ ...X.rlsFacts, def_sha256: def }];
const godOps = { schema: 'public', name: 'god_operations', args: '', src_sha256: X.declared, result: X.result, owner: 'postgres',
  language: 'sql', volatility: 'i', security_definer: false, config: ['search_path=public'], default_acl: false, grants: [],
  anon: false, authenticated: false, service_role: false, anchor_old: 0, anchor_new: 1 };
// the functions of FACTS as the probe reads them (FACTS_SQL): withDetail is the state "pushed" (0173)
const SR = [{ grantee: 'service_role', privilege: 'EXECUTE' }];
const fn = (name, args, grants, sr) => ({ name, args, owner: 'postgres', security_definer: true, default_acl: false, grants,
  anon: false, authenticated: false, service_role: sr });
const factsFor = (withDetail) => [fn('hand_over_org_admin', 'x uuid', SR, true), fn('move_org_admin', X.moveArgs, [], false),
  fn('recover_owner', 'x uuid', SR, true), fn('revoke_paired_credential', X.revokeArgs, SR, true),
  ...(withDetail ? [fn('agent_account_not_current_detail', X.detailArgs, SR, true)] : [])];
const base = (n, latest, before, pushed, bad = []) => ({ mig: { n, latest }, fns: [godOps], triggerBad: [], events: X.events,
  ent: { bad: [] }, grants: { bad }, rlsAuto: rlsFact(fixtures.rlsDef), schema: { before: { diffs: before }, pushed: { diffs: pushed } },
  facts: factsFor(n === X.after) });
const withFact = (F, name, change) => ({ ...F, facts: F.facts.map((f) => f.name === name ? { ...f, ...change } : f) });
// the 0171 postcheck read: staging at 0171 against the 0171 snapshot (the Functions title and rls_auto_enable)
const at0171 = fixtures.at0171;
ok('postcheck: the before schema check passes', schemaReasons(base(171, '0171', at0171, []), 'before'));
ok('postcheck: the same differences pass as pushed too', schemaReasons(base(173, '0173', [], at0171), 'pushed'));
ok('an extra difference is refused', schemaReasons(base(171, '0171', [...at0171, { section: 'Views', key: 'x', kind: 'only on staging' }], []), 'before').length);
ok('another rls_auto_enable definition is refused', schemaReasons({ ...base(171, '0171', at0171, []), rlsAuto: rlsFact('0'.repeat(64)) }, 'before').length);
// a GRANT difference of the 0168 kind: no state allows it
const grantDiff = { section: 'Tables', key: 'CREATE TABLE public.users (', kind: 'changed',
  snapshot_only: ['GRANT DELETE, INSERT, SELECT, UPDATE ON TABLE public.users TO service_role;'],
  staging_only: ['GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.users TO service_role;'],
  hidden_body_lines: 0, order_only: false, snapshot_lines: 9, staging_lines: 9, one_swap: true,
  swap_snapshot: 'GRANT DELETE, INSERT, SELECT, UPDATE ON TABLE public.users TO service_role;',
  swap_staging: 'GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.users TO service_role;' };
ok('a GRANT difference is refused in the state "before"', schemaReasons(base(171, '0171', [...at0171, grantDiff], []), 'before').length);
ok('a GRANT difference is refused in the state "pushed"', schemaReasons(base(173, '0173', [], [...at0171, grantDiff]), 'pushed').length);
// schemaDiff on renderings made from the two snapshots; the states of the other tests start from these
const S = fixtures.snaps;
const F = (n, latest, rendered) => ({ ...base(n, latest, schemaDiff(rendered, S.s0171).diffs, schemaDiff(rendered, S.s0173).diffs),
  rlsAuto: rlsFact(X.rlsDefSha) });
X.rlsBlockSha = fixtures.syntheticRls;
const r0171 = F(171, '0171', S.r0171), r0173 = F(173, '0173', S.r0173);
ok('rendering at 0171: differences against the 0171 snapshot', r0171.schema.before.diffs.length);
ok('rendering at 0171: before reasons', schemaReasons(r0171, 'before'));
ok('rendering at 0171: the pushed differences are the blocks of 0172 and 0173 only', r0171.schema.pushed.diffs.filter((d) => !rlsOnly(d, r0171) && !titlePlus(d, 1)).map((d) => [d.key ?? 'body line sha256 ' + d.key_sha256, d.kind]));
ok('rendering at 0171: state', classify(r0171).state);
ok('rendering at 0173: pushed reasons', schemaReasons(r0173, 'pushed'));
ok('rendering at 0173: state', classify(r0173).state);
ok('rendering at 0173: before reasons (the migrations, the blocks, the new function)', stateReasons(r0173, 'before').length);
ok('rendering at 0173 with the facts of "before": state', classify({ ...r0173, facts: factsFor(false) }).state);
ok('rendering at 0171 with the facts of "pushed": state', classify({ ...r0171, facts: factsFor(true) }).state);
ok('classify: 0173 with a forbidden privilege is "other"', classify({ ...r0173, grants: { bad: ['holds MAINTAIN on public.users'] } }).state);
ok('classify: 0171 with a forbidden privilege is "other"', classify({ ...r0171, grants: { bad: ['holds MAINTAIN on public.users'] } }).state);
const memberRoute = membershipBad({ maintainRole: { exists: true, member: true, usage: false }, memberHolds: [] });
ok('classify: 0171 with a pg_maintain membership is "other"', classify({ ...r0171, grants: { bad: memberRoute } }).state);
ok('classify: 0173 with a pg_maintain membership is "other"', classify({ ...r0173, grants: { bad: memberRoute } }).state);
ok('classify: 0171 with a GRANT difference is "other"', classify({ ...r0171, schema: { before: { diffs: [...r0171.schema.before.diffs, grantDiff] }, pushed: r0171.schema.pushed } }).state);
ok('classify: a god_operations with v_old4 is "other"', classify({ ...r0173, fns: [{ ...godOps, anchor_old: 1 }] }).state);
ok('classify: 0171 with a bad god_record entry is "other"', classify({ ...r0171, ent: { bad: ['seq 3: x'] } }).state);
// the function facts: each wrong fact makes the state "other", also when the snapshot comparison passes
ok('facts: the facts of "before" pass in "before"', factReasons(r0171, 'before'));
ok('facts: the facts of "pushed" pass in "pushed"', factReasons(r0173, 'pushed'));
ok('facts: the facts of "pushed" in "before"', factReasons({ ...r0171, facts: factsFor(true) }, 'before'));
ok('facts: the facts of "before" in "pushed"', factReasons({ ...r0173, facts: factsFor(false) }, 'pushed'));
const D = 'agent_account_not_current_detail';
ok('classify: 0173 where anon can call the new function is "other"', classify(withFact(r0173, D, { anon: true })).state);
ok('classify: 0173 where authenticated can call the new function is "other"', classify(withFact(r0173, D, { authenticated: true })).state);
ok('classify: 0173 with the default ACL of the new function is "other"', classify(withFact(r0173, D, { default_acl: true })).state);
ok('classify: 0173 where service_role cannot call the new function is "other"', classify(withFact(r0173, D, { grants: [], service_role: false })).state);
ok('classify: 0173 with the new function as security invoker is "other"', classify(withFact(r0173, D, { security_definer: false })).state);
ok('classify: 0173 with other arguments of the new function is "other"', classify(withFact(r0173, D, { args: 'p_user text' })).state);
ok('classify: 0173 with a second new function is "other"', classify({ ...r0173, facts: [...r0173.facts, r0173.facts[4]] }).state);
ok('classify: 0173 where service_role can call move_org_admin is "other"', classify(withFact(r0173, 'move_org_admin', { grants: SR, service_role: true })).state);
ok('classify: 0171 where service_role can call move_org_admin is "other"', classify(withFact(r0171, 'move_org_admin', { grants: SR, service_role: true })).state);
ok('classify: 0173 with another owner of move_org_admin is "other"', classify(withFact(r0173, 'move_org_admin', { owner: 'supabase_admin' })).state);
ok('classify: 0173 with a caller that is not security definer is "other"', classify(withFact(r0173, 'hand_over_org_admin', { security_definer: false })).state);
ok('classify: 0171 without recover_owner is "other"', classify({ ...r0171, facts: r0171.facts.filter((f) => f.name !== 'recover_owner') }).state);
ok('classify: 0173 where service_role cannot call revoke_paired_credential is "other"', classify(withFact(r0173, 'revoke_paired_credential', { grants: [], service_role: false })).state);
ok('classify: 0171 where authenticated can call revoke_paired_credential is "other"', classify(withFact(r0171, 'revoke_paired_credential', { authenticated: true })).state);
const noMaint = { exists: true, member: false, usage: false };
ok('grantsBad', grantsBad({ forbidden: [{ object: 'public.users', privilege: 'MAINTAIN' }], maintainRole: noMaint, memberHolds: [],
  defaults: [{ owner: 'supabase_admin', scope: 'public', privilege: 'TRUNCATE', platform: true }, { owner: 'postgres', scope: 'public', privilege: 'TRIGGER', platform: false }] }));
ok('grantsBad: nothing', grantsBad({ forbidden: [], defaults: [], maintainRole: noMaint, memberHolds: [] }));
// M1: a membership without INHERIT, which has_table_privilege does not see
ok('grantsBad: pg_maintain member without usage', grantsBad({ forbidden: [], defaults: [], memberHolds: [], maintainRole: { exists: true, member: true, usage: false } }));
ok('grantsBad: a role of service_role holds a forbidden privilege or owns a relation', grantsBad({ forbidden: [], defaults: [], maintainRole: noMaint,
  memberHolds: [{ role: 'holder_r', object: 'public.t1', privilege: 'TRUNCATE', owner: false },
                { role: 'owner_r', object: 'public.t2', privilege: 'MAINTAIN', owner: true }, { role: 'owner_r', object: 'public.t2', privilege: 'TRIGGER', owner: true }] }));
console.log(JSON.stringify(out));
'''

with tempfile.TemporaryDirectory() as tmp:
    fixtures = Path(tmp) / 'fixtures.json'
    fixtures.write_text(json.dumps({'at0171': at0171, 'rlsDef': rls_def, 'syntheticRls': synthetic_rls,
                                    'snaps': {'s0171': snap0171, 's0173': snap0173,
                                              'r0171': rendering(snap0171), 'r0173': rendering(snap0173)}}),
                        encoding='utf-8')
    lib = guard.PROBE_LIB + "\nconst { readFileSync } = await import('node:fs');\n" + HARNESS
    env = {'PATH': os.environ['PATH'], 'PROBE_EXPECT': json.dumps(expect), 'FIXTURES': str(fixtures)}
    r = subprocess.run(['node', '--input-type=module', '-e', lib], env=env, capture_output=True, text=True)
    check(r.returncode == 0, 'the probe library runs offline' + ('' if r.returncode == 0 else ': ' + r.stderr[-2000:]))
    out = json.loads(r.stdout.strip().split('\n')[-1]) if r.returncode == 0 else {}
    # the full probe script: syntax only (node --check), so the connection part is not run
    script = Path(tmp) / 'probe.mjs'
    script.write_text(guard.PROBE_SCRIPT, encoding='utf-8')
    c = subprocess.run(['node', '--check', str(script)], capture_output=True, text=True)
    check(c.returncode == 0, 'node --check of PROBE_SCRIPT' + ('' if c.returncode == 0 else ': ' + c.stderr[-2000:]))

# The probe splits a section at blank lines. The body of create_inference_request has blank lines: 0172 changes its part
# that starts at line 25 of the block, so the probe keys that part by the sha256 of that body line (it prints no body line).
cir = dict(guard.snapshot_parts(snap0171)[1])['-- create_inference_request'].split('\n')
cir_key = 'body line sha256 ' + guard.text_sha(cir[24])
check(cir[23] == '', 'the changed part of create_inference_request starts after a blank line')
want = {
    'postcheck: the before schema check passes': [],
    'postcheck: the same differences pass as pushed too': [],
    'an extra difference is refused': 1,
    'another rls_auto_enable definition is refused': 2,
    'a GRANT difference is refused in the state "before"': 1,
    'a GRANT difference is refused in the state "pushed"': 1,
    'rendering at 0171: differences against the 0171 snapshot': 2,
    'rendering at 0171: before reasons': [],
    'rendering at 0171: the pushed differences are the blocks of 0172 and 0173 only':
        [[cir_key if k == '-- create_inference_request' else k, 'missing on staging' if o is None else 'changed']
         for k, (o, _) in sorted(guard.SNAPSHOT_BLOCKS.items())],
    'rendering at 0171: state': 'before',
    'rendering at 0173: pushed reasons': [],
    'rendering at 0173: state': 'pushed',
    'rendering at 0173: before reasons (the migrations, the blocks, the new function)': 11,
    'rendering at 0173 with the facts of "before": state': 'other',
    'rendering at 0171 with the facts of "pushed": state': 'other',
    'classify: 0173 with a forbidden privilege is "other"': 'other',
    'classify: 0171 with a forbidden privilege is "other"': 'other',
    'classify: 0171 with a pg_maintain membership is "other"': 'other',
    'classify: 0173 with a pg_maintain membership is "other"': 'other',
    'classify: 0171 with a GRANT difference is "other"': 'other',
    'classify: a god_operations with v_old4 is "other"': 'other',
    'classify: 0171 with a bad god_record entry is "other"': 'other',
    'facts: the facts of "before" pass in "before"': [],
    'facts: the facts of "pushed" pass in "pushed"': [],
    'facts: the facts of "pushed" in "before"': ['1 functions named agent_account_not_current_detail before 0172, not 0'],
    'facts: the facts of "before" in "pushed"': ['0 functions named agent_account_not_current_detail in schema public, not 1'],
    'classify: 0173 where anon can call the new function is "other"': 'other',
    'classify: 0173 where authenticated can call the new function is "other"': 'other',
    'classify: 0173 with the default ACL of the new function is "other"': 'other',
    'classify: 0173 where service_role cannot call the new function is "other"': 'other',
    'classify: 0173 with the new function as security invoker is "other"': 'other',
    'classify: 0173 with other arguments of the new function is "other"': 'other',
    'classify: 0173 with a second new function is "other"': 'other',
    'classify: 0173 where service_role can call move_org_admin is "other"': 'other',
    'classify: 0171 where service_role can call move_org_admin is "other"': 'other',
    'classify: 0173 with another owner of move_org_admin is "other"': 'other',
    'classify: 0173 with a caller that is not security definer is "other"': 'other',
    'classify: 0171 without recover_owner is "other"': 'other',
    'classify: 0173 where service_role cannot call revoke_paired_credential is "other"': 'other',
    'classify: 0171 where authenticated can call revoke_paired_credential is "other"': 'other',
    'grantsBad': ['holds MAINTAIN on public.users', 'the default privileges of postgres (schema public) give TRIGGER on new tables'],
    'grantsBad: nothing': [],
    'grantsBad: pg_maintain member without usage': ['is a member of pg_maintain (privileges usable without SET ROLE: false); pg_maintain can MAINTAIN every relation'],
    'grantsBad: a role of service_role holds a forbidden privilege or owns a relation': ['is a member of holder_r, which holds TRUNCATE on public.t1', 'is a member of owner_r, which owns public.t2'],
}
for k, v in want.items():
    check(out.get(k) == v, f'{k}: {json.dumps(out.get(k))[:300]}' + ('' if out.get(k) == v else f' (expected {json.dumps(v)})'))

# 2b. The vitest summary parser, against the real output of the 0170 and 0171 suite-file runs (colors included) and changed copies.
real = (OPS / 'staging-0170-2026-12-09/suite-file.txt').read_text(encoding='utf-8')
first, second = real.split('TEST FILE: tests/service_role_grants.test.ts')
check(guard.vitest_counts(first) == ({'passed': 1}, {'passed': 27}), 'vitest_counts: the real paired_credentials summary of 0170')
check(guard.vitest_counts(second) == ({'passed': 1}, {'passed': 10, 'skipped': 4}), 'vitest_counts: the real service_role_grants summary')
check(refused(guard.require_counts, second, {'passed': 10, 'skipped': 4}) is None, 'require_counts: the real service_role_grants run of 2026-12-10 passes step 3')
real = (OPS / 'staging-0171-2026-12-10/suite-file.txt').read_text(encoding='utf-8')
first = real.split('TEST FILE: tests/service_role_grants.test.ts')[0]
check(guard.vitest_counts(first) == ({'passed': 1}, {'passed': 1, 'skipped': 48}), 'vitest_counts: the real first_owner -t 0171 summary')
# the local PGlite proof of the three steps (local-suite-tests.txt): the same files and filter, the local counts
local_out = (HERE / 'local-suite-tests.txt').read_text(encoding='utf-8')
parts = local_out.split('LOCAL TEST FILE: ')[1:]
check([p.split('\n')[0] for p in parts] == [P, A + ' -t ' + guard.AGENT_FILTER, G], 'local-suite-tests.txt: the three steps, in order')
check([guard.vitest_counts(p)[1] for p in parts] == [{'passed': 25, 'skipped': 3}, {'passed': 9, 'skipped': 24}, {'passed': 14}],
      'local-suite-tests.txt: 25 pass and 3 skip (remote only); 9 pass and 24 skip; 14 pass (local only cases run)')
check(all('local exit 0 for ' in p for p in parts), 'local-suite-tests.txt: each local run exits 0')
OK = ' Test Files  1 passed (1)\n      Tests  9 passed | 24 skipped (33)\n'
W = {'passed': 9, 'skipped': 24}
check(refused(guard.require_counts, OK, W) is None, 'require_counts: the exact counts pass')
for text, what in ((' Test Files  1 skipped (1)\n      Tests  33 skipped (33)\n', 'a filter that matches no test'),
                   (' Test Files  1 passed (1)\n      Tests  10 passed | 23 skipped (33)\n', 'one more test passed'),
                   (' Test Files  1 passed (1)\n      Tests  8 passed | 25 skipped (33)\n', 'one test less passed'),
                   (' Test Files  1 passed (1)\n      Tests  9 passed | 23 skipped (32)\n', 'one test less in the file'),
                   (' Test Files  1 failed (1)\n      Tests  1 failed | 8 passed | 24 skipped (33)\n', 'a failed test'),
                   (' Test Files  1 passed (1)\n      Tests  9 passed | 1 todo | 23 skipped (33)\n', 'a todo test'),
                   (' Test Files  1 passed (1)\n', 'no Tests line'),
                   ('', 'no summary'),
                   (OK + OK, 'two summaries'),
                   (' Test Files  1 passed (1)\n      Tests  9 passed | 24 skipped (34)\n', 'counts that do not add up')):
    check(refused(guard.require_counts, text, W) is not None, 'require_counts refuses ' + what)
check(refused(guard.require_counts, ' Test Files  1 passed (1)\n      Tests  28 passed (28)\n', {'passed': 28}) is None and
      refused(guard.require_counts, ' Test Files  1 passed (1)\n      Tests  25 passed | 3 skipped (28)\n', {'passed': 28}) is not None,
      'require_counts: step 1 refuses the local counts (its 3 remote tests must run)')
check(refused(guard.require_counts, ' Test Files  1 passed (1)\n      Tests  14 passed (14)\n', {'passed': 10, 'skipped': 4}) is not None,
      'require_counts: step 3 refuses the local counts (La: step 3 has its count)')

# 3. The order of the steps of main() in push mode, with recorders in place of the database steps (L5 of the review).
SUMMARY_OK = {'tests/api/paired_credentials.test.ts': ' Test Files  1 passed (1)\n      Tests  28 passed (28)\n',
              'tests/agent_membership.test.ts': ' Test Files  1 passed (1)\n      Tests  9 passed | 24 skipped (33)\n',
              'tests/service_role_grants.test.ts': ' Test Files  1 passed (1)\n      Tests  10 passed | 4 skipped (14)\n'}


def run_main(mode, push_fails=False, run_fails=(), probe_fails_after=None, summary=None):
    summary = {**SUMMARY_OK, **(summary or {})}
    names = ('validate', 'at_before', 'at_after', 'exact_dry_run', 'probe', 'cli', 'run')
    calls, saved = [], {n: getattr(guard, n) for n in names}
    ctx = {'env': {}, 'node_url': 'postgresql://x', 'password': 'p', 'ca': Path('/nonexistent/ca')}
    def cli(c, *args):
        calls.append('push' if args[:2] == ('db', 'push') else 'cli ' + ' '.join(args))
        if push_fails and args[:2] == ('db', 'push'):
            raise guard.Refusal('child command failed with exit 1')
        return ''
    guard.validate = lambda *a, **k: calls.append('validate') or ctx
    guard.at_before = lambda c: calls.append('at_before')
    guard.at_after = lambda c: calls.append('at_after')
    guard.exact_dry_run = lambda c: calls.append('dry run')
    def probe(c, env, m):
        calls.append('probe ' + m)
        if probe_fails_after and calls[-2:-1] == ['run ' + probe_fails_after]:
            raise guard.Refusal('child command failed with exit 1')
    def run(c, args, *, env=None):
        # the secret goes only in the child env: the test checks the env of each child
        vitest = args[:4] == ['npx', '--no', 'vitest', 'run']
        calls.append('run ' + (args[4] if vitest else ' '.join(args)))
        if vitest:
            argv.append(args)
        envs.append(env)
        if (args[4] if vitest else args[-1]) in run_fails:
            raise guard.Refusal('child command failed with exit 1')
        return summary[args[4]] if vitest else ''
    envs, argv = [], []
    guard.probe = probe
    guard.cli = cli
    guard.run = run
    sys.argv = ['guard.py', mode]
    try:
        # N3 of review round 2: the fake "GUARD PASSED" lines of main() go to a buffer, not to the test log
        with contextlib.redirect_stdout(io.StringIO()):
            err = refused(guard.main)
    finally:
        for n, f in saved.items():
            setattr(guard, n, f)
    run_main.envs, run_main.argv = envs, argv
    return calls, err


calls, err = run_main('push')
check(err is None and calls == ['validate', 'at_before', 'probe expect-before', 'dry run', 'validate', 'at_before',
                                'probe expect-before', 'push', 'at_after', 'probe expect-pushed'], 'push mode order: ' + ', '.join(calls))
calls, err = run_main('push', push_fails=True)
check(err == 'child command failed with exit 1' and calls[-2:] == ['push', 'cli migration list'] and 'at_after' not in calls,
      'a failed push lists the migrations, refuses and reads nothing after: ' + ', '.join(calls))
calls, err = run_main('dry-run')
check(err is None and calls == ['validate', 'at_before', 'probe expect-before', 'dry run'], 'dry-run mode order: ' + ', '.join(calls))
calls, err = run_main('postcheck')
check(err is None and calls == ['validate', 'at_after', 'probe expect-pushed'], 'postcheck mode order: ' + ', '.join(calls))

calls, err = run_main('suite-file')
check(err is None and calls == ['validate', 'at_after', 'probe expect-pushed', 'run ' + P, 'probe expect-pushed', 'run ' + A,
                                'probe expect-pushed', 'run ' + G, 'probe expect-pushed'], 'suite-file mode order: ' + ', '.join(calls))
check(run_main.argv == [['npx', '--no', 'vitest', 'run', P], ['npx', '--no', 'vitest', 'run', A, '-t', guard.AGENT_FILTER],
                        ['npx', '--no', 'vitest', 'run', G]],
      'suite-file runs paired_credentials whole, agent_membership with the filter and service_role_grants whole')
check(len(run_main.envs) == 3 and all(e is not None and e.get('STAGING_DATABASE_URL') == 'postgresql://x' and e.get('PGPASSWORD') == 'p'
                                      for e in run_main.envs), 'each test file gets the URL and the password only in its child env')
check(not any(k.startswith('PG') or k == 'STAGING_DATABASE_URL' for k in os.environ), 'the test process itself has no database variable')
calls, err = run_main('suite-file', summary={A: ' Test Files  1 skipped (1)\n      Tests  33 skipped (33)\n'})
check((err or '').startswith(A + ' failed') and 'not 1 passed' in err and calls[-2:] == ['run ' + A, 'probe expect-pushed']
      and 'run ' + G not in calls, 'a -t filter that matches no test is refused after the read, and the third file does not run: ' + (err or ''))
calls, err = run_main('suite-file', summary={P: ' Test Files  1 passed (1)\n      Tests  25 passed | 3 skipped (28)\n'})
check((err or '').startswith(P + ' failed') and 'not exactly' in err and 'run ' + A not in calls,
      'step 1 with its remote tests skipped is refused, and no later file runs: ' + (err or ''))
calls, err = run_main('suite-file', summary={G: ' Test Files  1 passed (1)\n      Tests  9 passed | 5 skipped (14)\n'})
check((err or '').startswith(G + ' failed') and calls[-2:] == ['run ' + G, 'probe expect-pushed'],
      'step 3 with one test less passed is refused after the read (La): ' + (err or ''))
calls, err = run_main('suite-file', summary={P: ''})
check((err or '').startswith(P + ' failed') and 'run ' + A not in calls, 'a paired_credentials run without a vitest summary is refused')
calls, err = run_main('suite-file', run_fails=(P,))
check((err or '').startswith(P + ' failed') and calls[-2:] == ['run ' + P, 'probe expect-pushed'] and 'run ' + A not in calls,
      'a failed first test file is read after, refused, and no later file runs: ' + ', '.join(calls))
calls, err = run_main('suite-file', probe_fails_after=A)
check((err or '').startswith('after ' + A + ' the state is not "pushed"') and 'run ' + G not in calls,
      'a wrong state after the second test file stops the run: ' + ', '.join(calls))
calls, err = run_main('suite-file', run_fails=(G,))
check((err or '').startswith(G + ' failed') and calls[-2:] == ['run ' + G, 'probe expect-pushed'], 'a failed third test file is read after and refused')
calls, err = run_main('readonly')
check(err is None and calls == ['validate', 'at_after', 'run node scripts/readonly-checks.mjs STAGING_DATABASE_URL', 'probe grants'],
      'readonly mode order: ' + ', '.join(calls))
calls, err = run_main('readonly', run_fails=('STAGING_DATABASE_URL',))
check((err or '').startswith('readonly-checks.mjs failed') and calls[-1] == 'probe grants', 'a failed readonly check still reads the grants facts, then refuses')

print(f'\n{len(FAILS)} failed' if FAILS else '\nall offline checks passed')
sys.exit(1 if FAILS else 0)
