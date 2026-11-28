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
EXPECTED_HEAD = 'ec2f1fea5e4b4131f8bf27531706c5a31a548642'   # impl/first-wave after PR #602, the head three Gate 2 manifests name (DEC-328 rule 2)
EXPECTED_TREE = '23e589775a5aed6b07b3b1a4e16b647b660867df'
EXPECTED_BRANCH = 'impl/keys01-staging-suite-ec2f1fea5-2026-11-29'   # a worktree branch at that merge, no commit of its own while the guard runs
STAGING_REF = 'aizqfuyuyghzzwgyiffm'
HOST = 'aws-0-ap-southeast-1.pooler.supabase.com'
# No push in this guard: staging is at 0138 and stays there. The last three migrations and their SHA-256 as pushed (two lists, so the
# secret scan reads no file name as a key); 0138 must be the last local migration, and list must show 0001 to 0138 local = remote.
NAMES = [
    '0136_first_day_read_model.sql',
    '0137_notices.sql',
    '0138_cloud_not_sent_released.sql',
]
PINS = [
    '481de993d2b135cff45f17058ed818f2c46f0250d5e0048cbd5151beab801a0f',
    'a25e706028b699902a50f225fb69561d1fb951e583a8279850b84c3cff8a2910',
    'cc57f08b1b7b4bcb7c2aad8e94d70a27d57bab24170d9091a033cf36252bd5cc',
]
FILES = dict(zip(NAMES, PINS))
# The worktree has no env file of its own: the one STAGING_DATABASE_URL line is read from the main checkout's, never sourced.
ENV_FILE = Path('/Users/anhtrinh/Projects/cyberos/app/.env.local')
CA_SHA = '700723581420dd1ac98fd7e9ac529f0ef210eadcaf87fc868a3ad7d114c2f3b7'
CONFIG_SHA = '5812a40a9e5bcc025a51eca101ad8a6ccd025d28aeb6cb6b55dc6357d14702ca'
MODES = {'validate', 'list', 'suite', 'readonly', 'mail-settings'}
# mail-settings: read only (plan §19: no real mail leaves a test): before 0137, installation_settings has no mail column; after it,
# every mail column is null and nothing is verified, so the notices job answers not_configured and sends nothing (notices.ts).
MAIL_CHECK = '''
const { pathToFileURL } = await import('node:url');
const { connectClient } = await import(pathToFileURL(process.cwd() + '/scripts/pg-connect.mjs').href);
const c = connectClient(process.env.STAGING_DATABASE_URL);
await c.connect();
try {
  await c.query('begin transaction read only');
  const cols = (await c.query("select column_name from information_schema.columns where table_schema = 'public' and table_name = 'installation_settings' and column_name like 'mail%' order by column_name")).rows.map((r) => r.column_name);
  console.log('mail columns: ' + (cols.length ? cols.join(', ') : 'none'));
  let set = 0;
  if (cols.length) {
    const r = (await c.query('select ' + cols.map((x) => 'count(*) filter (where ' + x + ' is not null) as "' + x + '"').join(', ') + ' from installation_settings')).rows[0];
    for (const x of cols) { console.log('  ' + x + ' set in ' + r[x] + ' row(s)'); set += Number(r[x]); }
  }
  await c.query('rollback');
  console.log(set ? 'RESULT: ' + set + ' mail value(s) stored on staging; stop and ask' : 'RESULT: no mail settings stored on staging');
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
    require(len(local) == 138 and local[-3:] == list(FILES) and
            [n[:4] for n in local] == [f'{i:04d}' for i in range(1, 139)],
            'local migrations are not exactly 0001 to 0138')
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


def in_step(ctx):
    out = cli(ctx, 'migration', 'list')
    rows = re.findall(r'^\s*(\S*)\s*\|\s*(\S*)\s*\|', out, flags=re.M)
    rows = [(a.strip('`'), b.strip('`')) for a, b in rows if a.strip('`').isdigit() or b.strip('`').isdigit()]
    want = [(f'{i:04d}', f'{i:04d}') for i in range(1, 139)]
    require(rows == want, 'migration list is not 0001 to 0138 local = remote with nothing pending')
    print('IN STEP: 0001 to 0138 local = remote, nothing pending', flush=True)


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
    if mode in ('list', 'suite'):
        in_step(ctx)   # the suite runs only on a database in step with this head
    if mode == 'list':
        return
    if mode == 'mail-settings':
        env = {k: v for k, v in ctx['env'].items() if not k.startswith('PG')}
        env.update(STAGING_DATABASE_URL=ctx['url'], SUPABASE_CA_FILE=str(ctx['ca']))
        run(ctx, ['node', '--input-type=module', '-e', MAIL_CHECK], env=env)
    elif mode in ('suite', 'readonly'):
        env = {k: v for k, v in ctx['env'].items() if not k.startswith('PG')}
        env.update(STAGING_DATABASE_URL=ctx['url'], SUPABASE_CA_FILE=str(ctx['ca']))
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
