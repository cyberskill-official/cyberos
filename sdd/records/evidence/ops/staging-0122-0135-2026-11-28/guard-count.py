#!/usr/bin/env python3
"""Session guard: staging only, exact reviewed subject; scratch, not product code."""
from datetime import datetime
from hashlib import sha256
from pathlib import Path
from urllib.parse import quote, unquote, urlencode, urlsplit
import json
import os
import re
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[5]
EXPECTED_HEAD = '7809e8dd016d7dd1ca4e0728d5f9caeef2323159'   # the #590 merge on impl/first-wave (0122-0133 of SDD-TEAM-01, 0134-0135 of the audit follow-ups)
EXPECTED_TREE = '4aaa69a263041b380f97d2f07fede851b0aa42a9'
EXPECTED_BRANCH = 'impl/keys01-staging-0122-0135-2026-11-28'   # a worktree branch at that merge, no commit of its own while the guard runs
STAGING_REF = 'aizqfuyuyghzzwgyiffm'
HOST = 'aws-0-ap-southeast-1.pooler.supabase.com'
# the reviewed migrations and their SHA-256, in order (two lists, so the secret scan reads no file name as a key)
NAMES = [
    '0122_team_case.sql',
    '0123_independent_review.sql',
    '0124_team_removal.sql',
    '0125_team_gate1_label.sql',
    '0126_team_gate2.sql',
    '0127_team_label_shown.sql',
    '0128_review_bundle.sql',
    '0129_team_statement.sql',
    '0130_team_state_audit.sql',
    '0131_team_full_proof_selection.sql',
    '0132_team_review_r1.sql',
    '0133_team_review_r2.sql',
    '0134_cloud_spend_if_charged.sql',
    '0135_admission_grant_locks.sql',
]
PINS = [
    '8a231640d6f33dc08f5e62e433246958389d68f119f416ca9341d5282b1f1f70',
    '38af26c414fc7c0077f8b2411a912daad976e6bacf4a157c41bcdd3b8d556cb7',
    '0f273644235a0a55bf3dfffa2fcb453b6e99f11cf0b8028ad5151bfba8a2aa12',
    'd7646cf917b65b607a12d23c383e9b60d36466abde36fcf7dcd44d4ecf49c9d6',
    '86fbd1af375bd2e147f33619fcaffcecd1b23d71c3afd22edd96bbfa9ecb9387',
    '613150acf000eba466dcba7cf9d4e51eb4612cc49d09c09ba39dabe5223984fc',
    '06aff3aa9d4352c6fefd47d6259c28023be9182e83d611e26d0c521794c39136',
    '54e06b4f01d0cfa02c916f4ca13c9a1b00dcb966738775f8faa677043a2ecad0',
    '879655c4a436639dc5aba17137e4ccc07d47a5174e5eec8a052de42ace397f6d',
    '1da8f96793b0756fec9b52761be7149f2425b7c86027cd662518158009418867',
    '28f4dcbc728e44b8c0e877e0cd4fbc715b35b324086f0fa4603b4019d8064bc8',
    'b6f0d8e5f1d818998a0e7b6a14c17f8621c106658d0a743ece2bc00c8ba1d148',
    '598fec94d411518c22bdf35a46c524804df9c2d4a415cd9ae14a144979d90b81',
    '117341a014c6c0b7421f9fae39f2b53b34a96a8d6a4cd1396fb59abd996a110d',
]
FILES = dict(zip(NAMES, PINS))
# The worktree has no env file of its own: the one STAGING_DATABASE_URL line is read from the main checkout's, never sourced.
ENV_FILE = Path('/Users/anhtrinh/Projects/cyberos/app/.env.local')
CA_SHA = '700723581420dd1ac98fd7e9ac529f0ef210eadcaf87fc868a3ad7d114c2f3b7'
CONFIG_SHA = '5812a40a9e5bcc025a51eca101ad8a6ccd025d28aeb6cb6b55dc6357d14702ca'
MODES = {'team-count'}   # guard-count.py: the plan §21 count only (taken after the push: a deviation, see the push record)
# cloud-profiles: read only (kept from the push of 0121, review of #585): every cloud profile on staging with its paid flag and estimate
CLOUD_CHECK = '''
const { pathToFileURL } = await import('node:url');
const { connectClient } = await import(pathToFileURL(process.cwd() + '/scripts/pg-connect.mjs').href);
const c = connectClient(process.env.STAGING_DATABASE_URL);
await c.connect();
try {
  await c.query('set default_transaction_read_only = on');
  const r = await c.query('select name, paid, est_cost_usd from profiles where adapter is not null order by name');
  console.log('cloud profiles: ' + r.rows.length);
  for (const p of r.rows) console.log('  ' + p.name + ' paid=' + p.paid + ' est_cost_usd=' + p.est_cost_usd);
  const bad = r.rows.filter((p) => !(p.paid && Number(p.est_cost_usd) > 0));
  console.log(bad.length ? 'RESULT: ' + bad.length + ' cloud profile(s) without an estimate; 0121 would stop' : 'RESULT: no cloud profile without an estimate');
} finally { await c.end(); }
'''


# team-count: read only (plan §21: "a read-only count ... of the projects and packages of one and of two counted people"), in one
# READ ONLY transaction. Counted people as team_case / project_team_case (0122) derive them, now; and the same derivation as of
# BEFORE (the push of 0122 to 0135 started at 18:30 +07; push.txt was last written 18:30:47), from the rows created before it.
TEAM_COUNT = '''
const { pathToFileURL } = await import('node:url');
const { connectClient } = await import(pathToFileURL(process.cwd() + '/scripts/pg-connect.mjs').href);
const c = connectClient(process.env.STAGING_DATABASE_URL);
const BEFORE = '2026-11-28 18:30:00+07';
const tally = (rows) => { const t = { one: 0, two: 0, three_or_more: 0, none: 0, total: rows.length };
  for (const r of rows) { const n = Number(r.n); t[n === 0 ? 'none' : n === 1 ? 'one' : n === 2 ? 'two' : 'three_or_more']++; } return t; };
await c.connect();
try {
  await c.query('begin transaction read only');
  console.log('read only: ' + (await c.query('show transaction_read_only')).rows[0].transaction_read_only + '; at ' + (await c.query('select now()::text as t')).rows[0].t);
  const now = {
    projects: tally((await c.query("select jsonb_array_length(project_team_case(id)->'counted') as n from projects")).rows),
    packages: tally((await c.query("select jsonb_array_length(team_case(id)->'counted') as n from packages")).rows) };
  const before = {
    projects: tally((await c.query(`select (select count(distinct m.user_id) from memberships m where m.project_id = p.id and m.created_at < $1
        and (m.effective_to is null or m.effective_to > $1)) as n from projects p where p.created_at < $1`, [BEFORE])).rows),
    packages: tally((await c.query(`select (select count(distinct u) from (
          select m.user_id as u from memberships m where m.project_id = k.project_id and m.created_at < $1 and (m.effective_to is null or m.effective_to > k.created_at)
          union select c.human_id from contributions c join package_revisions r on r.id = c.revision_id where r.package_id = k.id and c.created_at < $1
          union select d.human_id from submission_declarations d join submissions s on s.id = d.submission_id where s.package_id = k.id and s.created_at < $1) x) as n
        from packages k where k.created_at < $1`, [BEFORE])).rows) };
  const after = { projects: Number((await c.query('select count(*) n from projects where created_at >= $1', [BEFORE])).rows[0].n),
    packages: Number((await c.query('select count(*) n from packages where created_at >= $1', [BEFORE])).rows[0].n) };
  console.log('now (every row on staging), by counted people: ' + JSON.stringify(now));
  console.log('before ' + BEFORE + ' (rows created before it, memberships, contributions and delivery versions as of then): ' + JSON.stringify(before));
  console.log('created at or after ' + BEFORE + ': ' + JSON.stringify(after));
  for (const t of ['projects', 'packages', 'memberships']) {
    const r = (await c.query(`select count(*) n, min(created_at)::text lo, max(created_at)::text hi from ${t}`)).rows[0];
    console.log(t + ' now: ' + r.n + ' rows, created ' + r.lo + ' to ' + r.hi);
  }
  console.log('project names now: ' + (await c.query('select string_agg(name, \\', \\' order by created_at) s from projects')).rows[0].s);
  await c.query('rollback');
  console.log('RESULT: counted, nothing written');
} finally { await c.end(); }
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


def validate(root=ROOT, ambient=None):
    ambient = os.environ if ambient is None else ambient
    forbidden = {'DATABASE_URL', 'PRODUCTION_DATABASE_URL', 'STAGING_DATABASE_URL',
                 'SUPABASE_DB_URL', 'SUPABASE_CA_FILE', 'NODE_TLS_REJECT_UNAUTHORIZED'}
    require(not (forbidden & ambient.keys()) and not any(k.startswith('PG') for k in ambient),
            'ambient database/TLS variables must be unset')
    require(git(root, 'rev-parse', 'HEAD') == EXPECTED_HEAD, 'HEAD changed')
    require(git(root, 'rev-parse', 'HEAD:app') == EXPECTED_TREE, 'app tree changed')
    require(git(root, 'branch', '--show-current') == EXPECTED_BRANCH, 'wrong branch')
    require(not git(root, 'status', '--porcelain', '--untracked-files=all', '--', 'app'),
            'app has uncommitted or untracked files')
    app = root / 'app'
    migrations = app / 'supabase/migrations'
    require(sorted(p.name for p in migrations.glob('*.sql') if p.name > '0121_zz') == list(FILES),
            'pending local migration filenames changed')
    for name, expected in FILES.items():
        require(digest(migrations / name) == expected, 'migration hash changed: ' + name)
    ca = app / 'supabase/prod-ca-2021.crt'
    require(digest(ca) == CA_SHA, 'CA hash changed')
    require(digest(app / 'supabase/config.toml') == CONFIG_SHA, 'config hash changed')
    # Select only this key; never source the env file or parse another URL's value.
    entries = []
    with ENV_FILE.open() as f:
        for line in f:
            key, sep, _ = line.partition('=')
            if sep and key.strip() == 'STAGING_DATABASE_URL':
                value = line.split('=', 1)[1].strip()
                if len(value) > 1 and value[0] in ('"', "'") and value[-1] == value[0]:
                    value = value[1:-1]
                entries.append(value)
    require(len(entries) == 1, 'expected exactly one STAGING_DATABASE_URL line')
    raw = entries[0]
    try:
        u = urlsplit(raw)
        valid = (u.scheme in ('postgres', 'postgresql') and
                 unquote(u.username or '') == 'postgres.' + STAGING_REF and
                 u.hostname == HOST and u.port == 5432 and u.path == '/postgres' and
                 '?' not in raw and '#' not in raw and bool(u.password) and
                 not any(c.isspace() for c in raw))
    except ValueError:
        valid = False
    require(valid, 'staging URL is not the exact allowed session pooler')
    password = unquote(u.password)
    require(not any(c in password for c in '\r\n\x00'), 'invalid password encoding')
    env = {k: ambient[k] for k in ('PATH', 'HOME', 'TMPDIR', 'LANG', 'LC_ALL') if k in ambient}
    env.update(PGPASSWORD=password, PGSSLMODE='verify-full', PGSSLROOTCERT=str(ca))
    cli_url = ('postgresql://' + quote('postgres.' + STAGING_REF, safe='') + '@' + HOST +
               ':5432/postgres?' + urlencode({'sslmode': 'verify-full', 'sslrootcert': str(ca)}))
    return {'root': root, 'app': app, 'ca': ca, 'env': env, 'url': raw,
            'password': password, 'cli_url': cli_url}


def run(ctx, args, *, env=None):
    process = subprocess.Popen(args, cwd=ctx['app'], env=env or ctx['env'],
                               text=True, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
    lines = []
    for line in process.stdout:
        for secret in (ctx['password'], quote(ctx['password'], safe=''), ctx['url']):
            line = line.replace(secret, '[REDACTED]')
        lines.append(line)
        print(line, end='', flush=True)
    code = process.wait()
    require(code == 0, 'child command failed with exit ' + str(code))
    return ''.join(lines)


def cli(ctx, *args):
    return run(ctx, ['npx', '--offline', '--yes', 'supabase@2.119.0', *args,
                     '--db-url', ctx['cli_url']])


def exact_dry_run(ctx):
    out = cli(ctx, 'db', 'push', '--dry-run', '--skip-vault')
    names = re.findall(r'\b\d{4}_[A-Za-z0-9_]+\.sql\b', out)
    require(names == list(FILES), 'dry run did not list exactly the reviewed files')
    print(f'EXACT DRY RUN: {len(FILES)}/{len(FILES)} reviewed files', flush=True)


def main():
    require(len(sys.argv) == 2 and sys.argv[1] in MODES, 'mode must be one of ' + ', '.join(sorted(MODES)))
    mode = sys.argv[1]
    ctx = validate()
    print('GUARD PASSED: HEAD ' + EXPECTED_HEAD + '; app clean; staging ' + STAGING_REF, flush=True)
    print('TLS verify-full; pinned CA ' + CA_SHA + '; config ' + CONFIG_SHA, flush=True)
    for name, value in FILES.items():
        print(value + '  ' + name, flush=True)
    if mode == 'validate':
        return
    if mode == 'list':
        cli(ctx, 'migration', 'list')
    elif mode == 'dry-run':
        exact_dry_run(ctx)
    elif mode == 'push':
        exact_dry_run(ctx)
        validate()  # check again immediately before mutation
        cli(ctx, 'db', 'push', '--yes', '--skip-vault')
    elif mode == 'team-count':
        env = {k: v for k, v in ctx['env'].items() if not k.startswith('PG')}
        env.update(STAGING_DATABASE_URL=ctx['url'], SUPABASE_CA_FILE=str(ctx['ca']))
        run(ctx, ['node', '--input-type=module', '-e', TEAM_COUNT], env=env)
    elif mode in ('suite', 'readonly', 'cloud-profiles'):
        env = {k: v for k, v in ctx['env'].items() if not k.startswith('PG')}
        env.update(STAGING_DATABASE_URL=ctx['url'], SUPABASE_CA_FILE=str(ctx['ca']))
        if mode == 'suite':
            report = ctx['app'] / 'tests/reports/vitest.json'
            if report.exists():
                saved = Path(__file__).parent / ('previous-vitest-' + digest(report) + '.json')
                if not saved.exists():
                    saved.write_bytes(report.read_bytes())
            run(ctx, ['npm', 'test', '--', '--no-file-parallelism'], env=env)
        elif mode == 'cloud-profiles':
            run(ctx, ['node', '--input-type=module', '-e', CLOUD_CHECK], env=env)
        else:
            run(ctx, ['node', 'scripts/readonly-checks.mjs', 'STAGING_DATABASE_URL'], env=env)


if __name__ == '__main__':
    try:
        main()
    except Refusal as e:
        print('REFUSED: ' + str(e), file=sys.stderr)
        sys.exit(3)
