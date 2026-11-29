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
# the PR #607 merge on impl/first-wave (0139 of SDD-TEAM-01); the read-only runs before it were at its head 899855b7e (*-899855b7e.txt)
EXPECTED_HEAD = 'e4a95c5b5392e7afa49475de389540deda1b5a01'
EXPECTED_TREE = '0f14f9342bc6f4e28fb1071104dbb1c831b1cdfe'
EXPECTED_BRANCH = 'impl/keys01-staging-0139-2026-11-29'   # a worktree branch at that merge, no commit of its own while the guard runs
STAGING_REF = 'aizqfuyuyghzzwgyiffm'
HOST = 'aws-0-ap-southeast-1.pooler.supabase.com'
# the reviewed migrations and their SHA-256, in order (two lists, so the secret scan reads no file name as a key)
NAMES = [
    '0139_team_plain_owner.sql',
]
PINS = [
    'b0622c1437ffffb3766c36b2a7da7732a63df888cf605b372c4d1370f16057ba',
]
FILES = dict(zip(NAMES, PINS))
# The worktree has no env file of its own: the one STAGING_DATABASE_URL line is read from the main checkout's, never sourced.
ENV_FILE = Path('/Users/anhtrinh/Projects/cyberos/app/.env.local')
CA_SHA = '700723581420dd1ac98fd7e9ac529f0ef210eadcaf87fc868a3ad7d114c2f3b7'
CONFIG_SHA = '5812a40a9e5bcc025a51eca101ad8a6ccd025d28aeb6cb6b55dc6357d14702ca'
MODES = {'validate', 'list', 'dry-run', 'push', 'suite', 'readonly', 'team-count'}
# team-count: read only (plan, SDD-TEAM-01 order: "Before the package's migrations reach a database, a read-only count is taken there
# of the projects and packages of one and of two counted people, stated in the push record"), in one READ ONLY transaction, counted
# people as team_case / project_team_case (0122) derive them. push runs it first, so the count is in push.txt before 0139 is applied.
TEAM_COUNT = '''
const { pathToFileURL } = await import('node:url');
const { connectClient } = await import(pathToFileURL(process.cwd() + '/scripts/pg-connect.mjs').href);
const c = connectClient(process.env.STAGING_DATABASE_URL);
const tally = (rows) => { const t = { one: 0, two: 0, three_or_more: 0, none: 0, total: rows.length };
  for (const r of rows) { const n = Number(r.n); t[n === 0 ? 'none' : n === 1 ? 'one' : n === 2 ? 'two' : 'three_or_more']++; } return t; };
await c.connect();
try {
  await c.query('begin transaction read only');
  console.log('read only: ' + (await c.query('show transaction_read_only')).rows[0].transaction_read_only + '; at ' + (await c.query('select now()::text as t')).rows[0].t);
  const now = {
    projects: tally((await c.query("select jsonb_array_length(project_team_case(id)->'counted') as n from projects")).rows),
    packages: tally((await c.query("select jsonb_array_length(team_case(id)->'counted') as n from packages")).rows) };
  console.log('TEAM COUNT by counted people: ' + JSON.stringify(now));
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
    local = sorted(p.name for p in migrations.glob('*.sql'))
    require(len(local) == 139 and [n[:4] for n in local] == [f'{i:04d}' for i in range(1, 140)] and local[-1:] == list(FILES),
            'local migrations are not exactly 0001 to 0139')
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


def at_0138(ctx):
    out = cli(ctx, 'migration', 'list')
    cells = [[x.strip(' `') for x in line.split('|')] for line in out.splitlines() if line.count('|') == 2]
    rows = [(a, b) for a, b, _ in cells if a.isdigit() or b.isdigit()]
    want = [(f'{i:04d}', f'{i:04d}') for i in range(1, 139)] + [('0139', '')]
    require(rows == want, 'staging is not at 0138 with only 0139 pending')
    print('AT 0138: 0001 to 0138 local = remote, only 0139 pending', flush=True)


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
    env = {k: v for k, v in ctx['env'].items() if not k.startswith('PG')}
    env.update(STAGING_DATABASE_URL=ctx['url'], SUPABASE_CA_FILE=str(ctx['ca']))
    if mode == 'list':
        cli(ctx, 'migration', 'list')
    elif mode in ('dry-run', 'push'):
        at_0138(ctx)
        exact_dry_run(ctx)
        if mode == 'push':
            run(ctx, ['node', '--input-type=module', '-e', TEAM_COUNT], env=env)   # the plan's count, before the migration
            validate()  # check again immediately before mutation
            cli(ctx, 'db', 'push', '--yes', '--skip-vault')
    elif mode == 'team-count':
        run(ctx, ['node', '--input-type=module', '-e', TEAM_COUNT], env=env)
    elif mode in ('suite', 'readonly'):
        if mode == 'suite':
            report = ctx['app'] / 'tests/reports/vitest.json'
            if report.exists():
                saved = Path(__file__).parent / ('previous-vitest-' + digest(report) + '.json')
                if not saved.exists():
                    saved.write_bytes(report.read_bytes())
            run(ctx, ['npm', 'test', '--', '--no-file-parallelism'], env=env)
        else:
            run(ctx, ['node', 'scripts/readonly-checks.mjs', 'STAGING_DATABASE_URL'], env=env)


if __name__ == '__main__':
    try:
        main()
    except Refusal as e:
        print('REFUSED: ' + str(e), file=sys.stderr)
        sys.exit(3)
