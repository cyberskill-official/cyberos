-- T-OWNER01-03 (revision v0.37, DEC-548; ADR-015 point 2; AC-64): the owner lock.
-- Each database function that writes takes the advisory lock `owner` in shared mode, right after the lock of the maintenance window
-- and before every other lock and every read of who the owner is. A function that can change who the owner is takes it in exclusive
-- mode at the same place. So a change of the owner waits for the writes that run, new writes wait for the change, and each owner
-- check reads the owner that the change committed.
--
-- 1. owner_lock(p_change): the owner half of the guard. The exclusive mode waits 800 ms, then refuses with core:owner_lock_busy.
--    The time is shorter than the deadlock check of Postgres (deadlock_timeout, 1 s), so this wait never ends as a deadlock. The
--    writes of a person take less time: create_draft took 2 ms on PGlite, on 2026-12-23. The long functions grow with the data. For
--    a project of 40 packages and 100 drafts of 5 KB, bootstrap_load took 838 ms, export_project_archive 741 ms and
--    import_project_archive 143 ms. A change of the owner behind one of them can be refused, and the person tries again.
-- 2. maintenance_window_guard(): the maintenance half of the guard. export_snapshot writes nothing and takes only this half.
--    maintenance_window_check() is its check with no lock, for a check before the first lock (revision v0.38).
-- 3. maintenance_guard(p_owner_change): both halves. The old form with no argument is dropped, so each call has one form.
-- 4. god_changes_owner(p_operation): the operations of a GOD act that can change who the owner is.
-- 5. The functions that take the table lock of the owner ask for the exclusive mode and keep that table lock right after it.
-- 6. The functions that do not reach the guard first take the owner lock at their start.
-- 7. An act of set_maintenance takes the window's lock in EXCLUSIVE mode at its start, so that no transaction holds ROW SHARE
--    before it (revision v0.38).
-- 8. Five functions make checks with no lock before their first lock (revision v0.38): first_owner, recover_owner,
--    set_maintenance, approve_god_act and propose_god_act. Such a check only refuses, or answers that nothing changes. The
--    function makes the check again under its locks before it writes.
--    approve_god_act asks god_act_usable_codes() for the used act of a call that names one. That function only reads, and
--    use_god_act asks it again under the locks and then uses the act.
-- The other lines of each body are the ones of the last migration that defines it.

create function owner_lock(p_change boolean default false) returns void
language plpgsql security definer set search_path = public as $$
declare v_before text := current_setting('lock_timeout');
begin
  if not p_change then
    perform pg_advisory_xact_lock_shared(hashtextextended('owner', 0));
    return;
  end if;
  begin
    perform set_config('lock_timeout', '800ms', true);
    perform pg_advisory_xact_lock(hashtextextended('owner', 0));
  exception when lock_not_available then
    raise exception 'ERR_CONFLICT: [core:owner_lock_busy] All other writes must stop while this runs, and they did not stop in time: nothing changed; try again in a moment' using errcode = 'P0001';
  end;
  perform set_config('lock_timeout', v_before, true);
end $$;
revoke all on function owner_lock(boolean) from public, anon, authenticated, service_role;

create function maintenance_window_check() returns void
language plpgsql security definer set search_path = public as $$
declare w record; a god_acts;
begin
  select started_at into w from maintenance_windows where ended_at is null;
  if found then
    select * into a from god_acts where id = try_uuid(nullif(current_setting('cyberos.god_act', true), ''));
    if found and god_set_aside('core:maintenance', a.subject_kind, a.subject_id) then return; end if;
    raise exception 'ERR_MAINTENANCE: [core:maintenance] A write is refused while a maintenance window is open: a restore may be in progress, and a write made during the window can be lost or overwritten by it. Recovery in progress since %. The system is read-only until the organization owner ends it.',
      to_char(w.started_at at time zone 'UTC', 'YYYY-MM-DD HH24:MI "UTC"') using errcode = 'P0001';
  end if;
end $$;
revoke all on function maintenance_window_check() from public, anon, authenticated, service_role;

create function maintenance_window_guard() returns void
language plpgsql security definer set search_path = public as $$
begin
  -- ROW SHARE until the caller's transaction ends: set_maintenance's EXCLUSIVE lock waits for this write to finish.
  lock table maintenance_windows in row share mode;
  perform maintenance_window_check();
end $$;
revoke all on function maintenance_window_guard() from public, anon, authenticated, service_role;

drop function maintenance_guard();
create function maintenance_guard(p_owner_change boolean default false) returns void
language plpgsql security definer set search_path = public as $$
begin
  lock table maintenance_windows in row share mode;   -- the first lock of each write (ADR-015 point 2)
  perform owner_lock(p_owner_change);
  perform maintenance_window_guard();
end $$;
revoke all on function maintenance_guard(boolean) from public, anon, authenticated, service_role;
grant execute on function maintenance_guard(boolean) to service_role;

create function god_changes_owner(p_operation text) returns boolean
language sql immutable set search_path = public as $$
  -- god_change and god_delete for each subject kind: a delete of a users row can remove the owner row as a dependent
  select coalesce(p_operation in ('hand_over_org_admin', 'god_change', 'god_delete'), false)
$$;
revoke all on function god_changes_owner(text) from public, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.god_not_a_rule_codes()
 RETURNS TABLE(code text, sentence text)
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  values
    ('core:record_missing', 'The record named does not exist.'),
    ('core:input_shape', 'An input is not of the shape the operation takes.'),
    ('core:invariant', 'This would break an internal invariant of the records, which no act changes.'),
    ('sdd:record_missing', 'The record named does not exist.'),
    ('sdd:input_shape', 'An input is not of the shape the operation takes.'),
    ('sdd:invariant', 'This would break an internal invariant of the records, which no act changes.'),
    -- T-GOD02-04c: the facts and configurations the status-form refusals answer (DEC-403)
    ('core:owner_email_not_configured', 'No first owner''s address is configured.'),
    ('core:owner_email_misconfigured', 'The configured first owner''s address differs from the stored one.'),
    ('core:user_row_missing', 'The account has no user record yet.'),
    ('core:never_owned', 'This installation has never had an organization owner.'),
    ('core:recovery_lapsed', 'The pending owner recovery lapsed.'),
    ('core:handover_unknown', 'The sign-in handover code is unknown.'),
    ('sdd:key_unavailable', 'No usable provider key is saved for this profile.'),
    ('core:key_unavailable', 'The operator has not configured key encryption in this installation.'),
    -- T-GOD02-08 (audit M-4): the answerable person exists and is a person
    ('core:answerable_not_person', 'The answerable person named is not a person of this installation.'),
    -- security review of the T-GOD02-08 fix round: a run of another project is a fact, as a missing run is; no act sets it aside
    ('sdd:run_not_of_project', 'The run named is not a run manifest of this project.'),
     -- T-AGT01-02 (REQ-INB-02): only an agent account asks for a dangerous merge; a fact, so no act sets it aside
     ('core:merge_request_not_agent', 'Only an agent account asks for a dangerous merge, for the pull request of its runner.'),
    -- T-OWNER01-03: a wait that ended, so no act sets it aside
    ('core:owner_lock_busy', 'All other writes must stop while this runs, and they did not stop in time.')
$function$;
-- no EXECUTE beyond the owner: FUNCTION public.god_not_a_rule_codes()

CREATE OR REPLACE FUNCTION public.cancel_owner_recovery(p_actor uuid, p_decision_id uuid, p_request_id uuid, p_channel text DEFAULT 'session'::text)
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
  perform maintenance_guard(true);
  lock table installation_settings in exclusive mode;
  v_resp := replay(p_request_id, 'cancel_owner_recovery', p_actor); if v_resp is not null then return v_resp; end if;
  -- 0176, 0177 (DEC-429; ADR-016 point 2): the cancel's own code, which no GOD act sets aside: anyone but S, and an S who got the
  -- role by a GOD act
  if not is_org_admin(p_actor) or owner_role_by_god_act() then
    raise exception 'ERR_FORBIDDEN: [god:recovery_cancel_not_owner] Only the organization owner who did not get the role by a GOD act cancels a pending owner recovery, also not by a GOD act.' using errcode = 'P0001';
  end if;
  select email, decision_id into v_email, v_pending from owner_recovery_pending();
  if v_email is null then
    return jsonb_build_object('status', 'refused', 'reason',
      case when exists (select 1 from installation_settings where owner_recovery_email is not null) then 'core:recovery_lapsed' else 'core:record_missing' end);
  end if;
  -- the one the screen showed, or none: a cancel never ends an owner recovery its sender has not seen
  -- no GOD act runs the cancel, so it asks no god_set_aside (DEC-429; 0177)
  if v_pending is distinct from p_decision_id then
    return jsonb_build_object('status', 'refused', 'reason', 'core:recovery_replaced');
  end if;
  insert into installation_decisions (method, actor_id, email, request_id) values ('owner-recovery-cancelled', p_actor, v_email, p_request_id)
    returning id, decided_at into v_id, v_at;
  update installation_settings set owner_recovery_email = null, owner_recovery_started_at = null, owner_recovery_decision_id = null, updated_at = now() where id = 1;
  return log_and_return(p_request_id, 'cancel_owner_recovery', p_actor, jsonb_build_object('status', 'cancelled',
    'method', 'owner-recovery-cancelled', 'decision_id', v_id, 'decided_at', v_at));
end $function$;
GRANT EXECUTE ON FUNCTION public.cancel_owner_recovery(p_actor uuid, p_decision_id uuid, p_request_id uuid, p_channel text) TO service_role;

CREATE OR REPLACE FUNCTION public.first_owner(p_actor uuid, p_request_id uuid, p_configured_email text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_email text; v_reason text; v_id uuid; v_at timestamptz;
        v_conf text := nullif(lower(btrim(coalesce(p_configured_email, ''))), '');
begin
  -- the checks with no lock (revision v0.38): almost each sign-in finds that an owner was made, and then it waits for no write
  perform maintenance_window_check();
  v_resp := replay(p_request_id, 'first_owner', p_actor); if v_resp is not null then return v_resp; end if;
  if exists (select 1 from org_admins) or exists (select 1 from installation_decisions where method = 'first-owner') then
    return jsonb_build_object('status', 'refused', 'reason', 'god:not_owner', 'cause', 'closed');
  end if;
  perform maintenance_guard(true);
  lock table installation_settings in exclusive mode;   -- one first sign-in at a time: the next one reads the state that this one committed
  v_resp := replay(p_request_id, 'first_owner', p_actor); if v_resp is not null then return v_resp; end if;
  if exists (select 1 from org_admins) or exists (select 1 from installation_decisions where method = 'first-owner') then
    return jsonb_build_object('status', 'refused', 'reason', 'god:not_owner', 'cause', 'closed');   -- any S ever, not only a current one (review low 4)
  end if;
  select first_owner_email into v_email from installation_settings where id = 1;
  if v_email is not null and v_conf is not null and v_email <> v_conf then
    return jsonb_build_object('status', 'refused', 'reason', 'core:owner_email_misconfigured');   -- the settings table and the configuration disagree
  end if;
  v_email := coalesce(v_email, v_conf);
  if v_email is null then return jsonb_build_object('status', 'refused', 'reason', 'core:owner_email_not_configured'); end if;
  v_reason := owner_identity_refusal(p_actor, v_email);   -- 0110: the shared identity checks
  if v_reason is not null then return jsonb_build_object('status', 'refused', 'reason', 'god:not_owner', 'cause', v_reason); end if;
  if not exists (select 1 from users where id = p_actor) then return jsonb_build_object('status', 'refused', 'reason', 'core:user_row_missing'); end if;

  update users set admitted_at = coalesce(admitted_at, now()), admitted_by = coalesce(admitted_by, p_actor) where id = p_actor;
  insert into org_admins (user_id, created_by) values (p_actor, p_actor);
  insert into installation_decisions (method, actor_id, email, request_id) values ('first-owner', p_actor, v_email, p_request_id)
    returning id, decided_at into v_id, v_at;
  return log_and_return(p_request_id, 'first_owner', p_actor, jsonb_build_object('status', 'admitted', 'user_id', p_actor,
    'decision_id', v_id, 'method', 'first-owner', 'decided_at', v_at));
end $function$;
GRANT EXECUTE ON FUNCTION public.first_owner(p_actor uuid, p_request_id uuid, p_configured_email text) TO service_role;

CREATE OR REPLACE FUNCTION public.hand_over_org_admin(p_to uuid, p_actor uuid, p_request_id uuid, p_channel text DEFAULT 'session'::text)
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
  perform maintenance_guard(true);
  lock table installation_settings in exclusive mode;
  -- the two locks come before any state is read: of two handovers by the same S at once, the second waits here, then finds it is
  -- no longer S and is refused
  -- the GOD record's lock next, before the rows locked below: end_admission takes it before the same rows (0147)
  perform pg_advisory_xact_lock(hashtextextended('god:record', 0));
  v_resp := replay(p_request_id, 'hand_over_org_admin', p_actor); if v_resp is not null then return v_resp; end if;
  -- who is S: a GOD act that names god:not_owner on the person named sets these aside (0177, revision v0.29; DEC-427, DEC-507)
  if not is_org_admin(p_actor) and not god_set_aside('god:not_owner', 'users', p_to) then
    raise exception 'ERR_FORBIDDEN: [god:not_owner] Only the organization owner hands over the organization owner''s role.' using errcode = 'P0001';
  end if;
  if p_to = p_actor and not god_set_aside('god:not_owner', 'users', p_to) then
    return jsonb_build_object('status', 'refused', 'reason', 'god:not_owner', 'cause', 'self');
  end if;
  perform 1 from org_admins where effective_to is null for update;           -- end_admission's first row lock: waits for an end in flight (0135)
  if not is_admitted(p_to) and not god_set_aside('god:not_owner', 'users', p_to) then
    return jsonb_build_object('status', 'refused', 'reason', 'god:not_owner', 'cause', 'not-admitted');
  end if;
  perform set_config('cyberos.core_write', 'hand_over_org_admin', true);   -- a declared core writer (0144, ADR-014 point 4), for move_org_admin's writes (0215)
  v_resp := move_org_admin(p_to, 'handover', p_actor, p_request_id);
  perform set_config('cyberos.core_write', '', true);   -- 0215: the mark ends with the writes it is for (DB2-12)
  if v_resp->>'status' <> 'moved' then return v_resp; end if;
  return log_and_return(p_request_id, 'hand_over_org_admin', p_actor, v_resp);
end $function$;
GRANT EXECUTE ON FUNCTION public.hand_over_org_admin(p_to uuid, p_actor uuid, p_request_id uuid, p_channel text) TO service_role;

CREATE OR REPLACE FUNCTION public.move_org_admin(p_to uuid, p_method text, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_email text; v_reason text; v_from uuid; v_id uuid; v_at timestamptz; v_row uuid; v_op text := replace(p_method, '-', '_');
        v_same boolean := false; h god_holders; v_act uuid := nullif(current_setting('cyberos.god_act', true), '')::uuid; v_keep boolean;
        v_from_as_s boolean := false; v_regranted boolean := false;
begin
  perform maintenance_guard(true);
  lock table installation_settings in exclusive mode;   -- the owner lock; the caller already holds it when it checked its actor
  perform pg_advisory_xact_lock(hashtextextended('god:record', 0));   -- after the owner lock, before any row lock or write
  select lower(btrim(coalesce(email, ''))) into v_email from auth.users where id = p_to;
  v_reason := owner_identity_refusal(p_to, v_email);
  if v_reason is not null and (p_method <> 'handover' or not god_set_aside('god:not_owner', 'users', p_to)) then
    return jsonb_build_object('status', 'refused', 'reason', 'god:not_owner', 'cause', v_reason);
  end if;
  if is_org_admin(p_to) then
    -- the recovered sign-in of the current S: S keeps the role, and the recovery completes (0177)
    if p_method = 'owner-recovery-sign-in' then v_same := true;
    elsif p_method <> 'handover' or not god_set_aside('god:not_owner', 'users', p_to) then
      return jsonb_build_object('status', 'refused', 'reason', 'god:not_owner', 'cause', 'already-owner');
    end if;
  end if;
  -- a handover keeps a pending owner recovery when it is a GOD act, or when handover_keeps_owner_recovery() holds (ADR-016
  -- point 2; REQ-DIST-15; revision v0.30, R18). Else it ends the recovery (AC-65). Read before the move, of the outgoing S.
  v_keep := p_method = 'handover' and (v_act is not null or handover_keeps_owner_recovery());
  if v_same then
    v_from := p_to;
    -- the recovery names the current S: S holds GOD as S from the recovery (REQ-DIST-15), also when a GOD act revoked that holding.
    -- The revocation's time stays as written, so S's row ends and a new one starts (0186, the review of fc59262e5, H-3)
    if exists (select 1 from org_admins where user_id = p_to and effective_to is null and not god_owner_row_holds(effective_to, god_revoked_at)) then
      update org_admins set effective_to = now() where effective_to is null;
      insert into org_admins (user_id, created_by) values (p_to, p_actor);
      v_regranted := true;
    end if;
  else
    -- the outgoing S's row, read before it ends: S held GOD as S on it when god_owner_row_holds says so (0197, the review of
    -- d3dad9ea0, L-4)
    select user_id, god_owner_row_holds(effective_to, god_revoked_at) into v_from, v_from_as_s from org_admins where effective_to is null for update;
    update org_admins set effective_to = now() where effective_to is null;
    insert into org_admins (user_id, created_by) values (p_to, p_actor);
  end if;
  -- the decision names the new S's sign-in address; an identity made S by a GOD act has none, so its users email stands
  insert into installation_decisions (method, actor_id, email, request_id, god_act_id)
    values (p_method, p_actor, coalesce(nullif(v_email, ''), (select lower(btrim(u.email)) from users u where u.id = p_to)), p_request_id,
            case when p_method = 'handover' then v_act end)
    returning id, decided_at into v_id, v_at;
  if not v_keep then
    update installation_settings set owner_recovery_email = null, owner_recovery_started_at = null, owner_recovery_decision_id = null, updated_at = now()
      where id = 1 and owner_recovery_email is not null;
  end if;
  if p_method = 'owner-recovery-sign-in' then
    -- the owner recovery ends every GOD holding other than the new S's, each with a revocation entry naming the recovery by its
    -- operation (REQ-DIST-15, AC-65; ADR-016 point 2; revision v0.29, DEC-427, DEC-429)
    for h in update god_holders set effective_to = now(), revoked_by = p_to where effective_to is null and user_id <> p_to returning * loop
      perform god_holding_entry('revocation', v_op, h.user_id, h.granted_by, god_entry_approver(p_actor), 'god_holders', h.id);
    end loop;
    -- the outgoing S's holding as S ends too, with its revocation entry naming the recovery (REQ-GOD-01, REQ-DIST-15; 0186, the
    -- review of fc59262e5, H-4). A holding as S that a GOD act revoked before has its entry already.
    if v_from is not null and v_from <> p_to and v_from_as_s then
      perform god_holding_entry('revocation', v_op, v_from, null, god_entry_approver(p_actor), 'installation_decisions', v_id);
    end if;
  elsif v_from is not null and v_from <> p_to and v_from_as_s
        and not exists (select 1 from god_holders where user_id = v_from and effective_to is null) then
    -- the outgoing owner's holding on a handover (REQ-DIST-14): they keep GOD as a holder, a row of their own when they held it only
    -- as S; a row they already had stays. REQ-GOD-01 names the outgoing owner as the granter. A handover by a GOD act names them
    -- too, because the text names no other granter (REQ-GOD-01; revision v0.30, R23). The entry's approver is the act's approver
    -- inside a GOD act, else the actor (god_entry_approver; REQ-GOD-06; revision v0.30, R24).
    insert into god_holders (user_id, granted_by) values (v_from, v_from) returning id into v_row;
    perform god_holding_entry('grant', v_op, v_from, v_from, god_entry_approver(p_actor), 'god_holders', v_row);
  end if;
  -- the new S holds GOD as S, without a grant (D-065, proposal 1); the current S already does
  if not v_same or v_regranted then perform god_holding_entry('grant', v_op, p_to, null, god_entry_approver(p_actor), 'installation_decisions', v_id); end if;
  return jsonb_build_object('status', 'moved', 'method', p_method, 'from_user_id', v_from, 'to_user_id', p_to,
    'decision_id', v_id, 'decided_at', v_at);
end $function$;
-- no EXECUTE beyond the owner: FUNCTION public.move_org_admin(p_to uuid, p_method text, p_actor uuid, p_request_id uuid)

CREATE OR REPLACE FUNCTION public.recover_owner(p_actor uuid, p_request_id uuid, p_display_name text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_email text; v_written text; v_moved uuid; v_own text;
        v_nothing constant jsonb := jsonb_build_object('status', 'nothing');
begin
  -- the checks with no lock (revision v0.38): almost no sign-in has an owner recovery that names it, and then it waits for no write
  perform maintenance_window_check();
  v_resp := replay(p_request_id, 'recover_owner', p_actor); if v_resp is not null then return v_resp; end if;
  select email into v_email from owner_recovery_pending();
  if v_email is null or owner_identity_refusal(p_actor, v_email) is not null then return v_nothing; end if;
  perform maintenance_guard(true);
  lock table installation_settings in exclusive mode;   -- the owner lock: a handover at the same time waits, or this waits for it
  -- the GOD record's lock and the owner row before a users row below, in the order of ADR-015 point 2 (T-OWNER01-03)
  perform pg_advisory_xact_lock(hashtextextended('god:record', 0));
  perform 1 from org_admins where effective_to is null for update;
  v_resp := replay(p_request_id, 'recover_owner', p_actor); if v_resp is not null then return v_resp; end if;
  select email into v_email from owner_recovery_pending();
  -- one answer for every sign-in the pending owner recovery does not name: none pending, lapsed, another email, the identity
  -- checks failing
  if v_email is null or owner_identity_refusal(p_actor, v_email) is not null then
    return v_nothing;
  end if;
  if not exists (select 1 from users where id = p_actor) then
    -- the person has no users row: the sign-in callback's insert failed on users_email_key (revision v0.30, R22). The address as
    -- the callback writes it, the sign-in address as the provider gives it; the row that holds it as written blocks the insert
    select au.email into v_written from auth.users au where au.id = p_actor;
    select u.id into v_moved from users u where u.email = v_written for update;
    if v_moved is null then return v_nothing; end if;   -- no row blocks it: the insert failed for another reason, or none was made
    -- a row whose own sign-in address is the named address keeps it, and the recovery changes nothing
    v_own := god_sign_in_address(v_moved);
    if v_own is not distinct from v_email then return v_nothing; end if;
    -- the row's own sign-in address when it is free, else the fixed address that no mail reaches
    update users set email = case when v_own is not null and not exists (select 1 from users x where lower(btrim(x.email)) = v_own)
                                  then v_own else 'moved-' || v_moved || '@invalid' end
     where id = v_moved;
    insert into users (id, email, display_name) values (p_actor, v_written, p_display_name);
    -- the decision that names the moved row, after the person's row (actor_id and subject_user name users rows); its request id
    -- comes from the call's, so a replay gives the same one
    insert into installation_decisions (method, actor_id, subject_user, email, request_id)
      values ('owner-recovery-address-moved', p_actor, v_moved, v_email, md5(p_request_id::text || v_moved::text)::uuid);
    v_resp := move_org_admin(p_actor, 'owner-recovery-sign-in', p_actor, p_request_id);
    -- the identity checks above are the move's only refusal of a recovered sign-in, so it moves; else the whole act rolls back
    if v_resp->>'status' <> 'moved' then
      raise exception 'ERR_CONFLICT: [core:invariant] This would break an internal invariant of the records, which no act changes: the owner recovery moved an address but not the role' using errcode = 'P0001';
    end if;
  else
    v_resp := move_org_admin(p_actor, 'owner-recovery-sign-in', p_actor, p_request_id);
    if v_resp->>'status' <> 'moved' then return v_nothing; end if;
  end if;
  -- the verified address becomes the email, unless another users row holds it (users_email_key): the recovery then completes and
  -- the email stays, so no row written by a GOD act stops the owner recovery
  update users set admitted_at = coalesce(admitted_at, now()), admitted_by = case when admitted_at is null then p_actor else admitted_by end,
                   email = case when exists (select 1 from users o where o.id <> p_actor and o.email = v_email) then email else v_email end
   where id = p_actor;
  return log_and_return(p_request_id, 'recover_owner', p_actor, v_resp);
end $function$;
GRANT EXECUTE ON FUNCTION public.recover_owner(p_actor uuid, p_request_id uuid, p_display_name text) TO service_role;

CREATE OR REPLACE FUNCTION public.set_first_owner_email(p_email text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_email text := lower(btrim(coalesce(p_email, ''))); v_prev text;
begin
  perform maintenance_guard(true);
  lock table installation_settings in exclusive mode;   -- the same lock as first_owner: no change while a first sign-in decides
  if length(v_email) > 320 or v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: first owner email must be one address (name@domain)' using errcode = 'P0001';
  end if;
  select first_owner_email into v_prev from installation_settings where id = 1;
  if v_prev is not distinct from v_email then
    return jsonb_build_object('status', 'unchanged', 'first_owner_email', v_email);
  end if;
  -- closed for good once any S has ever existed (also one from before this migration, with no decision row: review low 4); who is
  -- S (DEC-370 B3, DEC-395): god:not_owner, which a GOD act that names it on the installation sets aside (0177)
  if (exists (select 1 from org_admins) or exists (select 1 from installation_decisions where method = 'first-owner'))
     and not god_set_aside('god:not_owner', 'installation', god_installation_id()) then
    raise exception 'ERR_FORBIDDEN: [god:not_owner] The first-owner step is closed once an organization owner exists or has existed.' using errcode = 'P0001';
  end if;
  insert into installation_settings (id, first_owner_email, updated_at) values (1, v_email, now())
    on conflict (id) do update set first_owner_email = excluded.first_owner_email, updated_at = excluded.updated_at;
  return jsonb_build_object('status', 'set', 'first_owner_email', v_email);
end $function$;
GRANT EXECUTE ON FUNCTION public.set_first_owner_email(p_email text) TO service_role;

CREATE OR REPLACE FUNCTION public.start_owner_recovery(p_email text, p_operator text, p_reason text, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_email text := lower(btrim(coalesce(p_email, ''))); v_op text := btrim(coalesce(p_operator, '')); v_reason text := btrim(coalesce(p_reason, ''));
        v_replaced boolean; v_id uuid; v_at timestamptz;
begin
  perform maintenance_guard(true);
  lock table installation_settings in exclusive mode;   -- the owner lock, before any state is read
  if length(v_email) > 320 or v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    return jsonb_build_object('status', 'refused', 'reason', 'core:input_shape', 'cause', 'malformed-email');
  end if;
  if v_op = '' or length(v_op) > 200 then return jsonb_build_object('status', 'refused', 'reason', 'core:input_shape', 'cause', 'malformed-operator'); end if;
  if v_reason = '' or length(v_reason) > 1000 then return jsonb_build_object('status', 'refused', 'reason', 'core:input_shape', 'cause', 'malformed-reason'); end if;
  if not exists (select 1 from org_admins) and not exists (select 1 from installation_decisions where method = 'first-owner') then
    return jsonb_build_object('status', 'refused', 'reason', 'core:never_owned');
  end if;
  -- the current owner's address, while that owner is admitted and their email is their sign-in address (with no auth account, the
  -- users email stands)
  if exists (select 1 from org_admins a join users u on u.id = a.user_id left join auth.users au on au.id = a.user_id
             where a.effective_to is null and u.admitted_at is not null
               and lower(btrim(u.email)) = coalesce(lower(btrim(au.email)), lower(btrim(u.email)))
               and v_email = lower(btrim(u.email))) then
    return jsonb_build_object('status', 'refused', 'reason', 'god:not_owner', 'cause', 'current-owner');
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
end $function$;
GRANT EXECUTE ON FUNCTION public.start_owner_recovery(p_email text, p_operator text, p_reason text, p_request_id uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.export_snapshot()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
 SET "TimeZone" TO 'UTC'
 SET "DateStyle" TO 'ISO, YMD'
 SET "IntervalStyle" TO 'postgres'
 SET extra_float_digits TO '1'
 SET bytea_output TO 'hex'
AS $function$
declare
  t record; s record;
  v_tables jsonb[] := '{}'; v_seqs jsonb[] := '{}';
  v_cols jsonb; v_vals text; v_key jsonb; v_order text; v_filter text; v_rows jsonb; v_total bigint; v_kept bigint;
  v_last text; v_called boolean;
begin
  perform maintenance_window_guard();   -- it writes nothing, so it takes no owner lock
  for t in
    select c.oid, c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relispartition
       and c.relname <> all(export_excluded_tables())   -- no copy holds a provider key (0118, REQ-KEY-08)
     order by c.relname collate "C"
  loop
    select jsonb_agg(jsonb_build_object('name', a.attname, 'type', format_type(a.atttypid, a.atttypmod)) order by a.attnum),
           string_agg(format('%I::text', a.attname), ', ' order by a.attnum)
      into v_cols, v_vals
      from pg_attribute a
     where a.attrelid = t.oid and a.attnum > 0 and not a.attisdropped and a.attgenerated = '';
    select jsonb_agg(a.attname order by k.ord),
           string_agg(format('%I', a.attname) || case when a.attcollation <> 0 then ' collate "C"' else '' end, ', ' order by k.ord)
      into v_key, v_order
      from pg_index i
      cross join lateral unnest(i.indkey) with ordinality as k(attnum, ord)
      join pg_attribute a on a.attrelid = i.indrelid and a.attnum = k.attnum
     where i.indrelid = t.oid and i.indisprimary;
    if v_order is null then v_order := 'x::text collate "C"'; end if;   -- no primary key: the whole row's text form
    v_filter := case t.relname
      when 'pairing_codes' then 'not (x.used_at is null and x.expires_at > now())'
      when 'request_log' then 'not (x.operation = ''create_pairing_code'' and exists (select 1 from public.pairing_codes p '
                              'where p.code_sha256 = encode(sha256(convert_to(x.response->>''code'', ''UTF8'')), ''hex'') '
                              'and p.used_at is null and p.expires_at > now()))'
      else 'true' end;
    execute format('select count(*), count(*) filter (where %s), '
                   'coalesce(jsonb_agg(to_jsonb(array[%s]::text[]) order by %s) filter (where %s), ''[]''::jsonb) from public.%I as x',
                   v_filter, coalesce(v_vals, ''), coalesce(v_order, '1'), v_filter, t.relname)
      into v_total, v_kept, v_rows;
    v_tables := v_tables || jsonb_build_object('name', t.relname, 'columns', coalesce(v_cols, '[]'::jsonb), 'key', v_key,
                                               'rows', v_rows, 'omitted', v_total - v_kept);
  end loop;
  for s in
    select c.relname as seq, tc.relname as tbl, a.attname as col
      from pg_class c join pg_namespace n on n.oid = c.relnamespace
      join pg_depend d on d.objid = c.oid and d.classid = 'pg_class'::regclass and d.refclassid = 'pg_class'::regclass and d.deptype in ('a', 'i')
      join pg_class tc on tc.oid = d.refobjid
      join pg_attribute a on a.attrelid = tc.oid and a.attnum = d.refobjsubid
     where n.nspname = 'public' and c.relkind = 'S' and tc.relname <> all(export_excluded_tables())
     order by c.relname collate "C"
  loop
    execute format('select last_value::text, is_called from public.%I', s.seq) into v_last, v_called;
    v_seqs := v_seqs || jsonb_build_object('name', s.seq, 'table', s.tbl, 'column', s.col, 'last_value', v_last, 'is_called', v_called);
  end loop;
  return jsonb_build_object('snapshot_at', now()::text, 'server_version', current_setting('server_version_num'),
                            'tables', to_jsonb(v_tables), 'sequences', to_jsonb(v_seqs));
end $function$;
GRANT EXECUTE ON FUNCTION public.export_snapshot() TO service_role;

CREATE OR REPLACE FUNCTION public.cancel_god_act(p_act uuid, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; a god_acts;
begin
  perform owner_lock();   -- before each other lock and each owner check; no maintenance check here, on purpose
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
GRANT EXECUTE ON FUNCTION public.cancel_god_act(p_act uuid, p_actor uuid, p_request_id uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.create_direction_token(p_identity uuid, p_session_id text, p_expires_at timestamp with time zone, p_token_sha256 text, p_actor uuid, p_request_id uuid, p_god_act uuid DEFAULT NULL::uuid, p_channel text DEFAULT 'session'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; s service_identities; v_id uuid;
begin
  -- the two locks before each other lock and each owner check, in the order that use_god_act takes them (revision v0.38); no
  -- maintenance check here, on purpose
  lock table maintenance_windows in row share mode;
  perform owner_lock();
  if p_god_act is not null and (p_channel is distinct from 'session' or p_expires_at > direction_token_expiry(now(), 'infinity'::timestamptz)) then
    -- a channel that is not a browser session (REQ-CH-06) and an expiry past 90 days: only a used GOD act named by the call sets
    -- either code aside, once (revision v0.30, R7; spec REQ-GOD-11). The act's holder is the caller, it names the code, and its
    -- subject is the token's person, with the digest of the token's person, the operation and the expiry. A replay of the same
    -- request answers as before and uses nothing.
    v_resp := replay(p_request_id, 'create_direction_token', p_actor); if v_resp is not null then return v_resp; end if;
    perform use_god_act(p_god_act, 'create_direction_token', 'users', p_actor::text, p_actor);
    if (select a.subject_sha256 from god_acts a where a.id = p_god_act)
       is distinct from god_direction_token_subject_sha256(p_actor, p_expires_at::text) then
      raise exception 'ERR_FORBIDDEN: [god:act_not_usable] This GOD act cannot be used here: it is not applied, already used, too old, of another holder or subject, or its holder is no longer a current GOD holder. Detail: the act names another expiry' using errcode = 'P0001';
    end if;
  end if;
  if p_channel is distinct from 'session' and not god_set_aside('channel:approval_needs_session', 'users', p_actor) then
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
  if p_expires_at > direction_token_expiry(now(), 'infinity'::timestamptz)
     and not god_set_aside('god:direction_expiry_too_far', 'users', p_actor) then
    raise exception 'ERR_UNPROCESSABLE: [god:direction_expiry_too_far] A direction token lasts at most 90 days from when it is made.' using errcode = 'P0001';
  end if;
  perform set_config('cyberos.god_used_act', '', true);   -- the set-aside counts once (revision v0.30, R7)
  if p_token_sha256 is null or p_token_sha256 !~ '^[0-9a-f]{64}$' then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the token fingerprint must be 64 lowercase hexadecimal characters' using errcode = 'P0001';
  end if;
  insert into god_direction_tokens (token_sha256, identity, person, session_id, expires_at, request_id)
    values (p_token_sha256, p_identity, p_actor, p_session_id, p_expires_at, p_request_id) returning id into v_id;
  v_resp := jsonb_build_object('status', 'created', 'token_id', v_id, 'identity_id', p_identity, 'session_id', p_session_id, 'expires_at', p_expires_at);
  perform god_log_and_return(p_request_id, 'create_direction_token', p_actor, v_resp);   -- the digest only in this call's answer
  return v_resp || jsonb_build_object('token_sha256', p_token_sha256);
end $function$;
GRANT EXECUTE ON FUNCTION public.create_direction_token(p_identity uuid, p_session_id text, p_expires_at timestamp with time zone, p_token_sha256 text, p_actor uuid, p_request_id uuid, p_god_act uuid, p_channel text) TO service_role;

CREATE OR REPLACE FUNCTION public.revoke_direction_token(p_token uuid, p_actor uuid, p_request_id uuid, p_channel text DEFAULT 'session'::text)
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
  perform owner_lock();   -- before each other lock and each owner check; no maintenance check here, on purpose
  v_resp := replay(p_request_id, 'revoke_direction_token', p_actor); if v_resp is not null then return v_resp; end if;
  perform pg_advisory_xact_lock(hashtextextended('god:record', 0));   -- the GOD record's lock: serializes with an approval
  select * into t from god_direction_tokens where id = p_token for update;
  if not found then raise exception 'ERR_NOT_FOUND: [core:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  -- anyone else is answered as for a token that does not exist, so the answer does not disclose it; the code is in the message only
  if (p_actor is null or not is_admitted(p_actor) or (p_actor is distinct from t.person and not is_org_admin(p_actor)))
     and not god_set_aside('god:not_token_revoker', 'god_direction_tokens', p_token) then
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

CREATE OR REPLACE FUNCTION public.revoke_paired_credential(p_credential uuid, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_person uuid; c paired_credentials;
begin
  -- no maintenance_guard: a revocation also works during a maintenance window (DEC-452)
  perform owner_lock();   -- before each other lock and each owner check
  v_resp := replay(p_request_id, 'revoke_paired_credential', p_actor); if v_resp is not null then return v_resp; end if;
  -- a fact: no such credential (REQ-GOD-05, DEC-385)
  select x.user_id into v_person from paired_credentials x where x.id = p_credential;
  if not found then raise exception 'ERR_NOT_FOUND: [core:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  -- the users row first, before the admission check and the credential: the order of end_admission (security review of 08ac048bb)
  perform 1 from users u where u.id = v_person for key share;
  -- a rule: only an admitted person revokes a credential
  if (p_actor is null or not is_admitted(p_actor)) and not god_set_aside('core:not_admitted', 'paired_credentials', p_credential) then
    raise exception 'ERR_FORBIDDEN: [core:not_admitted] Only an admitted person does this.' using errcode = 'P0001';
  end if;
  -- a rule: a person who is not a party is told only that no such credential exists (DEC-160)
  if v_person <> p_actor and not is_org_admin(p_actor) and not god_set_aside('channel:not_credential_party', 'paired_credentials', p_credential) then
    raise exception 'ERR_NOT_FOUND: [channel:not_credential_party] This is refused because only the credential''s person and the organization owner see it.' using errcode = 'P0002';
  end if;
  select * into c from paired_credentials where id = p_credential for update;
  -- a fact again: a delete between the read without a lock and this lock leaves no row (review L1 of 69655c9ca)
  if not found then raise exception 'ERR_NOT_FOUND: [core:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  if c.revoked_at is not null then
    v_resp := jsonb_build_object('status', 'unchanged', 'credential_id', c.id, 'state', 'revoked', 'revoked_at', c.revoked_at);
  else
    update paired_credentials set revoked_at = now(), revoked_by = p_actor where id = c.id;
    v_resp := jsonb_build_object('status', 'revoked', 'credential_id', c.id, 'state', 'revoked', 'revoked_at', now());
  end if;
  return god_log_and_return(p_request_id, 'revoke_paired_credential', p_actor, v_resp);   -- the helper makes no maintenance check
end $function$;
GRANT EXECUTE ON FUNCTION public.revoke_paired_credential(p_credential uuid, p_actor uuid, p_request_id uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.set_maintenance(p_active boolean, p_reason text, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; w maintenance_windows; v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  -- the check with no lock (revision v0.38): a caller who is not the owner is refused at once and stops no write
  if not is_org_admin(p_actor) then if not god_set_aside('core:not_owner', 'installation', god_installation_id()) then raise exception 'ERR_FORBIDDEN: [core:not_owner] only the organization owner starts or ends recovery (DEC-126)' using errcode = 'P0001'; end if; end if;
  -- the two locks before the owner check that lets the call write (T-OWNER01-03): the maintenance window's, then the owner's
  lock table maintenance_windows in exclusive mode;
  perform owner_lock();
  if not is_org_admin(p_actor) then if not god_set_aside('core:not_owner', 'installation', god_installation_id()) then raise exception 'ERR_FORBIDDEN: [core:not_owner] only the organization owner starts or ends recovery (DEC-126)' using errcode = 'P0001'; end if; end if;
  v_resp := replay(p_request_id, 'set_maintenance', p_actor); if v_resp is not null then return v_resp; end if;
  if p_active is null then raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: active must be true or false' using errcode = 'P0001'; end if;
  if p_active and v_reason is null then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: a reason is required; it is shown to every user' using errcode = 'P0001';
  end if;
  select * into w from maintenance_windows where ended_at is null;
  if p_active then
    -- no window starts while an owner recovery is pending, so the recovered sign-in completes (0177). The window's lock serializes
    -- this with start_owner_recovery, whose maintenance_guard takes ROW SHARE of maintenance_windows before the owner lock
    if not found and exists (select 1 from owner_recovery_pending()) then
      raise exception 'ERR_CONFLICT: [god:recovery_cancel_not_owner] A maintenance window does not start while an owner recovery is pending, also not by a GOD act.' using errcode = 'P0001';
    end if;
    if found then
      v_resp := jsonb_build_object('status', 'unchanged', 'active', true, 'window_id', w.id, 'reason', w.reason, 'started_at', w.started_at);
    else
      insert into maintenance_windows (reason, started_by) values (v_reason, p_actor) returning * into w;
      v_resp := jsonb_build_object('status', 'set', 'active', true, 'window_id', w.id, 'reason', w.reason, 'started_at', w.started_at, 'started_by', w.started_by);
    end if;
  elsif not found then
    v_resp := jsonb_build_object('status', 'unchanged', 'active', false);
  else
    update maintenance_windows set ended_at = now(), ended_by = p_actor, end_reason = v_reason where id = w.id returning * into w;
    v_resp := jsonb_build_object('status', 'cleared', 'active', false, 'window_id', w.id, 'ended_at', w.ended_at, 'ended_by', w.ended_by);
  end if;
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'set_maintenance', p_actor, v_resp);
  return v_resp;
end $function$;
GRANT EXECUTE ON FUNCTION public.set_maintenance(p_active boolean, p_reason text, p_actor uuid, p_request_id uuid) TO service_role;

-- The one answer to "is this used act usable by this call now" (DEC-248 clause 2). It takes no lock and writes nothing. use_god_act
-- asks under its locks; approve_god_act asks also before its first lock (revision v0.38). It gives the act's rule codes.
create function god_act_usable_codes(p_act uuid, p_operation text, p_subject_kind text, p_subject_id text, p_actor uuid) returns text[]
language plpgsql security definer set search_path = public as $$
declare v_codes text[];
begin
  -- never inside another act function's work: a flag already set on entry is refused (review round 8, A-L4)
  if coalesce(current_setting('cyberos.god_act_fn', true), '') <> '' then
    raise exception 'ERR_FORBIDDEN: [god:act_not_usable] This GOD act cannot be used here: it is used inside another GOD act''s work.'
      using errcode = 'P0001';
  end if;
  select a.rule_codes into v_codes from god_acts a
   where a.id = p_act and god_act_use_state(a) = 'unused'   -- applied, not used, in its window, its holding current (audit M-1)
     -- each operation with its own subject kind (ADR-016 point 1a; review round 8, A-L5)
     and ((p_operation, p_subject_kind) in (('run_job', 'job_route'), ('queue_inference', 'conversations'), ('create_pairing_code', 'users'),
                                            -- the act path's used acts, named by the call (revision v0.30, R7)
                                            ('approve_god_act', 'god_acts'), ('create_direction_token', 'users'))
          -- a directed agent act's read, delivered at the identity's next request on it (revision v0.26.3, DEC-370)
          or (p_operation = 'god_read' and god_kind_named(p_subject_kind) and a.direction_token is not null and is_service_user(a.holder)))
     and a.operation = p_operation
     and a.holder = p_actor and a.subject_kind = p_subject_kind and a.subject_id = p_subject_id
     -- the rule-code condition: job:scheduler_only for run_job; a code that the call raises for the two used acts of the act path;
     -- none for queue_inference and create_pairing_code, whose codes are what the use sets aside
     and (p_operation <> 'run_job' or 'job:scheduler_only' = any(a.rule_codes))
     -- an act of the act path names a code that its call raises (revision v0.30, R7)
     and (p_operation <> 'approve_god_act' or 'channel:approval_needs_session' = any(a.rule_codes))
     and (p_operation <> 'create_direction_token' or a.rule_codes && array['channel:approval_needs_session', 'god:direction_expiry_too_far']);
  if v_codes is null then
    raise exception 'ERR_FORBIDDEN: [god:act_not_usable] This GOD act cannot be used here: it is not applied, already used, too old, of another holder or subject, or its holder is no longer a current GOD holder.'
      using errcode = 'P0001';
  end if;
  -- during an open window an act not naming core:maintenance is refused, writing nothing and leaving it unused (DEC-387)
  if not ('core:maintenance' = any(v_codes)) then perform maintenance_window_check(); end if;
  return v_codes;
end $$;
revoke all on function god_act_usable_codes(uuid, text, text, text, uuid) from public, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.use_god_act(p_act uuid, p_operation text, p_subject_kind text, p_subject_id text, p_actor uuid)
 RETURNS text[]
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_codes text[];
begin
  -- the maintenance window's lock and the owner lock before each other lock, also when no maintenance check follows (T-OWNER01-03)
  lock table maintenance_windows in row share mode;
  perform owner_lock();
  -- the GOD record's lock in its shared form, so a use and a grant, a revocation or an approval, which take it whole, follow one
  -- another (review round 8, A-L6)
  perform pg_advisory_xact_lock_shared(hashtextextended('god:record', 0));
  perform 1 from god_acts where id = p_act for update;   -- before the check, so that of two uses at once the second finds the act used
  v_codes := god_act_usable_codes(p_act, p_operation, p_subject_kind, p_subject_id, p_actor);
  perform set_config('cyberos.god_act_fn', 'use_god_act', true);   -- the act function of this transaction (N6, P3)
  update god_acts a set used_at = now(), used_txid = txid_current()
   where a.id = p_act and god_act_use_state(a) = 'unused' and a.operation = p_operation
     and a.holder = p_actor and a.subject_kind = p_subject_kind and a.subject_id = p_subject_id
  returning a.rule_codes into v_codes;
  perform set_config('cyberos.god_act_fn', '', true);
  if v_codes is null then
    raise exception 'ERR_FORBIDDEN: [god:act_not_usable] This GOD act cannot be used here: it is not applied, already used, too old, of another holder or subject, or its holder is no longer a current GOD holder.'
      using errcode = 'P0001';
  end if;
  -- a queuing act's or a directed read act's use names the act for the transaction, so god_read finds it (ADR-016 points 1a and 4;
  -- review round 8, A-L1; DEC-370)
  if p_operation in ('queue_inference', 'god_read') then perform set_config('cyberos.god_act', p_act::text, true); end if;
  -- a used act of the act path names the act for the transaction, so god_set_aside finds it; the calling function clears the
  -- setting after its guards (revision v0.30, R7)
  if p_operation in ('approve_god_act', 'create_direction_token') then perform set_config('cyberos.god_used_act', p_act::text, true); end if;
  return v_codes;
end $function$;
GRANT EXECUTE ON FUNCTION public.use_god_act(p_act uuid, p_operation text, p_subject_kind text, p_subject_id text, p_actor uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.pair_device(p_code text, p_device_name text, p_token_hash text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_code text := upper(regexp_replace(coalesce(p_code, ''), '[[:space:]-]', '', 'g')); v_user uuid; v_id uuid; v_fail integer; v_free timestamptz;
        v_minute timestamptz := date_trunc('minute', now()); v_act uuid; v_codes text[] := '{}'; v_found boolean;
        c_ceiling constant integer := 1000; c_window constant interval := interval '10 minutes';
        v_sha text := encode(sha256(convert_to(v_code, 'UTF8')), 'hex');   -- the row is found by the code's digest (0188, H-6)
begin
  -- the maintenance window's lock and the owner lock before each other lock, also when no maintenance check follows (T-OWNER01-03)
  lock table maintenance_windows in row share mode;
  perform owner_lock();
  select user_id, god_act_id into v_user, v_act from pairing_codes where code_sha256 = v_sha and used_at is null and expires_at > now();
  if v_act is not null then                                                     -- the act first: use_god_act takes the lock shared
    begin
      v_codes := use_god_act(v_act, 'create_pairing_code', 'users', v_user::text, (select a.holder from god_acts a where a.id = v_act));
    exception when others then
      if sqlerrm not like '%[god:act_not_usable]%' then raise; end if;
      v_codes := '{}';   -- an act no longer usable sets nothing aside: the redemption meets every rule
    end;
  end if;
  select user_id into v_user from pairing_codes where code_sha256 = v_sha and used_at is null and expires_at > now() for update;
  v_found := found;
  if not ('core:maintenance' = any(v_codes)) then perform maintenance_guard(); end if;
  if p_token_hash !~ '^[0-9a-f]{64}$' then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: token hash must be a sha256 hex digest' using errcode = 'P0001'; end if;
  if coalesce(length(btrim(p_device_name)), 0) = 0 or length(p_device_name) > 100 then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: device name' using errcode = 'P0001'; end if;
  if v_code !~ '^[0-9A-F]{20}$' then
    return jsonb_build_object('status', 'refused', 'reason', 'sdd:pairing_invalid');   -- not a code: not looked up as one, not counted
  end if;
  if v_found then                                                               -- a valid code always redeems (review4 M7)
    perform 1 from users where id = v_user for share;                          -- waits for an admission end in flight (0135)
    if is_service_user(v_user) and not ('connector:pair_person_only' = any(v_codes)) then   -- before the owner's admission (v0.26.2)
      raise exception 'ERR_FORBIDDEN: [connector:pair_person_only] Only a person pairs a workstation; an agent or service identity is its own connector.' using errcode = 'P0001';
    end if;
    if not is_admitted(v_user) and not ('core:not_admitted' = any(v_codes)) then
      raise exception 'ERR_FORBIDDEN: [core:not_admitted] Only an admitted person does this.' using errcode = 'P0001';
    end if;
    update pairing_codes set used_at = now() where code_sha256 = v_sha;
    insert into devices (user_id, name, token_hash) values (v_user, btrim(p_device_name), p_token_hash) returning id into v_id;
    return jsonb_build_object('status', 'paired', 'device_id', v_id, 'user_id', v_user);
  end if;
  delete from pairing_failures where at <= now() - c_window;                    -- the table never outgrows the window (failure path only, 0072)
  select coalesce(sum(n), 0) into v_fail from pairing_failures where at > now() - c_window;
  insert into pairing_failures (at, n) values (v_minute, 1)                     -- every wrong guess is counted; no code is expired
    on conflict (at) do update set n = pairing_failures.n + 1;                  -- one row a minute without a lock (0072)
  if v_fail >= c_ceiling then
    -- the ceiling clears when the oldest minute whose later failures are below it leaves the window
    select at into v_free from (
      select at, coalesce(sum(n) over (order by at desc rows between unbounded preceding and 1 preceding), 0) as later
        from pairing_failures where at > now() - c_window) b
     where later < c_ceiling order by at limit 1;
    return jsonb_build_object('status', 'refused', 'reason', 'sdd:pairing_locked',
      'retry_after_seconds', greatest(1, ceil(extract(epoch from (coalesce(v_free, v_minute) + c_window - now()))))::integer);
  end if;
  return jsonb_build_object('status', 'refused', 'reason', 'sdd:pairing_invalid');
end $function$;
GRANT EXECUTE ON FUNCTION public.pair_device(p_code text, p_device_name text, p_token_hash text) TO service_role;

CREATE OR REPLACE FUNCTION public.approve_god_act(p_act uuid, p_statement_sha256 text, p_actor uuid, p_request_id uuid, p_god_act uuid DEFAULT NULL::uuid, p_channel text DEFAULT 'session'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; a god_acts; op record; v_approver uuid; v_applied jsonb; v_sha text; v_input jsonb; v_state text; v_op text; v_owner boolean; v_window boolean;
begin
  if p_channel is distinct from 'session' and p_god_act is null then
    raise exception 'ERR_FORBIDDEN: [channel:approval_needs_session] An approval is given only in the person''s signed-in browser session, never with a credential.' using errcode = 'P0001';
  end if;
  -- The channel guard above comes first (REQ-CH-06; ADR-017 point 4). A channel that is not a browser session is refused at
  -- once when the call names no used GOD act. Only a used act named by the call sets the code aside, once (revision v0.30,
  -- R7; spec REQ-GOD-11).
  -- Then the locks in the order of ADR-015 point 2, in one place, on every path that goes on (T-OWNER01-03): the maintenance
  -- window's, the owner's, the GOD record's. The operation of the act alone gives the mode of the first two: EXCLUSIVE of the
  -- window's lock for set_maintenance, which asks for it when the act applies (revision v0.38). The operation is read before the
  -- first lock, and it never changes (god_acts_guard). The use of a used act below takes the GOD record's lock in its shared
  -- form, so it comes after the locks (reviews of 50bfeead3, M-1, and of 0693992d5, L-A).
  -- the checks with no lock (revision v0.38), in the order of the checks under the locks: a caller with no usable act, or who is no
  -- party to the act to approve, is refused at once and stops no write. Nothing is used here. An act to approve that is not found
  -- here is looked for again under the locks.
  v_resp := replay(p_request_id, 'approve_god_act', p_actor); if v_resp is not null then return v_resp; end if;
  if p_channel is distinct from 'session' then
    perform god_act_usable_codes(p_god_act, 'approve_god_act', 'god_acts', p_act::text, p_actor);
  end if;
  select * into a from god_acts where id = p_act;
  if found and (p_actor is null or (p_actor is distinct from coalesce(a.directing_user_id, a.holder) and p_actor is distinct from a.holder
                                    and not is_org_admin(p_actor))) then
    raise exception 'ERR_NOT_FOUND: [god:not_act_party] Only a GOD act''s holder, its approver and the organization owner see the act.' using errcode = 'P0002';
  end if;
  select g.operation into v_op from god_acts g where g.id = p_act;
  v_owner := god_changes_owner(v_op); v_window := coalesce(v_op = 'set_maintenance', false);
  if v_window then lock table maintenance_windows in exclusive mode; else lock table maintenance_windows in row share mode; end if;
  perform owner_lock(v_owner);
  if v_owner then lock table installation_settings in exclusive mode; end if;
  perform pg_advisory_xact_lock(hashtextextended('god:record', 0));      -- the GOD record's lock (ADR-016 point 3)
  if p_channel is distinct from 'session' then
    -- The used act: its holder is the caller, it names the code, and its subject is the act to approve. A replay of the same
    -- request answers as before and uses nothing.
    v_resp := replay(p_request_id, 'approve_god_act', p_actor); if v_resp is not null then return v_resp; end if;
    perform use_god_act(p_god_act, 'approve_god_act', 'god_acts', p_act::text, p_actor);
    if not god_set_aside('channel:approval_needs_session', 'god_acts', p_act::text) then
      raise exception 'ERR_FORBIDDEN: [channel:approval_needs_session] An approval is given only in the person''s signed-in browser session, never with a credential.' using errcode = 'P0001';
    end if;
    perform set_config('cyberos.god_used_act', '', true);   -- the set-aside counts once
  end if;
  perform set_config('cyberos.god_act_fn', 'approve_god_act', true);   -- the act function of this transaction (N6, P3)
  v_resp := replay(p_request_id, 'approve_god_act', p_actor); if v_resp is not null then return god_act_fn_done(v_resp); end if;
  -- the owner lock and the GOD record's lock are taken at the start of the body (revision v0.30)
  select * into a from god_acts where id = p_act for update;
  if not found then raise exception 'ERR_NOT_FOUND: [core:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  v_approver := coalesce(a.directing_user_id, a.holder);
  -- not the act's holder, approver or S: nothing disclosed (DEC-160), the code in the message only (revision v0.26.7, DEC-399)
  if p_actor is null or (p_actor is distinct from v_approver and p_actor is distinct from a.holder and not is_org_admin(p_actor)) then
    raise exception 'ERR_NOT_FOUND: [god:not_act_party] Only a GOD act''s holder, its approver and the organization owner see the act.' using errcode = 'P0002';
  end if;
  -- the act was not there when the modes of the locks were chosen: it needs an exclusive mode, which is never asked for after a
  -- shared mode
  if (god_changes_owner(a.operation) and not v_owner) or (a.operation = 'set_maintenance' and not v_window) then
    raise exception 'ERR_CONFLICT: [core:owner_lock_busy] All other writes must stop while this runs, and they did not stop in time: nothing changed; try again in a moment' using errcode = 'P0001';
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
  select * into op from god_act_operations() o where o.name = a.operation;   -- the used-act operations too (revision v0.30, R7)
  -- the subject's row, after the GOD record's lock and the act's (review round 1, M1), by the one function of the act path
  perform god_act_subject_lock(op.fn, op.change, case when a.subject_kind not in ('installation', 'job_route') then a.subject_kind end,
                               case when a.subject_kind not in ('installation', 'job_route') then a.subject_id end, true);
  -- the operation's input as it is now: a record it depends on changed since the proposal makes the act stale (DEC-385 S2)
  -- the holding, the subject, the operation's input and the statement as they are now (spec section 6, REQ-GOD-05): changed since
  -- the statement, the act is stale and nothing else changes (review rounds 3, M1 and M3, and 4, M-1)
  -- the holding from god_act_approval_state, the function that can_approve and My work use (review round 1, L-1). After the
  -- refusals above, its state is holding_changed or waits; any state but waits makes the act stale
  -- 0217: the one function that says if the act is stale, which god_act_view calls too (sm2-god-batch DB2-1)
  if god_act_stale_reason(a, p_actor) is not null then
    update god_acts set state = 'stale', decided_at = now() where id = p_act;
    return god_act_fn_done(god_log_and_return(p_request_id, 'approve_god_act', p_actor, jsonb_build_object('status', 'stale', 'act_id', p_act,
      'state', 'stale', 'reason', 'statement_stale')));
  end if;
  v_applied := god_apply_act(p_act, p_actor, null);
  perform god_log_and_return(p_request_id, 'approve_god_act', p_actor, v_applied - 'result');   -- the operation's result only in this answer
  return god_act_fn_done(v_applied);
end $function$;
GRANT EXECUTE ON FUNCTION public.approve_god_act(p_act uuid, p_statement_sha256 text, p_actor uuid, p_request_id uuid, p_god_act uuid, p_channel text) TO service_role;

CREATE OR REPLACE FUNCTION public.propose_god_act(p_operation text, p_rule_codes jsonb, p_subject_kind text, p_subject_id text, p_subject_sha256 text, p_args jsonb, p_direction_token_sha256 text, p_session_id text, p_actor uuid, p_request_id uuid, p_channel text DEFAULT 'session'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; op record; v_codes text[]; c text; v_args jsonb := coalesce(p_args, '{}'::jsonb); k text;
        v_sha text; v_kind text; s service_identities; t god_direction_tokens; v_unattended boolean := false; v_statement text;
        v_id uuid; v_ref text; v_granter uuid; v_grant_seq bigint; v_applied jsonb; v_input jsonb; v_fixed jsonb;
        v_table boolean := coalesce(p_subject_kind, '') not in ('installation', 'job_route'); v_cause text; v_state text;
        v_owner boolean := god_changes_owner(p_operation); v_window boolean;
begin
  -- the check with no lock (revision v0.38): a caller who is not a current GOD holder is refused at once and stops no write
  v_resp := replay(p_request_id, 'propose_god_act', p_actor); if v_resp is not null then return v_resp; end if;
  if p_actor is null or not is_current_god(p_actor, p_channel) then
    raise exception 'ERR_FORBIDDEN: [god:not_god_holder] Only a current GOD holder proposes a GOD act.' using errcode = 'P0001';
  end if;
  -- the locks in the order of ADR-015 point 2, for each proposal (T-OWNER01-03); the operation alone gives the mode of the owner
  -- lock. set_maintenance asks for EXCLUSIVE of the window's lock when it runs, so the path that applies an act of it at once (an
  -- identity that runs unattended) takes that mode here (revision v0.38). A proposal that waits for its approval runs nothing.
  v_window := coalesce(p_operation = 'set_maintenance', false) and exists (select 1 from service_identities i where i.user_id = p_actor and i.unattended);
  if v_window then lock table maintenance_windows in exclusive mode; else lock table maintenance_windows in row share mode; end if;
  perform owner_lock(v_owner);
  if v_owner then lock table installation_settings in exclusive mode; end if;
  perform set_config('cyberos.god_act_fn', 'propose_god_act', true);   -- the act function of this transaction (N6, P3)
  v_resp := replay(p_request_id, 'propose_god_act', p_actor); if v_resp is not null then return god_act_fn_done(v_resp); end if;
  -- a record's id in its canonical form (lowercase, hyphenated), so the act, its entry and every comparison with an id read from a
  -- table agree (review round 2, H-b); a job route's path and the installation's id stay as named
  -- T-GOD03-04: a key of any type, in the form god_row_id gives (a key of more columns as one canonical JSON object); an id of
  -- another shape stays as named, and the digest below refuses it with core:input_shape
  if v_table then p_subject_id := coalesce(god_key_canonical(p_subject_kind, p_subject_id), try_uuid(p_subject_id)::text, p_subject_id); end if;
  if p_actor is null or not is_current_god(p_actor, p_channel) then
    raise exception 'ERR_FORBIDDEN: [god:not_god_holder] Only a current GOD holder proposes a GOD act.' using errcode = 'P0001';
  end if;
  select * into op from god_act_operations() o where o.name = p_operation;   -- the used-act operations too (revision v0.30, R7)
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
    -- the two never-set-aside codes of the act and the record raised as literals with their own code, so the schema scan reads
    -- them (review round 7, M1); every other code of the never list (god_never_set_aside(): god.ts GOD_NEVER_SET_ASIDE and
    -- GOD_STATUS_NEVER_CODES; revision v0.26.7, DEC-403) refused below as one no act sets aside. god:not_owner is settable
    -- (0177, revision v0.29)
    if c = 'god:statement_not_approved' then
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
  -- with god:session_only (channels.ts SESSION_ONLY_GOD_FUNCTIONS), which then refuses unless the act names god:session_only (its
  -- guard asks god_set_aside), and to an approval function (APPROVAL_FUNCTIONS) when the act does not name
  -- channel:approval_needs_session. The function would refuse, so the act is refused here: nobody approves an act that cannot
  -- apply (0177, revision v0.29).
  if op.fn = any(array['grant_god', 'revoke_god', 'correct_god_entry', 'set_answerable_person'])
     and array_position(v_codes, 'god:session_only') is null then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the operation % is done only in the organization owner''s signed-in browser session (god:session_only); a GOD act runs it only when the act names that code', p_operation using errcode = 'P0001';
  end if;
  if op.fn = any(array['gate1_approve', 'gate2_accept', 'approve_god_act', 'create_direction_token', 'revoke_direction_token',
                     'approve_pairing', 'register_service_identity', 'retire_service_identity', 'rotate_service_credential',
                     'create_pairing_code', 'hand_over_org_admin', 'admit_user', 'end_admission', 'appoint_approver',
                     'set_module_state', 'cancel_owner_recovery', 'create_project', 'designate_evidence_reviewer',
                     'set_full_separation', 'grant_request', 'decline_request',
                     'set_entitlement_fetch', 'set_runner', 'clear_runner_stop'])
     and array_position(v_codes, 'channel:approval_needs_session') is null then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the operation % is an approval (channel:approval_needs_session); a GOD act runs it only when the act names that code', p_operation using errcode = 'P0001';
  end if;
  -- 0183 (T-GOD03-05; DEC-422 option 2, under DEC-427): a person may hold a queuing act, as an agent or service identity may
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
  -- a users id and an address other than the account's own; a delete whose dependents include one. An act that names
  -- god:not_owner passes here, and the guards of its operation ask god_set_aside when it applies (0177, revision v0.29)
  v_cause := god_not_owner_cause(p_operation, p_subject_kind, p_subject_id, v_args);
  if v_cause is not null and array_position(v_codes, 'god:not_owner') is null then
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
    -- a used act of create_direction_token takes its expiry only (revision v0.30, R7); any other operation with no function, none
    if k in ('p_actor', 'p_request_id', 'p_channel', coalesce(op.id_arg, ''), coalesce(op.kind_arg, '')) or coalesce(v_fixed ? k, false)
       or (op.fn is null and not (p_operation = 'create_direction_token' and k = 'p_expires_at'))
       or not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                       where n.nspname = 'public' and p.proname = coalesce(op.fn, p_operation) and k = any(p.proargnames)) then
      raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the argument % is not one of %', k, p_operation using errcode = 'P0001';
    end if;
  end loop;
  -- a used act of create_direction_token names the token's expiry, a time (revision v0.30, R7)
  if p_operation = 'create_direction_token' and op.fn is null
     and (not (v_args ? 'p_expires_at') or god_direction_token_subject_sha256(p_actor, v_args->>'p_expires_at') is null) then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: name the direction token''s expiry (p_expires_at), a date and time' using errcode = 'P0001';
  end if;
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
  -- the identity did not run unattended when the mode of the window's lock was chosen: EXCLUSIVE is never asked for after ROW SHARE
  if v_unattended and p_operation = 'set_maintenance' and not v_window then
    raise exception 'ERR_CONFLICT: [core:owner_lock_busy] All other writes must stop while this runs, and they did not stop in time: nothing changed; try again in a moment' using errcode = 'P0001';
  end if;
  if v_unattended then perform pg_advisory_xact_lock(hashtextextended('god:record', 0)); end if;   -- the GOD record's lock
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
    perform god_act_subject_lock(op.fn, op.change, case when v_table then p_subject_kind end, case when v_table then p_subject_id end, false);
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
