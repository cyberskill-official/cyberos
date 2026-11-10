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
-- - H2 (bootstrap_load; AC-19, DEC-208): a loaded Gate 2 acceptance names the delivered version it accepts. The loader wrote the
--   revision's digest as the decision's subject, where gate2_accept writes the submission's; trace_submission reads "accepted" as
--   decision digest = submission digest, so a loaded acceptance showed ACCEPTED on the delivery page and "accepted: false" in the
--   trace and in every task bundle. The loader now writes the submission's digest, the one it already cites for the review of
--   that submission. Decisions are immutable: a row an earlier load wrote keeps its digest. tests/bootstrap_loader.test.ts.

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

do $$
declare v_fn constant regprocedure := 'bootstrap_load(jsonb, uuid, uuid)'::regprocedure; v_def text;
  v_old constant text := $a$values (v_proj, v_pkg, v_rev, 2, 'accept', v_sha_c, v_who, v_at, gen_random_uuid(), v_sub,$a$;
  v_new constant text := $a$values (v_proj, v_pkg, v_rev, 2, 'accept', (select content_sha256 from submissions where id = v_sub), v_who, v_at, gen_random_uuid(), v_sub,$a$;
begin
  v_def := pg_get_functiondef(v_fn);
  if (length(v_def) - length(replace(v_def, v_old, ''))) / length(v_old) <> 1 then
    raise exception '0102: anchor not found exactly once in %', v_fn;
  end if;
  execute replace(v_def, v_old, v_new);
  execute format('revoke execute on function %s from public, anon, authenticated; grant execute on function %s to service_role', v_fn, v_fn);
end $$;
