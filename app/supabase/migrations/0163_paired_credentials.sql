-- CyberOS SDD - schema v0, part 163: the paired credential and the approval routes (T-CH01-01; spec §27 REQ-CH-03, REQ-CH-06,
-- REQ-CH-08; ADR-017 points 1, 2 and 4; plan §25; DEC-248 clauses 1 to 4). It depends on 0147, 0148, 0158 and 0162.
--
-- credential     paired_credentials keeps each paired credential of a person and a device: only its SHA-256, its source (cli or
--                remote_mcp), and when it was made, expires, was revoked and was last used. It lasts at most 90 days
--                (paired_credential_expiry). paired_credential_state() decides its state: revoked; expired; else valid.
--                paired_credential_refusal(hash) is the one function that decides whether a presented credential is accepted.
--                It gives null when the credential is valid, its person is admitted, and, for source remote_mcp, S's remote
--                MCP switch is on. It gives remote_mcp_off when only the switch refuses it, else credential_invalid.
--                is_valid_credential(hash) is true when that reason is null. resolve_paired_credential() signs a request in by
--                the same reason and records the last use. The application keeps channels.ts equal to these (review M-c).
-- pairing        Pairing has two steps. approve_pairing (session only) records the approved pairing on a single-use code that
--                is valid for ten minutes. It stores only the code's SHA-256 and the PKCE challenge, never a secret.
--                redeem_pairing_code(code, verifier) is the one function that makes a credential. It runs without a session,
--                because the single-use code proves the session's approval. It checks the client, the redirect address and the
--                verifier (S256), uses the code up in every case, revokes the earlier credential of the same person and device,
--                and stores the new credential's SHA-256. The application makes the credential and shows it once.
--                revoke_paired_credential: the credential's person or S revokes it; it is refused at its next request.
-- switch         installation_settings.remote_mcp_on, off by default. Its setter is T-CH01-05's (mcp_clients).
-- channel        is_current_god(person, channel) is false for a paired credential (the code channel:paired_not_god). The
--                functions a route reaches that ask whether the caller holds GOD take p_channel and ask the two-argument form.
--                The functions a route reaches that ask about another person (the subject, an act's holder, a listed person)
--                ask the two-argument form with the channel session: that person's holding is read as it stands. The
--                connector's identity claim asks it with the channel agent: only an identity's credential reaches it. The
--                one-argument form stays for the triggers and the jobs.
-- approvals      The approval functions and S's session-only acts (REQ-CH-06) take p_channel, last, with the default session
--                for the internal callers and the tests. The application adds the request reader's channel to every call of
--                one of them (app/src/db/channel.ts). Each refuses [channel:approval_needs_session] unless the channel is
--                session. grant_god, revoke_god, correct_god_entry and set_answerable_person refuse [god:session_only] in its
--                place, a code on the never list. Their service role grants and the privilege catalog do not change.
-- ten acts       Revision v0.27.1 (DEC-448, DEC-449) adds ten session-only acts: create_pairing_code, hand_over_org_admin,
--                admit_user, end_admission, appoint_approver, set_module_state, cancel_owner_recovery, create_project,
--                designate_evidence_reviewer and set_full_separation. Each takes p_channel in the same way and refuses
--                [channel:approval_needs_session] unless the channel is session. No GOD act runs hand_over_org_admin, so
--                nothing sets its refusal aside (REQ-GOD-05, DEC-393).
-- lock order     end_admission locks god:record, then the org_admins rows, then each project where the person has a current
--                membership in id order, then the users row (DEC-421; revision v0.27.1, DEC-451). An act of end_admission
--                takes the org_admins rows and the projects in the same order before its subject row.
--                god_act_subject_lock() holds these locks of an act once, for approve_god_act and propose_god_act.
--                An act of cancel_owner_recovery takes the owner lock (installation_settings) before god:record, as
--                hand_over_org_admin and move_org_admin do.
-- old acts       An act proposed before this migration that can never apply now becomes stale (see the end of the file).
-- grant_god      grant_god has a person form and an identity form. Both take p_channel last, with a default. A call to the
--                person form with four positional arguments also fits the identity form, and Postgres refuses it as not
--                unique. So call the person form with five arguments or with named arguments. The application uses named
--                arguments. SQL callers and tests give the fifth argument (review L2).
-- act runs       god_run_operation gives the operation its channel itself, never by the default (ADR-017 point 4; revision
--                v0.27.1): agent for a function of S's session-only list; session when the act names
--                channel:approval_needs_session; else agent. The function raises its own refusal, so the runner raises no
--                channel code. propose_god_act refuses with [core:input_shape] an act whose operation would refuse its channel.
-- remote MCP     resolve_paired_credential gives the person and the source of a valid credential. For a remote MCP
--                credential refused only because S's switch is off, it gives the reason remote_mcp_off. The reader then
--                answers 403 [channel:remote_mcp_off] (REQ-CH-04; review M2).
-- codes          god_rule_texts() adds channel:approval_needs_session and channel:paired_not_god. Only a used GOD act sets one
--                aside; how is open (ch01-session-setaside-mechanism), so no act uses them yet. god_never_set_aside() adds
--                god:session_only. god_owner_record_kinds() adds paired_credentials and
--                pairing_authorizations: no GOD act changes or deletes them. god_kind_names() names both.

create table paired_credentials (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id),
  device_label text not null check (length(btrim(device_label)) between 1 and 120),
  source text not null check (source in ('cli', 'remote_mcp')),
  hash text not null unique check (hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  revoked_by uuid references users(id),
  last_used_at timestamptz,
  constraint paired_credentials_life check (expires_at > created_at and expires_at <= created_at + interval '90 days'),
  constraint paired_credentials_revoked check ((revoked_at is null) = (revoked_by is null))
);
-- one credential in use for each person and device: a new pairing revokes the earlier one in its transaction
create unique index paired_credentials_one_per_device on paired_credentials (user_id, device_label) where revoked_at is null;
alter table paired_credentials enable row level security;
revoke all on paired_credentials from public, anon, authenticated, service_role;

create table pairing_authorizations (
  id uuid primary key default gen_random_uuid(),
  code_sha256 text not null unique check (code_sha256 ~ '^[0-9a-f]{64}$'),
  user_id uuid not null references users(id),
  client text not null check (length(btrim(client)) between 1 and 200),
  device_label text not null check (length(btrim(device_label)) between 1 and 120),
  source text not null check (source in ('cli', 'remote_mcp')),
  code_challenge text not null check (code_challenge ~ '^[A-Za-z0-9_-]{43}$'),
  redirect_uri text not null check (length(redirect_uri) between 1 and 2000),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  used_at timestamptz,
  credential_id uuid references paired_credentials(id),
  constraint pairing_authorizations_life check (expires_at > created_at and expires_at <= created_at + interval '10 minutes')
);
alter table pairing_authorizations enable row level security;
revoke all on pairing_authorizations from public, anon, authenticated, service_role;

alter table installation_settings add column remote_mcp_on boolean not null default false;

-- the longest life of a paired credential and of an approved pairing's code (channels.ts)
create function paired_credential_expiry(p_from timestamptz) returns timestamptz
  language sql immutable set search_path = public as $$ select p_from + interval '90 days' $$;
create function pairing_code_expiry(p_from timestamptz) returns timestamptz
  language sql immutable set search_path = public as $$ select p_from + interval '10 minutes' $$;

-- the state of a paired credential, in channels.ts's order (CREDENTIAL_STATES)
create function paired_credential_state(p_revoked_at timestamptz, p_expires_at timestamptz) returns text
  language sql stable set search_path = public as $$
  select case when p_revoked_at is not null then 'revoked'
              when p_expires_at <= now() then 'expired'
              else 'valid' end
$$;

-- The one function that decides whether a presented paired credential is accepted (ADR-017 point 2; DEC-248 clause 2).
-- It gives null for an accepted credential. It gives remote_mcp_off when only S's switch refuses it (REQ-CH-04). It gives
-- credential_invalid for an unknown digest, a revoked or expired credential, or a person not admitted.
create function paired_credential_refusal(p_hash text) returns text
  language sql stable security definer set search_path = public as $$
  select case when c.id is null
                or paired_credential_state(c.revoked_at, c.expires_at) <> 'valid'
                or not is_admitted(c.user_id)
                then 'credential_invalid'
              when c.source = 'remote_mcp'
                and not coalesce((select s.remote_mcp_on from installation_settings s where s.id = 1), false)
                then 'remote_mcp_off'
         end
  from (select p_hash as hash) x left join paired_credentials c on c.hash = x.hash
$$;

-- true when paired_credential_refusal gives no reason
create function is_valid_credential(p_hash text) returns boolean
  language sql stable security definer set search_path = public as $$
  select paired_credential_refusal(p_hash) is null
$$;
grant execute on function is_valid_credential(text) to service_role;   -- read-only, declared outside god_operations() (god.ts)

-- The sign-in by a paired credential. It reads the reason of paired_credential_refusal once. For no reason, it gives the person
-- and the source. Then it records the use, but only when no maintenance window is open. For remote_mcp_off, it gives the
-- person, the source and that reason. For each other reason, it gives no row.
-- It has no maintenance guard. Each request with a credential calls it, and a read request too. Reads keep working while a
-- maintenance window is open (DEC-126). While a window is open, it writes nothing: it does not record the time of last use
-- (review of 23dbfb00c, M1). The maintenance sweep exempts it by name, because its body has an update.
create function resolve_paired_credential(p_hash text) returns table(user_id uuid, source text, refusal text)
  language plpgsql security definer set search_path = public as $$
declare
  v_refusal text := paired_credential_refusal(p_hash);
begin
  lock table maintenance_windows in row share mode;   -- as maintenance_guard: set_maintenance waits for this call (review of 071da7e15, L-1)
  if v_refusal is null and exists (select 1 from maintenance_windows w where w.ended_at is null) then
    return query select c.user_id, c.source, null::text from paired_credentials c where c.hash = p_hash;
  elsif v_refusal is null then
    return query update paired_credentials c set last_used_at = now() where c.hash = p_hash returning c.user_id, c.source, null::text;
  elsif v_refusal = 'remote_mcp_off' then
    return query select c.user_id, c.source, v_refusal from paired_credentials c where c.hash = p_hash;
  end if;
end $$;
grant execute on function resolve_paired_credential(text) to service_role;   -- the credential lookup, declared outside god_operations() (god.ts)

-- a paired credential is never a GOD holding (ADR-017 point 2): false for the channel paired (channel:paired_not_god), and for a
-- channel that is not declared or null (never null itself); else the one-argument form
create function is_current_god(p_user uuid, p_channel text) returns boolean
  language sql stable security definer set search_path = public as $$
  select coalesce(p_channel in ('session', 'agent'), false) and is_current_god(p_user)
$$;
grant execute on function is_current_god(uuid, text) to service_role;

-- step 1 of pairing (ADR-017 point 2), session only: the signed-in person approves; the code's SHA-256 is kept, never the code
create function approve_pairing(p_code_sha256 text, p_client text, p_device_label text, p_source text, p_code_challenge text,
                                p_redirect_uri text, p_actor uuid, p_request_id uuid, p_channel text default 'session')
  returns jsonb language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; v_id uuid;
begin
  if p_channel is distinct from 'session' then
    raise exception 'ERR_FORBIDDEN: [channel:approval_needs_session] An approval is given only in the person''s signed-in browser session, never with a credential.' using errcode = 'P0001';
  end if;
  perform maintenance_guard();   -- a write refuses while a maintenance window is open (DEC-126)
  v_resp := replay(p_request_id, 'approve_pairing', p_actor); if v_resp is not null then return v_resp; end if;
  if p_actor is null or not is_admitted(p_actor) then
    raise exception 'ERR_FORBIDDEN: [core:not_admitted] Only an admitted person does this.' using errcode = 'P0001';
  end if;
  if p_code_sha256 is null or p_code_sha256 !~ '^[0-9a-f]{64}$' or p_source is null or p_source not in ('cli', 'remote_mcp')
     or p_code_challenge is null or p_code_challenge !~ '^[A-Za-z0-9_-]{43}$' or coalesce(length(btrim(p_client)), 0) not between 1 and 200
     or coalesce(length(btrim(p_device_label)), 0) not between 1 and 120 or coalesce(length(p_redirect_uri), 0) not between 1 and 2000 then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: a pairing names its code''s SHA-256, the client, the device, the source, the S256 challenge and the redirect address' using errcode = 'P0001';
  end if;
  insert into pairing_authorizations (code_sha256, user_id, client, device_label, source, code_challenge, redirect_uri, expires_at)
    values (p_code_sha256, p_actor, btrim(p_client), btrim(p_device_label), p_source, p_code_challenge, p_redirect_uri, pairing_code_expiry(now()))
    returning id into v_id;
  return log_and_return(p_request_id, 'approve_pairing', p_actor,
    jsonb_build_object('status', 'approved', 'pairing_id', v_id, 'expires_at', pairing_code_expiry(now())));
end $$;
grant execute on function approve_pairing(text, text, text, text, text, text, uuid, uuid, text) to service_role;   -- declared outside god_operations() (god.ts)

-- step 2 of pairing (ADR-017 points 2, 5 and 6): the one function that makes a paired credential. The code is used up whatever the
-- answer, so it is tried once. A refusal is answered in the status form, so the use of the code is kept: channel:credential_invalid
create function redeem_pairing_code(p_code_sha256 text, p_code_verifier text, p_client text, p_redirect_uri text, p_credential_sha256 text)
  returns jsonb language plpgsql security definer set search_path = public as $$
declare a pairing_authorizations; v_id uuid; v_expires timestamptz := paired_credential_expiry(now());
begin
  perform maintenance_guard();   -- a write refuses while a maintenance window is open (DEC-126)
  if p_credential_sha256 is null or p_credential_sha256 !~ '^[0-9a-f]{64}$' then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the new credential''s SHA-256 is 64 hexadecimal characters' using errcode = 'P0001';
  end if;
  select * into a from pairing_authorizations where code_sha256 = p_code_sha256 for update;
  if not found or a.used_at is not null then
    return jsonb_build_object('status', 'refused', 'reason', 'channel:credential_invalid');
  end if;
  update pairing_authorizations set used_at = now() where id = a.id;
  if a.expires_at <= now() or a.client is distinct from p_client or a.redirect_uri is distinct from p_redirect_uri
     or p_code_verifier is null or p_code_verifier !~ '^[A-Za-z0-9._~-]{43,128}$'
     or translate(rtrim(encode(sha256(convert_to(p_code_verifier, 'UTF8')), 'base64'), '='), '+/', '-_') is distinct from a.code_challenge
     or not is_admitted(a.user_id) then
    return jsonb_build_object('status', 'refused', 'reason', 'channel:credential_invalid');
  end if;
  -- pairing the same device again replaces the earlier credential (REQ-CH-03). The lock makes two redemptions for the same
  -- person and device wait for each other, so the second revokes the first (review L1).
  perform pg_advisory_xact_lock(hashtextextended('paired_credentials:' || a.user_id::text || ':' || a.device_label, 0));
  update paired_credentials set revoked_at = now(), revoked_by = a.user_id
    where user_id = a.user_id and device_label = a.device_label and revoked_at is null;
  insert into paired_credentials (user_id, device_label, source, hash, expires_at)
    values (a.user_id, a.device_label, a.source, p_credential_sha256, v_expires) returning id into v_id;
  update pairing_authorizations set credential_id = v_id where id = a.id;
  return jsonb_build_object('status', 'paired', 'credential_id', v_id, 'user_id', a.user_id, 'source', a.source, 'expires_at', v_expires);
end $$;
grant execute on function redeem_pairing_code(text, text, text, text, text) to service_role;   -- declared outside god_operations() (god.ts)

-- the person or S revokes a paired credential; anyone else is answered as for one that does not exist
create function revoke_paired_credential(p_credential uuid, p_actor uuid, p_request_id uuid) returns jsonb
  language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; c paired_credentials;
begin
  perform maintenance_guard();   -- a write refuses while a maintenance window is open (DEC-126)
  v_resp := replay(p_request_id, 'revoke_paired_credential', p_actor); if v_resp is not null then return v_resp; end if;
  select * into c from paired_credentials
    where id = p_credential and p_actor is not null and is_admitted(p_actor) and (user_id = p_actor or is_org_admin(p_actor)) for update;
  if not found then raise exception 'ERR_NOT_FOUND: [core:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  if c.revoked_at is not null then
    v_resp := jsonb_build_object('status', 'unchanged', 'credential_id', c.id, 'state', 'revoked', 'revoked_at', c.revoked_at);
  else
    update paired_credentials set revoked_at = now(), revoked_by = p_actor where id = c.id;
    v_resp := jsonb_build_object('status', 'revoked', 'credential_id', c.id, 'state', 'revoked', 'revoked_at', now());
  end if;
  return log_and_return(p_request_id, 'revoke_paired_credential', p_actor, v_resp);
end $$;
grant execute on function revoke_paired_credential(uuid, uuid, uuid) to service_role;   -- declared outside god_operations() (god.ts)

-- ---------- the functions that take the channel (generated from the schema snapshot of 0162; channels.ts CHANNEL_FUNCTIONS) ----------
-- The subject lock of a GOD act, in one function for approve_god_act and propose_god_act (review of 736ca8df8, L-c).
-- An act of end_admission first locks the org_admins rows. Then it locks each project where the person has a current
-- membership, in id order. Then it locks its subject, the users row, FOR UPDATE (DEC-421, DEC-451). Any other act locks its
-- subject FOR UPDATE for a delete and FOR NO KEY UPDATE else. p_kind is null for the installation and a job route: no row.
-- A membership that started after the project locks and before the users row lock has a project that is not locked. Then
-- end_admission would lock it after the users row. So the act refuses with god:subject_stale and nothing changes (review of
-- 071da7e15, M-1). After the users row lock no membership starts: the foreign key check of each insert into memberships takes
-- FOR KEY SHARE on that row (review of 736ca8df8, M-a).
create function god_act_subject_lock(p_fn text, p_change text, p_kind text, p_id uuid, p_at_approval boolean) returns void
language plpgsql security definer set search_path = public as $$
declare v_locked uuid[] := '{}';
begin
  if p_fn = 'end_admission' then
    perform 1 from org_admins where effective_to is null for update;
    select coalesce(array_agg(x.id), '{}') into v_locked from (select p.id from projects p
      where p.id in (select ms.project_id from memberships ms where ms.user_id = p_id and ms.effective_to is null)
      order by p.id for no key update) x;
  end if;
  if p_kind is not null then
    execute format('select 1 from public.%I where id = $1 for ' || case when p_change = 'delete' or p_fn = 'end_admission' then 'update' else 'no key update' end,
                   p_kind) using p_id;
  end if;
  if p_fn = 'end_admission' and exists (select 1 from memberships ms where ms.user_id = p_id and ms.effective_to is null
                                          and ms.project_id <> all(v_locked)) then
    raise exception 'ERR_STALE: [god:subject_stale] A membership of the person started while the act ran. Detail: a membership started after the act locked the person''s projects; nothing changed, and %',
      case when p_at_approval then 'the act stays proposed; try the approval again' else 'no act is written; try the proposal again' end using errcode = 'P0001';
  end if;
end $$;
revoke execute on function god_act_subject_lock(text, text, text, uuid, boolean) from public, anon, authenticated, service_role;

drop function public.gate1_approve(p_revision uuid, p_subject_sha256 text, p_actor uuid, p_request_id uuid, p_override uuid, p_rationale text);
drop function public.gate2_accept(p_submission uuid, p_submission_sha256 text, p_actor uuid, p_request_id uuid, p_override uuid, p_generated_scope jsonb, p_rationale text);
drop function public.approve_god_act(p_act uuid, p_statement_sha256 text, p_actor uuid, p_request_id uuid);
drop function public.create_direction_token(p_identity uuid, p_session_id text, p_expires_at timestamp with time zone, p_token_sha256 text, p_actor uuid, p_request_id uuid);
drop function public.revoke_direction_token(p_token uuid, p_actor uuid, p_request_id uuid);
drop function public.register_service_identity(p_name text, p_answerable uuid, p_unattended boolean, p_expires_at timestamp with time zone, p_credential_sha256 text, p_actor uuid, p_request_id uuid);
drop function public.retire_service_identity(p_identity uuid, p_actor uuid, p_request_id uuid);
drop function public.rotate_service_credential(p_identity uuid, p_expires_at timestamp with time zone, p_credential_sha256 text, p_actor uuid, p_request_id uuid);
drop function public.grant_god(p_user uuid, p_actor uuid, p_request_id uuid);
drop function public.grant_god(p_user uuid, p_standing_statement text, p_actor uuid, p_request_id uuid);
drop function public.revoke_god(p_user uuid, p_actor uuid, p_request_id uuid);
drop function public.correct_god_entry(p_seq bigint, p_reason text, p_fields jsonb, p_actor uuid, p_request_id uuid);
drop function public.set_answerable_person(p_identity uuid, p_person uuid, p_actor uuid, p_request_id uuid);
drop function public.delivery_view(p_delivery uuid, p_actor uuid);
drop function public.god_entries_for_project(p_project uuid, p_actor uuid);
drop function public.god_record_view(p_actor uuid);
drop function public.god_subject_digest(p_kind text, p_id text, p_actor uuid, p_operation text, p_args jsonb);
drop function public.package_view(p_package uuid, p_actor uuid);
drop function public.project_view(p_project uuid, p_actor uuid);
drop function public.propose_god_act(p_operation text, p_rule_codes jsonb, p_subject_kind text, p_subject_id text, p_subject_sha256 text, p_args jsonb, p_direction_token_sha256 text, p_session_id text, p_actor uuid, p_request_id uuid);
drop function public.revision_view(p_revision uuid, p_actor uuid);
drop function public.end_admission(p_user uuid, p_reason text, p_actor uuid, p_request_id uuid);
drop function public.create_pairing_code(p_actor uuid, p_request_id uuid);
drop function public.hand_over_org_admin(p_to uuid, p_actor uuid, p_request_id uuid);
drop function public.admit_user(p_user uuid, p_email text, p_actor uuid, p_request_id uuid);
drop function public.appoint_approver(p_project uuid, p_user uuid, p_actor uuid, p_request_id uuid);
drop function public.set_module_state(p_module text, p_state text, p_actor uuid, p_request_id uuid);
drop function public.cancel_owner_recovery(p_actor uuid, p_decision_id uuid, p_request_id uuid);
drop function public.create_project(p_name text, p_approver uuid, p_actor uuid, p_request_id uuid);
drop function public.designate_evidence_reviewer(p_project uuid, p_user uuid, p_actor uuid, p_request_id uuid);
drop function public.set_full_separation(p_required boolean, p_actor uuid, p_request_id uuid);

CREATE OR REPLACE FUNCTION public.connector_identity(p_actor uuid)
 RETURNS void
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if p_actor is null or not is_service_user(p_actor) or not is_current_god(p_actor, 'agent') then
    raise exception 'ERR_FORBIDDEN: [god:not_god_holder] Only a current GOD holder proposes a GOD act. An agent or service identity is its own connector only while it holds GOD.' using errcode = 'P0001';
  end if;
end $function$;

CREATE FUNCTION public.end_admission(p_user uuid, p_reason text, p_actor uuid, p_request_id uuid, p_channel text DEFAULT 'session'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_email text; v_admitted timestamptz; v_refusal text; v_decision uuid;
        v_members integer; v_god integer := 0; v_devices integer; v_jobs integer; v_keys integer; h god_holders;
begin
  if p_channel is distinct from 'session' then
    raise exception 'ERR_FORBIDDEN: [channel:approval_needs_session] An approval is given only in the person''s signed-in browser session, never with a credential.' using errcode = 'P0001';
  end if;
  perform maintenance_guard();
  perform set_config('cyberos.core_write', 'end_admission', true);   -- a declared core writer (0144, ADR-014 point 4)
  v_resp := replay(p_request_id, 'end_admission', p_actor); if v_resp is not null then return v_resp; end if;
  -- who is S, never set aside (revision v0.26.3, DEC-370 B1): ending S's or a holder's admission is S's alone, god:not_owner; any
  -- other person's, the uncoded status-form core:not_owner as before (0147, M3)
  if p_actor is null or not is_org_admin(p_actor) then
    if is_org_admin(p_user) or is_current_god(p_user, 'session') then
      raise exception 'ERR_FORBIDDEN: [god:not_owner] Only the organization owner ends the admission of the organization owner or of a GOD holder, also not by a GOD act.' using errcode = 'P0001';
    end if;
    if not god_set_aside('core:not_owner', 'users', p_user) then return jsonb_build_object('status', 'refused', 'reason', 'core:not_owner'); end if;
  end if;
  if p_reason is null or btrim(p_reason) = '' or length(p_reason) > 1000 then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: give the reason for ending this admission (1 to 1000 characters)' using errcode = 'P0001';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('god:record', 0));   -- before the first lock of a row and the first write (0147)
  perform 1 from org_admins where effective_to is null for update;   -- serializes with the owner moves (0110)
  -- each project where the person has a current membership, in id order, before the users row (DEC-421; ADR-013 point 1;
  -- revision v0.27.1, DEC-451). appoint_approver, add_member and designate_evidence_reviewer lock the project and then the
  -- users row, so the two orders agree. An act of end_admission takes the same locks in the same order before its subject row
  -- (approve_god_act, propose_god_act). No approver is appointed while this runs. FOR NO KEY UPDATE conflicts with the FOR
  -- UPDATE of appoint_approver, add_member and designate_evidence_reviewer. It lets an insert with a foreign key to the project
  -- continue (review of 23dbfb00c, L1).
  perform 1 from projects p where p.id in (select ms.project_id from memberships ms where ms.user_id = p_user and ms.effective_to is null)
   order by p.id for no key update;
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
GRANT EXECUTE ON FUNCTION public.end_admission(p_user uuid, p_reason text, p_actor uuid, p_request_id uuid, p_channel text) TO service_role;

CREATE OR REPLACE FUNCTION public.god_act_use_state(a god_acts)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select case
    when a.state <> 'applied'
      or not (a.operation in ('queue_inference', 'create_pairing_code')
              or (a.operation = 'run_job' and 'job:scheduler_only' = any(a.rule_codes))
              or (a.operation = 'god_read' and a.direction_token is not null and is_service_user(a.holder))) then 'none'
    when a.used_at is not null then 'used'
    when a.decided_at <= now() - god_act_use_window() then 'lapsed'
    when not is_current_god(a.holder, 'session') or god_holding_ref(a.holder) is distinct from a.holder_ref then 'holding_changed'
    else 'unused' end
$function$;

CREATE OR REPLACE FUNCTION public.god_holding_ref(p_user uuid)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select case when not is_current_god(p_user, 'session') then null
              when is_org_admin(p_user) then 'owner:' || (select o.id::text from org_admins o where o.user_id = p_user and o.effective_to is null)
              else (select h.id::text from god_holders h where h.user_id = p_user and h.effective_to is null order by h.effective_from desc limit 1) end
$function$;

CREATE OR REPLACE FUNCTION public.inference_admitted(p_user uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select case when is_service_user(p_user) then is_current_god(p_user, 'session') else is_admitted(p_user) end;
$function$;

CREATE OR REPLACE FUNCTION public.inference_member(p_project uuid, p_user uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select case when is_service_user(p_user) then is_current_god(p_user, 'session') else is_current_member(p_project, p_user) end;
$function$;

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
                         'is_god', is_current_god(u.id, 'session'), 'is_org_admin', is_org_admin(u.id)) order by u.email)
                       from users u where u.kind = 'person' and u.admitted_at is not null), '[]'::jsonb),
    -- the service identities (0147, REQ-GOD-01, REQ-GOD-02): each an agent, with the person who answers for it, its unattended mark,
    -- its current credential's expiry and whether it holds GOD; a retired one is listed with when it was retired
    'identities', coalesce((select jsonb_agg(jsonb_build_object('user_id', s.user_id, 'name', s.name, 'kind', 'agent',
                         'answerable_user_id', s.answerable_user_id,
                         'answerable_email', (select email from users where id = s.answerable_user_id), 'unattended', s.unattended,
                         -- whether the answerable person is admitted now: an act may have set aside core:person_is_answerable or
                         -- core:answerable_not_admitted (audit L-6)
                         'answerable_admitted', is_admitted(s.answerable_user_id),
                         'created_at', s.created_at, 'retired_at', s.retired_at,
                         'credential_expires_at', (select c.expires_at from service_credentials c where c.identity = s.user_id and c.ended_at is null),
                         -- the current credential's state from the function the sign-in reads; null when it has none (audit L-6)
                         'credential_state', (select service_credential_state(c.ended_at, c.expires_at, s.retired_at) from service_credentials c
                                               where c.identity = s.user_id order by c.ended_at is null desc, c.created_at desc, c.id limit 1),
                         'is_god', is_current_god(s.user_id, 'session'),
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

CREATE FUNCTION public.gate1_approve(p_revision uuid, p_subject_sha256 text, p_actor uuid, p_request_id uuid, p_override uuid DEFAULT NULL::uuid, p_rationale text DEFAULT NULL::text, p_channel text DEFAULT 'session'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_project uuid; v_package uuid; v_status text; v_sha text; v_pred uuid; v_current uuid; v_dec uuid; v_existing record; v_rule text;
  v_case jsonb; v_ir uuid; v_other uuid; v_reviewed jsonb := '[]'::jsonb;
begin
  if p_channel is distinct from 'session' then
    raise exception 'ERR_FORBIDDEN: [channel:approval_needs_session] An approval is given only in the person''s signed-in browser session, never with a credential.' using errcode = 'P0001';
  end if;
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'gate1_approve', p_actor); if v_resp is not null then return v_resp; end if;
  select r.project_id, r.package_id, r.status, r.content_sha256, r.predecessor_id into v_project, v_package, v_status, v_sha, v_pred from package_revisions r where r.id = p_revision;
  if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  if not is_current_member(v_project, p_actor) then if not god_set_aside('C-06-membership', 'package_revisions', p_revision) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;   -- before anything is disclosed (F-046)
  perform 1 from projects where id = v_project for no key update;              -- orders the authority checks with appointment and removal (F-089)
  perform 1 from packages where id = v_package for update;                       -- serializes concurrent decisions on this package
  perform pg_advisory_xact_lock_shared(hashtextextended('team:separation', 0));   -- one setting for the verdict (set_full_separation, 0122)
  v_case := team_case(v_package);                                                -- the case, read under the locks (REQ-TEAM-02, 0125)
  select current_approved_revision into v_current from packages where id = v_package;
  select status into v_status from package_revisions where id = p_revision;      -- re-read under lock

  select * into v_existing from decisions where revision_id = p_revision and gate = 1;
  if found then                                                                   -- idempotent replay returns the existing decision (409 at the API)
    return log_and_return(p_request_id, 'gate1_approve', p_actor, jsonb_build_object('status', 'already_decided', 'decision_id', v_existing.id, 'verdict', v_existing.verdict, 'actor_id', v_existing.actor_id, 'decided_at', v_existing.decided_at, 'override_id', v_existing.override_id));
  end if;
  -- Set aside only by a GOD act (REQ-GOD-05), never by an override row (C-32): actor identity, subject digest, ordering, immutability of decided revisions.
  if not is_current_approver(v_project, p_actor) then if not god_set_aside('sdd:not_approver', 'package_revisions', p_revision) then raise exception 'ERR_FORBIDDEN: [sdd:not_approver] This is refused because only the project''s designated approver does this. Ask the approver, or ask the organization owner to appoint a new approver. Detail: not the current designated approver' using errcode = 'P0001'; end if; end if;
  if p_subject_sha256 <> v_sha then if not god_set_aside('sdd:subject_changed', 'package_revisions', p_revision) then raise exception 'ERR_STALE: [sdd:subject_changed] This is refused because the record changed after it was read: its fingerprint no longer matches. Reload it and try again. Detail: subject digest does not match' using errcode = 'P0001'; end if; end if;
  if v_status in ('approved', 'superseded') then if not god_set_aside('C-10', 'package_revisions', p_revision) then raise exception 'ERR_UNPROCESSABLE: [C-10] Gate 1 approves a revision only when it is ready: its specification, criteria, plan and tasks complete and its blocking items resolved. Detail: revision is not ready (status %)', v_status using errcode = 'P0001'; end if; end if;
  -- The cited override, if any, must sit on this exact subject and name a rule Gate 1 checks (C-10 readiness, C-11 review).
  if p_override is not null then v_rule := gate_override_rule(p_override, 'revision', p_revision, v_sha, array['C-10', 'C-11']); end if;
  -- Overridable process condition 1 (C-32): readiness (C-10, AC-09). Same check order as 0006 when nothing is cited.
  if v_status <> 'ready' and v_rule is distinct from 'C-10' then
    if not god_set_aside('C-10', 'package_revisions', p_revision) then raise exception 'ERR_UNPROCESSABLE: [C-10] Gate 1 approves a revision only when it is ready: its specification, criteria, plan and tasks complete and its blocking items resolved. Detail: revision is not ready (status %)', v_status using errcode = 'P0001'; end if;
  end if;
  -- Set aside only by a GOD act (REQ-GOD-05), never by an override row (C-09, C-32): an accountable human is declared on the revision; a C-10 override above covers readiness
  -- only, never this (F-043). A ready revision always has one (readiness_blockers), so only a cited C-10 reaches it on a draft.
  if not exists (select 1 from contributions where revision_id = p_revision) then
    if not god_set_aside('sdd:attribution_missing', 'package_revisions', p_revision) then raise exception 'ERR_UNPROCESSABLE: [sdd:attribution_missing] This is refused because no accountable contributor is declared. Declare the contribution first. Detail: no contribution declared (U-06, C-09); the override control does not set attribution aside' using errcode = 'P0001'; end if;
  end if;
  if revision_out_of_date(p_revision) then   -- the label's own function, read under the package lock (0109)
    if not god_set_aside('sdd:revision_superseded', 'package_revisions', p_revision) then raise exception 'ERR_STALE: [sdd:revision_superseded] This is refused because a newer approved revision exists. Work from the current approved revision. Detail: a newer approved revision exists; this revision does not build on it' using errcode = 'P0001'; end if;
  end if;
  -- Overridable process condition 2: the own-contribution review (C-11, AC-10), by the package's case (REQ-TEAM-03, 0125).
  -- One person: the only counted person is the approver, so the only contributor; the independent review of the exact digest
  -- takes the other member's review's place, or a cited C-11 override stands in.
  -- 0132 (review H-1, M-1): the condition is review_condition_met, the function revision_view shows.
  if v_case->>'case' = 'one' then v_ir := independent_review_ok('revision', p_revision, v_sha); end if;
  if v_rule is distinct from 'C-11' and not review_condition_met('revision', p_revision, p_actor, v_case->>'case') then
    if v_case->>'case' = 'one' then
      if not god_set_aside('team:independent_review_missing', 'package_revisions', p_revision) then raise exception 'ERR_UNPROCESSABLE: [team:independent_review_missing] No independent review of this exact subject is recorded.' using errcode = 'P0001'; end if;
    end if;
    -- Two people (DEC-314 Q6): the other counted person reviews; when they are no longer a member, say who clears it.
    if v_case->>'case' = 'two' then
      select x::uuid into v_other from jsonb_array_elements_text(v_case->'counted') x where x::uuid <> p_actor limit 1;
      if v_other is not null and not is_current_member(v_project, v_other) then
        if not is_admitted(v_other) then
          if not god_set_aside('team:other_person_not_member', 'package_revisions', p_revision) then raise exception 'ERR_UNPROCESSABLE: [team:other_person_not_member] The other counted person must review this subject, and they are not a current member. The organization owner admits them again first, then the approver adds them as a member, or a rule-override holder records an override of the review by another member.' using errcode = 'P0001'; end if;
        end if;
        if not god_set_aside('team:other_person_not_member', 'package_revisions', p_revision) then raise exception 'ERR_UNPROCESSABLE: [team:other_person_not_member] The other counted person must review this subject, and they are not a current member. The approver adds them as a member again, or a rule-override holder records an override of the review by another member.' using errcode = 'P0001'; end if;
      end if;
    end if;
    if not god_set_aside('C-11', 'package_revisions', p_revision) then raise exception 'ERR_UNPROCESSABLE: [C-11] When the approver contributed to the exact subject of a gate, another project member reviews that exact subject first. Detail: review required — the approver contributed to this subject (C-11)' using errcode = 'P0001'; end if;
  end if;
  -- 0083 (REQ-J03-06): only an unresolved blocking finding blocks; a resolved one no longer does
  if unresolved_blocking_findings(p_revision, v_sha) > 0 then
    if not god_set_aside('C-10', 'package_revisions', p_revision) then raise exception 'ERR_UNPROCESSABLE: [C-10] Gate 1 approves a revision only when it is ready: its specification, criteria, plan and tasks complete and its blocking items resolved. Detail: unresolved blocking findings recorded on this subject (%); the raiser or the approver resolves each', unresolved_blocking_findings(p_revision, v_sha) using errcode = 'P0001'; end if;   -- not stood in for at Gate 1
  end if;

  -- The label (REQ-TEAM-06): who reviewed, in the two-person case, are the reviewers of the exact digest the gate counted.
  if v_case->>'case' = 'two' and exists (select 1 from contributions where revision_id = p_revision and human_id = p_actor) then
    v_reviewed := to_jsonb(array(select distinct rv.reviewer_id from reviews rv where rv.revision_id = p_revision and rv.subject_sha256 = v_sha and rv.reviewer_id <> p_actor order by 1));
  end if;
  insert into decisions (project_id, package_id, revision_id, gate, verdict, subject_sha256, actor_id, request_id, override_id, rationale, team_label)
    values (v_project, v_package, p_revision, 1, 'approve', v_sha, p_actor, p_request_id, p_override, nullif(btrim(p_rationale), ''),
      jsonb_build_object('case', v_case->'case', 'counted', v_case->'counted', 'full_separation_required', v_case->'full_separation_required',
        'independent_review_id', v_ir, 'assessed_by', '[]'::jsonb, 'reviewed_by', v_reviewed)) returning id into v_dec;
  if v_current is not null then update package_revisions set status = 'superseded' where id = v_current; end if;
  update package_revisions set status = 'approved' where id = p_revision;
  update packages set current_approved_revision = p_revision where id = v_package;
  return log_and_return(p_request_id, 'gate1_approve', p_actor, jsonb_build_object('status', 'approved', 'decision_id', v_dec, 'revision_id', p_revision, 'subject_sha256', v_sha, 'superseded_revision_id', v_current, 'override_id', p_override, 'override_rule', v_rule, 'rationale', nullif(btrim(p_rationale), '')));
end $function$;
GRANT EXECUTE ON FUNCTION public.gate1_approve(p_revision uuid, p_subject_sha256 text, p_actor uuid, p_request_id uuid, p_override uuid, p_rationale text, p_channel text) TO service_role;

CREATE FUNCTION public.gate2_accept(p_submission uuid, p_submission_sha256 text, p_actor uuid, p_request_id uuid, p_override uuid DEFAULT NULL::uuid, p_generated_scope jsonb DEFAULT NULL::jsonb, p_rationale text DEFAULT NULL::text, p_channel text DEFAULT 'session'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; s submissions; v_current uuid; v_latest integer; v_existing record; v_block jsonb; v_dec uuid; v_rule text;
        v_changed text[]; v_version text; v_units text[]; v_applies boolean; v_contract uuid; v_run uuid; v_proof jsonb := '{}'::jsonb; v_gs_block jsonb := '[]'::jsonb; v_gs jsonb;
        v_ack_need uuid[]; v_ack uuid[]; v_missing text;
        v_case jsonb; v_ir uuid; v_other uuid; v_reviewed jsonb := '[]'::jsonb; v_assessed jsonb := '[]'::jsonb;
begin
  if p_channel is distinct from 'session' then
    raise exception 'ERR_FORBIDDEN: [channel:approval_needs_session] An approval is given only in the person''s signed-in browser session, never with a credential.' using errcode = 'P0001';
  end if;
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'gate2_accept', p_actor); if v_resp is not null then return v_resp; end if;
  select * into s from submissions where id = p_submission;
  if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  if not is_current_member(s.project_id, p_actor) then if not god_set_aside('C-06-membership', 'submissions', p_submission) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;   -- before anything is disclosed (F-046)
  perform 1 from projects where id = s.project_id for no key update;           -- orders the authority checks with appointment and removal (F-089)
  perform 1 from packages where id = s.package_id for update;                    -- serializes with Gate 1 supersession and other Gate 2 calls
  perform pg_advisory_xact_lock_shared(hashtextextended('team:separation', 0));   -- one setting for the verdict (set_full_separation, 0122)
  v_case := team_case(s.package_id);                                             -- the case, read under the locks (REQ-TEAM-02, 0126)
  select current_approved_revision into v_current from packages where id = s.package_id;

  select * into v_existing from decisions where submission_id = p_submission and gate = 2;
  if found then                                                                    -- the decision stands; a retry returns it (409 at the API)
    return log_and_return(p_request_id, 'gate2_accept', p_actor, jsonb_build_object('status', 'already_decided', 'decision_id', v_existing.id,
      'verdict', v_existing.verdict, 'actor_id', v_existing.actor_id, 'decided_at', v_existing.decided_at, 'package_id', s.package_id, 'override_id', v_existing.override_id,
      'generated_scope', v_existing.generated_scope));
  end if;
  if not is_current_approver(s.project_id, p_actor) then if not god_set_aside('sdd:not_approver', 'submissions', p_submission) then raise exception 'ERR_FORBIDDEN: [sdd:not_approver] This is refused because only the project''s designated approver does this. Ask the approver, or ask the organization owner to appoint a new approver. Detail: not the current designated approver' using errcode = 'P0001'; end if; end if;
  if p_submission_sha256 is distinct from s.content_sha256 then if not god_set_aside('sdd:subject_changed', 'submissions', p_submission) then raise exception 'ERR_STALE: [sdd:subject_changed] This is refused because the record changed after it was read: its fingerprint no longer matches. Reload it and try again. Detail: submission digest does not match' using errcode = 'P0001'; end if; end if;
  if v_current is distinct from s.revision_id then
    if not god_set_aside('sdd:revision_superseded', 'submissions', p_submission) then raise exception 'ERR_STALE: [sdd:revision_superseded] This is refused because a newer approved revision exists. Work from the current approved revision. Detail: the package''s approved revision has changed; this submission implements a superseded revision (AC-14)' using errcode = 'P0001'; end if;
  end if;
  select max(version) into v_latest from submissions where delivery_id = s.delivery_id;
  if v_latest <> s.version then
    if not god_set_aside('sdd:version_superseded', 'submissions', p_submission) then raise exception 'ERR_STALE: [sdd:version_superseded] This is refused because a later version of this delivery exists. Use the latest version. Detail: version % of this delivery exists; only the latest version can be accepted (AC-17)', v_latest using errcode = 'P0001'; end if;
  end if;
  -- Set aside only by a GOD act (REQ-GOD-05), never by an override row (C-32): actor, digest, superseded scope (C-14 ordering), latest version (AC-17), attribution (C-09),
  -- and work outside the approved revision's tasks (AC-29; scope is no process rule C-32 lets an override bypass; 0076).
  if not exists (select 1 from submission_declarations d where d.submission_id = p_submission and d.role = 'contributor') then
    if not god_set_aside('sdd:attribution_missing', 'submissions', p_submission) then raise exception 'ERR_UNPROCESSABLE: [sdd:attribution_missing] This is refused because no accountable contributor is declared. Declare the contribution first. Detail: no accountable contributor declared (U-06, C-09); the override control does not set attribution aside' using errcode = 'P0001'; end if;
  end if;
  if try_uuid(p_generated_scope->>'run_manifest_id') is not null
     and not exists (select 1 from run_manifests r where r.id = try_uuid(p_generated_scope->>'run_manifest_id') and r.project_id = s.project_id) then
    -- a run of another project is a fact, as a missing run is: one answer, and no act sets it aside, so an act never binds a run
    -- of another tenant (security review of the fix round, existence across projects)
    raise exception 'ERR_UNPROCESSABLE: [sdd:run_not_of_project] The run named is not a run manifest of this project. Detail: the cited run is not a run manifest of this project; a run of another project is never cited (0078)' using errcode = 'P0001';
  end if;
  if try_uuid(p_generated_scope->>'run_manifest_id') is not null
     and not exists (select 1 from submission_runs sr where sr.submission_id = p_submission and sr.run_manifest_id = try_uuid(p_generated_scope->>'run_manifest_id')) then
    if not god_set_aside('sdd:run_not_named', 'submissions', p_submission) then raise exception 'ERR_UNPROCESSABLE: [sdd:run_not_named] This is refused because the run cited is not one this delivered version names. Cite a run the version names. Detail: the cited run is not one this version names; a delivery names the runs that produced it when it is submitted, and an acceptance cites one of them (DEC-133)' using errcode = 'P0001'; end if;
  end if;
  v_block := scope_blockers(p_submission, try_uuid(p_generated_scope->>'run_manifest_id'));   -- the run this acceptance cites, too (0077)
  if jsonb_array_length(v_block) > 0 then
    if not god_set_aside('C-12', 'submissions', p_submission) then raise exception 'ERR_UNPROCESSABLE: [C-12] Acceptance needs every required criterion satisfied by evidence for the exact delivered version, no unresolved blocking finding, and the required review. Detail: not acceptable: %; the override control does not set scope aside', (select string_agg(x, '; ') from jsonb_array_elements_text(v_block) x) using errcode = 'P0001'; end if;
  end if;
  -- DEC-136: a run of the delivered commit Gate 2 does not count, recorded by the submission, that worked out of scope never blocks,
  -- but the approver acknowledges each one; acknowledging is not an override (no override stands in for it) and does not count it
  v_ack_need := runs_to_acknowledge(p_submission, try_uuid(p_generated_scope->>'run_manifest_id'));
  if jsonb_typeof(p_generated_scope) = 'object' and p_generated_scope ? 'acknowledged_runs'
     and (jsonb_typeof(p_generated_scope->'acknowledged_runs') <> 'array'
          or exists (select 1 from jsonb_array_elements(p_generated_scope->'acknowledged_runs') x where jsonb_typeof(x) <> 'string' or try_uuid(x #>> '{}') is null)) then
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: acknowledged_runs is a list of run manifest ids (DEC-136)' using errcode = 'P0001';
  end if;
  if exists (select 1 from jsonb_array_elements_text(case when jsonb_typeof(p_generated_scope) = 'object' and jsonb_typeof(p_generated_scope->'acknowledged_runs') = 'array'
                                                      then p_generated_scope->'acknowledged_runs' else '[]'::jsonb end) x group by try_uuid(x) having count(*) > 1) then
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: a run is acknowledged once (DEC-136)' using errcode = 'P0001';
  end if;
  select coalesce(array_agg(distinct try_uuid(x)), '{}') into v_ack
    from jsonb_array_elements_text(case when jsonb_typeof(p_generated_scope) = 'object' and jsonb_typeof(p_generated_scope->'acknowledged_runs') = 'array'
                                        then p_generated_scope->'acknowledged_runs' else '[]'::jsonb end) x;
  select string_agg(x::text, ', ' order by x::text) into v_missing from unnest(v_ack_need) x where not x = any(v_ack);
  if v_missing is not null then
    if not god_set_aside('sdd:runs_out_of_scope', 'submissions', p_submission) then raise exception 'ERR_UNPROCESSABLE: [sdd:runs_out_of_scope] This is refused because runs of the delivered output worked on tasks outside the approved revision and are not acknowledged. Acknowledge each such run. Detail: run(s) % of the delivered output worked on tasks outside the approved revision and are not counted (neither named nor recorded by the submitter or a declared human); the approver acknowledges each to accept (DEC-136)', v_missing using errcode = 'P0001'; end if;
  end if;
  select string_agg(x::text, ', ' order by x::text) into v_missing from unnest(v_ack) x where not x = any(v_ack_need);
  if v_missing is not null then
    if not god_set_aside('sdd:acknowledgement_not_needed', 'submissions', p_submission) then raise exception 'ERR_UNPROCESSABLE: [sdd:acknowledgement_not_needed] This is refused because the runs named need no acknowledgement: only uncounted out-of-scope runs of the delivered output are acknowledged. Leave them out. Detail: run(s) % need no acknowledgement; only uncounted out-of-scope runs of the delivered output are acknowledged (DEC-136)', v_missing using errcode = 'P0001'; end if;
  end if;
  -- The cited override, if any, must sit on this exact delivered version and name a rule Gate 2 checks (C-11 review, C-12 evidence).
  if p_override is not null then v_rule := gate_override_rule(p_override, 'delivery', p_submission, s.content_sha256, array['C-11', 'C-12']); end if;
  -- The own-contribution review (C-11), by the package's case (REQ-TEAM-03, ADR-013 point 4; 0126). One person: the independent
  -- review of the exact version, or a cited C-11 override, in place of approver_contributed_to/own_review_present.
  -- 0132 (review H-1): the condition is review_condition_met, the function delivery_view shows.
  if v_case->>'case' = 'one' then v_ir := independent_review_ok('delivery', p_submission, s.content_sha256); end if;
  if v_rule is distinct from 'C-11' and not review_condition_met('delivery', p_submission, p_actor, v_case->>'case') then   -- 0109: the acting approver is the current approver here
    if v_case->>'case' = 'one' then
      if not god_set_aside('team:independent_review_missing', 'submissions', p_submission) then raise exception 'ERR_UNPROCESSABLE: [team:independent_review_missing] No independent review of this exact subject is recorded.' using errcode = 'P0001'; end if;
    end if;
    -- Two people (DEC-314 Q6): the other counted person reviews; when they are no longer a member, say who clears it (as at Gate 1).
    if v_case->>'case' = 'two' then
      select x::uuid into v_other from jsonb_array_elements_text(v_case->'counted') x where x::uuid <> p_actor limit 1;
      if v_other is not null and not is_current_member(s.project_id, v_other) then
        if not is_admitted(v_other) then
          if not god_set_aside('team:other_person_not_member', 'submissions', p_submission) then raise exception 'ERR_UNPROCESSABLE: [team:other_person_not_member] The other counted person must review this subject, and they are not a current member. The organization owner admits them again first, then the approver adds them as a member, or a rule-override holder records an override of the review by another member.' using errcode = 'P0001'; end if;
        end if;
        if not god_set_aside('team:other_person_not_member', 'submissions', p_submission) then raise exception 'ERR_UNPROCESSABLE: [team:other_person_not_member] The other counted person must review this subject, and they are not a current member. The approver adds them as a member again, or a rule-override holder records an override of the review by another member.' using errcode = 'P0001'; end if;
      end if;
    end if;
    if not god_set_aside('C-11', 'submissions', p_submission) then raise exception 'ERR_UNPROCESSABLE: [C-11] When the approver contributed to the exact subject of a gate, another project member reviews that exact subject first. Detail: review required — the approver contributed to this delivery (C-11, U-06 A)' using errcode = 'P0001'; end if;
  end if;
  -- AC-42: the decision states generated scope. Silence, a missing coverage-inventory version, a stale version (the inventory was
  -- reclassified since it was checked) and a statement that contradicts the inventory are refused whatever override is cited.
  if p_generated_scope is null or jsonb_typeof(p_generated_scope) <> 'object' then
    if not god_set_aside('sdd:generated_scope_missing', 'submissions', p_submission) then raise exception 'ERR_UNPROCESSABLE: [sdd:generated_scope_missing] This is refused because a Gate 2 decision states its generated scope. State the changed units and the coverage-inventory version checked. Detail: a Gate 2 decision states generated scope (AC-42) — the units the delivery changes and the coverage-inventory version checked; a decision silent on generated scope cannot be recorded' using errcode = 'P0001'; end if;
  end if;
  if coalesce(jsonb_typeof(p_generated_scope->'changed_units'), '') <> 'array' or jsonb_array_length(p_generated_scope->'changed_units') = 0
     or exists (select 1 from jsonb_array_elements(p_generated_scope->'changed_units') x where jsonb_typeof(x) <> 'string' or btrim(x #>> '{}') = '') then
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: generated scope names the units the delivery changes (a non-empty list of paths or components)' using errcode = 'P0001';
  end if;
  -- W4 (DEC-202; 0101): a machine path would put the approver's file system into a permanent record and match no inventory unit;
  -- the same pattern as parseGeneratedScope (MACHINE_PATH), so the service role cannot record what the API refuses
  select x into v_missing from jsonb_array_elements_text(p_generated_scope->'changed_units') x
   where x ~ '^[\t\n\v\f\r \u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]*(/|\\|~[A-Za-z0-9_.-]*([\\/]|[\t\n\v\f\r \u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]*$)|[A-Za-z]:[\\/]|[A-Za-z][A-Za-z0-9+.-]*:/|\$\{|\$[A-Z_][A-Z0-9_]*([\\/]|[\t\n\v\f\r \u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]*$)|%)|(^[\t\n\v\f\r \u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]*|[\\/])\.\.([\\/]|[\t\n\v\f\r \u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]*$)' limit 1;
  if v_missing is not null then
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: generated scope names repository-relative paths (no leading /) or component names, not "%"%', left(v_missing, 80),
      case when v_missing ~ '^[\t\n\v\f\r \u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]*~' then ' (a leading ~/ or ~user/ reads as a home directory, so a ~/ import alias is refused too: name the repository path it stands for)' else '' end
      using errcode = 'P0001';
  end if;
  if coalesce(jsonb_typeof(p_generated_scope->'applies'), '') <> 'boolean' then
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: generated scope states whether it applies (applies: true or false)' using errcode = 'P0001';
  end if;
  if coalesce(p_generated_scope->>'coverage_version', '') !~ '^[0-9a-f]{64}$' then
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: the generated-scope record names the coverage-inventory version it was checked against' using errcode = 'P0001';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('coverage:' || s.project_id, 0));   -- serializes with recording/reclassifying a unit
  v_version := coverage_inventory_version(s.project_id);
  if p_generated_scope->>'coverage_version' <> v_version then
    if not god_set_aside('sdd:coverage_changed', 'submissions', p_submission) then raise exception 'ERR_STALE: [sdd:coverage_changed] This is refused because the coverage inventory changed after the version that was checked. Check the generated scope against the current version. Detail: the coverage inventory changed since version % was checked (a unit was recorded or reclassified); check generated scope against version %',
      p_generated_scope->>'coverage_version', v_version using errcode = 'P0001'; end if;
  end if;
  select array_agg(distinct btrim(x)) into v_changed from jsonb_array_elements_text(p_generated_scope->'changed_units') x;
  v_units := generated_units_changed(s.project_id, v_changed);
  v_applies := cardinality(v_units) > 0;
  if (p_generated_scope->>'applies')::boolean and not v_applies then
    if not god_set_aside('sdd:generated_scope_mismatch', 'submissions', p_submission) then raise exception 'ERR_UNPROCESSABLE: [sdd:generated_scope_mismatch] This is refused because the generated scope stated does not match the coverage inventory. State it as the inventory shows. Detail: generated scope does not apply — none of the changed units is generated scope in coverage inventory %; record it as not applicable', v_version using errcode = 'P0001'; end if;
  elsif not (p_generated_scope->>'applies')::boolean and v_applies then
    if not god_set_aside('sdd:generated_scope_mismatch', 'submissions', p_submission) then raise exception 'ERR_UNPROCESSABLE: [sdd:generated_scope_mismatch] This is refused because the generated scope stated does not match the coverage inventory. State it as the inventory shows. Detail: generated scope applies — the delivery changes generated unit(s) % of coverage inventory %; non-applicability cannot be recorded',
      array_to_string(v_units, ', '), v_version using errcode = 'P0001'; end if;
  end if;
  v_contract := try_uuid(p_generated_scope->>'contract_id'); v_run := try_uuid(p_generated_scope->>'run_manifest_id');
  if v_applies then
    v_proof := generated_scope_proof(p_submission, generated_changes(s.project_id, v_changed), v_contract, v_run); v_gs_block := v_proof->'blockers';
  end if;

  -- Evidence sufficiency (AC-16) and the generated-scope proof (AC-42) are what a GOD override of C-12 on this exact version stands in for.
  v_block := acceptance_blockers(p_submission) || v_gs_block;
  if jsonb_array_length(v_block) > 0 and v_rule is distinct from 'C-12' then
    if not god_set_aside('C-12', 'submissions', p_submission) then raise exception 'ERR_UNPROCESSABLE: [C-12] Acceptance needs every required criterion satisfied by evidence for the exact delivered version, no unresolved blocking finding, and the required review. Detail: not acceptable: %', (select string_agg(x, '; ') from jsonb_array_elements_text(v_block) x) using errcode = 'P0001'; end if;
  end if;
  v_gs := jsonb_build_object('applies', v_applies,
    'condition', case when not v_applies then 'not_applicable' when jsonb_array_length(v_gs_block) = 0 then 'proof' else 'overridden' end,
    'coverage_version', v_version, 'changed_units', to_jsonb(v_changed), 'generated_units', to_jsonb(v_units), 'generated_changes', to_jsonb(generated_changes(s.project_id, v_changed)),
    'contract_id', case when v_applies then v_contract end, 'run_manifest_id', v_run, 'proof_id', v_proof->'proof_id',
    'override_id', case when jsonb_array_length(v_gs_block) > 0 then p_override end, 'overridden_conditions', v_gs_block,
    'acknowledged_runs', to_jsonb(v_ack_need));   -- DEC-136

  -- The label (REQ-TEAM-06, 0126): two people, who assessed (the latest assessment of each criterion) and, when the approver
  -- contributed, who reviewed the exact version (the reviews the gate counted); one person, the independent review counted.
  if v_case->>'case' = 'two' then
    v_assessed := to_jsonb(array(select distinct a.assessor_id from assessments a
      where a.submission_id = p_submission and a.criterion_id = any (revision_criteria(s.revision_id))
        and a.version = (select max(m.version) from assessments m where m.submission_id = p_submission and m.criterion_id = a.criterion_id) order by 1));
    if approver_contributed_to(p_submission) then
      v_reviewed := to_jsonb(array(select distinct r.reviewer_id from submission_reviews r
        where r.submission_id = p_submission and r.subject_sha256 = s.content_sha256 and not is_current_approver(s.project_id, r.reviewer_id) order by 1));
    end if;
  end if;
  insert into decisions (project_id, package_id, revision_id, submission_id, gate, verdict, subject_sha256, actor_id, request_id, override_id, generated_scope, rationale, team_label)
    values (s.project_id, s.package_id, s.revision_id, p_submission, 2, 'accept', s.content_sha256, p_actor, p_request_id, p_override, v_gs, nullif(btrim(p_rationale), ''),
      jsonb_build_object('case', v_case->'case', 'counted', v_case->'counted', 'full_separation_required', v_case->'full_separation_required',
        'independent_review_id', v_ir, 'assessed_by', v_assessed, 'reviewed_by', v_reviewed)) returning id into v_dec;
  return log_and_return(p_request_id, 'gate2_accept', p_actor, jsonb_build_object('status', 'accepted', 'decision_id', v_dec, 'submission_id', p_submission,
    'package_id', s.package_id, 'subject_sha256', s.content_sha256, 'override_id', p_override, 'override_rule', v_rule,
    'overridden_blockers', case when v_rule = 'C-12' then v_block else '[]'::jsonb end, 'generated_scope', v_gs, 'rationale', nullif(btrim(p_rationale), '')));
end $function$;
GRANT EXECUTE ON FUNCTION public.gate2_accept(p_submission uuid, p_submission_sha256 text, p_actor uuid, p_request_id uuid, p_override uuid, p_generated_scope jsonb, p_rationale text, p_channel text) TO service_role;

CREATE FUNCTION public.approve_god_act(p_act uuid, p_statement_sha256 text, p_actor uuid, p_request_id uuid, p_channel text DEFAULT 'session'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; a god_acts; op record; v_approver uuid; v_applied jsonb; v_sha text; v_input jsonb; v_state text;
begin
  if p_channel is distinct from 'session' then
    raise exception 'ERR_FORBIDDEN: [channel:approval_needs_session] An approval is given only in the person''s signed-in browser session, never with a credential.' using errcode = 'P0001';
  end if;
  perform set_config('cyberos.god_act_fn', 'approve_god_act', true);   -- the act function of this transaction (N6, P3)
  v_resp := replay(p_request_id, 'approve_god_act', p_actor); if v_resp is not null then return god_act_fn_done(v_resp); end if;
  -- An act of cancel_owner_recovery takes the owner lock before the GOD record's lock. hand_over_org_admin and move_org_admin
  -- take the two locks in this order. Without this order, the act holds god:record and waits for installation_settings. Then a
  -- handover holds installation_settings and waits for god:record (review of e10bed65c, M1).
  -- Only a party of a proposed act takes the owner lock (review of c5448bb62, low 1). The checks under the GOD record's lock
  -- below do not change.
  if exists (select 1 from god_acts g join god_operations() o on o.name = g.operation
              where g.id = p_act and o.fn = 'cancel_owner_recovery' and g.state = 'proposed' and p_actor is not null
                and (p_actor = coalesce(g.directing_user_id, g.holder) or p_actor = g.holder or is_org_admin(p_actor))) then
    lock table installation_settings in exclusive mode;
  end if;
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
  -- An act that names core:maintenance still takes the ROW SHARE lock of maintenance_windows here, before its row locks.
  -- maintenance_guard takes the same lock. Without it, end_admission takes this lock after the users row. set_maintenance takes
  -- EXCLUSIVE on maintenance_windows, then FOR KEY SHARE on its actor's users row. Then the act and set_maintenance can wait
  -- for each other (review of 8b9dc7e84, L-1).
  if not ('core:maintenance' = any(a.rule_codes)) then perform maintenance_guard(); else lock table maintenance_windows in row share mode; end if;
  select * into op from god_operations() o where o.name = a.operation;
  -- the subject's row, after the GOD record's lock and the act's (review round 1, M1), by the one function of the act path
  perform god_act_subject_lock(op.fn, op.change, case when a.subject_kind not in ('installation', 'job_route') then a.subject_kind end,
                               case when a.subject_kind not in ('installation', 'job_route') then a.subject_id::uuid end, true);
  -- the operation's input as it is now: a record it depends on changed since the proposal makes the act stale (DEC-385 S2)
  v_input := god_operation_input(a.operation, a.args, a.subject_id);
  v_sha := god_act_subject_sha256(a.operation, a.subject_kind, a.subject_id, v_input);
  -- the holding, the subject, the operation's input and the statement as they are now (spec section 6, REQ-GOD-05): changed since
  -- the statement, the act is stale and nothing else changes (review rounds 3, M1 and M3, and 4, M-1)
  -- the holding from god_act_approval_state, the function that can_approve and My work use (review round 1, L-1). After the
  -- refusals above, its state is holding_changed or waits; any state but waits makes the act stale
  if god_act_approval_state(a, p_actor) <> 'waits' or v_sha is null or v_sha is distinct from a.subject_sha256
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
GRANT EXECUTE ON FUNCTION public.approve_god_act(p_act uuid, p_statement_sha256 text, p_actor uuid, p_request_id uuid, p_channel text) TO service_role;

CREATE FUNCTION public.create_direction_token(p_identity uuid, p_session_id text, p_expires_at timestamp with time zone, p_token_sha256 text, p_actor uuid, p_request_id uuid, p_channel text DEFAULT 'session'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; s service_identities; v_id uuid;
begin
  if p_channel is distinct from 'session' then
    raise exception 'ERR_FORBIDDEN: [channel:approval_needs_session] An approval is given only in the person''s signed-in browser session, never with a credential.' using errcode = 'P0001';
  end if;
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
GRANT EXECUTE ON FUNCTION public.create_direction_token(p_identity uuid, p_session_id text, p_expires_at timestamp with time zone, p_token_sha256 text, p_actor uuid, p_request_id uuid, p_channel text) TO service_role;

CREATE FUNCTION public.revoke_direction_token(p_token uuid, p_actor uuid, p_request_id uuid, p_channel text DEFAULT 'session'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; t god_direction_tokens;
begin
  if p_channel is distinct from 'session' then
    raise exception 'ERR_FORBIDDEN: [channel:approval_needs_session] An approval is given only in the person''s signed-in browser session, never with a credential.' using errcode = 'P0001';
  end if;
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
end $function$;
GRANT EXECUTE ON FUNCTION public.revoke_direction_token(p_token uuid, p_actor uuid, p_request_id uuid, p_channel text) TO service_role;

CREATE FUNCTION public.register_service_identity(p_name text, p_answerable uuid, p_unattended boolean, p_expires_at timestamp with time zone, p_credential_sha256 text, p_actor uuid, p_request_id uuid, p_channel text DEFAULT 'session'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_id uuid := gen_random_uuid(); v_cred uuid; v_name text := btrim(coalesce(p_name, ''));
begin
  if p_channel is distinct from 'session' then
    raise exception 'ERR_FORBIDDEN: [channel:approval_needs_session] An approval is given only in the person''s signed-in browser session, never with a credential.' using errcode = 'P0001';
  end if;
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'register_service_identity', p_actor); if v_resp is not null then return v_resp; end if;
  if p_actor is null or not is_org_admin(p_actor) then   -- who is S, never set aside (DEC-370 B1)
    raise exception 'ERR_FORBIDDEN: [god:not_owner] Only the organization owner registers an agent or service identity, also not by a GOD act.' using errcode = 'P0001';
  end if;
  if length(v_name) not between 1 and 200 then raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: name the identity (1 to 200 characters)' using errcode = 'P0001'; end if;
  if p_unattended is null then raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: say whether the identity runs unattended, as a scheduled job' using errcode = 'P0001'; end if;
  if p_expires_at is null or p_expires_at <= now() then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the credential needs an expiry in the future' using errcode = 'P0001';
  end if;
  if p_credential_sha256 is null or p_credential_sha256 !~ '^[0-9a-f]{64}$' then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the credential digest must be 64 lowercase hexadecimal characters' using errcode = 'P0001';
  end if;
  perform 1 from users where id = p_answerable for share;
  -- a fact first: the answerable person exists and is a person (no act sets it aside); then the rule: the person is admitted
  -- (T-GOD02-08, audit M-4: the same code and set-aside as set_answerable_person)
  if not exists (select 1 from users where id = p_answerable and kind = 'person') then
    raise exception 'ERR_UNPROCESSABLE: [core:answerable_not_person] The answerable person named is not a person of this installation.' using errcode = 'P0001';
  end if;
  if not is_admitted(p_answerable) then
    if not god_set_aside('core:answerable_not_admitted', 'installation', god_installation_id()) then raise exception 'ERR_UNPROCESSABLE: [core:answerable_not_admitted] This is refused because the person who answers for an agent or service identity must be an admitted person. Name an admitted person. Detail: the person who answers for the identity must be an admitted person' using errcode = 'P0001'; end if;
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
end $function$;
GRANT EXECUTE ON FUNCTION public.register_service_identity(p_name text, p_answerable uuid, p_unattended boolean, p_expires_at timestamp with time zone, p_credential_sha256 text, p_actor uuid, p_request_id uuid, p_channel text) TO service_role;

CREATE FUNCTION public.retire_service_identity(p_identity uuid, p_actor uuid, p_request_id uuid, p_channel text DEFAULT 'session'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; s service_identities; h god_holders; v_god boolean := false;
begin
  if p_channel is distinct from 'session' then
    raise exception 'ERR_FORBIDDEN: [channel:approval_needs_session] An approval is given only in the person''s signed-in browser session, never with a credential.' using errcode = 'P0001';
  end if;
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'retire_service_identity', p_actor); if v_resp is not null then return v_resp; end if;
  if p_actor is null or not is_org_admin(p_actor) then
    -- a holding identity's retirement ends a holding: who is S, never set aside (DEC-370 B1); any other, the core rule as before
    if is_current_god(p_identity, 'session') then
      raise exception 'ERR_FORBIDDEN: [god:not_owner] Only the organization owner retires an agent or service identity that holds GOD, also not by a GOD act.' using errcode = 'P0001';
    end if;
    if not god_set_aside('core:not_owner', 'service_identities', p_identity) then raise exception 'ERR_FORBIDDEN: [core:not_owner] Only the organization owner does this.' using errcode = 'P0001'; end if;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('god:record', 0));
  select * into s from service_identities where user_id = p_identity for update;
  if not found then raise exception 'ERR_NOT_FOUND: [core:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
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
end $function$;
GRANT EXECUTE ON FUNCTION public.retire_service_identity(p_identity uuid, p_actor uuid, p_request_id uuid, p_channel text) TO service_role;

CREATE FUNCTION public.rotate_service_credential(p_identity uuid, p_expires_at timestamp with time zone, p_credential_sha256 text, p_actor uuid, p_request_id uuid, p_channel text DEFAULT 'session'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; s service_identities; v_cred uuid; h god_holders;
begin
  if p_channel is distinct from 'session' then
    raise exception 'ERR_FORBIDDEN: [channel:approval_needs_session] An approval is given only in the person''s signed-in browser session, never with a credential.' using errcode = 'P0001';
  end if;
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'rotate_service_credential', p_actor); if v_resp is not null then return v_resp; end if;
  if p_actor is null or not is_org_admin(p_actor) then   -- who is S, never set aside (DEC-370 B1)
    raise exception 'ERR_FORBIDDEN: [god:not_owner] Only the organization owner rotates the credential of an agent or service identity, also not by a GOD act.' using errcode = 'P0001';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('god:record', 0));           -- before the first write: a holder's rotation is an entry
  select * into s from service_identities where user_id = p_identity for update;
  if not found then raise exception 'ERR_NOT_FOUND: [core:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  if s.retired_at is not null then if not god_set_aside('core:identity_retired', 'service_identities', p_identity) then raise exception 'ERR_UNPROCESSABLE: [core:identity_retired] This is refused because this agent or service identity is retired, and a retired identity is never used again. Register a new identity instead. Detail: this service identity is retired' using errcode = 'P0001'; end if; end if;
  if p_expires_at is null or p_expires_at <= now() then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the credential needs an expiry in the future' using errcode = 'P0001';
  end if;
  if p_credential_sha256 is null or p_credential_sha256 !~ '^[0-9a-f]{64}$' then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the credential digest must be 64 lowercase hexadecimal characters' using errcode = 'P0001';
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
end $function$;
GRANT EXECUTE ON FUNCTION public.rotate_service_credential(p_identity uuid, p_expires_at timestamp with time zone, p_credential_sha256 text, p_actor uuid, p_request_id uuid, p_channel text) TO service_role;

CREATE FUNCTION public.grant_god(p_user uuid, p_actor uuid, p_request_id uuid, p_channel text DEFAULT 'session'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_id uuid;
begin
  if p_channel is distinct from 'session' then
    raise exception 'ERR_FORBIDDEN: [god:session_only] This act is done only in the organization owner''s signed-in browser session, also not by a GOD act.' using errcode = 'P0001';
  end if;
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
  if not exists (select 1 from users where id = p_user) then
    raise exception 'ERR_UNPROCESSABLE: [core:record_missing] The record named does not exist: holder must be an admitted human user' using errcode = 'P0001';
  end if;
  if not is_admitted(p_user) then
    raise exception 'ERR_UNPROCESSABLE: [god:holder_not_admitted] Only an admitted person is granted GOD. Detail: holder must be an admitted human user' using errcode = 'P0001';
  end if;
  if exists (select 1 from god_holders where user_id = p_user and effective_to is null) then
    v_resp := jsonb_build_object('status', 'unchanged', 'user_id', p_user);
  else
    insert into god_holders (user_id, granted_by) values (p_user, p_actor) returning id into v_id;
    perform god_holding_entry('grant', 'grant_god', p_user, p_actor, p_actor, 'god_holders', v_id);
    v_resp := jsonb_build_object('status', 'granted', 'user_id', p_user, 'holder_id', v_id);
  end if;
  return log_and_return(p_request_id, 'grant_god', p_actor, v_resp);
end $function$;
GRANT EXECUTE ON FUNCTION public.grant_god(p_user uuid, p_actor uuid, p_request_id uuid, p_channel text) TO service_role;

CREATE FUNCTION public.grant_god(p_user uuid, p_standing_statement text, p_actor uuid, p_request_id uuid, p_channel text DEFAULT 'session'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_id uuid; v_statement text := nullif(btrim(coalesce(p_standing_statement, '')), '');
begin
  if p_channel is distinct from 'session' then
    raise exception 'ERR_FORBIDDEN: [god:session_only] This act is done only in the organization owner''s signed-in browser session, also not by a GOD act.' using errcode = 'P0001';
  end if;
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'grant_god', p_actor); if v_resp is not null then return v_resp; end if;
  if p_actor is null or not is_org_admin(p_actor) then
    raise exception 'ERR_FORBIDDEN: [god:not_owner] Only the organization owner grants or revokes GOD, also not by a GOD act.' using errcode = 'P0001';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('god:record', 0));
  perform 1 from service_identities where user_id = p_user for share;         -- waits for a retirement in flight
  -- a user that does not exist is a fact; a person's grant with a statement and a retired identity are its own refusals, with god:
  -- codes never set aside (revision v0.26.7, DEC-399; DEC-385 S1)
  if not exists (select 1 from users where id = p_user) then
    raise exception 'ERR_UNPROCESSABLE: [core:record_missing] The record named does not exist: the standing statement goes with a grant to an agent or service identity' using errcode = 'P0001';
  end if;
  if not exists (select 1 from users where id = p_user and kind = 'service') then
    raise exception 'ERR_UNPROCESSABLE: [god:statement_not_for_person] A person is granted GOD without a standing statement; it goes with a grant to an agent or service identity. Detail: the standing statement goes with a grant to an agent or service identity; a person is granted GOD without it' using errcode = 'P0001';
  end if;
  if exists (select 1 from service_identities where user_id = p_user and retired_at is not null) then
    raise exception 'ERR_UNPROCESSABLE: [god:identity_retired] This agent or service identity is retired: it is not granted GOD, and no direction token is made for it. Detail: this service identity is retired' using errcode = 'P0001';
  end if;
  if v_statement is null then
    raise exception 'ERR_UNPROCESSABLE: [god:standing_statement_missing] A grant of GOD to an agent or service identity needs the standing statement of the risks the organization owner approves with it.' using errcode = 'P0001';
  end if;
  if length(v_statement) > 20000 then raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the standing statement is at most 20000 characters' using errcode = 'P0001'; end if;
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
end $function$;
GRANT EXECUTE ON FUNCTION public.grant_god(p_user uuid, p_standing_statement text, p_actor uuid, p_request_id uuid, p_channel text) TO service_role;

CREATE FUNCTION public.revoke_god(p_user uuid, p_actor uuid, p_request_id uuid, p_channel text DEFAULT 'session'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; h god_holders; v_n integer := 0;
begin
  if p_channel is distinct from 'session' then
    raise exception 'ERR_FORBIDDEN: [god:session_only] This act is done only in the organization owner''s signed-in browser session, also not by a GOD act.' using errcode = 'P0001';
  end if;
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
end $function$;
GRANT EXECUTE ON FUNCTION public.revoke_god(p_user uuid, p_actor uuid, p_request_id uuid, p_channel text) TO service_role;

CREATE FUNCTION public.correct_god_entry(p_seq bigint, p_reason text, p_fields jsonb, p_actor uuid, p_request_id uuid, p_channel text DEFAULT 'session'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_fields jsonb := coalesce(p_fields, '{}'::jsonb); k text; v jsonb; v_entry jsonb := '{}'::jsonb; v_seq bigint;
        v_reason text := btrim(coalesce(p_reason, ''));
begin
  if p_channel is distinct from 'session' then
    raise exception 'ERR_FORBIDDEN: [god:session_only] This act is done only in the organization owner''s signed-in browser session, also not by a GOD act.' using errcode = 'P0001';
  end if;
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
end $function$;
GRANT EXECUTE ON FUNCTION public.correct_god_entry(p_seq bigint, p_reason text, p_fields jsonb, p_actor uuid, p_request_id uuid, p_channel text) TO service_role;

CREATE FUNCTION public.set_answerable_person(p_identity uuid, p_person uuid, p_actor uuid, p_request_id uuid, p_channel text DEFAULT 'session'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; s service_identities; v_change uuid;
begin
  if p_channel is distinct from 'session' then
    raise exception 'ERR_FORBIDDEN: [god:session_only] This act is done only in the organization owner''s signed-in browser session, also not by a GOD act.' using errcode = 'P0001';
  end if;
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
  -- a fact first, then the rule, as register_service_identity checks them (T-GOD02-08, audit M-4). A GOD act that names
  -- core:answerable_not_admitted on this identity sets the rule aside
  if p_person is null or not exists (select 1 from users u where u.id = p_person and u.kind = 'person') then
    raise exception 'ERR_UNPROCESSABLE: [core:answerable_not_person] The answerable person named is not a person of this installation.' using errcode = 'P0001';
  end if;
  if not is_admitted(p_person) then
    if not god_set_aside('core:answerable_not_admitted', 'service_identities', p_identity) then
      raise exception 'ERR_UNPROCESSABLE: [core:answerable_not_admitted] This is refused because the person who answers for an agent or service identity must be an admitted person. Name an admitted person. Detail: the person who answers for the identity must be an admitted person' using errcode = 'P0001';
    end if;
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
end $function$;
GRANT EXECUTE ON FUNCTION public.set_answerable_person(p_identity uuid, p_person uuid, p_actor uuid, p_request_id uuid, p_channel text) TO service_role;

CREATE FUNCTION public.create_pairing_code(p_actor uuid, p_request_id uuid, p_channel text DEFAULT 'session'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_code text; v_act uuid;
begin
  if p_channel is distinct from 'session' then
    raise exception 'ERR_FORBIDDEN: [channel:approval_needs_session] An approval is given only in the person''s signed-in browser session, never with a credential.' using errcode = 'P0001';
  end if;
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'create_pairing_code', p_actor); if v_resp is not null then return v_resp; end if;
  if is_service_user(p_actor) and not god_set_aside('connector:pair_person_only', 'users', p_actor) then
    raise exception 'ERR_FORBIDDEN: [connector:pair_person_only] Only a person pairs a workstation; an agent or service identity is its own connector.' using errcode = 'P0001';
  end if;
  if not is_admitted(p_actor) and not god_set_aside('core:not_admitted', 'users', p_actor) then
    raise exception 'ERR_FORBIDDEN: [core:not_admitted] Only an admitted person does this.' using errcode = 'P0001';
  end if;
  -- inside an act on it: the act applying in this transaction, a pairing act on the actor's own record
  select a.id into v_act from god_acts a
   where a.id = try_uuid(nullif(current_setting('cyberos.god_act', true), '')) and a.state = 'applying' and a.applying_txid = txid_current()
     and a.operation = 'create_pairing_code' and a.subject_kind = 'users' and a.subject_id = p_actor::text;
  v_code := upper(substr(encode(sha256(convert_to(gen_random_uuid()::text, 'UTF8')), 'hex'), 1, 20));
  insert into pairing_codes (code, user_id, expires_at, god_act_id) values (v_code, p_actor, now() + interval '10 minutes', v_act);
  return log_and_return(p_request_id, 'create_pairing_code', p_actor, jsonb_build_object('status', 'issued', 'code', v_code, 'expires_in_seconds', 600));
end $function$;
GRANT EXECUTE ON FUNCTION public.create_pairing_code(p_actor uuid, p_request_id uuid, p_channel text) TO service_role;

CREATE FUNCTION public.hand_over_org_admin(p_to uuid, p_actor uuid, p_request_id uuid, p_channel text DEFAULT 'session'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb;
begin
  if p_channel is distinct from 'session' then
    raise exception 'ERR_FORBIDDEN: [channel:approval_needs_session] An approval is given only in the person''s signed-in browser session, never with a credential.' using errcode = 'P0001';
  end if;
  perform maintenance_guard();
  perform set_config('cyberos.core_write', 'hand_over_org_admin', true);   -- a declared core writer (0144, ADR-014 point 4)
  -- the owner lock before any state is read: of two handovers by the same S at once, the second waits here, then finds it is no
  -- longer S and is refused
  lock table installation_settings in exclusive mode;
  -- the GOD record's lock next, before the rows locked below: end_admission takes it before the same rows (0147)
  perform pg_advisory_xact_lock(hashtextextended('god:record', 0));
  v_resp := replay(p_request_id, 'hand_over_org_admin', p_actor); if v_resp is not null then return v_resp; end if;
  if not is_org_admin(p_actor) then   -- who is S, never set aside (DEC-370 B1)
    raise exception 'ERR_FORBIDDEN: [god:not_owner] Only the organization owner hands over the organization owner''s role, also not by a GOD act.' using errcode = 'P0001';
  end if;
  if p_to = p_actor then return jsonb_build_object('status', 'refused', 'reason', 'god:not_owner', 'cause', 'self'); end if;
  perform 1 from org_admins where effective_to is null for update;           -- end_admission's first row lock: waits for an end in flight (0135)
  if not is_admitted(p_to) then return jsonb_build_object('status', 'refused', 'reason', 'god:not_owner', 'cause', 'not-admitted'); end if;
  v_resp := move_org_admin(p_to, 'handover', p_actor, p_request_id);
  if v_resp->>'status' <> 'moved' then return v_resp; end if;
  return log_and_return(p_request_id, 'hand_over_org_admin', p_actor, v_resp);
end $function$;
GRANT EXECUTE ON FUNCTION public.hand_over_org_admin(p_to uuid, p_actor uuid, p_request_id uuid, p_channel text) TO service_role;

CREATE FUNCTION public.admit_user(p_user uuid, p_email text, p_actor uuid, p_request_id uuid, p_channel text DEFAULT 'session'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb;
begin
  if p_channel is distinct from 'session' then
    raise exception 'ERR_FORBIDDEN: [channel:approval_needs_session] An approval is given only in the person''s signed-in browser session, never with a credential.' using errcode = 'P0001';
  end if;
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'admit_user', p_actor); if v_resp is not null then return v_resp; end if;
  if not is_org_admin(p_actor) then if not god_set_aside('core:not_owner', 'users', p_user) then raise exception 'ERR_FORBIDDEN: [core:not_owner] Only the organization owner does this.' using errcode = 'P0001'; end if; end if;
  -- a service identity is never admitted: to admission it is no person at all (DEC-160: not found, uncoded)
  if exists (select 1 from users where id = p_user and kind = 'service') then raise exception 'ERR_NOT_FOUND: [core:invariant] This would break an internal invariant of the records, which no act changes.' using errcode = 'P0002'; end if;
  insert into users (id, email, admitted_at, admitted_by) values (p_user, p_email, now(), p_actor)
    on conflict (id) do update set admitted_at = coalesce(users.admitted_at, now()), admitted_by = coalesce(users.admitted_by, excluded.admitted_by);
  v_resp := jsonb_build_object('status', 'admitted', 'user_id', p_user);
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'admit_user', p_actor, v_resp);
  return v_resp;
end $function$;
GRANT EXECUTE ON FUNCTION public.admit_user(p_user uuid, p_email text, p_actor uuid, p_request_id uuid, p_channel text) TO service_role;

CREATE FUNCTION public.appoint_approver(p_project uuid, p_user uuid, p_actor uuid, p_request_id uuid, p_channel text DEFAULT 'session'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_prev uuid;
begin
  if p_channel is distinct from 'session' then
    raise exception 'ERR_FORBIDDEN: [channel:approval_needs_session] An approval is given only in the person''s signed-in browser session, never with a credential.' using errcode = 'P0001';
  end if;
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'appoint_approver', p_actor); if v_resp is not null then return v_resp; end if;
  if not is_org_admin(p_actor) then if not god_set_aside('core:not_owner', 'projects', p_project) then raise exception 'ERR_FORBIDDEN: [core:not_owner] Only the organization owner does this.' using errcode = 'P0001'; end if; end if;
  if not exists (select 1 from projects where id = p_project) then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  if not is_admitted(p_user) then if not god_set_aside('sdd:person_not_admitted', 'projects', p_project) then raise exception 'ERR_UNPROCESSABLE: [sdd:person_not_admitted] This is refused because the person named must be an admitted person, not an agent or service identity. Name an admitted person. Detail: approver must be an admitted user' using errcode = 'P0001'; end if; end if;
  perform 1 from projects where id = p_project for update;
  perform 1 from users where id = p_user for share;                            -- waits for an admission end in flight (0135)
  if not is_admitted(p_user) then if not god_set_aside('sdd:person_not_admitted', 'projects', p_project) then raise exception 'ERR_UNPROCESSABLE: [sdd:person_not_admitted] This is refused because the person named must be an admitted person, not an agent or service identity. Name an admitted person. Detail: approver must be an admitted user' using errcode = 'P0001'; end if; end if;
  if exists (select 1 from evidence_reviewer_designations where project_id = p_project and user_id = p_user and effective_to is null) then
    if not god_set_aside('sdd:separation_of_duties', 'projects', p_project) then raise exception 'ERR_UNPROCESSABLE: [sdd:separation_of_duties] This is refused because one person does not hold two roles that check each other on one subject: approver, evidence reviewer, contributor, submitter or run creator. Ask another member to do it. Detail: the evidence reviewer cannot be the approver (REQ-ACC-07, DEC-073); designate another evidence reviewer first' using errcode = 'P0001'; end if;
  end if;
  select user_id into v_prev from approver_assignments where project_id = p_project and effective_to is null;
  if v_prev = p_user then
    v_resp := jsonb_build_object('status', 'unchanged', 'project_id', p_project, 'approver_id', p_user);
  else
    update approver_assignments set effective_to = now() where project_id = p_project and effective_to is null;
    if not is_current_member(p_project, p_user) then
      insert into memberships (project_id, user_id, created_by) values (p_project, p_user, p_actor);
    end if;
    insert into approver_assignments (project_id, user_id, created_by) values (p_project, p_user, p_actor);
    v_resp := jsonb_build_object('status', 'appointed', 'project_id', p_project, 'approver_id', p_user, 'previous_approver_id', v_prev);
  end if;
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'appoint_approver', p_actor, v_resp);
  return v_resp;
end $function$;
GRANT EXECUTE ON FUNCTION public.appoint_approver(p_project uuid, p_user uuid, p_actor uuid, p_request_id uuid, p_channel text) TO service_role;

CREATE FUNCTION public.set_module_state(p_module text, p_state text, p_actor uuid, p_request_id uuid, p_channel text DEFAULT 'session'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_current text; s module_switches;
begin
  if p_channel is distinct from 'session' then
    raise exception 'ERR_FORBIDDEN: [channel:approval_needs_session] An approval is given only in the person''s signed-in browser session, never with a credential.' using errcode = 'P0001';
  end if;
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'set_module_state', p_actor); if v_resp is not null then return v_resp; end if;
  if p_actor is null or not is_admitted(p_actor) or not is_org_admin(p_actor) then
    if not god_set_aside('module:not_owner', 'installation', god_installation_id()) then raise exception 'ERR_FORBIDDEN: [module:not_owner] Only the organization owner switches a module on or off.' using errcode = 'P0001'; end if;
  end if;
  if p_state is null or p_state not in ('on', 'off') then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: state must be on or off' using errcode = 'P0001';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('module:switch', 0));
  v_current := module_state(p_module);   -- under the lock; ERR_NOT_FOUND for a module that is not switchable
  if v_current = p_state then
    return jsonb_build_object('status', 'unchanged', 'module', p_module, 'state', p_state);   -- writes nothing
  end if;
  insert into module_switches (module, state, set_by, request_id) values (p_module, p_state, p_actor, p_request_id) returning * into s;
  perform publish_event('core', 'module_switched', p_actor, s.id, module_record_sha256(s));   -- the core's event (0145, ADR-015 point 2)
  return log_and_return(p_request_id, 'set_module_state', p_actor,
    jsonb_build_object('status', 'set', 'module', s.module, 'state', s.state, 'set_at', s.set_at));
end $function$;
GRANT EXECUTE ON FUNCTION public.set_module_state(p_module text, p_state text, p_actor uuid, p_request_id uuid, p_channel text) TO service_role;

CREATE FUNCTION public.cancel_owner_recovery(p_actor uuid, p_decision_id uuid, p_request_id uuid, p_channel text DEFAULT 'session'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_email text; v_pending uuid; v_id uuid; v_at timestamptz;
begin
  if p_channel is distinct from 'session' then
    raise exception 'ERR_FORBIDDEN: [channel:approval_needs_session] An approval is given only in the person''s signed-in browser session, never with a credential.' using errcode = 'P0001';
  end if;
  perform maintenance_guard();
  lock table installation_settings in exclusive mode;
  v_resp := replay(p_request_id, 'cancel_owner_recovery', p_actor); if v_resp is not null then return v_resp; end if;
  if not is_org_admin(p_actor) then   -- who is S, never set aside (DEC-370 B1)
    raise exception 'ERR_FORBIDDEN: [god:not_owner] Only the organization owner cancels an owner recovery, also not by a GOD act.' using errcode = 'P0001';
  end if;
  select email, decision_id into v_email, v_pending from owner_recovery_pending();
  if v_email is null then
    return jsonb_build_object('status', 'refused', 'reason',
      case when exists (select 1 from installation_settings where owner_recovery_email is not null) then 'core:recovery_lapsed' else 'core:record_missing' end);
  end if;
  -- the one the screen showed, or none: a cancel never ends an owner recovery its sender has not seen
  if v_pending is distinct from p_decision_id and not god_set_aside('core:recovery_replaced', 'installation', god_installation_id()) then
    return jsonb_build_object('status', 'refused', 'reason', 'core:recovery_replaced');
  end if;
  insert into installation_decisions (method, actor_id, email, request_id) values ('owner-recovery-cancelled', p_actor, v_email, p_request_id)
    returning id, decided_at into v_id, v_at;
  update installation_settings set owner_recovery_email = null, owner_recovery_started_at = null, owner_recovery_decision_id = null, updated_at = now() where id = 1;
  return log_and_return(p_request_id, 'cancel_owner_recovery', p_actor, jsonb_build_object('status', 'cancelled',
    'method', 'owner-recovery-cancelled', 'decision_id', v_id, 'decided_at', v_at));
end $function$;
GRANT EXECUTE ON FUNCTION public.cancel_owner_recovery(p_actor uuid, p_decision_id uuid, p_request_id uuid, p_channel text) TO service_role;

CREATE FUNCTION public.create_project(p_name text, p_approver uuid, p_actor uuid, p_request_id uuid, p_channel text DEFAULT 'session'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_id uuid;
begin
  if p_channel is distinct from 'session' then
    raise exception 'ERR_FORBIDDEN: [channel:approval_needs_session] An approval is given only in the person''s signed-in browser session, never with a credential.' using errcode = 'P0001';
  end if;
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'create_project', p_actor); if v_resp is not null then return v_resp; end if;
  if not is_org_admin(p_actor) and not god_set_aside('core:not_owner', 'installation', god_installation_id()) then
    raise exception 'ERR_FORBIDDEN: [core:not_owner] Only the organization owner does this.' using errcode = 'P0001';
  end if;
  perform 1 from users where id = p_approver for share;                        -- waits for an admission end in flight (0135)
  -- a missing user is not a rule; a user not admitted is the admission rule, set aside like the owner guard (DEC-385 S1, S3; review
  -- round 1, M2), both keeping the answer 422
  if not found then
    raise exception 'ERR_UNPROCESSABLE: [core:record_missing] The record named does not exist.' using errcode = 'P0001';
  end if;
  if not is_admitted(p_approver) and not god_set_aside('core:not_admitted', 'installation', god_installation_id()) then
    raise exception 'ERR_UNPROCESSABLE: [core:not_admitted] Only an admitted person does this: the approver named is not admitted.' using errcode = 'P0001';
  end if;
  insert into projects (name, created_by) values (p_name, p_actor) returning id into v_id;
  insert into memberships (project_id, user_id, created_by) values (v_id, p_approver, p_actor);
  insert into approver_assignments (project_id, user_id, created_by) values (v_id, p_approver, p_actor);
  v_resp := jsonb_build_object('status', 'created', 'project_id', v_id, 'approver_id', p_approver);
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'create_project', p_actor, v_resp);
  return v_resp;
end $function$;
GRANT EXECUTE ON FUNCTION public.create_project(p_name text, p_approver uuid, p_actor uuid, p_request_id uuid, p_channel text) TO service_role;

CREATE FUNCTION public.designate_evidence_reviewer(p_project uuid, p_user uuid, p_actor uuid, p_request_id uuid, p_channel text DEFAULT 'session'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_prev uuid;
begin
  if p_channel is distinct from 'session' then
    raise exception 'ERR_FORBIDDEN: [channel:approval_needs_session] An approval is given only in the person''s signed-in browser session, never with a credential.' using errcode = 'P0001';
  end if;
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'designate_evidence_reviewer', p_actor); if v_resp is not null then return v_resp; end if;
  if not is_org_admin(p_actor) then
    if not god_set_aside('core:not_owner', 'projects', p_project) then raise exception 'ERR_FORBIDDEN: [core:not_owner] only the organization owner designates the evidence reviewer (DEC-073)' using errcode = 'P0001'; end if;
  end if;
  if not exists (select 1 from projects where id = p_project) then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  -- No person named, or no such user, is a fact of the data. No act sets it aside. A user not admitted is the rule (review of 7977ca3a9, M-1).
  if p_user is null or not exists (select 1 from users where id = p_user) then raise exception 'ERR_UNPROCESSABLE: [sdd:person_not_admitted] This is refused because the person named must be an admitted person, not an agent or service identity. Name an admitted person. Detail: the evidence reviewer must be an admitted user' using errcode = 'P0001'; end if;
  if not is_admitted(p_user) then if not god_set_aside('sdd:person_not_admitted', 'projects', p_project) then raise exception 'ERR_UNPROCESSABLE: [sdd:person_not_admitted] This is refused because the person named must be an admitted person, not an agent or service identity. Name an admitted person. Detail: the evidence reviewer must be an admitted user' using errcode = 'P0001'; end if; end if;
  perform 1 from projects where id = p_project for update;                       -- serializes designations and approver appointments
  perform 1 from users where id = p_user for share;                            -- waits for an admission end in flight (0135)
  if not is_admitted(p_user) then if not god_set_aside('sdd:person_not_admitted', 'projects', p_project) then raise exception 'ERR_UNPROCESSABLE: [sdd:person_not_admitted] This is refused because the person named must be an admitted person, not an agent or service identity. Name an admitted person. Detail: the evidence reviewer must be an admitted user' using errcode = 'P0001'; end if; end if;
  if not is_current_member(p_project, p_user) then
    if not god_set_aside('sdd:person_not_member', 'projects', p_project) then raise exception 'ERR_UNPROCESSABLE: [sdd:person_not_member] This is refused because the person named must be a current member of the project. Add the person to the project first. Detail: the evidence reviewer must be a current member of the project' using errcode = 'P0001'; end if;
  end if;
  if is_current_approver(p_project, p_user) then
    if not god_set_aside('sdd:separation_of_duties', 'projects', p_project) then raise exception 'ERR_UNPROCESSABLE: [sdd:separation_of_duties] This is refused because one person does not hold two roles that check each other on one subject: approver, evidence reviewer, contributor, submitter or run creator. Ask another member to do it. Detail: the approver cannot be the evidence reviewer (REQ-ACC-07, DEC-073)' using errcode = 'P0001'; end if;
  end if;
  select user_id into v_prev from evidence_reviewer_designations where project_id = p_project and effective_to is null;
  if v_prev = p_user then
    return log_and_return(p_request_id, 'designate_evidence_reviewer', p_actor, jsonb_build_object('status', 'unchanged', 'project_id', p_project, 'evidence_reviewer_id', p_user));
  end if;
  update evidence_reviewer_designations set effective_to = now(), ended_by = p_actor where project_id = p_project and effective_to is null;
  insert into evidence_reviewer_designations (project_id, user_id, designated_by, request_id) values (p_project, p_user, p_actor, p_request_id);
  return log_and_return(p_request_id, 'designate_evidence_reviewer', p_actor,
    jsonb_build_object('status', 'designated', 'project_id', p_project, 'evidence_reviewer_id', p_user, 'previous_evidence_reviewer_id', v_prev));
end $function$;
GRANT EXECUTE ON FUNCTION public.designate_evidence_reviewer(p_project uuid, p_user uuid, p_actor uuid, p_request_id uuid, p_channel text) TO service_role;

CREATE FUNCTION public.set_full_separation(p_required boolean, p_actor uuid, p_request_id uuid, p_channel text DEFAULT 'session'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_current boolean; s separation_settings;
begin
  if p_channel is distinct from 'session' then
    raise exception 'ERR_FORBIDDEN: [channel:approval_needs_session] An approval is given only in the person''s signed-in browser session, never with a credential.' using errcode = 'P0001';
  end if;
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'set_full_separation', p_actor); if v_resp is not null then return v_resp; end if;
  if p_actor is null or not is_admitted(p_actor) or not is_org_admin(p_actor) then
    if not god_set_aside('team:not_owner', 'installation', god_installation_id()) then raise exception 'ERR_FORBIDDEN: [team:not_owner] Only the organization owner may do this: turn "Require full separation" on or off, or remove a member from the Organization screen.' using errcode = 'P0001'; end if;
  end if;
  if p_required is null then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: required must be true or false' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtextextended('team:separation', 0));   -- exclusive; the gates take it shared (ADR-013 point 1)
  v_current := coalesce((select required from separation_settings order by effective_from desc limit 1), false);
  if v_current = p_required then
    return jsonb_build_object('status', 'unchanged', 'required', p_required);   -- writes nothing (ADR-013 point 8)
  end if;
  insert into separation_settings (required, set_by, request_id) values (p_required, p_actor, p_request_id) returning * into s;
  return log_and_return(p_request_id, 'set_full_separation', p_actor,
    jsonb_build_object('status', 'set', 'required', s.required, 'effective_from', s.effective_from));
end $function$;
GRANT EXECUTE ON FUNCTION public.set_full_separation(p_required boolean, p_actor uuid, p_request_id uuid, p_channel text) TO service_role;

CREATE FUNCTION public.delivery_view(p_delivery uuid, p_actor uuid, p_channel text DEFAULT 'session'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v record; v_case text;
begin
  select * into v from deliveries where id = p_delivery;
  if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  if not is_current_member(v.project_id, p_actor) then if not god_set_aside_record('C-06-membership', 'deliveries', v.id) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;
  v_case := team_case(v.package_id)->>'case';   -- 0126: the proof shown and the proof control follow the package's case
  return jsonb_build_object(
    'delivery', jsonb_build_object('id', v.id, 'project_id', v.project_id, 'package_id', v.package_id, 'title', v.title, 'created_at', v.created_at),
    'package', (select jsonb_build_object('id', id, 'title', title, 'current_approved_revision', current_approved_revision) from packages where id = v.package_id),
    'is_approver', is_current_approver(v.project_id, p_actor),
    'can_add_version', delivery_owner(v.id, p_actor),   -- DEC-137
    'evidence_reviewer', current_evidence_reviewer(v.project_id),
    'is_evidence_reviewer', is_current_evidence_reviewer(v.project_id, p_actor),
    'is_god', is_current_god(p_actor, p_channel),
    'team_case', team_case(v.package_id)->>'case',   -- 0123 (REQ-TEAM-05): the package's case
    'override_rules', to_jsonb(override_rules()),
    'submissions', coalesce((select jsonb_agg(jsonb_build_object(
        'id', s.id, 'version', s.version, 'revision_id', s.revision_id, 'revision_rev', r.rev, 'revision_sha256', s.revision_sha256,
        'is_current_revision', s.revision_id = (select current_approved_revision from packages where id = v.package_id),
        'output_ref', s.output_ref, 'output_sha256', s.output_sha256, 'tool_label', s.tool_label, 'note', s.note,
        'submitter', (select email from users where id = s.submitter_id), 'content_sha256', s.content_sha256, 'at', s.created_at,
        'criteria', to_jsonb(revision_criteria(s.revision_id)),
        'declarations', coalesce((select jsonb_agg(jsonb_build_object('email', u.email, 'role', dd.role, 'agent_label', dd.agent_label) order by dd.role, u.email)
                          from submission_declarations dd join users u on u.id = dd.human_id where dd.submission_id = s.id), '[]'::jsonb),
        'evidence', coalesce((select jsonb_agg(jsonb_build_object('id', ei.id, 'criterion_id', ei.criterion_id, 'result', ei.result, 'summary', ei.summary, 'check_ref', ei.check_ref,
                          'object_sha256', ei.object_sha256, 'performer', ei.performer, 'observed_at', ei.observed_at) order by ei.criterion_id)
                          from evidence_items ei where ei.submission_id = s.id), '[]'::jsonb),
        'assessments', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'criterion_id', a.criterion_id, 'version', a.version, 'verdict', a.verdict, 'rationale', a.rationale,
                          'assessor', (select email from users where id = a.assessor_id), 'at', a.created_at,
                          'versions', (select count(*) from assessments h where h.submission_id = s.id and h.criterion_id = a.criterion_id)) order by a.criterion_id)
                          from assessments a where a.submission_id = s.id
                           and a.version = (select max(m.version) from assessments m where m.submission_id = s.id and m.criterion_id = a.criterion_id)), '[]'::jsonb),
        'findings', coalesce((select jsonb_agg(jsonb_build_object('id', fi.id, 'code', 'F-' || fi.seq, 'severity', fi.severity, 'criterion_id', fi.criterion_id, 'text', fi.text,
                          'raised_by', (select email from users where id = fi.raised_by), 'at', fi.created_at, 'status', finding_status(fi.id),
                          'can_resolve', is_current_approver(fi.project_id, p_actor) or fi.raised_by = p_actor,
                          'history', coalesce((select jsonb_agg(jsonb_build_object('version', fr.version, 'status', fr.status, 'rationale', fr.rationale,
                                       'by', (select email from users where id = fr.actor_id), 'at', fr.created_at) order by fr.version)
                                       from finding_resolutions fr where fr.finding_id = fi.id), '[]'::jsonb)) order by fi.seq)
                          from findings fi where fi.submission_id = s.id), '[]'::jsonb),
        'approver_contributed', approver_contributed_to(s.id),
        'review_present', own_review_present(s.id),   -- 0109: the review Gate 2 counts (C-11)
        'review_condition_met', review_condition_met('delivery', s.id, p_actor, v_case),   -- 0132 (H-1): the gate's condition, by its case
        'reviews', coalesce((select jsonb_agg(jsonb_build_object('reviewer', (select email from users where id = sr.reviewer_id), 'examined', sr.examined, 'at', sr.created_at,
                          'subject_sha256', sr.subject_sha256) order by sr.created_at) from submission_reviews sr where sr.submission_id = s.id), '[]'::jsonb),
        'independent_reviews', coalesce((select jsonb_agg(jsonb_build_object('id', ir.id, 'kind', ir.reviewer_kind, 'identity', ir.identity, 'examined', ir.examined,
                          'report_sha256', ir.report_sha256, 'subject_sha256', ir.subject_sha256, 'recorded_by', (select email from users where id = ir.recorded_by),
                          'recorded_at', ir.recorded_at) order by ir.recorded_at, ir.id)
                          from independent_reviews ir where ir.subject_kind = 'delivery' and ir.subject_id = s.id), '[]'::jsonb),   -- 0123 (AC-81)
        'decision', (select jsonb_build_object('id', d.id, 'verdict', d.verdict, 'actor', (select email from users where id = d.actor_id), 'decided_at', d.decided_at,
                          'subject_sha256', d.subject_sha256, 'override', decision_override(d.id), 'generated_scope', d.generated_scope, 'rationale', d.rationale,
                          'team_label', team_label_view(d.id)) from decisions d where d.submission_id = s.id and d.gate = 2),
        'overrides', overrides_for_subject('delivery', s.id),
        'override_count', (select count(*) from overrides o where o.subject_kind = 'delivery' and o.subject_id = s.id),
        'is_latest', s.version = (select max(x.version) from submissions x where x.delivery_id = s.delivery_id),
        'generated_scope', delivery_generated_scope(s.id, cr.counted),
        'assessment_refusal', assessment_refusal(s.id, p_actor),
        'blockers', submission_blockers(s.id),
        'acceptance_blockers', acceptance_blockers_unscoped(s.id) || sb.blockers,   -- 0081: scope_blockers once per version
        'scope_blockers', sb.blockers,
        'runs', coalesce((select jsonb_agg(sr.run_manifest_id order by sr.run_manifest_id) from submission_runs sr where sr.submission_id = s.id), '[]'::jsonb),
        -- 0107 (REQ-J05-08, AC-61): each run this version names, the proof that counts for it, and whether this actor is offered the
        -- proof control (0141: proof_offered, while the version has no proof that counts)
        'named_runs', coalesce((select jsonb_agg(jsonb_build_object('id', rm.id, 'kind', rm.kind, 'output_commit', rm.output_commit,
                          'recorded_by', (select email from users where id = rm.created_by),
                          'proof', (select jsonb_build_object('verdict', pf.verdict, 'assessor', (select email from users where id = pf.assessed_by), 'at', pf.created_at)
                                    from proofs pf where pf.id = rp.proof_id),
                          -- 0130 (state audit M-1): who may record is record_proof's rule (proof_write_rule), which proof_offered asks
                          -- 0133 (review R2-M-1): full separation, the evidence reviewer's newest proof when it is recorded but does not
                          -- count at Gate 2, with the reason generation_proof_assessor_ok refuses it where one of its checks names it
                          'uncounted_proof', case when rp.proof_id is null and rp.uncounted is not null then
                                       (select jsonb_build_object('verdict', pf.verdict, 'assessor', (select email from users where id = pf.assessed_by), 'at', pf.created_at,
                                          'reason', case when pf.assessed_by = s.submitter_id then 'submitter'
                                                         when exists (select 1 from submission_declarations d where d.submission_id = s.id and d.human_id = pf.assessed_by) then 'declared'
                                                         when not exists (select 1 from decisions d where d.submission_id = s.id and d.gate = 2)
                                                              and is_current_approver(s.project_id, pf.assessed_by) then 'approver' end)
                                          from proofs pf where pf.id = rp.uncounted) end,
                          -- 0141 (T-TEAM01-12, DEC-335 answer 12): offered while this version has no proof that counts, by proof_offered
                          'can_prove', proof_offered(rm.id, s.id, p_actor)) order by rm.created_at, rm.id)
                          -- 0126 (REQ-TEAM-04): full separation, run_reviewer_proof (the creator's proof skipped); one and two people, counted_proof
                          from submission_runs sr join run_manifests rm on rm.id = sr.run_manifest_id
                          -- 0132 (review M-2): the proof shown is the one Gate 2 counts, in every case. 0141: run_reviewer_proof only names the
                          -- uncounted proof shown (full separation); it no longer decides the awaited proof or can_prove
                          cross join lateral (select counted_proof(rm.id, s.id) as proof_id,
                                                     case when v_case = 'full' then run_reviewer_proof(rm.id) end as uncounted) rp
                          where sr.submission_id = s.id), '[]'::jsonb)) order by s.version desc)
      from submissions s join package_revisions r on r.id = s.revision_id cross join lateral (select counted_scope_runs(s.id) as counted) cr
        cross join lateral (select scope_blockers(s.id, null, cr.counted) as blockers) sb where s.delivery_id = v.id), '[]'::jsonb));
end $function$;
GRANT EXECUTE ON FUNCTION public.delivery_view(p_delivery uuid, p_actor uuid, p_channel text) TO service_role;

CREATE FUNCTION public.god_entries_for_project(p_project uuid, p_actor uuid, p_channel text DEFAULT 'session'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if p_actor is null or p_project is null or not (is_current_member(p_project, p_actor) or is_current_god(p_actor, p_channel)) then
    if not god_set_aside('core:not_project_reader', 'projects', p_project) then raise exception 'ERR_NOT_FOUND: [core:not_project_reader] This is refused because only a current member of the project or a GOD holder reads the project''s entries in the GOD record. Ask the organization owner to add you to the project.' using errcode = 'P0002'; end if;   -- no existence probe (DEC-160), as every project read
  end if;
  -- an entry and each correction that cites it are read together, in the project of the entry and in the project of each subject a
  -- correction names (revision v0.26.8, REQ-GOD-06, REQ-GOD-08): god_entry_groups gives each entry's group and its projects
  return jsonb_build_object('project_id', p_project,
    'entries', coalesce((select jsonb_agg(god_entry_view_json(g, c.root, c.subject_kind, c.subject_id) order by g.seq) from god_record g left join god_entry_chain() c on c.seq = g.seq
                          where g.seq in (select x.seq from god_entry_groups() x where p_project = any(x.projects))), '[]'::jsonb));
end $function$;
GRANT EXECUTE ON FUNCTION public.god_entries_for_project(p_project uuid, p_actor uuid, p_channel text) TO service_role;

CREATE FUNCTION public.god_record_view(p_actor uuid, p_channel text DEFAULT 'session'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare h record;
begin
  if p_actor is null or not is_current_god(p_actor, p_channel) then
    raise exception 'ERR_FORBIDDEN: [god:not_god_holder] Only the organization owner and a current GOD holder read the whole GOD record.' using errcode = 'P0001';
  end if;
  select * into h from god_record_head();
  return jsonb_build_object('head', jsonb_build_object('seq', h.seq, 'entry_sha256', h.entry_sha256),
    'can_correct', is_org_admin(p_actor),   -- only the organization owner records a correction (revision v0.26.8)
    'entries', coalesce((select jsonb_agg(god_entry_view_json(g, c.root, c.subject_kind, c.subject_id) order by g.seq) from god_record g left join god_entry_chain() c on c.seq = g.seq), '[]'::jsonb));
end $function$;
GRANT EXECUTE ON FUNCTION public.god_record_view(p_actor uuid, p_channel text) TO service_role;

CREATE FUNCTION public.god_subject_digest(p_kind text, p_id text, p_actor uuid, p_operation text DEFAULT NULL::text, p_args jsonb DEFAULT NULL::jsonb, p_channel text DEFAULT 'session'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v text; v_id text := p_id; op record; v_prof uuid; v_needs boolean;
begin
  if p_actor is null or not is_current_god(p_actor, p_channel) then
    raise exception 'ERR_FORBIDDEN: [god:not_god_holder] Only a current GOD holder proposes a GOD act.' using errcode = 'P0001';
  end if;
  if p_kind = 'installation' then
    select * into op from god_operations() o where o.name = p_operation and o.subject_kind = 'installation';
    if not found then
      raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the installation''s digest is that of an operation''s input: name an operation on the installation' using errcode = 'P0001';
    end if;
    if p_args is not null and jsonb_typeof(p_args) <> 'object' then raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the arguments are an object' using errcode = 'P0001'; end if;
    v := god_act_subject_sha256(p_kind, p_id, god_operation_input(p_operation, coalesce(p_args, '{}'::jsonb)));
  elsif p_kind = 'job_route' then
    v := god_act_subject_sha256(p_kind, p_id, null);
  elsif p_operation = 'queue_inference' and p_kind = 'conversations' then
    -- the queuing act's digest is that of its inputs with the conversation (ADR-016 point 1a)
    if p_args is not null and jsonb_typeof(p_args) <> 'object' then raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the arguments are an object' using errcode = 'P0001'; end if;
    v_id := try_uuid(p_id)::text;
    v := case when v_id is null then null
              else god_act_subject_sha256(p_operation, p_kind, v_id, god_operation_input(p_operation, coalesce(p_args, '{}'::jsonb), v_id)) end;
    -- a job that needs an attested workstation: the act names inference:identity_unattested too (ADR-016 point 1a). The profile is
    -- the one named, else the project's default, as create_inference_request takes it. The same rule decides it there
    v_prof := coalesce(try_uuid(p_args->>'p_profile'), (select pp.profile_id from conversations c
                         join project_profiles pp on pp.project_id = c.project_id and pp.is_default where c.id = try_uuid(v_id)));
    v_needs := exists (select 1 from profiles p where p.id = v_prof) and identity_job_unattested(v_prof);
  elsif not god_kind_named(p_kind) then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: a GOD act does not name a record of kind %', p_kind using errcode = 'P0001';
  else
    v_id := try_uuid(p_id)::text;
    v := case when v_id is null then null else god_subject_sha256(p_kind, v_id::uuid) end;
  end if;
  if v is null then raise exception 'ERR_NOT_FOUND: [core:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  return jsonb_build_object('subject_kind', p_kind, 'subject_id', v_id, 'subject_sha256', v)
         || case when v_needs is null then '{}'::jsonb else jsonb_build_object('needs_attestation', v_needs) end;
end $function$;
GRANT EXECUTE ON FUNCTION public.god_subject_digest(p_kind text, p_id text, p_actor uuid, p_operation text, p_args jsonb, p_channel text) TO service_role;

CREATE FUNCTION public.package_view(p_package uuid, p_actor uuid, p_channel text DEFAULT 'session'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_project uuid;
begin
  select project_id into v_project from packages where id = p_package;
  if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  if not is_current_member(v_project, p_actor) then if not god_set_aside_record('C-06-membership', 'packages', p_package) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;
  return jsonb_build_object(
    'package', (select jsonb_build_object('id', id, 'project_id', project_id, 'title', title, 'current_approved_revision', current_approved_revision) from packages where id = p_package),
    'is_approver', is_current_approver(v_project, p_actor),
    'is_god', is_current_god(p_actor, p_channel),
    'authorization', current_authorization(p_package),
    'authorization_history', coalesce((select jsonb_agg(jsonb_build_object('state', state, 'reason', reason, 'by', created_by, 'at', created_at) order by seq desc) from authorizations where package_id = p_package), '[]'::jsonb),
    'revisions', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'rev', r.rev, 'status', r.status, 'predecessor_id', r.predecessor_id, 'content_sha256', r.content_sha256, 'created_at', r.created_at, 'created_by', r.created_by, 'out_of_date', revision_out_of_date(r.id),
                  'override_count', (select count(*) from overrides o where o.subject_kind = 'revision' and o.subject_id = r.id),
                  'decision_override', (select decision_override(d.id) from decisions d where d.revision_id = r.id and d.gate = 1),
                  'team_label', (select team_label_view(d.id) from decisions d where d.revision_id = r.id and d.gate = 1)) order by r.rev desc) from package_revisions r where r.package_id = p_package), '[]'::jsonb),
    'overrides', coalesce((select jsonb_agg(x order by x->>'at') from (
                  select x from package_revisions r, jsonb_array_elements(overrides_for_subject('revision', r.id)) x where r.package_id = p_package
                  union all
                  select x from submissions s2, jsonb_array_elements(overrides_for_subject('delivery', s2.id)) x where s2.package_id = p_package) o), '[]'::jsonb),
    'override_count', ((select count(*) from overrides o join package_revisions r on r.id = o.subject_id and o.subject_kind = 'revision' where r.package_id = p_package) + (select count(*) from overrides o join submissions s2 on s2.id = o.subject_id and o.subject_kind = 'delivery' where s2.package_id = p_package)),
    'progress', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'task_ref', task_ref, 'status', status, 'note', note, 'by', created_by, 'by_email', (select email from users u where u.id = progress_reports.created_by), 'at', created_at, 'revision_id', revision_id) order by created_at desc) from progress_reports where package_id = p_package), '[]'::jsonb),
    'exports', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'kind', kind, 'manifest_sha256', manifest_sha256, 'at', created_at, 'by', created_by) order by created_at desc) from exports where project_id = v_project), '[]'::jsonb),
    -- 0127 (REQ-TEAM-06): the package's verdicts, each with its label, for the History tab
    'verdicts', coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'gate', d.gate, 'verdict', d.verdict, 'decided_at', d.decided_at,
                  'subject', case when d.gate = 1 then 'revision #' || r.rev else dl.title || ' — version ' || s.version end,
                  'team_label', team_label_view(d.id)) order by d.decided_at desc, d.id)
                  from decisions d join package_revisions r on r.id = d.revision_id
                  left join submissions s on s.id = d.submission_id left join deliveries dl on dl.id = s.delivery_id
                 where d.package_id = p_package), '[]'::jsonb),
    'lessons', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'text', text, 'status', status) order by created_at desc) from lessons where package_id = p_package), '[]'::jsonb));
end $function$;
GRANT EXECUTE ON FUNCTION public.package_view(p_package uuid, p_actor uuid, p_channel text) TO service_role;

CREATE FUNCTION public.project_view(p_project uuid, p_actor uuid, p_channel text DEFAULT 'session'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not is_current_member(p_project, p_actor) then if not god_set_aside_record('C-06-membership', 'projects', p_project) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;
  return jsonb_build_object(
    'project', (select jsonb_build_object('id', id, 'name', name) from projects where id = p_project),
    'is_approver', is_current_approver(p_project, p_actor),
    'is_god', is_current_god(p_actor, p_channel),
    'approver_id', (select user_id from approver_assignments where project_id = p_project and effective_to is null),
    'members', coalesce((select jsonb_agg(jsonb_build_object('user_id', m.user_id, 'email', u.email) order by u.email) from memberships m join users u on u.id = m.user_id where m.project_id = p_project and m.effective_to is null), '[]'::jsonb),
    'drafts', coalesce((select jsonb_agg(jsonb_build_object('draft_id', draft_id, 'title', title, 'current_version', current_version, 'updated_at', updated_at)) from project_drafts(p_project, p_actor)), '[]'::jsonb),
    'conversations', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'draft_id', draft_id, 'intent', intent, 'status', status) order by created_at desc) from conversations where project_id = p_project), '[]'::jsonb),
    'packages', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'title', p.title, 'current_approved_revision', p.current_approved_revision, 'authorization', current_authorization(p.id),
                  'revisions', (select count(*) from package_revisions r where r.package_id = p.id),
                  'override_count', ((select count(*) from overrides o join package_revisions r on r.id = o.subject_id and o.subject_kind = 'revision' where r.package_id = p.id) + (select count(*) from overrides o join submissions s2 on s2.id = o.subject_id and o.subject_kind = 'delivery' where s2.package_id = p.id)),
                  'decision_override', (select decision_override(d.id) from decisions d where d.revision_id = p.current_approved_revision and d.gate = 1)) order by p.created_at) from packages p where p.project_id = p_project), '[]'::jsonb),
    'override_count', (select count(*) from overrides where project_id = p_project),
    'overrides', overrides_for_project(p_project));
end $function$;
GRANT EXECUTE ON FUNCTION public.project_view(p_project uuid, p_actor uuid, p_channel text) TO service_role;

CREATE FUNCTION public.propose_god_act(p_operation text, p_rule_codes jsonb, p_subject_kind text, p_subject_id text, p_subject_sha256 text, p_args jsonb, p_direction_token_sha256 text, p_session_id text, p_actor uuid, p_request_id uuid, p_channel text DEFAULT 'session'::text)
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
  if p_actor is null or not is_current_god(p_actor, p_channel) then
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
  -- the channel of the operation (ADR-017 point 4; revision v0.27.1): god_run_operation gives agent to a function that refuses
  -- with god:session_only (channels.ts SESSION_ONLY_GOD_FUNCTIONS), and to an approval function (APPROVAL_FUNCTIONS) when
  -- the act does not name channel:approval_needs_session. The function would refuse, so the act is refused here: nobody
  -- approves an act that cannot apply.
  if op.fn = any(array['grant_god', 'revoke_god', 'correct_god_entry', 'set_answerable_person']) then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the operation % is done only in the organization owner''s signed-in browser session (god:session_only), so no GOD act runs it', p_operation using errcode = 'P0001';
  end if;
  if op.fn = any(array['gate1_approve', 'gate2_accept', 'approve_god_act', 'create_direction_token', 'revoke_direction_token',
                     'approve_pairing', 'register_service_identity', 'retire_service_identity', 'rotate_service_credential',
                     'create_pairing_code', 'hand_over_org_admin', 'admit_user', 'end_admission', 'appoint_approver',
                     'set_module_state', 'cancel_owner_recovery', 'create_project', 'designate_evidence_reviewer',
                     'set_full_separation'])
     and array_position(v_codes, 'channel:approval_needs_session') is null then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the operation % is an approval (channel:approval_needs_session); a GOD act runs it only when the act names that code', p_operation using errcode = 'P0001';
  end if;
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
  -- the arguments: the operation's own parameters, never its actor, its request, its subject, its kind or a fixed argument.
  -- Never its channel either: god_run_operation gives the channel (review of e10bed65c, L3).
  if jsonb_typeof(v_args) <> 'object' then raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the arguments are an object' using errcode = 'P0001'; end if;
  select x.fixed into v_fixed from god_operation_extras() x where x.name = p_operation;
  for k in select jsonb_object_keys(v_args) loop
    if k in ('p_actor', 'p_request_id', 'p_channel', coalesce(op.id_arg, ''), coalesce(op.kind_arg, '')) or coalesce(v_fixed ? k, false) or op.fn is null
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
  -- the owner lock before the GOD record's lock for an act of cancel_owner_recovery, as in approve_god_act (review of e10bed65c, M1)
  if v_unattended and op.fn = 'cancel_owner_recovery' then lock table installation_settings in exclusive mode; end if;
  if v_unattended then perform pg_advisory_xact_lock(hashtextextended('god:record', 0)); end if;   -- the GOD record's lock first
  -- the holding as it is now, under the lock for an act applied here (review round 1, L1)
  v_ref := god_holding_ref(p_actor);
  if v_ref is null then
    raise exception 'ERR_FORBIDDEN: [god:not_god_holder] Only a current GOD holder proposes a GOD act.' using errcode = 'P0001';
  end if;
  -- an act applied at once is applied only if it names core:maintenance during an open window: maintenance_guard's own refusal,
  -- before any write (DEC-387)
  -- with core:maintenance, the ROW SHARE lock of maintenance_windows before the row locks, as in approve_god_act (review of
  -- 8b9dc7e84, L-1)
  if v_unattended then
    if not ('core:maintenance' = any(v_codes)) then perform maintenance_guard(); else lock table maintenance_windows in row share mode; end if;
  end if;
  if v_unattended then
    -- the subject's row next, then its digest read again: what the standing statement covers is the record as it is now (M1).
    -- The lock is the one function of the act path, as in approve_god_act (review of 736ca8df8, L-c).
    perform god_act_subject_lock(op.fn, op.change, case when v_table then p_subject_kind end, try_uuid(p_subject_id), false);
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
GRANT EXECUTE ON FUNCTION public.propose_god_act(p_operation text, p_rule_codes jsonb, p_subject_kind text, p_subject_id text, p_subject_sha256 text, p_args jsonb, p_direction_token_sha256 text, p_session_id text, p_actor uuid, p_request_id uuid, p_channel text) TO service_role;

CREATE FUNCTION public.revision_view(p_revision uuid, p_actor uuid, p_channel text DEFAULT 'session'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_project uuid; v_package uuid; v_content jsonb;
begin
  select project_id, package_id, content into v_project, v_package, v_content from package_revisions where id = p_revision;
  if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  if not is_current_member(v_project, p_actor) then if not god_set_aside_record('C-06-membership', 'package_revisions', p_revision) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;
  return jsonb_build_object(
    'revision', (select jsonb_build_object('id', id, 'package_id', package_id, 'project_id', project_id, 'rev', rev, 'status', status, 'predecessor_id', predecessor_id, 'content_sha256', content_sha256, 'ready_at', ready_at, 'created_at', created_at, 'created_by', created_by, 'out_of_date', revision_out_of_date(id)) from package_revisions where id = p_revision),
    'content', v_content,
    'is_approver', is_current_approver(v_project, p_actor),
    'is_god', is_current_god(p_actor, p_channel),
    'actor_contributed', exists (select 1 from contributions where revision_id = p_revision and human_id = p_actor),
    'review_condition_met', review_condition_met('revision', p_revision, p_actor, team_case(v_package)->>'case'),   -- 0132 (M-1): the gate's condition
    'readiness_blockers', readiness_blockers(v_content, p_revision),
    'contributions', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'human_id', c.human_id, 'email', u.email, 'kind', c.kind, 'agent_label', c.agent_label)) from contributions c join users u on u.id = c.human_id where c.revision_id = p_revision), '[]'::jsonb),
    'reviews', coalesce((select jsonb_agg(jsonb_build_object('id', rv.id, 'reviewer_id', rv.reviewer_id, 'examined', rv.examined, 'findings', rv.findings, 'blocking_count', rv.blocking_count, 'subject_sha256', rv.subject_sha256, 'at', rv.created_at,
        -- 0083 (REQ-J03-06): the review's findings, each with its resolution and whether this viewer may resolve it
        'items', coalesce((select jsonb_agg(jsonb_build_object('seq', f.seq, 'severity', f.severity, 'text', f.body,
                   'can_resolve', is_current_approver(v_project, p_actor) or rv.reviewer_id = p_actor,
                   'resolution', (select jsonb_build_object('text', x.resolution, 'by', (select email from users where id = x.actor_id), 'at', x.created_at)
                                    from review_finding_resolutions x where x.review_id = rv.id and x.seq = f.seq)) order by f.seq)
                   from review_findings_of(rv.id) f), '[]'::jsonb)) order by rv.created_at) from reviews rv where rv.revision_id = p_revision), '[]'::jsonb),
    'decisions', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'gate', gate, 'verdict', verdict, 'actor_id', actor_id, 'decided_at', decided_at, 'subject_sha256', subject_sha256, 'override_id', override_id, 'override', decision_override(id), 'rationale', rationale,
                    'team_label', team_label_view(id))) from decisions where revision_id = p_revision), '[]'::jsonb),
    'overrides', overrides_for_subject('revision', p_revision),
    'override_rules', to_jsonb(override_rules()),
    'current_approved_revision', (select current_approved_revision from packages where id = v_package),
    -- 0123 (REQ-TEAM-05, AC-81): the package's case and this revision's independent reviews
    'team_case', team_case(v_package)->>'case',
    'independent_reviews', coalesce((select jsonb_agg(jsonb_build_object('id', ir.id, 'kind', ir.reviewer_kind, 'identity', ir.identity, 'examined', ir.examined,
                          'report_sha256', ir.report_sha256, 'subject_sha256', ir.subject_sha256, 'recorded_by', (select email from users where id = ir.recorded_by),
                          'recorded_at', ir.recorded_at) order by ir.recorded_at, ir.id)
                          from independent_reviews ir where ir.subject_kind = 'revision' and ir.subject_id = p_revision), '[]'::jsonb),
    'members', coalesce((select jsonb_agg(jsonb_build_object('user_id', m.user_id, 'email', u.email) order by u.email) from memberships m join users u on u.id = m.user_id where m.project_id = v_project and m.effective_to is null), '[]'::jsonb));
end $function$;
GRANT EXECUTE ON FUNCTION public.revision_view(p_revision uuid, p_actor uuid, p_channel text) TO service_role;

-- the channel rule codes a GOD act names (ADR-017 point 4)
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
    ('core:recovery_replaced', 'This is refused because the pending owner recovery is not the one shown. Reload the page.', 'What the act lets through stays recorded; this act does not undo it.'),
    -- T-CH01-01 (revision v0.27): the channel rule codes
    ('channel:approval_needs_session', 'An approval is given only in the person''s signed-in browser session, never with a credential.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('channel:paired_not_god', 'A paired credential is never a GOD holding.', 'What the act lets through stays recorded; this act does not undo it.')
$function$;

-- god:session_only is never set aside (REQ-CH-06, REQ-GOD-05)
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
    ('god:not_token_revoker'),
    ('god:direction_expiry_too_far'),
    -- T-CH01-01 (revision v0.27): S's session-only acts, which no GOD act runs (REQ-CH-06)
    ('god:session_only'),
    -- T-GOD02-04c: status-form codes that no declared operation answers, directly or through a function it calls (DEC-403)
    ('core:handover_used'),
    ('core:handover_expired'),
    ('core:handover_verifier'),
    ('sdd:pairing_invalid'),
    ('sdd:pairing_locked'),
    ('sdd:requester_not_member')
$function$;

-- a paired credential and an approved pairing change only by pairing and revocation, also not by a GOD act
CREATE OR REPLACE FUNCTION public.god_owner_record_kinds()
 RETURNS text[]
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  select array['god_holders', 'org_admins', 'service_credentials', 'paired_credentials', 'pairing_authorizations']
$function$;

-- the plain names of the two new record kinds (god.ts GOD_RECORD_KIND_NAMES)
CREATE OR REPLACE FUNCTION public.god_kind_names()
 RETURNS jsonb
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  select '{
    "adapter_configs": "toolkit export settings",
    "paired_credentials": "paired credentials",
    "pairing_authorizations": "approved pairings",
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

-- the GOD act runs no session-only act of S and reaches an approval only when it names the code (review M1)
CREATE OR REPLACE FUNCTION public.god_run_operation(a god_acts)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare op record; v_args jsonb; v_list text; v_result jsonb; v_fixed jsonb; v_reason text; v_sentence text;
begin
  select * into op from god_operations() o where o.name = a.operation;
  if op.fn is null then return '{}'::jsonb; end if;
  if not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = op.fn) then
    raise exception 'ERR_UNPROCESSABLE: [core:invariant] This would break an internal invariant of the records, which no act changes: the operation % is not available on this installation yet; nothing changed', a.operation using errcode = 'P0001';
  end if;
  -- the operation's request id: the act's own, drawn at random at proposal and in no answer or view, so nobody spends it first (L4)
  -- an operation already sent under that id (the id is in the logical exports' request log) is refused, not replayed as the act's
  -- result: the act's operation runs once, fresh, or not at all (review round 2, L-b)
  if exists (select 1 from request_log where request_id = a.run_request_id) then
    raise exception 'ERR_CONFLICT: [core:invariant] This would break an internal invariant of the records, which no act changes: the request id of this GOD act''s operation was already used; nothing changed. Propose the act again.' using errcode = 'P0001';
  end if;
  select x.fixed into v_fixed from god_operation_extras() x where x.name = a.operation;
  v_args := (a.args - 'p_channel') || coalesce(v_fixed, '{}'::jsonb) || jsonb_build_object('p_actor', a.holder);
  if op.id_arg is not null then v_args := v_args || jsonb_build_object(op.id_arg, a.subject_id); end if;
  if op.kind_arg is not null then v_args := v_args || jsonb_build_object(op.kind_arg, a.subject_kind); end if;
  -- the request id to a function that takes one (authorize_object_access takes none)
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
              where n.nspname = 'public' and p.proname = op.fn and 'p_request_id' = any(p.proargnames)) then
    v_args := v_args || jsonb_build_object('p_request_id', a.run_request_id);
  end if;
  -- the channel of the act's operation, given here and never by the default (ADR-017 point 4; revision v0.27.1). agent for a
  -- function that refuses with god:session_only (channels.ts SESSION_ONLY_GOD_FUNCTIONS): no GOD act runs it. session when the
  -- act names channel:approval_needs_session, else agent. The function raises its own refusal; this runner raises no channel code.
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
              where n.nspname = 'public' and p.proname = op.fn and 'p_channel' = any(p.proargnames)) then
    v_args := v_args || jsonb_build_object('p_channel', case
      when op.fn = any(array['grant_god', 'revoke_god', 'correct_god_entry', 'set_answerable_person']) then 'agent'
      when array_position(a.rule_codes, 'channel:approval_needs_session') is not null then 'session'
      else 'agent' end);
  end if;
  select string_agg(format('%I => %L', k, case jsonb_typeof(v) when 'null' then null when 'string' then v #>> '{}' else v::text end), ', ' order by k)
    into v_list from jsonb_each(v_args) e(k, v);
  execute format('select to_jsonb(%I(%s))', op.fn, v_list) into v_result;
  -- a refusal answered in the status form is the operation's refusal: raised in its ERR_ form, so nothing it did stays, no entry is
  -- written and the act stays proposed (spec section 6: applied is the effect and one entry; review round 1, H4). A reason the
  -- declarations hold is passed on with its code, whatever its qualifier (T-GOD02-04c, DEC-403): a rule code with its declared
  -- sentence, a not-a-rule code with its sentence and its own answer, a code never set aside as one. Any other reason is
  -- core:invariant. authorize_object_access answers its refusal as allowed false.
  if jsonb_typeof(v_result) = 'object' and (v_result->>'status' = 'refused' or v_result->>'allowed' = 'false') then
    v_reason := coalesce(v_result->>'reason', '');
    select rt.sentence into v_sentence from god_rule_texts() rt where rt.code = v_reason;
    if v_sentence is not null then
      raise exception 'ERR_FORBIDDEN: [%] %', v_reason, v_sentence using errcode = 'P0001';
    end if;
    select n.sentence into v_sentence from god_not_a_rule_codes() n where n.code = v_reason;
    if v_sentence is not null and v_reason like '%:record_missing' then
      raise exception 'ERR_NOT_FOUND: [%] %', v_reason, v_sentence using errcode = 'P0002';
    elsif v_sentence is not null and v_reason like '%:input_shape' then
      raise exception 'ERR_UNPROCESSABLE: [%] %', v_reason, v_sentence using errcode = 'P0001';
    elsif v_sentence is not null then
      raise exception 'ERR_CONFLICT: [%] %', v_reason, v_sentence using errcode = 'P0001';
    end if;
    if exists (select 1 from god_never_set_aside() n where n.code = v_reason) then
      raise exception 'ERR_FORBIDDEN: [%] The operation refused this, and no GOD act sets it aside.', v_reason using errcode = 'P0001';
    end if;
    raise exception 'ERR_CONFLICT: [core:invariant] This would break an internal invariant of the records, which no act changes: the operation % refused: %; nothing changed', a.operation, coalesce(nullif(v_reason, ''), 'no reason given')
      using errcode = 'P0001';
  end if;
  return v_result;
end $function$;

-- An act proposed before this migration can name an operation that now refuses its channel: one of S's session-only acts,
-- or an approval when the act does not name channel:approval_needs_session. propose_god_act now refuses such an act. An act
-- of this kind that is still proposed can never apply, so it becomes stale here (review of e10bed65c, L1). The flag is the
-- approval's: the guard of god_acts allows proposed to stale only for approve_god_act.
do $$
begin
perform set_config('cyberos.god_act_fn', 'approve_god_act', true);
update god_acts g set state = 'stale', decided_at = now()
 where g.state = 'proposed'
   and exists (select 1 from god_operations() o where o.name = g.operation
                 and (o.fn = any(array['grant_god', 'revoke_god', 'correct_god_entry', 'set_answerable_person'])
                      or (o.fn = any(array['gate1_approve', 'gate2_accept', 'approve_god_act', 'create_direction_token', 'revoke_direction_token',
                                           'approve_pairing', 'register_service_identity', 'retire_service_identity', 'rotate_service_credential',
                                           'create_pairing_code', 'hand_over_org_admin', 'admit_user', 'end_admission', 'appoint_approver',
                                           'set_module_state', 'cancel_owner_recovery', 'create_project', 'designate_evidence_reviewer',
                                           'set_full_separation'])
                          and array_position(g.rule_codes, 'channel:approval_needs_session') is null)));
perform set_config('cyberos.god_act_fn', '', true);
end $$;
