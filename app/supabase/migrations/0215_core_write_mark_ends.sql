-- CyberOS SDD - schema v0, part 215: the core-write mark of end_admission and hand_over_org_admin covers their writes only
-- (sm2-god-batch DB2-12; audit-2026-12-06-state-machines.md DB2-12; ADR-014 point 4; DEC-248). The number is provisional: the
-- merge gives it the next free number. Security-sensitive (the module guard, an access rule): review it at high effort.
--
-- end_admission        as migration 0213, but it sets cyberos.core_write just before its first write. That is after the
--                      refusals and the replay. It sets the mark back to '' after its last guarded write, before it logs and
--                      returns. Before, it set the mark before its authority check and never cleared it. So the mark lasted
--                      for the whole transaction. A later write in the same transaction (in a GOD act, for example) then
--                      passed the module guard under this name.
-- hand_over_org_admin  as before, but the mark covers the call of move_org_admin only (its writes). The mark is cleared after
--                      that call.
-- A refusal that returns before the writes now returns with no mark set. A refusal raised after the mark is set rolls the
-- transaction back, and the mark too. tests/db/module_record_guard.test.ts states the rule for every setter: the last use of
-- the mark in its body is the clear.
-- Privileges: as before. The signatures do not change.

CREATE OR REPLACE FUNCTION public.end_admission(p_user uuid, p_reason text, p_actor uuid, p_request_id uuid, p_channel text DEFAULT 'session'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_email text; v_admitted timestamptz; v_refusal text; v_decision uuid;
        v_members integer; v_god integer := 0; v_devices integer; v_credentials integer; v_jobs integer; v_keys integer; h god_holders;
begin
  if p_channel is distinct from 'session' then
    raise exception 'ERR_FORBIDDEN: [channel:approval_needs_session] An approval is given only in the person''s signed-in browser session, never with a credential.' using errcode = 'P0001';
  end if;
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'end_admission', p_actor); if v_resp is not null then return v_resp; end if;
  -- who is S (revision v0.26.3, DEC-370 B1): ending S's or a holder's admission is S's, god:not_owner, which a GOD act that names
  -- it sets aside (0177); any other person's, the uncoded status-form core:not_owner as before (0147, M3)
  if p_actor is null or not is_org_admin(p_actor) then
    if (is_org_admin(p_user) or is_current_god(p_user, 'session')) and not god_set_aside('god:not_owner', 'users', p_user) then
      raise exception 'ERR_FORBIDDEN: [god:not_owner] Only the organization owner ends the admission of the organization owner or of a GOD holder.' using errcode = 'P0001';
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
  if v_admitted is not null and is_org_admin(p_user) and not god_set_aside('god:not_owner', 'users', p_user) then   -- S's own admission (DEC-370 B1): hand over the role first, or a GOD act that names the code (0177)
    raise exception 'ERR_FORBIDDEN: [god:not_owner] The organization owner''s own admission is not ended.' using errcode = 'P0001';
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

  perform set_config('cyberos.core_write', 'end_admission', true);   -- a declared core writer (0144, ADR-014 point 4), for the writes below (0215)
  insert into installation_decisions (method, actor_id, email, request_id, reason, subject_user)
    values ('admission-ended', p_actor, v_email, p_request_id, btrim(p_reason), p_user) returning id into v_decision;
  update users set admitted_at = null where id = p_user;   -- 0213: the admitter stays (REQ-KEY-09, no attribution is rewritten)
  update memberships set effective_to = now(), ended_by = p_actor where user_id = p_user and effective_to is null;
  get diagnostics v_members = row_count;
  for h in update god_holders set effective_to = now(), revoked_by = p_actor where user_id = p_user and effective_to is null returning * loop
    perform god_holding_entry('revocation', 'end_admission', h.user_id, h.granted_by, god_entry_approver(p_actor), 'god_holders', h.id);   -- REQ-GOD-01
    v_god := v_god + 1;
  end loop;
  update devices set revoked_at = now() where user_id = p_user and revoked_at is null;
  get diagnostics v_devices = row_count;
  -- the person's paired credentials and open approved pairings end with the admission (REQ-CH-03, REQ-KEY-09). Without this,
  -- a new admission of the same person makes an old credential valid again (security review of 08ac048bb). These row locks come
  -- after the users row. redeem_pairing_code, approve_pairing and revoke_paired_credential also lock the users row first.
  update paired_credentials set revoked_at = now(), revoked_by = p_actor where user_id = p_user and revoked_at is null;
  get diagnostics v_credentials = row_count;
  update pairing_authorizations set used_at = now() where user_id = p_user and used_at is null and expires_at > now();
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
                               'devices_revoked', v_devices, 'credentials_revoked', v_credentials,
                               'requests_ended', v_jobs, 'keys_removed', v_keys);
  perform set_config('cyberos.core_write', '', true);   -- 0215: the mark ends with the writes it is for (DB2-12)
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'end_admission', p_actor, v_resp);
  return v_resp;
end $function$;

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
  perform maintenance_guard();
  -- the owner lock before any state is read: of two handovers by the same S at once, the second waits here, then finds it is no
  -- longer S and is refused
  lock table installation_settings in exclusive mode;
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

revoke execute on function end_admission(uuid, text, uuid, uuid, text) from public, anon, authenticated;
grant execute on function end_admission(uuid, text, uuid, uuid, text) to service_role;
revoke execute on function hand_over_org_admin(uuid, uuid, uuid, text) from public, anon, authenticated;
grant execute on function hand_over_org_admin(uuid, uuid, uuid, text) to service_role;
