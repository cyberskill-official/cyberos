#!/usr/bin/env python3
"""Session guard: staging only, exact reviewed subject; scratch, not product code."""
from hashlib import sha256
from pathlib import Path
from urllib.parse import quote, unquote, urlencode, urlsplit
import json
import os
import re
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[5]
# EXPECTED_HEAD is the PR #679 merge on impl/first-wave (SDD-AGT-01, revision v0.27.4).
# Authorization (DEC-066): Stephen's per-push word of 2026-12-09 02:29 +07 is "0146 to 0167, to staging only".
# It widens his word of 02:21 +07, "cho phép đẩy staging 0163-0167".
# He widened it because the read-only list of this guard showed staging at 0145, with 0146 to 0167 pending.
# The suite mode is in the same word. The coordinator's 02:21 question asked for the push and then the staging-only tests.
# Stephen answered that question with the 02:21 word.
# The hold pending:god02-push-waits-04a (PRG-2778) does not stop this push.
# Revision v0.26.5 item 13 holds only the pilot and main databases and releases, and says "staging may".
# The hold is also met: T-GOD02-04a is merged and bound to 0f11e7cdf6b8da9ca1700ab1cee7cd9be1f9e9a4 (PRG-2961, PRG-2962).
# Check made on 2026-12-09: `git merge-base --is-ancestor 0f11e7cdf a0cfaec1f` exits 0.
# Thus 0f11e7cdf is an ancestor of EXPECTED_HEAD. The resolves: row for the hold is for the analyst.
EXPECTED_HEAD = 'a0cfaec1fb191792272fac6ac3b88d071997db12'
EXPECTED_TREE = '5e61acdabfc20be8697dad20ad99cc8b7c56ab23'
EXPECTED_BRANCH = 'impl/staging-0163-0167-2026-12-09-run'   # a worktree branch at that merge, no commit of its own while the guard runs
STAGING_REF = 'aizqfuyuyghzzwgyiffm'
HOST = 'aws-0-ap-southeast-1.pooler.supabase.com'
# the reviewed migrations and their SHA-256 at that merge, in order (two lists, so the secret scan reads no file name as a key)
NAMES = [
    '0146_god_record.sql',
    '0147_service_identities.sql',
    '0148_god_acts.sql',
    '0149_god_record_read.sql',
    '0150_god_set_aside.sql',
    '0151_god_core_guards.sql',
    '0152_attestation_paired_devices.sql',
    '0153_cloud_sweep_lapsed_sends.sql',
    '0154_job_and_decision_order_lows.sql',
    '0155_independent_review_own_upload.sql',
    '0156_god_sdd_guards.sql',
    '0157_god_change_delete.sql',
    '0158_god_state_gaps.sql',
    '0159_god_audit_fixes.sql',
    '0160_god_answerable_rule.sql',
    '0161_god_retired_not_directable.sql',
    '0162_god_audit_lows.sql',
    '0163_paired_credentials.sql',
    '0164_admission_end_credentials.sql',
    '0165_agent_accounts.sql',
    '0166_approval_inbox.sql',
    '0167_v0274_approval_inbox.sql',
]
PINS = [
    '7952bd75e87d40b63bea36fe14fe5ec9b5965c4211d2efa67f4e5ab97b5cc7d8',
    'afc87af4f268d15350ef008fa3b9e35090ea7499ebcb904a8291958b2041e9c6',
    '1b115059a7b82b7cae2ac01e878fd7ccf1e374894f853e362fe1732ed6ec68c4',
    '1a354686c655ac05bb9326fee1e9b5e4fa435085495e32f53c04e6884535e87f',
    'e0999770f7da559b49105c084bd953d366ffdbd392cc6bec6070dcbd2f3aae05',
    'd67cbd98d63ab77422f1831e266c326950642ad1d61e12319a2031767521f191',
    '0fbccc4a536a64671a2a7dfa4188e33570cd6fa020d2b00c158eb5c4c54f7c13',
    '181674e0a3b32fda593e6d994b3fd03100caf494abbad2693de755c0e9a26109',
    'f5c510e3462ce30f7c28457058a5dbe5b4bd0d7c4b7e311ec82acadaee3b90d8',
    '0deeda22be97911c4a21c9a684a103ce6be7020bf06eeca2fa7889e3c0288ca0',
    '1461fd394ef76ce15de594f516a6c4ecea2c55374093b88ac01fe00ed5cfe51d',
    '0d139ba86c52c04de7ebf68e2975c869b6c11fd8b800ed505e13e02acfb14eb8',
    '13e0a88c4bb89c7d3f88bf16ef65224e14c6bc0e40fb647a7a98718f45c19fc3',
    '1ab71b09f2a30a5b6ac89ffe16d8131ed01731c852cc54e3a79d0c95b0c97efb',
    'd966f361c5f5d91f20686ab3b55596b42a88cdbdc9d82862ee01f2d358d0e653',
    'eed135182ad85a08aaaefa4a18af18a8ea3c1dc19cd0061db85cf65b1da7fce5',
    'f84280bd8451efdbdc3900e18599b215bac749ea87834b14db34771b692d5095',
    '5b17496d15044f2852b55b2f3e16f497138bdfe6cea97098f2ae4f099bab1830',
    'f6c9191dfbffd4a6d625d5f086cb2b4d1e249a2593722617cc6d8e5301f9bc1b',
    '4e8b5fb4b8e4902a48df376c913494425b303c2b3f227118489c5be2b8defe46',
    '29705b1496bcce6c23a5e2dbafa4fcc72fa599e2d8cf4574074cf99a5c97b094',
    '0a19a01c23be02ffde728b1b2220bb0e61d2106eb56d61ed107f9ab5eb8dd48f',
]
FILES = dict(zip(NAMES, PINS))
BEFORE = 145   # staging must hold 0001 to 0145 before the push; any other state is refused (no other migration is authorized)
AFTER = 167    # and 0001 to 0167 after it
# The worktree has no env file of its own. The guard reads the env file of the main checkout and never sources it.
# Only the key of each line is read. Only the STAGING_DATABASE_URL value is kept. No line is printed.
ENV_FILE = Path('/Users/stephencheng/Projects/CyberSkill/cyberos/app/.env.local')
ENV_KEY = 'STAGING_DATABASE_URL'
CA_SHA = '700723581420dd1ac98fd7e9ac529f0ef210eadcaf87fc868a3ad7d114c2f3b7'
CONFIG_SHA = '5812a40a9e5bcc025a51eca101ad8a6ccd025d28aeb6cb6b55dc6357d14702ca'
# The Supabase CLI 2.119.0 of the earlier guards is no longer on this machine.
# The guard calls the installed binary 3.5.0 by its full path and pins it by hash. Nothing is downloaded.
# In 3.5.0, --db-url is deprecated but accepted. Its help says "use --remote=<db-url>".
# --agent no and --output-format text keep the text table and the dry-run list that the parsers below read.
# Without them, agent detection can change the output to JSON.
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
    """The value of the one STAGING_DATABASE_URL line. Only the key of each line is read. Only this value is kept."""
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
    # PRODUCTION_DATABASE_URL and all other database or TLS variables must not be in the environment.
    # The guard and its children see only the staging values that the guard reads itself.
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
    segment = u.password   # the password as written in the URL (percent-encoded or not)
    password = unquote(segment)
    require(not any(c in password for c in '\r\n\x00'), 'invalid password encoding')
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
    return {'root': root, 'app': app, 'ca': ca, 'env': env, 'node_url': base, 'password': password,
            'secrets': secret_pattern(secrets), 'cli_url': cli_url}


def secret_pattern(secrets):
    # longest first, so that a form which holds a shorter form is replaced whole
    return re.compile('|'.join(re.escape(s) for s in sorted(secrets, key=len, reverse=True)), re.IGNORECASE)


def redact(ctx, text):
    return ctx['secrets'].sub('[REDACTED]', text)


WITHHELD = '[a line that is not valid UTF-8 is withheld]'


def run(ctx, args, *, env=None):
    process = subprocess.Popen(args, cwd=ctx['app'], env=env or ctx['env'], encoding='utf-8', errors='replace',
                               stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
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
        # The read loop failed. Stop the child, so that it does not continue without the guard.
        process.kill()
        process.wait()
        raise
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
    require(listed(ctx) == want, 'staging is not at 0145 with only 0146 to 0167 pending')
    print(f'AT 0145: 0001 to 0145 local = remote, only the {len(FILES)} files 0146 to 0167 pending', flush=True)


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
    env.update(STAGING_DATABASE_URL=ctx['node_url'], PGPASSWORD=ctx['password'], SUPABASE_CA_FILE=str(ctx['ca']))
    if mode == 'list':
        cli(ctx, 'migration', 'list')
    elif mode in ('dry-run', 'push'):
        at_before(ctx)
        exact_dry_run(ctx)
        if mode == 'push':
            validate()  # check again immediately before mutation
            at_before(ctx)   # and the remote state again, read only
            try:
                cli(ctx, 'db', 'push', '--yes', '--skip-vault')
            except Refusal:
                # Show the state after the failed push in the evidence (read only), then refuse.
                print('PUSH FAILED: migration list after it, read only:', flush=True)
                try:
                    cli(ctx, 'migration', 'list')
                except Refusal as listing:
                    print('the list after the failed push also failed: ' + str(listing), flush=True)
                raise
            at_after(ctx)    # read only: 0001 to 0167 local = remote
    elif mode == 'suite':
        at_after(ctx)   # read only, before anything is written: the suite runs only on staging at 0167
        report = ctx['app'] / 'tests/reports/vitest.json'
        if report.exists():
            # The earlier report goes into the evidence folder only after the redaction.
            # The guard refuses to save it if a form of the secret is still in it.
            # The name keeps the SHA-256 of the file as it was in tests/reports.
            # A report that is not valid UTF-8 is not saved, for the same reason as a withheld line in run().
            try:
                text = redact(ctx, report.read_bytes().decode('utf-8'))
            except UnicodeDecodeError:
                raise Refusal('the earlier vitest report is not valid UTF-8; it is not saved')
            require(not ctx['secrets'].search(text), 'the earlier vitest report still holds a secret after redaction')
            saved = Path(__file__).parent / ('previous-vitest-' + digest(report) + '.json')
            if not saved.exists():
                saved.write_bytes(text.encode('utf-8'))
        run(ctx, ['npm', 'test', '--', '--no-file-parallelism'], env=env)
    elif mode == 'readonly':
        run(ctx, ['node', 'scripts/readonly-checks.mjs', 'STAGING_DATABASE_URL'], env=env)


if __name__ == '__main__':
    try:
        main()
    except Refusal as e:
        print('REFUSED: ' + str(e), file=sys.stderr)
        sys.exit(3)
