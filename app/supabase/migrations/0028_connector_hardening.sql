-- CyberOS SDD — schema v0, part 28: workstation connector hardening (T-AIPORT01-02; architecture §7; ADR-003; spec REQ-AI-02,
-- REQ-AI-08, REQ-AI-09, REQ-AI-11, AC-27; plan §4.6 negative tests; Gate 1 DEC-063 under revision v0.5, DEC-082).
-- Redefines pair_device, connector_claim, connector_renew and connector_result (0010); adds connector_fail.
-- - Claim hands the connector what it needs and nothing more: the neutral request, the source draft content at the request's
--   base version and the content of selected drafts of the same project (REQ-AI-06). Selected objects are listed without bytes
--   (the attachment store is not reachable here); the connector reports them as a warning. The lease and the job expiry are
--   returned so the connector bounds its runtime call by them.
-- - Renew rechecks pairing, admission and current membership, like claim and result (REQ-AI-08).
-- - Result: the idempotency key replays only the same operation on the same job for the same device owner; reusing a key for
--   another job is a conflict, not someone else's response. The body is validated before it is stored: only proposal (an
--   object), usage, observed and warnings; tool-call or function-call markers anywhere in it are rejected (REQ-AI-11).
-- - Fail: the connector reports a job it refused or could not complete (tool-call output, invalid request or output, endpoint
--   refused, runtime error) with a fixed reason; the job ends 'failed', nothing is proposed, the reservation is released, and a
--   retry or another route is an explicit new request (REQ-AI-10, no silent fallback).

alter table inference_jobs drop constraint if exists inference_jobs_status_check;
alter table inference_jobs add constraint inference_jobs_status_check
  check (status in ('refused', 'queued', 'claimed', 'completed', 'expired', 'cancelled', 'failed'));
alter table inference_jobs add column if not exists failure jsonb;   -- {reason, detail} when status = 'failed'

-- The token hash is a SHA-256 hex digest computed server-side from the random device token; refuse anything else.
create or replace function pair_device(p_code text, p_device_name text, p_token_hash text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_user uuid; v_id uuid;
begin
  if p_token_hash !~ '^[0-9a-f]{64}$' then raise exception 'ERR_UNPROCESSABLE: token hash must be a sha256 hex digest' using errcode = 'P0001'; end if;
  if coalesce(length(btrim(p_device_name)), 0) = 0 or length(p_device_name) > 100 then raise exception 'ERR_UNPROCESSABLE: device name' using errcode = 'P0001'; end if;
  select user_id into v_user from pairing_codes where code = p_code and used_at is null and expires_at > now() for update;
  if not found then raise exception 'ERR_FORBIDDEN: invalid or expired pairing code' using errcode = 'P0001'; end if;
  if not is_admitted(v_user) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;
  update pairing_codes set used_at = now() where code = p_code;
  insert into devices (user_id, name, token_hash) values (v_user, btrim(p_device_name), p_token_hash) returning id into v_id;
  return jsonb_build_object('status', 'paired', 'device_id', v_id, 'user_id', v_user);
end $$;

-- What the connector may read for one job: the source draft at the request's base version and selected drafts of the same
-- project, matched by the content hash captured at selection. Never another project's material, never unselected material.
create or replace function connector_material(p_job uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_job record; v_source jsonb; v_ctx jsonb;
begin
  select * into v_job from inference_jobs where id = p_job;
  select v.content into v_source from draft_versions v
    where v.draft_id = (v_job.request->'source_draft'->>'draft_id')::uuid and v.project_id = v_job.project_id
      and v.kind = 'accepted' and v.version = (v_job.request->'source_draft'->>'version')::integer;
  select coalesce(jsonb_agg(
           case when c->>'ref_type' = 'draft' then
             jsonb_build_object('ref_type', 'draft', 'ref_id', c->>'ref_id', 'content_sha256', c->>'content_sha256',
               'content', (select v.content from draft_versions v where v.draft_id = (c->>'ref_id')::uuid and v.project_id = v_job.project_id
                             and v.kind = 'accepted' and v.content_sha256 = c->>'content_sha256' order by v.version desc limit 1))
           else jsonb_build_object('ref_type', c->>'ref_type', 'ref_id', c->>'ref_id', 'content_sha256', c->>'content_sha256', 'content', null) end
         ), '[]'::jsonb)
    into v_ctx from jsonb_array_elements(coalesce(v_job.request->'selected_context', '[]'::jsonb)) c;
  return jsonb_build_object('source_draft', v_source, 'selected_context', v_ctx);
end $$;

create or replace function connector_claim(p_token_hash text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_dev record; v_job record;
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
  update inference_jobs set status = 'claimed', device_id = v_dev.id, lease_until = now() + interval '60 seconds' where id = v_job.id;
  return jsonb_build_object('status', 'claimed', 'job_id', v_job.id, 'lease_seconds', 60,
    'expires_in_seconds', greatest(0, floor(extract(epoch from (v_job.expires_at - now()))))::integer,
    'request', v_job.request, 'request_sha256', v_job.request_sha256, 'material', connector_material(v_job.id));
end $$;

create or replace function connector_renew(p_token_hash text, p_job uuid)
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
  update inference_jobs set lease_until = now() + interval '60 seconds' where id = p_job and device_id = v_dev.id and status = 'claimed' and lease_until > now() and expires_at > now();
  if not found then raise exception 'ERR_STALE: lease not held' using errcode = 'P0001'; end if;
  update devices set last_seen_at = now() where id = v_dev.id;
  return jsonb_build_object('status', 'renewed', 'lease_seconds', 60);
end $$;

-- Shared by result and fail: the device holds a live lease on a live job and its owner is still a current member.
create or replace function connector_held_job(p_device uuid, p_user uuid, p_job uuid) returns inference_jobs
language plpgsql security definer set search_path = public as $$
declare v_job inference_jobs;
begin
  select * into v_job from inference_jobs where id = p_job for update;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if v_job.device_id is distinct from p_device or v_job.status <> 'claimed' then raise exception 'ERR_STALE: job not held by this device' using errcode = 'P0001'; end if;
  if v_job.lease_until < now() or v_job.expires_at < now() then raise exception 'ERR_STALE: lease or job expired' using errcode = 'P0001'; end if;
  if not is_current_member(v_job.project_id, p_user) then raise exception 'ERR_FORBIDDEN: membership no longer current' using errcode = 'P0001'; end if;
  return v_job;
end $$;

-- Idempotent replay for connector writes: the same key replays only the same operation on the same job for the same owner.
create or replace function connector_replay(p_request_id uuid, p_op text, p_user uuid, p_job uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_log record;
begin
  select * into v_log from request_log where request_id = p_request_id;
  if not found then return null; end if;
  if v_log.operation <> p_op or v_log.actor_id <> p_user or v_log.response->>'job_id' is distinct from p_job::text then
    raise exception 'ERR_CONFLICT: request id already used for another operation' using errcode = 'P0001';
  end if;
  return v_log.response;
end $$;

create or replace function connector_result(p_token_hash text, p_job uuid, p_result jsonb, p_request_id uuid)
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
  v_job := connector_held_job(v_dev.id, v_dev.user_id, p_job);
  v_draft := (v_job.request->'source_draft'->>'draft_id')::uuid; v_base := (v_job.request->'source_draft'->>'version')::integer;
  select current_version into v_current from drafts where id = v_draft;
  insert into proposals (conversation_id, project_id, source, base_version, content, created_by)
    values (v_job.conversation_id, v_job.project_id, 'ai', v_base, p_result->'proposal', v_dev.user_id) returning id into v_proposal;
  update inference_jobs set status = 'completed', result = p_result, result_proposal_id = v_proposal, result_stale = (v_current <> v_base), completed_at = now(), lease_until = null where id = p_job;
  v_resp := jsonb_build_object('status', 'stored', 'job_id', p_job, 'proposal_id', v_proposal, 'stale_draft', v_current <> v_base, 'applied', false);
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'connector_result', v_dev.user_id, v_resp);
  return v_resp;
end $$;

create or replace function connector_fail(p_token_hash text, p_job uuid, p_reason text, p_detail text, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; v_dev record; v_job inference_jobs;
begin
  select * into v_dev from devices where token_hash = p_token_hash and revoked_at is null;
  if not found then raise exception 'ERR_FORBIDDEN: unknown or revoked device' using errcode = 'P0001'; end if;
  v_resp := connector_replay(p_request_id, 'connector_fail', v_dev.user_id, p_job); if v_resp is not null then return v_resp; end if;
  if p_reason not in ('tool_call_output', 'invalid_request', 'invalid_output', 'endpoint_refused', 'runtime_error') then
    raise exception 'ERR_UNPROCESSABLE: unknown failure reason' using errcode = 'P0001';
  end if;
  v_job := connector_held_job(v_dev.id, v_dev.user_id, p_job);
  update inference_jobs set status = 'failed', failure = jsonb_build_object('reason', p_reason, 'detail', left(coalesce(p_detail, ''), 500)),
    completed_at = now(), lease_until = null where id = p_job;
  update allowance_reservations set status = 'released', amount_usd = 0 where job_id = p_job and status = 'reserved';
  v_resp := jsonb_build_object('status', 'failed', 'job_id', p_job, 'reason', p_reason, 'proposed', false);
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'connector_fail', v_dev.user_id, v_resp);
  return v_resp;
end $$;

revoke execute on function connector_material(uuid), connector_held_job(uuid, uuid, uuid), connector_replay(uuid, text, uuid, uuid),
  connector_fail(text, uuid, text, text, uuid) from public, anon, authenticated;
grant execute on function connector_material(uuid), connector_held_job(uuid, uuid, uuid), connector_replay(uuid, text, uuid, uuid),
  connector_fail(text, uuid, text, text, uuid) to service_role;
