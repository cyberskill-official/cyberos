#!/usr/bin/env python3
"""Session guard: staging only, exact reviewed subject; scratch, not product code."""
from hashlib import sha256
from pathlib import Path
from urllib.parse import quote, unquote, urlencode, urlsplit
import os
import re
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[5]
# The PR #679 merge on impl/first-wave (SDD-AGT-01, revision v0.27.4). Stephen's per-push word, 2026-12-09 02:21 +07,
# names staging and the migrations 0163 to 0167 only (DEC-066).
EXPECTED_HEAD = 'a0cfaec1fb191792272fac6ac3b88d071997db12'
EXPECTED_TREE = '5e61acdabfc20be8697dad20ad99cc8b7c56ab23'
EXPECTED_BRANCH = 'impl/staging-0163-0167-2026-12-09-run'   # a worktree branch at that merge, no commit of its own while the guard runs
STAGING_REF = 'aizqfuyuyghzzwgyiffm'
HOST = 'aws-0-ap-southeast-1.pooler.supabase.com'
# the reviewed migrations and their SHA-256 at that merge, in order (two lists, so the secret scan reads no file name as a key)
NAMES = [
    '0163_paired_credentials.sql',
    '0164_admission_end_credentials.sql',
    '0165_agent_accounts.sql',
    '0166_approval_inbox.sql',
    '0167_v0274_approval_inbox.sql',
]
PINS = [
    '5b17496d15044f2852b55b2f3e16f497138bdfe6cea97098f2ae4f099bab1830',
    'f6c9191dfbffd4a6d625d5f086cb2b4d1e249a2593722617cc6d8e5301f9bc1b',
    '4e8b5fb4b8e4902a48df376c913494425b303c2b3f227118489c5be2b8defe46',
    '29705b1496bcce6c23a5e2dbafa4fcc72fa599e2d8cf4574074cf99a5c97b094',
    '0a19a01c23be02ffde728b1b2220bb0e61d2106eb56d61ed107f9ab5eb8dd48f',
]
FILES = dict(zip(NAMES, PINS))
BEFORE = 162   # staging must hold 0001 to 0162 before the push; any other state is refused (no other migration is authorized)
AFTER = 167    # and 0001 to 0167 after it
# The worktree has no env file of its own: the one STAGING_DATABASE_URL line is read from the main checkout's, never sourced.
# No other line of the file is parsed, kept or printed.
ENV_FILE = Path('/Users/stephencheng/Projects/CyberSkill/cyberos/app/.env.local')
ENV_KEY = 'STAGING_DATABASE_URL'
CA_SHA = '700723581420dd1ac98fd7e9ac529f0ef210eadcaf87fc868a3ad7d114c2f3b7'
CONFIG_SHA = '5812a40a9e5bcc025a51eca101ad8a6ccd025d28aeb6cb6b55dc6357d14702ca'
# The Supabase CLI 2.119.0 of the earlier guards is no longer on this machine. The installed binary 3.5.0 is called by its
# resolved path and pinned by hash: no download while the guard runs. In 3.5.0 --db-url is deprecated but accepted (its
# help: "use --remote=<db-url>"). --agent no and --output-format text keep the text table and the dry-run list that the
# parsers below read; agent detection would otherwise switch the output to JSON.
CLI = Path('/opt/homebrew/Cellar/supabase/3.5.0/bin/supabase')
CLI_VERSION = '3.5.0'
CLI_SHA = '124d96159873a5f64d060cee3bb0bce054af513e0ef568a37fe717b1a6ec7232'
CLI_FLAGS = ['--agent', 'no', '--output-format', 'text']
MODES = {'validate', 'list', 'dry-run', 'push', 'suite', 'readonly'}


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


def staging_url():
    """The value of the one STAGING_DATABASE_URL line. Other lines are not parsed; their values are not kept."""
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
    # PRODUCTION_DATABASE_URL and every other database or TLS variable must be absent from the environment: the guard
    # and its children see only the staging URL it reads itself.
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
            local[BEFORE:] == list(FILES), 'local migrations are not exactly 0001 to 0167')
    for name, expected in FILES.items():
        require(digest(migrations / name) == expected, 'migration hash changed: ' + name)
    ca = app / 'supabase/prod-ca-2021.crt'
    require(digest(ca) == CA_SHA, 'CA hash changed')
    require(digest(app / 'supabase/config.toml') == CONFIG_SHA, 'config hash changed')
    require(CLI.is_file() and digest(CLI) == CLI_SHA, 'Supabase CLI binary missing or changed')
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
    password = unquote(u.password)
    require(not any(c in password for c in '\r\n\x00'), 'invalid password encoding')
    env = {k: ambient[k] for k in ('PATH', 'HOME', 'TMPDIR', 'LANG', 'LC_ALL') if k in ambient}
    env.update(PGPASSWORD=password, PGSSLMODE='verify-full', PGSSLROOTCERT=str(ca),
               SUPABASE_TELEMETRY_DISABLED='1', DO_NOT_TRACK='1', SUPABASE_NO_UPDATE_NOTIFIER='1')
    # The password goes to the CLI only through PGPASSWORD, never on its command line.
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
    return run(ctx, [str(CLI), *args, *CLI_FLAGS, '--db-url', ctx['cli_url']])


def listed(ctx):
    """The (local, remote) version pairs of `migration list`, from its text table (cells in backquotes, '|' between)."""
    out = cli(ctx, 'migration', 'list')
    cells = [[x.strip(' `') for x in line.split('|')] for line in out.splitlines() if line.count('|') == 2]
    return [(a, b) for a, b, _ in cells if a.isdigit() or b.isdigit()]


def at_before(ctx):
    want = [(f'{i:04d}', f'{i:04d}') for i in range(1, BEFORE + 1)] + [(n[:4], '') for n in FILES]
    require(listed(ctx) == want, 'staging is not at 0162 with only 0163 to 0167 pending')
    print('AT 0162: 0001 to 0162 local = remote, only 0163, 0164, 0165, 0166, 0167 pending', flush=True)


def at_after(ctx):
    want = [(f'{i:04d}', f'{i:04d}') for i in range(1, AFTER + 1)]
    require(listed(ctx) == want, 'staging is not at 0167 with nothing pending')
    print('AT 0167: 0001 to 0167 local = remote, nothing pending', flush=True)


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
    print('Supabase CLI ' + CLI_VERSION + ' ' + CLI_SHA, flush=True)
    for name, value in FILES.items():
        print(value + '  ' + name, flush=True)
    if mode == 'validate':
        return
    env = {k: v for k, v in ctx['env'].items() if not k.startswith('PG')}
    env.update(STAGING_DATABASE_URL=ctx['url'], SUPABASE_CA_FILE=str(ctx['ca']))
    if mode == 'list':
        cli(ctx, 'migration', 'list')
    elif mode in ('dry-run', 'push'):
        at_before(ctx)
        exact_dry_run(ctx)
        if mode == 'push':
            validate()  # check again immediately before mutation
            at_before(ctx)   # and the remote state again, read only
            cli(ctx, 'db', 'push', '--yes', '--skip-vault')
            at_after(ctx)    # read only: 0001 to 0167 local = remote
    elif mode == 'suite':
        at_after(ctx)   # read only, before anything is written: the suite runs only on staging at 0167
        report = ctx['app'] / 'tests/reports/vitest.json'
        if report.exists():
            saved = Path(__file__).parent / ('previous-vitest-' + digest(report) + '.json')
            if not saved.exists():
                saved.write_bytes(report.read_bytes())
        run(ctx, ['npm', 'test', '--', '--no-file-parallelism'], env=env)
    elif mode == 'readonly':
        run(ctx, ['node', 'scripts/readonly-checks.mjs', 'STAGING_DATABASE_URL'], env=env)


if __name__ == '__main__':
    try:
        main()
    except Refusal as e:
        print('REFUSED: ' + str(e), file=sys.stderr)
        sys.exit(3)
