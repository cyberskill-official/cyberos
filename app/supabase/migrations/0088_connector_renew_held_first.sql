-- CyberOS SDD — schema v0, part 88: connector_renew, and connector_result and connector_fail through connector_held_job, answer
-- every job the calling device does not hold with the same ERR_STALE, before any membership check (DEC-173; #327 review L-2,
-- pending:connector-renew-probe; #335 review M1). connector_held_job answered ERR_NOT_FOUND for a missing job and ERR_STALE for
-- one held elsewhere, the same probe. It read the job's project and checked the device
-- owner's membership first, so a paired device of a non-member got ERR_FORBIDDEN for an existing job and ERR_STALE for a
-- missing one: it could tell which job ids exist. The held-lease check now comes first, as in connector_held_job; a device
-- that holds the job and whose owner lost membership still gets ERR_FORBIDDEN. Redefined from its current definition (0030)
-- with one anchor that must occur exactly once (as 0086, 0087); security definer, search_path and owner are kept by create or
-- replace, and the grants are restated. tests/connector_hardening.test.ts, tests/nonmember_forbidden_guard.test.ts.

do $$
declare v_fn constant regprocedure := 'connector_held_job(uuid, uuid, uuid, uuid)'::regprocedure; v_def text;
  v_old constant text := $a$  select * into v_job from inference_jobs where id = p_job for update;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;$a$;
  v_new constant text := $a$  select * into v_job from inference_jobs where id = p_job and device_id = p_device for update;
  if not found then raise exception 'ERR_STALE: job not held by this device' using errcode = 'P0001'; end if;   -- no existence probe (DEC-173)$a$;
begin
  v_def := pg_get_functiondef(v_fn);
  if (length(v_def) - length(replace(v_def, v_old, ''))) / length(v_old) <> 1 then
    raise exception '0088: anchor not found exactly once in %', v_fn;
  end if;
  execute replace(v_def, v_old, v_new);
  execute format('revoke execute on function %s from public, anon, authenticated; grant execute on function %s to service_role', v_fn, v_fn);
end $$;

do $$
declare v_fn constant regprocedure := 'connector_renew(text, uuid, uuid)'::regprocedure; v_def text;
  v_old constant text := $a$  select project_id into v_project from inference_jobs where id = p_job;$a$;
  v_new constant text := $a$  select project_id into v_project from inference_jobs
   where id = p_job and device_id = v_dev.id and claim_id = p_claim and status = 'claimed' and lease_until > now() and expires_at > now();
  if not found then raise exception 'ERR_STALE: lease not held' using errcode = 'P0001'; end if;   -- no existence probe (DEC-173)$a$;
begin
  v_def := pg_get_functiondef(v_fn);
  if (length(v_def) - length(replace(v_def, v_old, ''))) / length(v_old) <> 1 then
    raise exception '0088: anchor not found exactly once in %', v_fn;
  end if;
  execute replace(v_def, v_old, v_new);
  execute format('revoke execute on function %s from public, anon, authenticated; grant execute on function %s to service_role', v_fn, v_fn);
end $$;
