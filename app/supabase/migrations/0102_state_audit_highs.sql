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
--   The task bundle had the same claim through revision_attachments (its only caller is export_task_bundle): "present" was "the
--   object exists and its binding is live", while a bundle carries records, the trace and the manifest only. It is repaired the
--   same way (last block of this file; review of batch B, medium 1).
-- - H2 (bootstrap_load; AC-19, DEC-208): a loaded Gate 2 acceptance names the delivered version it accepts. The loader wrote the
--   revision's digest as the decision's subject, where gate2_accept writes the submission's; trace_submission reads "accepted" as
--   decision digest = submission digest, so a loaded acceptance showed ACCEPTED on the delivery page and "accepted: false" in the
--   trace and in every task bundle. The loader now writes the submission's digest, the one it already cites for the review of
--   that submission. Decisions are immutable: a row an earlier load wrote keeps its digest. tests/bootstrap_loader.test.ts.
-- - H8 (acceptance_blockers_unscoped, generation_proof_assessor_ok; REQ-ACC-07 "never the approver", AC-41): an acceptance no
--   longer rests on an assessment or a proof its approver recorded. record_assessment and record_proof refuse the approver when
--   the record is written, but roles change afterwards: the evidence reviewer could be replaced, appointed approver and then
--   accept on their own verdicts. The same independence is now asked where the records are used. A criterion whose latest
--   verdict is the current approver's is a blocker (the evidence reviewer reassesses it), and a proof assessed by the current
--   approver does not count. Both are asked only while the version is undecided, so an accepted version reads the same after a
--   later change of roles. It is a C-12 condition like any unmet criterion. These two are written out in full, from their current
--   definitions, because each change is more than one replacement. tests/gate2.test.ts.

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

CREATE OR REPLACE FUNCTION public.acceptance_blockers_unscoped(p_submission uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare s submissions; v_out jsonb; c text; v_verdict text; v_assessor uuid; v_undecided boolean; f record; a record;
begin
  select * into s from submissions where id = p_submission;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  v_out := submission_blockers(p_submission);
  -- 0102: asked only while the version is undecided, so an accepted version reads the same after a later change of roles
  v_undecided := not exists (select 1 from decisions d where d.submission_id = p_submission and d.gate = 2);
  foreach c in array revision_criteria(s.revision_id) loop
    select verdict, assessor_id into v_verdict, v_assessor from assessments where submission_id = p_submission and criterion_id = c order by version desc limit 1;
    if v_verdict is null then v_out := v_out || to_jsonb(format('criterion %s not yet assessed', c));
    elsif v_verdict <> 'satisfied' then v_out := v_out || to_jsonb(format('criterion %s assessed as not satisfied', c));
    -- 0102 (REC-AUDIT-005 H8, REQ-ACC-07): record_assessment refuses the approver when an assessment is written; the approver may
    -- have been appointed since, so the same independence is asked again here, where the assessment is used
    elsif v_undecided and is_current_approver(s.project_id, v_assessor) then
      v_out := v_out || to_jsonb(format('criterion %s was assessed by the current approver; the evidence reviewer reassesses it (REQ-ACC-07)', c));
    end if;
  end loop;
  for f in select fi.seq, fi.text from findings fi where fi.submission_id = p_submission and fi.severity = 'blocking' and finding_status(fi.id) = 'open' order by fi.seq loop
    v_out := v_out || to_jsonb(format('blocking finding F-%s open: %s', f.seq, left(f.text, 120)));
  end loop;
  for a in select ei.criterion_id, ei.object_sha256 from evidence_items ei
            where ei.submission_id = p_submission and ei.object_sha256 is not null
              and not exists (select 1 from object_bindings b where b.sha256 = ei.object_sha256 and b.project_id = s.project_id and b.tombstoned_at is null)
            order by ei.criterion_id, ei.object_sha256 loop
    v_out := v_out || to_jsonb(format('criterion %s evidence attachment %s is no longer bound to this project (tombstoned or missing)', a.criterion_id, left(a.object_sha256, 12)));
  end loop;
  return v_out;
end $function$;

CREATE OR REPLACE FUNCTION public.generation_proof_assessor_ok(p_proof uuid, p_submission uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists (select 1 from proofs p join submissions s on s.id = p_submission
    where p.id = p_proof and p.project_id = s.project_id and p.assessed_by <> s.submitter_id
      and not exists (select 1 from submission_declarations d where d.submission_id = s.id and d.human_id = p.assessed_by)
      and p.assessed_by = evidence_reviewer_at(s.project_id, p.created_at)   -- 0027: the evidence reviewer designated when the proof was recorded
      -- 0102 (REC-AUDIT-005 H8, REQ-ACC-07): not the person who now holds the gate, asked while the version is undecided
      and (exists (select 1 from decisions d where d.submission_id = s.id and d.gate = 2) or not is_current_approver(s.project_id, p.assessed_by)));
$function$;

revoke execute on function acceptance_blockers_unscoped(uuid), generation_proof_assessor_ok(uuid, uuid) from public, anon, authenticated;
grant execute on function acceptance_blockers_unscoped(uuid), generation_proof_assessor_ok(uuid, uuid) to service_role;

-- H10, the task bundle: every attachment a revision lists is marked missing, because the bundle carries no object bytes.
do $$
declare v_fn constant regprocedure := 'revision_attachments(uuid)'::regprocedure; v_def text;
  v_old constant text := $a$'present', (o.sha256 is not null and b.id is not null))$a$;
  v_new constant text := $a$'present', false /* a task bundle carries no object bytes, so each attachment is listed as missing (0102) */)$a$;
begin
  v_def := pg_get_functiondef(v_fn);
  if (length(v_def) - length(replace(v_def, v_old, ''))) / length(v_old) <> 1 then
    raise exception '0102: anchor not found exactly once in %', v_fn;
  end if;
  execute replace(v_def, v_old, v_new);
  execute format('revoke execute on function %s from public, anon, authenticated; grant execute on function %s to service_role', v_fn, v_fn);
end $$;
