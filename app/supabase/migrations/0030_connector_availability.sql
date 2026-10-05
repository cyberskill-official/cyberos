-- CyberOS SDD — schema v0, part 30: sleep, disconnect and unload — explicit unavailability, no silent fallback, stale-result
-- rejection (T-AIPORT01-04; architecture §7 "Failure"; ADR-003; spec REQ-AI-09, REQ-AI-10, §13 "AI unavailable … or device
-- asleep", AC-27; plan §4.9 rule 3 availability events; Gate 1 DEC-063 under revision v0.5).
-- Redefines expire_jobs (0010), connector_claim (0029), connector_renew (0028), connector_result (0029), connector_fail (0029),
-- connector_held_job (0028); the claim-less signatures of renew, result, fail and held_job are dropped.
-- - Every claim gets a fresh claim id; renew, result and fail must present it. A device that slept through its lease, had the
--   job re-queued and claimed it again cannot deliver the result it computed under the earlier claim (stale result → 412).
-- - Interruptions are recorded on the job as availability events, never silently dropped: a lapsed lease (the device stopped
--   renewing — sleep, disconnect, unload, crash), expiry while queued (no workstation took it) and expiry while running.
--   An expired job's reservation is released.
-- - inference_job_view: what the GUI shows for one job to a current member — waiting, running, completed, failed, expired,
--   cancelled — and "unavailable" with its reason while the job waits and none of the requester's paired workstations has
--   called in for 45 s. The job is only ever offered to the requester's own paired devices; nothing reroutes it.
-- - cancel_inference_job: the requester stops a waiting or running job; a running connector loses its lease and posts nothing.
-- - One AI request in flight per conversation: a second one while a job is queued or running is refused (409), so a retry
--   cannot produce duplicate proposals; a retry after a failure, expiry or cancellation is an explicit new request.
-- - Failure reason runtime_unavailable: the runtime is not running, the model was unloaded mid-call, or it ran out of resources.

alter table inference_jobs add column if not exists claim_id uuid;
alter table inference_jobs add column if not exists attempts integer not null default 0;
alter table inference_jobs add column if not exists availability jsonb not null default '[]'::jsonb;
alter table inference_jobs add column if not exists cancelled_at timestamptz;

create or replace function expire_jobs() returns integer language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  update inference_jobs set status = 'expired',
         availability = availability || jsonb_build_array(jsonb_build_object('at', now(), 'event', 'expired_waiting', 'detail', 'no paired workstation took the job before it expired'))
   where status = 'queued' and expires_at < now();
  get diagnostics n = row_count;
  update inference_jobs set status = 'expired', lease_until = null, claim_id = null,
         availability = availability || jsonb_build_array(jsonb_build_object('at', now(), 'event', 'expired_running', 'device_id', device_id, 'detail', 'the job expired while a workstation held it'))
   where status = 'claimed' and expires_at < now();
  update inference_jobs set status = 'queued', device_id = null, lease_until = null, claim_id = null,
         availability = availability || jsonb_build_array(jsonb_build_object('at', now(), 'event', 'lease_lapsed', 'device_id', device_id,
                          'detail', 'the workstation stopped renewing its lease (asleep, disconnected, runtime unloaded or stopped)'))
   where status = 'claimed' and lease_until < now() and expires_at >= now();
  update allowance_reservations r set status = 'released', amount_usd = 0
    from inference_jobs j where r.job_id = j.id and j.status = 'expired' and r.status = 'reserved';
  return n;
end $$;

-- One in flight per conversation (refused requests are recorded too, but never block).
create or replace function inference_jobs_one_in_flight() returns trigger language plpgsql set search_path = public as $$
begin
  if new.status in ('queued', 'claimed') and exists (
       select 1 from inference_jobs where conversation_id = new.conversation_id and id <> new.id and status in ('queued', 'claimed')
         and (status = 'claimed' or expires_at > now())) then
    raise exception 'ERR_CONFLICT: an AI request for this conversation is already waiting or running; cancel it or wait for it to finish' using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger if exists inference_jobs_one_in_flight on inference_jobs;
create trigger inference_jobs_one_in_flight before insert on inference_jobs for each row execute function inference_jobs_one_in_flight();

drop function if exists connector_held_job(uuid, uuid, uuid);
create or replace function connector_held_job(p_device uuid, p_user uuid, p_job uuid, p_claim uuid) returns inference_jobs
language plpgsql security definer set search_path = public as $$
declare v_job inference_jobs;
begin
  select * into v_job from inference_jobs where id = p_job for update;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if v_job.device_id is distinct from p_device or v_job.status <> 'claimed' then raise exception 'ERR_STALE: job not held by this device' using errcode = 'P0001'; end if;
  if p_claim is null or v_job.claim_id is distinct from p_claim then raise exception 'ERR_STALE: result from an earlier claim of this job' using errcode = 'P0001'; end if;
  if v_job.lease_until < now() or v_job.expires_at < now() then raise exception 'ERR_STALE: lease or job expired' using errcode = 'P0001'; end if;
  if not is_current_member(v_job.project_id, p_user) then raise exception 'ERR_FORBIDDEN: membership no longer current' using errcode = 'P0001'; end if;
  return v_job;
end $$;

create or replace function connector_claim(p_token_hash text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_dev record; v_job record; v_claim uuid := gen_random_uuid();
begin
  select * into v_dev from devices where token_hash = p_token_hash and revoked_at is null;
  if not found then raise exception 'ERR_FORBIDDEN: unknown or revoked device' using errcode = 'P0001'; end if;
  if not is_admitted(v_dev.user_id) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;
  update devices set last_seen_at = now() where id = v_dev.id;
  perform expire_jobs();
  if exists (select 1 from inference_jobs where device_id = v_dev.id and status = 'claimed' and lease_until > now()) then
    return jsonb_build_object('status', 'busy');   -- one active job per device
  end if;
  select j.* into v_job from inference_jobs j
    where j.status = 'queued' and j.expires_at > now() and j.created_by = v_dev.user_id and is_current_member(j.project_id, v_dev.user_id)
    order by j.created_at limit 1 for update skip locked;
  if not found then return jsonb_build_object('status', 'none'); end if;
  update inference_jobs set status = 'claimed', device_id = v_dev.id, lease_until = now() + interval '60 seconds', claim_id = v_claim, attempts = attempts + 1 where id = v_job.id;
  return jsonb_build_object('status', 'claimed', 'job_id', v_job.id, 'claim_id', v_claim, 'attempt', v_job.attempts + 1, 'lease_seconds', 60,
    'expires_in_seconds', greatest(0, floor(extract(epoch from (v_job.expires_at - now()))))::integer,
    'request', v_job.request, 'request_sha256', v_job.request_sha256, 'material', connector_material(v_job.id),
    'assurance', jsonb_build_object('required_tier', job_required_tier(v_job.id), 'attestation', current_attestation(v_dev.id)));
end $$;

drop function if exists connector_renew(text, uuid);
create or replace function connector_renew(p_token_hash text, p_job uuid, p_claim uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_dev record; v_project uuid;
begin
  select * into v_dev from devices where token_hash = p_token_hash and revoked_at is null;
  if not found then raise exception 'ERR_FORBIDDEN: unknown or revoked device' using errcode = 'P0001'; end if;
  if not is_admitted(v_dev.user_id) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;
  select project_id into v_project from inference_jobs where id = p_job;
  if v_project is not null and not is_current_member(v_project, v_dev.user_id) then
    raise exception 'ERR_FORBIDDEN: membership no longer current' using errcode = 'P0001';
  end if;
  update inference_jobs set lease_until = now() + interval '60 seconds'
   where id = p_job and device_id = v_dev.id and claim_id = p_claim and status = 'claimed' and lease_until > now() and expires_at > now();
  if not found then raise exception 'ERR_STALE: lease not held' using errcode = 'P0001'; end if;
  update devices set last_seen_at = now() where id = v_dev.id;
  return jsonb_build_object('status', 'renewed', 'lease_seconds', 60);
end $$;

drop function if exists connector_result(text, uuid, jsonb, uuid);
create or replace function connector_result(p_token_hash text, p_job uuid, p_claim uuid, p_result jsonb, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; v_dev record; v_job inference_jobs; v_base integer; v_current integer; v_draft uuid; v_proposal uuid; v_key text;
begin
  select * into v_dev from devices where token_hash = p_token_hash and revoked_at is null;
  if not found then raise exception 'ERR_FORBIDDEN: unknown or revoked device' using errcode = 'P0001'; end if;
  v_resp := connector_replay(p_request_id, 'connector_result', v_dev.user_id, p_job); if v_resp is not null then return v_resp; end if;
  if p_result is null or jsonb_typeof(p_result) <> 'object' then raise exception 'ERR_UNPROCESSABLE: result must be an object' using errcode = 'P0001'; end if;
  if jsonb_path_exists(p_result, 'lax $.**.tool_calls') or jsonb_path_exists(p_result, 'lax $.**.function_call')
     or jsonb_path_exists(p_result, 'lax $.** ? (@.type == "tool_use" || @.type == "tool_call" || @.type == "function_call")') then
    raise exception 'ERR_UNPROCESSABLE: tool-call outputs are rejected (inference only)' using errcode = 'P0001';
  end if;
  for v_key in select jsonb_object_keys(p_result) loop
    if v_key not in ('proposal', 'usage', 'observed', 'warnings') then raise exception 'ERR_UNPROCESSABLE: unknown result field %', v_key using errcode = 'P0001'; end if;
  end loop;
  if jsonb_typeof(p_result->'proposal') is distinct from 'object' then raise exception 'ERR_UNPROCESSABLE: proposal must be an object' using errcode = 'P0001'; end if;
  v_job := connector_held_job(v_dev.id, v_dev.user_id, p_job, p_claim);
  perform check_result_assurance(p_job, v_dev.id, coalesce(p_result->'observed', '{}'::jsonb));
  v_draft := (v_job.request->'source_draft'->>'draft_id')::uuid; v_base := (v_job.request->'source_draft'->>'version')::integer;
  select current_version into v_current from drafts where id = v_draft;
  insert into proposals (conversation_id, project_id, source, base_version, content, created_by)
    values (v_job.conversation_id, v_job.project_id, 'ai', v_base, p_result->'proposal', v_dev.user_id) returning id into v_proposal;
  update inference_jobs set status = 'completed', result = p_result, result_proposal_id = v_proposal, result_stale = (v_current <> v_base), completed_at = now(), lease_until = null where id = p_job;
  v_resp := jsonb_build_object('status', 'stored', 'job_id', p_job, 'proposal_id', v_proposal, 'stale_draft', v_current <> v_base, 'applied', false,
                               'assurance_tier', p_result->'observed'->'assurance'->>'tier');
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'connector_result', v_dev.user_id, v_resp);
  return v_resp;
end $$;

drop function if exists connector_fail(text, uuid, text, text, uuid);
create or replace function connector_fail(p_token_hash text, p_job uuid, p_claim uuid, p_reason text, p_detail text, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; v_dev record; v_job inference_jobs;
begin
  select * into v_dev from devices where token_hash = p_token_hash and revoked_at is null;
  if not found then raise exception 'ERR_FORBIDDEN: unknown or revoked device' using errcode = 'P0001'; end if;
  v_resp := connector_replay(p_request_id, 'connector_fail', v_dev.user_id, p_job); if v_resp is not null then return v_resp; end if;
  if p_reason not in ('tool_call_output', 'invalid_request', 'invalid_output', 'endpoint_refused', 'runtime_error', 'runtime_unavailable',
                      'route_not_local', 'capability_missing', 'assurance_unmet') then
    raise exception 'ERR_UNPROCESSABLE: unknown failure reason' using errcode = 'P0001';
  end if;
  v_job := connector_held_job(v_dev.id, v_dev.user_id, p_job, p_claim);
  update inference_jobs set status = 'failed', failure = jsonb_build_object('reason', p_reason, 'detail', left(coalesce(p_detail, ''), 500)),
    completed_at = now(), lease_until = null where id = p_job;
  update allowance_reservations set status = 'released', amount_usd = 0 where job_id = p_job and status = 'reserved';
  v_resp := jsonb_build_object('status', 'failed', 'job_id', p_job, 'reason', p_reason, 'proposed', false);
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'connector_fail', v_dev.user_id, v_resp);
  return v_resp;
end $$;

create or replace function cancel_inference_job(p_job uuid, p_actor uuid, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; v_job inference_jobs;
begin
  v_resp := replay(p_request_id); if v_resp is not null then return v_resp; end if;
  select * into v_job from inference_jobs where id = p_job for update;
  if not found or not is_current_member(v_job.project_id, p_actor) then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if v_job.created_by <> p_actor then raise exception 'ERR_FORBIDDEN: only the requester cancels its request' using errcode = 'P0001'; end if;
  if v_job.status not in ('queued', 'claimed') then raise exception 'ERR_STALE: the job is already %', v_job.status using errcode = 'P0001'; end if;
  update inference_jobs set status = 'cancelled', cancelled_at = now(), lease_until = null, claim_id = null where id = p_job;
  update allowance_reservations set status = 'released', amount_usd = 0 where job_id = p_job and status = 'reserved';
  return log_and_return(p_request_id, 'cancel_inference_job', p_actor, jsonb_build_object('status', 'cancelled', 'job_id', p_job, 'was', v_job.status));
end $$;

-- What the GUI shows for one job (spec §13). Read-only; expiry is applied first so the state is current.
create or replace function inference_job_view(p_job uuid, p_actor uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_job inference_jobs; v_seen timestamptz; v_devices integer; v_connected boolean; v_state text; v_reason text;
begin
  perform expire_jobs();
  select * into v_job from inference_jobs where id = p_job;
  if not found or not is_current_member(v_job.project_id, p_actor) then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  select count(*), max(last_seen_at) into v_devices, v_seen from devices where user_id = v_job.created_by and revoked_at is null;
  v_connected := v_seen is not null and v_seen > now() - interval '45 seconds';
  v_state := case v_job.status when 'queued' then case when v_connected then 'waiting' else 'unavailable' end
                               when 'claimed' then 'running' else v_job.status end;
  v_reason := case
    when v_state = 'unavailable' and v_devices = 0 then 'no workstation is paired for the requester'
    when v_state = 'unavailable' then 'no paired workstation is connected (asleep, offline or connector stopped); the request waits until it expires and is never sent elsewhere'
    when v_job.status = 'failed' then v_job.failure->>'reason'
    when v_job.status = 'expired' then 'no result before the job expired'
    when v_job.status = 'refused' then v_job.refusal_reason
    else null end;
  return jsonb_build_object('job_id', v_job.id, 'status', v_job.status, 'state', v_state, 'reason', v_reason,
    'failure', v_job.failure, 'attempts', v_job.attempts, 'availability', v_job.availability,
    'expires_at', v_job.expires_at, 'proposal_id', v_job.result_proposal_id, 'stale_draft', v_job.result_stale,
    'assurance_tier', v_job.result->'observed'->'assurance'->>'tier',
    'workstation', jsonb_build_object('paired_devices', v_devices, 'last_seen_at', v_seen, 'connected', v_connected),
    'manual_work_available', true);
end $$;

revoke execute on function inference_jobs_one_in_flight(), connector_held_job(uuid, uuid, uuid, uuid), connector_renew(text, uuid, uuid),
  connector_result(text, uuid, uuid, jsonb, uuid), connector_fail(text, uuid, uuid, text, text, uuid), cancel_inference_job(uuid, uuid, uuid),
  inference_job_view(uuid, uuid) from public, anon, authenticated;
grant execute on function connector_held_job(uuid, uuid, uuid, uuid), connector_renew(text, uuid, uuid),
  connector_result(text, uuid, uuid, jsonb, uuid), connector_fail(text, uuid, uuid, text, text, uuid), cancel_inference_job(uuid, uuid, uuid),
  inference_job_view(uuid, uuid) to service_role;
