-- CyberOS SDD - schema v0, part 164: the end of an admission ends the person's paired credentials (T-CH01-01; spec §27
-- REQ-CH-03, REQ-KEY-09, REQ-AI-08; security review of 08ac048bb). It depends on 0163. The functions it redefines keep their
-- signatures, attributes and grants.
--
-- the problem    paired_credential_refusal refuses a credential while its person is not admitted. end_admission did not revoke
--                the person's paired credentials. So when S admitted the same person again, an old credential (up to 90 days)
--                was valid again on the old device, with no new pairing. An approved pairing that nobody redeemed was the same
--                for its ten minutes.
-- end_admission  It revokes each paired credential of the person that is not revoked; revoked_by is the actor. It uses up each
--                open approved pairing of the person: used_at is now, and credential_id stays null. Its answer adds
--                credentials_revoked, the number of credentials that it revoked. Its locks before the users row, its checks,
--                its refusals and its other changes stay the same. An act of end_admission runs this function, so the act
--                revokes the credentials too.
-- lock order     end_admission locks these rows after the users row. A pairing at the same time must not make a credential or
--                an approved pairing after the end, and it must not deadlock with the end. So redeem_pairing_code,
--                approve_pairing and revoke_paired_credential now lock the person's users row FOR KEY SHARE before they read
--                whether the person is admitted and before they lock a pairing row. FOR KEY SHARE and FOR UPDATE conflict.
--                The second waits until the first transaction ends. Each function has the same order: the users row, then the pairing
--                rows.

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
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'end_admission', p_actor, v_resp);
  return v_resp;
end $function$;

-- step 2 of pairing, as in 0163. Before it locks the approved pairing, it locks the person's users row FOR KEY SHARE, because
-- end_admission locks the users row before the pairing rows. So an end of the admission at the same time comes fully before or
-- fully after this redemption. Before: the code is used up and refused. After: the end revokes the new credential.
create or replace function redeem_pairing_code(p_code_sha256 text, p_code_verifier text, p_client text, p_redirect_uri text, p_credential_sha256 text)
  returns jsonb language plpgsql security definer set search_path = public as $$
declare a pairing_authorizations; v_id uuid; v_expires timestamptz := paired_credential_expiry(now());
begin
  perform maintenance_guard();   -- a write refuses while a maintenance window is open (DEC-126)
  if p_credential_sha256 is null or p_credential_sha256 !~ '^[0-9a-f]{64}$' then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the new credential''s SHA-256 is 64 hexadecimal characters' using errcode = 'P0001';
  end if;
  -- the users row first, then the pairing rows: the order of end_admission (security review of 08ac048bb)
  perform 1 from users u where u.id = (select x.user_id from pairing_authorizations x where x.code_sha256 = p_code_sha256) for key share;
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

-- step 1 of pairing, as in 0163. It locks the person's users row FOR KEY SHARE before it reads whether the person is admitted.
-- So an end of the admission at the same time comes fully before or fully after this approval. Before: the approval is refused
-- core:not_admitted. After: the end uses up this approved pairing.
create or replace function approve_pairing(p_code_sha256 text, p_client text, p_device_label text, p_source text, p_code_challenge text,
                                           p_redirect_uri text, p_actor uuid, p_request_id uuid, p_channel text default 'session')
  returns jsonb language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; v_id uuid;
begin
  if p_channel is distinct from 'session' then
    raise exception 'ERR_FORBIDDEN: [channel:approval_needs_session] An approval is given only in the person''s signed-in browser session, never with a credential.' using errcode = 'P0001';
  end if;
  perform maintenance_guard();   -- a write refuses while a maintenance window is open (DEC-126)
  v_resp := replay(p_request_id, 'approve_pairing', p_actor); if v_resp is not null then return v_resp; end if;
  perform 1 from users where id = p_actor for key share;   -- before the admission check: the order of end_admission (security review of 08ac048bb)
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

-- the person or S revokes a paired credential, as in 0163. It locks the users row of the credential's person FOR KEY SHARE
-- before it locks the credential, in the order of end_admission. Without this, the person's own revocation and an end of their
-- admission at the same time can each wait for the other.
create or replace function revoke_paired_credential(p_credential uuid, p_actor uuid, p_request_id uuid) returns jsonb
  language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; c paired_credentials;
begin
  perform maintenance_guard();   -- a write refuses while a maintenance window is open (DEC-126)
  v_resp := replay(p_request_id, 'revoke_paired_credential', p_actor); if v_resp is not null then return v_resp; end if;
  -- the users row first, then the credential: the order of end_admission (security review of 08ac048bb)
  perform 1 from users u where u.id = (select x.user_id from paired_credentials x where x.id = p_credential) for key share;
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
