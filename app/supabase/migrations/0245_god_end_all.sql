-- T-GOD02-12 (revision v0.44 item G, DEC-584; spec REQ-KEY-09, REQ-GOD-05; ADR-016 point 4). The end of an admission and the end of an
-- identity by a GOD change or a GOD delete end all that end_admission and retire_service_identity end. Before, only the GOD holding ended.
-- 1. end_admission_rights and end_identity_rights each end the rights of one person or one identity. end_admission and
--    retire_service_identity call them, and so do the trigger functions god_admission_ended and god_identity_ended. So one function says what ends.
-- 2. end_admission_rights also ends the approver assignments and the evidence reviewer designations of the person. Before, end_admission
--    run by a GOD act that named core:person_is_approver left the assignment live, and a new appointment then answered "unchanged".
-- 3. A GOD change that ends an admission names the three core: codes when they apply, as end_admission does (admission_end_refusal).
-- 4. The statement of such an act names what ends, and says that a later change gives none of it back (god_end_texts).
--    When the subject is the organization owner, the statement of each of the four acts says that the override right of that role stays.
-- 5. god_act_subject_lock takes the locks of end_admission also for a GOD change of a users row (ADR-013 point 1).
-- 6. The direction tokens and the unused workstation pairing codes end too (a reading of DEC-584: an end ends all). Without this, a new
--    admission made them valid again. pair_device, create_pairing_code and create_direction_token now lock the users row first, as
--    approve_pairing and redeem_pairing_code do. So they wait for an end that runs, and then they refuse.
-- It replaces end_god_holding and god_holder_ended of migration 0240. No table changes, and no stored row changes except the two new rows of
-- module_core_writers: what an earlier GOD change left live stays as it is.

insert into module_core_writers (name, does, kind) values
  ('end_admission_rights', 'the end of what a person holds, when the admission ends', 'function'),
  ('end_identity_rights', 'the end of what an identity holds, when the identity ends', 'function');

-- The rights of a person end. The caller holds the lock of the GOD record and writes the admission itself. The mark of a
-- core writer is off after the call, so a caller sets its own mark again for a write after it.
create function end_admission_rights(p_user uuid, p_actor uuid, p_operation text, p_approver uuid, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare h god_holders;
        v_members integer; v_god integer := 0; v_devices integer; v_credentials integer; v_jobs integer; v_keys integer;
begin
  perform set_config('cyberos.core_write', 'end_admission_rights', true);   -- a declared core writer (ADR-014 point 4), so it works while SDD is off
  update approver_assignments set effective_to = now() where user_id = p_user and effective_to is null;
  update evidence_reviewer_designations set effective_to = now(), ended_by = p_actor where user_id = p_user and effective_to is null;
  update memberships set effective_to = now(), ended_by = p_actor where user_id = p_user and effective_to is null;
  get diagnostics v_members = row_count;
  for h in update god_holders set effective_to = now(), revoked_by = p_actor where user_id = p_user and effective_to is null returning * loop
    perform god_holding_entry('revocation', p_operation, h.user_id, h.granted_by, p_approver, 'god_holders', h.id);   -- REQ-GOD-01
    v_god := v_god + 1;
  end loop;
  update devices set revoked_at = now() where user_id = p_user and revoked_at is null;
  get diagnostics v_devices = row_count;
  -- the person's paired credentials and open approved pairings end with the admission (REQ-CH-03, REQ-KEY-09). Without this, a new
  -- admission of the same person makes an old credential valid again (security review of 08ac048bb). These row locks come after the
  -- users row. redeem_pairing_code, approve_pairing and revoke_paired_credential also lock the users row first.
  update paired_credentials set revoked_at = now(), revoked_by = p_actor where user_id = p_user and revoked_at is null;
  get diagnostics v_credentials = row_count;
  update pairing_authorizations set used_at = now() where user_id = p_user and used_at is null and expires_at > now();
  update pairing_codes set used_at = now() where user_id = p_user and used_at is null and expires_at > now();
  update god_direction_tokens set revoked_at = now(), revoked_by = p_actor where person = p_user and revoked_at is null;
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
  perform set_config('cyberos.core_write', '', true);   -- the mark ends with the writes it is for (DB2-12)
  return jsonb_build_object('memberships_ended', v_members, 'god_revoked', v_god > 0, 'devices_revoked', v_devices,
                            'credentials_revoked', v_credentials, 'requests_ended', v_jobs, 'keys_removed', v_keys);
end $$;
revoke all on function end_admission_rights(uuid, uuid, text, uuid, uuid) from public, anon, authenticated, service_role;

-- The rights of an identity end. The caller holds the lock of the GOD record and writes the identity's row itself.
create function end_identity_rights(p_identity uuid, p_actor uuid, p_operation text, p_approver uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_ended uuid[]; h god_holders;
begin
  perform set_config('cyberos.core_write', 'end_identity_rights', true);   -- a declared core writer (ADR-014 point 4), so it works while SDD is off
  -- the trigger service_identities_retired_memberships ends them at a retirement; a moved or deleted row has no such trigger
  update memberships set effective_to = now(), ended_by = p_actor where user_id = p_identity and effective_to is null;
  update service_credentials set ended_at = now() where identity = p_identity and ended_at is null;
  with ended as (update god_holders set effective_to = now(), revoked_by = p_actor where user_id = p_identity and effective_to is null returning id)
    select coalesce(array_agg(id), '{}') into v_ended from ended;
  update god_direction_tokens set revoked_at = now(), revoked_by = p_actor where identity = p_identity and revoked_at is null;
  -- the identity is no member and holds nothing now, so each waiting AI request of it ends (REQ-GOD-01; T-GOD03-11)
  perform end_revoked_requests(p_identity, v_ended::text[]);
  perform set_config('cyberos.core_write', '', true);   -- the mark ends with the writes it is for (DB2-12)
  for h in select * from god_holders where id = any(v_ended) order by id loop
    perform god_holding_entry('revocation', p_operation, h.user_id, h.granted_by, p_approver, 'god_holders', h.id);
  end loop;
  return jsonb_build_object('god_revoked', cardinality(v_ended) > 0);
end $$;
revoke all on function end_identity_rights(uuid, uuid, text, uuid) from public, anon, authenticated, service_role;

-- The role of the person that refuses the end of the admission: the first code that applies and that no act sets aside, or null.
create function admission_end_refusal(p_user uuid) returns text
language sql stable security definer set search_path = public as $$
  select case
    -- the membership is read without the admission (is_current_member asks for both), because a GOD change writes the admission first
    when exists (select 1 from approver_assignments a join memberships m on m.project_id = a.project_id and m.user_id = p_user and m.effective_to is null
                  where a.user_id = p_user and a.effective_to is null)
         and not god_set_aside('core:person_is_approver', 'users', p_user) then 'core:person_is_approver'
    when exists (select 1 from evidence_reviewer_designations e where e.user_id = p_user and e.effective_to is null)
         and not god_set_aside('core:person_is_evidence_reviewer', 'users', p_user) then 'core:person_is_evidence_reviewer'
    -- revision v0.26.8 (REQ-GOD-02): the person answers for an identity that is not retired; S first retires it or gives it another
    -- answerable person. The GOD record's lock, held by the caller, serializes this check with set_answerable_person
    when exists (select 1 from service_identities s where s.answerable_user_id = p_user and s.retired_at is null)
         and not god_set_aside('core:person_is_answerable', 'users', p_user) then 'core:person_is_answerable'
  end
$$;
revoke all on function admission_end_refusal(uuid) from public, anon, authenticated, service_role;

-- A GOD change or a GOD delete that ends an admission or an identity. Only these two operations come here: end_admission and
-- retire_service_identity call the same functions themselves, also when a GOD act runs them, and an update outside an act ends nothing
-- here. The act holds the lock of the GOD record at this time (approve_god_act, propose_god_act). The holding of the organization owner as
-- owner has no row in god_holders and stays (REQ-GOD-01).
drop trigger users_god_holding_ended on users;
drop trigger service_identities_god_holding_ended on service_identities;
drop trigger service_identities_god_holding_gone on service_identities;
drop function god_holder_ended();
drop function end_god_holding(uuid);

create function god_admission_ended() returns trigger
language plpgsql security definer set search_path = public as $$
declare a record; v_refusal text;
begin
  if coalesce(current_setting('cyberos.god_act', true), '') = '' then return null; end if;   -- outside an act: the service role cannot read god_acts
  select g.operation, g.holder, g.approved_by, g.run_request_id into a from god_acts g
   where g.id = try_uuid(current_setting('cyberos.god_act', true)) and g.state = 'applying' and g.applying_txid = txid_current()
     and (g.operation = 'god_change' or g.operation = 'god_delete');
  if not found then return null; end if;
  v_refusal := admission_end_refusal(old.id);
  if v_refusal = 'core:person_is_approver' then   -- the codes that end_admission answers with
    raise exception 'ERR_FORBIDDEN: [core:person_is_approver] This is refused because the person is a project''s current approver. Appoint another approver first.' using errcode = 'P0001';
  elsif v_refusal = 'core:person_is_evidence_reviewer' then
    raise exception 'ERR_FORBIDDEN: [core:person_is_evidence_reviewer] This is refused because the person is a project''s evidence reviewer. Designate another evidence reviewer first.' using errcode = 'P0001';
  elsif v_refusal = 'core:person_is_answerable' then
    raise exception 'ERR_FORBIDDEN: [core:person_is_answerable] This is refused because the person answers for an agent or service identity that is not retired. Give the identity another answerable person, or retire it, first.' using errcode = 'P0001';
  end if;
  perform end_admission_rights(old.id, a.holder, a.operation, a.approved_by, a.run_request_id);
  return null;
end $$;
revoke all on function god_admission_ended() from public, anon, authenticated, service_role;

create function god_identity_ended() returns trigger
language plpgsql security definer set search_path = public as $$
declare a record;
begin
  if coalesce(current_setting('cyberos.god_act', true), '') = '' then return null; end if;   -- outside an act: the service role cannot read god_acts
  select g.operation, g.holder, g.approved_by, g.run_request_id into a from god_acts g
   where g.id = try_uuid(current_setting('cyberos.god_act', true)) and g.state = 'applying' and g.applying_txid = txid_current()
     and (g.operation = 'god_change' or g.operation = 'god_delete');
  if not found then return null; end if;
  perform end_identity_rights(old.user_id, a.holder, a.operation, a.approved_by);
  return null;
end $$;
revoke all on function god_identity_ended() from public, anon, authenticated, service_role;

create trigger users_god_end_all after update of admitted_at on users for each row
  when (old.admitted_at is not null and new.admitted_at is null) execute function god_admission_ended();
create trigger service_identities_god_end_all after update of retired_at, user_id on service_identities for each row
  when (old.retired_at is null and (new.retired_at is not null or new.user_id is distinct from old.user_id)) execute function god_identity_ended();
create trigger service_identities_god_end_all_gone after delete on service_identities for each row
  when (old.retired_at is null) execute function god_identity_ended();

-- What a GOD change or delete ends beyond its subject record: 'admission', 'identity' or null. The same facts as the WHEN of the triggers.
create function god_act_ends(p_operation text, p_kind text, p_id text, p_args jsonb) returns text
language sql stable security definer set search_path = public as $$
  select case
    when p_operation = 'god_change' and p_kind = 'users' and jsonb_typeof(p_args->'p_fields'->'admitted_at') = 'null'
         and is_admitted(try_uuid(p_id)) then 'admission'
    when p_kind = 'service_identities' and exists (select 1 from service_identities s where s.user_id = try_uuid(p_id) and s.retired_at is null
           and (p_operation = 'god_delete'
                or (p_operation = 'god_change' and (jsonb_typeof(p_args->'p_fields'->'retired_at') <> 'null'
                     or (p_args->'p_fields' ? 'user_id' and p_args->'p_fields'->>'user_id' is distinct from s.user_id::text))))) then 'identity'
  end
$$;
revoke all on function god_act_ends(text, text, text, jsonb) from public, anon, authenticated, service_role;

-- The lines of the statement of such an act (god.ts GOD_END_TEXT). 'owner' is one more line of the second part when the subject is the
-- organization owner: the holding of that role has no row in god_holders, so no end reaches it (REQ-GOD-01).
create function god_end_texts() returns table (ends text, effect text, undo text)
language sql immutable set search_path = public as $$
  values
    ('admission',
     'Warning: this act ends the admission of the person. These end with it: the memberships, the approver and evidence reviewer roles, the override right, the paired workstations and the unused pairing codes, the paired CLI and MCP credentials and the open pairing approvals, the direction tokens, the waiting AI requests, and the person''s own AI keys. An agent identity that the person answers for keeps that person.',
     'A later change can admit the person again, but it gives back none of what ended with the admission. Each of them must be given again. The override record keeps the fingerprint of the row as it was.'),
    ('identity',
     'Warning: this act ends the agent identity. These end with it: its credentials, its memberships, its override right, its direction tokens and its waiting AI requests.',
     'A later change can bring the row back, but it gives back none of what ended with the identity. The override record keeps the fingerprint of the row as it was.'),
    ('owner', 'This person or identity is the organization owner. The override right that comes with that role does not end.', null)
$$;
revoke all on function god_end_texts() from public, anon, authenticated, service_role;

-- end_admission and retire_service_identity call the two functions. Each body is the body before this migration with that change only.
CREATE OR REPLACE FUNCTION public.end_admission(p_user uuid, p_reason text, p_actor uuid, p_request_id uuid, p_channel text DEFAULT 'session'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_email text; v_admitted timestamptz; v_refusal text; v_decision uuid;
        v_ends jsonb;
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
  v_resp := replay(p_request_id, 'end_admission', p_actor); if v_resp is not null then return v_resp; end if;   -- a second copy of this request that waited here gets the first answer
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
    else admission_end_refusal(p_user)   -- 0245: the roles that refuse the end, the same for a GOD change
  end;
  if v_refusal is not null then return jsonb_build_object('status', 'refused', 'reason', v_refusal); end if;

  perform set_config('cyberos.core_write', 'end_admission', true);   -- a declared core writer (0144, ADR-014 point 4), for the writes below (0215)
  insert into installation_decisions (method, actor_id, email, request_id, reason, subject_user)
    values ('admission-ended', p_actor, v_email, p_request_id, btrim(p_reason), p_user) returning id into v_decision;
  update users set admitted_at = null where id = p_user;   -- 0213: the admitter stays (REQ-KEY-09, no attribution is rewritten)
  v_ends := end_admission_rights(p_user, p_actor, 'end_admission', god_entry_approver(p_actor), p_request_id);   -- 0245: all that ends with the admission
  v_resp := jsonb_build_object('status', 'ended', 'user_id', p_user, 'decision_id', v_decision) || v_ends;
  perform set_config('cyberos.core_write', '', true);   -- 0215: the mark ends with the writes it is for (DB2-12)
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'end_admission', p_actor, v_resp);
  return v_resp;
end $function$;

CREATE OR REPLACE FUNCTION public.retire_service_identity(p_identity uuid, p_actor uuid, p_request_id uuid, p_channel text DEFAULT 'session'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; s service_identities; v_ends jsonb;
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
  perform set_config('cyberos.core_write', 'retire_service_identity', true);   -- a declared core writer (0144, ADR-014 point 4)
  v_ends := end_identity_rights(p_identity, p_actor, 'retire_service_identity', god_entry_approver(p_actor));   -- 0245: all that ends with the identity
  perform set_config('cyberos.core_write', '', true);   -- the mark ends with the writes it is for (DB2-12)
  v_resp := jsonb_build_object('status', 'retired', 'identity_id', p_identity) || v_ends;
  return log_and_return(p_request_id, 'retire_service_identity', p_actor, v_resp);
end $function$;

create function migration_0245_patch(p_fn text, p_old text, p_new text) returns void language plpgsql as $$
declare v_def text := pg_get_functiondef(p_fn::regprocedure);
begin
  if (length(v_def) - length(replace(v_def, p_old, ''))) / length(p_old) <> 1 then
    raise exception '0245: the anchor is not found exactly one time in %: %', p_fn, left(p_old, 80);
  end if;
  execute replace(v_def, p_old, p_new);
end $$;

-- A GOD change of a users row can end the admission. So it takes the locks of end_admission: the owner's rows, the projects of the person,
-- then the users row FOR UPDATE (ADR-013 point 1, DEC-421). The same for the row of an identity, as retire_service_identity locks it. The
-- owner lock, which a GOD change and a GOD delete hold alone, keeps the other writers back. These row locks keep one lock order for each
-- act that ends an admission or an identity.
CREATE OR REPLACE FUNCTION public.god_act_subject_lock(p_fn text, p_change text, p_kind text, p_id text, p_at_approval boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_locked uuid[] := '{}'; v_person boolean := p_fn = 'end_admission' or (p_fn = 'god_change' and p_kind is not distinct from 'users');
begin
  if v_person then
    perform 1 from org_admins where effective_to is null for update;
    select coalesce(array_agg(x.id), '{}') into v_locked from (select p.id from projects p
      where p.id in (select ms.project_id from memberships ms where ms.user_id = try_uuid(p_id) and ms.effective_to is null)
      order by p.id for no key update) x;
  end if;
  if p_kind is not null then
    -- the row by its key of any type (T-GOD03-04)
    execute format('select 1 from public.%I t, jsonb_populate_record(null::public.%I, $1) k where %s for '
                   || case when p_change = 'delete' or v_person or p_kind = 'service_identities' then 'update' else 'no key update' end || ' of t',
                   p_kind, p_kind, god_key_match(p_kind)) using god_key_record(p_kind, p_id);
  end if;
  if v_person and exists (select 1 from memberships ms where ms.user_id = try_uuid(p_id) and ms.effective_to is null
                             and ms.project_id <> all(v_locked)) then
    raise exception 'ERR_STALE: [god:subject_stale] A membership of the person started while the act ran. Detail: a membership started after the act locked the person''s projects; nothing changed, and %',
      case when p_at_approval then 'the act stays proposed; try the approval again' else 'no act is written; try the proposal again' end using errcode = 'P0001';
  end if;
end $function$;

-- The users row before the row of the code, as in redeem_pairing_code: the end locks the users row and then the codes.
select migration_0245_patch('pair_device(text, text, text)',
  $a$  select user_id into v_user from pairing_codes where code_sha256 = v_sha and used_at is null and expires_at > now() for update;$a$,
  $a$  perform 1 from users where id = v_user for share;                            -- waits for an admission end in flight (0135), before the code's row (0245)
  select user_id into v_user from pairing_codes where code_sha256 = v_sha and used_at is null and expires_at > now() for update;$a$);
select migration_0245_patch('pair_device(text, text, text)',
  $a$    perform 1 from users where id = v_user for share;                          -- waits for an admission end in flight (0135)
$a$, '');
select migration_0245_patch('create_pairing_code(uuid, uuid, text)',
  $a$  if is_service_user(p_actor) and not god_set_aside('connector:pair_person_only', 'users', p_actor) then$a$,
  $a$  perform 1 from users where id = p_actor for key share;   -- 0245: before the admission check, as approve_pairing; waits for an end that runs
  if is_service_user(p_actor) and not god_set_aside('connector:pair_person_only', 'users', p_actor) then$a$);
select migration_0245_patch('create_direction_token(uuid, text, timestamptz, text, uuid, uuid, uuid, text)',
  $a$  if p_actor is null or not is_admitted(p_actor) then$a$,
  $a$  perform 1 from users where id = p_actor for key share;   -- 0245: before the admission check; waits for an end that runs
  if p_actor is null or not is_admitted(p_actor) then$a$);

-- the statement: the warning in part 2 and the undo note in part 3 (REQ-GOD-04)
select migration_0245_patch('god_statement(uuid, text, text[], text, text, text, jsonb, uuid, boolean, jsonb)',
  $a$v_plan jsonb; v_risks text[];$a$, $a$v_plan jsonb; v_risks text[]; v_ends text;$a$);
select migration_0245_patch('god_statement(uuid, text, text[], text, text, text, jsonb, uuid, boolean, jsonb)',
  $a$  if 'auditLoss' = any(v_risks) then$a$,
  $a$  v_ends := god_act_ends(p_operation, p_kind, p_id, p_args);   -- 0245: what ends beyond the subject record
  if v_ends is not null then v := v || (select t.effect from god_end_texts() t where t.ends = v_ends) || E'\n'; end if;
  if (v_ends is not null or p_operation in ('end_admission', 'retire_service_identity')) and god_owner_holds(try_uuid(p_id)) then
    v := v || (select t.effect from god_end_texts() t where t.ends = 'owner') || E'\n';
  end if;
  if 'auditLoss' = any(v_risks) then$a$);
select migration_0245_patch('god_statement(uuid, text, text[], text, text, text, jsonb, uuid, boolean, jsonb)',
  $a$'3. Can it be undone' || E'\n' || op.undo || E'\n';$a$,
  $a$'3. Can it be undone' || E'\n'
         || case when v_ends is null or op.change = 'delete' then op.undo || E'\n' else '' end   -- the note of god_change says that a later act can change it back
         || coalesce((select t.undo from god_end_texts() t where t.ends = v_ends) || E'\n', '');$a$);

-- the two operations name all that ends (god.ts GOD_OPERATIONS)
select migration_0245_patch('god_operations()',
  $a$Ends the admission of the person named as the subject, with the reason below, and ends their memberships and roles.$a$, $a$Ends the admission of the person named as the subject, with the reason below. These end with it: the memberships, the approver and evidence reviewer roles, the override right, the paired workstations and the unused pairing codes, the paired CLI and MCP credentials and the open pairing approvals, the direction tokens, the waiting AI requests, and the person''s own AI keys.$a$);
select migration_0245_patch('god_operations()',
  $a$The record changes in place: the organization owner''s admit act admits the person again, and the revoked paired credentials stay revoked; the GOD record keeps the fingerprint of what was there before.$a$, $a$The record changes in place: the organization owner''s admit act admits the person again, but it gives back none of what ended with the admission; the GOD record keeps the fingerprint of what was there before.$a$);
select migration_0245_patch('god_operations()',
  $a$Retires the agent identity named as the subject, ending its credential and any GOD holding.$a$, $a$Retires the agent identity named as the subject. These end with it: its credentials, its memberships, its override right, its direction tokens and its waiting AI requests.$a$);

drop function migration_0245_patch(text, text, text);
