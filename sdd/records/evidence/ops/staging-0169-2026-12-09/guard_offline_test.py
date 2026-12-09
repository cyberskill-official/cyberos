#!/usr/bin/env python3
"""Offline checks of guard.py: no database, no env file, no network. Run: python3 guard_offline_test.py (exit 0 = pass).

It checks the pins against the tree, the comparison and the classification of the probe (PROBE_LIB) against the reads of
staging at 0168 (../staging-0168-2026-12-09/postcheck.txt, ../staging-probe-repair-2026-12-09/probe-read-2.txt) and against
renderings made from the two snapshots, and the syntax of the full probe script.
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
check(len(local) == guard.AFTER and local[guard.BEFORE:] == list(guard.FILES), 'local migrations are 0001 to 0169')
snap0168 = guard.snapshot_0168(ROOT)
check(True, 'snapshot_0168: blob and sha256 pins')
check(refused(guard.probe_pins, APP, snap0168) is None, 'probe_pins: all offline pins agree')
snap0169 = (APP / 'supabase/schema.snapshot.sql').read_text(encoding='utf-8')

# probe_pins refuses a changed input
check(refused(guard.probe_pins, APP, snap0168.replace('-- Migrations applied in order to an empty database: 168', '-- x', 1)) is not None,
      'probe_pins refuses another 0168 snapshot')
old = guard.FORBIDDEN
guard.FORBIDDEN = ['MAINTAIN', 'REFERENCES', 'TRIGGER']
check('privilege-catalog' in (refused(guard.probe_pins, APP, snap0168) or ''), 'probe_pins refuses a FORBIDDEN that is not the declaration')
guard.FORBIDDEN = old
pairs = guard.BEFORE_GRANT_PAIRS
guard.BEFORE_GRANT_PAIRS = pairs[:-1]
check(refused(guard.probe_pins, APP, snap0168) is not None, 'probe_pins refuses 50 pairs')
guard.BEFORE_GRANT_PAIRS = pairs[:-1] + [(pairs[-1][0], pairs[-1][1], pairs[-1][2].replace('TRUNCATE, ', ''))]
check(refused(guard.probe_pins, APP, snap0168) is None, 'a staging line with fewer forbidden privileges still agrees')
guard.BEFORE_GRANT_PAIRS = pairs[:-1] + [(pairs[-1][0], pairs[-1][1], pairs[-1][2].replace('DELETE, ', ''))]
check(refused(guard.probe_pins, APP, snap0168) is not None, 'probe_pins refuses a staging line that 0169 does not make the snapshot line')
guard.BEFORE_GRANT_PAIRS = pairs

# validate refuses before it reads the env file: ambient database variables, and a HEAD that is not EXPECTED_HEAD
check(refused(guard.validate, ROOT, {'PGPASSWORD': 'x'}) == 'ambient database/TLS variables must be unset', 'validate refuses ambient PG variables')
check(refused(guard.validate, ROOT, {'PRODUCTION_DATABASE_URL': 'x'}) == 'ambient database/TLS variables must be unset', 'validate refuses PRODUCTION_DATABASE_URL')
if git('rev-parse', 'HEAD') != guard.EXPECTED_HEAD:
    check(refused(guard.validate, ROOT, {'PATH': os.environ['PATH']}) == 'HEAD changed', 'validate refuses another HEAD')
sys.argv = ['guard.py', 'godchange-readback']
check((refused(guard.main) or '').startswith('mode must be one of'), 'main refuses a mode of the 0168 guard')
check(guard.MODES == {'validate', 'list', 'dry-run', 'push', 'postcheck', 'readonly', 'suite-file'}, 'the modes')

# 2. The probe library, against the reads of staging at 0168 and against renderings from the snapshots.
def json_lines(path, start, stop):
    lines = path.read_text(encoding='utf-8').split('\n')
    i = next(n for n, line in enumerate(lines) if line.startswith(start))
    out = []
    for line in lines[i + 1:]:
        if line.startswith(stop):
            break
        out.append(json.loads(line.strip()))
    return out


postcheck = OPS / 'staging-0168-2026-12-09/postcheck.txt'
at0168 = json_lines(postcheck, 'schema public against schema.snapshot.sql of this tree (0168)', 'not compared')
read2 = json_lines(OPS / 'staging-probe-repair-2026-12-09/probe-read-2.txt', 'schema public against', 'not compared')
rls_line = next(line for line in postcheck.read_text(encoding='utf-8').split('\n') if line.startswith('function public.rls_auto_enable('))
rls_def = rls_line.split('sha256 of pg_get_functiondef ')[1].strip()
check(len(at0168) == 53 and len(read2) >= 51, f'fixtures: {len(at0168)} differences in postcheck.txt, {len(read2)} in probe-read-2.txt')

# The rendered rls_auto_enable block of the synthetic renderings (not the staging body); the test pins its sha256.
RLS_BLOCK = ['-- rls_auto_enable', 'CREATE OR REPLACE FUNCTION public.rls_auto_enable()', ' RETURNS event_trigger',
             'AS $function$ synthetic $function$;', 'GRANT EXECUTE ON FUNCTION public.rls_auto_enable() TO service_role;']


def rendering(snap, swap):
    """A snapshot as staging would render it: rls_auto_enable added, the Functions title +1, and the pairs swapped if asked."""
    t = snap.replace('-- Functions (451 names, 465 signatures)', '-- Functions (452 names, 466 signatures)', 1)
    t = t.replace('\n-- god_operations\n', '\n' + '\n'.join(RLS_BLOCK) + '\n\n-- god_operations\n', 1)
    for table, a, b in (pairs if swap else []):
        head, rest = t.split('\nCREATE TABLE public.' + table + ' (\n', 1)
        block, tail = rest.split('\n\n', 1)
        assert block.count('\n' + a) == 1
        t = head + '\nCREATE TABLE public.' + table + ' (\n' + block.replace('\n' + a, '\n' + b) + '\n\n' + tail
    return t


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
const base = (n, latest, before, pushed, bad = [], memberBad = []) => ({ mig: { n, latest }, fns: [godOps], triggerBad: [], events: X.events,
  ent: { bad: [] }, grants: { bad, memberBad }, rlsAuto: rlsFact(fixtures.rlsDef), schema: { before: { diffs: before }, pushed: { diffs: pushed } } });
// the 0168 postcheck read: staging at 0168 against the 0168 snapshot
const at0168 = fixtures.at0168;
ok('postcheck: the before schema check passes', schemaReasons(base(168, '0168', at0168, []), 'before'));
ok('postcheck: known pairs seen', at0168.filter(knownPair).length);
ok('postcheck: the pushed schema check fails on the 51 GRANT differences', schemaReasons(base(169, '0169', [], at0168), 'pushed').length);
// probe-read-2.txt has the older form of a difference (no one_swap and no line counts): compare the two lines only
ok('probe-read-2: table differences that are known pairs', new Set(fixtures.read2.filter((d) => d.section === 'Tables' &&
  PAIRS.has(d.key) && JSON.stringify([d.snapshot_only, d.staging_only]) === JSON.stringify(PAIRS.get(d.key).map((l) => [l]))).map((d) => d.key)).size);
ok('probe-read-2: table differences', fixtures.read2.filter((d) => d.section === 'Tables').length);
const noPair = at0168.filter((d) => d.key !== 'CREATE TABLE public.users (');
ok('a missing known pair is refused', schemaReasons(base(168, '0168', noPair, []), 'before'));
const otherLine = at0168.map((d) => d.key === 'CREATE TABLE public.users (' ? { ...d, swap_staging: d.swap_staging + ' ', staging_only: [d.swap_staging + ' '] } : d);
ok('another staging line is refused', schemaReasons(base(168, '0168', otherLine, []), 'before').length);
ok('an extra difference is refused', schemaReasons(base(168, '0168', [...at0168, { section: 'Views', key: 'x', kind: 'only on staging' }], []), 'before').length);
ok('another rls_auto_enable definition is refused', schemaReasons({ ...base(168, '0168', at0168, []), rlsAuto: rlsFact('0'.repeat(64)) }, 'before').length);
// classify, with all other facts as a state needs them
const titleRls = at0168.filter((d) => !knownPair(d));
ok('classify: staging at 0168 is "before"', classify(base(168, '0168', at0168, at0168)).state);
ok('classify: staging at 0169 is "pushed"', classify(base(169, '0169', at0168, titleRls)).state);
ok('classify: 0169 with a forbidden privilege is "other"', classify(base(169, '0169', at0168, titleRls, ['holds MAINTAIN on public.users'])).state);
ok('classify: 0168 with a forbidden grant is still "before"', classify(base(168, '0168', at0168, at0168, ['holds MAINTAIN on public.users'])).state);
// N1 of review round 2: a membership route refuses the state "before", so the push stops before the write
const memberRoute = membershipBad({ maintainRole: { exists: true, member: true, usage: false }, memberHolds: [] });
ok('classify: 0168 with a pg_maintain membership is "other"', classify(base(168, '0168', at0168, at0168, memberRoute, memberRoute)).state);
ok('classify: 0169 with a GRANT difference is "other"', classify(base(169, '0169', at0168, at0168)).state);
ok('classify: 0168 with the GRANT differences gone is "other"', classify(base(168, '0168', titleRls, titleRls)).state);
ok('classify: a god_operations with v_old4 is "other"', classify({ ...base(169, '0169', at0168, titleRls), fns: [{ ...godOps, anchor_old: 1 }] }).state);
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
const F = (n, latest, rendered) => ({ ...base(n, latest, schemaDiff(rendered, S.s0168).diffs, schemaDiff(rendered, S.s0169).diffs),
  rlsAuto: rlsFact(X.rlsDefSha) });
X.rlsBlockSha = fixtures.syntheticRls;
const r0168 = F(168, '0168', S.r0168), r0169 = F(169, '0169', S.r0169);
ok('rendering at 0168: differences against the 0168 snapshot', r0168.schema.before.diffs.length);
ok('rendering at 0168: before reasons', schemaReasons(r0168, 'before'));
ok('rendering at 0168: pushed reasons (51 pairs and 17 grant-all tables)', schemaReasons(r0168, 'pushed').length);
ok('rendering at 0168: state', classify(r0168).state);
ok('rendering at 0169: pushed reasons', schemaReasons(r0169, 'pushed'));
ok('rendering at 0169: state', classify(r0169).state);
ok('rendering at 0169: before reasons', schemaReasons({ ...r0169, mig: { n: 168, latest: '0168' } }, 'before').length);
console.log(JSON.stringify(out));
'''

with tempfile.TemporaryDirectory() as tmp:
    fixtures = Path(tmp) / 'fixtures.json'
    fixtures.write_text(json.dumps({'at0168': at0168, 'read2': read2, 'rlsDef': rls_def, 'syntheticRls': synthetic_rls,
                                    'snaps': {'s0168': snap0168, 's0169': snap0169,
                                              'r0168': rendering(snap0168, True), 'r0169': rendering(snap0169, False)}}),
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
    'postcheck: known pairs seen': 51,
    'postcheck: the pushed schema check fails on the 51 GRANT differences': 51,
    'probe-read-2: table differences that are known pairs': 51,
    'probe-read-2: table differences': 51,
    'a missing known pair is refused': ['the known GRANT difference of CREATE TABLE public.users ( is not on staging'],
    'another staging line is refused': 2,
    'an extra difference is refused': 1,
    'another rls_auto_enable definition is refused': 2,
    'classify: staging at 0168 is "before"': 'before',
    'classify: staging at 0169 is "pushed"': 'pushed',
    'classify: 0169 with a forbidden privilege is "other"': 'other',
    'classify: 0169 with a GRANT difference is "other"': 'other',
    'classify: 0168 with a forbidden grant is still "before"': 'before',
    'classify: 0168 with a pg_maintain membership is "other"': 'other',
    'classify: 0168 with the GRANT differences gone is "other"': 'other',
    'classify: a god_operations with v_old4 is "other"': 'other',
    'grantsBad': ['holds MAINTAIN on public.users', 'the default privileges of postgres (schema public) give TRIGGER on new tables'],
    'grantsBad: nothing': [],
    'grantsBad: pg_maintain member without usage': ['is a member of pg_maintain (privileges usable without SET ROLE: false); pg_maintain can MAINTAIN every relation'],
    'grantsBad: a role of service_role holds a forbidden privilege or owns a relation': ['is a member of holder_r, which holds TRUNCATE on public.t1', 'is a member of owner_r, which owns public.t2'],
    'rendering at 0168: differences against the 0168 snapshot': 53,
    'rendering at 0168: before reasons': [],
    'rendering at 0168: pushed reasons (51 pairs and 17 grant-all tables)': 68,
    'rendering at 0168: state': 'before',
    'rendering at 0169: pushed reasons': [],
    'rendering at 0169: state': 'pushed',
    'rendering at 0169: before reasons': 68,
}
for k, v in want.items():
    check(out.get(k) == v, f'{k}: {json.dumps(out.get(k))[:300]}' + ('' if out.get(k) == v else f' (expected {json.dumps(v)})'))

# 3. The order of the steps of main() in push mode, with recorders in place of the database steps (L5 of the review).
def run_main(mode, push_fails=False):
    calls, saved = [], {n: getattr(guard, n) for n in ('validate', 'at_before', 'at_after', 'exact_dry_run', 'probe', 'cli')}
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
    guard.probe = lambda c, env, m: calls.append('probe ' + m)
    guard.cli = cli
    sys.argv = ['guard.py', mode]
    try:
        # N3 of review round 2: the fake "GUARD PASSED" lines of main() go to a buffer, not to the test log
        with contextlib.redirect_stdout(io.StringIO()):
            err = refused(guard.main)
    finally:
        for n, f in saved.items():
            setattr(guard, n, f)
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

print(f'\n{len(FAILS)} failed' if FAILS else '\nall offline checks passed')
sys.exit(1 if FAILS else 0)
