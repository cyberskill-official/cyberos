-- CyberOS SDD — schema v0, part 147: service identities and the holding of GOD (T-GOD02-02; spec SPEC v0.18 §26 REQ-GOD-01,
-- REQ-GOD-02, REQ-GOD-03, AC-GOD-01; ADR-016 points 1 and 2; plan §24 and §6 row GOD-01; DEC-248). The number is provisional: it is
-- taken as the next free one at merge (tasks §34). Migrations 0146 to 0149 reach the pilot and main databases under one
-- authorization, never one of them alone (0146's header).
--
-- users.kind            `person` (the default: every existing row) or `service`. A service row has the synthetic, unroutable
--                       email `<id>@service.invalid`, no Supabase Auth account, and is never admitted (users_service_never_admitted),
--                       so it can never sign in, be admitted or be S. Every existing foreign key to users(id) accepts it as an
--                       actor with no column change, so every record an identity writes names it (REQ-GOD-02). Sign-in, admission,
--                       the waiting list and the people lists read persons only: admit_user refuses a service row as it refuses
--                       an unknown person, org_admin_view's waiting list and people list and resume_view's waiting count read
--                       kind = 'person'.
-- service_identities    one row per identity S registers (REQ-GOD-02): its name, the person who answers for it, S's unattended mark
--                       (a scheduled job, REQ-GOD-09; set at registration and never changed), who registered it and when, and
--                       when S retired it. No grant to any client role: read and written only by the functions below.
-- service_credentials   one row per credential: only its SHA-256 (hex) is stored, never the credential, which is shown once by the
--                       route that made it (app/src/domain/identities.ts; 32 random bytes, base64url, after the fixed prefix
--                       `cyos_svc_`); the expiry S sets (required, in the future, no upper bound), and when it ended. At most one
--                       credential of an identity is current (ended_at null). No grant to any client role.
-- register_service_identity, rotate_service_credential, retire_service_identity
--                       S's (`[core:not_owner]` for anyone else). Registration takes a credential's digest from the route and
--                       stores it; rotation ends the current credential at once and stores the new one, and for an identity that
--                       holds GOD appends a `credential` entry, the holding left as it is (review round 2, N4); retirement ends
--                       the credential and any holding, appending a revocation entry for a holding (REQ-GOD-01). Rotation and
--                       retirement take the GOD record's lock before their first write (ADR-016 point 2; revision v0.26.1);
--                       registration writes no holding and no entry, so it takes none. None of them writes the credential's digest
--                       to request_log: the answer of the call that stored it carries the digest (the route shows the credential
--                       only when the digest is its own), the logged answer, which a replay returns, does not (review round 1, L1).
-- resolve_service_credential
--                       the service role's lookup for _lib.ts: the identity, the stored digest (which _lib.ts compares with the
--                       presented one in constant time) and whether the credential is still usable (not ended, not expired,
--                       its identity not retired). It answers nothing for an unknown digest and writes nothing.
-- god_holders           gains standing_statement and standing_statement_sha256 (REQ-GOD-03): both or neither, the digest the
--                       statement's own; a service holder's row carries both (god_holders_service_statement, a trigger, since the
--                       holder's kind is in users). The service role loses insert, update and delete on it (T-GOD02-01 review
--                       round 1, L7): the holding's only writers are the functions below, which always record.
-- grant_god, revoke_god keep their signatures; grant_god gains an overload for an identity with the standing statement. Both refuse
--                       anyone but S `[god:not_owner]`; a grant to an identity without the statement, by either form, is refused
--                       `[god:standing_statement_missing]`; each grant and each revocation that changes a row appends its entry,
--                       the grant to an identity carrying the statement and its digest (REQ-GOD-01, REQ-GOD-03, REQ-GOD-06).
-- is_current_god        S first (S holds GOD while S, REQ-GOD-01), then a current row whose holder is an admitted person or an
--                       identity not retired.
-- move_org_admin        D-065 and proposal 1 supersede DEC-262 for who holds GOD (REQ-GOD-01, REQ-DIST-14): the new S's holding
--                       as S is a `grant` entry with no granter; on a handover and on an owner recovery alike (REQ-DIST-15: every
--                       GOD holding stays as it is until the new owner revokes it; AC-65) the outgoing owner keeps GOD as a holder,
--                       a row of their own (and a `grant` entry) when they held it only as S, and a row they already had stays.
--                       That row's granter is the outgoing S, whose holding as S it carries on in the same act; the entry's
--                       approver is the act's actor (the outgoing S on a handover, the new S at the recovered sign-in).
-- end_admission         0145's definition, taking the GOD record's lock before its first write and appending a revocation entry
--                       when it ends a holding (REQ-GOD-01); its `only-god-holder` refusal is gone: S holds GOD while S, so no
--                       other holder is ever the only one (spec §2 matrix, SPEC v0.18).
-- hand_over_org_admin   0144's definition, taking the GOD record's lock right after the owner lock, before the rows it locks, so
--                       it never waits on end_admission in the other order.
-- org_admin_view        persons only in its waiting list and people list; the identities, each marked an agent, with its holding.
-- [core:not_owner], [core:not_admitted]
--                       the refusals an identity meets for being neither S nor an admitted person raise these declared rule codes
--                       (app/src/domain/god.ts, GOD_CORE_CODES; REQ-GOD-02): every function that refused with a bare or plain
--                       `ERR_FORBIDDEN` after `not is_org_admin(p_actor)` or `not is_admitted(p_actor)` is patched below, its
--                       signature, body and grants otherwise unchanged. A function that answers its refusal as a status
--                       (`{status: 'refused', reason}`) answers the code as its reason, `core:not_owner` or `core:not_admitted`,
--                       which the routes answer as the raised form is answered (review round 1, M3): end_admission,
--                       hand_over_org_admin, cancel_owner_recovery, set_member_keys and save_provider_key (`core:not_admitted`
--                       for an actor not admitted, `core:not_owner` for the organization's key by anyone but S) and
--                       remove_provider_key (`core:not_admitted` for an actor not admitted; an admitted person who is not the
--                       key's owner keeps the uncoded `not_owner` until T-GOD02-04), redefined below
--                       with their signatures and grants unchanged. A refusal that answers not found stays uncoded (DEC-160);
--                       the membership and role refusals come with T-GOD02-04.
-- org_admins            refuses a row naming a service identity, by any writer, the service role's direct write included
--                       (owner_never_service, `[core:not_admitted]`): an identity "can never sign in, be admitted or be S"
--                       (REQ-GOD-02), and the section 2 matrix row quoted below says "the identity is never S" (REQ-DIST-07).
--                       This trigger is not wrapped by god_set_aside and no GOD act sets it aside; the exemption rests on
--                       REQ-GOD-02 and that row and awaits the analyst's decision on REQ-GOD-05, so T-GOD02-04 does not treat
--                       this raise until that is recorded (review round 2, M-a, as corrected in rounds 4 and 5);
--                       tests/god_grants.test.ts checks that owner_never_service calls no god_set_aside.
-- memberships, approver_assignments, evidence_reviewer_designations
--                       refuse a row naming a service identity the same way (role_holder_person_only, `[core:not_admitted]`;
--                       review round 1, L8), a separate trigger function so T-GOD02-04 wraps these three alone: the spec's
--                       section 2 matrix row "Register or retire a service identity; rotate its credential (SPEC v0.18)" reads "S only;
--                       the identity is never S and acts only through the protected operations; holding no membership or
--                       project role is a rule a GOD act may set aside (revision v0.26) [D-065; REQ-GOD-02]" (review round 4, L-d).

-- ---------------------------------------------------------------------------------------------------------------------------------
-- the identity as an actor
alter table users add column kind text not null default 'person' check (kind in ('person', 'service'));
alter table users add constraint users_service_never_admitted check (kind = 'person' or (admitted_at is null and admitted_by is null));

create table service_identities (
  user_id             uuid primary key references users(id),
  name                text not null check (length(btrim(name)) between 1 and 200),
  answerable_user_id  uuid not null references users(id),
  unattended          boolean not null,
  created_by          uuid not null references users(id),
  created_at          timestamptz not null default now(),
  retired_at          timestamptz,
  retired_by          uuid references users(id),
  constraint service_identities_retired check ((retired_at is null) = (retired_by is null))
);
alter table service_identities enable row level security;
revoke all on service_identities from public, anon, authenticated, service_role;

create table service_credentials (
  id                 uuid primary key default gen_random_uuid(),
  identity           uuid not null references service_identities(user_id),
  credential_sha256  text not null unique check (credential_sha256 ~ '^[0-9a-f]{64}$'),
  expires_at         timestamptz not null,
  created_by         uuid not null references users(id),
  created_at         timestamptz not null default now(),
  ended_at           timestamptz,
  constraint service_credentials_expiry check (expires_at > created_at)
);
create unique index service_credentials_one_current on service_credentials (identity) where ended_at is null;
alter table service_credentials enable row level security;
revoke all on service_credentials from public, anon, authenticated, service_role;

-- the kind of a users row never changes: an identity never becomes a person, nor a person an identity
create or replace function users_kind_fixed() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.kind is distinct from old.kind then
    raise exception 'ERR_UNPROCESSABLE: a person never becomes a service identity, nor an identity a person' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger users_kind_fixed before update of kind on users for each row execute function users_kind_fixed();

-- ---------------------------------------------------------------------------------------------------------------------------------
-- the holding
alter table god_holders add column standing_statement text check (standing_statement is null or length(btrim(standing_statement)) between 1 and 20000);
alter table god_holders add column standing_statement_sha256 text check (standing_statement_sha256 ~ '^[0-9a-f]{64}$');
alter table god_holders add constraint god_holders_statement_digest check (
  (standing_statement is null and standing_statement_sha256 is null)
  or standing_statement_sha256 = encode(sha256(convert_to(standing_statement, 'UTF8')), 'hex'));
revoke insert, update, delete on god_holders from service_role;   -- T-GOD02-01 review round 1, L7

create or replace function god_holders_service_statement() returns trigger
language plpgsql set search_path = public as $$
begin
  if (select kind from users where id = new.user_id) = 'service' and new.standing_statement is null then
    raise exception 'ERR_UNPROCESSABLE: [god:standing_statement_missing] A grant of GOD to an agent or service identity needs the standing statement of the risks the organization owner approves with it.' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger god_holders_service_statement before insert on god_holders for each row execute function god_holders_service_statement();

-- S holds GOD while S (REQ-GOD-01); then a current row, of an admitted person or of an identity not retired
create or replace function is_current_god(p_user uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select is_org_admin(p_user)
      or (exists (select 1 from god_holders where user_id = p_user and effective_to is null)
          and (is_admitted(p_user) or exists (select 1 from service_identities where user_id = p_user and retired_at is null)));
$$;

-- one holding's entry (the one writer of the record is append_god_entry; this only shapes the holding's fields)
create or replace function god_holding_entry(p_kind text, p_operation text, p_holder uuid, p_granter uuid, p_approver uuid,
                                             p_subject_kind text, p_subject uuid, p_statement text default null) returns bigint
language sql security definer set search_path = public as $$
  select append_god_entry(p_kind, jsonb_strip_nulls(jsonb_build_object(
    'operation', p_operation, 'holder_id', p_holder, 'holder_kind', (select kind from users where id = p_holder),
    'granter_id', p_granter, 'approver_id', p_approver, 'subject_kind', p_subject_kind, 'subject_id', p_subject,
    'statement', p_statement,
    'statement_sha256', case when p_statement is null then null else encode(sha256(convert_to(p_statement, 'UTF8')), 'hex') end)));
$$;
revoke execute on function god_holding_entry(text, text, uuid, uuid, uuid, text, uuid, text) from public, anon, authenticated, service_role;

-- a grant to a person (the signature kept); to an identity it needs the statement, so it is refused here
create or replace function grant_god(p_user uuid, p_actor uuid, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; v_id uuid;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'grant_god', p_actor); if v_resp is not null then return v_resp; end if;
  if p_actor is null or not is_org_admin(p_actor) then
    raise exception 'ERR_FORBIDDEN: [god:not_owner] Only the organization owner grants or revokes GOD, also not by a GOD act.' using errcode = 'P0001';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('god:record', 0));           -- the GOD record's lock before any write (ADR-016 point 2)
  perform 1 from users where id = p_user for share;                            -- waits for an admission end in flight (0135)
  if exists (select 1 from users where id = p_user and kind = 'service') then
    raise exception 'ERR_UNPROCESSABLE: [god:standing_statement_missing] A grant of GOD to an agent or service identity needs the standing statement of the risks the organization owner approves with it.' using errcode = 'P0001';
  end if;
  if not is_admitted(p_user) then raise exception 'ERR_UNPROCESSABLE: holder must be an admitted human user' using errcode = 'P0001'; end if;
  if exists (select 1 from god_holders where user_id = p_user and effective_to is null) then
    v_resp := jsonb_build_object('status', 'unchanged', 'user_id', p_user);
  else
    insert into god_holders (user_id, granted_by) values (p_user, p_actor) returning id into v_id;
    perform god_holding_entry('grant', 'grant_god', p_user, p_actor, p_actor, 'god_holders', v_id);
    v_resp := jsonb_build_object('status', 'granted', 'user_id', p_user, 'holder_id', v_id);
  end if;
  return log_and_return(p_request_id, 'grant_god', p_actor, v_resp);
end $$;

-- a grant to an identity with the standing statement S approves with it (REQ-GOD-03)
create or replace function grant_god(p_user uuid, p_standing_statement text, p_actor uuid, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; v_id uuid; v_statement text := nullif(btrim(coalesce(p_standing_statement, '')), '');
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'grant_god', p_actor); if v_resp is not null then return v_resp; end if;
  if p_actor is null or not is_org_admin(p_actor) then
    raise exception 'ERR_FORBIDDEN: [god:not_owner] Only the organization owner grants or revokes GOD, also not by a GOD act.' using errcode = 'P0001';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('god:record', 0));
  perform 1 from service_identities where user_id = p_user for share;         -- waits for a retirement in flight
  if not exists (select 1 from users where id = p_user and kind = 'service') then
    raise exception 'ERR_UNPROCESSABLE: the standing statement goes with a grant to an agent or service identity; a person is granted GOD without it' using errcode = 'P0001';
  end if;
  if exists (select 1 from service_identities where user_id = p_user and retired_at is not null) then
    raise exception 'ERR_UNPROCESSABLE: this service identity is retired' using errcode = 'P0001';
  end if;
  if v_statement is null then
    raise exception 'ERR_UNPROCESSABLE: [god:standing_statement_missing] A grant of GOD to an agent or service identity needs the standing statement of the risks the organization owner approves with it.' using errcode = 'P0001';
  end if;
  if length(v_statement) > 20000 then raise exception 'ERR_UNPROCESSABLE: the standing statement is at most 20000 characters' using errcode = 'P0001'; end if;
  if exists (select 1 from god_holders where user_id = p_user and effective_to is null) then
    v_resp := jsonb_build_object('status', 'unchanged', 'user_id', p_user);
  else
    insert into god_holders (user_id, granted_by, standing_statement, standing_statement_sha256)
      values (p_user, p_actor, v_statement, encode(sha256(convert_to(v_statement, 'UTF8')), 'hex')) returning id into v_id;
    perform god_holding_entry('grant', 'grant_god', p_user, p_actor, p_actor, 'god_holders', v_id, v_statement);
    v_resp := jsonb_build_object('status', 'granted', 'user_id', p_user, 'holder_id', v_id,
                                 'standing_statement_sha256', encode(sha256(convert_to(v_statement, 'UTF8')), 'hex'));
  end if;
  return log_and_return(p_request_id, 'grant_god', p_actor, v_resp);
end $$;
grant execute on function grant_god(uuid, text, uuid, uuid) to service_role;

-- a revocation; S's own holding as S ends only when S changes, so revoking S ends only a row of S's own
create or replace function revoke_god(p_user uuid, p_actor uuid, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; h god_holders; v_n integer := 0;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'revoke_god', p_actor); if v_resp is not null then return v_resp; end if;
  if p_actor is null or not is_org_admin(p_actor) then
    raise exception 'ERR_FORBIDDEN: [god:not_owner] Only the organization owner grants or revokes GOD, also not by a GOD act.' using errcode = 'P0001';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('god:record', 0));
  for h in update god_holders set effective_to = now(), revoked_by = p_actor where user_id = p_user and effective_to is null returning * loop
    perform god_holding_entry('revocation', 'revoke_god', h.user_id, h.granted_by, p_actor, 'god_holders', h.id);
    v_n := v_n + 1;
  end loop;
  -- recorded overrides are untouched by design (REQ-ACC-05): revocation governs subsequent actions only
  v_resp := jsonb_build_object('status', case when v_n > 0 then 'revoked' else 'unchanged' end, 'user_id', p_user);
  return log_and_return(p_request_id, 'revoke_god', p_actor, v_resp);
end $$;

-- ---------------------------------------------------------------------------------------------------------------------------------
-- the identity's lifecycle, S's
create or replace function register_service_identity(p_name text, p_answerable uuid, p_unattended boolean, p_expires_at timestamptz,
                                                     p_credential_sha256 text, p_actor uuid, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; v_id uuid := gen_random_uuid(); v_cred uuid; v_name text := btrim(coalesce(p_name, ''));
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'register_service_identity', p_actor); if v_resp is not null then return v_resp; end if;
  if p_actor is null or not is_org_admin(p_actor) then
    raise exception 'ERR_FORBIDDEN: [core:not_owner] Only the organization owner does this.' using errcode = 'P0001';
  end if;
  if length(v_name) not between 1 and 200 then raise exception 'ERR_UNPROCESSABLE: name the identity (1 to 200 characters)' using errcode = 'P0001'; end if;
  if p_unattended is null then raise exception 'ERR_UNPROCESSABLE: say whether the identity runs unattended, as a scheduled job' using errcode = 'P0001'; end if;
  if p_expires_at is null or p_expires_at <= now() then
    raise exception 'ERR_UNPROCESSABLE: the credential needs an expiry in the future' using errcode = 'P0001';
  end if;
  if p_credential_sha256 is null or p_credential_sha256 !~ '^[0-9a-f]{64}$' then
    raise exception 'ERR_UNPROCESSABLE: the credential digest must be 64 lowercase hexadecimal characters' using errcode = 'P0001';
  end if;
  perform 1 from users where id = p_answerable for share;
  if not exists (select 1 from users where id = p_answerable and kind = 'person' and admitted_at is not null) then
    raise exception 'ERR_UNPROCESSABLE: the person who answers for the identity must be an admitted person' using errcode = 'P0001';
  end if;
  insert into users (id, email, display_name, kind) values (v_id, v_id || '@service.invalid', v_name, 'service');
  insert into service_identities (user_id, name, answerable_user_id, unattended, created_by) values (v_id, v_name, p_answerable, p_unattended, p_actor);
  insert into service_credentials (identity, credential_sha256, expires_at, created_by) values (v_id, p_credential_sha256, p_expires_at, p_actor)
    returning id into v_cred;
  v_resp := jsonb_build_object('status', 'registered', 'identity_id', v_id, 'name', v_name, 'unattended', p_unattended,
                               'credential_id', v_cred, 'expires_at', p_expires_at);
  -- the digest only in this call's answer, never in request_log: a replay returns the logged answer, so the route shows no credential
  perform log_and_return(p_request_id, 'register_service_identity', p_actor, v_resp);
  return v_resp || jsonb_build_object('credential_sha256', p_credential_sha256);
end $$;
grant execute on function register_service_identity(text, uuid, boolean, timestamptz, text, uuid, uuid) to service_role;

create or replace function rotate_service_credential(p_identity uuid, p_expires_at timestamptz, p_credential_sha256 text,
                                                     p_actor uuid, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; s service_identities; v_cred uuid; h god_holders;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'rotate_service_credential', p_actor); if v_resp is not null then return v_resp; end if;
  if p_actor is null or not is_org_admin(p_actor) then
    raise exception 'ERR_FORBIDDEN: [core:not_owner] Only the organization owner does this.' using errcode = 'P0001';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('god:record', 0));           -- before the first write: a holder's rotation is an entry
  select * into s from service_identities where user_id = p_identity for update;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if s.retired_at is not null then raise exception 'ERR_UNPROCESSABLE: this service identity is retired' using errcode = 'P0001'; end if;
  if p_expires_at is null or p_expires_at <= now() then
    raise exception 'ERR_UNPROCESSABLE: the credential needs an expiry in the future' using errcode = 'P0001';
  end if;
  if p_credential_sha256 is null or p_credential_sha256 !~ '^[0-9a-f]{64}$' then
    raise exception 'ERR_UNPROCESSABLE: the credential digest must be 64 lowercase hexadecimal characters' using errcode = 'P0001';
  end if;
  update service_credentials set ended_at = now() where identity = p_identity and ended_at is null;   -- the old one ends at once
  insert into service_credentials (identity, credential_sha256, expires_at, created_by) values (p_identity, p_credential_sha256, p_expires_at, p_actor)
    returning id into v_cred;
  -- a holder's rotation is a `credential` entry; the holding stays as it is (review round 2, N4)
  select * into h from god_holders where user_id = p_identity and effective_to is null;
  if found then perform god_holding_entry('credential', 'rotate_service_credential', p_identity, h.granted_by, p_actor, 'service_credentials', v_cred); end if;
  v_resp := jsonb_build_object('status', 'rotated', 'identity_id', p_identity, 'credential_id', v_cred, 'expires_at', p_expires_at);
  perform log_and_return(p_request_id, 'rotate_service_credential', p_actor, v_resp);   -- the digest never in request_log (L1)
  return v_resp || jsonb_build_object('credential_sha256', p_credential_sha256);
end $$;
grant execute on function rotate_service_credential(uuid, timestamptz, text, uuid, uuid) to service_role;

create or replace function retire_service_identity(p_identity uuid, p_actor uuid, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; s service_identities; h god_holders; v_god boolean := false;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'retire_service_identity', p_actor); if v_resp is not null then return v_resp; end if;
  if p_actor is null or not is_org_admin(p_actor) then
    raise exception 'ERR_FORBIDDEN: [core:not_owner] Only the organization owner does this.' using errcode = 'P0001';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('god:record', 0));
  select * into s from service_identities where user_id = p_identity for update;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if s.retired_at is not null then
    return log_and_return(p_request_id, 'retire_service_identity', p_actor, jsonb_build_object('status', 'unchanged', 'identity_id', p_identity));
  end if;
  update service_identities set retired_at = now(), retired_by = p_actor where user_id = p_identity;
  update service_credentials set ended_at = now() where identity = p_identity and ended_at is null;
  for h in update god_holders set effective_to = now(), revoked_by = p_actor where user_id = p_identity and effective_to is null returning * loop
    perform god_holding_entry('revocation', 'retire_service_identity', h.user_id, h.granted_by, p_actor, 'god_holders', h.id);
    v_god := true;
  end loop;
  v_resp := jsonb_build_object('status', 'retired', 'identity_id', p_identity, 'god_revoked', v_god);
  return log_and_return(p_request_id, 'retire_service_identity', p_actor, v_resp);
end $$;
grant execute on function retire_service_identity(uuid, uuid, uuid) to service_role;

-- the lookup _lib.ts makes for a presented credential's digest; it writes nothing
create or replace function resolve_service_credential(p_credential_sha256 text)
returns table (identity uuid, credential_sha256 text, usable boolean)
language sql stable security definer set search_path = public as $$
  select c.identity, c.credential_sha256, (c.ended_at is null and c.expires_at > now() and s.retired_at is null)
    from service_credentials c join service_identities s on s.user_id = c.identity
   where c.credential_sha256 = p_credential_sha256;
$$;
revoke execute on function resolve_service_credential(text) from public, anon, authenticated;
grant execute on function resolve_service_credential(text) to service_role;

-- ---------------------------------------------------------------------------------------------------------------------------------
-- who holds GOD across an owner change (REQ-GOD-01, REQ-DIST-14, REQ-DIST-15): 0110's move with the holding's entries
create or replace function move_org_admin(p_to uuid, p_method text, p_actor uuid, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_email text; v_reason text; v_from uuid; v_id uuid; v_at timestamptz; v_row uuid; v_op text := replace(p_method, '-', '_');
begin
  perform maintenance_guard();
  lock table installation_settings in exclusive mode;   -- the owner lock; the caller already holds it when it checked its actor
  perform pg_advisory_xact_lock(hashtextextended('god:record', 0));   -- after the owner lock, before any row lock or write
  select lower(btrim(coalesce(email, ''))) into v_email from auth.users where id = p_to;
  v_reason := owner_identity_refusal(p_to, v_email);
  if v_reason is not null then return jsonb_build_object('status', 'refused', 'reason', v_reason); end if;
  if is_org_admin(p_to) then return jsonb_build_object('status', 'refused', 'reason', 'already-owner'); end if;
  update org_admins set effective_to = now() where effective_to is null returning user_id into v_from;
  insert into org_admins (user_id, created_by) values (p_to, p_actor);
  insert into installation_decisions (method, actor_id, email, request_id) values (p_method, p_actor, v_email, p_request_id)
    returning id, decided_at into v_id, v_at;
  update installation_settings set owner_recovery_email = null, owner_recovery_started_at = null, owner_recovery_decision_id = null, updated_at = now()
    where id = 1 and owner_recovery_email is not null;
  -- the outgoing owner's holding, on a handover and on an owner recovery alike (REQ-DIST-14, REQ-DIST-15: every GOD holding stays
  -- as it is until the new owner revokes it): they keep GOD as a holder, a row of their own when they held it only as S, its
  -- granter the outgoing S carrying their holding on in this act; a row they already had stays
  if v_from is not null and not exists (select 1 from god_holders where user_id = v_from and effective_to is null) then
    insert into god_holders (user_id, granted_by) values (v_from, v_from) returning id into v_row;
    perform god_holding_entry('grant', v_op, v_from, v_from, p_actor, 'god_holders', v_row);
  end if;
  -- the new S holds GOD as S, without a grant (D-065, proposal 1)
  perform god_holding_entry('grant', v_op, p_to, null, p_actor, 'installation_decisions', v_id);
  return jsonb_build_object('status', 'moved', 'method', p_method, 'from_user_id', v_from, 'to_user_id', p_to,
    'decision_id', v_id, 'decided_at', v_at);
end $$;

create or replace function hand_over_org_admin(p_to uuid, p_actor uuid, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_resp jsonb;
begin
  perform maintenance_guard();
  perform set_config('cyberos.core_write', 'hand_over_org_admin', true);   -- a declared core writer (0144, ADR-014 point 4)
  -- the owner lock before any state is read: of two handovers by the same S at once, the second waits here, then finds it is no
  -- longer S and is refused
  lock table installation_settings in exclusive mode;
  -- the GOD record's lock next, before the rows locked below: end_admission takes it before the same rows (0147)
  perform pg_advisory_xact_lock(hashtextextended('god:record', 0));
  v_resp := replay(p_request_id, 'hand_over_org_admin', p_actor); if v_resp is not null then return v_resp; end if;
  if not is_org_admin(p_actor) then return jsonb_build_object('status', 'refused', 'reason', 'core:not_owner'); end if;   -- M3
  if p_to = p_actor then return jsonb_build_object('status', 'refused', 'reason', 'self'); end if;
  perform 1 from org_admins where effective_to is null for update;           -- end_admission's first row lock: waits for an end in flight (0135)
  if not is_admitted(p_to) then return jsonb_build_object('status', 'refused', 'reason', 'not-admitted'); end if;
  v_resp := move_org_admin(p_to, 'handover', p_actor, p_request_id);
  if v_resp->>'status' <> 'moved' then return v_resp; end if;
  return log_and_return(p_request_id, 'hand_over_org_admin', p_actor, v_resp);
end $$;

-- 0145's end_admission: the GOD record's lock before the first write, a revocation entry for an ended holding, no only-holder
-- refusal, and its refusal of anyone but S coded `core:not_owner` (review round 1, M3)
create or replace function end_admission(p_user uuid, p_reason text, p_actor uuid, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; v_email text; v_admitted timestamptz; v_refusal text; v_decision uuid;
        v_members integer; v_god integer := 0; v_devices integer; v_jobs integer; v_keys integer; h god_holders;
begin
  perform maintenance_guard();
  perform set_config('cyberos.core_write', 'end_admission', true);   -- a declared core writer (0144, ADR-014 point 4)
  v_resp := replay(p_request_id, 'end_admission', p_actor); if v_resp is not null then return v_resp; end if;
  if p_actor is null or not is_org_admin(p_actor) then return jsonb_build_object('status', 'refused', 'reason', 'core:not_owner'); end if;   -- M3
  if p_reason is null or btrim(p_reason) = '' or length(p_reason) > 1000 then
    raise exception 'ERR_UNPROCESSABLE: give the reason for ending this admission (1 to 1000 characters)' using errcode = 'P0001';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('god:record', 0));   -- before the first lock of a row and the first write (0147)
  perform 1 from org_admins where effective_to is null for update;   -- serializes with the owner moves (0110)
  select email, admitted_at into v_email, v_admitted from users where id = p_user for update;
  if not found then raise exception 'ERR_NOT_FOUND: no such person' using errcode = 'P0001'; end if;
  -- S holds GOD while S (REQ-GOD-01), so no other holder is ever the only one: that refusal no longer arises (SPEC v0.18)
  v_refusal := case
    when v_admitted is null then 'not-admitted'
    when is_org_admin(p_user) then 'owner'
    when exists (select 1 from approver_assignments a where a.user_id = p_user and a.effective_to is null and is_current_member(a.project_id, p_user)) then 'approver'
    when exists (select 1 from evidence_reviewer_designations e where e.user_id = p_user and e.effective_to is null) then 'evidence-reviewer'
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
end $$;

-- ---------------------------------------------------------------------------------------------------------------------------------
-- persons only: admission, the waiting list and the people lists (ADR-016 point 1)
create or replace function admit_user(p_user uuid, p_email text, p_actor uuid, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_resp jsonb;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'admit_user', p_actor); if v_resp is not null then return v_resp; end if;
  if not is_org_admin(p_actor) then raise exception 'ERR_FORBIDDEN: [core:not_owner] Only the organization owner does this.' using errcode = 'P0001'; end if;
  -- a service identity is never admitted: to admission it is no person at all (DEC-160: not found, uncoded)
  if exists (select 1 from users where id = p_user and kind = 'service') then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  insert into users (id, email, admitted_at, admitted_by) values (p_user, p_email, now(), p_actor)
    on conflict (id) do update set admitted_at = coalesce(users.admitted_at, now()), admitted_by = coalesce(users.admitted_by, excluded.admitted_by);
  v_resp := jsonb_build_object('status', 'admitted', 'user_id', p_user);
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'admit_user', p_actor, v_resp);
  return v_resp;
end $$;

create or replace function org_admin_view(p_actor uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_org_admin(p_actor) then raise exception 'ERR_FORBIDDEN: [core:not_owner] Only the organization owner does this.' using errcode = 'P0001'; end if;
  return jsonb_build_object(
    'pending', coalesce((select jsonb_agg(jsonb_build_object('user_id', u.id, 'email', u.email, 'created_at', u.created_at) order by u.created_at, u.email)
                         from users u where u.kind = 'person' and u.admitted_at is null), '[]'::jsonb),
    'users', coalesce((select jsonb_agg(jsonb_build_object('user_id', u.id, 'email', u.email, 'admitted_at', u.admitted_at,
                         'is_god', is_current_god(u.id), 'is_org_admin', is_org_admin(u.id)) order by u.email)
                       from users u where u.kind = 'person' and u.admitted_at is not null), '[]'::jsonb),
    -- the service identities (0147, REQ-GOD-01, REQ-GOD-02): each an agent, with the person who answers for it, its unattended mark,
    -- its current credential's expiry and whether it holds GOD; a retired one is listed with when it was retired
    'identities', coalesce((select jsonb_agg(jsonb_build_object('user_id', s.user_id, 'name', s.name, 'kind', 'agent',
                         'answerable_email', (select email from users where id = s.answerable_user_id), 'unattended', s.unattended,
                         'created_at', s.created_at, 'retired_at', s.retired_at,
                         'credential_expires_at', (select c.expires_at from service_credentials c where c.identity = s.user_id and c.ended_at is null),
                         'is_god', is_current_god(s.user_id),
                         'standing_statement_sha256', (select g.standing_statement_sha256 from god_holders g where g.user_id = s.user_id and g.effective_to is null))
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
end $$;

-- ---------------------------------------------------------------------------------------------------------------------------------
-- the declared codes of the refusals an identity meets for being neither S nor an admitted person (REQ-GOD-02; god.ts
-- GOD_CORE_CODES): each function that refused `ERR_FORBIDDEN` (bare, or with its own words) right after `not is_org_admin(p_actor)`
-- or `not is_admitted(p_actor)` gains the code, its own words kept after it; a refusal already coded ([team:...], [module:...],
-- [god:...]) is left as it is. Patched in place from each function's own definition, so signature, body and grants are unchanged.
do $patch$
declare f record; def text; patched text; n integer := 0;
begin
  for f in select p.oid, p.proname from pg_proc p join pg_namespace s on s.oid = p.pronamespace
            where s.nspname = 'public' and p.prokind = 'f'
              and p.prosrc ~ '(not is_org_admin\(p_actor\)|not is_admitted\(p_actor\)) then\s+raise exception ''ERR_FORBIDDEN(''|: [^\[])'
            order by p.proname, p.oid loop
    def := pg_get_functiondef(f.oid);
    patched := regexp_replace(def, '(not is_org_admin\(p_actor\) then\s+raise exception ''ERR_FORBIDDEN)''',
                              '\1: [core:not_owner] Only the organization owner does this.''', 'g');
    patched := regexp_replace(patched, '(not is_org_admin\(p_actor\) then\s+raise exception ''ERR_FORBIDDEN: )([^\[])',
                              '\1[core:not_owner] \2', 'g');
    patched := regexp_replace(patched, '(not is_admitted\(p_actor\) then\s+raise exception ''ERR_FORBIDDEN)''',
                              '\1: [core:not_admitted] Only an admitted person does this.''', 'g');
    if patched = def then raise exception '0147: % matched the refusal pattern but was not patched', f.proname; end if;
    execute patched;
    n := n + 1;
  end loop;
  if exists (select 1 from pg_proc p join pg_namespace s on s.oid = p.pronamespace
              where s.nspname = 'public' and p.prosrc ~ '(not is_org_admin\(p_actor\)|not is_admitted\(p_actor\)) then\s+raise exception ''ERR_FORBIDDEN(''|: [^\[])') then
    raise exception '0147: a refusal for not being S or not admitted is still uncoded';
  end if;
  raise notice '0147: % functions carry the declared codes of the owner and admission refusals', n;
end $patch$;

-- the waiting count of the resume view reads persons only, as the waiting list does
do $patch$
declare def text; patched text;
begin
  def := pg_get_functiondef('public.resume_view(uuid)'::regprocedure);
  patched := replace(def, 'from users where admitted_at is null', 'from users where kind = ''person'' and admitted_at is null');
  if patched = def then raise exception '0147: resume_view''s waiting count was not found'; end if;
  execute patched;
end $patch$;

-- the status-form refusals of anyone but S, and of an actor not admitted, answer the declared code as their reason (review round 1,
-- M3): each redefined from its own definition, so signature, SECURITY DEFINER, search_path, body and grants are otherwise unchanged
do $patch$
declare f record; def text; patched text;
begin
  for f in select * from (values
      ('public.cancel_owner_recovery(uuid, uuid, uuid)',
       $a$if not is_org_admin(p_actor) then return jsonb_build_object('status', 'refused', 'reason', 'not-owner'); end if;$a$,
       $b$if not is_org_admin(p_actor) then return jsonb_build_object('status', 'refused', 'reason', 'core:not_owner'); end if;   -- 0147, M3$b$),
      ('public.set_member_keys(uuid, boolean, text, uuid, uuid)',
       $a$return jsonb_build_object('status', 'refused', 'reason', 'not_owner');   -- REQ-KEY-02: S only; nothing recorded$a$,
       $b$return jsonb_build_object('status', 'refused', 'reason', 'core:not_owner');   -- REQ-KEY-02: S only; nothing recorded (0147, M3)$b$),
      ('public.remove_provider_key(uuid, text, uuid, text, uuid, uuid)',
       $a$if not v_ok then return jsonb_build_object('status', 'refused', 'reason', 'not_owner'); end if;$a$,
       $b$if not v_ok then return jsonb_build_object('status', 'refused', 'reason',   -- 0147, M3: not the key's owner stays uncoded (T-GOD02-04)
    case when p_actor is null or not is_admitted(p_actor) then 'core:not_admitted' else 'not_owner' end); end if;$b$),
      ('public.save_provider_key(uuid, uuid, text, text, text, integer, uuid, uuid)',
       $a$return jsonb_build_object('status', 'refused', 'reason', 'not_owner');   -- REQ-KEY-03, REQ-KEY-04: nothing stored$a$,
       $b$return jsonb_build_object('status', 'refused', 'reason',   -- REQ-KEY-03, REQ-KEY-04: nothing stored (0147, M3)
      case when p_actor is null or not is_admitted(p_actor) then 'core:not_admitted' else 'core:not_owner' end);$b$)
    ) as t(fn, before, after) loop
    def := pg_get_functiondef(f.fn::regprocedure);
    patched := replace(def, f.before, f.after);
    if patched = def or (length(patched) - length(def)) <> (length(f.after) - length(f.before)) then
      raise exception '0147: % has not exactly one status refusal to code', f.fn;
    end if;
    execute patched;
  end loop;
end $patch$;

-- ---------------------------------------------------------------------------------------------------------------------------------
-- never S (REQ-GOD-02 "can never ... be S", the section 2 matrix row; review round 1, L8; round 4, L-d): an org_admins row naming a service identity
-- is refused whoever writes it, the service role's direct write included; not set aside and not wrapped, pending the analyst on REQ-GOD-05
create or replace function owner_never_service() returns trigger
language plpgsql set search_path = public as $$
begin
  if exists (select 1 from users where id = new.user_id and kind = 'service') then
    raise exception 'ERR_FORBIDDEN: [core:not_admitted] Only an admitted person does this: an agent or service identity is never the organization owner.' using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke execute on function owner_never_service() from public, anon, authenticated, service_role;
create trigger org_admins_person_only before insert or update of user_id on org_admins for each row execute function owner_never_service();

-- no membership or project role (REQ-GOD-02; the section 2 matrix row in the header: a rule a GOD act may set aside, which T-GOD02-04 wraps):
-- a row of these naming a service identity is refused whoever writes it; the functions refuse it earlier, for not being admitted
create or replace function role_holder_person_only() returns trigger
language plpgsql set search_path = public as $$
begin
  if exists (select 1 from users where id = new.user_id and kind = 'service') then
    raise exception 'ERR_FORBIDDEN: [core:not_admitted] Only an admitted person does this: an agent or service identity holds no membership or project role.' using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke execute on function role_holder_person_only() from public, anon, authenticated, service_role;
create trigger memberships_person_only before insert or update of user_id on memberships for each row execute function role_holder_person_only();
create trigger approver_assignments_person_only before insert or update of user_id on approver_assignments for each row execute function role_holder_person_only();
create trigger evidence_reviewer_designations_person_only before insert or update of user_id on evidence_reviewer_designations
  for each row execute function role_holder_person_only();
