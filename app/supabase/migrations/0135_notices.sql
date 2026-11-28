-- CyberOS SDD — schema v0, part 135: email notices (T-DAY01-05; spec v0.15 §21 REQ-DAY-05, REQ-DAY-06, AC-78, AC-DAY-04; ADR-012
-- points 2, 3, 5 and 6; plan §19 "Notices" and §6 rows DAY-04 and 78; DEC-314).
--
-- person_notice_settings  one row per person who changed the default (no row means on): user, email_on, time, request id. RLS on, no
--                         policy, no client privilege; written only by set_notice_setting.
-- notice_observations     the notice job's last kept count of each person and when it last reached them (no row reads 0 and never
--                         reached). RLS on, no policy, no client privilege; written only by record_notice_reach.
-- sent_notices            one row per attempt: its technical key (not content), recipient address, count, one outcome code from the
--                         declared list, time. Immutable (forbid_change, forbid_truncate); RLS on, no policy, no client privilege.
--                         Read by no archive, bundle, handoff or projection builder; the recovery export carries it like every table.
-- installation_settings   the verified mail settings the installer writes after its test message was accepted (host, port, user,
--                         sender, the salted scrypt digest of all five values with its salt and parameters, the time), all set or
--                         all null, never the password; and the job's content-free state (verified or changed_since_verification)
--                         with the time it was last seen, which diagnostics read.
-- set_notice_setting      a person's own setting (maintenance_guard, replay, admitted actor only); unchanged answers unchanged.
-- notice_setting_view     My work's read: the person's setting and whether the mail settings are verified.
-- notice_mail_settings    the job's read of the verified settings (null when never verified).
-- record_mail_state       the job's state at each run, with its time.
-- notice_people           the admitted people in ascending observed_at, never reached first, each with address, setting, kept count
--                         and whether a notice of outcome sent went to the address in the last 60 minutes (keyed by the address).
-- record_notice_reach     the job's record of one reached person: the attempt in sent_notices when there was one, observed_at
--                         advanced always, last_count only when p_advance (the decision is the application's, notices.ts).
-- record_mail_verification the installer's write (installer/notices.mjs, notices verify) once the provider accepted its test message;
--                         it clears the job's state, which the next run records again.
-- mail_status             the installer diagnostics' read: verification time, state and its time; never a setting or the digest.
-- p_now on the job's functions defaults to now(); the tests pass a fake clock (plan §6 row DAY-04).
-- Privileges: every function service_role only; the tables are declared client-inaccessible (tests/privilege-catalog.ts).

create table person_notice_settings (
  user_id    uuid primary key references users(id),
  email_on   boolean not null,
  updated_at timestamptz not null default now(),
  request_id uuid not null
);
alter table person_notice_settings enable row level security;   -- no policy: no client reads it
revoke all on person_notice_settings from public, anon, authenticated, service_role;
grant select on person_notice_settings to service_role;

create table notice_observations (
  user_id     uuid primary key references users(id),
  last_count  integer not null default 0 check (last_count >= 0),
  observed_at timestamptz not null
);
alter table notice_observations enable row level security;
revoke all on notice_observations from public, anon, authenticated, service_role;
grant select on notice_observations to service_role;

create table sent_notices (
  id        uuid primary key default gen_random_uuid(),
  recipient text not null check (length(recipient) between 3 and 320),
  count     integer not null check (count >= 0),
  outcome   text not null check (outcome in ('sent', 'smtp_refused', 'smtp_unreachable', 'smtp_timeout', 'address_invalid')),
  sent_at   timestamptz not null default now()
);
create index sent_notices_recipient_sent on sent_notices (recipient, sent_at) where outcome = 'sent';
alter table sent_notices enable row level security;
revoke all on sent_notices from public, anon, authenticated, service_role;
grant select on sent_notices to service_role;
create trigger sent_notices_immutable before update or delete on sent_notices for each row execute function forbid_change();
create trigger sent_notices_no_truncate before truncate on sent_notices for each statement execute function forbid_truncate();

alter table installation_settings
  add column if not exists mail_host text check (mail_host is null or (mail_host = btrim(mail_host) and length(mail_host) between 1 and 253)),
  add column if not exists mail_port integer check (mail_port is null or mail_port in (465, 587)),
  add column if not exists mail_user text check (mail_user is null or (mail_user = btrim(mail_user) and length(mail_user) between 1 and 320)),
  add column if not exists mail_sender text check (mail_sender is null or (mail_sender = btrim(mail_sender) and length(mail_sender) between 3 and 320)),
  add column if not exists mail_digest text check (mail_digest is null or mail_digest ~ '^[0-9a-f]{64}$'),
  add column if not exists mail_salt text check (mail_salt is null or mail_salt ~ '^[0-9a-f]{32}$'),
  add column if not exists mail_digest_params jsonb,
  add column if not exists mail_verified_at timestamptz,
  add column if not exists mail_state text check (mail_state is null or mail_state in ('verified', 'changed_since_verification')),
  add column if not exists mail_state_at timestamptz,
  add constraint installation_settings_mail_check check (
    (mail_host is null) = (mail_port is null) and (mail_host is null) = (mail_user is null) and (mail_host is null) = (mail_sender is null)
    and (mail_host is null) = (mail_digest is null) and (mail_host is null) = (mail_salt is null)
    and (mail_host is null) = (mail_digest_params is null) and (mail_host is null) = (mail_verified_at is null)
    and (mail_state is null) = (mail_state_at is null) and (mail_state is null or mail_host is not null));

create or replace function set_notice_setting(p_on boolean, p_actor uuid, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; v_prev boolean;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'set_notice_setting', p_actor); if v_resp is not null then return v_resp; end if;
  if p_actor is null or not is_admitted(p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;
  if p_on is null then raise exception 'ERR_UNPROCESSABLE: on must be true or false' using errcode = 'P0001'; end if;
  select email_on into v_prev from person_notice_settings where user_id = p_actor for update;
  if coalesce(v_prev, true) = p_on then
    return log_and_return(p_request_id, 'set_notice_setting', p_actor, jsonb_build_object('status', 'unchanged', 'email_on', p_on));
  end if;
  insert into person_notice_settings (user_id, email_on, updated_at, request_id) values (p_actor, p_on, now(), p_request_id)
    on conflict (user_id) do update set email_on = excluded.email_on, updated_at = excluded.updated_at, request_id = excluded.request_id;
  return log_and_return(p_request_id, 'set_notice_setting', p_actor, jsonb_build_object('status', 'set', 'email_on', p_on));
end $$;

create or replace function notice_setting_view(p_actor uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when is_admitted(p_actor) then jsonb_build_object(
    'email_on', coalesce((select email_on from person_notice_settings where user_id = p_actor), true),
    'mail_verified', coalesce((select mail_verified_at is not null and coalesce(mail_state, 'verified') = 'verified' from installation_settings where id = 1), false)) end;
$$;

create or replace function notice_mail_settings() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('host', mail_host, 'port', mail_port, 'user', mail_user, 'sender', mail_sender, 'digest', mail_digest,
                            'salt', mail_salt, 'params', mail_digest_params, 'verified_at', mail_verified_at)
    from installation_settings where id = 1 and mail_verified_at is not null;
$$;

create or replace function record_mail_state(p_state text, p_now timestamptz default now()) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform maintenance_guard();
  if p_state is null or p_state not in ('verified', 'changed_since_verification') then
    raise exception 'ERR_UNPROCESSABLE: state must be verified or changed_since_verification' using errcode = 'P0001';
  end if;
  update installation_settings set mail_state = p_state, mail_state_at = coalesce(p_now, now()) where id = 1 and mail_verified_at is not null;
end $$;

create or replace function notice_people(p_now timestamptz default now()) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('user_id', u.id, 'email', lower(btrim(u.email)),
      'email_on', coalesce(s.email_on, true), 'last_count', coalesce(o.last_count, 0), 'observed_at', o.observed_at,
      'sent_recently', exists (select 1 from sent_notices n where n.recipient = lower(btrim(u.email)) and n.outcome = 'sent'
                                 and n.sent_at > coalesce(p_now, now()) - interval '60 minutes'))
    order by o.observed_at asc nulls first, u.id), '[]'::jsonb)
  from users u left join person_notice_settings s on s.user_id = u.id left join notice_observations o on o.user_id = u.id
  where u.admitted_at is not null and u.email is not null;
$$;

create or replace function record_notice_reach(p_user uuid, p_count integer, p_advance boolean, p_recipient text default null,
                                               p_outcome text default null, p_now timestamptz default now()) returns void
language plpgsql security definer set search_path = public as $$
declare v_at timestamptz := coalesce(p_now, now());
begin
  perform maintenance_guard();
  if p_user is null or p_count is null or p_count < 0 or p_advance is null or (p_outcome is null) <> (p_recipient is null) then
    raise exception 'ERR_UNPROCESSABLE: a reached person, a count, whether it is kept, and an outcome with its recipient or neither' using errcode = 'P0001';
  end if;
  if p_outcome is not null then
    insert into sent_notices (recipient, count, outcome, sent_at) values (lower(btrim(p_recipient)), p_count, p_outcome, v_at);
  end if;
  insert into notice_observations (user_id, last_count, observed_at) values (p_user, case when p_advance then p_count else 0 end, v_at)
    on conflict (user_id) do update set observed_at = excluded.observed_at,
      last_count = case when p_advance then p_count else notice_observations.last_count end;
end $$;

create or replace function record_mail_verification(p_host text, p_port integer, p_user text, p_sender text, p_digest text, p_salt text,
                                                    p_params jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_at timestamptz := now();
begin
  perform maintenance_guard();
  if p_params is null or jsonb_typeof(p_params) <> 'object' then
    raise exception 'ERR_UNPROCESSABLE: the digest parameters must be an object' using errcode = 'P0001';
  end if;
  insert into installation_settings (id, mail_host, mail_port, mail_user, mail_sender, mail_digest, mail_salt, mail_digest_params, mail_verified_at, mail_state, mail_state_at, updated_at)
    values (1, p_host, p_port, p_user, p_sender, p_digest, p_salt, p_params, v_at, null, null, v_at)
    on conflict (id) do update set mail_host = excluded.mail_host, mail_port = excluded.mail_port, mail_user = excluded.mail_user,
      mail_sender = excluded.mail_sender, mail_digest = excluded.mail_digest, mail_salt = excluded.mail_salt,
      mail_digest_params = excluded.mail_digest_params, mail_verified_at = excluded.mail_verified_at, mail_state = null, mail_state_at = null,
      updated_at = excluded.updated_at;
  return jsonb_build_object('status', 'verified', 'verified_at', v_at);
end $$;

create or replace function mail_status() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce((select jsonb_build_object('verified_at', mail_verified_at, 'state', mail_state, 'state_at', mail_state_at)
                     from installation_settings where id = 1 and mail_verified_at is not null),
                  jsonb_build_object('verified_at', null, 'state', null, 'state_at', null));
$$;

do $$
declare f text;
begin
  foreach f in array array['set_notice_setting(boolean, uuid, uuid)', 'notice_setting_view(uuid)', 'notice_mail_settings()',
    'record_mail_state(text, timestamptz)', 'notice_people(timestamptz)', 'record_notice_reach(uuid, integer, boolean, text, text, timestamptz)',
    'record_mail_verification(text, integer, text, text, text, text, jsonb)', 'mail_status()']
  loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
