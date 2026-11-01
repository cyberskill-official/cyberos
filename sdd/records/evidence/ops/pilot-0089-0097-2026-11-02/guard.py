#!/usr/bin/env python3
"""Session guard: Supabase branch `pilot` only, exact reviewed subject; scratch, not product code.
Adapted from the staging guard of OPS-STAGING-0083-0085-20261019 (#316). No test-suite mode: the suite never runs
against pilot (DEC-159)."""
from hashlib import sha256
from pathlib import Path
from urllib.parse import quote, unquote, urlencode, urlsplit
import os
import re
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[5]
EXPECTED_HEAD = '3fcaf8b35d532e0cbcd0e0fb392871c03c69fbed'
EXPECTED_TREE = '090c16baa36c9b42cf798fdaddbd814c113f7cff'
EXPECTED_BRANCH = 'records/migration-pilot-0089-0097-2026-11-02'
PILOT_REF = 'fyqovubdjxlukxogjwoj'
KEY = 'PILOT_DATABASE_URL'
# Session pooler of ap-southeast-1; Supabase serves it from either cluster name. Anything else is refused.
HOSTS = {'aws-0-ap-southeast-1.pooler.supabase.com', 'aws-1-ap-southeast-1.pooler.supabase.com'}
FILES = {
    '0089_object_mirror.sql': '63c95d5612ca239358e4917b0b078b6b8f0e4f7ca9d8bc085345951007589f66',
    '0090_decision_journal.sql': '6fbcf677b36637468f44f61187d7937efecbcd8e5ad08fdd4b6aeffd28b91c2b',
    '0091_logical_export.sql': '9e75ecc2f8e8132212a8e816ace104d35d774ce4c023f34974e547aec9066713',
    '0092_export_runs.sql': '47ecb88abcec730a1522e9f88ebfd844ccdaf8a6e2b2f66b82e9458b382c7af4',
    '0093_recovery_import.sql': '7a0bf34ccd78777ac362c076cf6b52b4efae59bf1789b1e15db2f3d3929b911a',
    '0094_first_owner.sql': 'e4ebd2ce2c5afe419052624dee0ae68ebe866f053c2f6265088ffa0086f7de66',
    '0095_profile_enablement.sql': '818a2d4037662ceca8ea56ae21ba3696d08be7d8816bb934dafa6714ef1b484f',
    '0096_profile_enable_guard.sql': 'af46bc88c89cce67f3d62ea5f7bd5006b61c39f76abee50ad31abbec6d1a7e5d',
    '0097_journey_lows.sql': '4fab3d4398c8096e1b9822df20dd6726e3372b2aa7cc094aad77de628aed5485',
}
PINNED = {  # path under app/ -> SHA-256
    'supabase/prod-ca-2021.crt': '700723581420dd1ac98fd7e9ac529f0ef210eadcaf87fc868a3ad7d114c2f3b7',
    'supabase/config.toml': '5812a40a9e5bcc025a51eca101ad8a6ccd025d28aeb6cb6b55dc6357d14702ca',
    'scripts/bootstrap-s.sql': 'a3a087af1e79fdc6774224e5404152c85de482de684e1073b39fc31be6b7a8fe',
    'scripts/readonly-checks.mjs': '1f7589dd30f48b6487f2dc00d1c2a2b57c90129bac509cc66c88dc3ec67a3a56',
    'scripts/pg-connect.mjs': '48f9855f00a782725738aad926d81e5f65a521c5c1fd0db6d27bc7585512ecf2',
}
MODES = {'validate', 'list', 'dry-run', 'push', 'readonly'}

# Runs bootstrap-s.sql (one DO block, atomic) through the one connection helper, then reads the result back.
BOOTSTRAP_JS = r'''
import { readFileSync } from "node:fs";
import { connectClient } from "./scripts/pg-connect.mjs";
const c = connectClient(process.env.PILOT_DATABASE_URL);
c.on("notice", (m) => console.log("NOTICE: " + m.message));
await c.connect();
try {
  await c.query(readFileSync("scripts/bootstrap-s.sql", "utf8"));
  const r = await c.query(`select u.email, u.admitted_at is not null as admitted, u.admitted_by = u.id as self_admitted,
      (select count(*)::int from org_admins a where a.user_id = u.id and a.effective_to is null) as open_admin_rows,
      (select count(*)::int from projects where name = 'CyberOS — SDD (first project)') as first_project
    from users u where u.email = 'thai-anh.trinh@cyberskill.world'`);
  console.log("READ-BACK: " + JSON.stringify(r.rows));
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
    forbidden = {'DATABASE_URL', 'PRODUCTION_DATABASE_URL', 'STAGING_DATABASE_URL', KEY,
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
    require(sorted(p.name for p in migrations.glob('*.sql') if p.name > '0088_zz') == list(FILES),
            'pending local migration filenames changed')
    for name, expected in FILES.items():
        require(digest(migrations / name) == expected, 'migration hash changed: ' + name)
    for rel, expected in PINNED.items():
        require(digest(app / rel) == expected, 'pinned file hash changed: ' + rel)
    ca = app / 'supabase/prod-ca-2021.crt'
    # Select only this key; never source the env file or parse another URL's value.
    entries = []
    require((app / '.env.local').is_file(), 'app/.env.local is missing')
    with (app / '.env.local').open() as f:
        for line in f:
            key, sep, _ = line.partition('=')
            if sep and key.strip() == KEY:
                value = line.split('=', 1)[1].strip()
                if len(value) > 1 and value[0] in ('"', "'") and value[-1] == value[0]:
                    value = value[1:-1]
                entries.append(value)
    require(len(entries) == 1, 'expected exactly one ' + KEY + ' line')
    raw = entries[0]
    try:
        u = urlsplit(raw)
        valid = (u.scheme in ('postgres', 'postgresql') and
                 unquote(u.username or '') == 'postgres.' + PILOT_REF and
                 u.hostname in HOSTS and u.port == 5432 and u.path == '/postgres' and
                 '?' not in raw and '#' not in raw and bool(u.password) and
                 not any(c.isspace() for c in raw))
    except ValueError:
        valid = False
    require(valid, 'pilot URL is not the exact allowed session pooler of branch ' + PILOT_REF)
    password = unquote(u.password)
    require(not any(c in password for c in '\r\n\x00'), 'invalid password encoding')
    env = {k: ambient[k] for k in ('PATH', 'HOME', 'TMPDIR', 'LANG', 'LC_ALL') if k in ambient}
    env.update(PGPASSWORD=password, PGSSLMODE='verify-full', PGSSLROOTCERT=str(ca))
    cli_url = ('postgresql://' + quote('postgres.' + PILOT_REF, safe='') + '@' + u.hostname +
               ':5432/postgres?' + urlencode({'sslmode': 'verify-full', 'sslrootcert': str(ca)}))
    return {'root': root, 'app': app, 'ca': ca, 'env': env, 'url': raw, 'host': u.hostname,
            'password': password, 'cli_url': cli_url}


def run(ctx, args, *, env=None):
    process = subprocess.Popen(args, cwd=ctx['app'], env=env or ctx['env'],
                               text=True, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
    for line in process.stdout:
        for secret in (ctx['url'], ctx['password'], quote(ctx['password'], safe='')):
            line = line.replace(secret, '[REDACTED]')
        print(line, end='', flush=True)
    code = process.wait()
    require(code == 0, 'child command failed with exit ' + str(code))


def cli(ctx, *args, capture=False):
    args = ['npx', '--offline', '--yes', 'supabase@2.119.0', *args, '--db-url', ctx['cli_url']]
    if not capture:
        return run(ctx, args)
    out = subprocess.run(args, cwd=ctx['app'], env=ctx['env'], text=True,
                         stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
    text = out.stdout
    for secret in (ctx['url'], ctx['password'], quote(ctx['password'], safe='')):
        text = text.replace(secret, '[REDACTED]')
    print(text, end='', flush=True)
    require(out.returncode == 0, 'child command failed with exit ' + str(out.returncode))
    return text


def exact_dry_run(ctx):
    out = cli(ctx, 'db', 'push', '--dry-run', '--skip-vault', capture=True)
    names = re.findall(r'\b\d{4}_[A-Za-z0-9_]+\.sql\b', out)
    require(names == list(FILES), 'dry run did not list exactly the reviewed files')
    print(f'EXACT DRY RUN: {len(FILES)}/{len(FILES)} reviewed files', flush=True)


def main():
    require(len(sys.argv) == 2 and sys.argv[1] in MODES, 'mode must be one of ' + ', '.join(sorted(MODES)))
    mode = sys.argv[1]
    ctx = validate()
    print('GUARD PASSED: HEAD ' + EXPECTED_HEAD + '; app clean; pilot ' + PILOT_REF + ' via ' + ctx['host'], flush=True)
    print('TLS verify-full; pinned CA ' + PINNED['supabase/prod-ca-2021.crt'], flush=True)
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
    else:
        env = {k: v for k, v in ctx['env'].items() if not k.startswith('PG')}
        env.update(PILOT_DATABASE_URL=ctx['url'], SUPABASE_CA_FILE=str(ctx['ca']))
        if mode == 'readonly':
            run(ctx, ['node', 'scripts/readonly-checks.mjs', KEY], env=env)
        else:
            run(ctx, ['node', '--input-type=module', '-e', BOOTSTRAP_JS], env=env)


if __name__ == '__main__':
    try:
        main()
    except Refusal as e:
        print('REFUSED: ' + str(e), file=sys.stderr)
        sys.exit(3)
