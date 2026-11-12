-- CyberOS SDD — schema v0, part 110: handing over the organization owner role (T-OWNER01-01; spec v0.11 REQ-DIST-14, AC-64;
-- plan section 15 and section 6 row 64; DEC-259 to DEC-262; REC-AUDIT-005 db-gates-1#11).
--
-- owner_identity_refusal  the first owner's identity checks, factored out of first_owner so the handover (and the recovered
--                         sign-in of T-OWNER01-02) ask the same questions in the same order: an auth account that is a person
--                         (not anonymous, role authenticated), its email confirmed, equal to the email asked for, a Google
--                         identity verified for that very address, no identity of another provider and no password. Returns the
--                         refusal reason (not-a-person, unverified, other-email, other-identity) or null. first_owner is
--                         restated with it in place of its own lines: same order, same answers.
-- move_org_admin          the one function that moves the role (plan section 15 "One owner, one function"; DEC-248 (3)). It
--                         takes the owner lock (the EXCLUSIVE lock on installation_settings that first_owner and
--                         set_first_owner_email take), refuses a new owner who fails the identity checks or already is the current
--                         owner, ends the current row (effective_to = now()), inserts the next and records the installation
--                         decision (actor, the new owner's email, time, method) in the caller's one transaction. It checks no
--                         actor: each caller checks its own under the lock first. Internal: called by hand_over_org_admin now
--                         and by the recovered sign-in next, with its own method.
-- hand_over_org_admin     the current S hands the role to an admitted person: maintenance_guard first, the owner lock, the replay
--                         of a request id, then the actor (only the current S; checked under the lock, so of two handovers by the
--                         same S at once the second waits and then finds it is no longer S), the person (not oneself, admitted),
--                         then move_org_admin with method handover. A refusal is {status: refused, reason} with its state as a
--                         code and writes nothing: not-owner, self, not-admitted, not-a-person, unverified, other-email,
--                         other-identity, already-owner. GOD holdings, admissions, memberships, approver appointments and
--                         evidence-reviewer designations are not touched (DEC-262).
-- installation_decisions  the method check admits handover beside first-owner; the table stays immutable (only the constraint
--                         changes; existing first-owner rows stay valid).
-- org_admins_one_current  at most one current owner row in the installation (REQ-DIST-01, one S). A database that holds more than one
--                         stops this migration with a count-only error, before the index is built; end the extra rows first.

create or replace function owner_identity_refusal(p_user uuid, p_email text) returns text
language plpgsql stable security definer set search_path = public as $$
declare v_auth jsonb;
begin
  select to_jsonb(u) into v_auth from auth.users u where u.id = p_user;
  if v_auth is null or coalesce((v_auth->>'is_anonymous')::boolean, false) or coalesce(v_auth->>'role', 'authenticated') <> 'authenticated' then
    return 'not-a-person';
  end if;
  if v_auth->>'email_confirmed_at' is null then return 'unverified'; end if;
  if lower(btrim(coalesce(v_auth->>'email', ''))) <> p_email then return 'other-email'; end if;
  -- verified by the identity provider for this very address: a Google identity whose verified email is the one asked for. The
  -- account's email_confirmed_at survives an email change, so it alone does not prove the address (review medium 2).
  if not exists (select 1 from auth.identities i where i.user_id = p_user and i.provider = 'google'
                   and lower(btrim(coalesce(i.identity_data->>'email', ''))) = p_email and i.identity_data->>'email_verified' = 'true') then
    return 'unverified';
  end if;
  -- an account made in advance with the address (a password sign-up, then linked to Google) would share S with whoever holds
  -- the password: only an account whose identities are all Google passes (PR #364 review, low 2); nor an account that carries a
  -- password: one set through the admin API has no email identity for the check above to see (2026-11 monthly review, 0097)
  if exists (select 1 from auth.identities i where i.user_id = p_user and i.provider <> 'google')
     or coalesce(v_auth->>'encrypted_password', '') <> '' then
    return 'other-identity';
  end if;
  return null;
end $$;
revoke execute on function owner_identity_refusal(uuid, text) from public, anon, authenticated;
grant execute on function owner_identity_refusal(uuid, text) to service_role;

-- first_owner as before, its identity checks now the shared function's (the same five checks, in the same order, same reasons)
create or replace function first_owner(p_actor uuid, p_request_id uuid, p_configured_email text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; v_email text; v_reason text; v_id uuid; v_at timestamptz;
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
  v_reason := owner_identity_refusal(p_actor, v_email);   -- 0110: the shared identity checks
  if v_reason is not null then return jsonb_build_object('status', 'refused', 'reason', v_reason); end if;
  if not exists (select 1 from users where id = p_actor) then return jsonb_build_object('status', 'refused', 'reason', 'no-user-row'); end if;

  update users set admitted_at = coalesce(admitted_at, now()), admitted_by = coalesce(admitted_by, p_actor) where id = p_actor;
  insert into org_admins (user_id, created_by) values (p_actor, p_actor);
  insert into installation_decisions (method, actor_id, email, request_id) values ('first-owner', p_actor, v_email, p_request_id)
    returning id, decided_at into v_id, v_at;
  return log_and_return(p_request_id, 'first_owner', p_actor, jsonb_build_object('status', 'admitted', 'user_id', p_actor,
    'decision_id', v_id, 'method', 'first-owner', 'decided_at', v_at));
end $$;
revoke execute on function first_owner(uuid, uuid, text) from public, anon, authenticated;
grant execute on function first_owner(uuid, uuid, text) to service_role;

alter table installation_decisions drop constraint installation_decisions_method_check,
  add constraint installation_decisions_method_check check (method in ('first-owner', 'handover'));

-- The one move of the owner role. Not logged in request_log: the caller logs its own answer.
create or replace function move_org_admin(p_to uuid, p_method text, p_actor uuid, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_email text; v_reason text; v_from uuid; v_id uuid; v_at timestamptz;
begin
  perform maintenance_guard();
  lock table installation_settings in exclusive mode;   -- the owner lock; the caller already holds it when it checked its actor
  select lower(btrim(coalesce(email, ''))) into v_email from auth.users where id = p_to;
  v_reason := owner_identity_refusal(p_to, v_email);
  if v_reason is not null then return jsonb_build_object('status', 'refused', 'reason', v_reason); end if;
  if is_org_admin(p_to) then return jsonb_build_object('status', 'refused', 'reason', 'already-owner'); end if;
  update org_admins set effective_to = now() where effective_to is null returning user_id into v_from;
  insert into org_admins (user_id, created_by) values (p_to, p_actor);
  insert into installation_decisions (method, actor_id, email, request_id) values (p_method, p_actor, v_email, p_request_id)
    returning id, decided_at into v_id, v_at;
  return jsonb_build_object('status', 'moved', 'method', p_method, 'from_user_id', v_from, 'to_user_id', p_to,
    'decision_id', v_id, 'decided_at', v_at);
end $$;
revoke execute on function move_org_admin(uuid, text, uuid, uuid) from public, anon, authenticated;
grant execute on function move_org_admin(uuid, text, uuid, uuid) to service_role;

create or replace function hand_over_org_admin(p_to uuid, p_actor uuid, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_resp jsonb;
begin
  perform maintenance_guard();
  -- the owner lock before any state is read: of two handovers by the same S at once, the second waits here, then finds it is no
  -- longer S and is refused
  lock table installation_settings in exclusive mode;
  v_resp := replay(p_request_id, 'hand_over_org_admin', p_actor); if v_resp is not null then return v_resp; end if;
  if not is_org_admin(p_actor) then return jsonb_build_object('status', 'refused', 'reason', 'not-owner'); end if;
  if p_to = p_actor then return jsonb_build_object('status', 'refused', 'reason', 'self'); end if;
  if not is_admitted(p_to) then return jsonb_build_object('status', 'refused', 'reason', 'not-admitted'); end if;
  v_resp := move_org_admin(p_to, 'handover', p_actor, p_request_id);
  if v_resp->>'status' <> 'moved' then return v_resp; end if;
  return log_and_return(p_request_id, 'hand_over_org_admin', p_actor, v_resp);
end $$;
revoke execute on function hand_over_org_admin(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function hand_over_org_admin(uuid, uuid, uuid) to service_role;

-- At most one current owner row in the installation. Checked first, so a database with more than one stops here by name rather
-- than on the index build; the message counts rows and names nobody.
do $$
declare v_rows integer;
begin
  select count(*) into v_rows from org_admins where effective_to is null;
  if v_rows > 1 then
    raise exception '0110 org_admins_one_current: % current organization admin rows (org_admins, effective_to is null); end all but one before this migration applies', v_rows;
  end if;
end $$;
create unique index org_admins_one_current on org_admins ((true)) where effective_to is null;
