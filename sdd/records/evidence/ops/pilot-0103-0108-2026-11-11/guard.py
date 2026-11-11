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
EXPECTED_HEAD = '16f417b03d4463692c1897f5d6927ae75b827729'
EXPECTED_TREE = 'bb8a8574c346421fa83d35aec31a589c4ebdf2d7'
EXPECTED_BRANCH = 'impl/first-wave'
PILOT_REF = 'fyqovubdjxlukxogjwoj'
KEY = 'PILOT_DATABASE_URL'
# Session pooler of ap-southeast-1; Supabase serves it from either cluster name. Anything else is refused.
HOSTS = {'aws-0-ap-southeast-1.pooler.supabase.com', 'aws-1-ap-southeast-1.pooler.supabase.com'}
FILES = {
    '0103_generated_scope_approver.sql': '4f1cbfbded19211903550e28375dc769bc918555b803c64dcca649d5239df71d',
    '0104_contract_approver.sql': 'd4e988697a194b4006338dce6d6e773ade4d1b1aba54fab0884cff284d0994a0',
    '0105_pause_reaches_requests.sql': '2aaacb2373bd7258295dfba2a650f6cabb71a2da4f002ceccad70fef57d61ab1',
    '0106_discard_proposal.sql': '387cfafe06f7a4b4776a2027f7a0af23433349b7b25b0affcbef5da8958ade8d',
    '0107_proof_on_delivery_page.sql': '5cb11f6596dc09f6f566bb7a531c966540b1eb05b4cc8d18d681a778ded4a6a3',
    '0108_attestation_listing.sql': '48151b813967f97f6f8c347982f353631d6cfb717762ba62bb6ef88f4e88bef8',
}
PINNED = {  # path under app/ -> SHA-256
    'supabase/prod-ca-2021.crt': '700723581420dd1ac98fd7e9ac529f0ef210eadcaf87fc868a3ad7d114c2f3b7',
    'supabase/config.toml': '5812a40a9e5bcc025a51eca101ad8a6ccd025d28aeb6cb6b55dc6357d14702ca',
    'scripts/bootstrap-s.sql': 'a3a087af1e79fdc6774224e5404152c85de482de684e1073b39fc31be6b7a8fe',
    'scripts/readonly-checks.mjs': '1f7589dd30f48b6487f2dc00d1c2a2b57c90129bac509cc66c88dc3ec67a3a56',
    'scripts/pg-connect.mjs': '48f9855f00a782725738aad926d81e5f65a521c5c1fd0db6d27bc7585512ecf2',
}
MODES = {'validate', 'list', 'dry-run', 'push', 'readonly', 'state01-count'}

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
    require(sorted(p.name for p in migrations.glob('*.sql') if p.name > '0102_zz') == list(FILES),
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
        elif mode == 'state01-count':   # plan §14: counts only, in one read-only transaction (state01-count.mjs beside this file)
            run(ctx, ['node', str(Path(__file__).with_name('state01-count.mjs')), KEY], env=env)
        else:
            run(ctx, ['node', '--input-type=module', '-e', BOOTSTRAP_JS], env=env)


if __name__ == '__main__':
    try:
        main()
    except Refusal as e:
        print('REFUSED: ' + str(e), file=sys.stderr)
        sys.exit(3)
