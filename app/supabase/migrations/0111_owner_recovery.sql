-- CyberOS SDD — schema v0, part 111: owner recovery by the operator (T-OWNER01-02; spec v0.11 REQ-DIST-15, AC-65; plan section 15
-- "Owner recovery (P)" and section 6 row 65; DEC-263; REC-AUDIT-005 db-gates-1#11).
--
-- The pending owner recovery is its own state, never the first owner's email: three columns of the one-row installation_settings
-- (the email named, when the command ran, the decision that recorded it), all set or all null, so there is at most one by
-- construction and it stays readable by no client role (RLS on, no policy, no client grant, as before). It is pending while it is
-- set and less than seven days old, computed from the stored time by owner_recovery_pending (no job); it ends when it is replaced
-- (a second command), cancelled (the current S), ended by a handover or used (the recovered sign-in): move_org_admin clears it on
-- every move of the role, so a handover and the recovered sign-in, both moves under the owner lock, use it at most once.
--
-- installation_decisions  extended so the command can be recorded: it has no actor user, only the operator as named, so actor_id
--                         is nullable, and operator and reason are added; a check keeps every row either an actor's (first-owner,
--                         handover, owner-recovery-cancelled, owner-recovery-sign-in) or an operator's with a reason
--                         (owner-recovery-started). Existing rows have an actor and no operator, so they stay valid; the table
--                         stays immutable (only columns and constraints change). The method check admits the three new methods.
-- owner_recovery_pending  the derived state, one function (DEC-248 (2)): the pending, unlapsed owner recovery, or no row.
-- start_owner_recovery    the installer's command (installer/cli.mjs recover-owner) as the service role: records the pending owner
--                         recovery and the decision (method owner-recovery-started, operator, reason, email), replacing any pending
--                         one; changes no org_admins row. Refusals, writing nothing: malformed-email, malformed-operator,
--                         malformed-reason, never-owned (no S has ever existed: the first-owner step applies), current-owner (the
--                         current owner's email: the users row's, written at their first sign-in, or their auth account's, which the
--                         recovered sign-in matches and which may have changed since). The sign-in domain is the installer's to
--                         check: the database does not know it (installer/cli.mjs refuses an email outside GOOGLE_WORKSPACE_DOMAIN
--                         before it connects).
-- cancel_owner_recovery   the current S cancels the one the screen showed, named by its decision id (method owner-recovery-cancelled,
--                         actor, time, the email cancelled). Refusals: not-owner, none (nothing pending), lapsed (seven days passed),
--                         replaced (another one is pending now: the operator replaced the one shown).
-- recover_owner           the sign-in callback's recovered sign-in, before the ordinary first-owner step: when a pending, unlapsed
--                         owner recovery names this account's email and the first owner's identity checks pass, it moves the role
--                         through move_org_admin (method owner-recovery-sign-in), admits the person if needed (self-admission, as
--                         the first owner's) and so ends the pending owner recovery, in one transaction under the owner lock.
--                         Otherwise {status: nothing}, the same answer whatever the reason, writing nothing.
-- move_org_admin          as 0110, and every move ends a pending owner recovery (signature and grants unchanged).
-- owner_recovery_view     the administration screen's read, the current S only: the pending owner recovery's decision id, email,
--                         start, expiry, and the operator and reason recorded with the command.
-- owner_recovery_status   the installer diagnostics' read: whether one is pending, its time and method, never its email.

alter table installation_settings
  add column if not exists owner_recovery_email text check (owner_recovery_email is null
    or (owner_recovery_email = lower(btrim(owner_recovery_email)) and length(owner_recovery_email) <= 320
        and owner_recovery_email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$')),
  add column if not exists owner_recovery_started_at timestamptz,
  add column if not exists owner_recovery_decision_id uuid references installation_decisions(id),
  add constraint installation_settings_owner_recovery_check check (
    (owner_recovery_email is null) = (owner_recovery_started_at is null) and (owner_recovery_email is null) = (owner_recovery_decision_id is null));

alter table installation_decisions
  alter column actor_id drop not null,
  add column if not exists operator text check (operator is null or (btrim(operator) <> '' and length(operator) <= 200)),
  add column if not exists reason text check (reason is null or (btrim(reason) <> '' and length(reason) <= 1000)),
  drop constraint installation_decisions_method_check,
  add constraint installation_decisions_method_check check (method in ('first-owner', 'handover', 'owner-recovery-started', 'owner-recovery-cancelled', 'owner-recovery-sign-in')),
  -- an operator's row (the command: no actor user) or an actor's row, never both nor neither
  add constraint installation_decisions_who_check check (
    (method = 'owner-recovery-started') = (actor_id is null) and (actor_id is null) = (operator is not null) and (operator is null) = (reason is null));

create or replace function owner_recovery_pending() returns table (email text, started_at timestamptz, expires_at timestamptz, decision_id uuid)
language sql stable security definer set search_path = public as $$
  select owner_recovery_email, owner_recovery_started_at, owner_recovery_started_at + interval '7 days', owner_recovery_decision_id
  from installation_settings where id = 1 and owner_recovery_email is not null and now() < owner_recovery_started_at + interval '7 days';
$$;
revoke execute on function owner_recovery_pending() from public, anon, authenticated;
grant execute on function owner_recovery_pending() to service_role;

create or replace function start_owner_recovery(p_email text, p_operator text, p_reason text, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_email text := lower(btrim(coalesce(p_email, ''))); v_op text := btrim(coalesce(p_operator, '')); v_reason text := btrim(coalesce(p_reason, ''));
        v_replaced boolean; v_id uuid; v_at timestamptz;
begin
  perform maintenance_guard();
  lock table installation_settings in exclusive mode;   -- the owner lock, before any state is read
  if length(v_email) > 320 or v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    return jsonb_build_object('status', 'refused', 'reason', 'malformed-email');
  end if;
  if v_op = '' or length(v_op) > 200 then return jsonb_build_object('status', 'refused', 'reason', 'malformed-operator'); end if;
  if v_reason = '' or length(v_reason) > 1000 then return jsonb_build_object('status', 'refused', 'reason', 'malformed-reason'); end if;
  if not exists (select 1 from org_admins) then return jsonb_build_object('status', 'refused', 'reason', 'never-owned'); end if;
  if exists (select 1 from org_admins a join users u on u.id = a.user_id left join auth.users au on au.id = a.user_id
             where a.effective_to is null and v_email in (lower(btrim(u.email)), lower(btrim(au.email)))) then
    return jsonb_build_object('status', 'refused', 'reason', 'current-owner');
  end if;
  v_replaced := exists (select 1 from owner_recovery_pending());
  insert into installation_decisions (method, actor_id, operator, reason, email, request_id)
    values ('owner-recovery-started', null, v_op, v_reason, v_email, p_request_id) returning id, decided_at into v_id, v_at;
  insert into installation_settings (id, owner_recovery_email, owner_recovery_started_at, owner_recovery_decision_id, updated_at)
    values (1, v_email, v_at, v_id, now())
    on conflict (id) do update set owner_recovery_email = excluded.owner_recovery_email, owner_recovery_started_at = excluded.owner_recovery_started_at,
      owner_recovery_decision_id = excluded.owner_recovery_decision_id, updated_at = excluded.updated_at;
  return jsonb_build_object('status', 'started', 'method', 'owner-recovery-started', 'decision_id', v_id, 'started_at', v_at,
    'expires_at', v_at + interval '7 days', 'replaced', v_replaced);
end $$;
revoke execute on function start_owner_recovery(text, text, text, uuid) from public, anon, authenticated;
grant execute on function start_owner_recovery(text, text, text, uuid) to service_role;

create or replace function cancel_owner_recovery(p_actor uuid, p_decision_id uuid, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; v_email text; v_pending uuid; v_id uuid; v_at timestamptz;
begin
  perform maintenance_guard();
  lock table installation_settings in exclusive mode;
  v_resp := replay(p_request_id, 'cancel_owner_recovery', p_actor); if v_resp is not null then return v_resp; end if;
  if not is_org_admin(p_actor) then return jsonb_build_object('status', 'refused', 'reason', 'not-owner'); end if;
  select email, decision_id into v_email, v_pending from owner_recovery_pending();
  if v_email is null then
    return jsonb_build_object('status', 'refused', 'reason',
      case when exists (select 1 from installation_settings where owner_recovery_email is not null) then 'lapsed' else 'none' end);
  end if;
  -- the one the screen showed, or none: a cancel never ends an owner recovery its sender has not seen
  if v_pending is distinct from p_decision_id then return jsonb_build_object('status', 'refused', 'reason', 'replaced'); end if;
  insert into installation_decisions (method, actor_id, email, request_id) values ('owner-recovery-cancelled', p_actor, v_email, p_request_id)
    returning id, decided_at into v_id, v_at;
  update installation_settings set owner_recovery_email = null, owner_recovery_started_at = null, owner_recovery_decision_id = null, updated_at = now() where id = 1;
  return log_and_return(p_request_id, 'cancel_owner_recovery', p_actor, jsonb_build_object('status', 'cancelled',
    'method', 'owner-recovery-cancelled', 'decision_id', v_id, 'decided_at', v_at));
end $$;
revoke execute on function cancel_owner_recovery(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function cancel_owner_recovery(uuid, uuid, uuid) to service_role;

-- as 0110, plus the last update: any move of the role ends a pending owner recovery (a handover ends it, the recovered sign-in uses it)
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
  update installation_settings set owner_recovery_email = null, owner_recovery_started_at = null, owner_recovery_decision_id = null, updated_at = now()
    where id = 1 and owner_recovery_email is not null;
  return jsonb_build_object('status', 'moved', 'method', p_method, 'from_user_id', v_from, 'to_user_id', p_to,
    'decision_id', v_id, 'decided_at', v_at);
end $$;
revoke execute on function move_org_admin(uuid, text, uuid, uuid) from public, anon, authenticated;
grant execute on function move_org_admin(uuid, text, uuid, uuid) to service_role;

create or replace function recover_owner(p_actor uuid, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; v_email text; v_nothing constant jsonb := jsonb_build_object('status', 'nothing');
begin
  perform maintenance_guard();
  lock table installation_settings in exclusive mode;   -- the owner lock: a handover at the same time waits, or this waits for it
  v_resp := replay(p_request_id, 'recover_owner', p_actor); if v_resp is not null then return v_resp; end if;
  select email into v_email from owner_recovery_pending();
  -- one answer for every sign-in the pending owner recovery does not name: none pending, lapsed, another email, the identity
  -- checks failing, the users row missing, already the owner
  if v_email is null or owner_identity_refusal(p_actor, v_email) is not null or not exists (select 1 from users where id = p_actor)
     or is_org_admin(p_actor) then
    return v_nothing;
  end if;
  v_resp := move_org_admin(p_actor, 'owner-recovery-sign-in', p_actor, p_request_id);
  if v_resp->>'status' <> 'moved' then return v_nothing; end if;
  update users set admitted_at = coalesce(admitted_at, now()), admitted_by = coalesce(admitted_by, p_actor) where id = p_actor;
  return log_and_return(p_request_id, 'recover_owner', p_actor, v_resp);
end $$;
revoke execute on function recover_owner(uuid, uuid) from public, anon, authenticated;
grant execute on function recover_owner(uuid, uuid) to service_role;

create or replace function owner_recovery_view(p_actor uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v jsonb;
begin
  if not is_org_admin(p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;
  select jsonb_build_object('pending', true, 'decision_id', p.decision_id, 'email', p.email, 'started_at', p.started_at, 'expires_at', p.expires_at,
           'operator', d.operator, 'reason', d.reason) into v
  from owner_recovery_pending() p join installation_decisions d on d.id = p.decision_id;
  return coalesce(v, jsonb_build_object('pending', false));
end $$;
revoke execute on function owner_recovery_view(uuid) from public, anon, authenticated;
grant execute on function owner_recovery_view(uuid) to service_role;

create or replace function owner_recovery_status() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce((select jsonb_build_object('pending', true, 'method', 'owner-recovery-started', 'started_at', started_at, 'expires_at', expires_at)
                   from owner_recovery_pending()), jsonb_build_object('pending', false));
$$;
revoke execute on function owner_recovery_status() from public, anon, authenticated;
grant execute on function owner_recovery_status() to service_role;
