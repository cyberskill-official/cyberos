#!/usr/bin/env python3
"""Session guard: staging only, exact Gate 2 head; scratch, not product code."""
from hashlib import sha256
from pathlib import Path
from urllib.parse import quote, unquote, urlencode, urlsplit
import os
import re
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[5]
# SDD-MOD-01's Gate 2 head: the merge commit of PR #637 on impl/first-wave (mod01-head-remote, PRG-2693). It adds no migration
# beyond 0145; staging already holds 0001 to 0145, so this guard pushes nothing.
EXPECTED_HEAD = 'a074518b37a081e8c47669411b7b0b4b93bf2bb5'
EXPECTED_TREE = 'a7c4098153306dd72b713a4e1a2a7c3e927b00c3'
EXPECTED_BRANCH = 'impl/mod01-gate2-head-2026-12-04'   # a worktree branch at that commit, no commit of its own while the guard runs
STAGING_REF = 'aizqfuyuyghzzwgyiffm'
HOST = 'aws-0-ap-southeast-1.pooler.supabase.com'
# the reviewed migrations and their SHA-256, in order (two lists, so the secret scan reads no file name as a key); the same
# bytes as at 8587c5c20, which the 2026-12-03 runs pinned
NAMES = [
    '0143_module_switch.sql',
    '0144_module_record_guards.sql',
    '0145_module_events.sql',
]
PINS = [
    '43ff488a4eaf95a8cfd2d51a19bff151ae76919ae47519a7a40a853004dc6a5f',
    '415fa2427efe7890621723bb3d2ad50b4b99e5550eaec87af64b05d4aa9eb737',
    '74c14dbe7283a5fde4f849c68dddb835dd88a5e7595284684e8f7a20434f534e',
]
FILES = dict(zip(NAMES, PINS))
BEFORE = 145   # staging holds 0001 to 0145 before the runs
AFTER = 145    # and still after them: nothing is pushed
# The worktree has no env file of its own: the one STAGING_DATABASE_URL line is read from the main checkout's, never sourced.
ENV_FILE = Path('/Users/stephencheng/Projects/CyberSkill/cyberos/app/.env.local')
CA_SHA = '700723581420dd1ac98fd7e9ac529f0ef210eadcaf87fc868a3ad7d114c2f3b7'
CONFIG_SHA = '5812a40a9e5bcc025a51eca101ad8a6ccd025d28aeb6cb6b55dc6357d14702ca'
# The Supabase CLI 2.119.0 is not in this machine's npx cache (npx --offline refuses), so the installed binary of that exact
# version is called by its resolved path and pinned by hash: no download while the guard runs.
CLI = Path('/opt/homebrew/Cellar/supabase/2.119.0/bin/supabase')
CLI_SHA = '460ed2c417614cc9dfb21f11049b887316349cbc46159bc0469b24ed50613f62'
# validate: the offline checks only (pins, branch, env file line), no network. list: the CLI's migration list, read only. readonly: scripts/readonly-checks.mjs, one READ ONLY transaction, nothing written.
# suite: the unit suite in remote mode against staging, after a read-only check that staging is at 0145 with nothing pending.
# No push and no dry-run: there is nothing to push. No module-check: its 0143 checks (no module_switches row, the default
# states) hold only on a freshly pushed database, and staging keeps the rows the suite runs leave.
MODES = {'validate', 'list', 'readonly', 'suite'}
# Functions anon or authenticated may execute at 0145 (app/tests/privilege-catalog.ts): is_member_here (0047) and module_readable
# (0144), both for authenticated only. Since 80439bd02 (in this head) scripts/readonly-checks.mjs reads that catalog through
# scripts/privilege-catalog.mjs, so both are reported ok and its run is expected to end clean; readonly mode also holds the
# exact set here, so a catalog that grew without a review fails it.
CLIENT_FUNCTIONS = ['is_member_here', 'module_readable']
READONLY_CLEAN = 'RESULT: privileges and RLS as expected'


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
    require(len(local) == AFTER and [n[:4] for n in local] == [f'{i:04d}' for i in range(1, AFTER + 1)] and
            local[-len(FILES):] == list(FILES), 'local migrations are not exactly 0001 to 0145')
    for name, expected in FILES.items():
        require(digest(migrations / name) == expected, 'migration hash changed: ' + name)
    ca = app / 'supabase/prod-ca-2021.crt'
    require(digest(ca) == CA_SHA, 'CA hash changed')
    require(digest(app / 'supabase/config.toml') == CONFIG_SHA, 'config hash changed')
    require(CLI.is_file() and digest(CLI) == CLI_SHA, 'Supabase CLI binary missing or changed')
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
        for secret in (ctx['password'], quote(ctx['password'], safe=''), urlsplit(ctx['url']).password, ctx['url']):
            line = line.replace(secret, '[REDACTED]')
        lines.append(line)
        print(line, end='', flush=True)
    code = process.wait()
    require(code == 0, 'child command failed with exit ' + str(code))
    return ''.join(lines)


def cli(ctx, *args):
    return run(ctx, [str(CLI), *args, '--db-url', ctx['cli_url']])


def at_0145(ctx):
    # the suite pushes nothing: staging must already hold 0001 to 0145, each local = remote, none pending
    out = cli(ctx, 'migration', 'list')
    cells = [[x.strip(' `') for x in line.split('|')] for line in out.splitlines() if line.count('|') == 2]
    rows = [(a, b) for a, b, _ in cells if a.isdigit() or b.isdigit()]
    want = [(f'{i:04d}', f'{i:04d}') for i in range(1, AFTER + 1)]
    require(rows == want, 'staging is not at 0145 with nothing pending')
    print('AT 0145: 0001 to 0145 local = remote, nothing pending', flush=True)


def readonly_clean(out):
    """The readonly-checks run ends clean: staging at 0145, exactly the client functions, each ok for authenticated only."""
    require(re.search(r'^migrations applied: %d, latest %04d$' % (AFTER, AFTER), out, re.M) is not None,
            'readonly-checks does not report staging at 0145')
    fns = re.findall(r'^  (ok  |FAIL) ([a-z_0-9]+)\(.*\) anon=(true|false) authenticated=(true|false)', out, re.M)
    require(sorted(f[1] for f in fns) == sorted(CLIENT_FUNCTIONS) and
            all(f[0] == 'ok  ' and f[2] == 'false' and f[3] == 'true' for f in fns),
            'executable functions are not exactly ' + ', '.join(CLIENT_FUNCTIONS) + ', each ok for authenticated only')
    require(not re.search(r'^\s*(FAIL|WARN)\b', out, re.M), 'readonly-checks reported a FAIL or WARN line')
    require(out.rstrip().endswith(READONLY_CLEAN), 'readonly-checks did not end with: ' + READONLY_CLEAN)
    print('READONLY CLEAN: 0145; ' + ', '.join(CLIENT_FUNCTIONS) + ' for authenticated only; nothing written', flush=True)


def main():
    require(len(sys.argv) == 2 and sys.argv[1] in MODES, 'mode must be one of ' + ', '.join(sorted(MODES)))
    mode = sys.argv[1]
    ctx = validate()
    print('GUARD PASSED: HEAD ' + EXPECTED_HEAD + '; app clean; staging ' + STAGING_REF, flush=True)
    print('TLS verify-full; pinned CA ' + CA_SHA + '; config ' + CONFIG_SHA, flush=True)
    print('Supabase CLI 2.119.0 ' + CLI_SHA, flush=True)
    for name, value in FILES.items():
        print(value + '  ' + name, flush=True)
    if mode == 'validate':
        return
    env = {k: v for k, v in ctx['env'].items() if not k.startswith('PG')}
    env.update(STAGING_DATABASE_URL=ctx['url'], SUPABASE_CA_FILE=str(ctx['ca']))
    if mode == 'list':
        cli(ctx, 'migration', 'list')
    elif mode == 'readonly':
        # one READ ONLY transaction with a statement timeout, rolled back (scripts/readonly-checks.mjs); no CLI call here
        readonly_clean(run(ctx, ['node', 'scripts/readonly-checks.mjs', 'STAGING_DATABASE_URL'], env=env))
    elif mode == 'suite':
        at_0145(ctx)   # read only, before anything is written
        report = ctx['app'] / 'tests/reports/vitest.json'
        if report.exists():
            saved = Path(__file__).parent / ('previous-vitest-' + digest(report) + '.json')
            if not saved.exists():
                saved.write_bytes(report.read_bytes())
        run(ctx, ['npm', 'test', '--', '--no-file-parallelism'], env=env)


if __name__ == '__main__':
    try:
        main()
    except Refusal as e:
        print('REFUSED: ' + str(e), file=sys.stderr)
        sys.exit(3)
