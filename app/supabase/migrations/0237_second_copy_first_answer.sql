-- Item second-copy-false-refusal (PRG-4592; spec REQ-UI-03 (7), AC-93; ADR-015 point 2): two copies of one request that arrive at the
-- same time. The second copy looked for a stored answer and found none, because the first copy was not done. Then it checked the state
-- that the first copy had changed. It got a refusal, or `unchanged` or `nothing`, for a request that was done.
-- Each of these functions now looks for the stored answer again. It looks after the wait for a lock of the first copy, and before it
-- checks a state or writes. Where no such wait comes before the check, it looks directly before the refusal. The second look is a
-- statement of its own. At READ COMMITTED a statement reads the data as it was when the statement started. So a look in the statement
-- that waits finds nothing.
-- No table changes and no data changes. There is no new kind of lock. Each new lock statement (point 3) takes a lock that the same
-- function, or a function that it calls, took a few statements later before this migration. The mode of the lock and the order of the
-- locks stay. A call that the function refuses can now take that lock first. Each body is a copy of the body in the schema snapshot of
-- migration 0236, with only these changes.

-- 1. An advisory lock that both copies take: the stored answer is read directly after it.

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

CREATE OR REPLACE FUNCTION public.resolve_finding(p_finding uuid, p_status text, p_rationale text, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; f findings; v_current text; v_version integer; v_id uuid; v_package uuid; v_why text[];
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'resolve_finding', p_actor); if v_resp is not null then return v_resp; end if;
  select * into f from findings where id = p_finding;
  if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  v_why := finding_resolver_refusals(f.project_id, f.raised_by, p_actor);   -- the rule that delivery_view's can_resolve reads (DEC-248 clause 2)
  if 'C-06-membership' = any(v_why) then if not god_set_aside('C-06-membership', 'findings', p_finding) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;
  -- REQ-ACC-07: a finding is resolved (or reopened) by the approver or by the member who raised it
  if 'sdd:not_resolver' = any(v_why) then
    if not god_set_aside('sdd:not_resolver', 'findings', p_finding) then raise exception 'ERR_FORBIDDEN: [sdd:not_resolver] This is refused because only the approver or the member who raised a finding resolves it. Ask one of them. Detail: only the approver or the member who raised F-% resolves it (REQ-ACC-07)', f.seq using errcode = 'P0001'; end if;
  end if;
  if coalesce(p_status, '') not in ('resolved', 'reopened') then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: status must be resolved or reopened' using errcode = 'P0001'; end if;
  if nullif(btrim(coalesce(p_rationale, '')), '') is null then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: a resolution states its rationale' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtextextended('resolution:' || p_finding, 0));
  v_resp := replay(p_request_id, 'resolve_finding', p_actor); if v_resp is not null then return v_resp; end if;   -- a second copy of this request that waited here gets the first answer
  v_current := finding_status(p_finding);
  if (p_status = 'resolved' and v_current = 'resolved') or (p_status = 'reopened' and v_current = 'open') then
    if not god_set_aside('sdd:finding_state', 'findings', p_finding) then raise exception 'ERR_UNPROCESSABLE: [sdd:finding_state] This is refused because the finding is already in that state, and a resolution is never changed. Reload the finding. Detail: finding F-% is already %', f.seq, v_current using errcode = 'P0001'; end if;
  end if;
  select coalesce(max(version), 0) + 1 into v_version from finding_resolutions where finding_id = p_finding;
  insert into finding_resolutions (finding_id, project_id, version, status, rationale, actor_id, request_id)
    values (p_finding, f.project_id, v_version, p_status, btrim(p_rationale), p_actor, p_request_id) returning id into v_id;
  select package_id into v_package from submissions where id = f.submission_id;
  return log_and_return(p_request_id, 'resolve_finding', p_actor, jsonb_build_object('status', p_status, 'resolution_id', v_id, 'finding_id', p_finding,
    'code', 'F-' || f.seq, 'package_id', v_package, 'version', v_version));
end $function$;

CREATE OR REPLACE FUNCTION public.resolve_review_finding(p_review uuid, p_seq integer, p_resolution text, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; rv reviews; v_package uuid; v_id uuid; v_why text[];
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'resolve_review_finding', p_actor); if v_resp is not null then return v_resp; end if;
  select * into rv from reviews where id = p_review;
  if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  if not is_current_member(rv.project_id, p_actor) then if not god_set_aside('C-06-membership', 'reviews', p_review) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;   -- before any lock or disclosure
  select package_id into v_package from package_revisions where id = rv.revision_id;
  perform 1 from projects where id = rv.project_id for no key update;             -- orders the authority checks with appointment and removal (F-089)
  v_resp := replay(p_request_id, 'resolve_review_finding', p_actor); if v_resp is not null then return v_resp; end if;   -- a second copy of this request that waited here gets the first answer
  perform 1 from packages where id = v_package for share;                         -- ordered with a Gate 1 deciding this package
  v_why := finding_resolver_refusals(rv.project_id, rv.reviewer_id, p_actor);   -- the rule that revision_view's can_resolve reads (DEC-248 clause 2)
  if 'C-06-membership' = any(v_why) then if not god_set_aside('C-06-membership', 'reviews', p_review) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;   -- under the lock (review4)
  if not exists (select 1 from review_findings_of(p_review) f where f.seq = p_seq) then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  -- REQ-ACC-07: a finding is resolved by the approver or by the member who raised it (the reviewer)
  if 'sdd:not_resolver' = any(v_why) then
    if not god_set_aside('sdd:not_resolver', 'reviews', p_review) then raise exception 'ERR_FORBIDDEN: [sdd:not_resolver] This is refused because only the approver or the member who raised a finding resolves it. Ask one of them. Detail: only the approver or the member who raised finding % resolves it (REQ-ACC-07)', p_seq using errcode = 'P0001'; end if;
  end if;
  if nullif(btrim(coalesce(p_resolution, '')), '') is null then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: a resolution states what resolved the finding' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtextextended('review-finding:' || p_review || ':' || p_seq, 0));
  if exists (select 1 from review_finding_resolutions where review_id = p_review and seq = p_seq) then
    if not god_set_aside('sdd:finding_state', 'reviews', p_review) then raise exception 'ERR_UNPROCESSABLE: [sdd:finding_state] This is refused because the finding is already in that state, and a resolution is never changed. Reload the finding. Detail: finding % is already resolved; a resolution is never changed', p_seq using errcode = 'P0001'; end if;
  end if;
  insert into review_finding_resolutions (review_id, seq, project_id, resolution, actor_id, request_id)
    values (p_review, p_seq, rv.project_id, btrim(p_resolution), p_actor, p_request_id) returning id into v_id;
  return log_and_return(p_request_id, 'resolve_review_finding', p_actor, jsonb_build_object('status', 'resolved', 'resolution_id', v_id, 'review_id', p_review,
    'seq', p_seq, 'revision_id', rv.revision_id, 'package_id', v_package));
end $function$;

CREATE OR REPLACE FUNCTION public.reconcile_capability(p_project uuid, p_capability text, p_state_sha256 text, p_accepted_submission uuid, p_rationale text, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; st jsonb; v_version integer; v_id uuid;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'reconcile_capability', p_actor); if v_resp is not null then return v_resp; end if;
  if not is_current_approver(p_project, p_actor) then if not god_set_aside('sdd:not_approver', 'projects', p_project) then raise exception 'ERR_FORBIDDEN: [sdd:not_approver] This is refused because only the project''s designated approver does this. Ask the approver, or ask the organization owner to appoint a new approver. Detail: not the current designated approver' using errcode = 'P0001'; end if; end if;
  if coalesce(btrim(p_rationale), '') = '' then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: rationale is required' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtextextended('capability:' || p_project || ':' || p_capability, 0));
  v_resp := replay(p_request_id, 'reconcile_capability', p_actor); if v_resp is not null then return v_resp; end if;   -- a second copy of this request that waited here gets the first answer
  if not (p_capability = any (project_capabilities(p_project))) then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist: capability % has no intent or acceptance in this project', p_capability using errcode = 'P0002'; end if;
  st := capability_state(p_project, p_capability);
  if p_state_sha256 is distinct from st->>'state_sha256' then if not god_set_aside('sdd:subject_changed', 'projects', p_project) then raise exception 'ERR_STALE: [sdd:subject_changed] This is refused because the record changed after it was read: its fingerprint no longer matches. Reload it and try again. Detail: the capability state has changed; reload and reconcile the current state' using errcode = 'P0001'; end if; end if;
  if not (st->>'overlap_open')::boolean then if not god_set_aside('sdd:nothing_to_reconcile', 'projects', p_project) then raise exception 'ERR_UNPROCESSABLE: [sdd:nothing_to_reconcile] This is refused because the capability has no open overlap to reconcile. Reload the capability''s state. Detail: no open overlap for % (one package, or this state is already reconciled)', p_capability using errcode = 'P0001'; end if; end if;
  if jsonb_array_length(st->'accepted') > 0 then
    if p_accepted_submission is null or not exists (select 1 from jsonb_array_elements(st->'accepted') x where (x->>'submission_id')::uuid = p_accepted_submission) then
      if not god_set_aside('sdd:not_accepted', 'projects', p_project) then raise exception 'ERR_UNPROCESSABLE: [sdd:not_accepted] This is refused because the delivered version has not been accepted at Gate 2. Use an accepted delivered version. Detail: name one of the accepted deliveries of this capability; reconciliation cannot manufacture acceptance (C-15, AC-30)' using errcode = 'P0001'; end if;
    end if;
  elsif p_accepted_submission is not null then
    if not god_set_aside('sdd:not_accepted', 'projects', p_project) then raise exception 'ERR_UNPROCESSABLE: [sdd:not_accepted] This is refused because the delivered version has not been accepted at Gate 2. Use an accepted delivered version. Detail: nothing is accepted for this capability yet; reconciliation cannot manufacture acceptance (C-15, AC-30)' using errcode = 'P0001'; end if;
  end if;
  select coalesce(max(version), 0) + 1 into v_version from capability_reconciliations where project_id = p_project and capability_id = p_capability;
  insert into capability_reconciliations (project_id, capability_id, version, state_sha256, covers, accepted_submission_id, rationale, actor_id, request_id)
    values (p_project, p_capability, v_version, st->>'state_sha256',
            jsonb_build_object('target_revisions', (select coalesce(jsonb_agg(x->'revision_id'), '[]'::jsonb) from jsonb_array_elements(st->'target') x),
                               'accepted', (select coalesce(jsonb_agg(x->'submission_id'), '[]'::jsonb) from jsonb_array_elements(st->'accepted') x)),
            p_accepted_submission, btrim(p_rationale), p_actor, p_request_id) returning id into v_id;
  return log_and_return(p_request_id, 'reconcile_capability', p_actor, jsonb_build_object('status', 'reconciled', 'reconciliation_id', v_id, 'project_id', p_project,
    'capability_id', p_capability, 'version', v_version, 'state_sha256', st->>'state_sha256', 'accepted_submission_id', p_accepted_submission));
end $function$;

CREATE OR REPLACE FUNCTION public.import_project_archive(p_project uuid, p_archive jsonb, p_identity_map jsonb, p_origin text, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
 SET "TimeZone" TO 'UTC'
AS $function$
declare
  -- lower case only, as every export writes ids: an upper-case spelling of a listed id is refused, not taken as a new record (review medium 2)
  c_uuid constant text := '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
  c_sha  constant text := '^[0-9a-f]{64}$';
  c_max_bytes constant integer := 33554432;   -- 32 MiB of archive JSON (finding 7)
  v_exists boolean;
  v_resp jsonb; m jsonb; v_files jsonb; v_hist jsonb; v_objs jsonb; v_map jsonb := coalesce(p_identity_map, '{}'::jsonb);
  v_origin text := nullif(btrim(coalesce(p_origin, '')), ''); v_export uuid; v_msha text; ex exports; v_prov text;
  v_missing jsonb; r jsonb; k text; v jsonb; v_body jsonb; v_here text; v_status text; v_actor text; v_seq integer := 0;
  v_claims jsonb[] := '{}'; v_rid uuid; v_at timestamptz;
  v_ord bigint; v_dup bigint;   -- the place of an item in its list, and the place of the first repeated item (review 2 L-1)
  v_log record; v_prior record; v_import uuid := gen_random_uuid(); v_complete boolean;
  v_actors jsonb := '{}'::jsonb;   -- archive actor id -> mapped user id (json null when unmapped)
  n_rec jsonb := jsonb_build_object('held', 0, 'differs', 0, 'claim', 0, 'claimed_before', 0, 'missing', 0);
  n_ev  jsonb := jsonb_build_object('present', 0, 'claimed_before', 0, 'claim', 0);
  n_att jsonb := jsonb_build_object('held', 0, 'bytes_verified', 0, 'missing', 0);
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'import_project_archive', p_actor); if v_resp is not null then return v_resp; end if;
  if not is_org_admin(p_actor) then
    if not god_set_aside('core:not_owner', 'projects', p_project) then raise exception 'ERR_FORBIDDEN: [core:not_owner] only the organization owner runs a recovery import' using errcode = 'P0001'; end if;
  end if;
  perform 1 from projects where id = p_project;
  if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;

  -- the archive: a project archive, manifest v1, of this project
  if p_archive is null or jsonb_typeof(p_archive) <> 'object' or jsonb_typeof(p_archive -> 'manifest') is distinct from 'object' then
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: the archive has no manifest' using errcode = 'P0001';
  end if;
  -- the archive's size: at most c_max_bytes of JSON (PR #363 review 6446387074 finding 7)
  if octet_length(p_archive::text) > c_max_bytes then
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: the archive is larger than % bytes of JSON, the most a recovery import takes', c_max_bytes using errcode = 'P0001';
  end if;
  m := p_archive -> 'manifest';
  v_files := coalesce(p_archive -> 'files', '{}'::jsonb); v_hist := coalesce(p_archive -> 'history', '[]'::jsonb); v_objs := coalesce(p_archive -> 'objects', '{}'::jsonb);
  if jsonb_typeof(v_files) <> 'object' or jsonb_typeof(v_hist) <> 'array' or jsonb_typeof(v_objs) <> 'object' or jsonb_typeof(v_map) <> 'object' then
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: files and objects are objects by path, history is a list, the identity map is an object' using errcode = 'P0001';
  end if;
  if m ->> 'kind' is distinct from 'project-archive' then
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: only a project archive is recovered here (not a general importer); this is a %', coalesce(m ->> 'kind', 'file of no kind') using errcode = 'P0001';
  end if;
  if m ->> 'schemaVersion' is distinct from '1.0.0' then
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: manifest schema version % is not supported here (1.0.0)', coalesce(m ->> 'schemaVersion', '(none)') using errcode = 'P0001';
  end if;
  if jsonb_typeof(coalesce(m -> 'extensions', '{}'::jsonb)) <> 'object' then
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: manifest extensions are an object' using errcode = 'P0001';
  end if;
  for k, v in select key, value from jsonb_each(coalesce(m -> 'extensions', '{}'::jsonb)) loop
    -- any value of required other than false or null is required: the string "true" too (finding 12)
    if jsonb_typeof(v) = 'object' and coalesce(v -> 'required', 'null'::jsonb) not in ('false'::jsonb, 'null'::jsonb) then
      raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: required extension % is unknown to this installation; the archive can be read but not imported', k using errcode = 'P0001';
    end if;
  end loop;
  if coalesce(m #>> '{project,id}', '') !~ c_uuid or coalesce(m #>> '{export,id}', '') !~ c_uuid then
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: the manifest names its project and its export by id' using errcode = 'P0001';
  end if;
  if (m #>> '{project,id}')::uuid <> p_project then
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: the archive is of another project (%); a recovery import restores an archive into its own project only', m #>> '{project,id}' using errcode = 'P0001';
  end if;
  -- the trace and the history files have the names the export writes: a manifest cannot point them at another entry (finding 11)
  if coalesce(m ->> 'trace', 'trace.json') <> 'trace.json' or coalesce(m ->> 'history', 'history.ndjson') <> 'history.ndjson' then
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: the manifest names its trace trace.json and its history history.ndjson, as the export writes them' using errcode = 'P0001';
  end if;
  v_export := (m #>> '{export,id}')::uuid; v_msha := canonical_sha256(m);

  -- duplicates: one import per archive and project (serialized per project)
  perform pg_advisory_xact_lock(hashtextextended('recovery-import:' || p_project, 0));
  v_resp := replay(p_request_id, 'import_project_archive', p_actor); if v_resp is not null then return v_resp; end if;   -- a second copy of this request that waited here gets the first answer
  if exists (select 1 from recovery_imports where project_id = p_project and (export_id = v_export or manifest_sha256 = v_msha)) then
    if not god_set_aside('sdd:archive_imported', 'projects', p_project) then raise exception 'ERR_CONFLICT: [sdd:archive_imported] This is refused because this archive was already imported into this project. Nothing needs to be done. Detail: this archive (export %) was already imported into this project', v_export using errcode = 'P0001'; end if;
  end if;

  -- provenance: the export recorded here with this manifest, or an origin S states
  select * into ex from exports where id = v_export;
  if found then
    if ex.kind <> 'project-archive' or ex.project_id <> p_project or ex.manifest_sha256 <> v_msha then
      raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: the manifest differs from the export recorded here under its id %; it is not that export', v_export using errcode = 'P0001';
    end if;
    v_prov := 'recorded-export';
  elsif v_origin is null then
    if not god_set_aside('sdd:provenance_missing', 'projects', p_project) then raise exception 'ERR_UNPROCESSABLE: [sdd:provenance_missing] This is refused because the archive''s export is not recorded here. State where the archive came from. Detail: no trusted provenance: export % is not recorded in this installation; state where the archive came from', v_export using errcode = 'P0001'; end if;
  else
    v_prov := 'operator-confirmed';
  end if;
  if v_origin is not null and (length(v_origin) > 500 or v_origin ~ '[\r\n]') then
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: the origin is one line of at most 500 characters' using errcode = 'P0001';
  end if;

  -- completeness report
  v_missing := m #> '{completeness,missing}';
  if jsonb_typeof(v_missing) is distinct from 'array' or jsonb_typeof(m #> '{completeness,complete}') is distinct from 'boolean'
     or exists (select 1 from jsonb_array_elements(v_missing) x where jsonb_typeof(x) <> 'string') then
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: the manifest has no completeness report (complete, missing)' using errcode = 'P0001';
  end if;
  v_complete := jsonb_array_length(v_missing) = 0;
  if (m #>> '{completeness,complete}')::boolean <> v_complete then
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: the completeness flag contradicts the list of missing objects' using errcode = 'P0001';
  end if;

  -- identity map: archive actor id -> an admitted user here
  for k, v in select key, value from jsonb_each(v_map) loop
    if jsonb_typeof(v) <> 'string' or v #>> '{}' !~ c_uuid or not is_admitted((v #>> '{}')::uuid) then
      if not god_set_aside('sdd:person_not_admitted', 'projects', p_project) then raise exception 'ERR_UNPROCESSABLE: [sdd:person_not_admitted] This is refused because the person named must be an admitted person, not an agent or service identity. Name an admitted person. Detail: identity map: % is not an admitted user here', coalesce(v #>> '{}', 'null') using errcode = 'P0001'; end if;
    end if;
  end loop;

  -- records: each file against its manifest digest, or declared missing
  if jsonb_typeof(m -> 'records') is distinct from 'array' then
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: the manifest lists no records' using errcode = 'P0001';
  end if;
  -- each list finds its first repeated item with one window query, not item by item (review 1a L-1). The loop raises it at
  -- its own place, after the shape check of that item, so the codes and the order of the refusals stay as before (review 2 L-1)
  select min(o) into v_dup from (select o, row_number() over (partition by x ->> 'path' order by o) as n
                                   from jsonb_array_elements(m -> 'records') with ordinality t(x, o) where x ->> 'path' is not null) q where n > 1;
  for r, v_ord in select x, o from jsonb_array_elements(m -> 'records') with ordinality t(x, o) loop
    if jsonb_typeof(r) <> 'object' or coalesce(r ->> 'type', '') not in ('package_revision', 'decision', 'review', 'draft_version', 'independent_review')
       or coalesce(r ->> 'id', '') !~ c_uuid or coalesce(r ->> 'sha256', '') !~ c_sha
       or r ->> 'path' is distinct from 'records/' || (r ->> 'type') || 's/' || (r ->> 'id') || '.json' then
      raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: a manifest record is not a package revision, decision, review, independent review or draft version with id, path and digest: %', left(r::text, 200) using errcode = 'P0001';
    end if;
    if v_ord = v_dup then
      raise exception 'ERR_CONFLICT: [sdd:invariant] This would break an internal invariant of the records, which no act changes: record % is listed twice', left(r ->> 'path', 200) using errcode = 'P0001';
    end if;
    v_seq := v_seq + 1; v_body := null; v_actor := null;
    if v_files ? (r ->> 'path') then
      v_body := v_files -> (r ->> 'path');
      -- a record file is a JSON object: a scalar or an array is a named refusal, never an internal error (PR #363 review 6446637307 low 3)
      if jsonb_typeof(v_body) <> 'object' then
        raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: record file % is not a JSON object', r ->> 'path' using errcode = 'P0001';
      end if;
      if canonical_sha256(v_body) <> r ->> 'sha256' then
        raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: record file % does not match its manifest digest', r ->> 'path' using errcode = 'P0001';
      end if;
      v_here := case r ->> 'type'
        when 'package_revision' then (select content_sha256 from package_revisions where id = (r ->> 'id')::uuid and project_id = p_project)
        -- a decision or review row is compared on the fields the archived file carries: a column added after the export does not make it differ
        when 'decision' then (select canonical_sha256((select jsonb_object_agg(key, value) from jsonb_each(to_jsonb(d)) where v_body ? key))
                                from decisions d where d.id = (r ->> 'id')::uuid and d.project_id = p_project
                                 and not exists (select 1 from jsonb_object_keys(v_body) f where not to_jsonb(d) ? f))
        when 'review' then (select canonical_sha256((select jsonb_object_agg(key, value) from jsonb_each(to_jsonb(rv)) where v_body ? key))
                              from reviews rv where rv.id = (r ->> 'id')::uuid and rv.project_id = p_project
                               and not exists (select 1 from jsonb_object_keys(v_body) f where not to_jsonb(rv) ? f))
        -- 0127 (REQ-TEAM-06): an independent review is compared as a review is
        when 'independent_review' then (select canonical_sha256((select jsonb_object_agg(key, value) from jsonb_each(to_jsonb(ir)) where v_body ? key))
                              from independent_reviews ir where ir.id = (r ->> 'id')::uuid and ir.project_id = p_project
                               and not exists (select 1 from jsonb_object_keys(v_body) f where not to_jsonb(ir) ? f))
        when 'draft_version' then (select content_sha256 from draft_versions where id = (r ->> 'id')::uuid and project_id = p_project) end;
      -- a row of this project whose fields differ from the file's keys (an extra key, or {}) differs: it is not a claim (low 1 of
      -- PR #363 review 6446725506)
      v_exists := case r ->> 'type'
        when 'decision' then exists (select 1 from decisions where id = (r ->> 'id')::uuid and project_id = p_project)
        when 'review' then exists (select 1 from reviews where id = (r ->> 'id')::uuid and project_id = p_project)
        when 'independent_review' then exists (select 1 from independent_reviews where id = (r ->> 'id')::uuid and project_id = p_project)
        else v_here is not null end;
      if v_here = r ->> 'sha256' then v_status := 'held';
      elsif v_here is not null or v_exists then v_status := 'differs';
      else
        select c.sha256 into v_prior from recovery_claims c
         where c.project_id = p_project and c.kind = 'record' and c.record_type = r ->> 'type' and c.record_id = r ->> 'id' and c.body is not null limit 1;
        if not found then v_status := 'claim';
        elsif v_prior.sha256 = r ->> 'sha256' then v_status := 'claimed-before';
        else raise exception 'ERR_CONFLICT: [sdd:invariant] This would break an internal invariant of the records, which no act changes: record % was imported before with other content', r ->> 'path' using errcode = 'P0001';
        end if;
      end if;
      v_actor := case r ->> 'type' when 'decision' then v_body ->> 'actor_id' when 'review' then v_body ->> 'reviewer_id' when 'independent_review' then v_body ->> 'recorded_by' end;
      -- one id spelling: the actor of a record body is a lower-case id or none (low 2 of PR #363 review 6446725506)
      if v_actor is not null and v_actor !~ c_uuid then
        raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: record file % names its actor by a value that is not a lower-case id', r ->> 'path' using errcode = 'P0001';
      end if;
    elsif v_missing ? (r ->> 'id') or v_missing ? (r ->> 'path') then
      v_status := 'missing';
    else
      raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: record % is missing and not declared missing', r ->> 'path' using errcode = 'P0001';
    end if;
    n_rec := jsonb_set(n_rec, array[replace(v_status, '-', '_')], to_jsonb((n_rec ->> replace(v_status, '-', '_'))::int + 1));
    v_claims := array_append(v_claims, jsonb_build_object('seq', v_seq, 'kind', 'record', 'record_type', r ->> 'type', 'record_id', r ->> 'id', 'path', r ->> 'path',
                                               'sha256', r ->> 'sha256', 'body', v_body, 'claimed_actor', v_actor, 'status', v_status));
  end loop;
  select f into k from jsonb_object_keys(v_files) f
    where f <> 'trace.json' and f not in (select x ->> 'path' from jsonb_array_elements(m -> 'records') x where x ->> 'path' is not null) limit 1;
  if found then
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: file % is not listed in the manifest', left(k, 200) using errcode = 'P0001';
  end if;

  -- attachments: held here by hash, or carried with matching bytes, or declared missing
  if jsonb_typeof(coalesce(m -> 'attachments', '[]'::jsonb)) <> 'array' then
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: manifest attachments are a list' using errcode = 'P0001';
  end if;
  select min(o) into v_dup from (select o, row_number() over (partition by x ->> 'sha256' order by o) as n
                                   from jsonb_array_elements(coalesce(m -> 'attachments', '[]'::jsonb)) with ordinality t(x, o) where x ->> 'sha256' is not null) q where n > 1;
  for r, v_ord in select x, o from jsonb_array_elements(coalesce(m -> 'attachments', '[]'::jsonb)) with ordinality t(x, o) loop
    if jsonb_typeof(r) <> 'object' or coalesce(r ->> 'sha256', '') !~ c_sha or r ->> 'path' is distinct from 'objects/' || (r ->> 'sha256')
       or jsonb_typeof(r -> 'present') is distinct from 'boolean' then
      raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: a manifest attachment is not an object digest with its path and presence, listed once: %', left(r::text, 200) using errcode = 'P0001';
    end if;
    if v_ord = v_dup then
      raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: a manifest attachment is not an object digest with its path and presence, listed once: %', left(r::text, 200) using errcode = 'P0001';
    end if;
    v_seq := v_seq + 1;
    if (r ->> 'present')::boolean then
      if v_objs ? (r ->> 'path') and v_objs ->> (r ->> 'path') is distinct from r ->> 'sha256' then
        raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: attachment % does not match the digest of its bytes in the archive', r ->> 'sha256' using errcode = 'P0001';
      end if;
      -- held by this project: an object of another project only is not held here (finding 9)
      if exists (select 1 from objects o join object_bindings b on b.sha256 = o.sha256
                  where o.sha256 = r ->> 'sha256' and b.project_id = p_project and b.tombstoned_at is null) then v_status := 'held';
      elsif v_objs ? (r ->> 'path') then v_status := 'bytes-verified';
      else raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: attachment % is marked present but its bytes are missing and not declared missing', r ->> 'sha256' using errcode = 'P0001';
      end if;
    elsif v_missing ? (r ->> 'sha256') then v_status := 'missing';
    else raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: attachment % is marked absent but not declared missing', r ->> 'sha256' using errcode = 'P0001';
    end if;
    n_att := jsonb_set(n_att, array[replace(v_status, '-', '_')], to_jsonb((n_att ->> replace(v_status, '-', '_'))::int + 1));
    v_claims := array_append(v_claims, jsonb_build_object('seq', v_seq, 'kind', 'attachment', 'path', r ->> 'path', 'sha256', r ->> 'sha256', 'status', v_status));
  end loop;
  select x into k from jsonb_array_elements_text(v_missing) x
    where x not in (select a ->> 'sha256' from jsonb_array_elements(coalesce(m -> 'attachments', '[]'::jsonb)) a where a ->> 'sha256' is not null)
      and x not in (select y ->> 'path' from jsonb_array_elements(m -> 'records') y where y ->> 'path' is not null)
      and x not in (select y ->> 'id' from jsonb_array_elements(m -> 'records') y where y ->> 'id' is not null) limit 1;
  if found then
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: the completeness report lists % as missing, which the manifest does not list', left(k, 200) using errcode = 'P0001';
  end if;

  -- history: each event once, agreeing with this installation's log and with earlier imports
  select min(o) into v_dup from (select o, row_number() over (partition by x ->> 'request_id' order by o) as n
                                   from jsonb_array_elements(v_hist) with ordinality t(x, o) where x ->> 'request_id' is not null) q where n > 1;
  for r, v_ord in select x, o from jsonb_array_elements(v_hist) with ordinality t(x, o) loop
    if jsonb_typeof(r) <> 'object' or coalesce(r ->> 'request_id', '') !~ c_uuid or coalesce(btrim(r ->> 'operation'), '') = ''
       or length(r ->> 'operation') > 100 or (r ->> 'actor_id' is not null and r ->> 'actor_id' !~ c_uuid)
       or coalesce(r ->> 'at', '') !~ '^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(\.\d+)?([+-]\d{2}(:?\d{2})?|Z)$' then
      raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: a history event is not {at, operation, actor_id, request_id}: %', left(r::text, 200) using errcode = 'P0001';
    end if;
    v_rid := (r ->> 'request_id')::uuid;
    -- a time the pattern admits but the calendar does not (2026-02-30, 25:00) is a named refusal, not an internal error
    -- (PR #363 review 6446387074 low 6)
    begin v_at := (r ->> 'at')::timestamptz;
    exception when data_exception then   -- 22008 out of range, 22009 an offset such as +99:00, 22007 a format the pattern let through
      raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: a history event''s time is not a real time: %', left(r ->> 'at', 40) using errcode = 'P0001';
    end;
    if v_ord = v_dup then
      raise exception 'ERR_CONFLICT: [sdd:invariant] This would break an internal invariant of the records, which no act changes: event % is listed twice in the history (duplicate event)', v_rid using errcode = 'P0001';
    end if;
    v_seq := v_seq + 1;
    select operation, actor_id, project_id into v_log from request_log where request_id = v_rid;
    -- finding 5: an event that this installation logged for another project, or for no project (an organization request), is
    -- refused. The log names the project of the request. The export reads its history from the project's draft versions and
    -- decisions, so these rows also prove the project. A GOD act can delete a draft and its draft_versions row (review 1a H-1).
    -- The log row stays, so the event of a deleted draft is still present.
    if found and v_log.project_id is distinct from p_project
       and not (exists (select 1 from draft_versions where request_id = v_rid and project_id = p_project)
                or exists (select 1 from decisions where request_id = v_rid and project_id = p_project)) then
      raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: event % is a request of this installation outside this project', v_rid using errcode = 'P0001';
    end if;
    if found then
      if v_log.operation is distinct from r ->> 'operation' or v_log.actor_id::text is distinct from r ->> 'actor_id' then
        raise exception 'ERR_CONFLICT: [sdd:invariant] This would break an internal invariant of the records, which no act changes: event % contradicts this installation''s log', v_rid using errcode = 'P0001';
      end if;
      v_status := 'present';
    else
      select operation, claimed_actor into v_prior from recovery_claims where project_id = p_project and kind = 'event' and request_id = v_rid limit 1;
      if not found then v_status := 'claim';
      elsif v_prior.operation = r ->> 'operation' and v_prior.claimed_actor is not distinct from r ->> 'actor_id' then v_status := 'claimed-before';
      else raise exception 'ERR_CONFLICT: [sdd:invariant] This would break an internal invariant of the records, which no act changes: event % was imported before as another operation or actor', v_rid using errcode = 'P0001';
      end if;
    end if;
    n_ev := jsonb_set(n_ev, array[replace(v_status, '-', '_')], to_jsonb((n_ev ->> replace(v_status, '-', '_'))::int + 1));
    v_claims := array_append(v_claims, jsonb_build_object('seq', v_seq, 'kind', 'event', 'operation', r ->> 'operation', 'request_id', v_rid, 'claimed_at', v_at,
                                               'claimed_actor', r ->> 'actor_id', 'status', v_status));
  end loop;

  -- identity mapping: the identity map, else the same id when the export is recorded here and the id is an admitted user.
  -- The map names only actors of this archive; an actor this installation knows maps to itself or not at all, and any other maps to
  -- a different admitted user who is not also an actor of the archive, so no claim is relabelled onto someone else (review medium 1).
  for v_actor in select distinct a from (
      select x ->> 'claimed_actor' a from unnest(v_claims) x union all select m #>> '{export,actor}') s where a is not null loop
    v_actors := v_actors || jsonb_build_object(v_actor, 'null'::jsonb);
  end loop;
  for k, v in select key, value from jsonb_each(v_map) loop
    if not v_actors ? k then
      raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: identity map: % is not an actor of this archive', left(k, 100) using errcode = 'P0001';
    end if;
    if v #>> '{}' = k then continue; end if;   -- confirming an id as itself relabels nobody
    if exists (select 1 from users where id::text = k) then
      raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: identity map: % is a user of this installation and keeps its own id', k using errcode = 'P0001';
    end if;
    if v_actors ? (v #>> '{}') then
      raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: identity map: % is itself an actor of this archive; two actors cannot become one user', v #>> '{}' using errcode = 'P0001';
    end if;
  end loop;
  if (select count(distinct value) from jsonb_each(v_map)) <> (select count(*) from jsonb_each(v_map)) then
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: identity map: two archive actors map to the same user' using errcode = 'P0001';
  end if;
  for v_actor in select key from jsonb_each(v_actors) loop
    v_actors := v_actors || jsonb_build_object(v_actor, case
      when v_map ? v_actor then v_map -> v_actor
      when v_prov = 'recorded-export' and v_actor ~ c_uuid and is_admitted(v_actor::uuid) then to_jsonb(v_actor)
      else 'null'::jsonb end);
  end loop;

  v_resp := jsonb_build_object('status', 'imported', 'import_id', v_import, 'project_id', p_project, 'export_id', v_export, 'manifest_sha256', v_msha,
    'provenance', v_prov, 'complete', v_complete, 'records', n_rec, 'events', n_ev, 'attachments', n_att,
    'actors', jsonb_build_object(
      'mapped', coalesce((select jsonb_agg(key order by key) from jsonb_each(v_actors) where value <> 'null'::jsonb), '[]'::jsonb),
      'unmapped', coalesce((select jsonb_agg(key order by key) from jsonb_each(v_actors) where value = 'null'::jsonb), '[]'::jsonb)),
    'note', 'Imported assertions are claims: they grant no permission, role, approval or verdict here (REQ-EXP-04).');
  insert into recovery_imports (id, project_id, export_id, manifest, manifest_sha256, provenance, origin, identity_map, summary, complete, imported_by, request_id)
    values (v_import, p_project, v_export, m, v_msha, v_prov, v_origin, v_actors, v_resp, v_complete, p_actor, p_request_id);
  insert into recovery_claims (import_id, project_id, seq, kind, record_type, record_id, path, sha256, body, operation, request_id, claimed_at, claimed_actor, mapped_user_id, status)
    select v_import, p_project, (x ->> 'seq')::int, x ->> 'kind', x ->> 'record_type', x ->> 'record_id', x ->> 'path', x ->> 'sha256',
           case when jsonb_typeof(x -> 'body') = 'null' then null else x -> 'body' end, x ->> 'operation', (x ->> 'request_id')::uuid,
           (x ->> 'claimed_at')::timestamptz, x ->> 'claimed_actor', (v_actors ->> (x ->> 'claimed_actor'))::uuid, x ->> 'status'
      from unnest(v_claims) x;
  return log_and_return(p_request_id, 'import_project_archive', p_actor, v_resp);
end $function$;

CREATE OR REPLACE FUNCTION public.apply_adapter_migration(p_project uuid, p_adapter text, p_to text, p_report_sha256 text, p_probe jsonb, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_cfg jsonb; m adapter_migrations; v_gen integer;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'apply_adapter_migration', p_actor); if v_resp is not null then return v_resp; end if;
  if not is_current_approver(p_project, p_actor) then if not god_set_aside('sdd:not_approver', 'projects', p_project) then raise exception 'ERR_FORBIDDEN: [sdd:not_approver] This is refused because only the project''s designated approver does this. Ask the approver, or ask the organization owner to appoint a new approver. Detail: only the designated approver migrates project adapters' using errcode = 'P0001'; end if; end if;
  perform pg_advisory_xact_lock(hashtextextended('adapter:' || p_project || ':' || p_adapter, 0));
  v_resp := replay(p_request_id, 'apply_adapter_migration', p_actor); if v_resp is not null then return v_resp; end if;   -- a second copy of this request that waited here gets the first answer
  v_cfg := adapter_config(p_project, p_adapter);
  select * into m from adapter_migrations where project_id = p_project and adapter = p_adapter order by seq desc limit 1;
  -- No migration record at all is a fact of the data. No act sets it aside. A record in another step is the rule (review of 7977ca3a9, M-1).
  if not found then raise exception 'ERR_UNPROCESSABLE: [sdd:dry_run_missing] This is refused because no successful dry-run is recorded for this migration. Dry-run first. Detail: no dry-run recorded for this migration; dry-run first (REQ-ADP-06)' using errcode = 'P0001'; end if;
  if m.step not in ('dry_run', 'failed') then if not god_set_aside('sdd:dry_run_missing', 'projects', p_project) then raise exception 'ERR_UNPROCESSABLE: [sdd:dry_run_missing] This is refused because no successful dry-run is recorded for this migration. Dry-run first. Detail: no dry-run recorded for this migration; dry-run first (REQ-ADP-06)' using errcode = 'P0001'; end if; end if;
  if m.step = 'failed' then if not god_set_aside('sdd:dry_run_missing', 'projects', p_project) then raise exception 'ERR_UNPROCESSABLE: [sdd:dry_run_missing] This is refused because no successful dry-run is recorded for this migration. Dry-run first. Detail: the latest dry-run failed; the current configuration stays (REQ-ADP-06)' using errcode = 'P0001'; end if; end if;
  if m.to_version is distinct from p_to or m.report_sha256 is distinct from p_report_sha256 then
    if not god_set_aside('sdd:dry_run_stale', 'projects', p_project) then raise exception 'ERR_STALE: [sdd:dry_run_stale] This is refused because the configuration or the dry-run changed after the dry-run was recorded. Dry-run again. Detail: this is not the latest recorded dry-run (target or report digest differs)' using errcode = 'P0001'; end if;
  end if;
  if m.config_generation is distinct from (v_cfg->>'generation')::integer or m.from_version is distinct from v_cfg->>'adapter_version' then
    if not god_set_aside('sdd:dry_run_stale', 'projects', p_project) then raise exception 'ERR_STALE: [sdd:dry_run_stale] This is refused because the configuration or the dry-run changed after the dry-run was recorded. Dry-run again. Detail: the configuration changed since the dry-run; dry-run again' using errcode = 'P0001'; end if;
  end if;
  if p_probe is null or jsonb_typeof(p_probe->'compatible') <> 'boolean' or not (p_probe->>'compatible')::boolean or (p_probe->>'adapterVersion') is distinct from p_to then
    if not god_set_aside('sdd:adapter_incompatible', 'projects', p_project) then raise exception 'ERR_UNPROCESSABLE: [sdd:adapter_incompatible] This is refused because the toolkit export is not compatible with the declared configuration. Change the configuration or the version. Detail: version % is not compatible with the declared configuration; the current configuration stays', p_to using errcode = 'P0001'; end if;
  end if;
  v_gen := (v_cfg->>'generation')::integer + 1;
  insert into adapter_configs (project_id, adapter, generation, enabled, declared, probe, adapter_version, actor_id, request_id)
    values (p_project, p_adapter, v_gen, (v_cfg->>'enabled')::boolean, v_cfg->'declared', p_probe, p_to, p_actor, gen_random_uuid());
  insert into adapter_migrations (project_id, adapter, step, from_version, to_version, config_generation, report, report_sha256, actor_id, request_id)
    values (p_project, p_adapter, 'applied', m.from_version, p_to, v_gen, jsonb_build_object('dry_run', m.id), m.report_sha256, p_actor, p_request_id);
  return log_and_return(p_request_id, 'apply_adapter_migration', p_actor, jsonb_build_object('status', 'applied', 'adapter', p_adapter, 'from_version', m.from_version,
    'to_version', p_to, 'generation', v_gen, 'backup_generation', v_gen - 1));
end $function$;

CREATE OR REPLACE FUNCTION public.rollback_adapter_migration(p_project uuid, p_adapter text, p_probe jsonb, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_cfg jsonb; m adapter_migrations; v_gen integer;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'rollback_adapter_migration', p_actor); if v_resp is not null then return v_resp; end if;
  if not is_current_approver(p_project, p_actor) then if not god_set_aside('sdd:not_approver', 'projects', p_project) then raise exception 'ERR_FORBIDDEN: [sdd:not_approver] This is refused because only the project''s designated approver does this. Ask the approver, or ask the organization owner to appoint a new approver. Detail: only the designated approver migrates project adapters' using errcode = 'P0001'; end if; end if;
  perform pg_advisory_xact_lock(hashtextextended('adapter:' || p_project || ':' || p_adapter, 0));
  v_resp := replay(p_request_id, 'rollback_adapter_migration', p_actor); if v_resp is not null then return v_resp; end if;   -- a second copy of this request that waited here gets the first answer
  v_cfg := adapter_config(p_project, p_adapter);
  select * into m from adapter_migrations where project_id = p_project and adapter = p_adapter and step in ('applied', 'rolled_back') order by seq desc limit 1;
  if not found or m.step <> 'applied' or m.to_version is distinct from v_cfg->>'adapter_version' then
    if not god_set_aside('sdd:no_migration', 'projects', p_project) then raise exception 'ERR_UNPROCESSABLE: [sdd:no_migration] This is refused because there is no applied migration to roll back. Nothing needs to be done. Detail: no applied migration to roll back for the pinned version' using errcode = 'P0001'; end if;
  end if;
  if p_probe is null or (p_probe->>'adapterVersion') is distinct from m.from_version then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: probe of the previous version is required' using errcode = 'P0001'; end if;
  v_gen := (v_cfg->>'generation')::integer + 1;
  insert into adapter_configs (project_id, adapter, generation, enabled, declared, probe, adapter_version, actor_id, request_id)
    values (p_project, p_adapter, v_gen, (v_cfg->>'enabled')::boolean, v_cfg->'declared', p_probe, m.from_version, p_actor, gen_random_uuid());
  insert into adapter_migrations (project_id, adapter, step, from_version, to_version, config_generation, report, report_sha256, actor_id, request_id)
    values (p_project, p_adapter, 'rolled_back', m.to_version, m.from_version, v_gen, jsonb_build_object('applied', m.id), m.report_sha256, p_actor, p_request_id);
  return log_and_return(p_request_id, 'rollback_adapter_migration', p_actor, jsonb_build_object('status', 'rolled_back', 'adapter', p_adapter,
    'from_version', m.to_version, 'to_version', m.from_version, 'generation', v_gen));
end $function$;

CREATE OR REPLACE FUNCTION public.set_adapter_config(p_project uuid, p_adapter text, p_enabled boolean, p_declared jsonb, p_actor uuid, p_request_id uuid, p_probe jsonb DEFAULT NULL::jsonb, p_adapter_version text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_gen integer; v_pin text; c adapter_configs;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'set_adapter_config', p_actor); if v_resp is not null then return v_resp; end if;
  if not is_current_approver(p_project, p_actor) then if not god_set_aside('sdd:not_approver', 'projects', p_project) then raise exception 'ERR_FORBIDDEN: [sdd:not_approver] This is refused because only the project''s designated approver does this. Ask the approver, or ask the organization owner to appoint a new approver. Detail: only the designated approver manages project adapters (U-04)' using errcode = 'P0001'; end if; end if;
  if p_adapter is null or p_adapter not in ('speckit', 'openspec') then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: adapter must be speckit or openspec (catalog)' using errcode = 'P0001'; end if;
  if p_enabled is null then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: enabled is required' using errcode = 'P0001'; end if;
  if p_declared is not null and jsonb_typeof(p_declared) <> 'object' then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: declared must be an object' using errcode = 'P0001'; end if;
  if p_probe is not null and (jsonb_typeof(p_probe) <> 'object' or jsonb_typeof(p_probe->'compatible') <> 'boolean') then
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: probe must be an object with a boolean compatible' using errcode = 'P0001';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('adapter:' || p_project || ':' || p_adapter, 0));
  v_resp := replay(p_request_id, 'set_adapter_config', p_actor); if v_resp is not null then return v_resp; end if;   -- a second copy of this request that waited here gets the first answer
  v_pin := adapter_config(p_project, p_adapter)->>'adapter_version';
  if v_pin is not null and p_adapter_version is not null and p_adapter_version <> v_pin then
    if not god_set_aside('sdd:adapter_pinned', 'projects', p_project) then raise exception 'ERR_UNPROCESSABLE: [sdd:adapter_pinned] This is refused because the project is pinned to another toolkit export version; a version changes only through a migration. Dry-run a migration first. Detail: % is pinned to adapter version %; changing it is a migration — dry-run first (REQ-ADP-06)', p_adapter, v_pin using errcode = 'P0001'; end if;
  end if;
  -- the same settings as the newest generation: the answer is that generation, nothing is written, and no projection goes stale
  select * into c from adapter_configs where project_id = p_project and adapter = p_adapter order by generation desc limit 1;
  if found and c.enabled = p_enabled and c.declared = coalesce(p_declared, '{}'::jsonb) and c.probe is not distinct from p_probe
     and c.adapter_version is not distinct from coalesce(v_pin, p_adapter_version) then
    return jsonb_build_object('status', 'unchanged', 'project_id', p_project, 'adapter', p_adapter,
      'enabled', c.enabled, 'generation', c.generation, 'probe', c.probe, 'adapter_version', c.adapter_version);
  end if;
  select coalesce(max(generation), 0) + 1 into v_gen from adapter_configs where project_id = p_project and adapter = p_adapter;
  insert into adapter_configs (project_id, adapter, generation, enabled, declared, probe, adapter_version, actor_id, request_id)
    values (p_project, p_adapter, v_gen, p_enabled, coalesce(p_declared, '{}'::jsonb), p_probe, coalesce(v_pin, p_adapter_version), p_actor, p_request_id);
  return log_and_return(p_request_id, 'set_adapter_config', p_actor, jsonb_build_object('status', 'configured', 'project_id', p_project, 'adapter', p_adapter,
    'enabled', p_enabled, 'generation', v_gen, 'probe', p_probe, 'adapter_version', coalesce(v_pin, p_adapter_version)));
end $function$;

CREATE OR REPLACE FUNCTION public.stage_attachment(p_project uuid, p_sha256 text, p_size bigint, p_mime text, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_id uuid := gen_random_uuid(); v_path text; v_exp timestamptz;
begin
  perform maintenance_guard();
  if p_project is null or not is_current_member(p_project, p_actor) then if not god_set_aside('C-06-membership', 'projects', p_project) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;
  v_resp := attachment_replay(p_request_id, p_actor, 'stage_attachment'); if v_resp is not null then return v_resp; end if;
  perform pg_advisory_xact_lock(hashtextextended('uploads:' || p_project || ':' || p_actor, 0));
  v_resp := attachment_replay(p_request_id, p_actor, 'stage_attachment'); if v_resp is not null then return v_resp; end if;   -- a second copy of this request that waited here gets the first answer
  if (select count(*) from object_uploads where project_id = p_project and created_by = p_actor and status = 'staged' and expires_at > now()) >= 20 then
    if not god_set_aside('sdd:upload_limit', 'projects', p_project) then raise exception 'ERR_UNPROCESSABLE: [sdd:upload_limit] This is refused because a member has at most 20 open upload intents in a project. Bind some, or let them expire. Detail: at most 20 open upload intents per member and project; bind or let some expire first' using errcode = 'P0001'; end if;
  end if;
  if p_sha256 is null or p_sha256 !~ '^[0-9a-f]{64}$' then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: sha256 must be 64 lowercase hex characters' using errcode = 'P0001'; end if;
  if p_size is null or p_size < 1 then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: size must be at least 1 byte' using errcode = 'P0001'; end if;
  if p_size > 104857600 then if not god_set_aside('sdd:attachment_too_large', 'projects', p_project) then raise exception 'ERR_UNPROCESSABLE: [sdd:attachment_too_large] This is refused because an attachment is at most 100 MB. Use a smaller file. Detail: an attachment is at most 100 MB (104857600 bytes)' using errcode = 'P0001'; end if; end if;
  if p_mime is null or not attachment_mime_allowed(p_mime) then
    if not god_set_aside('sdd:attachment_type', 'projects', p_project) then raise exception 'ERR_UNPROCESSABLE: [sdd:attachment_type] This is refused because this attachment type is not allowed. Use an allowed type. Detail: attachment type % is not allowed', coalesce(p_mime, '(none)') using errcode = 'P0001'; end if;
  end if;
  if exists (select 1 from object_bindings b where b.sha256 = p_sha256 and b.project_id = p_project and b.tombstoned_at is null) then
    return log_and_return(p_request_id, 'stage_attachment', p_actor, jsonb_build_object('status', 'already_bound', 'project_id', p_project, 'sha256', p_sha256));
  end if;
  -- One path per upload intent, under the project folder and named by the random intent id: two stagers of one digest never
  -- share a path, so nobody can pre-claim, block or overwrite another member's upload (signed upload URLs never upsert).
  v_path := 'evidence/' || p_project || '/' || p_sha256 || '/' || v_id;
  insert into object_uploads (id, project_id, sha256, size_bytes, mime, storage_path, request_id, created_by)
    values (v_id, p_project, p_sha256, p_size, p_mime, v_path, p_request_id, p_actor) returning expires_at into v_exp;
  return log_and_return(p_request_id, 'stage_attachment', p_actor, jsonb_build_object('status', 'staged', 'upload_id', v_id, 'project_id', p_project,
    'sha256', p_sha256, 'size_bytes', p_size, 'mime', p_mime, 'storage_path', v_path, 'expires_at', v_exp));
end $function$;

CREATE OR REPLACE FUNCTION public.set_full_separation(p_required boolean, p_actor uuid, p_request_id uuid, p_channel text DEFAULT 'session'::text)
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
  v_resp := replay(p_request_id, 'set_full_separation', p_actor); if v_resp is not null then return v_resp; end if;   -- a second copy of this request that waited here gets the first answer
  v_current := coalesce((select required from separation_settings order by effective_from desc limit 1), false);
  if v_current = p_required then
    return jsonb_build_object('status', 'unchanged', 'required', p_required);   -- writes nothing (ADR-013 point 8)
  end if;
  insert into separation_settings (required, set_by, request_id) values (p_required, p_actor, p_request_id) returning * into s;
  return log_and_return(p_request_id, 'set_full_separation', p_actor,
    jsonb_build_object('status', 'set', 'required', s.required, 'effective_from', s.effective_from));
end $function$;

CREATE OR REPLACE FUNCTION public.set_module_state(p_module text, p_state text, p_actor uuid, p_request_id uuid, p_channel text DEFAULT 'session'::text)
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
  v_resp := replay(p_request_id, 'set_module_state', p_actor); if v_resp is not null then return v_resp; end if;   -- a second copy of this request that waited here gets the first answer
  v_current := module_state(p_module);   -- under the lock; ERR_NOT_FOUND for a module that is not switchable
  -- under the lock, so ordered against install_entitlement (ADR-018 point 3); no GOD act sets it aside (point 5)
  if p_state = 'on' then perform entitlement_refuse(p_module); end if;
  if v_current = p_state then
    return jsonb_build_object('status', 'unchanged', 'module', p_module, 'state', p_state);   -- writes nothing
  end if;
  insert into module_switches (module, state, set_by, request_id) values (p_module, p_state, p_actor, p_request_id) returning * into s;
  perform publish_event('core', 'module_switched', p_actor, s.id, module_record_sha256(s));   -- the core's event (0145, ADR-015 point 2)
  return log_and_return(p_request_id, 'set_module_state', p_actor,
    jsonb_build_object('status', 'set', 'module', s.module, 'state', s.state, 'set_at', s.set_at));
end $function$;

-- 2. A row lock that both copies take, or that only the first copy gets: the stored answer is read directly after it.

CREATE OR REPLACE FUNCTION public.create_inference_request(p_conversation uuid, p_profile uuid, p_operation text, p_prompt_version text, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_project uuid; v_draft uuid; v_version integer; v_draft_sha text; v_ctx jsonb; v_req jsonb; v_req_sha text;
        v_pid uuid; v_pname text; v_pruntime text; v_proute text; v_pmodel text; v_ppaid boolean; v_pcost numeric; v_penabled boolean; v_peligible boolean;
        v_status text; v_reason text; v_paused_reason text; v_job uuid; v_reservation jsonb; v_amount numeric := 0; v_key jsonb;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'create_inference_request', p_actor); if v_resp is not null then return v_resp; end if;
  select c.project_id, c.draft_id into v_project, v_draft from conversations c where c.id = p_conversation and c.status = 'open';
  if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  if not is_current_member(v_project, p_actor) then if not god_set_aside('C-06-membership', 'conversations', p_conversation) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;
  perform 1 from conversations where id = p_conversation for no key update;      -- one request in flight, also under concurrency (F-091)
  v_resp := replay(p_request_id, 'create_inference_request', p_actor); if v_resp is not null then return v_resp; end if;   -- a second copy of this request that waited here gets the first answer

  select d.current_version, v.content_sha256 into v_version, v_draft_sha from drafts d
    left join draft_versions v on v.draft_id = d.id and v.kind = 'accepted' and v.version = d.current_version where d.id = v_draft;
  -- context = this conversation's live selections only (REQ-AI-06); nothing unselected, nothing from other projects can be here
  select coalesce(jsonb_agg(jsonb_build_object('ref_type', ref_type, 'ref_id', ref_id, 'content_sha256', content_sha256) order by created_at), '[]'::jsonb)
    into v_ctx from context_selections where conversation_id = p_conversation and removed_at is null;

  if p_profile is null then   -- the approver's default for the project (0100, AC-06); none: refused below
    select profile_id into p_profile from project_profiles where project_id = v_project and is_default;
  end if;
  if p_profile is not null then
    select p.id, p.name, p.runtime, p.route_class, p.model_id, p.paid, p.est_cost_usd, p.enabled, (pp.project_id is not null)
      into v_pid, v_pname, v_pruntime, v_proute, v_pmodel, v_ppaid, v_pcost, v_penabled, v_peligible
      from profiles p left join project_profiles pp on pp.profile_id = p.id and pp.project_id = v_project where p.id = p_profile;
  end if;
  -- 0172 (DEC-468 A2): an agent account without GOD cannot claim a local job. This guard refuses the job, so it does not wait until it expires
  if v_pid is not null and v_proute <> 'cloud' and exists (select 1 from service_identities where user_id = p_actor and purpose = 'agent')
     and not is_current_god(p_actor, 'session') then
    if not god_set_aside('inference:agent_needs_god', 'conversations', p_conversation) then
      raise exception 'ERR_FORBIDDEN: [inference:agent_needs_god] A local AI job of an agent account runs only through a GOD act that the account holds.' using errcode = 'P0001';
    end if;
  end if;
  -- no attestation covers an agent or service identity, so its local job that needs one would never run (T-GOD02-05)
  if v_pid is not null and is_service_user(p_actor) and identity_job_unattested(v_pid) then
    if not god_set_aside('inference:identity_unattested', 'conversations', p_conversation) then
      raise exception 'ERR_FORBIDDEN: [inference:identity_unattested] A job that needs an attested workstation never runs on an agent or service identity.' using errcode = 'P0001';
    end if;
  end if;
  select inference_request_refusal(v_project, v_pid), (select paused_reason from project_settings where project_id = v_project)
    into v_reason, v_paused_reason;   -- the creation conditions, read again at hand-out and result (0105)
  -- T-GOD02-04c (DEC-403): each condition is a rule of its own, asked of god_set_aside in turn, so setting one aside never hides
  -- the next. A profile is set aside only when one is named: a job always names its profile
  if v_reason = 'paused' and god_set_aside('sdd:ai_paused', 'conversations', p_conversation) then
    v_reason := case when not exists (select 1 from profiles p join project_profiles pp on pp.profile_id = p.id and pp.project_id = v_project
                                       where p.id = v_pid and p.enabled) then 'profile_unavailable' end;
  end if;
  if v_reason = 'profile_unavailable' and v_pid is not null and god_set_aside('sdd:profile_unavailable', 'conversations', p_conversation) then
    v_reason := null;
  end if;
  if v_reason is null and v_proute = 'cloud' then   -- REQ-KEY-01: the source, chosen once, looked up from the profile (0117)
    v_key := cloud_key_choice(v_pid, p_actor);
    v_reason := case when v_key is null then 'key_unavailable' when v_key->>'state' = 'invalid' then 'key_invalid' end;
    -- a key marked invalid is tried again only by an act naming sdd:key_invalid; with no key there is nothing to send
    if v_reason = 'key_invalid' and god_set_aside('sdd:key_invalid', 'conversations', p_conversation) then v_reason := null; end if;
  end if;
  if v_reason is not null then
    v_status := 'refused';
  else
    v_amount := case when v_ppaid and coalesce(v_key->>'source', '') <> 'member' then v_pcost else 0 end;
  end if;

  v_req := jsonb_build_object(
    'schema', 'neutral-request/v1', 'operation', p_operation, 'actor_id', p_actor, 'project_id', v_project,
    'conversation_id', p_conversation, 'source_draft', jsonb_build_object('draft_id', v_draft, 'version', v_version, 'content_sha256', v_draft_sha),
    'selected_context', v_ctx, 'prompt_version', p_prompt_version,
    'profile', case when v_pid is null then null else jsonb_build_object('id', v_pid, 'name', v_pname, 'runtime', v_pruntime, 'route_class', v_proute, 'model_id', v_pmodel) end,
    'required_capabilities', jsonb_build_array('structured_output'), 'limits', jsonb_build_object('max_output_tokens', 4096), 'timeout_seconds', 600,
    'cost_reservation_usd', v_amount);
  v_req_sha := encode(sha256(convert_to(v_req::text, 'UTF8')), 'hex');

  insert into inference_jobs (project_id, conversation_id, profile_id, status, refusal_reason, request, request_sha256, expires_at, request_id, created_by,
                              key_source, key_owner, key_id)
    values (v_project, p_conversation, v_pid, coalesce(v_status, 'queued'), v_reason, v_req, v_req_sha,
            case when v_status is null then now() + interval '10 minutes' end, p_request_id, p_actor,
            case when v_status is null then v_key->>'source' end, case when v_status is null then (v_key->>'owner')::uuid end,
            case when v_status is null then (v_key->>'key_id')::uuid end) returning id into v_job;

  if v_status is null and coalesce(v_key->>'source', '') <> 'member' then   -- REQ-KEY-05: a member's key reserves nothing
    v_reservation := reserve_allowance(v_job, v_amount, p_actor, gen_random_uuid());
    if v_reservation->>'status' = 'refused' then
      update inference_jobs set status = 'refused', refusal_reason = 'cap', expires_at = null, key_source = null, key_owner = null, key_id = null where id = v_job;
      v_status := 'refused'; v_reason := 'cap';
    end if;
  end if;

  v_resp := jsonb_build_object('status', coalesce(v_status, 'queued'), 'reason', inference_refusal_code(v_reason), 'job_id', v_job, 'request', v_req, 'request_sha256', v_req_sha, 'allowance', allowance_status(),
    'paused_reason', case when v_reason = 'paused' then v_paused_reason end,   -- 0109
    'key_source', case when v_status is null then v_key->>'source' end);         -- 0117
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'create_inference_request', p_actor, v_resp);
  return v_resp;
end $function$;

CREATE OR REPLACE FUNCTION public.select_context(p_conversation uuid, p_ref_type text, p_ref_id text, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_project uuid; v_sha text; v_id uuid;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'select_context', p_actor); if v_resp is not null then return v_resp; end if;
  select project_id into v_project from conversations where id = p_conversation and status = 'open';
  if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  if not is_current_member(v_project, p_actor) then if not god_set_aside('C-06-membership', 'conversations', p_conversation) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;
  -- the lock of one conversation, as in create_inference_request: the second of two copies in flight waits, then reads the first row
  perform 1 from conversations where id = p_conversation for no key update;
  v_resp := replay(p_request_id, 'select_context', p_actor); if v_resp is not null then return v_resp; end if;   -- a second copy of this request that waited here gets the first answer
  if p_ref_type = 'draft' then
    select v.content_sha256 into v_sha from drafts d join draft_versions v on v.draft_id = d.id and v.kind = 'accepted' and v.version = d.current_version
      where d.id = p_ref_id::uuid and d.project_id = v_project;
  elsif p_ref_type = 'object' then
    select o.sha256 into v_sha from objects o join object_bindings b on b.sha256 = o.sha256 and b.project_id = v_project and b.tombstoned_at is null
      where o.sha256 = p_ref_id;
  else
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: unknown ref_type' using errcode = 'P0001';
  end if;
  if v_sha is null then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;   -- not in this project (or no content yet): same answer as absent
  -- the same reference with the same content is selected and not removed: the answer is that selection, and nothing is written
  select id into v_id from context_selections
    where conversation_id = p_conversation and removed_at is null and ref_type = p_ref_type and ref_id = p_ref_id and content_sha256 = v_sha
    order by created_at, id limit 1;
  if found then return jsonb_build_object('status', 'unchanged', 'selection_id', v_id, 'content_sha256', v_sha); end if;
  insert into context_selections (conversation_id, project_id, ref_type, ref_id, content_sha256, created_by)
    values (p_conversation, v_project, p_ref_type, p_ref_id, v_sha, p_actor) returning id into v_id;
  v_resp := jsonb_build_object('status', 'selected', 'selection_id', v_id, 'content_sha256', v_sha);
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'select_context', p_actor, v_resp);
  return v_resp;
end $function$;

CREATE OR REPLACE FUNCTION public.record_handoff(p_revision uuid, p_revision_sha256 text, p_task_jsonb jsonb, p_base_ref text, p_patch_ref text, p_from_agent text, p_to_agent text, p_previous uuid, p_checkpoint jsonb, p_files jsonb, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; r package_revisions; v_current uuid; v_auth text; v_tasks text[]; t text; p_task_ids text[]; f jsonb; v_paths text[] := '{}'; v_manifest jsonb; v_export uuid; v_id uuid; v_prev handoffs; v_digest text;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'record_handoff', p_actor); if v_resp is not null then return v_resp; end if;
  if jsonb_typeof(p_task_jsonb) is distinct from 'array' or exists (select 1 from jsonb_array_elements(p_task_jsonb) x where jsonb_typeof(x) <> 'string') then
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: task ids must be an array of strings' using errcode = 'P0001';
  end if;
  select coalesce(array_agg(x order by o), '{}') into p_task_ids from jsonb_array_elements_text(p_task_jsonb) with ordinality as e(x, o);
  select * into r from package_revisions where id = p_revision;
  if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  if not is_current_member(r.project_id, p_actor) then if not god_set_aside('C-06-membership', 'package_revisions', p_revision) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;
  perform 1 from packages where id = r.package_id for update;                        -- ordered with approvals, supersession and pause
  v_resp := replay(p_request_id, 'record_handoff', p_actor); if v_resp is not null then return v_resp; end if;   -- a second copy of this request that waited here gets the first answer
  select current_approved_revision into v_current from packages where id = r.package_id;
  if v_current is distinct from r.id then
    if not god_set_aside('sdd:revision_superseded', 'package_revisions', p_revision) then raise exception 'ERR_STALE: [sdd:revision_superseded] This is refused because a newer approved revision exists. Work from the current approved revision. Detail: only the current approved revision is handed off (this revision is %); hand off the current one', r.status using errcode = 'P0001'; end if;
  end if;
  if p_revision_sha256 is distinct from r.content_sha256 then if not god_set_aside('sdd:subject_changed', 'package_revisions', p_revision) then raise exception 'ERR_STALE: [sdd:subject_changed] This is refused because the record changed after it was read: its fingerprint no longer matches. Reload it and try again. Detail: revision digest does not match' using errcode = 'P0001'; end if; end if;
  v_auth := coalesce(current_authorization(r.package_id), 'active');
  if v_auth <> 'active' then if not god_set_aside('sdd:work_paused', 'package_revisions', p_revision) then raise exception 'ERR_UNPROCESSABLE: [sdd:work_paused] This is refused because implementation of this package is paused. Ask the approver to resume it. Detail: implementation of this package is paused; no handoff of paused work (C-15)' using errcode = 'P0001'; end if; end if;
  select coalesce(array_agg(x->>'id'), '{}') into v_tasks from jsonb_array_elements(case jsonb_typeof(r.content->'tasks') when 'array' then r.content->'tasks' else '[]'::jsonb end) x where x->>'id' is not null;
  if p_task_ids is null or cardinality(p_task_ids) = 0 then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: name at least one task of the revision (bounded scope)' using errcode = 'P0001'; end if;
  foreach t in array p_task_ids loop
    if not (t = any (v_tasks)) then if not god_set_aside('sdd:task_not_in_revision', 'package_revisions', p_revision) then raise exception 'ERR_UNPROCESSABLE: [sdd:task_not_in_revision] This is refused because the task named is not in the approved revision. Name a task of that revision. Detail: task % is not in the approved revision', t using errcode = 'P0001'; end if; end if;
  end loop;
  if coalesce(btrim(p_base_ref), '') = '' then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: baseRef (the code base the work starts from) is required' using errcode = 'P0001'; end if;
  if p_previous is not null then
    select * into v_prev from handoffs where id = p_previous;
    -- No such handoff and a handoff of another project are facts of the data, with the same answer. No act sets them aside. A
    -- handoff of another package of this project is the rule (review of 7977ca3a9, M-1; security review of the fix round).
    if not found or (select project_id from packages where id = v_prev.package_id) is distinct from r.project_id then raise exception 'ERR_UNPROCESSABLE: [sdd:not_of_this_package] This is refused because the record named belongs to another package. Name a record of this package. Detail: the previous handoff must belong to this package' using errcode = 'P0001'; end if;
    if v_prev.package_id <> r.package_id then if not god_set_aside('sdd:not_of_this_package', 'package_revisions', p_revision) then raise exception 'ERR_UNPROCESSABLE: [sdd:not_of_this_package] This is refused because the record named belongs to another package. Name a record of this package. Detail: the previous handoff must belong to this package' using errcode = 'P0001'; end if; end if;
    if exists (select 1 from handoffs where previous_id = p_previous) then   -- 0109: a chain never forks (REQ-HND-02)
      if not god_set_aside('sdd:handoff_continued', 'package_revisions', p_revision) then raise exception 'ERR_STALE: [sdd:handoff_continued] This is refused because a later handoff already continues from this one. Continue from the latest handoff. Detail: a later handoff already continues from this one; continue from the latest' using errcode = 'P0001'; end if;
    end if;
  end if;
  if jsonb_typeof(p_checkpoint) is distinct from 'object' then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: checkpoint must be an object' using errcode = 'P0001'; end if;
  if jsonb_typeof(p_files) is distinct from 'array' or jsonb_array_length(p_files) = 0 then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: files must be a non-empty array' using errcode = 'P0001'; end if;
  for f in select * from jsonb_array_elements(p_files) loop
    if coalesce(f->>'path', '') !~ '^[A-Za-z0-9._-][A-Za-z0-9._/-]*$' or (f->>'path') ~ '(^|/)\.\.(/|$)' or (f->>'path') ~ '//' then
      raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: unsafe handoff path %', f->>'path' using errcode = 'P0001';
    end if;
    if (f->>'path') = any (v_paths) then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: duplicate handoff path %', f->>'path' using errcode = 'P0001'; end if;
    if jsonb_typeof(f->'content') is distinct from 'string' or encode(sha256(convert_to(f->>'content', 'UTF8')), 'hex') is distinct from f->>'sha256'
       or octet_length(convert_to(f->>'content', 'UTF8')) is distinct from (f->>'bytes')::integer then
      raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: handoff file % does not match its digest or size', f->>'path' using errcode = 'P0001';
    end if;
    v_paths := v_paths || (f->>'path');
  end loop;
  if not ('HANDOFF.md' = any (v_paths) and 'handoff.json' = any (v_paths)) then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: HANDOFF.md and handoff.json are required' using errcode = 'P0001'; end if;
  v_manifest := jsonb_build_object('schemaVersion', '1.0.0', 'kind', 'handoff', 'project', (select jsonb_build_object('id', id, 'name', name) from projects where id = r.project_id),
    'approvedSource', jsonb_build_object('revision_id', r.id, 'rev', r.rev, 'content_sha256', r.content_sha256), 'baseRevision', btrim(p_base_ref),
    'boundedScope', to_jsonb(p_task_ids), 'authorization', v_auth, 'patchRef', nullif(btrim(coalesce(p_patch_ref, '')), ''), 'previous', p_previous,
    'records', (select jsonb_agg(jsonb_build_object('path', x->>'path', 'sha256', x->>'sha256', 'bytes', (x->>'bytes')::integer) order by x->>'path') from jsonb_array_elements(p_files) x),
    'completeness', jsonb_build_object('complete', true, 'missing', '[]'::jsonb, 'externalOnly', jsonb_build_array('code at baseRevision and patchRef — not cloned (REQ-HND-03)')));
  insert into exports (project_id, kind, scope, manifest, manifest_sha256, request_id, created_by)
    values (r.project_id, 'handoff', jsonb_build_object('revision_id', r.id, 'task_ids', to_jsonb(p_task_ids)), v_manifest, canonical_sha256(v_manifest), p_request_id, p_actor)
    returning id, manifest_sha256 into v_export, v_digest;   -- 0149: the digest the trigger stored
  insert into handoffs (export_id, project_id, package_id, revision_id, revision_sha256, task_ids, base_ref, patch_ref, from_agent, to_agent, previous_id, checkpoint, files,
                        manifest_sha256, created_by, request_id)
    values (v_export, r.project_id, r.package_id, r.id, r.content_sha256, p_task_ids, btrim(p_base_ref), nullif(btrim(coalesce(p_patch_ref, '')), ''),
            nullif(btrim(coalesce(p_from_agent, '')), ''), nullif(btrim(coalesce(p_to_agent, '')), ''), p_previous, p_checkpoint, p_files, v_digest, p_actor, p_request_id)
    returning id into v_id;
  return log_and_return(p_request_id, 'record_handoff', p_actor, jsonb_build_object('status', 'exported', 'handoff_id', v_id, 'export_id', v_export,
    'manifest_sha256', v_digest, 'files', jsonb_array_length(p_files)));
end $function$;

CREATE OR REPLACE FUNCTION public.answer_question(p_question uuid, p_text text, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_project uuid; v_conv uuid; v_current uuid;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'answer_question', p_actor); if v_resp is not null then return v_resp; end if;
  select project_id, conversation_id into v_project, v_conv from questions where id = p_question;
  if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  if not is_current_member(v_project, p_actor) then if not god_set_aside('C-06-membership', 'questions', p_question) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;
  perform 1 from conversations where id = v_conv for update;
  v_resp := replay(p_request_id, 'answer_question', p_actor); if v_resp is not null then return v_resp; end if;   -- a second copy of this request that waited here gets the first answer
  select id into v_current from questions where conversation_id = v_conv and status = 'open' order by seq limit 1;
  if v_current is distinct from p_question then
    if not god_set_aside('sdd:question_not_current', 'questions', p_question) then raise exception 'ERR_UNPROCESSABLE: [sdd:question_not_current] This is refused because this is not the conversation''s current question. Answer the current question. Detail: not the current question' using errcode = 'P0001'; end if;
  end if;
  insert into answers (question_id, project_id, text, created_by) values (p_question, v_project, p_text, p_actor);
  update questions set status = 'answered' where id = p_question;
  v_resp := jsonb_build_object('status', 'answered', 'question_id', p_question);
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'answer_question', p_actor, v_resp);
  return v_resp;
end $function$;

CREATE OR REPLACE FUNCTION public.apply_proposal(p_proposal uuid, p_content jsonb, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_project uuid; v_draft uuid; v_base integer; v_content jsonb; v_status text; v_save jsonb;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'apply_proposal', p_actor); if v_resp is not null then return v_resp; end if;
  select p.project_id into v_project from proposals p where p.id = p_proposal;
  if found and not is_current_member(v_project, p_actor) then if not god_set_aside('C-06-membership', 'proposals', p_proposal) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;   -- before any lock (review4)
  select p.project_id, c.draft_id, p.base_version, p.content, p.status into v_project, v_draft, v_base, v_content, v_status
    from proposals p join conversations c on c.id = p.conversation_id where p.id = p_proposal for update of p;   -- F-090
  v_resp := replay(p_request_id, 'apply_proposal', p_actor); if v_resp is not null then return v_resp; end if;   -- a second copy of this request that waited here gets the first answer
  if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  if not is_current_member(v_project, p_actor) then if not god_set_aside('C-06-membership', 'proposals', p_proposal) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;
  if v_status <> 'proposed' then if not god_set_aside('sdd:proposal_decided', 'proposals', p_proposal) then raise exception 'ERR_UNPROCESSABLE: [sdd:proposal_decided] This is refused because the proposal is already applied or discarded. Ask for a new proposal. Detail: proposal already %', v_status using errcode = 'P0001'; end if; end if;
  -- the inner form: this function checked the actor's membership of v_project above, so it does not ask a check of the draft
  -- again (review of 71a615c0f, H1). save_draft_write still checks that the draft is in v_project.
  v_save := save_draft_write(v_project, v_draft, v_base, coalesce(p_content, v_content), p_actor, gen_random_uuid());
  if v_save->>'status' = 'saved' then
    update proposals set status = 'applied', applied_version = (v_save->>'version')::integer where id = p_proposal;
  else
    update proposals set status = 'conflicted' where id = p_proposal;
  end if;
  v_resp := jsonb_build_object('proposal_id', p_proposal, 'proposal_status', case when v_save->>'status' = 'saved' then 'applied' else 'conflicted' end) || v_save;
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'apply_proposal', p_actor, v_resp);
  return v_resp;
end $function$;

CREATE OR REPLACE FUNCTION public.discard_proposal(p_proposal uuid, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_project uuid; v_status text;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'discard_proposal', p_actor); if v_resp is not null then return v_resp; end if;
  select p.project_id into v_project from proposals p where p.id = p_proposal;
  if found and not is_current_member(v_project, p_actor) then if not god_set_aside('C-06-membership', 'proposals', p_proposal) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;   -- before any lock (review4)
  select p.project_id, p.status into v_project, v_status from proposals p where p.id = p_proposal for update of p;
  v_resp := replay(p_request_id, 'discard_proposal', p_actor); if v_resp is not null then return v_resp; end if;   -- a second copy of this request that waited here gets the first answer
  if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  if not is_current_member(v_project, p_actor) then if not god_set_aside('C-06-membership', 'proposals', p_proposal) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;
  if v_status not in ('proposed', 'conflicted') then if not god_set_aside('sdd:proposal_decided', 'proposals', p_proposal) then raise exception 'ERR_UNPROCESSABLE: [sdd:proposal_decided] This is refused because the proposal is already applied or discarded. Ask for a new proposal. Detail: proposal already %', v_status using errcode = 'P0001'; end if; end if;
  update proposals set status = 'discarded', discarded_by = p_actor, discarded_at = now() where id = p_proposal;
  return log_and_return(p_request_id, 'discard_proposal', p_actor, jsonb_build_object('status', 'discarded', 'proposal_id', p_proposal));
end $function$;

CREATE OR REPLACE FUNCTION public.cancel_inference_job(p_job uuid, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_job inference_jobs;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'cancel_inference_job', p_actor); if v_resp is not null then return v_resp; end if;
  select * into v_job from inference_jobs where id = p_job for update;
  v_resp := replay(p_request_id, 'cancel_inference_job', p_actor); if v_resp is not null then return v_resp; end if;   -- a second copy of this request that waited here gets the first answer
  if not found then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if;   -- a missing record answers as the rule does, never set aside (DEC-160)
  if not is_current_member(v_job.project_id, p_actor) then if not god_set_aside('C-06-membership', 'inference_jobs', p_job) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;
  if v_job.created_by <> p_actor then if not god_set_aside('sdd:not_requester', 'inference_jobs', p_job) then raise exception 'ERR_FORBIDDEN: [sdd:not_requester] This is refused because only the person who made an AI request cancels it. Ask that person. Detail: only the requester cancels its request' using errcode = 'P0001'; end if; end if;
  if v_job.status not in ('queued', 'claimed') then if not god_set_aside('sdd:job_ended', 'inference_jobs', p_job) then raise exception 'ERR_STALE: [sdd:job_ended] This is refused because the AI job already ended. Nothing needs to be done. Detail: the job is already %', v_job.status using errcode = 'P0001'; end if; end if;
  update inference_jobs set status = 'cancelled', cancelled_at = now(), lease_until = null, claim_id = null where id = p_job;
  if v_job.status = 'claimed' and v_job.device_id is null and v_job.identity_id is null then perform settle_job_reservation(p_job, null); end if;   -- DEC-323: may be at the provider
  update allowance_reservations set status = 'released', amount_usd = 0 where job_id = p_job and status = 'reserved';
  return log_and_return(p_request_id, 'cancel_inference_job', p_actor, jsonb_build_object('status', 'cancelled', 'job_id', p_job, 'was', v_job.status));
end $function$;

CREATE OR REPLACE FUNCTION public.report_work_item(p_work_item uuid, p_state text, p_progress text, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; r runners; w work_items; v_code text;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'report_work_item', p_actor); if v_resp is not null then return v_resp; end if;
  r := runner_of_actor(p_actor);
  v_resp := replay(p_request_id, 'report_work_item', p_actor); if v_resp is not null then return v_resp; end if;   -- a second copy of this request that waited here gets the first answer
  if p_state is null or p_state not in ('working', 'waiting_on_request', 'done', 'stopped') or (p_progress is not null and length(p_progress) > 4000) then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the state is working, waiting_on_request, done or stopped, and the progress is at most 4000 characters' using errcode = 'P0001';
  end if;
  select * into w from work_items where id = p_work_item for update;
  if not found or w.agent_account <> p_actor then
    raise exception 'ERR_NOT_FOUND: [core:record_missing] The record named does not exist: no such work item' using errcode = 'P0002';
  end if;
  -- each write refusal that holds (ADR-019 point 4): an act sets aside only the codes it names
  foreach v_code in array runner_write_refusals(r) loop
    if not god_set_aside(v_code, 'work_items', p_work_item) then perform runner_refuse(v_code); end if;
  end loop;
  -- the rule of the claim, checked again where the item is used (DEC-248 clause 3): the runner holds it under a lease that has
  -- not ended, and its account is still a current member of the project
  if (w.claimed_by is distinct from r.id or work_item_state(w) not in ('claimed', 'working', 'waiting_on_request')
      or not is_current_member(w.project_id, p_actor)) and not god_set_aside('agent:lease_lost', 'work_items', p_work_item) then
    -- the detail names the work item's state and the membership, so the runner and a screen tell a person's stop from a lease
    -- that ended (state audit L-2 of 598bb4c6f); errors.ts reads it and the API answer carries both as fields
    raise exception 'ERR_CONFLICT: [agent:lease_lost] This is refused because the runner no longer holds the work item: its lease ended, it was stopped or it is done. The runner claims work again. Detail: the work item is %; the agent account is a current member: %',
      work_item_state(w), case when is_current_member(w.project_id, p_actor) then 'yes' else 'no' end using errcode = 'P0001';
  end if;
  -- the runner holds the item it reports, also when a GOD act set agent:lease_lost aside. done and stopped end the lease: the
  -- runner loses the item, and no later report of the runner is taken for it (agent:lease_lost)
  update work_items set state = p_state, progress = coalesce(p_progress, progress), updated_at = now(),
         claimed_by = case when p_state in ('done', 'stopped') then null else r.id end,
         lease_until = case when p_state in ('done', 'stopped') then null else now() + work_item_lease_interval() end,
         closed_by = case when p_state in ('done', 'stopped') then p_actor end
   where id = p_work_item returning * into w;
  update runners set last_seen_at = now() where id = r.id;
  return log_and_return(p_request_id, 'report_work_item', p_actor, jsonb_build_object('status', w.state, 'work_item', work_item_json(w)));
end $function$;

CREATE OR REPLACE FUNCTION public.revoke_device(p_device uuid, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'revoke_device', p_actor); if v_resp is not null then return v_resp; end if;
  perform 1 from devices where id = p_device and revoked_at is null for update;
  v_resp := replay(p_request_id, 'revoke_device', p_actor); if v_resp is not null then return v_resp; end if;   -- a second copy of this request that waited here gets the first answer
  if not found then raise exception 'ERR_NOT_FOUND: [sdd:not_device_owner] This is refused because only the person who paired a workstation acts on it and its confirmations. Ask that person.' using errcode = 'P0002'; end if;   -- a missing record answers as the rule does, never set aside (DEC-160)
  if exists (select 1 from devices where id = p_device and user_id <> p_actor) then if not god_set_aside('sdd:not_device_owner', 'devices', p_device) then raise exception 'ERR_NOT_FOUND: [sdd:not_device_owner] This is refused because only the person who paired a workstation acts on it and its confirmations. Ask that person.' using errcode = 'P0002'; end if; end if;
  update devices set revoked_at = now() where id = p_device and revoked_at is null;
  return log_and_return(p_request_id, 'revoke_device', p_actor, jsonb_build_object('status', 'revoked', 'device_id', p_device));
end $function$;

CREATE OR REPLACE FUNCTION public.settle_reservation(p_reservation uuid, p_final_status text, p_actual_usd numeric, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb;
begin
  perform maintenance_guard();
  select r into v_resp from replay(p_request_id, 'settle_reservation', p_actor) r where r is not null; if found then return v_resp; end if;
  if p_final_status not in ('settled', 'released') then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: final status must be settled or released' using errcode = 'P0001'; end if;
  perform 1 from org_policy where id = 1 for update;
  v_resp := replay(p_request_id, 'settle_reservation', p_actor); if v_resp is not null then return v_resp; end if;   -- a second copy of this request that waited here gets the first answer
  update allowance_reservations set status = p_final_status, amount_usd = case when p_final_status = 'settled' then coalesce(p_actual_usd, amount_usd) else 0 end
    where id = p_reservation and status = 'reserved';
  if not found then
    -- a reservation that does not exist, or one settled or released already: settled once, never twice (an internal invariant)
    if exists (select 1 from allowance_reservations where id = p_reservation) then
      raise exception 'ERR_NOT_FOUND: [sdd:invariant] This would break an internal invariant of the records, which no act changes: the reservation is settled or released already' using errcode = 'P0002';
    end if;
    raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002';
  end if;
  v_resp := jsonb_build_object('status', p_final_status, 'reservation_id', p_reservation);
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'settle_reservation', p_actor, v_resp);
  return v_resp;
end $function$;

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
  v_resp := replay(p_request_id, 'cancel_god_act', p_actor); if v_resp is not null then return god_act_fn_done(v_resp); end if;   -- a second copy of this request that waited here gets the first answer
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

CREATE OR REPLACE FUNCTION public.cloud_fail(p_job uuid, p_claim uuid, p_reason text, p_http_status integer, p_detail text, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_user uuid; v_key uuid; v_refusal text;
begin
  perform maintenance_guard();
  select created_by, key_id into v_user, v_key from inference_jobs where id = p_job;
  if not found then raise exception 'ERR_STALE: [sdd:record_missing] The record named does not exist: job not held by the server' using errcode = 'P0001'; end if;
  v_resp := connector_replay(p_request_id, 'cloud_fail', v_user, p_job); if v_resp is not null then return v_resp; end if;
  if p_reason is null or p_reason not in ('key_unavailable', 'key_invalid', 'provider_forbidden', 'provider_rate_limited', 'provider_unavailable',
                      'provider_error', 'provider_timeout', 'provider_unreachable', 'provider_not_reached', 'invalid_request', 'invalid_output', 'tool_call_output') then
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: unknown failure reason' using errcode = 'P0001';
  end if;
  if p_http_status is not null and (p_http_status < 100 or p_http_status > 599) then
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: http status out of range' using errcode = 'P0001';
  end if;
  -- review M1: REQ-KEY-06 at the result, as cloud_result reads it (0119): on the job the server holds under this claim, before the
  -- requester's membership raises; a change during the provider call ends the job refused with its reason, nothing marked
  perform 1 from inference_jobs where id = p_job and status = 'claimed' and device_id is null and identity_id is null and claim_id = p_claim for update;
  v_resp := connector_replay(p_request_id, 'cloud_fail', v_user, p_job); if v_resp is not null then return v_resp; end if;   -- a second copy of this request that waited here gets the first answer
  if found then
    if cloud_failure_charged(p_reason) then perform settle_job_reservation(p_job, null); end if;   -- DEC-323: sent, may be charged
    v_refusal := cloud_job_refusal(p_job);
    if v_refusal is not null then
      perform end_cloud_job_refused(p_job, v_refusal);
      v_resp := jsonb_build_object('status', 'refused', 'job_id', p_job, 'reason', inference_refusal_code(v_refusal), 'proposed', false);
      insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'cloud_fail', v_user, v_resp);
      return v_resp;
    end if;
  end if;
  perform job_held(p_job, p_claim, null, v_user);
  if p_reason = 'key_unavailable' then   -- REQ-KEY-07: refused, the row left as it is; reported by the sender by slot and time (0117)
    perform end_cloud_job_refused(p_job, 'key_unavailable');
    v_resp := jsonb_build_object('status', 'refused', 'job_id', p_job, 'reason', 'sdd:key_unavailable', 'proposed', false);
    insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'cloud_fail', v_user, v_resp);
    return v_resp;
  end if;
  if p_reason = 'key_invalid' then   -- REQ-KEY-06: the provider refused the chosen key: that row, and only it, through the one writer (0119, review L2)
    perform mark_provider_key_invalid(v_key, p_request_id);
  end if;
  -- ADR-010 point 6: a provider's failure is its code and HTTP status, never its text; a detail only from the application's own checks.
  return fail_held_job(p_job, jsonb_build_object('reason', p_reason, 'http_status', p_http_status,
    'detail', case when p_reason in ('invalid_request', 'invalid_output', 'tool_call_output') then left(coalesce(p_detail, ''), 500)
                   when p_http_status is not null then format('HTTP %s', p_http_status) else '' end),
    v_user, 'cloud_fail', p_request_id);
end $function$;

CREATE OR REPLACE FUNCTION public.cloud_result(p_job uuid, p_claim uuid, p_result jsonb, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_user uuid; v_job inference_jobs; v_refusal text;
begin
  perform maintenance_guard();
  select created_by into v_user from inference_jobs where id = p_job;
  if not found then raise exception 'ERR_STALE: [sdd:record_missing] The record named does not exist: job not held by the server' using errcode = 'P0001'; end if;
  v_resp := connector_replay(p_request_id, 'cloud_result', v_user, p_job); if v_resp is not null then return v_resp; end if;
  perform check_result_envelope(p_result);
  -- REQ-KEY-06 at the result (0117): read on the job the server holds under this claim, before the requester's membership raises
  perform 1 from inference_jobs where id = p_job and status = 'claimed' and device_id is null and identity_id is null and claim_id = p_claim for update;
  v_resp := connector_replay(p_request_id, 'cloud_result', v_user, p_job); if v_resp is not null then return v_resp; end if;   -- a second copy of this request that waited here gets the first answer
  if found then
    perform settle_job_reservation(p_job, p_result -> 'usage');   -- DEC-323: the provider answered, so it counts, stored or refused
    v_refusal := cloud_job_refusal(p_job);
    if v_refusal is not null then
      perform end_cloud_job_refused(p_job, v_refusal);
      v_resp := jsonb_build_object('status', 'refused', 'job_id', p_job, 'reason', inference_refusal_code(v_refusal), 'proposed', false);
      insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'cloud_result', v_user, v_resp);
      return v_resp;
    end if;
  end if;
  v_job := job_held(p_job, p_claim, null, v_user);
  v_resp := store_job_result(v_job, p_result, v_user, 'cloud_result', p_request_id, null);
  if v_resp->>'status' = 'stored' and v_job.key_source = 'member' then   -- REQ-KEY-05: reported for reporting only
    update inference_jobs set reported_usage = p_result->'usage' where id = p_job;
  end if;
  return v_resp;
end $function$;

-- 3. The wait and the refusal were one statement: a helper (job_held, use_god_act) or an update that a trigger refuses. The same row
--    lock is now taken earlier in the same function, in a statement of its own. The order of the locks stays and no lock is stronger.

CREATE OR REPLACE FUNCTION public.connector_fail(p_actor uuid, p_job uuid, p_claim uuid, p_reason text, p_detail text, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb;
begin
  perform maintenance_guard();
  perform connector_identity(p_actor);
  v_resp := connector_replay(p_request_id, 'connector_fail', p_actor, p_job); if v_resp is not null then return v_resp; end if;
  if p_reason is null or p_reason not in ('tool_call_output', 'invalid_request', 'invalid_output', 'endpoint_refused', 'runtime_error', 'runtime_unavailable',
                      'route_not_local', 'capability_missing', 'assurance_unmet') then
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: unknown failure reason' using errcode = 'P0001';
  end if;
  -- the row lock that job_held takes, in a statement of its own: the second copy of this request waits here, not in the statement that refuses it
  perform 1 from inference_jobs where id = p_job and device_id is null and identity_id is not distinct from p_actor for update;
  v_resp := connector_replay(p_request_id, 'connector_fail', p_actor, p_job); if v_resp is not null then return v_resp; end if;
  perform job_held(p_job, p_claim, null::uuid, p_actor, p_actor);
  return fail_held_job(p_job, jsonb_build_object('reason', p_reason, 'detail', left(coalesce(p_detail, ''), 500)), p_actor, 'connector_fail', p_request_id);
end $function$;

CREATE OR REPLACE FUNCTION public.connector_fail(p_token_hash text, p_job uuid, p_claim uuid, p_reason text, p_detail text, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_dev record;
begin
  perform maintenance_guard();
  select * into v_dev from devices where token_hash = p_token_hash and revoked_at is null;
  if not found then raise exception 'ERR_FORBIDDEN: [sdd:record_missing] The record named does not exist: unknown or revoked device' using errcode = 'P0001'; end if;
  v_resp := connector_replay(p_request_id, 'connector_fail', v_dev.user_id, p_job); if v_resp is not null then return v_resp; end if;
  if p_reason not in ('tool_call_output', 'invalid_request', 'invalid_output', 'endpoint_refused', 'runtime_error', 'runtime_unavailable',
                      'route_not_local', 'capability_missing', 'assurance_unmet') then
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: unknown failure reason' using errcode = 'P0001';
  end if;
  -- the row lock that job_held takes, in a statement of its own: the second copy of this request waits here, not in the statement that refuses it
  perform 1 from inference_jobs where id = p_job and device_id is not distinct from v_dev.id and identity_id is null for update;
  v_resp := connector_replay(p_request_id, 'connector_fail', v_dev.user_id, p_job); if v_resp is not null then return v_resp; end if;
  perform connector_held_job(v_dev.id, v_dev.user_id, p_job, p_claim);
  return fail_held_job(p_job, jsonb_build_object('reason', p_reason, 'detail', left(coalesce(p_detail, ''), 500)), v_dev.user_id, 'connector_fail', p_request_id);
end $function$;

CREATE OR REPLACE FUNCTION public.connector_result(p_actor uuid, p_job uuid, p_claim uuid, p_result jsonb, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_job inference_jobs;
begin
  perform maintenance_guard();
  perform connector_identity(p_actor);
  v_resp := connector_replay(p_request_id, 'connector_result', p_actor, p_job); if v_resp is not null then return v_resp; end if;
  perform check_result_envelope(p_result);
  -- the row lock that job_held takes, in a statement of its own: the second copy of this request waits here, not in the statement that refuses it
  perform 1 from inference_jobs where id = p_job and device_id is null and identity_id is not distinct from p_actor for update;
  v_resp := connector_replay(p_request_id, 'connector_result', p_actor, p_job); if v_resp is not null then return v_resp; end if;
  v_job := job_held(p_job, p_claim, null::uuid, p_actor, p_actor);
  return store_job_result(v_job, p_result, p_actor, 'connector_result', p_request_id, null);
end $function$;

CREATE OR REPLACE FUNCTION public.connector_result(p_token_hash text, p_job uuid, p_claim uuid, p_result jsonb, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_dev record; v_job inference_jobs;
begin
  perform maintenance_guard();
  select * into v_dev from devices where token_hash = p_token_hash and revoked_at is null;
  if not found then raise exception 'ERR_FORBIDDEN: [sdd:record_missing] The record named does not exist: unknown or revoked device' using errcode = 'P0001'; end if;
  v_resp := connector_replay(p_request_id, 'connector_result', v_dev.user_id, p_job); if v_resp is not null then return v_resp; end if;
  perform check_result_envelope(p_result);
  -- the row lock that job_held takes, in a statement of its own: the second copy of this request waits here, not in the statement that refuses it
  perform 1 from inference_jobs where id = p_job and device_id is not distinct from v_dev.id and identity_id is null for update;
  v_resp := connector_replay(p_request_id, 'connector_result', v_dev.user_id, p_job); if v_resp is not null then return v_resp; end if;
  v_job := connector_held_job(v_dev.id, v_dev.user_id, p_job, p_claim);
  return store_job_result(v_job, p_result, v_dev.user_id, 'connector_result', p_request_id, v_dev.id);
end $function$;

CREATE OR REPLACE FUNCTION public.revoke_attestation(p_attestation uuid, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_owner uuid;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'revoke_attestation', p_actor); if v_resp is not null then return v_resp; end if;
  -- the row lock that the update takes, now before the check that the attestation is not revoked: the second copy of this request waits here
  perform 1 from device_attestations where id = p_attestation for no key update;
  v_resp := replay(p_request_id, 'revoke_attestation', p_actor); if v_resp is not null then return v_resp; end if;
  select d.user_id into v_owner from device_attestations a join devices d on d.id = a.device_id where a.id = p_attestation and a.revoked_at is null;
  if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  if v_owner <> p_actor and not is_org_admin(p_actor) then if not god_set_aside('sdd:not_device_owner', 'device_attestations', p_attestation) then raise exception 'ERR_NOT_FOUND: [sdd:not_device_owner] This is refused because only the person who paired a workstation acts on it and its confirmations. Ask that person.' using errcode = 'P0002'; end if; end if;
  update device_attestations set revoked_at = now(), revoked_by = p_actor where id = p_attestation;
  return log_and_return(p_request_id, 'revoke_attestation', p_actor, jsonb_build_object('status', 'revoked', 'attestation_id', p_attestation));
end $function$;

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
    -- the two locks that use_god_act takes, in its order and in statements of their own: the second copy of this request waits here,
    -- not in the statement that refuses it
    perform pg_advisory_xact_lock_shared(hashtextextended('god:record', 0));
    perform 1 from god_acts where id = p_god_act and holder = p_actor for no key update;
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

-- 4. The path of an identity that runs unattended applies its act at once. It waits for the GOD record's lock one time, and now looks for
--    the stored answer after that wait. The checks before that wait take shared locks only, so the first copy can be done between the look
--    and a check. The body now also looks directly before each refusal there that reads a state, because the act can change that state.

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
  -- the checks with no lock (revisions v0.38 and v0.39): a caller who is not a current GOD holder is refused at once and stops no write
  v_resp := replay(p_request_id, 'propose_god_act', p_actor); if v_resp is not null then return v_resp; end if;
  if p_actor is null or not is_current_god(p_actor, p_channel) then
    v_resp := replay(p_request_id, 'propose_god_act', p_actor); if v_resp is not null then return v_resp; end if;   -- the first copy can have changed this state
    raise exception 'ERR_FORBIDDEN: [god:not_god_holder] Only a current GOD holder proposes a GOD act.' using errcode = 'P0001';
  end if;
  -- the same for an agent identity that does not run unattended and names no valid direction token (revision v0.39)
  if (select u.kind from users u where u.id = p_actor) = 'service'
     and not coalesce((select i.unattended from service_identities i where i.user_id = p_actor), false) then
    select direction_token_state(d.id) into v_state from god_direction_tokens d
     where d.token_sha256 = p_direction_token_sha256 and d.identity = p_actor and d.session_id = p_session_id;
    if not found then
      v_resp := replay(p_request_id, 'propose_god_act', p_actor); if v_resp is not null then return v_resp; end if;   -- the first copy can have changed this state
      raise exception 'ERR_FORBIDDEN: [god:direction_missing] An act of an agent that does not run unattended needs a valid direction token a signed-in person created for this session.' using errcode = 'P0001';
    elsif v_state is distinct from 'valid' then
      v_resp := replay(p_request_id, 'propose_god_act', p_actor); if v_resp is not null then return v_resp; end if;   -- the first copy can have changed this state
      raise exception 'ERR_FORBIDDEN: [god:direction_missing] An act of an agent that does not run unattended needs a valid direction token a signed-in person created for this session. Detail: the direction token is %', v_state using errcode = 'P0001';
    end if;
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
    v_resp := replay(p_request_id, 'propose_god_act', p_actor); if v_resp is not null then return god_act_fn_done(v_resp); end if;   -- the first copy can have changed this state
    raise exception 'ERR_FORBIDDEN: [god:not_god_holder] Only a current GOD holder proposes a GOD act.' using errcode = 'P0001';
  end if;
  -- directed or unattended (REQ-GOD-09): decided by facts the agent cannot set. Before each other check, as in the check with no lock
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
        v_resp := replay(p_request_id, 'propose_god_act', p_actor); if v_resp is not null then return god_act_fn_done(v_resp); end if;   -- the first copy can have changed this state
        raise exception 'ERR_FORBIDDEN: [god:direction_missing] An act of an agent that does not run unattended needs a valid direction token a signed-in person created for this session.' using errcode = 'P0001';
      end if;
      -- the token's state, from the one function that gives it (revision v0.26.8): the detail names the state
      v_state := direction_token_state(t.id);
      if v_state is distinct from 'valid' then
        v_resp := replay(p_request_id, 'propose_god_act', p_actor); if v_resp is not null then return god_act_fn_done(v_resp); end if;   -- the first copy can have changed this state
        raise exception 'ERR_FORBIDDEN: [god:direction_missing] An act of an agent that does not run unattended needs a valid direction token a signed-in person created for this session. Detail: the direction token is %', v_state using errcode = 'P0001';
      end if;
    end if;
  elsif p_direction_token_sha256 is not null or p_session_id is not null then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: a direction token goes with an act of an agent; a person approves their own act' using errcode = 'P0001';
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
    v_resp := replay(p_request_id, 'propose_god_act', p_actor); if v_resp is not null then return god_act_fn_done(v_resp); end if;   -- the first copy can have changed this state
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
  if v_sha is null then
    v_resp := replay(p_request_id, 'propose_god_act', p_actor); if v_resp is not null then return god_act_fn_done(v_resp); end if;   -- the first copy can have changed this state
    raise exception 'ERR_NOT_FOUND: [core:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  -- the digest as the holder saw it, for every kind: the installation's that of the act's inputs, a job route's its path's (M1)
  if p_subject_sha256 is distinct from v_sha then
    v_resp := replay(p_request_id, 'propose_god_act', p_actor); if v_resp is not null then return god_act_fn_done(v_resp); end if;   -- the first copy can have changed this state
    raise exception 'ERR_STALE: [god:subject_stale] The subject fingerprint does not match the record as it is now. Detail: the subject fingerprint does not match the record as it is now; read it again' using errcode = 'P0001';
  end if;
  -- the identity did not run unattended when the mode of the window's lock was chosen: EXCLUSIVE is never asked for after ROW SHARE
  if v_unattended and p_operation = 'set_maintenance' and not v_window then
    v_resp := replay(p_request_id, 'propose_god_act', p_actor); if v_resp is not null then return god_act_fn_done(v_resp); end if;   -- the first copy can have changed this state
    raise exception 'ERR_CONFLICT: [core:owner_lock_busy] All other writes must stop while this runs, and they did not stop in time: nothing changed; try again in a moment' using errcode = 'P0001';
  end if;
  if v_unattended then
    perform pg_advisory_xact_lock(hashtextextended('god:record', 0));   -- the GOD record's lock
    v_resp := replay(p_request_id, 'propose_god_act', p_actor); if v_resp is not null then return god_act_fn_done(v_resp); end if;   -- a second copy of this request that waited here gets the first answer
  end if;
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

-- 5. The insert waits on the unique name of the profile. The second copy comes to the handler, which now reads the stored answer first.

CREATE OR REPLACE FUNCTION public.add_catalog_profile(p_name text, p_runtime text, p_route_class text, p_model_id text, p_model_digest text, p_tier text, p_evaluation_ref text, p_evaluation_sha256 text, p_evaluated_at timestamp with time zone, p_adapter text, p_endpoint text, p_est_cost_usd numeric, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_id uuid;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'add_catalog_profile', p_actor); if v_resp is not null then return v_resp; end if;
  if not is_org_admin(p_actor) then if not god_set_aside('core:not_owner', 'installation', god_installation_id()) then raise exception 'ERR_FORBIDDEN: [core:not_owner] only the organization owner adds a catalog entry (U-04)' using errcode = 'P0001'; end if; end if;
  if coalesce(btrim(p_name), '') = '' or coalesce(btrim(p_model_id), '') = '' then
    if not god_set_aside('core:catalog_entry_incomplete', 'installation', god_installation_id()) then raise exception 'ERR_UNPROCESSABLE: [core:catalog_entry_incomplete] This is refused because a catalog entry is added only with a name and a model id. Give both. Detail: a catalog entry needs a name and a model id' using errcode = 'P0001'; end if; end if;
  if p_adapter is not null or p_endpoint is not null then   -- REQ-KEY-11: the adapter, and an HTTPS endpoint on its provider's host (0114)
    if p_route_class is distinct from 'cloud' then
      raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: only a cloud profile names an adapter and an endpoint' using errcode = 'P0001'; end if;
    if cloud_adapter_host(p_adapter) is null then
      raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: adapter_unknown: a cloud profile names an adapter of the registry' using errcode = 'P0001'; end if;
    if p_endpoint is null or p_endpoint !~ '^https://' then
      raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: endpoint_not_https: a cloud endpoint is https://' using errcode = 'P0001'; end if;
    if length(p_endpoint) > 500 or substring(p_endpoint from '^https://([^/?#]*)') is distinct from cloud_adapter_host(p_adapter) then
      raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: endpoint_wrong_host: the endpoint''s host must be %', cloud_adapter_host(p_adapter) using errcode = 'P0001'; end if;
    if p_runtime is distinct from 'cloud:' || p_adapter then
      raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: a cloud profile''s runtime is cloud:<adapter>' using errcode = 'P0001'; end if;
    -- DEC-318 (REQ-AI-07): what each request on the organization's key reserves against the shared cap; NaN and overflow refused
    if p_est_cost_usd is null or not (round(p_est_cost_usd, 4) > 0 and round(p_est_cost_usd, 4) < 100000000) then
      raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: estimate_required: a cloud profile needs its estimated cost per request in USD, above zero (DEC-318)' using errcode = 'P0001'; end if;
  else   -- a workstation entry, as 0100
    if p_runtime is null or p_runtime not in ('lmstudio', 'ollama') then
      if not god_set_aside('core:workstation_runtime', 'installation', god_installation_id()) then raise exception 'ERR_UNPROCESSABLE: [core:workstation_runtime] This is refused because a workstation profile runs on lmstudio or ollama. Choose one of them, or name a cloud adapter and its endpoint. Detail: runtime must be lmstudio or ollama for a workstation profile (a cloud profile names its adapter and endpoint)' using errcode = 'P0001'; end if; end if;
    if p_route_class is distinct from 'local' then
      if not god_set_aside('core:workstation_route_local', 'installation', god_installation_id()) then raise exception 'ERR_UNPROCESSABLE: [core:workstation_route_local] This is refused because a workstation profile''s route class is local. Choose the local route class. Detail: route class must be local for a workstation runtime' using errcode = 'P0001'; end if; end if;
    if p_est_cost_usd is not null then
      if not god_set_aside('core:estimate_not_cloud', 'installation', god_installation_id()) then raise exception 'ERR_UNPROCESSABLE: [core:estimate_not_cloud] This is refused because only a cloud profile takes an estimated cost per request. Leave the estimate empty for a workstation profile. Detail: estimate_not_cloud: only a cloud profile takes an estimated cost per request' using errcode = 'P0001'; end if; end if;
  end if;
  if p_tier is null or p_tier not in ('T1', 'T2') then   -- DEC-019: T2 for protected content, T1 for synthetic fixtures; T0 never, T3 reserved
    if not god_set_aside('core:tier_not_allowed', 'installation', god_installation_id()) then raise exception 'ERR_UNPROCESSABLE: [core:tier_not_allowed] This is refused because a profile''s tier is T1 or T2: T2 for protected content, T1 for synthetic fixtures. Choose T1 or T2. Detail: tier must be T1 or T2 (DEC-019)' using errcode = 'P0001'; end if; end if;
  if p_evaluation_sha256 is not null and p_evaluation_sha256 !~ '^[0-9a-f]{64}$' then   -- a value profiles cannot store (review round 2, L-c)
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the evaluation SHA-256 is 64 lowercase hexadecimal characters' using errcode = 'P0001'; end if;
  if coalesce(btrim(p_evaluation_ref), '') = '' or p_evaluation_sha256 is null or p_evaluated_at is null then
    if not god_set_aside('core:evaluation_missing', 'installation', god_installation_id()) then raise exception 'ERR_UNPROCESSABLE: [core:evaluation_missing] This is refused because a profile is added and enabled only with its evaluation record: the report path, its SHA-256 and the evaluation date. Add the catalog entry with its evaluation; a profile already in the catalog without one is added again under a new name. Detail: a catalog entry needs its evaluation record: report path, its SHA-256 and the evaluation date (REQ-AI-03, AC-06)' using errcode = 'P0001'; end if; end if;
  if exists (select 1 from profiles where name = p_name) then
    v_resp := replay(p_request_id, 'add_catalog_profile', p_actor); if v_resp is not null then return v_resp; end if;   -- the first copy can have added it
    raise exception 'ERR_CONFLICT: [core:invariant] This would break an internal invariant of the records, which no act changes: a profile with this name exists' using errcode = 'P0001'; end if;
  begin
    insert into profiles (name, runtime, route_class, model_id, model_digest, tier, evaluation_ref, evaluation_sha256, evaluated_at, adapter, endpoint,
                          paid, est_cost_usd, created_by)
      values (p_name, p_runtime, p_route_class, p_model_id, p_model_digest, p_tier, p_evaluation_ref, p_evaluation_sha256, p_evaluated_at, p_adapter, p_endpoint,
              p_adapter is not null, coalesce(round(p_est_cost_usd, 4), 0), p_actor)
      returning id into v_id;
  exception when unique_violation then   -- a concurrent add of the same name
    v_resp := replay(p_request_id, 'add_catalog_profile', p_actor); if v_resp is not null then return v_resp; end if;   -- a second copy of this request that waited here gets the first answer
    raise exception 'ERR_CONFLICT: [core:invariant] This would break an internal invariant of the records, which no act changes: a profile with this name exists' using errcode = 'P0001';
  end;
  v_resp := jsonb_build_object('status', 'added', 'profile_id', v_id, 'enabled', false);
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'add_catalog_profile', p_actor, v_resp);
  return v_resp;
end $function$;

-- 6. A different defect: an agent account that is not current, with a membership that is. When a GOD act set aside
--    agent:account_not_current, add_member inserted a second current membership and the call was a 500 (memberships_one_current).
--    It now answers `unchanged` from the membership row. No table and no data change.

CREATE OR REPLACE FUNCTION public.add_member(p_project uuid, p_user uuid, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_agent boolean;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'add_member', p_actor); if v_resp is not null then return v_resp; end if;
  v_agent := exists (select 1 from service_identities where user_id = p_user and purpose = 'agent');
  if not (v_agent and p_actor is not null and is_org_admin(p_actor)) then
    if not is_current_member(p_project, p_actor) then if not god_set_aside('C-06-membership', 'projects', p_project) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;
    perform 1 from projects where id = p_project for update;                     -- serializes membership changes on this project (F-099)
    if not is_current_approver(p_project, p_actor) then if not god_set_aside('sdd:not_approver', 'projects', p_project) then raise exception 'ERR_FORBIDDEN: [sdd:not_approver] This is refused because only the project''s designated approver does this. Ask the approver, or ask the organization owner to appoint a new approver.' using errcode = 'P0001'; end if; end if;   -- under the lock (review4)
  else
    -- S adds an agent account to any project, a member of it or not (ADR-019 point 1)
    perform 1 from projects where id = p_project for update;                     -- serializes membership changes on this project (F-099)
    if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  end if;
  perform 1 from users where id = p_user for share;                              -- waits for an admission end in flight (0135)
  if v_agent then
    perform 1 from service_identities where user_id = p_user for share;           -- waits for a retirement in flight
    if not agent_account_current(p_user) then if not god_set_aside('agent:account_not_current', 'projects', p_project) then raise exception 'ERR_FORBIDDEN: [agent:account_not_current] This is refused because the agent account is retired or has no current credential. Detail: %', agent_account_not_current_detail(p_user) using errcode = 'P0001'; end if; end if;
  elsif not is_admitted(p_user) then if not god_set_aside('sdd:person_not_admitted', 'projects', p_project) then raise exception 'ERR_UNPROCESSABLE: [sdd:person_not_admitted] This is refused because the person named must be an admitted person, not an agent or service identity. Name an admitted person. Detail: user is not admitted' using errcode = 'P0001'; end if; end if;
  -- the membership row decides, not is_current_member: that is also false for an account that is not current while its row is
  if exists (select 1 from memberships where project_id = p_project and user_id = p_user and effective_to is null) then
    v_resp := jsonb_build_object('status', 'unchanged', 'project_id', p_project, 'user_id', p_user);
  else
    insert into memberships (project_id, user_id, created_by) values (p_project, p_user, p_actor);
    v_resp := jsonb_build_object('status', 'added', 'project_id', p_project, 'user_id', p_user);
  end if;
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'add_member', p_actor, v_resp);
  return v_resp;
end $function$;

-- 7. A check before the first exclusive lock, or in a function that has none: the first copy can be done between the look and the check.
--    The look now also comes directly before the refusal, or before the answer `unchanged` or `nothing`. See also point 4.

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
    v_resp := replay(p_request_id, 'first_owner', p_actor); if v_resp is not null then return v_resp; end if;   -- the first copy can have made this owner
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
  if v_email is null or owner_identity_refusal(p_actor, v_email) is not null then
    v_resp := replay(p_request_id, 'recover_owner', p_actor); if v_resp is not null then return v_resp; end if;   -- the first copy can have done this recovery
    return v_nothing;
  end if;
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
    begin
      perform god_act_usable_codes(p_god_act, 'approve_god_act', 'god_acts', p_act::text, p_actor);
    exception when others then
      v_resp := replay(p_request_id, 'approve_god_act', p_actor); if v_resp is not null then return v_resp; end if;   -- the first copy can have used the act
      raise;
    end;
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

CREATE OR REPLACE FUNCTION public.set_entitlement_fetch(p_state text, p_actor uuid, p_request_id uuid, p_channel text DEFAULT 'session'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; s entitlement_fetch_switches;
begin
  if p_channel is distinct from 'session' then
    raise exception 'ERR_FORBIDDEN: [channel:approval_needs_session] An approval is given only in the person''s signed-in browser session, never with a credential.' using errcode = 'P0001';
  end if;
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'set_entitlement_fetch', p_actor); if v_resp is not null then return v_resp; end if;
  -- only S; the entitlement is outside GOD acts (REQ-ENT-04), so no GOD act sets this refusal aside
  if p_actor is null or not is_admitted(p_actor) or not is_org_admin(p_actor) then
    raise exception 'ERR_FORBIDDEN: [core:not_owner] Only the organization owner does this.' using errcode = 'P0001';
  end if;
  if p_state is null or p_state not in ('on', 'off') then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: state must be on or off' using errcode = 'P0001';
  end if;
  if entitlement_fetch_state() = p_state then
    v_resp := replay(p_request_id, 'set_entitlement_fetch', p_actor); if v_resp is not null then return v_resp; end if;   -- the first copy can have set it
    return jsonb_build_object('status', 'unchanged', 'state', p_state);   -- writes nothing
  end if;
  insert into entitlement_fetch_switches (state, set_by, request_id) values (p_state, p_actor, p_request_id) returning * into s;
  return log_and_return(p_request_id, 'set_entitlement_fetch', p_actor, jsonb_build_object('status', 'set', 'state', s.state, 'set_at', s.set_at));
end $function$;

-- 8. An insert that waits on a unique key which is not the request id. The second copy got a 500. It now gets the first answer. Another
--    request that clashes on the same key gets a refusal with a rule code. The clash of any other unique key stays the error that it is.

CREATE OR REPLACE FUNCTION public.create_generation_contract(p_project uuid, p_revision uuid, p_name text, p_recipe_sha256 text, p_allowed_inputs jsonb, p_dependency_pins jsonb, p_profile_bounds jsonb, p_declared_network jsonb, p_deciding_checks jsonb, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_key text; v_id uuid; v_version integer; v_sha text; v_rev_status text;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'create_generation_contract', p_actor); if v_resp is not null then return v_resp; end if;
  if not is_current_member(p_project, p_actor) then if not god_set_aside('C-06-membership', 'projects', p_project) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;
  if p_revision is not null then
    select status into v_rev_status from package_revisions where id = p_revision and project_id = p_project;
    if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
    if not is_current_approver(p_project, p_actor) then   -- REQ-SRC-09: binding is the approval, whatever the revision's status (0104)
      if not god_set_aside('sdd:not_approver', 'projects', p_project) then raise exception 'ERR_FORBIDDEN: [sdd:not_approver] This is refused because only the project''s designated approver does this. Ask the approver, or ask the organization owner to appoint a new approver. Detail: only the approver binds a generation contract to a revision' using errcode = 'P0001'; end if;
    end if;
  end if;
  if jsonb_typeof(p_deciding_checks) is distinct from 'array' then
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: deciding checks must be approved before generation' using errcode = 'P0001';
  end if;
  if jsonb_array_length(p_deciding_checks) = 0 then if not god_set_aside('sdd:deciding_checks_missing', 'projects', p_project) then raise exception 'ERR_UNPROCESSABLE: [sdd:deciding_checks_missing] This is refused because a generation contract names at least one approved deciding check. Name the approved deciding checks. Detail: deciding checks must be approved before generation' using errcode = 'P0001'; end if; end if;
  select coalesce(max(version), 0) + 1 into v_version from generation_contracts where project_id = p_project and name = p_name;
  v_sha := canonical_sha256(jsonb_build_object('name', p_name, 'version', v_version, 'recipe_sha256', p_recipe_sha256, 'allowed_inputs', p_allowed_inputs, 'dependency_pins', p_dependency_pins, 'profile_bounds', p_profile_bounds, 'declared_network', p_declared_network, 'deciding_checks', p_deciding_checks));
  begin
    insert into generation_contracts (project_id, revision_id, name, version, recipe_sha256, allowed_inputs, dependency_pins, profile_bounds, declared_network, deciding_checks, contract_sha256, frozen_at, created_by)
      values (p_project, p_revision, p_name, v_version, p_recipe_sha256, p_allowed_inputs, p_dependency_pins, p_profile_bounds, p_declared_network, p_deciding_checks, v_sha, now(), p_actor) returning id into v_id;
  exception when unique_violation then
    -- a second copy of this request waited here for the first one and gets its answer; the clash of another unique key goes on as it is
    get stacked diagnostics v_key = constraint_name;
    v_resp := replay(p_request_id, 'create_generation_contract', p_actor); if v_resp is not null then return v_resp; end if;
    if v_key is distinct from 'generation_contracts_project_id_name_version_key' then raise; end if;
    raise exception 'ERR_CONFLICT: [sdd:invariant] This would break an internal invariant of the records, which no act changes: another request made a contract of this name at the same time; reload and try again' using errcode = 'P0001';
  end;
  return log_and_return(p_request_id, 'create_generation_contract', p_actor, jsonb_build_object('status', 'frozen', 'contract_id', v_id, 'version', v_version, 'contract_sha256', v_sha));
end $function$;

CREATE OR REPLACE FUNCTION public.set_runner(p_agent_account uuid, p_name text, p_profile uuid, p_daily_cap_usd numeric, p_monthly_cap_usd numeric, p_provider_limit_confirmed boolean, p_actor uuid, p_request_id uuid, p_channel text DEFAULT 'session'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_key text; r runners; v_new boolean := false;
begin
  if p_channel is distinct from 'session' then
    raise exception 'ERR_FORBIDDEN: [channel:approval_needs_session] An approval is given only in the person''s signed-in browser session, never with a credential.' using errcode = 'P0001';
  end if;
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'set_runner', p_actor); if v_resp is not null then return v_resp; end if;
  if p_actor is null or not is_org_admin(p_actor) or not is_admitted(p_actor) then
    if not god_set_aside('core:not_owner', 'users', p_agent_account) then
      raise exception 'ERR_FORBIDDEN: [core:not_owner] Only the organization owner does this: only the organization owner sets a runner and its caps.' using errcode = 'P0001';
    end if;
  end if;
  if not exists (select 1 from service_identities s where s.user_id = p_agent_account and s.purpose = 'agent') then
    raise exception 'ERR_NOT_FOUND: [core:record_missing] The record named does not exist: no such agent account' using errcode = 'P0002';
  end if;
  if exists (select 1 from service_identities s where s.user_id = p_agent_account and s.retired_at is not null)
     and not god_set_aside('core:identity_retired', 'users', p_agent_account) then
    raise exception 'ERR_UNPROCESSABLE: [core:identity_retired] This is refused because this agent or service identity is retired, and a retired identity is never used again. Register a new identity instead.' using errcode = 'P0001';
  end if;
  if coalesce(length(btrim(p_name)), 0) not between 1 and 200
     or p_daily_cap_usd is null or p_daily_cap_usd <= 0 or p_daily_cap_usd = 'NaN'::numeric or p_daily_cap_usd >= 100000000
     or p_monthly_cap_usd is null or p_monthly_cap_usd <= 0 or p_monthly_cap_usd = 'NaN'::numeric or p_monthly_cap_usd >= 100000000
     or p_daily_cap_usd > p_monthly_cap_usd then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: a runner has a name (1 to 200 characters) and a daily and a monthly cap in USD above zero and below 100000000, the daily cap no higher than the monthly cap' using errcode = 'P0001';
  end if;
  if p_profile is not null and not exists (select 1 from profiles p where p.id = p_profile) then
    raise exception 'ERR_NOT_FOUND: [core:record_missing] The record named does not exist: no such AI profile in the catalog' using errcode = 'P0002';
  end if;
  -- REQ-RUN-04: S names a profile for the runner only after confirming the provider's own limit on its key
  if p_profile is not null and p_provider_limit_confirmed is distinct from true
     and not god_set_aside('agent:runner_limit_not_confirmed', 'users', p_agent_account) then
    raise exception 'ERR_UNPROCESSABLE: [agent:runner_limit_not_confirmed] This is refused because the organization owner names an AI profile for a runner only after confirming that the provider''s own spending limit on the runner''s key is no higher than its daily cap. Confirm it.' using errcode = 'P0001';
  end if;
  select * into r from runners where agent_account = p_agent_account for update;
  if not found then
    begin
      insert into runners (agent_account, name, created_by) values (p_agent_account, btrim(p_name), p_actor) returning * into r;
    exception when unique_violation then
      -- a second copy of this request waited here for the first one and gets its answer; the clash of another unique key goes on as it is
      get stacked diagnostics v_key = constraint_name;
      v_resp := replay(p_request_id, 'set_runner', p_actor); if v_resp is not null then return v_resp; end if;
      if v_key is distinct from 'runners_agent_account_key' then raise; end if;
      raise exception 'ERR_CONFLICT: [core:invariant] This would break an internal invariant of the records, which no act changes: another request set a runner for this agent account at the same time; reload and try again' using errcode = 'P0001';
    end;
    v_new := true;
  end if;
  update runners set name = btrim(p_name), profile_id = p_profile, daily_cap_usd = p_daily_cap_usd, monthly_cap_usd = p_monthly_cap_usd,
         profile_limit_confirmed_at = case when p_profile is null then null else now() end,
         profile_limit_confirmed_by = case when p_profile is null then null else p_actor end
   where id = r.id returning * into r;
  return log_and_return(p_request_id, 'set_runner', p_actor,
    jsonb_build_object('status', case when v_new then 'created' else 'changed' end, 'runner', runner_json(r, p_actor)));
end $function$;
