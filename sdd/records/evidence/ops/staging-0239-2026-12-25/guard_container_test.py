#!/usr/bin/env python3
"""Run guard.py against a local container, each stop included. No hosted database, no env file of a person, no network.

Run: python3 -B guard_container_test.py <app folder that has node_modules> <empty work folder>   (exit 0 = pass)

It starts its own Supabase PostgreSQL 17 container and removes it at the end. It makes a clone of this repository in the work
folder, at EXPECTED_HEAD, and puts guard.py there as command.txt does. Four things differ from a real run:
- target() gives the address of the container. The real target() runs in the S12 and S13 cases, with an env file of this test.
- origin/main of the clone is set by the test, so that the cases can move it.
- rls_auto_enable in the container is a stand-in, so its two pinned hashes are those of the container.
- the suite step runs a few test files. The full suite needs staging.
The rest is the code of guard.py as it is: the CLI, the push, the reads.
"""
from pathlib import Path
import contextlib
import importlib.util
import io
import json
import os
import re
import secrets
import signal
import subprocess
import sys
import time

HERE = Path(__file__).resolve().parent
MODULES, WORK = Path(sys.argv[1]).resolve() / 'node_modules', Path(sys.argv[2]).resolve()
IMAGE = 'public.ecr.aws/supabase/postgres:17.12.0.006'
NAME, PORT, PASSWORD = 'cyberos-staging-guard-test', 61477, 'pw-' + secrets.token_hex(8)
# The list of the image without pg_cron and pg_net. Their background workers hold a session in the database that the test copies.
# When the test ended that session, the pg_net worker crashed and the server restarted in the middle of a case.
PRELOAD = 'pg_stat_statements, pgaudit, plpgsql, plpgsql_check, pgsodium, auto_explain, pg_tle, plan_filter, supabase_vault'
CLONE = WORK / 'clone'
REL = HERE.relative_to(HERE.parents[4])
FAILS, SEEN = [], {}


def sh(*args, cwd=None, data=None, env=None):
    r = subprocess.run([str(a) for a in args], cwd=cwd, input=data, text=True, capture_output=True, env=env)
    if r.returncode:
        raise SystemExit(f'{args[0]} {args[1] if len(args) > 1 else ""} failed: {(r.stderr or r.stdout)[-1500:]}')
    return r.stdout.strip()


def git(*args):
    return sh('git', '-C', CLONE, *args)


def sql(db, text, role='postgres'):
    return sh('docker', 'exec', '-i', NAME, 'psql', '-q', '-At', '-v', 'ON_ERROR_STOP=1', '-U', role, '-d', db, data=text)


def copy(db, template):
    # a database with a session cannot be a template: end its sessions
    sql('template1', f"select pg_terminate_backend(pid) from pg_stat_activity where datname = '{template}'", 'supabase_admin')
    time.sleep(0.5)
    sql('template1', f"create database {db} template {template} owner postgres; alter database {db} set cyberos.throwaway = 'on';", 'supabase_admin')
    return db


def load():
    """guard.py of the clone, as a new module."""
    spec = importlib.util.spec_from_file_location('guard', CLONE / REL / 'guard.py')
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    m.ENV_FILE = Path('/nonexistent/container-test/.env.local')   # never the file of a person
    return m


def local_target(guard, db):
    url = f'postgresql://postgres@127.0.0.1:{PORT}/{db}'
    env = {k: os.environ[k] for k in ('PATH', 'HOME', 'TMPDIR', 'LANG', 'LC_ALL') if k in os.environ}
    env.update(PGPASSWORD=PASSWORD, SUPABASE_TELEMETRY_DISABLED='1', DO_NOT_TRACK='1', SUPABASE_NO_UPDATE_NOTIFIER='1',
               THROWAWAY_DATABASE=f'127.0.0.1:{PORT}')
    return lambda ca, ambient: {'env': env, 'node_url': url, 'cli_url': url, 'password': PASSWORD, 'secrets': guard.secret_pattern({PASSWORD})}


def run(mode, db=None, **patch):
    """guard.py <mode> with target() on the container. Returns (stop code or None, output, the staging line of a stop)."""
    guard = load()
    guard.RLS_AUTO_ENABLE_DEF_SHA, guard.RLS_AUTO_ENABLE_BLOCK_SHA = RLS
    if db:
        guard.target = local_target(guard, db)
    for k, v in patch.items():
        setattr(guard, k, v(guard) if callable(v) else v)
    sys.argv, out, code, line = ['guard.py', mode], io.StringIO(), None, None
    with contextlib.redirect_stdout(out):
        try:
            guard.main()
        except guard.Refusal as e:
            print('STOP ' + str(e))
            code, line = str(e)[:3], guard.STATUS['now']
    text = out.getvalue()
    if PASSWORD in text:
        FAILS.append('the output holds the password')
    return code, text, line


def case(what, result, code, *texts, line=None):
    got, text, staging = result
    ok = got == code and all(t in text for t in texts) and (line is None or line in (staging or ''))
    print(('ok   ' if ok else 'FAIL ') + (code or 'pass') + '  ' + what)
    stops = [x for x in text.split('\n') if x.startswith('STOP ')]
    if stops:
        print('       ' + stops[-1][:330])
    if code:
        SEEN[code] = SEEN.get(code, 0) + 1
    if not ok:
        FAILS.append(what)
        print('       got ' + str(got) + ' / ' + str(staging) + '\n' + '\n'.join('       | ' + x[:300] for x in text.split('\n')[-25:]))


def committed(change, message):
    """A commit on the run branch of the clone with one change; returns its patches. back() removes it."""
    change()
    git('add', '-A', 'app')
    git('-c', 'commit.gpgsign=false', 'commit', '-q', '-m', message)
    head = git('rev-parse', 'HEAD')
    git('update-ref', 'refs/remotes/origin/main', head)
    return {'EXPECTED_HEAD': head, 'EXPECTED_TREE': git('rev-parse', head + ':app')}


def back():
    git('switch', '-q', '-C', G.EXPECTED_BRANCH, G.EXPECTED_HEAD)
    git('update-ref', 'refs/remotes/origin/main', G.EXPECTED_HEAD)


def start():
    sh('git', 'clone', '-q', '--shared', '--no-checkout', HERE.parents[4], CLONE)
    spec = importlib.util.spec_from_file_location('g0', HERE / 'guard.py')
    g = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(g)
    git('switch', '-q', '-C', g.EXPECTED_BRANCH, g.EXPECTED_HEAD)
    git('config', 'user.name', 'container test')
    git('config', 'user.email', 'test@example.org')
    (CLONE / '.git/info/exclude').write_text('app/node_modules\n')
    (CLONE / 'app/node_modules').symlink_to(MODULES)
    (CLONE / REL).mkdir(parents=True, exist_ok=True)
    (CLONE / REL / 'guard.py').write_bytes((HERE / 'guard.py').read_bytes())
    print('guard.py sha256 ' + g.digest(CLONE / REL / 'guard.py'))
    git('update-ref', 'refs/remotes/origin/main', g.EXPECTED_HEAD)
    sh('docker', 'run', '-d', '--name', NAME, '--tmpfs', '/var/lib/postgresql/data:rw,size=3000m', '-e', 'POSTGRES_PASSWORD=' + PASSWORD,
       '-p', f'127.0.0.1:{PORT}:5432', IMAGE, 'postgres', '-D', '/etc/postgresql', '-c', 'shared_preload_libraries=' + PRELOAD)
    for _ in range(60):
        time.sleep(1)
        if subprocess.run(['docker', 'exec', NAME, 'pg_isready', '-U', 'postgres', '-h', '127.0.0.1'], capture_output=True).returncode == 0:
            break
    time.sleep(4)
    # what staging has and the image has not: the auth columns, rls_auto_enable with ensure_rls, no default sequence grant
    sql('postgres', '''
      alter table auth.users add column if not exists email_confirmed_at timestamptz, add column if not exists is_anonymous boolean not null default false;
      create table if not exists auth.identities (id uuid primary key default gen_random_uuid(), provider_id text not null, user_id uuid not null references auth.users(id) on delete cascade, identity_data jsonb not null, provider text not null);
      grant all on all tables in schema auth to postgres;
      alter default privileges for role postgres in schema public revoke all on sequences from anon, authenticated, service_role;''', 'supabase_admin')
    sql('postgres', '''
      create function public.rls_auto_enable() returns event_trigger language plpgsql security definer set search_path = pg_catalog as $$
      declare cmd record; begin
        for cmd in select * from pg_event_trigger_ddl_commands() where command_tag in ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO') and object_type in ('table', 'partitioned table') loop
          if cmd.schema_name = 'public' then execute format('alter table if exists %s enable row level security', cmd.object_identity); end if;
        end loop; end $$;
      revoke all on function public.rls_auto_enable() from public, anon, authenticated; grant execute on function public.rls_auto_enable() to service_role;
      create event trigger ensure_rls on ddl_command_end when tag in ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO') execute function public.rls_auto_enable();''')
    # 0001 to 0173 with the CLI, then the rows of the last read of staging: 428 GOD record entries and org_policy
    old = WORK / 'old/supabase'
    old.mkdir(parents=True)
    names = sh('git', '-C', CLONE, 'ls-tree', '--name-only', g.SNAPSHOT_BEFORE_COMMIT + ':app/supabase/migrations').split()
    (old / 'migrations').mkdir()
    for n in names:
        (old / 'migrations' / n).write_text(subprocess.check_output(['git', '-C', str(CLONE), 'show', f'{g.SNAPSHOT_BEFORE_COMMIT}:app/supabase/migrations/{n}'], text=True))
    (old / 'config.toml').write_bytes((CLONE / 'app/supabase/config.toml').read_bytes())
    sh(g.CLI, 'db', 'push', '--yes', '--skip-vault', *g.CLI_FLAGS, '--db-url', f'postgresql://postgres@127.0.0.1:{PORT}/postgres', cwd=WORK / 'old',
       env={'PATH': os.environ['PATH'], 'HOME': os.environ['HOME'], 'PGPASSWORD': PASSWORD, 'SUPABASE_TELEMETRY_DISABLED': '1', 'DO_NOT_TRACK': '1'})
    sql('postgres', f'''insert into org_policy (id) values (1) on conflict do nothing;
      do $$ begin for i in 1..{g.GOD_RECORD_BEFORE} loop
        perform append_god_entry('grant', jsonb_build_object('operation', 'grant', 'holder_id', gen_random_uuid()::text, 'holder_kind', 'person', 'approver_id', gen_random_uuid()::text));
      end loop; end $$;''')
    copy('before', 'postgres')
    return g


try:
    G = start()
    RLS = (G.RLS_AUTO_ENABLE_DEF_SHA, G.RLS_AUTO_ENABLE_BLOCK_SHA)
    # the hashes of the stand-in, from the read itself: the first read must refuse the stand-in with the real pins
    r = run('dry-run', 'before')
    case('another rls_auto_enable than the pinned one', r, 'S15', 'rls_auto_enable sha256 of pg_get_functiondef')
    RLS = (re.search(r'sha256 of pg_get_functiondef ([0-9a-f]{64})', r[1]).group(1), re.search(r'"block_sha256":"([0-9a-f]{64})"', r[1]).group(1))

    print('\n# The run as command.txt has it')
    db = copy('good', 'before')
    case('list', run('list', db), None, '0173')
    case('dry-run', run('dry-run', db), None, 'RESULT: the state is "before"', 'EXACT DRY RUN: 66/66 pinned files')
    t = time.time()
    case('push', run('push', db), None, 'RESULT: the state is "fresh"', 'PUSHED: staging holds 0001 to 0239', 'the chain is whole')
    print(f'       push mode with its reads: {time.time() - t:.0f} s')
    copy('after', db)
    case('postcheck before a test', run('postcheck', db), None, 'RESULT: the state is "fresh"')
    case('readonly', run('readonly', db), None, 'RESULT: privileges and RLS as expected', 'RESULT: service_role cannot get a forbidden privilege')
    few = ['tests/entitlement_verify.test.ts', 'tests/service_role_grants.test.ts', 'tests/tls.test.ts']
    suite = {'SUITE': [*G.SUITE, *few], 'test_files': lambda g: lambda app: few}
    if os.environ.get('GUARD_TEST_ONLY_FAST') != '1':
        case('suite (few files): the harness installs its entitlement', run('suite', db, **{**suite, 'SUITE': [*G.SUITE, *few[:2]], 'test_files': lambda g: lambda app: few[:2]}), None, 'SUITE: 2 files', 'RESULT: the state is "tested"')
        case('postcheck after a test', run('postcheck', db), None, 'RESULT: the state is "tested"')
    case('push again after the push', run('push', db), 'S14', 'not expected: 0174', line='started no write')

    print('\n# Stops before the connection')
    env = {k: v for k, v in os.environ.items() if not k.startswith('PG')}
    p = subprocess.run([sys.executable, '-B', str(CLONE / REL / 'guard.py'), 'godchange'], env=env, capture_output=True, text=True)
    case('a mode that does not exist (as a program: exit 3)', (p.stdout[5:8] if p.returncode == 3 else None, p.stdout, p.stdout), 'S01', line='started no write')
    p = subprocess.run([sys.executable, '-B', str(CLONE / REL / 'guard.py'), 'validate'], env={**env, 'PGPASSWORD': 'not-shown'}, capture_output=True, text=True)
    case('a database variable in the shell (as a program: exit 3)', (p.stdout[5:8] if p.returncode == 3 and 'not-shown' not in p.stdout + p.stderr else None, p.stdout, p.stdout), 'S02', 'PGPASSWORD')
    git('update-ref', 'refs/remotes/origin/main', G.EXPECTED_HEAD + '~1')
    p = subprocess.run([sys.executable, '-B', str(CLONE / REL / 'guard.py'), 'push'], env=env, capture_output=True, text=True)
    case('the commit is not on origin/main (as a program: exit 3)', (p.stdout[5:8] if p.returncode == 3 else None, p.stdout, p.stdout), 'S03', line='started no write')
    git('update-ref', '-d', 'refs/remotes/origin/main')
    case('origin/main was never fetched', run('push', 'before'), 'S03')
    back()
    M = CLONE / 'app/supabase/migrations'
    last = sorted(G.FILES)[-1]
    def main_only(change):   # origin/main is one commit further than the pinned commit
        committed(change, 'main moves')
        git('switch', '-q', '-C', G.EXPECTED_BRANCH, G.EXPECTED_HEAD)
    main_only(lambda: (M / '0239_improvement_notes.sql').write_text('select 1;\n'))
    case('origin/main has 0239 twice', run('push', 'before'), 'S04', 'two migrations with the number 0239')
    back()
    main_only(lambda: (M / '0241_later.sql').write_text('select 1;\n'))
    case('origin/main has a gap after 0239', run('push', 'before'), 'S04', 'a gap in the migration numbers: 0240')
    back()
    main_only(lambda: (M / '0240_later.sql').write_text('select 1;\n'))
    case('origin/main has one more migration, 0240: no stop', run('dry-run', 'before'), None, 'EXACT DRY RUN: 66/66')
    back()
    main_only(lambda: (M / last).write_text((M / last).read_text() + '-- later\n'))
    case('origin/main changed a pinned file', run('push', 'before'), 'S05', last)
    back()
    main_only(lambda: (M / last).rename(M / '0239_other.sql'))
    case('origin/main has another file with the number 0239', run('push', 'before'), 'S05', '0239_other.sql', last)
    back()
    git('switch', '-q', '-C', 'other-branch')
    case('another branch', run('push', 'before'), 'S06', 'the branch is not')
    git('switch', '-q', '-C', G.EXPECTED_BRANCH, G.EXPECTED_HEAD + '~1')
    case('another commit in the worktree', run('push', 'before'), 'S06', 'not at commit')
    back()
    case('another app tree', run('push', 'before', EXPECTED_TREE='0' * 40), 'S06', 'tree of app/')
    (CLONE / 'app/new.txt').write_text('x')
    case('an uncommitted file in app/', run('push', 'before'), 'S06', 'uncommitted')
    (CLONE / 'app/new.txt').unlink()
    for env_name in ('app/.env.local', 'app/supabase/.env'):
        (CLONE / env_name).write_text('')
        case('the run worktree has ' + env_name, run('push', 'before'), 'S06', 'has an env file: ' + env_name)
        (CLONE / env_name).unlink()
    first = sorted(G.FILES)[0]
    case('a pinned file is missing from the pins', run('push', 'before', FILES=lambda g: {n: h for n, h in g.FILES.items() if n != first}), 'S07')
    pins = committed(lambda: next(M.glob('0200_*.sql')).rename(M / '0200_other.sql'), 'renamed')
    case('a file with another name', run('push', 'before', **pins), 'S07')
    back()
    case('another hash of a pinned file', run('push', 'before', FILES=lambda g: {**g.FILES, last: '0' * 64}), 'S08', last)
    case('another CA file', run('push', 'before', CA_SHA='0' * 64), 'S09', 'CA')
    case('another config.toml', run('push', 'before', CONFIG_SHA='0' * 64), 'S09', 'config.toml')
    case('another Supabase CLI', run('push', 'before', CLI_SHA='0' * 64), 'S09', 'Supabase CLI')
    (CLONE / 'app/node_modules').unlink()
    case('the packages are not installed', run('push', 'before'), 'S10')
    (CLONE / 'app/node_modules').symlink_to(MODULES)
    case('another snapshot after the push', run('push', 'before', SNAPSHOT_AFTER_SHA='0' * 64), 'S11')
    case('another snapshot before the push', run('push', 'before', SNAPSHOT_BEFORE_SHA='0' * 64), 'S11')
    case('another list of forbidden privileges', run('push', 'before', FORBIDDEN=['TRUNCATE']), 'S11')
    case('another list of ALWAYS triggers', run('push', 'before', TRIGGERS_ALWAYS=['god_acts.god_acts_guard']), 'S11')
    case('another harness key', run('push', 'before', HARNESS_RELEASE='real'), 'S11')

    print('\n# The connection string: the real target(), with an env file of this test. No connection is made.')
    case('no env file', run('validate'), 'S12')
    f = WORK / 'env.test'
    good = f'postgresql://postgres.{G.STAGING_REF}:not-shown@{G.HOST}:5432/postgres'
    def env_file(text):
        f.write_text(text)
        return {'ENV_FILE': f}
    case('no STAGING_DATABASE_URL line', run('validate', **env_file('OTHER=1\n')), 'S12')
    case('two STAGING_DATABASE_URL lines', run('validate', **env_file(f'STAGING_DATABASE_URL={good}\nSTAGING_DATABASE_URL={good}\n')), 'S12')
    result = run('validate', **env_file(f'PRODUCTION_DATABASE_URL=not-read\nSTAGING_DATABASE_URL="{good}"\n'))
    case('the staging address passes and is not printed', result if 'not-shown' not in result[1] and 'not-read' not in result[1] else ('the output shows a value of the env file', '', ''), None, 'GUARD PASSED')
    for what, url in (('another project', good.replace(G.STAGING_REF, 'a' * 20)), ('another host', good.replace(G.HOST, 'db.example.org')),
                      ('a direct host of the project', good.replace('postgres.' + G.STAGING_REF, 'postgres').replace(G.HOST, f'db.{G.STAGING_REF}.supabase.co')),
                      ('the transaction pooler port', good.replace(':5432', ':6543')), ('another database', good.replace('/postgres', '/other').replace('//postgres.', '//postgres.')),
                      ('a query string', good + '?host=db.example.org'), ('no password', good.replace(':not-shown', ''))):
        result = run('push', **env_file('STAGING_DATABASE_URL=' + url + '\n'))
        case(what, result if 'not-shown' not in result[1] else ('the output shows a value of the env file', '', ''), 'S13', line='started no write')

    print('\n# Stops at the history (S14) and the state (S15), before the push')
    def tampered(name, text, role='postgres', template='before'):
        copy(name, template)
        try:
            sql(name, text, role)
        except SystemExit as e:
            FAILS.append(f'the change of {name} failed: {e}')
        return name
    H = 'supabase_migrations.schema_migrations'
    case('staging is at 0172', run('push', tampered('c1', f"delete from {H} where version = '0173'")), 'S14', 'missing: 0173', line='started no write')
    case('staging is at 0174', run('push', tampered('c2', f"insert into {H} (version, name) values ('0174', 'x')")), 'S14', 'not expected: 0174')
    case('the history has a gap', run('push', tampered('c3', f"delete from {H} where version = '0100'")), 'S14', 'missing: 0100')
    N = {'line': 'started no write'}
    case('one more table', run('push', tampered('s1', 'create table public.extra (id int)')), 'S15', 'CREATE TABLE public.extra', **N)
    case('one more column', run('push', tampered('s2', 'alter table public.projects add column extra int')), 'S15', 'public.projects', **N)
    case('another function body', run('push', tampered('s3', 'create or replace function public.canonical_sha256(p jsonb) returns text language sql immutable as $$ select null::text $$')), 'S15', 'canonical_sha256', **N)
    case('one more grant', run('push', tampered('s4', 'grant truncate on public.projects to service_role')), 'S15', 'service_role: holds TRUNCATE', **N)
    case('a trigger that is off', run('push', tampered('s5', 'alter table public.god_record disable trigger god_record_no_change')), 'S15', "god_record_no_change is 'D'", **N)
    case('one more GOD record entry', run('push', tampered('s6', '''select append_god_entry('grant', jsonb_build_object('operation', 'grant', 'holder_id', gen_random_uuid()::text, 'holder_kind', 'person', 'approver_id', gen_random_uuid()::text))''')), 'S15', 'god_record holds 429 entries', **N)
    case('a changed GOD record entry', run('push', tampered('s7', '''alter table god_record disable trigger god_record_no_change; update god_record set occurred_at = now() - interval '1 day' where seq = 200;
      alter table god_record enable always trigger god_record_no_change''')), 'S15', 'seq 200: the recomputed hash', **N)
    case('another owner of a table', run('push', tampered('s8', 'alter table public.projects owner to supabase_admin', 'supabase_admin')), 'S15', 'owned by supabase_admin', **N)
    case('one event trigger less', run('push', tampered('s9', 'drop event trigger ensure_rls')), 'S15', 'event triggers are not the pinned list', **N)
    # GOD holdings: only a live one of a holder who is not admitted and is not a current identity stops the push
    def holder(n, admitted=False, identity=None, ended=False):
        u = f"'00000000-0000-4000-8000-00000000000{n}'"
        return (f"insert into users (id, email, kind, admitted_at) values ({u}, 'h{n}@example.org', '{'service' if identity else 'person'}', {'now()' if admitted else 'null'});"
                + (f"insert into service_identities (user_id, name, answerable_user_id, unattended, created_by, retired_at, retired_by) values ({u}, 'i{n}', {u}, false, {u}, {'now()' if identity == 'retired' else 'null'}, {u if identity == 'retired' else 'null'});" if identity else '')
                + f"insert into god_holders (user_id, granted_by, effective_to, revoked_by, standing_statement, standing_statement_sha256) values ({u}, {u}, {'now()' if ended else 'null'}, {u if ended else 'null'}, 'risks', encode(sha256('risks'), 'hex'));")
    ONE = 'god_holders holds 1 live holding(s) of a holder who is not admitted and is not a current identity'
    case('a live GOD holding of a person who is not admitted', run('push', tampered('g1', holder(1))), 'S15', ONE, **N)
    case('a live GOD holding of an identity that is retired', run('push', tampered('g2', holder(1, identity='retired'))), 'S15', ONE, **N)
    case('live GOD holdings of an admitted person and of a current identity, and an ended one of a person who is not admitted: no stop',
         run('push', tampered('g3', holder(1, admitted=True) + holder(2, identity='current') + holder(3, ended=True))), None, 'live GOD holdings: 2; of a holder who is not admitted and is not a current identity: 0', 'RESULT: the state is "fresh"')
    def holding_after_the_first_read(g):
        real = g.exact_dry_run
        return lambda ctx: (real(ctx), sql('g4', holder(1)))
    copy('g4', 'before')
    case('such a holding appears after the first read: the read just before the write stops', run('push', 'g4', exact_dry_run=holding_after_the_first_read), 'S15', 'EXACT DRY RUN: 66/66', ONE, **N)
    case('the read cannot connect', run('push', 'before', at=lambda g: lambda ctx, n: None, target=lambda g: local_target(g, 'no_such_database')), 'S15', **N)
    case('the list cannot connect', run('push', 'no_such_database'), 'S20', **N)

    print('\n# Stops at the dry run and in the push')
    def cli_with(change):
        def patch(g):
            real = g.cli
            return lambda ctx, *a: change(real, ctx, a)
        return patch
    case('the dry run lists one file less', run('push', 'before', cli=cli_with(lambda real, ctx, a: real(ctx, *a).replace(last, '') if '--dry-run' in a else real(ctx, *a))), 'S16', 'lists 65 files', **N)
    pins = committed(lambda: (M / last).write_text((M / last).read_text() + '\ncreate table public.half (id int);\nselect 1/0;\n'), 'a wrong last file')
    wrong = {**pins, 'FILES': lambda g: {**g.FILES, last: g.digest(M / last)}}
    db = copy('p1', 'before')
    case('the last file fails', run('push', db, **wrong), 'S17', 'division by zero', 'PUSH FAILED: the migration list after it', line='started the push')
    back()
    state = sql(db, f"select max(version), count(*), to_regclass('public.half') is null from {H}")
    case('after it: 0238 applied, nothing of the failed file', (None if state == '0238|238|t' else state, '', ''), None)
    case('a second push on that state', run('push', db), 'S14', 'not expected: 0174', **N)
    case('the push says it is done, but nothing is applied', run('push', 'before', cli=cli_with(lambda real, ctx, a: '' if '--yes' in a else real(ctx, *a))), 'S18', 'missing: 0174', line='started the push')
    db = copy('p2', 'before')
    def push_and_more(real, ctx, a):
        out = real(ctx, *a)
        if '--yes' in a:
            sql(db, "insert into installation (id) values (gen_random_uuid())")
        return out
    case('a row that the push did not make', run('push', db, cli=cli_with(push_and_more)), 'S19', 'installation holds 1 row(s), not 0', line='the push ended')

    print('\n# Stops of the checks after the push')
    T = {'template': 'after'}
    case('a live GOD holding of a person who is not admitted, after the push', run('postcheck', tampered('g5', holder(1), **T)), 'S19', ONE)
    if os.environ.get('GUARD_TEST_ONLY_FAST') != '1':
        case('the same after a test: the number is shown, no stop', run('postcheck', tampered('g6', holder(1), template='good')), None, 'is not a current identity: 1', 'RESULT: the state is "tested"')
    case('postcheck on staging at 0173', run('postcheck', 'before'), 'S18')
    case('another name of an applied version', run('postcheck', tampered('a1', f"update {H} set name = 'improvement_notes' where version = '0239'", **T)), 'S19', 'version 0239 on staging is "improvement_notes"')
    case('a function that is gone', run('postcheck', tampered('a2', 'drop function public.module_status(text) cascade', **T)), 'S19', 'missing on staging')
    case('an entitlement that is not of the harness', run('postcheck', tampered('a3', 'insert into installation (id) values (gen_random_uuid())', **T)), 'S19', 'not the one row of the test harness')
    case('readonly-checks.mjs finds a wrong privilege', run('readonly', tampered('a4', 'grant execute on function public.god_operations() to anon', **T)), 'S20', 'readonly-checks.mjs failed')
    case('anon can read a table: postcheck finds it, readonly-checks.mjs does not compare table grants', run('postcheck', tampered('a6', 'grant select on public.projects to anon', **T)), 'S19', 'GRANT SELECT ON TABLE public.projects TO anon')
    case('readonly: a forbidden privilege of service_role', run('readonly', tampered('a5', 'grant truncate on public.projects to service_role', **T)), 'S20', 'forbidden privilege')
    if os.environ.get('GUARD_TEST_ONLY_FAST') != '1':
        bad = 'tests/zz_guard_fail.test.ts'
        pins = committed(lambda: (CLONE / 'app' / bad).write_text('import { it, expect } from "vitest";\nit("fails", () => { expect(1).toBe(2); });\n'), 'a failing test')
        case('a test fails', run('suite', copy('t1', 'after'), **pins, SUITE=[*G.SUITE, bad], test_files=lambda g: lambda app: [bad]), 'S21', bad, 'AFTER THE SUITE', line='started the test suite')
        back()
        case('the suite did not run each test file', run('suite', copy('t2', 'after'), SUITE=[*G.SUITE, few[0]]), 'S22', 'does not name each test file', line='started the test suite')
    case('the suite wrote no report', run('suite', copy('t3', 'after'), SUITE=['true']), 'S22', 'wrote no report')
    def half_report(g):
        def patch(ctx, args, env=None):
            if args == ['true']:
                (CLONE / 'app/tests/reports').mkdir(exist_ok=True)
                (CLONE / 'app/tests/reports/vitest.json').write_text('{"success": true, "testRes')
                return ''
            return real(ctx, args, env=env)
        real = g.run
        return patch
    case('the report is cut off', run('suite', copy('t5', 'after'), SUITE=['true'], run=half_report), 'S22', 'not complete JSON')
    p = subprocess.run([sys.executable, '-B', '-c', f"import runpy, subprocess, sys; sys.argv = ['guard.py', 'validate']; subprocess.run = lambda *a, **k: (_ for _ in ()).throw(KeyboardInterrupt()); runpy.run_path({str(CLONE / REL / 'guard.py')!r}, run_name='__main__')"],
                       env=env, capture_output=True, text=True)
    case('an interruption still says what the run did', (None if p.returncode not in (0, 3) else 'x', p.stdout, p.stdout), None, 'STOPPED WITHOUT A STOP CODE', line='started no write')
    # a signal during the push: the guard ends the program that it started and what that program started, then says what the run did
    for name in ('SIGTERM', 'SIGHUP', 'SIGINT'):
        mark = WORK / ('mark-' + name)
        p = subprocess.Popen([sys.executable, '-B', '-c', f'''import importlib.util, os, pathlib, signal
signal.signal(signal.SIGHUP, signal.SIG_DFL)
s = importlib.util.spec_from_file_location('guard', {str(CLONE / REL / 'guard.py')!r}); g = importlib.util.module_from_spec(s); s.loader.exec_module(g)
def main():
    g.STATUS['now'] = g.PUSHED
    g.run({{'app': pathlib.Path('/'), 'env': dict(os.environ), 'secrets': g.secret_pattern({{'not-shown'}})}}, ['sh', '-c', 'echo started; sh -c "sleep 3; touch {mark}"; true'])
g.main = main
g.program()'''], env=env, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
        first_line = p.stdout.readline()
        p.send_signal(getattr(signal, name))
        out, err = p.communicate(timeout=20)
        time.sleep(4)
        case(f'{name} during the push ends the child and its child', (None if first_line == 'started\n' and p.returncode != 0 and not mark.exists() else 'x', out + err, out), None,
             'STOPPED WITHOUT A STOP CODE', f'the signal {name} ended the run', line='started the push')
    db = copy('p3', 'before')
    dropped = lambda g: (lambda real: lambda ctx, n: real(ctx, n) if n == g.BEFORE else real({**ctx, 'cli_url': ctx['cli_url'].replace('/p3', '/no_such_database')}, n))(g.at)
    case('the connection drops right after the push', run('push', db, at=dropped), 'S20', 'the command failed', line='started the push')
    case('then postcheck shows the good state', run('postcheck', db), None, 'RESULT: the state is "fresh"')
    case('the suite changed the schema', run('suite', copy('t4', 'after'), SUITE=['true'], suite_report=lambda g: lambda ctx, report: sql('t4', 'create table public.left_over (id int)')), 'S19', 'left_over')
    missing = sorted(set(f'S{i:02d}' for i in range(1, 23)) - set(SEEN))
    if missing and os.environ.get('GUARD_TEST_ONLY_FAST') != '1':
        FAILS.append('no failing case for ' + ', '.join(missing))
finally:
    # a crash of the container's server ends every connection: show it, so that it is not read as a fault of the guard
    log = subprocess.run(['docker', 'logs', NAME], capture_output=True, text=True)
    for x in (log.stdout + log.stderr).split('\n'):
        if re.search(r'LOG: .*terminated by signal|PANIC: |out of memory|No space left', x):
            print('container log: ' + x[:300])
    subprocess.run(['docker', 'rm', '-f', NAME], capture_output=True)
print('\ncases for each stop: ' + ', '.join(f'{k} {v}' for k, v in sorted(SEEN.items())))
print(f'{len(FAILS)} failed: ' + '; '.join(FAILS) if FAILS else 'all container checks passed')
sys.exit(1 if FAILS else 0)
