#!/usr/bin/env python3
"""Offline checks of guard.py: no database, no env file, no network. Run: python3 guard_offline_test.py (exit 0 = pass).

It checks the pins against the tree, the comparison and the classification of the probe (PROBE_LIB) against the read of
staging at 0170 (../staging-0170-2026-12-09/postcheck.txt) and against renderings made from the two snapshots, the syntax of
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
check(len(local) == guard.AFTER and local[guard.BEFORE:] == list(guard.FILES), 'local migrations are 0001 to 0171')
for name in guard.SUITE_FILES:
    check((APP / name).is_file(), 'suite file exists: ' + name)
check(guard.SUITE_FILES == ['tests/first_owner.test.ts', 'tests/service_role_grants.test.ts'], 'the suite files and their order')
check(guard.SUITE_STEPS == [('tests/first_owner.test.ts', ['-t', '0171'], 1), ('tests/service_role_grants.test.ts', [], None)],
      'the suite steps: only the 0171 test of first_owner (exactly 1 must pass), then all of service_role_grants')
# -t 0171 matches exactly one test name of first_owner.test.ts (vitest matches the full name: the describe titles and the test name)
fo = (APP / 'tests/first_owner.test.ts').read_text(encoding='utf-8').split('\n')
names = [n for n, line in enumerate(fo, 1) if '0171' in line and (line.lstrip().startswith(('it(', 'it.', 'describe(', 'test(')))]
check(names == [538], 'first_owner.test.ts: the one test or describe title with "0171" is at line 538: ' + str(names))
# both suite files run in remote mode: they open the database through tests/db.ts (open() uses STAGING_DATABASE_URL when it is set)
for name in guard.SUITE_FILES:
    text = (APP / name).read_text(encoding='utf-8')
    check('from "./db"' in text and 'open(' in text, 'suite file opens the database through tests/db.ts: ' + name)
check('if (process.env.STAGING_DATABASE_URL) return openRemote(' in (APP / 'tests/db.ts').read_text(encoding='utf-8'),
      'tests/db.ts opens staging in remote mode')
snap0170 = guard.snapshot_0170(ROOT)
check(True, 'snapshot_0170: blob and sha256 pins')
check(refused(guard.probe_pins, APP, snap0170) is None, 'probe_pins: all offline pins agree')
snap0171 = (APP / 'supabase/schema.snapshot.sql').read_text(encoding='utf-8')
# the 0170 snapshot gives service_role EXECUTE on move_org_admin, and the 0171 snapshot gives no role EXECUTE on it
MOVE_GRANT = 'GRANT EXECUTE ON ' + guard.MOVE_SIGNATURE + ' TO service_role;'
MOVE_NONE = '-- no EXECUTE beyond the owner: ' + guard.MOVE_SIGNATURE
check(snap0170.count(MOVE_GRANT) == 1 and snap0170.count(MOVE_NONE) == 0, 'the 0170 snapshot: service_role holds EXECUTE on move_org_admin')
check(snap0171.count(MOVE_GRANT) == 0 and snap0171.count(MOVE_NONE) == 1, 'the 0171 snapshot: no EXECUTE on move_org_admin beyond the owner')

# probe_pins refuses a changed input
check(refused(guard.probe_pins, APP, snap0170.replace('-- Migrations applied in order to an empty database: 170', '-- x', 1)) is not None,
      'probe_pins refuses another 0170 snapshot')
old = guard.FORBIDDEN
guard.FORBIDDEN = ['MAINTAIN', 'REFERENCES', 'TRIGGER']
check('privilege-catalog' in (refused(guard.probe_pins, APP, snap0170) or ''), 'probe_pins refuses a FORBIDDEN that is not the declaration')
guard.FORBIDDEN = old
# The difference check itself, with the snapshot pins out of the way (the pins alone would refuse any other file).
pins = (guard.SNAPSHOT_0170_SHA, guard.SNAPSHOT_0171_SHA)
def pins_for(before, after):
    guard.SNAPSHOT_0170_SHA, guard.SNAPSHOT_0171_SHA = guard.text_sha(before), guard.text_sha(after)
    try:
        return refused(guard.probe_pins, APP, before, after)
    finally:
        guard.SNAPSHOT_0170_SHA, guard.SNAPSHOT_0171_SHA = pins
lines = snap0171.split('\n')
other = '\n'.join(lines[:100] + [lines[100] + ' '] + lines[101:])
check('differ in other lines' in (pins_for(snap0170, other) or ''), 'probe_pins refuses a 0171 snapshot with one more changed line')
check('differ in other lines' in (pins_for(snap0170, snap0170) or ''), 'probe_pins refuses a 0171 snapshot without the 0171 change')
grant = next(i for i, l in enumerate(lines) if guard.GRANT_LINE.fullmatch(l))
bad = lines[grant].replace('GRANT ', 'GRANT TRUNCATE, ', 1)
check(pins_for('\n'.join(snap0170.split('\n')[:grant] + [bad] + snap0170.split('\n')[grant + 1:]),
               '\n'.join(lines[:grant] + [bad] + lines[grant + 1:])) == 'a snapshot gives service_role a forbidden privilege on a table',
      'probe_pins refuses a snapshot GRANT line with a forbidden privilege')
# a caller that is not SECURITY DEFINER in both snapshots (the same change in both, so that the line check passes)
def invoker(snap):
    head, rest = snap.split('\n-- hand_over_org_admin\n', 1)
    return head + '\n-- hand_over_org_admin\n' + rest.replace('\n SECURITY DEFINER\n', '\n SECURITY INVOKER\n', 1)
check('the caller hand_over_org_admin' in (pins_for(invoker(snap0170), invoker(snap0171)) or ''),
      'probe_pins refuses a caller of move_org_admin that is not SECURITY DEFINER')
check(pins_for(snap0170, snap0171) is None, 'probe_pins with the pins recomputed: the real snapshots agree')
# the 0171 migration: one statement, and nothing else
mig = (APP / 'supabase/migrations' / guard.NAMES[0]).read_text(encoding='utf-8')
check(refused(guard.migration_statement, mig) is None, 'the 0171 migration is one revoke of EXECUTE on move_org_admin from service_role')
check(refused(guard.migration_statement, mig + '\ngrant execute on function move_org_admin(uuid, text, uuid, uuid) to anon;\n') is not None,
      'migration_statement refuses a second statement')
check(refused(guard.migration_statement, mig.replace('from service_role;', 'from anon;')) is not None,
      'migration_statement refuses a revoke from another role')
check(refused(guard.migration_statement, mig.replace(guard.MIGRATION_STATEMENT, guard.MIGRATION_STATEMENT + '\n' + guard.MIGRATION_STATEMENT)) is not None,
      'migration_statement refuses the statement twice')

# validate refuses before it reads the env file: ambient database variables, and a HEAD that is not EXPECTED_HEAD
check(refused(guard.validate, ROOT, {'PGPASSWORD': 'x'}) == 'ambient database/TLS variables must be unset', 'validate refuses ambient PG variables')
check(refused(guard.validate, ROOT, {'PRODUCTION_DATABASE_URL': 'x'}) == 'ambient database/TLS variables must be unset', 'validate refuses PRODUCTION_DATABASE_URL')
if git('rev-parse', 'HEAD') != guard.EXPECTED_HEAD:
    check(refused(guard.validate, ROOT, {'PATH': os.environ['PATH']}) == 'HEAD changed', 'validate refuses another HEAD')
# L1 of the review of cb14efa9c: dry-run and push refuse until EXPECTED_HEAD is in origin/impl/first-wave with the same 0171
# file. The other modes do not check it (here they refuse later, at 'HEAD changed', because this branch is not EXPECTED_HEAD).
merged = subprocess.run(['git', '-C', str(ROOT), 'merge-base', '--is-ancestor', guard.EXPECTED_HEAD, guard.MERGED_REF]).returncode == 0
amb = {'PATH': os.environ['PATH']}
for m in ('dry-run', 'push'):
    err = refused(guard.validate, ROOT, amb, mode=m) or ''
    if merged:
        check('not merged' not in err, f'validate {m}: EXPECTED_HEAD is merged, the merge check passes')
    else:
        check(err.startswith('EXPECTED_HEAD is not merged into origin/impl/first-wave'), f'validate {m} refuses while PR #687 is not merged: {err}')
for m in ('validate', 'list', 'readonly', 'postcheck', 'suite-file', None):
    err = refused(guard.validate, ROOT, amb, mode=m) or ''
    check('merged' not in err, f'validate {m} makes no merge check: {err}')
check(merged and guard.MERGED_REF == 'refs/remotes/origin/impl/first-wave', 'PR #687 is merged into the fetched origin/impl/first-wave (full ref name)')
check(refused(guard.merged_check, ROOT) is None, 'merged_check passes with the live ref')
# a ref that does not hold EXPECTED_HEAD (09393cd55, before PR #687): dry-run and push refuse
saved_ref = guard.MERGED_REF
try:
    guard.MERGED_REF = guard.SNAPSHOT_0170_COMMIT
    for m in ('dry-run', 'push'):
        check((refused(guard.validate, ROOT, amb, mode=m) or '').startswith('EXPECTED_HEAD is not merged into origin/impl/first-wave'),
              f'validate {m} refuses when the ref does not hold EXPECTED_HEAD')
finally:
    guard.MERGED_REF = saved_ref
# merged_check with pins that are merged: 0170 at 09393cd55 passes; 0171 at 09393cd55 (the file is missing there) refuses
saved = (guard.EXPECTED_HEAD, guard.NAMES)
try:
    guard.EXPECTED_HEAD, guard.NAMES = guard.SNAPSHOT_0170_COMMIT, ['0170_revoke_credential_in_maintenance.sql']
    check(refused(guard.merged_check, ROOT) is None, 'merged_check passes for a merged commit with the same file')
    guard.NAMES = saved[1]
    check('is not the same blob' in (refused(guard.merged_check, ROOT) or ''), 'merged_check refuses when the file is not the same blob')
finally:
    guard.EXPECTED_HEAD, guard.NAMES = saved
sys.argv = ['guard.py', 'godchange-readback']
check((refused(guard.main) or '').startswith('mode must be one of'), 'main refuses a mode of the 0168 guard')
check(guard.MODES == {'validate', 'list', 'dry-run', 'push', 'postcheck', 'readonly', 'suite-file'}, 'the modes')
check(not hasattr(guard, 'BEFORE_GRANT_PAIRS') and 'beforePairs' not in guard.PROBE_SCRIPT and 'knownPair' not in guard.PROBE_SCRIPT,
      'no GRANT allowance is left in the guard')

# 2. The probe library, against the read of staging at 0170 and against renderings from the snapshots.
def json_lines(path, start, stop):
    lines = path.read_text(encoding='utf-8').split('\n')
    i = next(n for n, line in enumerate(lines) if line.startswith(start))
    out = []
    for line in lines[i + 1:]:
        if line.startswith(stop):
            break
        out.append(json.loads(line.strip()))
    return out


postcheck = OPS / 'staging-0170-2026-12-09/postcheck.txt'
at0170 = json_lines(postcheck, 'schema public against schema.snapshot.sql of this tree (0170)', 'not compared')
rls_line = next(line for line in postcheck.read_text(encoding='utf-8').split('\n') if line.startswith('function public.rls_auto_enable('))
rls_def = rls_line.split('sha256 of pg_get_functiondef ')[1].strip()
check(len(at0170) == 2 and rls_def == guard.RLS_AUTO_ENABLE_DEF_SHA, f'fixtures: {len(at0170)} differences in the 0170 postcheck; its rls_auto_enable is the pinned one')

# The rendered rls_auto_enable block of the synthetic renderings (not the staging body); the test pins its sha256.
RLS_BLOCK = ['-- rls_auto_enable', 'CREATE OR REPLACE FUNCTION public.rls_auto_enable()', ' RETURNS event_trigger',
             'AS $function$ synthetic $function$;', 'GRANT EXECUTE ON FUNCTION public.rls_auto_enable() TO service_role;']


def rendering(snap):
    """A snapshot as staging would render it: rls_auto_enable added and the Functions title +1."""
    t = snap.replace('-- Functions (451 names, 465 signatures)', '-- Functions (452 names, 466 signatures)', 1)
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
// move_org_admin and its callers as the probe reads them (MOVE_SQL): withGrant is the state "before" (0170)
const caller = (name) => ({ name, args: 'x uuid', owner: 'postgres', security_definer: true, default_acl: false,
  grants: [{ grantee: 'service_role', privilege: 'EXECUTE' }], anon: false, authenticated: false, service_role: true });
const moveFns = (withGrant) => [caller('hand_over_org_admin'),
  { name: 'move_org_admin', args: X.moveArgs, owner: 'postgres', security_definer: true, default_acl: false,
    grants: withGrant ? [{ grantee: 'service_role', privilege: 'EXECUTE' }] : [], anon: false, authenticated: false, service_role: withGrant },
  caller('recover_owner')];
const base = (n, latest, before, pushed, bad = []) => ({ mig: { n, latest }, fns: [godOps], triggerBad: [], events: X.events,
  ent: { bad: [] }, grants: { bad }, rlsAuto: rlsFact(fixtures.rlsDef), schema: { before: { diffs: before }, pushed: { diffs: pushed } },
  move: moveFns(n === X.before) });
const withMove = (F, i, change) => ({ ...F, move: F.move.map((f, j) => j === i ? { ...f, ...change } : f) });
// the 0170 postcheck read: staging at 0170 against the 0170 snapshot (the Functions title and rls_auto_enable)
const at0170 = fixtures.at0170;
ok('postcheck: the before schema check passes', schemaReasons(base(170, '0170', at0170, []), 'before'));
ok('postcheck: the same differences pass as pushed too', schemaReasons(base(171, '0171', [], at0170), 'pushed'));
ok('an extra difference is refused', schemaReasons(base(170, '0170', [...at0170, { section: 'Views', key: 'x', kind: 'only on staging' }], []), 'before').length);
ok('another rls_auto_enable definition is refused', schemaReasons({ ...base(170, '0170', at0170, []), rlsAuto: rlsFact('0'.repeat(64)) }, 'before').length);
// a GRANT difference of the 0168 kind: no state allows it now
const grantDiff = { section: 'Tables', key: 'CREATE TABLE public.users (', kind: 'changed',
  snapshot_only: ['GRANT DELETE, INSERT, SELECT, UPDATE ON TABLE public.users TO service_role;'],
  staging_only: ['GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.users TO service_role;'],
  hidden_body_lines: 0, order_only: false, snapshot_lines: 9, staging_lines: 9, one_swap: true,
  swap_snapshot: 'GRANT DELETE, INSERT, SELECT, UPDATE ON TABLE public.users TO service_role;',
  swap_staging: 'GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.users TO service_role;' };
ok('a GRANT difference is refused in the state "before"', schemaReasons(base(170, '0170', [...at0170, grantDiff], []), 'before').length);
ok('a GRANT difference is refused in the state "pushed"', schemaReasons(base(171, '0171', [], [...at0170, grantDiff]), 'pushed').length);
// classify, with all other facts as a state needs them. at 0170, against the 0171 snapshot: the EXECUTE line of move_org_admin.
const moveDiff = { section: 'Functions', key: '-- move_org_admin', kind: 'changed',
  snapshot_only: ['-- no EXECUTE beyond the owner: FUNCTION public.move_org_admin(p_to uuid, p_method text, p_actor uuid, p_request_id uuid)'],
  staging_only: ['GRANT EXECUTE ON FUNCTION public.move_org_admin(p_to uuid, p_method text, p_actor uuid, p_request_id uuid) TO service_role;'],
  hidden_body_lines: 0, order_only: false, snapshot_lines: 35, staging_lines: 35, one_swap: true };
const back = { ...moveDiff, snapshot_only: moveDiff.staging_only, staging_only: moveDiff.snapshot_only };
const at0170F = base(170, '0170', at0170, [...at0170, moveDiff]), at0171F = base(171, '0171', [...at0170, back], at0170);
ok('classify: staging at 0170 is "before"', classify(at0170F).state);
ok('classify: staging at 0171 is "pushed"', classify(at0171F).state);
ok('classify: 0171 with a forbidden privilege is "other"', classify(base(171, '0171', [...at0170, back], at0170, ['holds MAINTAIN on public.users'])).state);
ok('classify: 0170 with a forbidden privilege is "other"', classify(base(170, '0170', at0170, [...at0170, moveDiff], ['holds MAINTAIN on public.users'])).state);
const memberRoute = membershipBad({ maintainRole: { exists: true, member: true, usage: false }, memberHolds: [] });
ok('classify: 0170 with a pg_maintain membership is "other"', classify(base(170, '0170', at0170, [...at0170, moveDiff], memberRoute)).state);
ok('classify: 0171 with a pg_maintain membership is "other"', classify(base(171, '0171', [...at0170, back], at0170, memberRoute)).state);
ok('classify: 0170 with a GRANT difference is "other"', classify(base(170, '0170', [...at0170, grantDiff], [...at0170, moveDiff, grantDiff])).state);
ok('classify: 0171 with the 0170 EXECUTE line of move_org_admin is "other"', classify(base(171, '0171', at0170, [...at0170, moveDiff])).state);
ok('classify: a god_operations with v_old4 is "other"', classify({ ...at0171F, fns: [{ ...godOps, anchor_old: 1 }] }).state);
ok('classify: 0170 with a bad god_record entry is "other"', classify({ ...at0170F, ent: { bad: ['seq 3: x'] } }).state);
// move_org_admin facts: each wrong fact makes the state "other", also when the snapshot comparison passes
ok('move: the facts of "before" pass in "before"', moveReasons(at0170F, 'before'));
ok('move: the facts of "pushed" pass in "pushed"', moveReasons(at0171F, 'pushed'));
ok('move: the facts of "before" in "pushed"', moveReasons({ ...at0171F, move: moveFns(true) }, 'pushed'));
ok('classify: 0171 where service_role can still call move_org_admin is "other"', classify(withMove(at0171F, 1, { service_role: true })).state);
ok('classify: 0170 without the EXECUTE grant to service_role is "other"', classify(withMove(at0170F, 1, { grants: [], service_role: false })).state);
ok('classify: 0171 with the default ACL of move_org_admin is "other"', classify(withMove(at0171F, 1, { default_acl: true })).state);
ok('classify: 0171 where authenticated can call move_org_admin is "other"', classify(withMove(at0171F, 1, { authenticated: true })).state);
ok('classify: 0171 with another owner of move_org_admin is "other"', classify(withMove(at0171F, 1, { owner: 'supabase_admin' })).state);
ok('classify: 0171 with a caller that is not security definer is "other"', classify(withMove(at0171F, 2, { security_definer: false })).state);
ok('classify: 0171 with a second move_org_admin is "other"', classify({ ...at0171F, move: [...at0171F.move, at0171F.move[1]] }).state);
ok('classify: 0170 without recover_owner is "other"', classify({ ...at0170F, move: at0170F.move.slice(0, 2) }).state);
const noMaint = { exists: true, member: false, usage: false };
ok('grantsBad', grantsBad({ forbidden: [{ object: 'public.users', privilege: 'MAINTAIN' }], maintainRole: noMaint, memberHolds: [],
  defaults: [{ owner: 'supabase_admin', scope: 'public', privilege: 'TRUNCATE', platform: true }, { owner: 'postgres', scope: 'public', privilege: 'TRIGGER', platform: false }] }));
ok('grantsBad: nothing', grantsBad({ forbidden: [], defaults: [], maintainRole: noMaint, memberHolds: [] }));
// M1: a membership without INHERIT, which has_table_privilege does not see
ok('grantsBad: pg_maintain member without usage', grantsBad({ forbidden: [], defaults: [], memberHolds: [], maintainRole: { exists: true, member: true, usage: false } }));
ok('grantsBad: a role of service_role holds a forbidden privilege or owns a relation', grantsBad({ forbidden: [], defaults: [], maintainRole: noMaint,
  memberHolds: [{ role: 'holder_r', object: 'public.t1', privilege: 'TRUNCATE', owner: false },
                { role: 'owner_r', object: 'public.t2', privilege: 'MAINTAIN', owner: true }, { role: 'owner_r', object: 'public.t2', privilege: 'TRIGGER', owner: true }] }));
// schemaDiff on renderings made from the two snapshots
const S = fixtures.snaps;
const F = (n, latest, rendered) => ({ ...base(n, latest, schemaDiff(rendered, S.s0170).diffs, schemaDiff(rendered, S.s0171).diffs),
  rlsAuto: rlsFact(X.rlsDefSha) });
X.rlsBlockSha = fixtures.syntheticRls;
const r0170 = F(170, '0170', S.r0170), r0171 = F(171, '0171', S.r0171);
ok('rendering at 0170: differences against the 0170 snapshot', r0170.schema.before.diffs.length);
ok('rendering at 0170: before reasons', schemaReasons(r0170, 'before'));
ok('rendering at 0170: the pushed difference is the EXECUTE line of move_org_admin only', r0170.schema.pushed.diffs.filter((d) => !rlsOnly(d, r0170) && !titlePlus(d, 1)).map((d) => [d.key, d.kind, d.hidden_body_lines, d.snapshot_only, d.staging_only, d.one_swap]));
ok('rendering at 0170: the synthetic moveDiff is the real one', JSON.stringify(r0170.schema.pushed.diffs.find((d) => d.key === '-- move_org_admin')) === JSON.stringify(moveDiff));
ok('rendering at 0170: state', classify(r0170).state);
ok('rendering at 0171: pushed reasons', schemaReasons(r0171, 'pushed'));
ok('rendering at 0171: state', classify(r0171).state);
ok('rendering at 0171: before reasons (the migrations, the EXECUTE line, the move facts)', stateReasons(r0171, 'before').length);
console.log(JSON.stringify(out));
'''

with tempfile.TemporaryDirectory() as tmp:
    fixtures = Path(tmp) / 'fixtures.json'
    fixtures.write_text(json.dumps({'at0170': at0170, 'rlsDef': rls_def, 'syntheticRls': synthetic_rls,
                                    'snaps': {'s0170': snap0170, 's0171': snap0171,
                                              'r0170': rendering(snap0170), 'r0171': rendering(snap0171)}}),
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

want = {
    'postcheck: the before schema check passes': [],
    'postcheck: the same differences pass as pushed too': [],
    'an extra difference is refused': 1,
    'another rls_auto_enable definition is refused': 2,
    'a GRANT difference is refused in the state "before"': 1,
    'a GRANT difference is refused in the state "pushed"': 1,
    'classify: staging at 0170 is "before"': 'before',
    'classify: staging at 0171 is "pushed"': 'pushed',
    'classify: 0171 with a forbidden privilege is "other"': 'other',
    'classify: 0170 with a forbidden privilege is "other"': 'other',
    'classify: 0170 with a pg_maintain membership is "other"': 'other',
    'classify: 0171 with a pg_maintain membership is "other"': 'other',
    'classify: 0170 with a GRANT difference is "other"': 'other',
    'classify: 0171 with the 0170 EXECUTE line of move_org_admin is "other"': 'other',
    'classify: a god_operations with v_old4 is "other"': 'other',
    'classify: 0170 with a bad god_record entry is "other"': 'other',
    'move: the facts of "before" pass in "before"': [],
    'move: the facts of "pushed" pass in "pushed"': [],
    'move: the facts of "before" in "pushed"': ['move_org_admin grants beyond the owner [{"grantee":"service_role","privilege":"EXECUTE"}], expected []',
                                                'move_org_admin execute: service_role true, expected false'],
    'classify: 0171 where service_role can still call move_org_admin is "other"': 'other',
    'classify: 0170 without the EXECUTE grant to service_role is "other"': 'other',
    'classify: 0171 with the default ACL of move_org_admin is "other"': 'other',
    'classify: 0171 where authenticated can call move_org_admin is "other"': 'other',
    'classify: 0171 with another owner of move_org_admin is "other"': 'other',
    'classify: 0171 with a caller that is not security definer is "other"': 'other',
    'classify: 0171 with a second move_org_admin is "other"': 'other',
    'classify: 0170 without recover_owner is "other"': 'other',
    'grantsBad': ['holds MAINTAIN on public.users', 'the default privileges of postgres (schema public) give TRIGGER on new tables'],
    'grantsBad: nothing': [],
    'grantsBad: pg_maintain member without usage': ['is a member of pg_maintain (privileges usable without SET ROLE: false); pg_maintain can MAINTAIN every relation'],
    'grantsBad: a role of service_role holds a forbidden privilege or owns a relation': ['is a member of holder_r, which holds TRUNCATE on public.t1', 'is a member of owner_r, which owns public.t2'],
    'rendering at 0170: differences against the 0170 snapshot': 2,
    'rendering at 0170: before reasons': [],
    'rendering at 0170: the pushed difference is the EXECUTE line of move_org_admin only': [['-- move_org_admin', 'changed', 0,
        ['-- no EXECUTE beyond the owner: FUNCTION public.move_org_admin(p_to uuid, p_method text, p_actor uuid, p_request_id uuid)'],
        ['GRANT EXECUTE ON FUNCTION public.move_org_admin(p_to uuid, p_method text, p_actor uuid, p_request_id uuid) TO service_role;'], True]],
    'rendering at 0170: the synthetic moveDiff is the real one': True,
    'rendering at 0170: state': 'before',
    'rendering at 0171: pushed reasons': [],
    'rendering at 0171: state': 'pushed',
    'rendering at 0171: before reasons (the migrations, the EXECUTE line, the move facts)': 4,
}
for k, v in want.items():
    check(out.get(k) == v, f'{k}: {json.dumps(out.get(k))[:300]}' + ('' if out.get(k) == v else f' (expected {json.dumps(v)})'))

# 2b. The vitest summary parser, against the real output of the 0170 suite-file run (colors included) and changed copies.
real = (OPS / 'staging-0170-2026-12-09/suite-file.txt').read_text(encoding='utf-8')
first, second = real.split('TEST FILE: tests/service_role_grants.test.ts')
check(guard.vitest_counts(first) == ({'passed': 1}, {'passed': 27}), 'vitest_counts: the real paired_credentials summary')
check(guard.vitest_counts(second) == ({'passed': 1}, {'passed': 10, 'skipped': 4}), 'vitest_counts: the real service_role_grants summary')
OK1 = ' Test Files  1 passed (1)\n      Tests  1 passed | 60 skipped (61)\n'
check(refused(guard.require_passed, OK1, 1) is None, 'require_passed: 1 passed and the rest skipped passes')
for text, what in ((' Test Files  1 skipped (1)\n      Tests  61 skipped (61)\n', 'a filter that matches no test'),
                   (' Test Files  1 passed (1)\n      Tests  2 passed | 59 skipped (61)\n', 'two tests passed'),
                   (' Test Files  1 failed (1)\n      Tests  1 failed | 60 skipped (61)\n', 'a failed test'),
                   (' Test Files  1 passed (1)\n      Tests  1 passed | 1 todo | 59 skipped (61)\n', 'a todo test'),
                   (' Test Files  1 passed (1)\n', 'no Tests line'),
                   ('', 'no summary'),
                   (OK1 + OK1, 'two summaries'),
                   (' Test Files  1 passed (1)\n      Tests  1 passed | 60 skipped (62)\n', 'counts that do not add up')):
    check(refused(guard.require_passed, text, 1) is not None, 'require_passed refuses ' + what)

# 3. The order of the steps of main() in push mode, with recorders in place of the database steps (L5 of the review).
SUMMARY_OK = ' Test Files  1 passed (1)\n      Tests  1 passed | 60 skipped (61)\n'


def run_main(mode, push_fails=False, run_fails=(), probe_fails_after=None, summary=SUMMARY_OK):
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
        return summary if vitest and args[4] == 'tests/first_owner.test.ts' else ''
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
P, G = 'tests/first_owner.test.ts', 'tests/service_role_grants.test.ts'
check(err is None and calls == ['validate', 'at_after', 'probe expect-pushed', 'run ' + P, 'probe expect-pushed', 'run ' + G,
                                'probe expect-pushed'], 'suite-file mode order: ' + ', '.join(calls))
check(run_main.argv == [['npx', '--no', 'vitest', 'run', P, '-t', '0171'], ['npx', '--no', 'vitest', 'run', G]],
      'suite-file runs first_owner with -t 0171 and service_role_grants whole')
check(len(run_main.envs) == 2 and all(e is not None and e.get('STAGING_DATABASE_URL') == 'postgresql://x' and e.get('PGPASSWORD') == 'p'
                                      for e in run_main.envs), 'each test file gets the URL and the password only in its child env')
check(not any(k.startswith('PG') or k == 'STAGING_DATABASE_URL' for k in os.environ), 'the test process itself has no database variable')
calls, err = run_main('suite-file', summary=' Test Files  1 skipped (1)\n      Tests  61 skipped (61)\n')
check((err or '').startswith(P + ' failed') and ('not 1 passed' in err or 'not exactly 1 passed' in err) and calls[-2:] == ['run ' + P, 'probe expect-pushed']
      and 'run ' + G not in calls, 'a -t filter that matches no test is refused after the read, and the second file does not run: ' + (err or ''))
calls, err = run_main('suite-file', summary='')
check((err or '').startswith(P + ' failed') and 'run ' + G not in calls, 'a first_owner run without a vitest summary is refused')
calls, err = run_main('suite-file', run_fails=(P,))
check((err or '').startswith(P + ' failed') and calls[-2:] == ['run ' + P, 'probe expect-pushed'] and 'run ' + G not in calls,
      'a failed first test file is read after, refused, and the second file does not run: ' + ', '.join(calls))
calls, err = run_main('suite-file', probe_fails_after=P)
check((err or '').startswith('after ' + P + ' the state is not "pushed"') and 'run ' + G not in calls,
      'a wrong state after the first test file stops the run: ' + ', '.join(calls))
calls, err = run_main('suite-file', run_fails=(G,))
check((err or '').startswith(G + ' failed') and calls[-2:] == ['run ' + G, 'probe expect-pushed'], 'a failed second test file is read after and refused')
calls, err = run_main('readonly')
check(err is None and calls == ['validate', 'at_after', 'run node scripts/readonly-checks.mjs STAGING_DATABASE_URL', 'probe grants'],
      'readonly mode order: ' + ', '.join(calls))
calls, err = run_main('readonly', run_fails=('STAGING_DATABASE_URL',))
check((err or '').startswith('readonly-checks.mjs failed') and calls[-1] == 'probe grants', 'a failed readonly check still reads the grants facts, then refuses')

print(f'\n{len(FAILS)} failed' if FAILS else '\nall offline checks passed')
sys.exit(1 if FAILS else 0)
