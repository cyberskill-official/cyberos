-- CyberOS SDD - schema v0, part 158: state gaps of the GOD record and of agent acts (T-GOD02-09; revision v0.26.8, DEC-414; spec
-- REQ-GOD-02, REQ-GOD-06, REQ-GOD-08, REQ-GOD-09, REQ-J01-06, AC-96 to AC-99; ADR-016 points 1, 3, 4 and 5; plan section 6 rows 89
-- and 96 to 99, section 30). It depends on 0148 to
-- 0151, 0156 and 0157. Functions it redefines keep their signatures, attributes and grants. It does not change god_acts_guard.
--
-- correction          correct_god_entry: only S records a correction. It adds one entry of kind correction through
--                     append_god_entry, under the record's lock. The entry cites the corrected entry and names S as approver.
--                     It keeps S's reason as its statement, with the reason's digest. It carries only the corrected columns, of
--                     the nine it may carry. A correction cannot clear a column. The corrected entry does not change.
--                     god_entry_groups gives each entry its group and the projects of the group. god_entries_for_project reads
--                     an entry with each correction that cites it: in the project of the entry, and in the project of each
--                     subject that a correction names. god_record_view tells the screen if the reader may correct.
-- answerable person   set_answerable_person: only S gives an identity another admitted answerable person. The identity must
--                     not be retired. The same transaction writes one row of service_identity_answerable_changes. That table
--                     is a core record kind. It is kept as written, and no GOD change or delete touches it (cause
--                     answerable-change). end_admission refuses the person who answers for an identity that is not retired,
--                     with core:person_is_answerable. A GOD act may set that refusal aside.
-- approver of record  the approver of record of an unattended act is the granter in the grant's entry, not the current S.
-- direction token     may_direct(identity, person) says who may direct an identity: its answerable person while admitted, or
--                     S. direction_token_state(token) gives the state of a token. The order is: revoked; expired; not_directable;
--                     valid. A token expires at most 90 days after its creation, also a token made before this migration.
--                     The proposal and the approval refuse a token that is not valid with god:direction_missing. The detail
--                     names the state. use_god_act does not check the token again. create_direction_token refuses an expiry
--                     more than 90 days ahead. revoke_direction_token: the token's person or S revokes the token. It makes no
--                     maintenance check, as create_direction_token. Thus a restore can lose a revocation made during a
--                     maintenance window. S cancels a directed act whose token is not valid.
-- the views           god_act_view gives the token's state; org_admin_view each identity's answerable person, its changes and its
--                     tokens with their states, and beside a token that is not valid the proposed acts that carry it;
--                     my_direction_tokens a person's own tokens; resume_view, while SDD is on, the acts that wait for the
--                     person's approval.
-- channels            the refusal of a paired credential or of an agent account's credential (p_channel, god:session_only,
--                     approval_needs_session) is T-CH01-01's, which has not merged (task row part 8).
-- grants              correct_god_entry, set_answerable_person, revoke_direction_token and my_direction_tokens are granted to
--                     service_role only, declared outside god_operations() (god.ts GOD_OUTSIDE_OPERATIONS). The helpers and the
--                     new table have no grant beyond the owner.
-- ---------------------------------------------------------------------------------------------------------------------------------

-- ---- the direction token's revocation ----
alter table god_direction_tokens add column revoked_at timestamptz, add column revoked_by uuid references users(id),
  add constraint god_direction_tokens_revoked check ((revoked_at is null) = (revoked_by is null));
-- a token is only ever revoked, once, and nothing else of it changes; it is never deleted
create trigger god_direction_tokens_guard before update or delete on god_direction_tokens
  for each row execute function range_end_guard('revoked_at', 'revoked_by');
-- A truncate fires no row trigger. So no client role and no service role may truncate the table.
-- A statement trigger refuses a truncate by the owner too. 0064 does the same for each table that a BEFORE DELETE row trigger guards.
revoke truncate on god_direction_tokens from anon, authenticated, service_role;
create trigger god_direction_tokens_no_truncate before truncate on god_direction_tokens for each statement execute function forbid_truncate();

-- ---- the changes of an identity's answerable person: a core record kind, kept as written ----
create table service_identity_answerable_changes (
  id uuid primary key default gen_random_uuid(),
  identity uuid not null references service_identities(user_id),
  from_user uuid not null references users(id),
  to_user uuid not null references users(id),
  changed_by uuid not null references users(id),
  changed_at timestamptz not null default now(),
  constraint service_identity_answerable_changes_changed check (from_user <> to_user)
);
alter table service_identity_answerable_changes enable row level security;
revoke all on service_identity_answerable_changes from public, anon, authenticated, service_role;
create index service_identity_answerable_changes_identity on service_identity_answerable_changes (identity, changed_at);
create trigger service_identity_answerable_changes_immutable before update or delete on service_identity_answerable_changes
  for each row execute function forbid_change();
create trigger service_identity_answerable_changes_no_truncate before truncate on service_identity_answerable_changes
  for each statement execute function forbid_truncate();

-- ---- who may direct an identity, and a token's state (plan section 30, the state rule) ----
-- the expiry that counts: the expiry given, but at most 90 days after the creation (god.ts DIRECTION_TOKEN_MAX_DAYS)
create or replace function direction_token_expiry(p_created timestamptz, p_expires timestamptz) returns timestamptz
language sql immutable set search_path = public as $$
  select least(p_expires, p_created + interval '90 days')
$$;
revoke execute on function direction_token_expiry(timestamptz, timestamptz) from public, anon, authenticated, service_role;

-- the identity's answerable person while admitted, or S
create or replace function may_direct(p_identity uuid, p_person uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(p_person is not null and is_admitted(p_person)
    and (is_org_admin(p_person) or exists (select 1 from service_identities s where s.user_id = p_identity and s.answerable_user_id = p_person)), false)
$$;
revoke execute on function may_direct(uuid, uuid) from public, anon, authenticated, service_role;

-- revoked; expired; not_directable; else valid. Null for a token that does not exist (god.ts DIRECTION_TOKEN_STATES)
create or replace function direction_token_state(p_token uuid) returns text
language sql stable security definer set search_path = public as $$
  select case when t.revoked_at is not null then 'revoked'
              when direction_token_expiry(t.created_at, t.expires_at) <= now() then 'expired'
              when not may_direct(t.identity, t.person) then 'not_directable'
              else 'valid' end
    from god_direction_tokens t where t.id = p_token
$$;
revoke execute on function direction_token_state(uuid) from public, anon, authenticated, service_role;

-- one token as the screens show it: never its digest. Beside a token that is not valid, the proposed acts that carry it
create or replace function direction_token_json(p_token uuid) returns jsonb
language sql stable security definer set search_path = public set "TimeZone" to 'UTC' as $$
  select jsonb_build_object('token_id', t.id, 'identity_id', t.identity,
    'identity_name', (select s.name from service_identities s where s.user_id = t.identity),
    'person_id', t.person, 'person', god_actor_name(t.person), 'session_id', t.session_id, 'created_at', t.created_at,
    'expires_at', direction_token_expiry(t.created_at, t.expires_at), 'revoked_at', t.revoked_at, 'state', st.state,
    'waiting_acts', case when st.state = 'valid' then '[]'::jsonb else coalesce((
      select jsonb_agg(jsonb_build_object('act_id', a.id, 'operation', a.operation, 'subject_kind', a.subject_kind, 'created_at', a.created_at)
                       order by a.created_at, a.id)
        from god_acts a where a.direction_token = t.id and a.state = 'proposed'), '[]'::jsonb) end)
    from god_direction_tokens t cross join lateral (select direction_token_state(t.id) as state) st
   where t.id = p_token
$$;
revoke execute on function direction_token_json(uuid) from public, anon, authenticated, service_role;

-- a person's own tokens, for My account (/account)
create or replace function my_direction_tokens(p_actor uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('tokens', coalesce((select jsonb_agg(direction_token_json(t.id) - 'waiting_acts' order by t.created_at desc, t.id)
                                                 from god_direction_tokens t where t.person = p_actor), '[]'::jsonb))
$$;
revoke execute on function my_direction_tokens(uuid) from public, anon, authenticated, service_role;
grant execute on function my_direction_tokens(uuid) to service_role;   -- read-only, declared outside god_operations() (god.ts)

-- the token's person or S revokes it. Its own refusals carry god: codes never set aside, and it asks no god_set_aside. It makes no
-- maintenance check and logs through god_log_and_return, as create_direction_token (ADR-016 point 4): the maintenance sweep exempts it
create or replace function revoke_direction_token(p_token uuid, p_actor uuid, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; t god_direction_tokens;
begin
  v_resp := replay(p_request_id, 'revoke_direction_token', p_actor); if v_resp is not null then return v_resp; end if;
  perform pg_advisory_xact_lock(hashtextextended('god:record', 0));   -- the GOD record's lock first: serializes with an approval
  select * into t from god_direction_tokens where id = p_token for update;
  if not found then raise exception 'ERR_NOT_FOUND: [core:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  -- anyone else is answered as for a token that does not exist, so the answer does not disclose it; the code is in the message only
  if p_actor is null or not is_admitted(p_actor) or (p_actor is distinct from t.person and not is_org_admin(p_actor)) then
    raise exception 'ERR_NOT_FOUND: [god:not_token_revoker] Only the direction token''s person and the organization owner revoke the token.' using errcode = 'P0002';
  end if;
  if t.revoked_at is not null then
    v_resp := jsonb_build_object('status', 'unchanged', 'token_id', t.id, 'state', 'revoked', 'revoked_at', t.revoked_at);
  else
    update god_direction_tokens set revoked_at = now(), revoked_by = p_actor where id = t.id;
    v_resp := jsonb_build_object('status', 'revoked', 'token_id', t.id, 'state', 'revoked', 'revoked_at', now());
  end if;
  return god_log_and_return(p_request_id, 'revoke_direction_token', p_actor, v_resp);
end $$;
revoke execute on function revoke_direction_token(uuid, uuid, uuid) from public, anon, authenticated, service_role;
grant execute on function revoke_direction_token(uuid, uuid, uuid) to service_role;   -- declared outside god_operations() (god.ts)

-- ---- the correction of an entry (REQ-GOD-06) ----
-- each entry with the root of its group (the entry a chain of corrections cites) and the projects whose members read the group: the
-- root's project and the project of each subject a correction names, the columns it does not correct taken from the root
create or replace function god_entry_groups() returns table (seq bigint, root bigint, projects uuid[])
language sql stable security definer set search_path = public as $$
  with recursive chain(seq, root, kind, id) as (
    select g.seq, g.seq, g.subject_kind, g.subject_id from god_record g where not (g.entry_kind = 'correction' and g.cites_seq is not null)
    union all
    -- each correction's subject: the columns it corrects, else those of the entry it cites, as that entry reads after its own corrections
    select g.seq, c.root, coalesce(g.subject_kind, c.kind), coalesce(g.subject_id, c.id)
      from god_record g join chain c on g.cites_seq = c.seq where g.entry_kind = 'correction'
  ), places(root, project) as (
    select c.root, god_entry_project(r) from chain c join god_record r on r.seq = c.root where c.seq = c.root
    union
    select c.root, god_subject_project(c.kind, c.id)
      from chain c join god_record g on g.seq = c.seq
     where c.seq <> c.root and (g.subject_kind is not null or g.subject_id is not null)
  )
  select c.seq, c.root, coalesce((select array_agg(distinct p.project) from places p where p.root = c.root and p.project is not null), '{}'::uuid[])
    from chain c
$$;
revoke execute on function god_entry_groups() from public, anon, authenticated, service_role;

-- only S, in a signed-in session (the channel's refusal is T-CH01-01's). Its own refusals carry god: codes never set aside
create or replace function correct_god_entry(p_seq bigint, p_reason text, p_fields jsonb, p_actor uuid, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; v_fields jsonb := coalesce(p_fields, '{}'::jsonb); k text; v jsonb; v_entry jsonb := '{}'::jsonb; v_seq bigint;
        v_reason text := btrim(coalesce(p_reason, ''));
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'correct_god_entry', p_actor); if v_resp is not null then return v_resp; end if;
  if p_actor is null or not is_org_admin(p_actor) then
    raise exception 'ERR_FORBIDDEN: [god:not_corrector] Only the organization owner records a correction of a GOD record entry.' using errcode = 'P0001';
  end if;
  if length(v_reason) not between 1 and 20000 then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: give the reason for the correction (1 to 20000 characters)' using errcode = 'P0001';
  end if;
  if jsonb_typeof(v_fields) <> 'object' then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the corrected fields are an object' using errcode = 'P0001';
  end if;
  -- the corrected columns, each of the nine a correction carries, each of its column's shape; no value clears a column
  for k, v in select e.key, e.value from jsonb_each(v_fields) e loop
    if k not in ('holder_id', 'holder_kind', 'granter_id', 'operation', 'rule_codes', 'subject_kind', 'subject_id', 'subject_sha256', 'before_sha256') then
      raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the field % is not one a correction carries', k using errcode = 'P0001';
    end if;
    if jsonb_typeof(v) = 'null' then
      raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: a correction cannot clear a column; say a cleared value in the reason' using errcode = 'P0001';
    end if;
    if k in ('holder_id', 'granter_id') then
      if jsonb_typeof(v) <> 'string' or not exists (select 1 from users u where u.id = try_uuid(v #>> '{}')) then
        raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the field % names a person or agent by id', k using errcode = 'P0001';
      end if;
      v := to_jsonb(try_uuid(v #>> '{}')::text);
    elsif k = 'holder_kind' then
      if jsonb_typeof(v) <> 'string' or v #>> '{}' not in ('person', 'service') then
        raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the holder''s kind is person or service' using errcode = 'P0001';
      end if;
    elsif k = 'operation' then
      if jsonb_typeof(v) <> 'string' or v #>> '{}' !~ '^[a-z][a-z_]{0,99}$' then
        raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the operation is named in lowercase letters and underscores' using errcode = 'P0001';
      end if;
    elsif k = 'rule_codes' then
      if jsonb_typeof(v) <> 'array' or jsonb_array_length(v) = 0
         or exists (select 1 from jsonb_array_elements(v) x where jsonb_typeof(x) <> 'string' or length(btrim(x #>> '{}')) not between 1 and 200)
         or (select count(distinct x #>> '{}') from jsonb_array_elements(v) x) <> jsonb_array_length(v) then
        raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the rule codes are a list of distinct codes, at least one' using errcode = 'P0001';
      end if;
    elsif k = 'subject_kind' then
      if jsonb_typeof(v) <> 'string' or v #>> '{}' !~ '^[a-z][a-z0-9_]{0,99}$' then
        raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the subject''s kind is named in lowercase letters, digits and underscores' using errcode = 'P0001';
      end if;
    elsif k = 'subject_id' then
      if jsonb_typeof(v) <> 'string' or length(btrim(v #>> '{}')) not between 1 and 200 then
        raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the subject''s id is 1 to 200 characters' using errcode = 'P0001';
      end if;
      -- a record id in the form propose_god_act writes it (lowercase, hyphenated), so every comparison with an id read from a table agrees
      v := to_jsonb(coalesce(try_uuid(v #>> '{}')::text, btrim(v #>> '{}')));
    elsif jsonb_typeof(v) <> 'string' or v #>> '{}' !~ '^[0-9a-f]{64}$' then
      raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the field % is a fingerprint of 64 lowercase hexadecimal characters', k using errcode = 'P0001';
    end if;
    v_entry := v_entry || jsonb_build_object(k, v);
  end loop;
  perform pg_advisory_xact_lock(hashtextextended('god:record', 0));   -- the record's lock before the corrected entry is read
  if p_seq is null or not exists (select 1 from god_record g where g.seq = p_seq) then
    raise exception 'ERR_NOT_FOUND: [core:record_missing] The record named does not exist.' using errcode = 'P0002';
  end if;
  v_seq := append_god_entry('correction', v_entry || jsonb_build_object('cites_seq', p_seq, 'approver_id', p_actor, 'statement', v_reason,
    'statement_sha256', encode(sha256(convert_to(v_reason, 'UTF8')), 'hex')));
  v_resp := jsonb_build_object('status', 'recorded', 'entry_seq', v_seq, 'cites_seq', p_seq,
    'fields', to_jsonb(array(select x from jsonb_object_keys(v_entry) x order by x)));
  return log_and_return(p_request_id, 'correct_god_entry', p_actor, v_resp);
end $$;
revoke execute on function correct_god_entry(bigint, text, jsonb, uuid, uuid) from public, anon, authenticated, service_role;
grant execute on function correct_god_entry(bigint, text, jsonb, uuid, uuid) to service_role;   -- declared outside god_operations() (god.ts)

-- ---- another answerable person (REQ-GOD-02) ----
-- only S, in a signed-in session (the channel's refusal is T-CH01-01's). Its own refusals carry god: codes never set aside
create or replace function set_answerable_person(p_identity uuid, p_person uuid, p_actor uuid, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; s service_identities; v_change uuid;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'set_answerable_person', p_actor); if v_resp is not null then return v_resp; end if;
  if p_actor is null or not is_org_admin(p_actor) then
    raise exception 'ERR_FORBIDDEN: [god:not_answerable_changer] Only the organization owner gives an agent or service identity another answerable person.' using errcode = 'P0001';
  end if;
  -- the GOD record's lock first: serializes with end_admission and with an approval that reads the token's state
  perform pg_advisory_xact_lock(hashtextextended('god:record', 0));
  select * into s from service_identities where user_id = p_identity for update;
  if not found then raise exception 'ERR_NOT_FOUND: [core:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  if s.retired_at is not null then
    raise exception 'ERR_UNPROCESSABLE: [god:identity_retired] This agent or service identity is retired: no other answerable person is given to it.' using errcode = 'P0001';
  end if;
  perform 1 from users where id = p_person for share;   -- serializes with the end of that person's admission
  if p_person is null or not exists (select 1 from users u where u.id = p_person and u.kind = 'person' and u.admitted_at is not null) then
    raise exception 'ERR_UNPROCESSABLE: [god:new_answerable_not_admitted] The new answerable person of an agent or service identity must be an admitted person.' using errcode = 'P0001';
  end if;
  if s.answerable_user_id = p_person then
    v_resp := jsonb_build_object('status', 'unchanged', 'identity_id', p_identity, 'answerable_user_id', p_person);
  else
    update service_identities set answerable_user_id = p_person where user_id = p_identity;
    insert into service_identity_answerable_changes (identity, from_user, to_user, changed_by)
      values (p_identity, s.answerable_user_id, p_person, p_actor) returning id into v_change;
    v_resp := jsonb_build_object('status', 'changed', 'identity_id', p_identity, 'from_user_id', s.answerable_user_id,
                                 'to_user_id', p_person, 'change_id', v_change);
  end if;
  return log_and_return(p_request_id, 'set_answerable_person', p_actor, v_resp);
end $$;
revoke execute on function set_answerable_person(uuid, uuid, uuid, uuid) from public, anon, authenticated, service_role;
grant execute on function set_answerable_person(uuid, uuid, uuid, uuid) to service_role;   -- declared outside god_operations() (god.ts)

-- ---- the functions this migration redefines, each keeping its signature, attributes and grants ----

CREATE OR REPLACE FUNCTION public.create_direction_token(p_identity uuid, p_session_id text, p_expires_at timestamp with time zone, p_token_sha256 text, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; s service_identities; v_id uuid;
begin
  v_resp := replay(p_request_id, 'create_direction_token', p_actor); if v_resp is not null then return v_resp; end if;
  -- its own refusals carry god: codes never set aside, and it asks no god_set_aside (revision v0.26.7, DEC-399)
  if p_actor is null or not is_admitted(p_actor) then
    raise exception 'ERR_FORBIDDEN: [god:direction_not_admitted] Only an admitted person makes a direction token.' using errcode = 'P0001';
  end if;
  select * into s from service_identities where user_id = p_identity for share;
  if not found then raise exception 'ERR_NOT_FOUND: [core:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  if s.retired_at is not null then
    raise exception 'ERR_NOT_FOUND: [god:identity_retired] This agent or service identity is retired: it is not granted GOD, and no direction token is made for it.' using errcode = 'P0002';
  end if;
  -- the person who answers for the identity, or S (review round 1, M4; settled by DEC-370 B5). Anyone else is answered as for an
  -- unknown or retired identity, ERR_NOT_FOUND, so the answer does not disclose that the identity exists (ADR-016 point 3; v0.26.3,
  -- DEC-370): the code is in the message only, which errors.ts drops for a not-found answer (revision v0.26.7, reading 6)
  if not may_direct(p_identity, p_actor) then   -- one rule for who may direct an identity (revision v0.26.8)
    raise exception 'ERR_NOT_FOUND: [god:not_direction_maker] Only the organization owner, or the person who answers for the identity, makes its direction tokens.' using errcode = 'P0002';
  end if;
  if s.unattended then
    raise exception 'ERR_UNPROCESSABLE: [god:identity_unattended] An agent or service identity that runs unattended takes no direction token: no person directs its sessions.' using errcode = 'P0001';
  end if;
  if p_session_id is null or p_session_id !~ '^[A-Za-z0-9._:-]{1,200}$' then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: name the session: 1 to 200 letters, digits, dots, colons, underscores or hyphens' using errcode = 'P0001';
  end if;
  if p_expires_at is null or p_expires_at <= now() then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the direction token needs an expiry in the future' using errcode = 'P0001';
  end if;
  -- a token lasts at most 90 days from when it is made (revision v0.26.8): direction_token_expiry() counts the same limit
  if p_expires_at > direction_token_expiry(now(), 'infinity'::timestamptz) then
    raise exception 'ERR_UNPROCESSABLE: [god:direction_expiry_too_far] A direction token lasts at most 90 days from when it is made.' using errcode = 'P0001';
  end if;
  if p_token_sha256 is null or p_token_sha256 !~ '^[0-9a-f]{64}$' then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the token fingerprint must be 64 lowercase hexadecimal characters' using errcode = 'P0001';
  end if;
  insert into god_direction_tokens (token_sha256, identity, person, session_id, expires_at, request_id)
    values (p_token_sha256, p_identity, p_actor, p_session_id, p_expires_at, p_request_id) returning id into v_id;
  v_resp := jsonb_build_object('status', 'created', 'token_id', v_id, 'identity_id', p_identity, 'session_id', p_session_id, 'expires_at', p_expires_at);
  perform god_log_and_return(p_request_id, 'create_direction_token', p_actor, v_resp);   -- the digest only in this call's answer
  return v_resp || jsonb_build_object('token_sha256', p_token_sha256);
end $function$;

CREATE OR REPLACE FUNCTION public.propose_god_act(p_operation text, p_rule_codes jsonb, p_subject_kind text, p_subject_id text, p_subject_sha256 text, p_args jsonb, p_direction_token_sha256 text, p_session_id text, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; op record; v_codes text[]; c text; v_args jsonb := coalesce(p_args, '{}'::jsonb); k text;
        v_sha text; v_kind text; s service_identities; t god_direction_tokens; v_unattended boolean := false; v_statement text;
        v_id uuid; v_ref text; v_granter uuid; v_grant_seq bigint; v_applied jsonb; v_input jsonb; v_fixed jsonb;
        v_table boolean := coalesce(p_subject_kind, '') not in ('installation', 'job_route'); v_cause text; v_state text;
begin
  perform set_config('cyberos.god_act_fn', 'propose_god_act', true);   -- the act function of this transaction (N6, P3)
  v_resp := replay(p_request_id, 'propose_god_act', p_actor); if v_resp is not null then return god_act_fn_done(v_resp); end if;
  -- a record's id in its canonical form (lowercase, hyphenated), so the act, its entry and every comparison with an id read from a
  -- table agree (review round 2, H-b); a job route's path and the installation's id stay as named
  if v_table then p_subject_id := coalesce(try_uuid(p_subject_id)::text, p_subject_id); end if;
  if p_actor is null or not is_current_god(p_actor) then
    raise exception 'ERR_FORBIDDEN: [god:not_god_holder] Only a current GOD holder proposes a GOD act.' using errcode = 'P0001';
  end if;
  select * into op from god_operations() o where o.name = p_operation;
  if not found then raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the operation % is not one a GOD act runs', coalesce(p_operation, 'named none') using errcode = 'P0001'; end if;
  -- the rule codes: a set of declared codes, at least one; a code no act sets aside is refused with that code (U-60 A, D-066)
  if p_rule_codes is null or jsonb_typeof(p_rule_codes) <> 'array' or jsonb_array_length(p_rule_codes) = 0
     or exists (select 1 from jsonb_array_elements(p_rule_codes) x where jsonb_typeof(x) <> 'string') then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: name every rule code the act sets aside, at least one' using errcode = 'P0001';
  end if;
  select array_agg(x order by n) into v_codes from (select x, min(n) as n from jsonb_array_elements_text(p_rule_codes) with ordinality e(x, n) group by x) d;
  if cardinality(v_codes) <> jsonb_array_length(p_rule_codes) then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: a rule code is named once' using errcode = 'P0001';
  end if;
  foreach c in array v_codes loop
    -- the three never-set-aside codes of U-60 A and the record raised as literals with their own code, so the schema scan reads
    -- them (review round 7, M1); every other code of the never list (god_never_set_aside(): god.ts GOD_NEVER_SET_ASIDE and
    -- GOD_STATUS_NEVER_CODES; revision v0.26.7, DEC-403) refused below as one no act sets aside
    if c = 'god:not_owner' then
      raise exception 'ERR_FORBIDDEN: [god:not_owner] Only the organization owner grants or revokes GOD, also not by a GOD act.' using errcode = 'P0001';
    elsif c = 'god:statement_not_approved' then
      raise exception 'ERR_FORBIDDEN: [god:statement_not_approved] A GOD act runs only once its approver approves the statement of the risks, naming that statement''s fingerprint.' using errcode = 'P0001';
    elsif c = 'god:god_record_append_only' then
      raise exception 'ERR_FORBIDDEN: [god:god_record_append_only] A GOD record entry is never changed or deleted, also not by a GOD act.' using errcode = 'P0001';
    elsif exists (select 1 from god_never_set_aside() n where n.code = c) then
      raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the rule code % is never set aside by a GOD act', c using errcode = 'P0001';
    end if;
    -- the caller's value after a fixed phrase, so it never takes the error's place (review round 7, L4)
    if not exists (select 1 from god_rule_texts() rt where rt.code = c) then
      raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the rule code % is not declared', c using errcode = 'P0001';
    end if;
  end loop;
  -- only an agent or service identity queues its job by a GOD act (DEC-422). propose_god_act refuses the act of a person here.
  -- No act stays proposed.
  if p_operation = 'queue_inference' and not is_service_user(p_actor) then
    raise exception 'ERR_FORBIDDEN: [god:queue_holder_not_identity] Only an agent or service identity queues an AI job by a GOD act.' using errcode = 'P0001';
  end if;
  -- the subject: of the operation's kind, its digest as the holder saw it
  if op.subject_kind is not null and p_subject_kind is distinct from op.subject_kind then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the operation % acts on a record of kind %', p_operation, op.subject_kind using errcode = 'P0001';
  end if;
  -- a delete names a record: the installation and a job route are none (review round 1, L2)
  if op.change = 'delete' and p_subject_kind in ('installation', 'job_route') then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the operation % deletes a record; the installation and a scheduled job are no record', p_operation using errcode = 'P0001';
  end if;
  -- who is S (revision v0.26.3, DEC-370; DEC-402): a holding, the owner's record, the agents and credentials they name, the users
  -- row of S, of a holder or of an identity, and for god_change and god_delete the installation settings and the sign-in handovers,
  -- a users id and an address other than the account's own; a delete whose dependents include one. Never set aside.
  v_cause := god_not_owner_cause(p_operation, p_subject_kind, p_subject_id, v_args);
  if v_cause is not null then
    perform god_raise_not_owner(v_cause);
  end if;
  -- an operation on the actor's own record (no id argument on users): its subject is the holder (DEC-385 S2)
  if p_subject_kind = 'users' and op.id_arg is null and p_subject_id is distinct from p_actor::text then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the operation % acts on its actor''s own record; name the holder as its subject', p_operation using errcode = 'P0001';
  end if;
  -- the arguments: the operation's own parameters, never its actor, its request, its subject, its kind or a fixed argument
  if jsonb_typeof(v_args) <> 'object' then raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the arguments are an object' using errcode = 'P0001'; end if;
  select x.fixed into v_fixed from god_operation_extras() x where x.name = p_operation;
  for k in select jsonb_object_keys(v_args) loop
    if k in ('p_actor', 'p_request_id', coalesce(op.id_arg, ''), coalesce(op.kind_arg, '')) or coalesce(v_fixed ? k, false) or op.fn is null
       or not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                       where n.nspname = 'public' and p.proname = op.fn and k = any(p.proargnames)) then
      raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the argument % is not one of %', k, p_operation using errcode = 'P0001';
    end if;
  end loop;
  -- an override names the rule it records among the act's codes (review round 3, L3); record_override checks it again when applied
  if p_operation = 'record_override' and not coalesce(v_args->>'p_rule' = any(v_codes), false) then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the rule an override records is among the act''s rule codes' using errcode = 'P0001';
  end if;
  -- the operation's input: its arguments, and each record its effect depends on with its content digest (DEC-385 S2)
  v_input := god_operation_input(p_operation, v_args, p_subject_id);
  -- a record of a declared kind is named by its id; the installation by its fixed id; a job route by its path
  v_sha := god_act_subject_sha256(p_operation, p_subject_kind, p_subject_id, v_input);
  if v_sha is null then raise exception 'ERR_NOT_FOUND: [core:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  -- the digest as the holder saw it, for every kind: the installation's that of the act's inputs, a job route's its path's (M1)
  if p_subject_sha256 is distinct from v_sha then
    raise exception 'ERR_STALE: [god:subject_stale] The subject fingerprint does not match the record as it is now. Detail: the subject fingerprint does not match the record as it is now; read it again' using errcode = 'P0001';
  end if;
  -- directed or unattended (REQ-GOD-09): decided by facts the agent cannot set
  select kind into v_kind from users where id = p_actor;
  if v_kind = 'service' then
    select * into s from service_identities where user_id = p_actor;
    v_unattended := s.unattended;
    if v_unattended then
      if p_direction_token_sha256 is not null or p_session_id is not null then
        raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: this identity runs unattended, where no person directs the session; it carries no direction token' using errcode = 'P0001';
      end if;
    else
      select * into t from god_direction_tokens d
       where d.token_sha256 = p_direction_token_sha256 and d.identity = p_actor and d.session_id = p_session_id;
      if not found then
        raise exception 'ERR_FORBIDDEN: [god:direction_missing] An act of an agent that does not run unattended needs a valid direction token a signed-in person created for this session.' using errcode = 'P0001';
      end if;
      -- the token's state, from the one function that gives it (revision v0.26.8): the detail names the state
      v_state := direction_token_state(t.id);
      if v_state is distinct from 'valid' then
        raise exception 'ERR_FORBIDDEN: [god:direction_missing] An act of an agent that does not run unattended needs a valid direction token a signed-in person created for this session. Detail: the direction token is %', v_state using errcode = 'P0001';
      end if;
    end if;
  elsif p_direction_token_sha256 is not null or p_session_id is not null then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: a direction token goes with an act of an agent; a person approves their own act' using errcode = 'P0001';
  end if;
  if v_unattended then perform pg_advisory_xact_lock(hashtextextended('god:record', 0)); end if;   -- the GOD record's lock first
  -- the holding as it is now, under the lock for an act applied here (review round 1, L1)
  v_ref := god_holding_ref(p_actor);
  if v_ref is null then
    raise exception 'ERR_FORBIDDEN: [god:not_god_holder] Only a current GOD holder proposes a GOD act.' using errcode = 'P0001';
  end if;
  -- an act applied at once is applied only if it names core:maintenance during an open window: maintenance_guard's own refusal,
  -- before any write (DEC-387)
  if v_unattended and not ('core:maintenance' = any(v_codes)) then perform maintenance_guard(); end if;
  if v_unattended then
    -- the subject's row next, then its digest read again: what the standing statement covers is the record as it is now (M1).
    -- FOR NO KEY UPDATE for any operation but a delete, FOR UPDATE for a delete (review rounds 2, M-A, and 3, L1 and M3)
    if v_table then
      execute format('select 1 from public.%I where id = $1 for ' || case when op.change = 'delete' then 'update' else 'no key update' end,
                     p_subject_kind) using try_uuid(p_subject_id);
    end if;
    v_input := god_operation_input(p_operation, v_args, p_subject_id);
    v_sha := god_act_subject_sha256(p_operation, p_subject_kind, p_subject_id, v_input);
    if v_sha is null then raise exception 'ERR_NOT_FOUND: [core:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;   -- deleted between the reads (L-d)
    if v_sha is distinct from p_subject_sha256 then
      raise exception 'ERR_STALE: [god:subject_stale] The subject fingerprint does not match the record as it is now. Detail: the subject fingerprint does not match the record as it is now; read it again' using errcode = 'P0001';
    end if;
  end if;
  v_statement := god_statement(p_actor, p_operation, v_codes, p_subject_kind, p_subject_id, v_sha, v_args, t.person, v_unattended, v_input);
  insert into god_acts (holder, holder_ref, operation, args, rule_codes, subject_kind, subject_id, subject_sha256, statement, statement_sha256,
                        direction_token, session_id, directing_user_id, unattended, request_id, operation_input)
    values (p_actor, v_ref, p_operation, v_args, v_codes, p_subject_kind, p_subject_id, v_sha, v_statement,
            encode(sha256(convert_to(v_statement, 'UTF8')), 'hex'), t.id, t.session_id, t.person, v_unattended, p_request_id, v_input)
    returning id into v_id;
  v_resp := jsonb_build_object('status', 'proposed', 'act_id', v_id, 'state', 'proposed', 'operation', p_operation, 'rule_codes', to_jsonb(v_codes),
    'subject_kind', p_subject_kind, 'subject_id', p_subject_id, 'subject_sha256', v_sha, 'statement', v_statement,
    'statement_sha256', encode(sha256(convert_to(v_statement, 'UTF8')), 'hex'),
    'approver_id', case when v_unattended then null else coalesce(t.person, p_actor) end);
  if v_unattended then
    -- applied at once under the standing statement; the approver of record is the granter named in the grant's entry, who approved
    -- that statement, also after a handover or a recovery of the owner role or the end of the granter's admission (revision v0.26.8,
    -- REQ-GOD-09). The entry cites the grant's entry, which carries the standing statement and its digest (REQ-GOD-03, REQ-GOD-04)
    select max(g.seq) into v_grant_seq from god_record g where g.entry_kind = 'grant' and g.subject_kind = 'god_holders' and g.subject_id::text = v_ref;
    select g.granter_id into v_granter from god_record g where g.seq = v_grant_seq;
    if v_granter is null then select h.granted_by into v_granter from god_holders h where h.id::text = v_ref; end if;   -- a holding with no grant entry of its own
    v_applied := god_apply_act(v_id, v_granter, v_grant_seq);
    v_resp := v_resp || (v_applied - 'result');
    perform god_log_and_return(p_request_id, 'propose_god_act', p_actor, v_resp);   -- the operation's result only in this call's answer
    return god_act_fn_done(v_resp || jsonb_build_object('result', v_applied->'result'));
  end if;
  return god_act_fn_done(god_log_and_return(p_request_id, 'propose_god_act', p_actor, v_resp));
end $function$;

CREATE OR REPLACE FUNCTION public.approve_god_act(p_act uuid, p_statement_sha256 text, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; a god_acts; op record; v_approver uuid; v_applied jsonb; v_sha text; v_input jsonb; v_state text;
begin
  perform set_config('cyberos.god_act_fn', 'approve_god_act', true);   -- the act function of this transaction (N6, P3)
  v_resp := replay(p_request_id, 'approve_god_act', p_actor); if v_resp is not null then return god_act_fn_done(v_resp); end if;
  perform pg_advisory_xact_lock(hashtextextended('god:record', 0));      -- the GOD record's lock first (ADR-016 point 3)
  select * into a from god_acts where id = p_act for update;
  if not found then raise exception 'ERR_NOT_FOUND: [core:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  v_approver := coalesce(a.directing_user_id, a.holder);
  -- not the act's holder, approver or S: nothing disclosed (DEC-160), the code in the message only (revision v0.26.7, DEC-399)
  if p_actor is null or (p_actor is distinct from v_approver and p_actor is distinct from a.holder and not is_org_admin(p_actor)) then
    raise exception 'ERR_NOT_FOUND: [god:not_act_party] Only a GOD act''s holder, its approver and the organization owner see the act.' using errcode = 'P0002';
  end if;
  if a.state <> 'proposed' then
    raise exception 'ERR_CONFLICT: [god:act_not_proposed] Only a proposed GOD act is approved or cancelled. Detail: this GOD act is %; only a proposed act is approved', a.state using errcode = 'P0001';
  end if;
  if p_actor is distinct from v_approver or not is_admitted(p_actor) then
    raise exception 'ERR_FORBIDDEN: [god:statement_not_approved] A GOD act runs only once its approver approves the statement of the risks, naming that statement''s fingerprint. Its approver approves it, signed in themselves.' using errcode = 'P0001';
  end if;
  if p_statement_sha256 is distinct from a.statement_sha256 then
    raise exception 'ERR_UNPROCESSABLE: [god:statement_not_approved] A GOD act runs only once its approver approves the statement of the risks, naming that statement''s fingerprint. The fingerprint named is not this statement''s.' using errcode = 'P0001';
  end if;
  -- a directed act's token is valid at the approval too (revision v0.26.8): refused, the act stays proposed, and the organization owner
  -- may cancel it. The GOD record's lock, held here, serializes this check with a revocation, an end of admission and a change of
  -- the identity's answerable person
  if a.direction_token is not null then
    v_state := direction_token_state(a.direction_token);
    if v_state is distinct from 'valid' then
      raise exception 'ERR_FORBIDDEN: [god:direction_missing] An act of an agent that does not run unattended needs a valid direction token a signed-in person created for this session. Detail: the direction token is %', v_state using errcode = 'P0001';
    end if;
  end if;
  -- during an open window an act not naming core:maintenance is refused, writing nothing and leaving it proposed (DEC-387)
  if not ('core:maintenance' = any(a.rule_codes)) then perform maintenance_guard(); end if;
  select * into op from god_operations() o where o.name = a.operation;
  -- the subject's row, after the GOD record's lock and the act's (review round 1, M1): FOR UPDATE for a delete, FOR NO KEY UPDATE
  -- for any other operation (review rounds 2, M-A, and 3, L1 and M3); the installation and a job route are no row
  if a.subject_kind not in ('installation', 'job_route') then
    execute format('select 1 from public.%I where id = $1 for ' || case when op.change = 'delete' then 'update' else 'no key update' end,
                   a.subject_kind) using a.subject_id::uuid;
  end if;
  -- the operation's input as it is now: a record it depends on changed since the proposal makes the act stale (DEC-385 S2)
  v_input := god_operation_input(a.operation, a.args, a.subject_id);
  v_sha := god_act_subject_sha256(a.operation, a.subject_kind, a.subject_id, v_input);
  -- the holding, the subject, the operation's input and the statement as they are now (spec section 6, REQ-GOD-05): changed since
  -- the statement, the act is stale and nothing else changes (review rounds 3, M1 and M3, and 4, M-1)
  if god_holding_ref(a.holder) is distinct from a.holder_ref or v_sha is null or v_sha is distinct from a.subject_sha256
     or v_input is distinct from a.operation_input
     or god_not_owner_cause(a.operation, a.subject_kind, a.subject_id, a.args) is not null   -- came under who is S since the proposal (DEC-370)
     or god_statement(a.holder, a.operation, a.rule_codes, a.subject_kind, a.subject_id, v_sha, a.args,
                      a.directing_user_id, a.unattended, v_input) is distinct from a.statement then
    update god_acts set state = 'stale', decided_at = now() where id = p_act;
    return god_act_fn_done(god_log_and_return(p_request_id, 'approve_god_act', p_actor, jsonb_build_object('status', 'stale', 'act_id', p_act,
      'state', 'stale', 'reason', 'statement_stale')));
  end if;
  v_applied := god_apply_act(p_act, p_actor, null);
  perform god_log_and_return(p_request_id, 'approve_god_act', p_actor, v_applied - 'result');   -- the operation's result only in this answer
  return god_act_fn_done(v_applied);
end $function$;

CREATE OR REPLACE FUNCTION public.cancel_god_act(p_act uuid, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; a god_acts;
begin
  perform set_config('cyberos.god_act_fn', 'cancel_god_act', true);   -- the act function of this transaction (N6, P3)
  v_resp := replay(p_request_id, 'cancel_god_act', p_actor); if v_resp is not null then return god_act_fn_done(v_resp); end if;
  select * into a from god_acts where id = p_act for update;
  if not found then raise exception 'ERR_NOT_FOUND: [core:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  if p_actor is null or (p_actor is distinct from a.holder and p_actor is distinct from a.directing_user_id and not is_org_admin(p_actor)) then
    raise exception 'ERR_NOT_FOUND: [god:not_act_party] Only a GOD act''s holder and the person directing it cancel the act, and the organization owner a directed act whose direction token is no longer valid.' using errcode = 'P0002';
  end if;
  -- the organization owner, who sees every act, cancels one they do not hold or direct only when it is directed and its token is no
  -- longer valid (revision v0.26.8): the token's state from the one function that gives it
  if p_actor is distinct from a.holder and p_actor is distinct from a.directing_user_id
     and (a.direction_token is null or direction_token_state(a.direction_token) = 'valid') then
    raise exception 'ERR_FORBIDDEN: [god:not_act_party] Only a GOD act''s holder and the person directing it cancel the act, and the organization owner a directed act whose direction token is no longer valid.' using errcode = 'P0001';
  end if;
  if a.state <> 'proposed' then
    raise exception 'ERR_CONFLICT: [god:act_not_proposed] Only a proposed GOD act is approved or cancelled. Detail: this GOD act is %; only a proposed act is cancelled', a.state using errcode = 'P0001';
  end if;
  update god_acts set state = 'cancelled', decided_at = now() where id = p_act;
  return god_act_fn_done(god_log_and_return(p_request_id, 'cancel_god_act', p_actor, jsonb_build_object('status', 'cancelled', 'act_id', p_act, 'state', 'cancelled')));
end $function$;

CREATE OR REPLACE FUNCTION public.god_act_view(p_act uuid, p_actor uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare a god_acts; v_approver uuid; v_seq bigint; v_state text;
begin
  select * into a from god_acts where id = p_act;
  if not found then raise exception 'ERR_NOT_FOUND: [core:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  v_approver := case when a.unattended then a.approved_by else coalesce(a.directing_user_id, a.holder) end;
  if p_actor is null or (p_actor is distinct from a.holder and p_actor is distinct from v_approver and not is_org_admin(p_actor)) then
    raise exception 'ERR_NOT_FOUND: [god:not_act_party] Only a GOD act''s holder, its approver and the organization owner see the act.' using errcode = 'P0002';
  end if;
  select g.seq into v_seq from god_record g where g.entry_kind = 'act' and g.act_id = a.id;
  v_state := case when a.direction_token is not null then direction_token_state(a.direction_token) end;   -- revision v0.26.8
  return jsonb_build_object('act_id', a.id, 'state', a.state, 'operation', a.operation, 'rule_codes', to_jsonb(a.rule_codes),
    'subject_kind', a.subject_kind, 'subject_id', a.subject_id, 'subject_sha256', a.subject_sha256,
    'statement', a.statement, 'statement_sha256', a.statement_sha256,
    'holder_id', a.holder, 'holder', god_actor_name(a.holder), 'holder_kind', (select kind from users where id = a.holder),
    'approver_id', v_approver, 'approver', god_actor_name(v_approver), 'directed', a.directing_user_id is not null,
    'session_id', a.session_id, 'unattended', a.unattended, 'approved_by', a.approved_by,
    'created_at', a.created_at, 'decided_at', a.decided_at, 'entry_seq', v_seq, 'direction_token_state', v_state,
    -- each a boolean, never null: an act with no directing person or no approver yet answers false (review round 6, L2)
    -- a directed act is approved only while its token is valid; the organization owner cancels it once the token is not valid
    'can_approve', coalesce(a.state = 'proposed' and p_actor = v_approver and is_admitted(p_actor) and (v_state is null or v_state = 'valid'), false),
    'can_cancel', coalesce(a.state = 'proposed' and (p_actor = a.holder or p_actor = a.directing_user_id
                           or (is_org_admin(p_actor) and v_state is distinct from 'valid' and v_state is not null)), false));
end $function$;

CREATE OR REPLACE FUNCTION public.end_admission(p_user uuid, p_reason text, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_email text; v_admitted timestamptz; v_refusal text; v_decision uuid;
        v_members integer; v_god integer := 0; v_devices integer; v_jobs integer; v_keys integer; h god_holders;
begin
  perform maintenance_guard();
  perform set_config('cyberos.core_write', 'end_admission', true);   -- a declared core writer (0144, ADR-014 point 4)
  v_resp := replay(p_request_id, 'end_admission', p_actor); if v_resp is not null then return v_resp; end if;
  -- who is S, never set aside (revision v0.26.3, DEC-370 B1): ending S's or a holder's admission is S's alone, god:not_owner; any
  -- other person's, the uncoded status-form core:not_owner as before (0147, M3)
  if p_actor is null or not is_org_admin(p_actor) then
    if is_org_admin(p_user) or is_current_god(p_user) then
      raise exception 'ERR_FORBIDDEN: [god:not_owner] Only the organization owner ends the admission of the organization owner or of a GOD holder, also not by a GOD act.' using errcode = 'P0001';
    end if;
    if not god_set_aside('core:not_owner', 'users', p_user) then return jsonb_build_object('status', 'refused', 'reason', 'core:not_owner'); end if;
  end if;
  if p_reason is null or btrim(p_reason) = '' or length(p_reason) > 1000 then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: give the reason for ending this admission (1 to 1000 characters)' using errcode = 'P0001';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('god:record', 0));   -- before the first lock of a row and the first write (0147)
  perform 1 from org_admins where effective_to is null for update;   -- serializes with the owner moves (0110)
  select email, admitted_at into v_email, v_admitted from users where id = p_user for update;
  if not found then raise exception 'ERR_NOT_FOUND: [core:record_missing] The record named does not exist: no such person' using errcode = 'P0001'; end if;
  -- S holds GOD while S (REQ-GOD-01), so no other holder is ever the only one: that refusal no longer arises (SPEC v0.18)
  if v_admitted is not null and is_org_admin(p_user) then   -- S's own admission (DEC-370 B1): hand over the role first
    raise exception 'ERR_FORBIDDEN: [god:not_owner] The organization owner''s own admission is not ended, also not by a GOD act.' using errcode = 'P0001';
  end if;
  v_refusal := case
    when v_admitted is null and not god_set_aside('core:admission_not_current', 'users', p_user) then 'core:admission_not_current'
    when exists (select 1 from approver_assignments a where a.user_id = p_user and a.effective_to is null and is_current_member(a.project_id, p_user))
         and not god_set_aside('core:person_is_approver', 'users', p_user) then 'core:person_is_approver'
    when exists (select 1 from evidence_reviewer_designations e where e.user_id = p_user and e.effective_to is null)
         and not god_set_aside('core:person_is_evidence_reviewer', 'users', p_user) then 'core:person_is_evidence_reviewer'
    -- revision v0.26.8 (REQ-GOD-02): the person answers for an identity that is not retired; S first retires it or gives it another
    -- answerable person. The GOD record's lock, held here, serializes this check with set_answerable_person
    when exists (select 1 from service_identities s where s.answerable_user_id = p_user and s.retired_at is null)
         and not god_set_aside('core:person_is_answerable', 'users', p_user) then 'core:person_is_answerable'
  end;
  if v_refusal is not null then return jsonb_build_object('status', 'refused', 'reason', v_refusal); end if;

  insert into installation_decisions (method, actor_id, email, request_id, reason, subject_user)
    values ('admission-ended', p_actor, v_email, p_request_id, btrim(p_reason), p_user) returning id into v_decision;
  update users set admitted_at = null, admitted_by = null where id = p_user;
  update memberships set effective_to = now(), ended_by = p_actor where user_id = p_user and effective_to is null;
  get diagnostics v_members = row_count;
  for h in update god_holders set effective_to = now(), revoked_by = p_actor where user_id = p_user and effective_to is null returning * loop
    perform god_holding_entry('revocation', 'end_admission', h.user_id, h.granted_by, p_actor, 'god_holders', h.id);   -- REQ-GOD-01
    v_god := v_god + 1;
  end loop;
  update devices set revoked_at = now() where user_id = p_user and revoked_at is null;
  get diagnostics v_devices = row_count;
  perform 1 from inference_jobs where created_by = p_user and status in ('queued', 'claimed') order by id for update;   -- job rows first, as cloud_fail
  update allowance_reservations r set status = 'settled'   -- DEC-323: the server's sends in flight may be at the provider
    from inference_jobs j where r.job_id = j.id and j.created_by = p_user and j.status = 'claimed' and j.device_id is null
     and r.status = 'reserved' and r.amount_usd > 0;
  update inference_jobs set status = 'refused', refusal_reason = 'requester_not_member', expires_at = null, lease_until = null, claim_id = null, completed_at = now()
   where created_by = p_user and status in ('queued', 'claimed');
  get diagnostics v_jobs = row_count;
  update allowance_reservations r set status = 'released', amount_usd = 0
    from inference_jobs j where r.job_id = j.id and j.created_by = p_user and j.status = 'refused' and r.status = 'reserved';
  v_keys := drop_provider_keys(array(select id from provider_keys where owner_kind = 'member' and owner_user = p_user order by id for update),
                               'admission_ended', p_actor, p_request_id);
  v_resp := jsonb_build_object('status', 'ended', 'user_id', p_user, 'decision_id', v_decision, 'memberships_ended', v_members, 'god_revoked', v_god > 0,
                               'devices_revoked', v_devices, 'requests_ended', v_jobs, 'keys_removed', v_keys);
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'end_admission', p_actor, v_resp);
  return v_resp;
end $function$;

CREATE OR REPLACE FUNCTION public.god_never_set_aside()
 RETURNS TABLE(code text)
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  values
    ('god:not_owner'),
    ('god:statement_not_approved'),
    ('god:god_record_append_only'),
    ('god:standing_statement_missing'),
    ('god:statement_stale'),
    ('god:not_god_holder'),
    ('god:direction_missing'),
    ('god:act_not_usable'),
    ('god:not_act_party'),
    ('god:act_not_proposed'),
    ('god:subject_stale'),
    ('god:holder_not_admitted'),
    ('god:statement_not_for_person'),
    ('god:identity_retired'),
    ('god:direction_not_admitted'),
    ('god:not_direction_maker'),
    ('god:identity_unattended'),
    ('god:credential_expired'),
    ('god:queue_holder_not_identity'),
    -- revision v0.26.8 (T-GOD02-09): correct_god_entry, set_answerable_person, revoke_direction_token and create_direction_token
    ('god:not_corrector'),
    ('god:not_answerable_changer'),
    ('god:new_answerable_not_admitted'),
    ('god:not_token_revoker'),
    ('god:direction_expiry_too_far'),
    -- T-GOD02-04c: status-form codes that no declared operation answers, directly or through a function it calls (DEC-403)
    ('core:handover_used'),
    ('core:handover_expired'),
    ('core:handover_verifier'),
    ('sdd:pairing_invalid'),
    ('sdd:pairing_locked'),
    ('sdd:requester_not_member')
$function$;

CREATE OR REPLACE FUNCTION public.god_rule_texts()
 RETURNS TABLE(code text, sentence text, undo text)
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  values
    ('C-10', 'Gate 1 approves a revision only when it is ready: its specification, criteria, plan and tasks complete and its blocking items resolved.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('C-11', 'When the approver contributed to the exact subject of a gate, another project member reviews that exact subject first.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('C-12', 'Acceptance needs every required criterion satisfied by evidence for the exact delivered version, no unresolved blocking finding, and the required review.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('C-26', 'A consequential action needs an authorization for that action.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('C-06-membership', 'This needs an admitted member of the project.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('team:independent_review_missing', 'No independent review of this exact subject is recorded.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('team:independent_review_subject', 'The independent review does not name this subject''s current fingerprint.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('team:independent_review_incomplete', 'Every field of an independent review must be filled, with a report you uploaded and verified for this project.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('team:independent_review_names_actor', 'The independent reviewer''s identity names you; an independent review is by someone else.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('team:not_one_person_case', 'This is only for a package whose case is one person.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('team:other_person_not_member', 'The other counted person must review this subject, and they are not a current member.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('team:no_evidence_reviewer', 'No evidence reviewer is designated for this project.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('team:assessor_not_allowed', 'The case of this package does not allow this person to record its assessments.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('team:proof_not_allowed', 'The case of this package does not allow this person to record the regeneration proof.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('team:removal_lowers_case', 'This removal would lower the case the project''s current members make.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('team:not_owner', 'Only the organization owner may do this: turn "Require full separation" on or off, or remove a member on the organization screen.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('module:module_off', 'This module is off on this installation.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('module:not_owner', 'Only the organization owner switches a module on or off.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('module:stream_not_permitted', 'The module declaration permits this reader to read no module''s events.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('core:not_owner', 'Only the organization owner does this.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('core:not_admitted', 'Only an admitted person does this.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('core:maintenance', 'A write is refused while a maintenance window is open: a restore may be in progress, and a write made during the window can be lost or overwritten by it.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('core:record_immutable', 'This is refused because these records are kept as written: an entry is never deleted, and what it records is never changed. Record a new entry instead.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('core:range_ended_once', 'This is refused because a range of these records is only ever ended, once, and nothing else of it changes. Start a new range instead.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('core:evaluation_missing', 'This is refused because a profile is added and enabled only with its evaluation record: the report path, its SHA-256 and the evaluation date. Add the catalog entry with its evaluation; a profile already in the catalog without one is added again under a new name.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('core:conditions_not_confirmed', 'This is refused because a profile is enabled only once the provider conditions are confirmed as currently shown. Reload the page and confirm them.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('core:statement_not_confirmed', 'This is refused because members'' own keys are allowed only once the statement about their provider accounts is confirmed as currently shown. Reload the page and confirm it.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('core:answerable_not_admitted', 'This is refused because the person who answers for an agent or service identity must be an admitted person. Name an admitted person.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('core:identity_retired', 'This is refused because this agent or service identity is retired, and a retired identity is never used again. Register a new identity instead.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('core:not_project_reader', 'This is refused because only a current member of the project or a GOD holder reads the project''s entries in the GOD record. Ask the organization owner to add you to the project.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('core:catalog_entry_incomplete', 'This is refused because a catalog entry is added only with a name and a model id. Give both.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('core:workstation_runtime', 'This is refused because a workstation profile runs on lmstudio or ollama. Choose one of them, or name a cloud adapter and its endpoint.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('core:workstation_route_local', 'This is refused because a workstation profile''s route class is local. Choose the local route class.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('core:estimate_not_cloud', 'This is refused because only a cloud profile takes an estimated cost per request. Leave the estimate empty for a workstation profile.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('core:tier_not_allowed', 'This is refused because a profile''s tier is T1 or T2: T2 for protected content, T1 for synthetic fixtures. Choose T1 or T2.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('core:member_keys_cloud_only', 'This is refused because members'' own keys are allowed only for a cloud profile. Choose a cloud profile.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('core:removal_cause_member_only', 'This is refused because the cause removed_by_s is only for a member''s key; the organization''s key is removed by its owner. Remove it with the cause removed_by_owner.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('core:run_starter_not_identity', 'This is refused because a run is recorded as started by the scheduler or by an agent or service identity, never by a person. Leave started_by out, or name the agent or service identity that started the run.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('connector:pair_person_only', 'Only a person pairs a workstation; an agent or service identity is its own connector.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('job:scheduler_only', 'Only the scheduler runs a scheduled job.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('inference:identity_unattested', 'A job that needs an attested workstation never runs on an agent or service identity.', 'What the act lets through stays recorded; this act does not undo it.'),
    -- T-GOD02-04c: the SDD module's rule codes, then the core's status-form codes (DEC-398, DEC-403)
    ('sdd:not_approver', 'This is refused because only the project''s designated approver does this. Ask the approver, or ask the organization owner to appoint a new approver.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:not_evidence_reviewer', 'This is refused because only the project''s evidence reviewer records criterion assessments. Ask the evidence reviewer.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:separation_of_duties', 'This is refused because one person does not hold two roles that check each other on one subject: approver, evidence reviewer, contributor, submitter or run creator. Ask another member to do it.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:not_resolver', 'This is refused because only the approver or the member who raised a finding resolves it. Ask one of them.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:not_requester', 'This is refused because only the person who made an AI request cancels it. Ask that person.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:not_uploader', 'This is refused because only the member who staged an upload binds it. Ask that member, or stage the file again.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:not_device_owner', 'This is refused because only the person who paired a workstation acts on it and its confirmations. Ask that person.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:not_delivery_owner', 'This is refused because only the delivery''s creator, the submitters of its versions and the people they declared add a version to it. Start a new delivery instead.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:person_not_admitted', 'This is refused because the person named must be an admitted person, not an agent or service identity. Name an admitted person.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:person_not_member', 'This is refused because the person named must be a current member of the project. Add the person to the project first.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:subject_changed', 'This is refused because the record changed after it was read: its fingerprint no longer matches. Reload it and try again.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:revision_not_ready', 'This is refused because the revision is not ready. Mark it ready first.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:deciding_checks_missing', 'This is refused because a generation contract names at least one approved deciding check. Name the approved deciding checks.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:revision_not_approved', 'This is refused because only a revision that passed Gate 1 is used here. Use the approved revision.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:revision_decided', 'This is refused because the revision is already decided and takes no new contribution. Declare it on a new revision.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:revision_superseded', 'This is refused because a newer approved revision exists. Work from the current approved revision.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:version_superseded', 'This is refused because a later version of this delivery exists. Use the latest version.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:attribution_missing', 'This is refused because no accountable contributor is declared. Declare the contribution first.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:criterion_not_in_revision', 'This is refused because the criterion named is not in the revision this work implements. Name a criterion of that revision.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:task_not_in_revision', 'This is refused because the task named is not in the approved revision. Name a task of that revision.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:not_of_this_package', 'This is refused because the record named belongs to another package. Name a record of this package.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:run_not_named', 'This is refused because the run cited is not one this delivered version names. Cite a run the version names.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:run_output_mismatch', 'This is refused because the run produced another output than the delivered version. Name the runs that produced this version.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:runs_out_of_scope', 'This is refused because runs of the delivered output worked on tasks outside the approved revision and are not acknowledged. Acknowledge each such run.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:acknowledgement_not_needed', 'This is refused because the runs named need no acknowledgement: only uncounted out-of-scope runs of the delivered output are acknowledged. Leave them out.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:generated_scope_missing', 'This is refused because a Gate 2 decision states its generated scope. State the changed units and the coverage-inventory version checked.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:generated_scope_mismatch', 'This is refused because the generated scope stated does not match the coverage inventory. State it as the inventory shows.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:coverage_changed', 'This is refused because the coverage inventory changed after the version that was checked. Check the generated scope against the current version.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:not_accepted', 'This is refused because the delivered version has not been accepted at Gate 2. Use an accepted delivered version.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:nothing_to_reconcile', 'This is refused because the capability has no open overlap to reconcile. Reload the capability''s state.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:contract_mismatch', 'This is refused because the run''s proof names another generation contract. Record the run against its own contract.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:inputs_undeclared', 'This is refused because the run used inputs the generation contract does not declare, or changed them. Use only the declared inputs.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:checks_mismatch', 'This is refused because the results do not report exactly the approved deciding checks. Report each approved check.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:evidence_incomplete', 'This is refused because evidence that binds an attachment names its performer and observation time, and the version''s output digest. Give them.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:attachment_not_bound', 'This is refused because the attachment named is not bound to this project. Upload and bind it first.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:upload_expired', 'This is refused because the upload intent expired. Stage the attachment again.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:upload_limit', 'This is refused because a member has at most 20 open upload intents in a project. Bind some, or let them expire.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:attachment_too_large', 'This is refused because an attachment is at most 100 MB. Use a smaller file.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:attachment_type', 'This is refused because this attachment type is not allowed. Use an allowed type.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:object_tombstoned', 'This is refused because the stored file was tombstoned in this project. Upload a new file.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:device_revoked', 'This is refused because the workstation was revoked. Pair it again.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:statement_not_affirmed', 'This is refused because a workstation confirmation affirms each of its statements. Affirm every statement.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:attestation_too_long', 'This is refused because a workstation confirmation is valid for at most 30 days. Give an earlier expiry.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:assurance_below_required', 'This is refused because the result''s assurance is below what this job needs. Run the job on a workstation that meets it.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:attestation_lapsed', 'This is refused because the workstation''s confirmation lapsed. Confirm the workstation again.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:adapter_not_enabled', 'This is refused because this toolkit export is not enabled for the project. Ask the approver to enable it.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:adapter_incompatible', 'This is refused because the toolkit export is not compatible with the declared configuration. Change the configuration or the version.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:adapter_pinned', 'This is refused because the project is pinned to another toolkit export version; a version changes only through a migration. Dry-run a migration first.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:adapter_config_changed', 'This is refused because the toolkit export''s configuration changed. Save the configuration again and retry.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:adapter_not_configured', 'This is refused because this toolkit export was never configured for the project. Configure it first.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:dry_run_missing', 'This is refused because no successful dry-run is recorded for this migration. Dry-run first.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:dry_run_stale', 'This is refused because the configuration or the dry-run changed after the dry-run was recorded. Dry-run again.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:no_migration', 'This is refused because there is no applied migration to roll back. Nothing needs to be done.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:projection_invalid', 'This is refused because the projection failed validation and nothing was published. Correct the projection and record it again.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:work_paused', 'This is refused because implementation of this package is paused. Ask the approver to resume it.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:handoff_continued', 'This is refused because a later handoff already continues from this one. Continue from the latest handoff.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:approver_removal', 'This is refused because the current approver is not removed. Appoint another approver first.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:proposal_decided', 'This is refused because the proposal is already applied or discarded. Ask for a new proposal.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:question_not_current', 'This is refused because this is not the conversation''s current question. Answer the current question.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:manual_source_only', 'This is refused because a person records only manual content here; AI output comes only from the connector. Record it as manual.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:finding_state', 'This is refused because the finding is already in that state, and a resolution is never changed. Reload the finding.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:override_other_subject', 'This is refused because the override was recorded on another subject. Record an override on this subject.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:override_not_for_gate', 'This is refused because the override''s rule does not apply to this gate. Use a rule this gate honours.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:profile_not_enabled', 'This is refused because only a profile the organization owner has enabled is selected. Ask the owner to enable it.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:job_ended', 'This is refused because the AI job already ended. Nothing needs to be done.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:request_in_flight', 'This is refused because an AI request for this conversation is already waiting or running. Cancel it, or wait for it to finish.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:archive_imported', 'This is refused because this archive was already imported into this project. Nothing needs to be done.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:provenance_missing', 'This is refused because the archive''s export is not recorded here. State where the archive came from.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:record_immutable', 'This is refused because these records are kept as written: an entry is never deleted, and what it records is never changed. Record a new entry instead.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:range_ended_once', 'This is refused because a range of these records is only ever ended, once, and nothing else of it changes. Start a new range instead.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:status_forward_only', 'This is refused because a revision''s status only moves forward. Create a new revision instead.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:ai_paused', 'This is refused because AI is paused for this project. Ask the approver to resume it.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:profile_unavailable', 'This is refused because the AI profile is not enabled or not selected for this project. Choose an enabled profile of the project.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:key_invalid', 'This is refused because the provider refused the stored key. Save a new key.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:allowance_cap', 'This is refused because the period''s AI allowance would be exceeded. Wait for the next period, or ask the owner for a larger allowance.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('core:not_key_owner', 'This is refused because only the key''s owner removes a member''s key, and only the organization owner removes the organization''s key. Ask that person.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('core:admission_not_current', 'This is refused because the person named is not admitted, so there is no admission to end. Nothing needs to be done.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('core:person_is_approver', 'This is refused because the person is a project''s current approver. Appoint another approver first.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('core:person_is_evidence_reviewer', 'This is refused because the person is a project''s evidence reviewer. Designate another evidence reviewer first.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('core:person_is_answerable', 'This is refused because the person answers for an agent or service identity that is not retired. Give the identity another answerable person, or retire it, first.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('core:member_keys_not_allowed', 'This is refused because members'' own keys are not allowed for this profile. Ask the organization owner to allow them.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('core:recovery_replaced', 'This is refused because the pending owner recovery is not the one shown. Reload the page.', 'What the act lets through stays recorded; this act does not undo it.')
$function$;

CREATE OR REPLACE FUNCTION public.god_change_refused_kinds()
 RETURNS text[]
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  select array['service_identities', 'installation_settings', 'shell_handovers', 'service_identity_answerable_changes']
$function$;

-- whether an override act or a direction token names the person: as holder, directing person or approver, or as the token's person
-- or its revoker (review of 7977ca3a9, database L-1)
create or replace function god_user_in_acts(p_user uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select p_user is not null and (exists (select 1 from god_acts a where p_user in (a.holder, a.directing_user_id, a.approved_by))
    or exists (select 1 from god_direction_tokens t where p_user in (t.person, t.revoked_by)))
$$;
revoke execute on function god_user_in_acts(uuid) from public, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.god_not_owner_cause(p_operation text, p_kind text, p_id text, p_args jsonb)
 RETURNS text
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare op record; v_id uuid := try_uuid(p_id); v_fields jsonb := coalesce(p_args->'p_fields', '{}'::jsonb); d jsonb;
        v_addr text;
begin
  select * into op from god_operations() o where o.name = p_operation;
  if op.name is null or op.change not in ('change', 'delete') then
    return null;
  end if;
  if p_kind = any(god_owner_record_kinds()) then return 'holding-record'; end if;
  if p_operation in ('god_change', 'god_delete') then
    if p_kind = 'service_identities' then return 'holding-record'; end if;
    if p_kind = 'installation_settings' then return 'owner-settings'; end if;
    if p_kind = 'shell_handovers' then return 'sign-in-handover'; end if;
    if p_kind = 'service_identity_answerable_changes' then return 'answerable-change'; end if;   -- revision v0.26.8
  end if;
  -- admit_user as an act admits only an auth.users account, under that account's own address (revision v0.26.3)
  if p_operation = 'admit_user' then
    v_addr := god_sign_in_address(v_id);
    if v_addr is null or lower(btrim(coalesce(p_args->>'p_email', ''))) is distinct from v_addr
       or exists (select 1 from users u where u.id = v_id and lower(btrim(coalesce(u.email, ''))) is distinct from v_addr) then
      return 'admission-account';
    end if;
  end if;
  if p_kind = 'users' and p_operation = 'god_change' then
    if v_fields ? 'id' then return 'user-id'; end if;
    if v_fields ? 'email' then
      v_addr := god_sign_in_address(v_id);
      if v_addr is null or jsonb_typeof(v_fields->'email') <> 'string' or v_fields->>'email' is distinct from v_addr then
        return 'user-email';
      end if;
      -- a change of the email alone, to the account's own address, is allowed on any person's row, S's and a holder's included
      if (select count(*) from jsonb_object_keys(v_fields)) = 1 then return null; end if;
    end if;
  end if;
  if p_kind = 'users' and god_is_owner_row(v_id) then return 'owner-row'; end if;
  -- a person whom an act or a direction token names: those records are never deleted, so the delete would break them (review of
  -- 7977ca3a9, database L-1)
  if p_kind = 'users' and p_operation = 'god_delete' and god_user_in_acts(v_id) then return 'act-party'; end if;
  -- a delete whose dependents include a refused row
  if p_operation = 'god_delete' and v_id is not null and god_kind_named(p_kind) then
    for d in select x from jsonb_array_elements(god_dependents(p_kind, v_id)) x loop
      if d->>'kind' = any(god_owner_record_kinds() || god_change_refused_kinds())
         or (d->>'kind' = 'users' and (god_is_owner_row(try_uuid(d->>'key')) or god_user_in_acts(try_uuid(d->>'key')))) then
        return 'dependent';
      end if;
    end loop;
  end if;
  return null;
end $function$;

CREATE OR REPLACE FUNCTION public.god_not_owner_cause_text(p_cause text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  select case p_cause
    when 'holding-record' then 'A holding, the organization owner''s record and the agents and credentials they name change only through a grant, a revocation, a retirement or the end of an admission, also not by a GOD act.'
    when 'owner-settings' then 'The installation settings hold the first owner''s address and the pending owner recovery, and they are not changed or deleted, also not by a GOD act.'
    when 'sign-in-handover' then 'A sign-in handover starts a session as the person it names, and it is not changed or deleted, also not by a GOD act.'
    when 'owner-row' then 'The record of the organization owner, of a GOD holder or of an agent or service identity is not changed or deleted, except a person''s address to their own sign-in address, also not by a GOD act.'
    when 'user-id' then 'A person''s id is never changed, also not by a GOD act.'
    when 'user-email' then 'A person''s address changes only to that account''s own sign-in address, also not by a GOD act.'
    when 'admission-account' then 'Only a signed-in account is admitted, under that account''s own sign-in address, also not by a GOD act.'
    when 'act-party' then 'A GOD act or a direction token names this person. Nobody changes or deletes those records, so this person''s record is not deleted, also not by a GOD act.'
    when 'answerable-change' then 'A change of the person who answers for an agent or service identity is kept as written, and it is not changed or deleted, also not by a GOD act.'
    when 'dependent' then 'This delete would also delete a record that is not changed or deleted, as the statement names it, also not by a GOD act.'
  end
$function$;

CREATE OR REPLACE FUNCTION public.god_raise_not_owner(p_cause text)
 RETURNS void
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
begin
  if p_cause = 'holding-record' then raise exception 'ERR_FORBIDDEN: [god:not_owner] A holding, the organization owner''s record and the agents and credentials they name change only through a grant, a revocation, a retirement or the end of an admission, also not by a GOD act.' using errcode = 'P0001'; end if;
  if p_cause = 'owner-settings' then raise exception 'ERR_FORBIDDEN: [god:not_owner] The installation settings hold the first owner''s address and the pending owner recovery, and they are not changed or deleted, also not by a GOD act.' using errcode = 'P0001'; end if;
  if p_cause = 'sign-in-handover' then raise exception 'ERR_FORBIDDEN: [god:not_owner] A sign-in handover starts a session as the person it names, and it is not changed or deleted, also not by a GOD act.' using errcode = 'P0001'; end if;
  if p_cause = 'owner-row' then raise exception 'ERR_FORBIDDEN: [god:not_owner] The record of the organization owner, of a GOD holder or of an agent or service identity is not changed or deleted, except a person''s address to their own sign-in address, also not by a GOD act.' using errcode = 'P0001'; end if;
  if p_cause = 'user-id' then raise exception 'ERR_FORBIDDEN: [god:not_owner] A person''s id is never changed, also not by a GOD act.' using errcode = 'P0001'; end if;
  if p_cause = 'user-email' then raise exception 'ERR_FORBIDDEN: [god:not_owner] A person''s address changes only to that account''s own sign-in address, also not by a GOD act.' using errcode = 'P0001'; end if;
  if p_cause = 'admission-account' then raise exception 'ERR_FORBIDDEN: [god:not_owner] Only a signed-in account is admitted, under that account''s own sign-in address, also not by a GOD act.' using errcode = 'P0001'; end if;
  if p_cause = 'act-party' then raise exception 'ERR_FORBIDDEN: [god:not_owner] A GOD act or a direction token names this person. Nobody changes or deletes those records, so this person''s record is not deleted, also not by a GOD act.' using errcode = 'P0001'; end if;
  if p_cause = 'answerable-change' then raise exception 'ERR_FORBIDDEN: [god:not_owner] A change of the person who answers for an agent or service identity is kept as written, and it is not changed or deleted, also not by a GOD act.' using errcode = 'P0001'; end if;
  if p_cause = 'dependent' then raise exception 'ERR_FORBIDDEN: [god:not_owner] This delete would also delete a record that is not changed or deleted, as the statement names it, also not by a GOD act.' using errcode = 'P0001'; end if;
  raise exception 'ERR_FORBIDDEN: [god:not_owner] Only the organization owner grants or revokes GOD, also not by a GOD act.' using errcode = 'P0001';
end $function$;

CREATE OR REPLACE FUNCTION public.god_kind_names()
 RETURNS jsonb
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  select '{
    "adapter_configs": "toolkit export settings",
    "adapter_migrations": "toolkit export upgrades",
    "allowance_reservations": "AI allowance reservations",
    "answers": "answers to clarification questions",
    "approver_assignments": "approver assignments",
    "assessments": "evidence assessments",
    "assumptions": "assumptions",
    "authorizations": "external work settings",
    "bootstrap_loads": "starting record imports",
    "bootstrap_provenance": "origins of imported starting records",
    "capability_reconciliations": "capability reconciliations",
    "context_selections": "selected context",
    "contributions": "contributions",
    "conversations": "clarification conversations",
    "coverage_units": "source coverage units",
    "decisions": "decisions",
    "deliveries": "deliveries",
    "device_attestations": "workstation confirmations",
    "devices": "workstations",
    "draft_versions": "draft versions",
    "drafts": "drafts",
    "evidence_items": "evidence items",
    "evidence_reviewer_designations": "evidence reviewer designations",
    "export_files": "kept export files",
    "export_runs": "export runs",
    "exports": "exports",
    "finding_resolutions": "finding resolutions",
    "findings": "findings",
    "generation_contracts": "generation contracts",
    "god_holders": "GOD holdings",
    "handoffs": "handoffs for a coding agent",
    "independent_reviews": "independent reviews",
    "inference_jobs": "AI jobs",
    "installation": "the installation",
    "installation_decisions": "installation decisions",
    "installation_settings": "installation settings",
    "lessons": "lessons",
    "maintenance_windows": "maintenance windows",
    "memberships": "project memberships",
    "mirror_parity_runs": "mirror comparison runs",
    "module_switches": "module switches",
    "notice_observations": "notice observations",
    "object_access_log": "the access log of stored files",
    "object_bindings": "attachments",
    "object_mirror_log": "the mirror log of stored files",
    "object_uploads": "stored file uploads",
    "objects": "stored files",
    "org_admins": "organization owner records",
    "org_policy": "organization policy",
    "overrides": "rule overrides",
    "package_revisions": "revisions",
    "packages": "packages",
    "pairing_codes": "workstation pairing codes",
    "person_notice_settings": "notice settings of people",
    "profile_enablements": "AI profile enablements",
    "profiles": "AI profiles",
    "progress_reports": "progress reports",
    "project_profiles": "AI profiles of projects",
    "project_settings": "project settings",
    "projections": "toolkit exports",
    "projects": "projects",
    "proofs": "proofs",
    "proposals": "proposals",
    "provider_key_events": "AI key events",
    "provider_keys": "AI keys",
    "questions": "clarification questions",
    "recovery_claims": "recovery claims",
    "recovery_imports": "recovery imports",
    "release_items": "release items",
    "releases": "releases",
    "request_log": "the request log",
    "review_finding_resolutions": "review finding resolutions",
    "reviews": "reviews",
    "run_manifests": "run manifests",
    "sent_notices": "sent notices",
    "separation_settings": "separation settings",
    "service_credentials": "agent credentials",
    "service_identities": "agent identities",
    "service_identity_answerable_changes": "changes of an agent''s answerable person",
    "shell_handovers": "sign-in handovers",
    "submission_declarations": "delivered version declarations",
    "submission_reviews": "delivered version reviews",
    "submission_runs": "runs named by delivered versions",
    "submissions": "delivered versions",
    "users": "people and agents"
  }'::jsonb
$function$;

CREATE OR REPLACE FUNCTION public.god_statement(p_holder uuid, p_operation text, p_rule_codes text[], p_kind text, p_id text, p_sha256 text, p_args jsonb, p_directing uuid, p_unattended boolean, p_input jsonb)
 RETURNS text
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare op record; v text; c text; d jsonb; v_deps jsonb; v_row jsonb; v_project uuid; v_people text; v_kinds text[]; v_standing text;
        v_route text; v_sid uuid := try_uuid(p_id); v_plan jsonb;
begin
  select * into op from god_operations() o where o.name = p_operation;
  v := 'GOD act: ' || p_operation || ' on '
       || case p_kind when 'installation' then 'the installation' else p_kind || ' ' || p_id end
       || ', proposed by ' || god_statement_label(p_holder) || '.' || E'\n';
  if p_unattended then
    select h.standing_statement_sha256 into v_standing from god_holders h where h.user_id = p_holder and h.effective_to is null;
    v := v || 'Approver: No person directs this session: the person who granted this agent the override right approves it through the standing statement approved at the grant, and it applies at once.'
           || E'\n' || 'Standing statement fingerprint: ' || coalesce(v_standing, 'none') || '.' || E'\n';
  elsif p_directing is not null then
    v := v || 'Approver: The person directing this agent''s session approves it, in their own signed-in session. That person: '
           || god_statement_label(p_directing) || '.' || E'\n';
  else
    v := v || 'Approver: The holder approves it, in their own session.' || E'\n';
  end if;

  v := v || E'\n' || '1. The rules set aside' || E'\n';
  foreach c in array p_rule_codes loop
    v := v || '- ' || c || ': ' || (select rt.sentence from god_rule_texts() rt where rt.code = c) || E'\n';
  end loop;

  v := v || E'\n' || '2. What will change' || E'\n' || op.effect || E'\n';
  if p_kind = 'job_route' then
    select r.effect into v_route from god_job_routes() r where r.path = p_id;
    v := v || v_route || E'\n' || 'Subject: the scheduled job ' || p_id || ', fingerprint ' || p_sha256 || '.' || E'\n';
  elsif p_kind = 'installation' then
    v := v || 'Subject: the installation, fingerprint ' || p_sha256 || '.' || E'\n';
  else
    v := v || 'Subject: ' || p_kind || ' ' || p_id || ', fingerprint ' || p_sha256 || '.' || E'\n';
  end if;
  if p_args <> '{}'::jsonb then v := v || 'With: ' || god_canonical_json(p_args) || E'\n'; end if;   -- the canonical form, on one line
  if jsonb_array_length(coalesce(p_input->'reads', '[]'::jsonb)) > 0 then
    v := v || 'What it depends on, each named with its fingerprint:' || E'\n';
    for d in select x from jsonb_array_elements(p_input->'reads') x loop
      v := v || '- ' || (d->>'kind') || ' ' || god_one_line(coalesce(d->>'id', 'none')) || ': ' || coalesce(d->>'sha256', 'none') || E'\n';
    end loop;
  end if;
  -- an identity's local job that needs an attestation: the act sets the refusal aside, and no connector claims the job
  if p_operation = 'queue_inference' and 'inference:identity_unattested' = any(p_rule_codes) then
    v := v || 'The job needs an attested workstation, and no attestation covers an agent: no connector claims it, so it waits unclaimed and expires.' || E'\n';
  end if;
  if op.change = 'delete' then
    v_plan := god_delete_files(p_kind, v_sid); v_deps := v_plan->'removed';
    if jsonb_array_length(v_deps) = 0 then
      v := v || 'No other record depends on it.' || E'\n';
    else
      v := v || 'Also deleted, each named with its fingerprint:' || E'\n';
      for d in select x from jsonb_array_elements(v_deps) x loop
        v := v || '- ' || (d->>'kind') || ' ' || god_one_line(d->>'key') || ': ' || (d->>'sha256') || E'\n';
      end loop;
    end if;
    if jsonb_array_length(v_plan->'kept') > 0 then
      v := v || 'Kept, because another record still names it, each file with the records that keep it:' || E'\n';
      for d in select x from jsonb_array_elements(v_plan->'kept') x loop
        v := v || '- ' || (d->>'kind') || ' ' || god_one_line(d->>'key') || ': ' || (d->>'sha256') || ', kept by '
               || (select string_agg((k->>'kind') || ' ' || god_one_line(k->>'key'), ', ' order by e.n) from jsonb_array_elements(d->'kept_by') with ordinality e(k, n))
               || E'\n';
      end loop;
    end if;
  end if;

  v := v || E'\n' || '3. Can it be undone' || E'\n' || op.undo || E'\n';
  foreach c in array p_rule_codes loop
    v := v || '- ' || c || ': ' || (select rt.undo from god_rule_texts() rt where rt.code = c) || E'\n';
  end loop;

  -- who and what: the record kinds, and the people (the subject's project's current members, or the person the subject is); the
  -- installation and a job route are read from no table
  if p_kind in ('installation', 'job_route') then
    v_kinds := case when p_kind = 'installation' then array['installation'] else '{}'::text[] end;
  else
    execute format('select to_jsonb(t) from public.%I t where t.id = $1', p_kind) into v_row using v_sid;
    v_project := case when p_kind = 'projects' then v_sid else try_uuid(v_row->>'project_id') end;
    v_kinds := array[p_kind] || coalesce((select array_agg(distinct x->>'kind' order by x->>'kind') from jsonb_array_elements(coalesce(v_deps, '[]'::jsonb)) x), '{}');
  end if;
  -- each kind in plain words (god.ts GOD_RECORD_KIND_NAMES); a kind without one is refused, never written by its table name
  select k into c from unnest(v_kinds) k where not (god_kind_names() ? k) limit 1;
  if c is not null then raise exception '[core:invariant] This would break an internal invariant of the records, which no act changes: the record kind % has no plain name in god_kind_names() (god.ts GOD_RECORD_KIND_NAMES)', c; end if;
  if v_project is not null then
    select 'the current members of the project ' || coalesce(god_quote(p.name), 'named') || ': '
           || coalesce((select string_agg(god_statement_label(m.user_id), ', ' order by god_statement_label(m.user_id))
                          from memberships m where m.project_id = v_project and m.effective_to is null), 'none') into v_people
      from projects p where p.id = v_project;
  elsif p_kind = 'users' then
    v_people := 'the person or identity named: ' || coalesce(god_statement_label(v_sid), 'unknown');
  end if;
  v := v || E'\n' || '4. Who and what it affects' || E'\n'
         || 'Records: ' || coalesce(nullif(array_to_string(array(select distinct god_kind_names()->>k collate "C" from unnest(v_kinds) k order by 1), ', '), ''),
                                    'those the scheduled job writes, as said above') || '.' || E'\n'
         || 'People: ' || coalesce(v_people, 'no project''s members; the installation as a whole') || '.' || E'\n';

  v := v || E'\n' || '5. What the record keeps' || E'\n'
         || 'One entry naming this act, the rules it sets aside, the approver, the holder (for an agent, also the person who granted it the role), the time, the subject by its fingerprint, and this statement with its fingerprint. It keeps no copy of the content.' || E'\n';
  if op.change in ('change', 'delete') then
    v := v || 'The entry also keeps the fingerprint of what was there before, and says that the act deleted the content.' || E'\n';
  end if;
  if op.change = 'delete' then
    v := v || 'What stays: copies already outside the database stay as they are, the backups made before, the mirror of stored files and the exports made before.' || E'\n';
    if p_kind = 'decisions' then v := v || 'The chained copy of this decision in the decision journal stays.' || E'\n'; end if;
  end if;
  return v;
end $function$;

CREATE OR REPLACE FUNCTION public.god_entries_for_project(p_project uuid, p_actor uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if p_actor is null or p_project is null or not (is_current_member(p_project, p_actor) or is_current_god(p_actor)) then
    if not god_set_aside('core:not_project_reader', 'projects', p_project) then raise exception 'ERR_NOT_FOUND: [core:not_project_reader] This is refused because only a current member of the project or a GOD holder reads the project''s entries in the GOD record. Ask the organization owner to add you to the project.' using errcode = 'P0002'; end if;   -- no existence probe (DEC-160), as every project read
  end if;
  -- an entry and each correction that cites it are read together, in the project of the entry and in the project of each subject a
  -- correction names (revision v0.26.8, REQ-GOD-06, REQ-GOD-08): god_entry_groups gives each entry's group and its projects
  return jsonb_build_object('project_id', p_project,
    'entries', coalesce((select jsonb_agg(god_entry_json(g) order by g.seq) from god_record g
                          where g.seq in (select x.seq from god_entry_groups() x where p_project = any(x.projects))), '[]'::jsonb));
end $function$;

CREATE OR REPLACE FUNCTION public.god_record_view(p_actor uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare h record;
begin
  if p_actor is null or not is_current_god(p_actor) then
    raise exception 'ERR_FORBIDDEN: [god:not_god_holder] Only the organization owner and a current GOD holder read the whole GOD record.' using errcode = 'P0001';
  end if;
  select * into h from god_record_head();
  return jsonb_build_object('head', jsonb_build_object('seq', h.seq, 'entry_sha256', h.entry_sha256),
    'can_correct', is_org_admin(p_actor),   -- only the organization owner records a correction (revision v0.26.8)
    'entries', coalesce((select jsonb_agg(god_entry_json(g) order by g.seq) from god_record g), '[]'::jsonb));
end $function$;

CREATE OR REPLACE FUNCTION public.org_admin_view(p_actor uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not is_org_admin(p_actor) then if not god_set_aside('core:not_owner', 'installation', god_installation_id()) then raise exception 'ERR_FORBIDDEN: [core:not_owner] Only the organization owner does this.' using errcode = 'P0001'; end if; end if;
  return jsonb_build_object(
    'pending', coalesce((select jsonb_agg(jsonb_build_object('user_id', u.id, 'email', u.email, 'created_at', u.created_at) order by u.created_at, u.email)
                         from users u where u.kind = 'person' and u.admitted_at is null), '[]'::jsonb),
    'users', coalesce((select jsonb_agg(jsonb_build_object('user_id', u.id, 'email', u.email, 'admitted_at', u.admitted_at,
                         'is_god', is_current_god(u.id), 'is_org_admin', is_org_admin(u.id)) order by u.email)
                       from users u where u.kind = 'person' and u.admitted_at is not null), '[]'::jsonb),
    -- the service identities (0147, REQ-GOD-01, REQ-GOD-02): each an agent, with the person who answers for it, its unattended mark,
    -- its current credential's expiry and whether it holds GOD; a retired one is listed with when it was retired
    'identities', coalesce((select jsonb_agg(jsonb_build_object('user_id', s.user_id, 'name', s.name, 'kind', 'agent',
                         'answerable_user_id', s.answerable_user_id,
                         'answerable_email', (select email from users where id = s.answerable_user_id), 'unattended', s.unattended,
                         'created_at', s.created_at, 'retired_at', s.retired_at,
                         'credential_expires_at', (select c.expires_at from service_credentials c where c.identity = s.user_id and c.ended_at is null),
                         'is_god', is_current_god(s.user_id),
                         'standing_statement_sha256', (select g.standing_statement_sha256 from god_holders g where g.user_id = s.user_id and g.effective_to is null),
                         -- revision v0.26.8 (REQ-GOD-02, REQ-GOD-09): the changes of its answerable person, and its direction tokens with
                         -- their states; beside a token that is not valid, the proposed acts that carry it
                         'answerable_changes', coalesce((select jsonb_agg(jsonb_build_object('change_id', c.id,
                                                 'from_email', (select email from users where id = c.from_user),
                                                 'to_email', (select email from users where id = c.to_user),
                                                 'changed_by_email', (select email from users where id = c.changed_by), 'changed_at', c.changed_at)
                                                 order by c.changed_at desc, c.id)
                                               from service_identity_answerable_changes c where c.identity = s.user_id), '[]'::jsonb),
                         'tokens', coalesce((select jsonb_agg(direction_token_json(t.id) order by t.created_at desc, t.id)
                                    from god_direction_tokens t where t.identity = s.user_id), '[]'::jsonb))
                         order by s.retired_at nulls first, s.name, s.user_id)
                       from service_identities s), '[]'::jsonb),
    -- the projects are SDD's records: read only while SDD is on (0144, review round 2, L3); pending and users are the core's
    'projects', case when module_state('sdd') = 'on' then coalesce((select jsonb_agg(jsonb_build_object('project_id', p.id, 'name', p.name,
                         'approver', (select jsonb_build_object('user_id', a.user_id, 'email', u.email) from approver_assignments a join users u on u.id = a.user_id
                                       where a.project_id = p.id and a.effective_to is null limit 1),
                         'evidence_reviewer', current_evidence_reviewer(p.id),
                         'members', coalesce((select jsonb_agg(jsonb_build_object('user_id', m.user_id, 'email', u.email) order by u.email)
                                     from memberships m join users u on u.id = m.user_id where m.project_id = p.id and m.effective_to is null), '[]'::jsonb),
                         -- 0129 (REQ-TEAM-09): the current members' case and each higher-case package by identifier and reason, never its title
                         'team', (select jsonb_build_object('counted', jsonb_array_length(c->'counted'), 'case', c->>'case',
                                    'full_separation_required', c->'full_separation_required',
                                    'packages', coalesce((select jsonb_agg(e.h - 'title' order by e.n) from jsonb_array_elements(team_higher_packages(p.id)) with ordinality e(h, n)), '[]'::jsonb))
                                  from project_team_case(p.id) c))
                         order by p.created_at, p.id) from projects p), '[]'::jsonb) else '[]'::jsonb end);
end $function$;

CREATE OR REPLACE FUNCTION public.resume_view(p_actor uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_projects jsonb; v_admission jsonb; v_god jsonb := '[]'::jsonb;
begin
  -- the person's projects are SDD's records: read only while SDD is on (0144, review round 2, L3); the admission part is the core's
  if module_state('sdd') = 'on' then
  select coalesce(jsonb_agg(item order by name), '[]'::jsonb) into v_projects from (
    select p.name, jsonb_build_object(
      'project_id', p.id,
      'name', p.name,
      'is_approver', is_current_approver(p.id, p_actor),
      -- 0136 (REQ-DAY-01, T-DAY01-01): the person's roles, who holds the other roles (by name), and the case of the current members
      'is_evidence_reviewer', is_current_evidence_reviewer(p.id, p_actor),
      'approver', (select coalesce(nullif(u.display_name, ''), u.email) from approver_assignments aa join users u on u.id = aa.user_id
                    where aa.project_id = p.id and aa.effective_to is null and is_current_member(p.id, aa.user_id) order by aa.user_id limit 1),
      'evidence_reviewer', (select coalesce(nullif(u.display_name, ''), u.email) from evidence_reviewer_designations e join users u on u.id = e.user_id
                    where e.project_id = p.id and e.effective_to is null and is_current_evidence_reviewer(p.id, e.user_id) order by e.user_id limit 1),
      'project_team_case', project_team_case(p.id)->>'case',
      'waiting', coalesce((select jsonb_agg(w order by w->>'at' desc nulls last) from (
        -- approver: ready revisions without a Gate 1 decision; one with an unresolved blocking finding is blocked, not ready (0084, AC-47)
        select case when ub.n > 0
                 then jsonb_build_object('kind', 'blocked', 'label', 'Blocked — ' || ub.n || ' unresolved blocking finding' || case when ub.n = 1 then '' else 's' end
                        || ' (the raiser or you resolve each): ' || pk.title || ' — revision #' || r.rev,
                        'href', '/projects/' || p.id || '/packages/' || pk.id || '/revisions/' || r.id, 'at', r.ready_at,
                        'subject', pk.title || ' — revision #' || r.rev, 'package', pk.title,
                        'detail', ub.n || ' unresolved blocking finding' || case when ub.n = 1 then '' else 's' end || '; the raiser or you resolve each')
                 else jsonb_build_object('kind', 'decide', 'label', 'Ready for your Gate 1 decision: ' || pk.title || ' — revision #' || r.rev,
                        'href', '/projects/' || p.id || '/packages/' || pk.id || '/revisions/' || r.id, 'at', r.ready_at,
                        'subject', pk.title || ' — revision #' || r.rev, 'package', pk.title, 'detail', null,
                        'team_case', team_case(pk.id)->>'case') end as w   -- 0127 (REQ-TEAM-06): the case Gate 1 will apply
          from package_revisions r join packages pk on pk.id = r.package_id
          cross join lateral (select unresolved_blocking_findings(r.id, r.content_sha256) as n) ub
         where r.project_id = p.id and r.status = 'ready' and is_current_approver(p.id, p_actor) and not revision_out_of_date(r.id)
           and not exists (select 1 from decisions d where d.revision_id = r.id and d.gate = 1)
        union all
        -- approver: reviews recorded on those revisions
        select jsonb_build_object('kind', 'review_recorded', 'label', 'Review recorded by ' || u.email || ' on ' || pk.title || ' — revision #' || r.rev
               || ' (blocking findings: ' || rv.blocking_count || ')',
               'href', '/projects/' || p.id || '/packages/' || pk.id || '/revisions/' || r.id, 'at', rv.created_at,
               'subject', pk.title || ' — revision #' || r.rev, 'package', pk.title, 'detail', 'by ' || u.email || ', blocking findings: ' || rv.blocking_count)
          from reviews rv join package_revisions r on r.id = rv.revision_id join packages pk on pk.id = r.package_id join users u on u.id = rv.reviewer_id
         where r.project_id = p.id and r.status = 'ready' and is_current_approver(p.id, p_actor) and not revision_out_of_date(r.id)
           and not exists (select 1 from decisions d where d.revision_id = r.id and d.gate = 1)
        union all
        -- approver: paused packages
        select jsonb_build_object('kind', 'paused', 'label', 'Paused: ' || pk.title, 'href', '/projects/' || p.id || '/packages/' || pk.id,
               'at', (select max(a.created_at) from authorizations a where a.package_id = pk.id), 'subject', pk.title, 'package', pk.title, 'detail', null)
          from packages pk
         where pk.project_id = p.id and is_current_approver(p.id, p_actor) and current_authorization(pk.id) = 'paused'
        union all
        -- reviewer: ready revisions the current approver contributed to, with no review yet (C-11)
        select jsonb_build_object('kind', 'review_needed', 'label', 'Review needed (approver contributed): ' || pk.title || ' — revision #' || r.rev,
               'href', '/projects/' || p.id || '/packages/' || pk.id || '/revisions/' || r.id, 'at', r.ready_at,
               'subject', pk.title || ' — revision #' || r.rev, 'package', pk.title, 'detail', 'the project approver contributed to it')
          from package_revisions r join packages pk on pk.id = r.package_id
         where r.project_id = p.id and r.status = 'ready' and not is_current_approver(p.id, p_actor) and not revision_out_of_date(r.id)   -- 0109
           and exists (select 1 from contributions c join approver_assignments aa on aa.user_id = c.human_id and aa.project_id = p.id and aa.effective_to is null
                        where c.revision_id = r.id)
           and not exists (select 1 from reviews rv where rv.revision_id = r.id)
        union all
        -- approver: latest submissions ready for a Gate 2 decision (current revision, no acceptance blocker, review present if required)
        select jsonb_build_object('kind', 'accept', 'label', 'Ready for your Gate 2 decision: ' || dl.title || ' — version ' || s.version,
               'href', '/projects/' || p.id || '/packages/' || s.package_id || '/deliveries/' || dl.id, 'at', s.created_at,
               'subject', dl.title || ' — version ' || s.version, 'package', pk.title, 'detail', null,
               'team_case', tc.c)   -- 0127 (REQ-TEAM-06): the case Gate 2 will apply
          from submissions s join deliveries dl on dl.id = s.delivery_id join packages pk on pk.id = s.package_id
          cross join lateral (select team_case(s.package_id)->>'case' as c) tc
         where s.project_id = p.id and is_current_approver(p.id, p_actor)
           and s.version = (select max(x.version) from submissions x where x.delivery_id = s.delivery_id)
           and not exists (select 1 from decisions d where d.submission_id = s.id and d.gate = 2)
           and jsonb_array_length(acceptance_blockers(s.id)) = 0
           -- 0127 (REQ-TEAM-03): one person, the independent review of the exact version in place of the own-work review (0109)
           and case when tc.c = 'one' then independent_review_ok('delivery', s.id, s.content_sha256) is not null
                    else (not approver_contributed_to(s.id) or own_review_present(s.id)) end
        union all
        -- reviewer: latest submissions the approver contributed to, with no review yet (C-11 at Gate 2)
        select jsonb_build_object('kind', 'delivery_review_needed', 'label', 'Delivery review needed (approver contributed): ' || dl.title || ' — version ' || s.version,
               'href', '/projects/' || p.id || '/packages/' || s.package_id || '/deliveries/' || dl.id, 'at', s.created_at,
               'subject', dl.title || ' — version ' || s.version, 'package', pk.title, 'detail', 'the project approver contributed to it')
          from submissions s join deliveries dl on dl.id = s.delivery_id join packages pk on pk.id = s.package_id
         where s.project_id = p.id and not is_current_approver(p.id, p_actor)
           and s.version = (select max(x.version) from submissions x where x.delivery_id = s.delivery_id)
           and not exists (select 1 from decisions d where d.submission_id = s.id and d.gate = 2)
           and approver_contributed_to(s.id)
           and not own_review_present(s.id)   -- 0109
        union all
        -- evidence reviewer: latest undecided submissions this actor may assess with a criterion not yet assessed (0084, AC-47)
        select jsonb_build_object('kind', 'assess', 'label', 'Awaiting your assessment (' || ua.n || ' of ' || cardinality(revision_criteria(s.revision_id))
               || ' criteria not assessed): ' || dl.title || ' — version ' || s.version,
               'href', '/projects/' || p.id || '/packages/' || s.package_id || '/deliveries/' || dl.id, 'at', s.created_at,
               'subject', dl.title || ' — version ' || s.version, 'package', pk.title,
               'detail', ua.n || ' of ' || cardinality(revision_criteria(s.revision_id)) || ' criteria not assessed')
          from submissions s join deliveries dl on dl.id = s.delivery_id join packages pk on pk.id = s.package_id
          cross join lateral (select count(*)::integer as n from unnest(revision_criteria(s.revision_id)) c
                               where not exists (select 1 from assessments a where a.submission_id = s.id and a.criterion_id = c)) ua
         -- 0126 (REQ-J01-05, REQ-TEAM-04): on a one-person package the approver records them; assessment_refusal applies the case
         where s.project_id = p.id and (is_current_evidence_reviewer(p.id, p_actor) or team_case(s.package_id)->>'case' = 'one')
           and s.version = (select max(x.version) from submissions x where x.delivery_id = s.delivery_id)
           and not exists (select 1 from decisions d where d.submission_id = s.id and d.gate = 2)
           and assessment_refusal(s.id, p_actor) is null and ua.n > 0
        union all
        -- evidence reviewer: runs the latest version of a delivery names while that version has no Gate 2 decision and no proof that
        -- counts (0141), offered as proof_offered says; the item opens that delivery page (0107, REQ-J05-08, AC-61)
        select jsonb_build_object('kind', 'proof', 'label', 'Run awaiting a proof: ' || rm.kind || ' run ' || left(rm.id::text, 8)
               || coalesce(' for ' || rm.output_commit, '') || ' — ' || nd.title || ' — version ' || nd.version,
               'href', '/projects/' || p.id || '/packages/' || nd.package_id || '/deliveries/' || nd.delivery_id, 'at', rm.created_at,
               'subject', nd.title || ' — version ' || nd.version, 'package', (select x.title from packages x where x.id = nd.package_id),
               'detail', rm.kind || ' run ' || left(rm.id::text, 8) || coalesce(' for ' || rm.output_commit, ''))
          from run_manifests rm
          cross join lateral (select s.id as submission_id, s.package_id, s.delivery_id, s.version, dl.title
                                from submission_runs sr join submissions s on s.id = sr.submission_id join deliveries dl on dl.id = s.delivery_id
                               where sr.run_manifest_id = rm.id
                                 and s.version = (select max(x.version) from submissions x where x.delivery_id = s.delivery_id)
                                 and not exists (select 1 from decisions d where d.submission_id = s.id and d.gate = 2)
                                 -- review round 4 H-1: the newest such version for which proof_offered offers the proof, so a run named
                                 -- by two deliveries still yields the item of the one that awaits it
                                 and proof_offered(rm.id, s.id, p_actor)
                               order by s.created_at desc limit 1) nd
         -- 0126 (REQ-J01-05, REQ-TEAM-04), 0130 (state audit M-1): who may prove is record_proof's rule (proof_write_rule), which
         -- proof_offered asks; the proof awaited, in every case, is the one counted_proof counts (0141)
         where rm.project_id = p.id
           -- 0141 (T-TEAM01-12, DEC-335 answer 12): offered while that version has no proof that counts, by proof_offered (in nd), the
           -- function delivery_view's can_prove calls
        union all
        -- submitter: the latest assessment of each criterion on the latest undecided version of their deliveries (0084, AC-47)
        select jsonb_build_object('kind', 'assessment', 'label', 'Assessment on ' || dl.title || ' — version ' || s.version || ', ' || a.criterion_id || ': '
               || replace(a.verdict, '_', ' ') || ' — ' || left(a.rationale, 120),
               'href', '/projects/' || p.id || '/packages/' || s.package_id || '/deliveries/' || dl.id, 'at', a.created_at,
               'subject', dl.title || ' — version ' || s.version, 'package', pk.title,
               'detail', a.criterion_id || ': ' || replace(a.verdict, '_', ' ') || ' — ' || left(a.rationale, 120))
          from submissions s join deliveries dl on dl.id = s.delivery_id join packages pk on pk.id = s.package_id
          join lateral (select distinct on (x.criterion_id) x.* from assessments x where x.submission_id = s.id order by x.criterion_id, x.version desc) a on true
         where s.project_id = p.id and s.submitter_id = p_actor
           and s.version = (select max(x.version) from submissions x where x.delivery_id = s.delivery_id)
           and not exists (select 1 from decisions d where d.submission_id = s.id and d.gate = 2)
        union all
        -- submitter: findings on the latest undecided version of their deliveries, with their status (0084, AC-47)
        select jsonb_build_object('kind', 'finding', 'label', 'Finding F-' || f.seq || ' (' || replace(f.severity, '_', '-') || ', ' || finding_status(f.id) || ') on '
               || dl.title || ' — version ' || s.version || ': ' || left(f.text, 120),
               'href', '/projects/' || p.id || '/packages/' || s.package_id || '/deliveries/' || dl.id, 'at', f.created_at,
               'subject', dl.title || ' — version ' || s.version, 'package', pk.title,
               'detail', 'F-' || f.seq || ', ' || replace(f.severity, '_', '-') || ', ' || finding_status(f.id) || ': ' || left(f.text, 120))
          from submissions s join deliveries dl on dl.id = s.delivery_id join packages pk on pk.id = s.package_id join findings f on f.submission_id = s.id
         where s.project_id = p.id and s.submitter_id = p_actor
           and s.version = (select max(x.version) from submissions x where x.delivery_id = s.delivery_id)
           and not exists (select 1 from decisions d where d.submission_id = s.id and d.gate = 2)
        union all
        -- member: the current open question of each open conversation they started
        select jsonb_build_object('kind', 'question', 'label', 'Open question: ' || left(q.text, 120),
               'href', '/projects/' || p.id || '/discovery/' || cv.id, 'at', q.created_at,
               'subject', (select d.title from drafts d where d.id = cv.draft_id), 'package', null, 'detail', left(q.text, 120))
          from conversations cv
          join lateral (select * from questions q where q.conversation_id = cv.id and q.status = 'open' order by q.seq limit 1) q on true
         where cv.project_id = p.id and cv.status = 'open' and cv.created_by = p_actor
        union all
        -- member: conflict versions they authored that no later save of theirs on that draft has reconciled
        select jsonb_build_object('kind', 'conflict', 'label', 'Save conflict to reconcile: ' || d.title,
               'href', '/projects/' || p.id || '/drafts/' || d.id, 'at', dv.created_at, 'subject', d.title, 'package', null, 'detail', null)
          from draft_versions dv join drafts d on d.id = dv.draft_id
         where dv.project_id = p.id and dv.kind = 'conflict' and dv.created_by = p_actor
           and not exists (select 1 from draft_versions a where a.draft_id = dv.draft_id and a.kind = 'accepted'
                            and a.created_by = p_actor and a.created_at > dv.created_at)
        union all
        -- member: proposals not yet applied (theirs, or in conversations they started)
        select jsonb_build_object('kind', 'proposal', 'label', 'Proposal not applied (' || pr.status || ')',
               'href', '/projects/' || p.id || '/discovery/' || pr.conversation_id, 'at', pr.created_at,
               'subject', (select d.title from drafts d where d.id = cv.draft_id), 'package', null, 'detail', pr.status)
          from proposals pr join conversations cv on cv.id = pr.conversation_id
         where pr.project_id = p.id and pr.status in ('proposed', 'conflicted')
           and (pr.created_by = p_actor or cv.created_by = p_actor)
        union all
        -- member: readiness blockers on draft revisions they created or contributed to
        select jsonb_build_object('kind', 'blockers', 'label', 'Readiness blockers (' || jsonb_array_length(readiness_blockers(r.content, r.id)) || '): '
               || pk.title || ' — revision #' || r.rev,
               'href', '/projects/' || p.id || '/packages/' || pk.id || '/revisions/' || r.id, 'at', r.created_at,
               'subject', pk.title || ' — revision #' || r.rev, 'package', pk.title,
               'detail', jsonb_array_length(readiness_blockers(r.content, r.id)) || ' readiness blocker' || case when jsonb_array_length(readiness_blockers(r.content, r.id)) = 1 then '' else 's' end)
          from package_revisions r join packages pk on pk.id = r.package_id
         where r.project_id = p.id and r.status = 'draft' and not revision_out_of_date(r.id)   -- 0109
           and (r.created_by = p_actor or exists (select 1 from contributions c where c.revision_id = r.id and c.human_id = p_actor))
           and jsonb_array_length(readiness_blockers(r.content, r.id)) > 0
      ) items), '[]'::jsonb),
      -- member (REQ-J01-06, 0112): each package whose external work is allowed and whose current approved revision has no delivery yet,
      -- as work to hand off or deliver; a separate list, so the items above are as they were
      'in_progress', coalesce((select jsonb_agg(jsonb_build_object('kind', 'deliver', 'label', 'Approved, no delivery yet: ' || pk.title || ' — revision #' || r.rev,
               'href', '/projects/' || p.id || '/packages/' || pk.id,
               'at', (select max(d.decided_at) from decisions d where d.revision_id = r.id and d.gate = 1),
               'subject', pk.title || ' — revision #' || r.rev, 'package', pk.title, 'detail', null,
               -- 0136 (REQ-DAY-03, T-DAY01-01): the latest handoff export and progress report of the package, or null
               'handoff', (select jsonb_build_object('at', h.created_at, 'by', (select email from users where id = h.created_by))
                             from handoffs h where h.package_id = pk.id order by h.created_at desc, h.id desc limit 1),
               'progress', (select jsonb_build_object('status', pr.status, 'at', pr.created_at, 'by', (select email from users where id = pr.created_by))
                             from progress_reports pr where pr.package_id = pk.id order by pr.created_at desc, pr.id desc limit 1)) order by pk.title)
          from packages pk join package_revisions r on r.id = pk.current_approved_revision
         where pk.project_id = p.id and current_authorization(pk.id) = 'active'
           and not exists (select 1 from submissions s where s.package_id = pk.id and s.revision_id = pk.current_approved_revision)), '[]'::jsonb),
      -- each last action links to the record it acted on (0084, REQ-J01-05)
      'recent', coalesce((select jsonb_agg(jsonb_build_object('operation', l.operation, 'at', l.created_at, 'href', record_href(p.id, l.response)) order by l.created_at desc)
                 from (select operation, created_at, response from request_log
                        where actor_id = p_actor and project_id = p.id order by created_at desc limit 5) l), '[]'::jsonb)
    ) as item
    from projects p
    where is_current_member(p.id, p_actor)
  ) s;
  -- revision v0.26.8 (REQ-GOD-09, REQ-J01-06): each GOD act that waits for this person's approval, an SDD item: a directed act only
  -- while its token is valid, and a person holder's own proposed act. The item names the operation and the subject, not a project,
  -- and links to the statement
  select coalesce(jsonb_agg(jsonb_build_object('kind', 'god_act', 'label', 'Approve or cancel the override act: ' || x.subject,
                  'href', '/god/acts/' || x.id, 'at', x.created_at, 'subject', x.subject, 'package', null, 'detail', null)
                  order by x.created_at, x.id), '[]'::jsonb)
    into v_god
    from (select a.id, a.created_at,
                 replace(a.operation, '_', ' ') || ' on ' || coalesce(god_kind_names() ->> a.subject_kind,
                   case when a.subject_kind = 'job_route' then 'a scheduled job' else a.subject_kind end)
                 -- the subject itself: a project by its name, a person by their address, any other record by its id
                 || ' ' || coalesce(case a.subject_kind when 'projects' then (select p.name from projects p where p.id::text = a.subject_id)
                                                        when 'users' then (select u.email from users u where u.id::text = a.subject_id) end,
                                    a.subject_id) as subject
            from god_acts a
           where a.state = 'proposed' and not a.unattended and is_admitted(p_actor)
             and ((a.directing_user_id = p_actor and direction_token_state(a.direction_token) = 'valid')
                  or (a.directing_user_id is null and a.holder = p_actor))) x;
  else
    v_projects := '[]'::jsonb;
  end if;

  -- S (organization admin): signed-in users not yet admitted. Administration data only — no project content (§3).
  if is_org_admin(p_actor) then
    select coalesce(jsonb_agg(jsonb_build_object('kind', 'admission', 'label', 'Signed in, not yet admitted: ' || email, 'at', created_at,
                    'subject', email, 'package', null, 'detail', null)
                    order by created_at), '[]'::jsonb)
      into v_admission from users where kind = 'person' and admitted_at is null;
  else
    v_admission := '[]'::jsonb;
  end if;

  return jsonb_build_object('projects', v_projects, 'admission', v_admission, 'god_acts', v_god);
end $function$;
