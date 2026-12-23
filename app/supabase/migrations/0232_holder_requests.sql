-- T-GOD03-11 (revision v0.37, DEC-548; spec REQ-GOD-01; AC-GOD-01): the waiting AI requests at a revocation and a retirement.
-- revoke_god and retire_service_identity end, in their own transaction, two kinds of queued or handed-out requests of the holder:
-- 1. a request whose requester does not pass the check of REQ-KEY-06 now: refused requester_not_member;
-- 2. else a request that a GOD act of the revoked holding queued: refused holding_revoked. Only a request that an agent account or
--    a service identity queued in an act names that act, so this reason reaches only an agent account that stays a member.
-- The reservation of each is released. The exception is a request that the server sent to the provider: its reservation is settled,
-- because the provider may charge for it (REQ-AI-07, DEC-323), as at the end of an admission.
-- An owner recovery and a GOD delete of a holding end no request: the requests expire, as before.
-- Both functions are declared core writers (ADR-014 point 4), so this works also while SDD is off.
-- Lock order (ADR-015 point 2): the requests end before the holding's entry is written, because an entry takes the stream's lock,
-- which is the last one.

alter table inference_jobs drop constraint inference_jobs_refusal_reason_check;
alter table inference_jobs add constraint inference_jobs_refusal_reason_check
  check (refusal_reason in ('cap', 'paused', 'profile_unavailable', 'requester_not_member', 'key_unavailable', 'key_invalid', 'holding_revoked'));

insert into module_core_writers (name, does, kind) values
  ('revoke_god', 'the end of a revoked holder''s waiting AI requests', 'function'),
  ('retire_service_identity', 'the end of a retired identity''s waiting AI requests', 'function');

CREATE OR REPLACE FUNCTION public.inference_refusal_code(p_reason text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  select case p_reason
    when 'cap' then 'sdd:allowance_cap'
    when 'paused' then 'sdd:ai_paused'
    when 'profile_unavailable' then 'sdd:profile_unavailable'
    when 'key_unavailable' then 'sdd:key_unavailable'
    when 'key_invalid' then 'sdd:key_invalid'
    when 'requester_not_member' then 'sdd:requester_not_member'
    when 'holding_revoked' then 'sdd:holding_revoked'
  end
$function$;
-- no EXECUTE beyond the owner: FUNCTION public.inference_refusal_code(p_reason text)

CREATE OR REPLACE FUNCTION public.god_never_set_aside()
 RETURNS TABLE(code text)
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  values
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
    -- T-GOD03-01 (revision v0.29, DEC-429): the fixed time of a direction token, and the cancel of a pending owner recovery
    ('god:token_created_fixed'),
    ('god:recovery_cancel_not_owner'),
    -- T-GOD02-04c: status-form codes that no declared operation answers, directly or through a function it calls (DEC-403)
    ('core:handover_used'),
    ('core:handover_expired'),
    ('core:handover_verifier'),
    ('sdd:pairing_invalid'),
    ('sdd:pairing_locked'),
    ('sdd:requester_not_member'),
    ('sdd:holding_revoked'),   -- T-GOD03-11: a fact, not a rule
    -- T-AGT01-02: a stale request is never granted (REQ-INB-03)
    ('agent:request_stale'),
    -- T-GOD03-10 (D-083, ADR-019 point 4): an agent account that has a runner does none of the acts of S, also not by a GOD act
    ('agent:runner_owner_act'),
    -- T-ENT01-01 (0175): the entitlement is the entitlement issuer's licence term, not a rule of the installation (REQ-ENT-04)
    ('entitlement:entitlement_missing'),
    ('entitlement:append_only'),
    ('entitlement:file_malformed'),
    ('entitlement:no_installation'),
    ('entitlement:wrong_installation'),
    ('entitlement:key_not_current'),
    ('entitlement:serial_not_newer')
$function$;
-- no EXECUTE beyond the owner: FUNCTION public.god_never_set_aside()

create function end_revoked_requests(p_user uuid, p_holdings text[]) returns void
language plpgsql security definer set search_path = public as $$
declare j record;
begin
  -- the request rows first, in id order, as end_admission and cloud_fail; the next statement reads them as they are under the lock
  perform 1 from inference_jobs where created_by = p_user and status in ('queued', 'claimed') order by id for update;
  for j in
    select i.id, i.status = 'claimed' and i.device_id is null and i.identity_id is null as sent,
           case when not inference_admitted(i.created_by) or not inference_member(i.project_id, i.created_by) then 'requester_not_member'
                when exists (select 1 from god_acts a where a.id = i.queue_act_id and a.holder = p_user and a.holder_ref = any(p_holdings)) then 'holding_revoked' end as reason
      from inference_jobs i where i.created_by = p_user and i.status in ('queued', 'claimed') order by i.id
  loop
    continue when j.reason is null;
    if j.sent then perform settle_job_reservation(j.id, null); end if;   -- DEC-323: sent, the provider may charge for it
    perform end_cloud_job_refused(j.id, j.reason);
  end loop;
end $$;
revoke all on function end_revoked_requests(uuid, text[]) from public, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.revoke_god(p_user uuid, p_actor uuid, p_request_id uuid, p_channel text DEFAULT 'session'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; h god_holders; o org_admins; v_n integer := 0; v_ended uuid[]; v_owner boolean;
begin
  if p_channel is distinct from 'session' and not god_set_aside('god:session_only', 'users', p_user) then
    raise exception 'ERR_FORBIDDEN: [god:session_only] This act is done only in the organization owner''s signed-in browser session.' using errcode = 'P0001';
  end if;
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'revoke_god', p_actor); if v_resp is not null then return v_resp; end if;
  if (p_actor is null or not is_org_admin(p_actor)) and not god_set_aside('god:not_owner', 'users', p_user) then
    raise exception 'ERR_FORBIDDEN: [god:not_owner] Only the organization owner grants or revokes GOD.' using errcode = 'P0001';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('god:record', 0));
  with ended as (update god_holders set effective_to = now(), revoked_by = p_actor where user_id = p_user and effective_to is null returning id)
    select coalesce(array_agg(id), '{}') into v_ended from ended;
  v_owner := god_applying_act_on('revoke_god', 'users', p_user::text)
         and exists (select 1 from org_admins where user_id = p_user and god_owner_row_holds(effective_to, god_revoked_at));
  -- the holder's waiting AI requests that the holding let run end with it (REQ-GOD-01; T-GOD03-11)
  if cardinality(v_ended) > 0 or v_owner then
    perform set_config('cyberos.core_write', 'revoke_god', true);   -- a declared core writer (0144, ADR-014 point 4)
    perform end_revoked_requests(p_user, v_ended::text[]);
    perform set_config('cyberos.core_write', '', true);   -- the mark ends with the writes it is for (DB2-12)
  end if;
  for h in select * from god_holders where id = any(v_ended) order by id loop
    perform god_holding_entry('revocation', 'revoke_god', h.user_id, h.granted_by, god_entry_approver(p_actor), 'god_holders', h.id);
    v_n := v_n + 1;
  end loop;
  -- S's holding as S ends when a GOD act revokes it (REQ-GOD-01; 0186, the review of fc59262e5, H-3). Only the act that runs this
  -- function on S ends it. S's own call with no act ends only S's god_holders rows.
  if v_owner then
    for o in update org_admins set god_revoked_at = now() where user_id = p_user and god_owner_row_holds(effective_to, god_revoked_at) returning * loop
      perform god_holding_entry('revocation', 'revoke_god', o.user_id, null, god_entry_approver(p_actor), 'org_admins', o.id);
      v_n := v_n + 1;
    end loop;
  end if;
  -- recorded overrides are untouched by design (REQ-ACC-05): revocation governs subsequent actions only
  v_resp := jsonb_build_object('status', case when v_n > 0 then 'revoked' else 'unchanged' end, 'user_id', p_user);
  return log_and_return(p_request_id, 'revoke_god', p_actor, v_resp);
end $function$;
GRANT EXECUTE ON FUNCTION public.revoke_god(p_user uuid, p_actor uuid, p_request_id uuid, p_channel text) TO service_role;

CREATE OR REPLACE FUNCTION public.retire_service_identity(p_identity uuid, p_actor uuid, p_request_id uuid, p_channel text DEFAULT 'session'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; s service_identities; h god_holders; v_god boolean := false; v_ended uuid[];
begin
  if p_channel is distinct from 'session' then
    raise exception 'ERR_FORBIDDEN: [channel:approval_needs_session] An approval is given only in the person''s signed-in browser session, never with a credential.' using errcode = 'P0001';
  end if;
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'retire_service_identity', p_actor); if v_resp is not null then return v_resp; end if;
  if p_actor is null or not is_org_admin(p_actor) then
    -- a holding identity's retirement ends a holding: who is S (DEC-370 B1), which a GOD act that names it sets aside (0177); any
    -- other, the core rule as before
    if is_current_god(p_identity, 'session') and not god_set_aside('god:not_owner', 'service_identities', p_identity) then
      raise exception 'ERR_FORBIDDEN: [god:not_owner] Only the organization owner retires an agent or service identity that holds GOD.' using errcode = 'P0001';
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
  with ended as (update god_holders set effective_to = now(), revoked_by = p_actor where user_id = p_identity and effective_to is null returning id)
    select coalesce(array_agg(id), '{}') into v_ended from ended;
  -- a retired identity is no member and holds nothing, so each waiting AI request of it ends (REQ-GOD-01; T-GOD03-11)
  perform set_config('cyberos.core_write', 'retire_service_identity', true);   -- a declared core writer (0144, ADR-014 point 4)
  perform end_revoked_requests(p_identity, v_ended::text[]);
  perform set_config('cyberos.core_write', '', true);   -- the mark ends with the writes it is for (DB2-12)
  for h in select * from god_holders where id = any(v_ended) order by id loop
    perform god_holding_entry('revocation', 'retire_service_identity', h.user_id, h.granted_by, god_entry_approver(p_actor), 'god_holders', h.id);
    v_god := true;
  end loop;
  v_resp := jsonb_build_object('status', 'retired', 'identity_id', p_identity, 'god_revoked', v_god);
  return log_and_return(p_request_id, 'retire_service_identity', p_actor, v_resp);
end $function$;
GRANT EXECUTE ON FUNCTION public.retire_service_identity(p_identity uuid, p_actor uuid, p_request_id uuid, p_channel text) TO service_role;
