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
# the head of impl/sdd-mod-01 (SDD-MOD-01) after the remote test fixes; app/supabase is unchanged since 3fc1a2346, which pushed 0143-0145
EXPECTED_HEAD = '8587c5c2064eecbec304e19c7558ae6b888dde33'
EXPECTED_TREE = '028fea198c77572808eed52756cda0e5e12cfa98'
EXPECTED_BRANCH = 'impl/mod01-staging-0143-0145-rerun-2026-12-03'   # a worktree branch at that commit, no commit of its own while the guard runs
STAGING_REF = 'aizqfuyuyghzzwgyiffm'
HOST = 'aws-0-ap-southeast-1.pooler.supabase.com'
# the reviewed migrations and their SHA-256, in order (two lists, so the secret scan reads no file name as a key)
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
BEFORE = 142   # staging holds 0001 to 0142 before the push
AFTER = 145    # and 0001 to 0145 after it
# The worktree has no env file of its own: the one STAGING_DATABASE_URL line is read from the main checkout's, never sourced.
ENV_FILE = Path('/Users/stephencheng/Projects/CyberSkill/cyberos/app/.env.local')
CA_SHA = '700723581420dd1ac98fd7e9ac529f0ef210eadcaf87fc868a3ad7d114c2f3b7'
CONFIG_SHA = '5812a40a9e5bcc025a51eca101ad8a6ccd025d28aeb6cb6b55dc6357d14702ca'
# The Supabase CLI 2.119.0 is not in this machine's npx cache (npx --offline refuses), so the installed binary of that exact
# version is called by its resolved path and pinned by hash: no download while the guard runs.
CLI = Path('/opt/homebrew/Cellar/supabase/2.119.0/bin/supabase')
CLI_SHA = '460ed2c417614cc9dfb21f11049b887316349cbc46159bc0469b24ed50613f62'
MODES = {'validate', 'list', 'dry-run', 'push', 'suite', 'readonly', 'module-check'}
# the core writers 0144 declares, each with its kind (module_core_writers)
CORE_WRITERS = [['end_admission', 'function'], ['hand_over_org_admin', 'function'],
                ['restore', 'owner session'], ['upgrade', 'owner session']]
# the module defaults 0143 decides by absence (module_status): no history row, sdd on, evolve off
DEFAULTS = {'sdd': 'on', 'evolve': 'off'}
# functions anon or authenticated may execute after 0144 (app/tests/privilege-catalog.ts): is_member_here (0047) and
# module_readable (0144, authenticated only). scripts/readonly-checks.mjs at the pinned commit still allows only is_member_here,
# so its run after the push reports module_readable as FAIL; this check holds the exact set instead.
CLIENT_FUNCTIONS = ['is_member_here', 'module_readable']
# module-check: read only, in one READ ONLY transaction. Before the push (staging at 0142, no module_record_kinds): each record
# kind 0144 will guard exists, is owned by the role the migrations run as, and that role has no member among the roles PostgREST
# sets. After the push (0145): the module states and their history, the core writers with kinds, the record kinds equal to 0144's
# list, the guard trigger and the read policy on every one and on no other table, the owners and memberships again, the client
# functions, the event stream.
MODULE_CHECK = r'''
const { pathToFileURL } = await import('node:url');
const { connectClient } = await import(pathToFileURL(process.cwd() + '/scripts/pg-connect.mjs').href);
const kinds = JSON.parse(process.env.MODULE_KINDS);
const writers = JSON.parse(process.env.CORE_WRITERS);
const defaults = JSON.parse(process.env.MODULE_DEFAULTS);
const clientFns = JSON.parse(process.env.CLIENT_FUNCTIONS);
const before = Number(process.env.EXPECT_BEFORE), after = Number(process.env.EXPECT_AFTER);
const c = connectClient(process.env.STAGING_DATABASE_URL);
const problems = [];
const check = (ok, what) => { console.log((ok ? '  ok   ' : '  FAIL ') + what); if (!ok) problems.push(what); };
const q = async (sql, params) => (await c.query(sql, params)).rows;
await c.connect();
try {
  await c.query('begin transaction read only');
  await c.query("set local statement_timeout = '30s'");
  console.log('read only: ' + (await q('show transaction_read_only'))[0].transaction_read_only + '; at ' + (await q('select now()::text as t'))[0].t);
  const [mig] = await q('select count(*)::int n, max(version) latest from supabase_migrations.schema_migrations');
  const [{ me }] = await q('select session_user::text as me');
  const declared = (await q("select to_regclass('public.module_record_kinds') is not null as d"))[0].d;
  const phase = mig.n === after && mig.latest === String(after).padStart(4, '0') && declared ? 'after'
              : mig.n === before && mig.latest === String(before).padStart(4, '0') && !declared ? 'before' : 'neither';
  console.log(`migrations applied: ${mig.n}, latest ${mig.latest}; module_record_kinds ${declared ? 'present' : 'absent'}; phase ${phase}; session role ${me}`);
  check(phase !== 'neither', `staging is at ${before} without the module tables, or at ${after} with them`);

  console.log(`\nrecord kinds of 0144 (${kinds.length}): table, owner, PostgREST roles not members of the owner`);
  const tabs = await q(`select c.relname, pg_get_userbyid(c.relowner) as owner,
                               pg_has_role('service_role', c.relowner, 'MEMBER') as service_role,
                               pg_has_role('authenticated', c.relowner, 'MEMBER') as authenticated,
                               pg_has_role('anon', c.relowner, 'MEMBER') as anon
                        from pg_class c join pg_namespace n on n.oid = c.relnamespace
                        where n.nspname = 'public' and c.relkind = 'r' and c.relname = any($1)`, [kinds]);
  const byName = new Map(tabs.map((t) => [t.relname, t]));
  check(tabs.length === kinds.length, `every declared record kind is a public table (${tabs.length}/${kinds.length})` +
        (tabs.length === kinds.length ? '' : ': missing ' + kinds.filter((k) => !byName.has(k)).join(', ')));
  const owners = [...new Set(tabs.map((t) => t.owner))];
  check(owners.length === 1 && owners[0] === me, `every guarded table is owned by the role the migrations run as (${me}); owners: ${owners.join(', ')}`);
  for (const role of ['service_role', 'authenticated', 'anon']) {
    const bad = tabs.filter((t) => t[role]).map((t) => t.relname);
    check(bad.length === 0, `${role} is not a member of any guarded table's owner role` + (bad.length ? ': member for ' + bad.join(', ') : ''));
  }
  const [{ sr }] = await q("select pg_has_role('service_role', $1::name, 'MEMBER') as sr", [me]);
  check(!sr, `service_role is not a member of ${me}`);

  if (phase === 'after') {
    console.log('\nmodule switch (0143)');
    const [{ n: hist }] = await q('select count(*)::int n from module_switches');
    check(hist === 0, `module_switches holds no row (${hist})`);
    for (const [m, want] of Object.entries(defaults)) {
      const [s] = await q('select state, since from module_status($1)', [m]);
      const [{ st }] = await q('select module_state($1) as st', [m]);
      check(s.state === want && st === want && s.since === null, `module_state('${m}') = ${st}, module_status ${s.state} since ${s.since}; expected ${want} by default`);
    }

    console.log('\ncore writers (0144)');
    const w = (await q('select name, kind from module_core_writers order by name')).map((r) => [r.name, r.kind]);
    for (const r of w) console.log(`       ${r[0]}: ${r[1]}`);
    check(JSON.stringify(w) === JSON.stringify(writers), `module_core_writers is exactly the four declared writers with their kinds (${w.length} rows)`);

    console.log('\nrecord kinds, guard triggers and read policies (0144)');
    const rk = await q('select record_kind, module from module_record_kinds order by record_kind');
    check(JSON.stringify(rk.map((r) => r.record_kind)) === JSON.stringify([...kinds].sort()) && rk.every((r) => r.module === 'sdd'),
          `module_record_kinds equals 0144's ${kinds.length} sdd kinds (${rk.length} rows)`);
    // tgtype 62 = BEFORE (2) | INSERT (4) | DELETE (8) | UPDATE (16) | TRUNCATE (32), no ROW bit: once per statement
    const trg = await q(`select c.relname, t.tgname, t.tgtype::int as tgtype, t.tgenabled, p.proname
                         from pg_trigger t join pg_class c on c.oid = t.tgrelid join pg_namespace n on n.oid = c.relnamespace
                         join pg_proc p on p.oid = t.tgfoid
                         where n.nspname = 'public' and not t.tgisinternal and p.proname = 'module_record_guard'`);
    const good = trg.filter((t) => kinds.includes(t.relname) && t.tgname === t.relname + '_module_guard' && t.tgtype === 62 && t.tgenabled === 'O');
    const onKinds = new Set(good.map((t) => t.relname));
    check(onKinds.size === kinds.length, `the guard trigger (before insert, update, delete, truncate, per statement, enabled) is on every record kind (${onKinds.size}/${kinds.length})` +
          (onKinds.size === kinds.length ? '' : ': missing ' + kinds.filter((k) => !onKinds.has(k)).join(', ')));
    const stray = trg.filter((t) => !kinds.includes(t.relname)).map((t) => t.relname);
    check(stray.length === 0 && trg.length === kinds.length, `module_record_guard fires on no other table and once per kind (${trg.length} triggers)` + (stray.length ? ': also on ' + stray.join(', ') : ''));
    const pol = await q(`select tablename from pg_policies where schemaname = 'public' and policyname = tablename || '_module_readable'
                           and permissive = 'RESTRICTIVE' and cmd = 'SELECT' and roles = '{authenticated}'`);
    const polSet = new Set(pol.map((p) => p.tablename));
    check(kinds.every((k) => polSet.has(k)) && pol.length === kinds.length, `the restrictive read policy for authenticated is on every record kind (${pol.length}/${kinds.length})`);

    console.log('\nclient functions');
    const fns = await q(`select p.proname as name, has_function_privilege('anon', p.oid, 'execute') as anon,
                                has_function_privilege('authenticated', p.oid, 'execute') as authenticated
                         from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public'
                           and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))
                         order by 1`);
    for (const f of fns) console.log(`       ${f.name} anon=${f.anon} authenticated=${f.authenticated}`);
    check(JSON.stringify(fns.map((f) => f.name)) === JSON.stringify(clientFns) && fns.every((f) => !f.anon && f.authenticated),
          `anon executes nothing; authenticated executes exactly ${clientFns.join(', ')}`);

    console.log('\nevent stream (0145)');
    const [{ n: ev }] = await q('select count(*)::int n from module_events');
    console.log(`       module_events rows: ${ev}`);
    const [{ rls }] = await q("select relrowsecurity as rls from pg_class where oid = 'public.module_events'::regclass");
    check(rls, 'module_events has row-level security on');
    for (const role of ['anon', 'authenticated', 'service_role']) {
      const [{ any }] = await q(`select has_table_privilege($1, 'public.module_events', 'select') or has_table_privilege($1, 'public.module_events', 'insert') as any`, [role]);
      check(!any, `${role} holds no select or insert on module_events`);
    }
  }
  await c.query('rollback');
} finally { await c.end(); }
console.log(problems.length ? `\nRESULT: ${problems.length} problem(s), nothing written\n  ` + problems.join('\n  ') : '\nRESULT: module checks as expected, nothing written');
process.exit(problems.length ? 1 : 0);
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


def record_kinds(path):
    """The record kinds 0144 inserts into module_record_kinds, read from the pinned file."""
    block = path.read_text().split('insert into module_record_kinds (record_kind, module) values', 1)[1].split(';', 1)[0]
    pairs = re.findall(r"\('([a-z_]+)', '([a-z]+)'\)", block)
    require(len(pairs) == 64 and all(m == 'sdd' for _, m in pairs), 'record kinds of 0144 are not the 64 sdd kinds')
    return [k for k, _ in pairs]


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
            local[BEFORE:] == list(FILES), 'local migrations are not exactly 0001 to 0145')
    for name, expected in FILES.items():
        require(digest(migrations / name) == expected, 'migration hash changed: ' + name)
    kinds = record_kinds(migrations / '0144_module_record_guards.sql')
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
            'password': password, 'cli_url': cli_url, 'kinds': kinds}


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
    return run(ctx, [str(CLI), *args, '--db-url', ctx['cli_url']])


def at_0142(ctx):
    out = cli(ctx, 'migration', 'list')
    cells = [[x.strip(' `') for x in line.split('|')] for line in out.splitlines() if line.count('|') == 2]
    rows = [(a, b) for a, b, _ in cells if a.isdigit() or b.isdigit()]
    want = [(f'{i:04d}', f'{i:04d}') for i in range(1, BEFORE + 1)] + [(n[:4], '') for n in FILES]
    require(rows == want, 'staging is not at 0142 with only 0143, 0144 and 0145 pending')
    print('AT 0142: 0001 to 0142 local = remote, only 0143, 0144, 0145 pending', flush=True)


def at_0145(ctx):
    # the suite re-run pushes nothing: staging must already hold 0001 to 0145, each local = remote, none pending
    out = cli(ctx, 'migration', 'list')
    cells = [[x.strip(' `') for x in line.split('|')] for line in out.splitlines() if line.count('|') == 2]
    rows = [(a, b) for a, b, _ in cells if a.isdigit() or b.isdigit()]
    want = [(f'{i:04d}', f'{i:04d}') for i in range(1, AFTER + 1)]
    require(rows == want, 'staging is not at 0145 with nothing pending')
    print('AT 0145: 0001 to 0145 local = remote, nothing pending', flush=True)


def exact_dry_run(ctx):
    out = cli(ctx, 'db', 'push', '--dry-run', '--skip-vault')
    names = re.findall(r'\b\d{4}_[A-Za-z0-9_]+\.sql\b', out)
    require(names == list(FILES), 'dry run did not list exactly the reviewed files')
    print(f'EXACT DRY RUN: {len(FILES)}/{len(FILES)} reviewed files', flush=True)


def module_check(ctx, env):
    env = {**env, 'MODULE_KINDS': json.dumps(ctx['kinds']), 'CORE_WRITERS': json.dumps(CORE_WRITERS),
           'MODULE_DEFAULTS': json.dumps(DEFAULTS), 'CLIENT_FUNCTIONS': json.dumps(CLIENT_FUNCTIONS),
           'EXPECT_BEFORE': str(BEFORE), 'EXPECT_AFTER': str(AFTER)}
    run(ctx, ['node', '--input-type=module', '-e', MODULE_CHECK], env=env)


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
    elif mode in ('dry-run', 'push'):
        at_0142(ctx)
        exact_dry_run(ctx)
        if mode == 'push':
            module_check(ctx, env)   # before: owners and memberships of the tables 0144 will guard, read only
            validate()  # check again immediately before mutation
            cli(ctx, 'db', 'push', '--yes', '--skip-vault')
            module_check(ctx, env)   # after: states, core writers, triggers, owners, memberships, read only
    elif mode == 'module-check':
        module_check(ctx, env)
    elif mode in ('suite', 'readonly'):
        if mode == 'suite':
            at_0145(ctx)   # read only, before anything is written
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
