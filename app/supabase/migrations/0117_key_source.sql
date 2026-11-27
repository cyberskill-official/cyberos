-- CyberOS SDD — schema v0, part 117: the key source of a cloud request, its cap and its rechecks (T-KEYS01-05; spec v0.14 §19
-- REQ-KEY-01, REQ-KEY-05, REQ-KEY-06; AC-KEY-02, AC-KEY-04, AC-74; ADR-010 point 4; plan §17 and §6 rows KEY-02, KEY-04 and 74;
-- DEC-300, DEC-306). Signatures and grants of the patched functions are unchanged.
--
-- inference_jobs           key_source (organization or member), key_owner (the member, for a member key) and key_id (the chosen
--                          provider_keys row's id, not a foreign key: jobs restore without key rows), chosen once at creation;
--                          reported_usage, a member-key request's reported usage, stored for reporting only (REQ-KEY-05).
-- cloud_key_choice         REQ-KEY-01's order: the requester's own key when S allows member keys for the profile and the requester
--                          has one (saved or invalid); otherwise the organization's key; otherwise none.
-- cloud_job_refusal        the one derived state the send and the result read (DEC-248 (2)), in REQ-KEY-06's order: the requester's
--                          admission and membership (requester_not_member); REQ-AI-13 (paused, profile_unavailable); the chosen row:
--                          gone or no longer the chosen id (removed, replaced, withdrawn, ended with the admission) or, for a member
--                          key, the permission withdrawn: key_unavailable; invalid: key_invalid.
-- create_inference_request as 0044/0105/0109, and for a cloud profile the source is chosen and stored with the job; an invalid chosen
--                          key refuses key_invalid, no key key_unavailable; a member-key request reserves nothing against the cap
--                          and is never refused for it; an organization-key request keeps REQ-AI-07.
-- cloud_claim              as 0114, and before claiming it reads cloud_job_refusal: a refused job ends refused with its reason, its
--                          reservation released, and is answered {status: refused}; nothing is sent. The claim answers the key's
--                          source and row id for the sender's one read.
-- cloud_result             as 0114, and the same recheck before the result is stored (answered, so the end commits); a member-key
--                          result's usage is stored in reported_usage.
-- cloud_fail               as 0114; key_invalid (the provider's 401) marks the chosen row invalid with its history entry in the same
--                          transaction; key_unavailable (no key-encryption key, or a row that does not decrypt) ends the job refused
--                          key_unavailable, not failed, and the row is left as it is (REQ-KEY-07).

alter table inference_jobs add column if not exists key_source text check (key_source in ('organization', 'member'));
alter table inference_jobs add column if not exists key_owner uuid;
alter table inference_jobs add column if not exists key_id uuid;
alter table inference_jobs add column if not exists reported_usage jsonb;
alter table inference_jobs add constraint inference_jobs_key_check check ((key_source = 'member') = (key_owner is not null) and (key_source is null) = (key_id is null));

create or replace function cloud_key_choice(p_profile uuid, p_user uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(
    (select jsonb_build_object('source', 'member', 'owner', k.owner_user, 'key_id', k.id, 'state', k.state) from provider_keys k
      where member_keys_allowed(p_profile) and k.profile_id = p_profile and k.owner_kind = 'member' and k.owner_user = p_user),
    (select jsonb_build_object('source', 'organization', 'owner', null, 'key_id', k.id, 'state', k.state) from provider_keys k
      where k.profile_id = p_profile and k.owner_kind = 'organization'));
$$;
revoke execute on function cloud_key_choice(uuid, uuid) from public, anon, authenticated, service_role;

create or replace function cloud_job_refusal(p_job uuid) returns text
language sql stable security definer set search_path = public as $$
  select case
    when not is_admitted(j.created_by) or not is_current_member(j.project_id, j.created_by) then 'requester_not_member'
    when inference_request_refusal(j.project_id, j.profile_id) is not null then inference_request_refusal(j.project_id, j.profile_id)
    when j.key_id is null then 'key_unavailable'
    when k.id is null then 'key_unavailable'
    when j.key_source = 'member' and not member_keys_allowed(j.profile_id) then 'key_unavailable'
    when k.state = 'invalid' then 'key_invalid'
  end
  from inference_jobs j left join provider_keys k on k.id = j.key_id where j.id = p_job;
$$;
revoke execute on function cloud_job_refusal(uuid) from public, anon, authenticated;
grant execute on function cloud_job_refusal(uuid) to service_role;

-- A held or queued cloud job ended refused with its reason, its reservation released.
create or replace function end_cloud_job_refused(p_job uuid, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform maintenance_guard();
  update inference_jobs set status = 'refused', refusal_reason = p_reason, expires_at = null, lease_until = null, claim_id = null, completed_at = now() where id = p_job;
  update allowance_reservations set status = 'released', amount_usd = 0 where job_id = p_job and status = 'reserved';
end $$;
revoke execute on function end_cloud_job_refused(uuid, text) from public, anon, authenticated, service_role;

create or replace function create_inference_request(p_conversation uuid, p_profile uuid, p_operation text, p_prompt_version text, p_actor uuid, p_request_id uuid)
 returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare v_resp jsonb; v_project uuid; v_draft uuid; v_version integer; v_draft_sha text; v_ctx jsonb; v_req jsonb; v_req_sha text;
        v_pid uuid; v_pname text; v_pruntime text; v_proute text; v_pmodel text; v_ppaid boolean; v_pcost numeric; v_penabled boolean; v_peligible boolean;
        v_status text; v_reason text; v_paused_reason text; v_job uuid; v_reservation jsonb; v_amount numeric := 0; v_key jsonb;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'create_inference_request', p_actor); if v_resp is not null then return v_resp; end if;
  select c.project_id, c.draft_id into v_project, v_draft from conversations c where c.id = p_conversation and c.status = 'open';
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if not is_current_member(v_project, p_actor) then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  perform 1 from conversations where id = p_conversation for no key update;      -- one request in flight, also under concurrency (F-091)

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
  select inference_request_refusal(v_project, v_pid), (select paused_reason from project_settings where project_id = v_project)
    into v_reason, v_paused_reason;   -- the creation conditions, read again at hand-out and result (0105)
  if v_reason is null and v_proute = 'cloud' then   -- REQ-KEY-01: the source, chosen once, looked up from the profile (0117)
    v_key := cloud_key_choice(v_pid, p_actor);
    v_reason := case when v_key is null then 'key_unavailable' when v_key->>'state' = 'invalid' then 'key_invalid' end;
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

  v_resp := jsonb_build_object('status', coalesce(v_status, 'queued'), 'reason', v_reason, 'job_id', v_job, 'request', v_req, 'request_sha256', v_req_sha, 'allowance', allowance_status(),
    'paused_reason', case when v_reason = 'paused' then v_paused_reason end,   -- 0109
    'key_source', case when v_status is null then v_key->>'source' end);         -- 0117
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'create_inference_request', p_actor, v_resp);
  return v_resp;
end $function$;

create or replace function cloud_claim(p_job uuid)
 returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare v_job inference_jobs; v_prof profiles; v_claim uuid := gen_random_uuid(); v_refusal text;
begin
  perform maintenance_guard();
  perform expire_jobs();   -- a lapsed lease requeued, an expired job ended, a paused or unavailable one refused (0105)
  select j.* into v_job from inference_jobs j join profiles p on p.id = j.profile_id
    where j.id = p_job and j.status = 'queued' and j.expires_at > now() and p.route_class = 'cloud'
    for update of j skip locked;
  if not found then return jsonb_build_object('status', 'none', 'job_id', p_job); end if;
  v_refusal := cloud_job_refusal(v_job.id);   -- REQ-KEY-06 at the send, before any key is read (0117)
  if v_refusal is not null then
    perform end_cloud_job_refused(v_job.id, v_refusal);
    return jsonb_build_object('status', 'refused', 'job_id', v_job.id, 'reason', v_refusal);
  end if;
  select * into v_prof from profiles where id = v_job.profile_id;
  update inference_jobs set status = 'claimed', device_id = null, lease_until = now() + interval '180 seconds', claim_id = v_claim, attempts = attempts + 1
   where id = v_job.id;
  return jsonb_build_object('status', 'claimed', 'job_id', v_job.id, 'claim_id', v_claim, 'attempt', v_job.attempts + 1, 'lease_seconds', 180,
    'expires_in_seconds', greatest(0, floor(extract(epoch from (v_job.expires_at - now()))))::integer,
    'request', v_job.request, 'request_sha256', v_job.request_sha256, 'material', connector_material(v_job.id),
    'created_by', v_job.created_by, 'project_id', v_job.project_id,
    'key', jsonb_build_object('source', v_job.key_source, 'key_id', v_job.key_id),
    'profile', jsonb_build_object('id', v_prof.id, 'adapter', v_prof.adapter, 'endpoint', v_prof.endpoint, 'model_id', v_prof.model_id));
end $function$;

create or replace function cloud_result(p_job uuid, p_claim uuid, p_result jsonb, p_request_id uuid)
 returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare v_resp jsonb; v_user uuid; v_job inference_jobs; v_refusal text;
begin
  perform maintenance_guard();
  select created_by into v_user from inference_jobs where id = p_job;
  if not found then raise exception 'ERR_STALE: job not held by the server' using errcode = 'P0001'; end if;
  v_resp := connector_replay(p_request_id, 'cloud_result', v_user, p_job); if v_resp is not null then return v_resp; end if;
  perform check_result_envelope(p_result);
  -- REQ-KEY-06 at the result (0117): read on the job the server holds under this claim, before the requester's membership raises
  perform 1 from inference_jobs where id = p_job and status = 'claimed' and device_id is null and claim_id = p_claim for update;
  if found then
    v_refusal := cloud_job_refusal(p_job);
    if v_refusal is not null then
      perform end_cloud_job_refused(p_job, v_refusal);
      v_resp := jsonb_build_object('status', 'refused', 'job_id', p_job, 'reason', v_refusal, 'proposed', false);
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

create or replace function cloud_fail(p_job uuid, p_claim uuid, p_reason text, p_http_status integer, p_detail text, p_request_id uuid)
 returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare v_resp jsonb; v_user uuid; v_key uuid; v_row provider_keys;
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
  perform job_held(p_job, p_claim, null, v_user);
  if p_reason = 'key_unavailable' then   -- REQ-KEY-07: refused, the row left as it is; reported by the sender by slot and time (0117)
    perform end_cloud_job_refused(p_job, 'key_unavailable');
    v_resp := jsonb_build_object('status', 'refused', 'job_id', p_job, 'reason', 'key_unavailable', 'proposed', false);
    insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'cloud_fail', v_user, v_resp);
    return v_resp;
  end if;
  if p_reason = 'key_invalid' then   -- REQ-KEY-06: the provider refused the chosen key: that row, and only it, is marked (0117)
    select * into v_row from provider_keys where id = v_key for update;
    if found and v_row.state = 'saved' then
      update provider_keys set state = 'invalid' where id = v_key;
      insert into provider_key_events (profile_id, owner_kind, owner_user, actor_id, event, request_id)
        values (v_row.profile_id, v_row.owner_kind, v_row.owner_user, null, 'marked_invalid', p_request_id);
    end if;
  end if;
  -- ADR-010 point 6: a provider's failure is its code and HTTP status, never its text; a detail only from the application's own checks.
  return fail_held_job(p_job, jsonb_build_object('reason', p_reason, 'http_status', p_http_status,
    'detail', case when p_reason in ('invalid_request', 'invalid_output', 'tool_call_output') then left(coalesce(p_detail, ''), 500)
                   when p_http_status is not null then format('HTTP %s', p_http_status) else '' end),
    v_user, 'cloud_fail', p_request_id);
end $function$;
