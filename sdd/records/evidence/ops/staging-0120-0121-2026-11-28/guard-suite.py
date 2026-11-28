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
EXPECTED_HEAD = 'b4c28f0ec83864555971ee600a2d7a58eebd11d6'   # the #587 merge on impl/first-wave (0120, 0121 and the races of #587): the remote suite only
EXPECTED_TREE = '1dcfb62b1808dba7de7096a4d2a1a1b43347a136'
EXPECTED_BRANCH = 'impl/keys01-staging-records-2026-11-28'   # a worktree branch at that merge, no commit of its own while the guard runs
STAGING_REF = 'aizqfuyuyghzzwgyiffm'
HOST = 'aws-0-ap-southeast-1.pooler.supabase.com'
# the reviewed migrations and their SHA-256, in order (two lists, so the secret scan reads no file name as a key)
NAMES = [
    '0120_shell_handover.sql',
    '0121_cloud_profile_estimate.sql',
]
PINS = [
    '468fea9d42a77a4a34c2fe4642f8e8d7418bc8dcda2a140bcbdd99ab4234839a',
    '359c27a09a481aa77a056d3d76a437e07e9cb7832552827c700dc04ca46b7a27',
]
FILES = dict(zip(NAMES, PINS))
# The worktree has no env file of its own: the one STAGING_DATABASE_URL line is read from the main checkout's, never sourced.
ENV_FILE = Path('/Users/anhtrinh/Projects/cyberos/app/.env.local')
CA_SHA = '700723581420dd1ac98fd7e9ac529f0ef210eadcaf87fc868a3ad7d114c2f3b7'
CONFIG_SHA = '5812a40a9e5bcc025a51eca101ad8a6ccd025d28aeb6cb6b55dc6357d14702ca'
MODES = {'validate', 'list', 'dry-run', 'push', 'suite', 'readonly', 'cloud-profiles'}
# cloud-profiles: read only, before the push of 0121 (review of #585): every cloud profile on staging with its paid flag and estimate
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
    require(sorted(p.name for p in migrations.glob('*.sql') if p.name > '0119_zz') == list(FILES),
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
