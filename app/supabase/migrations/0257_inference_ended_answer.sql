-- T-KEYS01-05 (open item god-act-queued-answer; REQ-AI-13, REQ-KEY-06, ADR-010 point 4; DEC-248 clause 4): the answer of
-- create_inference_request gives the state that the job has. Inside a GOD act that sets aside sdd:ai_paused or sdd:profile_unavailable,
-- reserve_allowance calls expire_jobs, which ends the new job as refused. Before, the answer said "queued", and the reservation of the
-- job stayed until the next call of expire_jobs. The same occurs when a pause commits during a request with no act.
-- Now the answer has the status "ended" with the reason, and the reservation is released in the same call. The status is not
-- "refused", because god_run_operation then undoes the act, and an act that sets one of these rules aside creates the request.
-- No table changes and no stored row changes. The next call of expire_jobs releases an older reservation, as before.
-- The change adds one block to the live definition, and it stops when its place is not there exactly one time.
do $m$
declare v_def text := pg_get_functiondef('create_inference_request(uuid, uuid, text, text, uuid, uuid)'::regprocedure);
        v_old text := $a$  v_resp := jsonb_build_object('status', coalesce(v_status, 'queued'), 'reason'$a$;
begin
  if (length(v_def) - length(replace(v_def, v_old, ''))) / length(v_old) <> 1 then
    raise exception 'inference_ended_answer: the answer of create_inference_request is not found exactly one time';
  end if;
  execute replace(v_def, v_old, $a$  -- 0257: expire_jobs, which reserve_allowance calls, can end this job (REQ-AI-13). The answer then gives the job's state and its reason
  if v_status is null then
    select refusal_reason into v_reason from inference_jobs where id = v_job and status = 'refused';
    if found then
      update allowance_reservations set status = 'released', amount_usd = 0 where job_id = v_job and status = 'reserved';
      v_status := 'ended';
      -- the pause can be newer than the first read of its reason
      if v_reason = 'paused' then v_paused_reason := (select paused_reason from project_settings where project_id = v_project); end if;
    end if;
  end if;

$a$ || v_old);
end $m$;
