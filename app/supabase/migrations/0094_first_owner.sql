-- CyberOS SDD — schema v0, part 94: the first organization owner without SQL (T-DIST01-02; spec section 18 REQ-DIST-07,
-- AC-DIST-08; ADR-009 Decision 4; plan section 6 DIST-08; U-09 A, D-031).
-- A self-hosted installation starts with no organization admin (S). Until now the first S was made by running a one-off script
-- in the SQL editor; that script is not shipped in a release (T-DIST01-03's allow-list), and this part replaces it.
--
-- installation_settings   one row (id = 1): the first owner's email, trimmed and lower-cased, written by the installer
--                         (T-DIST01-05) through set_first_owner_email as the service role. Readable by no client role: RLS on,
--                         no policy, no client grant; the service role reads it (installer verify) and writes only through the
--                         setter. Created empty: the setter writes the row; nothing is admitted until an email is configured
--                         (an empty table also keeps a fresh database restorable, scripts/restore-export.mjs).
-- installation_decisions  the first-owner decision: method `first-owner`, actor (the person admitted, who admits themself),
--                         the email matched, time, request id. At most one per installation (unique index on the method), so the
--                         step runs once whatever happens later. History: UPDATE and DELETE refused (forbid_change, 0016),
--                         TRUNCATE revoked and refused (0064); no client grant, no policy.
-- set_first_owner_email   the installer's setter (maintenance_guard first). Refuses a malformed email by name; once the step has
--                         closed (any S has ever existed, or a first-owner decision exists) it refuses any other email (ERR_CONFLICT), and
--                         reports the same email as unchanged, so a repeated install step is harmless.
-- first_owner             called by the sign-in callback (app/src/app/auth/callback/route.ts) as the service role after the users
--                         row is upserted. It takes an EXCLUSIVE lock on installation_settings before reading anything, so two
--                         first sign-ins at once are taken one after the other and the second sees the first's S. The configured
--                         email is the settings row, else p_configured_email (the callback's FIRST_OWNER_EMAIL, config/installation.ts).
--                         While no S has ever existed and no first-owner decision exists, and the account's email equals the
--                         configured one ignoring case and is verified by the provider for that very address (a Google identity
--                         whose identity_data email is it with email_verified true; email_confirmed_at alone survives an email
--                         change), with no other kind of identity on the account, it admits that person (users.admitted_at, admitted_by self), makes
--                         them S (org_admins) and records the decision and the request, all in the caller's one transaction.
--                         Otherwise it returns {status: refused, reason} and writes nothing:
--                           closed          an S exists or existed, or the step already ran (every later attempt; an existing
--                                           installation that has or had an S is always here)
--                           not-configured  no first owner's email in the settings or the configuration
--                           misconfigured   the settings row and the configuration name different emails
--                           not-a-person    no Supabase Auth identity (a service or agent principal), an anonymous identity,
--                                           or an auth role other than authenticated: no AI or service identity is ever S
--                           unverified      the email is not verified, or no Google identity verified it
--                           other-identity  the account also has a non-Google identity (an account made in advance with a password)
--                           other-email     the verified email is not the configured one
--                           no-user-row     the callback's users row is missing
--                         A retry of the same request id by the same actor returns the recorded answer (replay, 0036).
--                         auth.users is read through to_jsonb, so a column the platform lacks reads as null (refused).
-- Privileges: EXECUTE revoked from PUBLIC, anon and authenticated, granted to service_role (the convention since 0013); the
-- privilege catalog declares the four objects client-inaccessible (tests/privilege-catalog.ts NO_CLIENT_ACCESS).
-- tests/first_owner.test.ts, tests/api/first_owner.test.ts.

create table if not exists installation_settings (
  id                smallint primary key default 1 check (id = 1),
  first_owner_email text check (first_owner_email is null
                                or (first_owner_email = lower(btrim(first_owner_email)) and length(first_owner_email) <= 320
                                    and first_owner_email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$')),
  updated_at        timestamptz not null default now()
);
alter table installation_settings enable row level security;   -- no policy: no client reads it
revoke all on installation_settings from public, anon, authenticated, service_role;
grant select on installation_settings to service_role;

create table if not exists installation_decisions (
  id         uuid primary key default gen_random_uuid(),
  method     text not null check (method in ('first-owner')),
  actor_id   uuid not null references users(id),
  email      text not null,
  decided_at timestamptz not null default now(),
  request_id uuid not null unique
);
create unique index if not exists installation_decisions_one_first_owner on installation_decisions (method) where method = 'first-owner';
alter table installation_decisions enable row level security;   -- no policy: no client reads it
revoke all on installation_decisions from public, anon, authenticated, service_role;
grant select on installation_decisions to service_role;
drop trigger if exists installation_decisions_immutable on installation_decisions;
create trigger installation_decisions_immutable before update or delete on installation_decisions for each row execute function forbid_change();
drop trigger if exists installation_decisions_no_truncate on installation_decisions;
create trigger installation_decisions_no_truncate before truncate on installation_decisions for each statement execute function forbid_truncate();

create or replace function set_first_owner_email(p_email text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_email text := lower(btrim(coalesce(p_email, ''))); v_prev text;
begin
  perform maintenance_guard();
  if length(v_email) > 320 or v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    raise exception 'ERR_UNPROCESSABLE: first owner email must be one address (name@domain)' using errcode = 'P0001';
  end if;
  lock table installation_settings in exclusive mode;   -- the same lock as first_owner: no change while a first sign-in decides
  select first_owner_email into v_prev from installation_settings where id = 1;
  if v_prev is not distinct from v_email then
    return jsonb_build_object('status', 'unchanged', 'first_owner_email', v_email);
  end if;
  -- closed for good once any S has ever existed (also one from before this migration, with no decision row: review low 4)
  if exists (select 1 from org_admins) or exists (select 1 from installation_decisions where method = 'first-owner') then
    raise exception 'ERR_CONFLICT: the first-owner step is closed (an organization admin exists or existed, or was admitted by it)' using errcode = 'P0001';
  end if;
  insert into installation_settings (id, first_owner_email, updated_at) values (1, v_email, now())
    on conflict (id) do update set first_owner_email = excluded.first_owner_email, updated_at = excluded.updated_at;
  return jsonb_build_object('status', 'set', 'first_owner_email', v_email);
end $$;

-- p_configured_email: the installation configuration's FIRST_OWNER_EMAIL, validated by the server (config/installation.ts) and passed by
-- the callback; the settings table, once the installer writes it (T-DIST01-05), is the authority, and the two must agree (review medium 1).
create or replace function first_owner(p_actor uuid, p_request_id uuid, p_configured_email text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; v_email text; v_auth jsonb; v_id uuid; v_at timestamptz;
        v_conf text := nullif(lower(btrim(coalesce(p_configured_email, ''))), '');
begin
  perform maintenance_guard();
  -- one first sign-in at a time: a concurrent one waits here, then reads the state the first committed
  lock table installation_settings in exclusive mode;
  v_resp := replay(p_request_id, 'first_owner', p_actor); if v_resp is not null then return v_resp; end if;
  if exists (select 1 from org_admins) or exists (select 1 from installation_decisions where method = 'first-owner') then
    return jsonb_build_object('status', 'refused', 'reason', 'closed');   -- any S ever, not only a current one (review low 4)
  end if;
  select first_owner_email into v_email from installation_settings where id = 1;
  if v_email is not null and v_conf is not null and v_email <> v_conf then
    return jsonb_build_object('status', 'refused', 'reason', 'misconfigured');   -- the settings table and the configuration disagree
  end if;
  v_email := coalesce(v_email, v_conf);
  if v_email is null then return jsonb_build_object('status', 'refused', 'reason', 'not-configured'); end if;
  select to_jsonb(u) into v_auth from auth.users u where u.id = p_actor;
  if v_auth is null or coalesce((v_auth->>'is_anonymous')::boolean, false) or coalesce(v_auth->>'role', 'authenticated') <> 'authenticated' then
    return jsonb_build_object('status', 'refused', 'reason', 'not-a-person');
  end if;
  if v_auth->>'email_confirmed_at' is null then return jsonb_build_object('status', 'refused', 'reason', 'unverified'); end if;
  if lower(btrim(coalesce(v_auth->>'email', ''))) <> v_email then return jsonb_build_object('status', 'refused', 'reason', 'other-email'); end if;
  -- verified by the identity provider for this very address: a Google identity whose verified email is the configured one. The
  -- account's email_confirmed_at survives an email change, so it alone does not prove the configured address (review medium 2).
  if not exists (select 1 from auth.identities i where i.user_id = p_actor and i.provider = 'google'
                   and lower(btrim(coalesce(i.identity_data->>'email', ''))) = v_email and i.identity_data->>'email_verified' = 'true') then
    return jsonb_build_object('status', 'refused', 'reason', 'unverified');
  end if;
  -- an account made in advance with the owner's address (a password sign-up, then linked to Google) would share S with whoever
  -- holds the password: only an account whose identities are all Google is admitted (PR #364 review, low 2)
  if exists (select 1 from auth.identities i where i.user_id = p_actor and i.provider <> 'google') then
    return jsonb_build_object('status', 'refused', 'reason', 'other-identity');
  end if;
  if not exists (select 1 from users where id = p_actor) then return jsonb_build_object('status', 'refused', 'reason', 'no-user-row'); end if;

  update users set admitted_at = coalesce(admitted_at, now()), admitted_by = coalesce(admitted_by, p_actor) where id = p_actor;
  insert into org_admins (user_id, created_by) values (p_actor, p_actor);
  insert into installation_decisions (method, actor_id, email, request_id) values ('first-owner', p_actor, v_email, p_request_id)
    returning id, decided_at into v_id, v_at;
  return log_and_return(p_request_id, 'first_owner', p_actor, jsonb_build_object('status', 'admitted', 'user_id', p_actor,
    'decision_id', v_id, 'method', 'first-owner', 'decided_at', v_at));
end $$;

revoke execute on function set_first_owner_email(text), first_owner(uuid, uuid, text) from public, anon, authenticated;
grant execute on function set_first_owner_email(text), first_owner(uuid, uuid, text) to service_role;
