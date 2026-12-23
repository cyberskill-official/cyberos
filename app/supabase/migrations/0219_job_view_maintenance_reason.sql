-- CyberOS SDD - schema v0, part 219: an AI request shown during a maintenance window says why it waits (db-discovery-ai-2 #5;
-- audit-2026-11-10-state-machines.md "Inference job lifecycle"; spec section 13, an explicit unavailable state with a reason).
-- The number is provisional: the merge gives it the next free number.
--
-- inference_job_view  as before, with a new first reason for the state unavailable. It applies while a maintenance window is
--                     open: "recovery in progress; the request waits and is never sent elsewhere". Before, the window refused the connector's
--                     claim before last_seen_at changed. So after 45 seconds the view said that no paired workstation was
--                     connected, which is the wrong cause. The view still skips the expiry sweep during a window (0060). So
--                     the job can show past its expires_at until the window ends. The new reason covers that time too.
-- Privileges: as before. The signature does not change.

CREATE OR REPLACE FUNCTION public.inference_job_view(p_job uuid, p_actor uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_job inference_jobs; v_seen timestamptz; v_devices integer; v_connected boolean; v_state text; v_reason text; v_cloud boolean;
        v_identity uuid; v_holder text;
begin
  if not exists (select 1 from maintenance_windows where ended_at is null) then
    perform expire_jobs();                                                        -- a write: skipped during a window (review4)
  end if;
  select * into v_job from inference_jobs where id = p_job;
  if not found then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if;   -- a missing record answers as the rule does, never set aside (DEC-160)
  if not is_current_member(v_job.project_id, p_actor) then if not god_set_aside_record('C-06-membership', 'inference_jobs', v_job.id) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;
  select count(*), max(last_seen_at) into v_devices, v_seen from devices where user_id = v_job.created_by and revoked_at is null;
  v_connected := v_seen is not null and v_seen > now() - interval '45 seconds';
  v_cloud := exists (select 1 from profiles where id = v_job.profile_id and route_class = 'cloud');   -- sent by the server, never a workstation (0114)
  -- an identity's job: claimed by the identity itself, never by a workstation (ADR-016 point 1a); queued, it waits for that identity
  v_identity := coalesce(v_job.identity_id, case when is_service_user(v_job.created_by) then v_job.created_by end);
  v_state := case v_job.status when 'queued' then case when v_connected or v_cloud or v_identity is not null then 'waiting' else 'unavailable' end
                               when 'claimed' then 'running' else v_job.status end;
  v_holder := case when v_job.status = 'claimed' then case when v_job.device_id is not null then 'workstation'
                                                           when v_job.identity_id is not null then 'identity' else 'server' end end;
  v_reason := case
    -- 0219 (db-discovery-ai-2 #5): during a maintenance window the connector's claim is refused, so the workstation looks gone
    when v_state = 'unavailable' and exists (select 1 from maintenance_windows where ended_at is null)
      then 'recovery in progress; the request waits and is never sent elsewhere'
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
    'held_by', v_holder,
    'waiting_for', case when v_job.status = 'queued' then case when v_cloud then 'server' when v_identity is not null then 'identity' else 'workstation' end end,
    'identity', case when v_identity is not null then
      jsonb_build_object('identity_id', v_identity, 'name', (select name from service_identities where user_id = v_identity)) end,
    'manual_work_available', true);
end $function$;

revoke execute on function inference_job_view(uuid, uuid) from public, anon, authenticated;
grant execute on function inference_job_view(uuid, uuid) to service_role;
