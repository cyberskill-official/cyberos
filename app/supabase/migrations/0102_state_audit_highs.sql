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
-- - H10 (export_project_archive; REQ-EXP-02, AC-23; architecture section 5): a project archive no longer states that it is
--   complete while it carries no attachment bytes. "present" was "the objects row exists", which the binding's foreign key makes
--   always true, so every archive said "complete, 0 missing"; the archive and the zip built from it hold records, history and the
--   manifest only. Each bound attachment is now listed with present false, so completeness.missing names it and complete is
--   false whenever the project has a live binding (REQ-EXP-02: "or mark them missing explicitly"). Export rows already written
--   keep their manifests. A recovery import of a new archive records each attachment as missing (0093). tests/exports.test.ts.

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

do $$
declare v_fn constant regprocedure := 'export_project_archive(uuid, uuid, uuid)'::regprocedure; v_def text;
  v_old constant text := $a$'present', o.sha256 is not null)$a$;
  v_new constant text := $a$'present', false /* the archive carries no object bytes, so each live binding is listed as missing (0102) */)$a$;
begin
  v_def := pg_get_functiondef(v_fn);
  if (length(v_def) - length(replace(v_def, v_old, ''))) / length(v_old) <> 1 then
    raise exception '0102: anchor not found exactly once in %', v_fn;
  end if;
  execute replace(v_def, v_old, v_new);
  execute format('revoke execute on function %s from public, anon, authenticated; grant execute on function %s to service_role', v_fn, v_fn);
end $$;
