-- CyberOS SDD — schema v0, part 119: the agent review's fixes for SDD-KEYS-01 (review of bc5dbf1a7: H1, M1, M2, L1, L2, L10;
-- spec v0.14 §19 REQ-KEY-02, REQ-KEY-06, REQ-KEY-07, REQ-KEY-09; ADR-010 points 2 and 4; DEC-248 clause 3). Signatures and grants of
-- the patched functions are unchanged.
--
-- save_provider_key    locks the actor's users row and, for a member key, the profile's row (share) before reading admission and
--                      permission, so a save racing an admission end or a withdrawal waits for it and is refused, and no member
--                      key outlives either (H1).
-- cloud_fail           reads cloud_job_refusal first, as cloud_result does: a change during the provider call (key removed, replaced
--                      or withdrawn, profile paused or disabled, requester out) ends the job refused with its reason (M1, L10); the
--                      provider's 401 marks the key through mark_provider_key_invalid, the one writer of that change (L2).
-- provider_keys_status the operator's diagnostics read (M2): per key-encryption-key version, how many rows and each row's slot and
--                      saved time (profile, owner kind), never a key or a ciphertext; diagnostics names the rows whose version is
--                      not configured, so a lost key-encryption key is seen before members report unavailable keys.
-- revoke               the internal cores of 0114 (store_job_result, fail_held_job, job_renew, job_held, check_result_envelope) are
--                      executable only through their security definer callers (L1).

create or replace function save_provider_key(p_key_id uuid, p_profile uuid, p_owner_kind text, p_ciphertext text, p_nonce text, p_kek_version integer, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_owner uuid; v_provider text; v_old uuid; v_at timestamptz := now();
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'save_provider_key', p_actor); if v_resp is not null then return v_resp; end if;
  if p_owner_kind not in ('organization', 'member') then raise exception 'ERR_UNPROCESSABLE: owner kind must be organization or member' using errcode = 'P0001'; end if;
  -- review H1: the actor's row and, for a member key, the profile's row are locked (share) before they are read, so a save waits for
  -- an admission end (users for update) or a withdrawal (profiles for update) in flight and then sees it, and refuses (0119)
  perform 1 from users where id = p_actor for share;
  if p_owner_kind = 'member' then perform 1 from profiles where id = p_profile for share; end if;
  if p_actor is null or not is_admitted(p_actor) or (p_owner_kind = 'organization' and not is_org_admin(p_actor)) then
    return jsonb_build_object('status', 'refused', 'reason', 'not_owner');   -- REQ-KEY-03, REQ-KEY-04: nothing stored
  end if;
  if not exists (select 1 from profiles where id = p_profile) then raise exception 'ERR_NOT_FOUND: no such profile' using errcode = 'P0001'; end if;
  v_provider := profile_key_provider(p_profile);
  if v_provider is null then raise exception 'ERR_UNPROCESSABLE: a key belongs to a cloud profile of the catalog (REQ-KEY-01)' using errcode = 'P0001'; end if;
  v_owner := case when p_owner_kind = 'member' then p_actor end;
  perform provider_key_slot_lock(p_profile, p_owner_kind, v_owner);
  if p_owner_kind = 'member' and not member_keys_allowed(p_profile) then
    return jsonb_build_object('status', 'refused', 'reason', 'member_keys_not_allowed');   -- REQ-KEY-02: nothing stored
  end if;
  select id into v_old from provider_keys where profile_id = p_profile and owner_kind = p_owner_kind and owner_user is not distinct from v_owner;
  delete from provider_keys where id = v_old;   -- a replacement: the old row goes in the same transaction (ADR-010 point 1)
  insert into provider_keys (id, profile_id, owner_kind, owner_user, provider, state, ciphertext, nonce, kek_version, saved_at, saved_by)
    values (p_key_id, p_profile, p_owner_kind, v_owner, v_provider, 'saved', p_ciphertext, p_nonce, p_kek_version, v_at, p_actor);
  insert into provider_key_events (profile_id, owner_kind, owner_user, actor_id, event, request_id, at)
    values (p_profile, p_owner_kind, v_owner, p_actor, case when v_old is null then 'saved' else 'replaced' end, p_request_id, v_at);
  v_resp := jsonb_build_object('status', case when v_old is null then 'saved' else 'replaced' end, 'state', 'saved', 'saved_at', v_at);
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'save_provider_key', p_actor, v_resp);
  return v_resp;
end $function$;

create or replace function cloud_fail(p_job uuid, p_claim uuid, p_reason text, p_http_status integer, p_detail text, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_user uuid; v_key uuid; v_refusal text;
begin
  perform maintenance_guard();
  select created_by, key_id into v_user, v_key from inference_jobs where id = p_job;
  if not found then raise exception 'ERR_STALE: job not held by the server' using errcode = 'P0001'; end if;
  v_resp := connector_replay(p_request_id, 'cloud_fail', v_user, p_job); if v_resp is not null then return v_resp; end if;
  if p_reason is null or p_reason not in ('key_unavailable', 'key_invalid', 'provider_forbidden', 'provider_rate_limited', 'provider_unavailable',
                      'provider_error', 'provider_timeout', 'provider_unreachable', 'invalid_request', 'invalid_output', 'tool_call_output') then
    raise exception 'ERR_UNPROCESSABLE: unknown failure reason' using errcode = 'P0001';
  end if;
  if p_http_status is not null and (p_http_status < 100 or p_http_status > 599) then
    raise exception 'ERR_UNPROCESSABLE: http status out of range' using errcode = 'P0001';
  end if;
  -- review M1: REQ-KEY-06 at the result, as cloud_result reads it (0119): on the job the server holds under this claim, before the
  -- requester's membership raises; a change during the provider call ends the job refused with its reason, nothing marked
  perform 1 from inference_jobs where id = p_job and status = 'claimed' and device_id is null and claim_id = p_claim for update;
  if found then
    v_refusal := cloud_job_refusal(p_job);
    if v_refusal is not null then
      perform end_cloud_job_refused(p_job, v_refusal);
      v_resp := jsonb_build_object('status', 'refused', 'job_id', p_job, 'reason', v_refusal, 'proposed', false);
      insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'cloud_fail', v_user, v_resp);
      return v_resp;
    end if;
  end if;
  perform job_held(p_job, p_claim, null, v_user);
  if p_reason = 'key_unavailable' then   -- REQ-KEY-07: refused, the row left as it is; reported by the sender by slot and time (0117)
    perform end_cloud_job_refused(p_job, 'key_unavailable');
    v_resp := jsonb_build_object('status', 'refused', 'job_id', p_job, 'reason', 'key_unavailable', 'proposed', false);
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

create or replace function provider_keys_status() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('kek_version', v.kek_version, 'rows', v.n, 'slots', v.slots) order by v.kek_version), '[]'::jsonb)
  from (select kek_version, count(*)::int as n,
               jsonb_agg(jsonb_build_object('profile_id', profile_id, 'owner_kind', owner_kind, 'saved_at', saved_at) order by saved_at, id) as slots
          from provider_keys group by kek_version) v;
$$;
revoke execute on function provider_keys_status() from public, anon, authenticated;
grant execute on function provider_keys_status() to service_role;

revoke execute on function store_job_result(inference_jobs, jsonb, uuid, text, uuid, uuid) from service_role;
revoke execute on function fail_held_job(uuid, jsonb, uuid, text, uuid) from service_role;
revoke execute on function job_renew(uuid, uuid, uuid, uuid, integer) from service_role;
revoke execute on function job_held(uuid, uuid, uuid, uuid) from service_role;
revoke execute on function check_result_envelope(jsonb) from service_role;
