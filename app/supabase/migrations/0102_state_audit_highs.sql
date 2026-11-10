-- CyberOS SDD — schema v0, part 102: four high findings of the state-machine audit, each a C-33 bug-path repair
-- (REC-AUDIT-005 section 1, sdd/records/audit-2026-11-10-state-machines.md; sm-audit-highs batch B). Every function below is
-- patched from its current definition by one exact replacement, as 0087 does, so nothing else in it changes: same signature,
-- security and settings; execute stays with service_role only.
--
-- - H9 (inference_jobs_one_in_flight; REQ-AI-10): a claimed job past its deadline no longer blocks its conversation. The
--   trigger counted every claimed sibling as in flight whatever its expires_at, and nothing sweeps a dead job until some
--   connector claims or somebody views a job, so a new request was refused "already waiting or running" for a job that could no
--   longer deliver anything. The trigger now reads "alive" as connector_held_job and connector_renew do: expires_at >= now().
--   tests/connector_availability.test.ts.

do $$
declare v_fn constant regprocedure := 'inference_jobs_one_in_flight()'::regprocedure; v_def text;
  v_old constant text := $a$and (status = 'claimed' or expires_at > now())) then$a$;
  v_new constant text := $a$and expires_at >= now()) then   -- alive by the clock, the rule connector_held_job and connector_renew apply (0102)$a$;
begin
  v_def := pg_get_functiondef(v_fn);
  if (length(v_def) - length(replace(v_def, v_old, ''))) / length(v_old) <> 1 then
    raise exception '0102: anchor not found exactly once in %', v_fn;
  end if;
  execute replace(v_def, v_old, v_new);
  execute format('revoke execute on function %s from public, anon, authenticated; grant execute on function %s to service_role', v_fn, v_fn);
end $$;
