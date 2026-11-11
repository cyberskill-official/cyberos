-- CyberOS SDD — schema v0, part 105: a pause reaches requests under way (REQ-AI-13, AC-57; T-STATE01-03; DEC-251;
-- REC-AUDIT-005 db-discovery-ai-2 #2 and its break-check). AI pause, profile enabled and project selection were checked only
-- when a request was created: a connector still claimed a queued job after a pause, and its result was still stored as a proposal.
--
-- - One function holds the creation conditions (state rule clause 2): inference_request_refusal(project, profile) answers null
--   when they hold, else the reason code 'paused' or 'profile_unavailable'. Creation, hand-out and result all call it.
-- - Ending queued requests: expire_jobs, the sweep every claim, job view and reservation already run, also ends each queued job
--   that no longer meets the conditions as 'refused' with that reason and releases its reservation. set_ai_pause (pausing),
--   set_profile_enabled (disabling) and select_project_profile (deselecting) run it after their write, so the affected requests
--   end in the same transaction. A condition lost any other way (a direct table write) ends them at the next claim or view.
-- - Hand-out: connector_claim runs that sweep first and also selects only jobs that meet the conditions (defence in depth).
-- - Result: connector_result, for a held job that no longer meets them, does not raise (a raise would roll back): it stores no
--   proposal, ends the job 'refused' with the reason, releases its reservation, logs the answer for replay and answers
--   {status: 'refused', job_id, reason, proposed: false}. connector_held_job is unchanged, so connector_fail still accepts the
--   failure report of such a job and ends it 'failed'.
-- - Resume, re-enable and re-select revive nothing: no writer moves a job out of 'refused'.
-- - The refusal reasons are declared once, as a check constraint the app's list is pinned to (tests/value_sets.test.ts).
-- Patched functions keep their signatures, security and settings; execute stays with service_role only.
-- tests/connector_availability.test.ts, tests/connector.test.ts, tests/api/connector_worker.test.ts, tests/value_sets.test.ts.

alter table inference_jobs add constraint inference_jobs_refusal_reason_check check (refusal_reason in ('cap', 'paused', 'profile_unavailable'));

create or replace function inference_request_refusal(p_project uuid, p_profile uuid)
 returns text
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  select case
    when exists (select 1 from project_settings where project_id = p_project and ai_paused) then 'paused'
    when not exists (select 1 from profiles p join project_profiles pp on pp.profile_id = p.id and pp.project_id = p_project
                      where p.id = p_profile and p.enabled) then 'profile_unavailable'
  end;
$function$;
revoke execute on function inference_request_refusal(uuid, uuid) from public, anon, authenticated;
grant execute on function inference_request_refusal(uuid, uuid) to service_role;

do $$
declare r record; v_def text;
begin
  for r in select * from (values
    ('create_inference_request(uuid, uuid, text, text, uuid, uuid)'::regprocedure,
     $a$  if exists (select 1 from project_settings where project_id = v_project and ai_paused) then
    v_status := 'refused'; v_reason := 'paused';
  elsif v_pid is null or not v_penabled or not v_peligible then
    v_status := 'refused'; v_reason := 'profile_unavailable';
  else
$a$, $a$  v_reason := inference_request_refusal(v_project, v_pid);   -- the creation conditions, read again at hand-out and result (0105)
  if v_reason is not null then
    v_status := 'refused';
  else
$a$),
    ('expire_jobs()'::regprocedure,
     $a$  update allowance_reservations r set status = 'released', amount_usd = 0
    from inference_jobs j where r.job_id = j.id and j.status = 'expired' and r.status = 'reserved';
$a$, $a$  update inference_jobs set status = 'refused', refusal_reason = inference_request_refusal(project_id, profile_id), expires_at = null
   where status = 'queued' and inference_request_refusal(project_id, profile_id) is not null;   -- REQ-AI-13: ended, never handed out (0105)
  update allowance_reservations r set status = 'released', amount_usd = 0
    from inference_jobs j where r.job_id = j.id and j.status in ('expired', 'refused') and r.status = 'reserved';
$a$),
    ('connector_claim(text)'::regprocedure,
     $a$is_current_member(j.project_id, v_dev.user_id)
$a$, $a$is_current_member(j.project_id, v_dev.user_id)
      and inference_request_refusal(j.project_id, j.profile_id) is null   -- REQ-AI-13 (0105; expire_jobs above has ended such jobs)
$a$),
    ('connector_result(text, uuid, uuid, jsonb, uuid)'::regprocedure,
     $a$v_key text; v_issues text[];
$a$, $a$v_key text; v_issues text[]; v_reason text;
$a$),
    ('connector_result(text, uuid, uuid, jsonb, uuid)'::regprocedure,
     $a$  v_job := connector_held_job(v_dev.id, v_dev.user_id, p_job, p_claim);
$a$, $a$  v_job := connector_held_job(v_dev.id, v_dev.user_id, p_job, p_claim);
  v_reason := inference_request_refusal(v_job.project_id, v_job.profile_id);
  if v_reason is not null then   -- REQ-AI-13: answered, not raised, so ending the job and releasing its reservation commit (0105)
    update inference_jobs set status = 'refused', refusal_reason = v_reason, completed_at = now(), lease_until = null, claim_id = null
     where id = p_job;
    update allowance_reservations set status = 'released', amount_usd = 0 where job_id = p_job and status = 'reserved';
    v_resp := jsonb_build_object('status', 'refused', 'job_id', p_job, 'reason', v_reason, 'proposed', false);
    insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'connector_result', v_dev.user_id, v_resp);
    return v_resp;
  end if;
$a$),
    ('set_ai_pause(uuid, boolean, text, uuid, uuid)'::regprocedure,
     $a$  v_resp := jsonb_build_object('status', case when p_paused then 'paused' else 'active' end, 'project_id', p_project);
$a$, $a$  if p_paused then perform expire_jobs(); end if;   -- REQ-AI-13: the project's queued requests end refused now (0105)
  v_resp := jsonb_build_object('status', case when p_paused then 'paused' else 'active' end, 'project_id', p_project);
$a$),
    ('set_profile_enabled(uuid, boolean, text, uuid, uuid)'::regprocedure,
     $a$    perform set_config('sdd.profile_enable', '', true);
$a$, $a$    perform set_config('sdd.profile_enable', '', true);
    if not p_enabled then perform expire_jobs(); end if;   -- REQ-AI-13: its queued requests end refused now (0105)
$a$),
    ('select_project_profile(uuid, uuid, boolean, boolean, uuid, uuid)'::regprocedure,
     $a$    delete from project_profiles where project_id = p_project and profile_id = p_profile;
$a$, $a$    delete from project_profiles where project_id = p_project and profile_id = p_profile;
    perform expire_jobs();   -- REQ-AI-13: its queued requests in this project end refused now (0105)
$a$)
  ) t(fn, old, new) loop
    v_def := pg_get_functiondef(r.fn);
    if (length(v_def) - length(replace(v_def, r.old, ''))) / length(r.old) <> 1 then
      raise exception '0105: anchor not found exactly once in %', r.fn;
    end if;
    execute replace(v_def, r.old, r.new);
    execute format('revoke execute on function %s from public, anon, authenticated; grant execute on function %s to service_role', r.fn, r.fn);
  end loop;
end $$;
