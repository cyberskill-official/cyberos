-- CyberOS SDD — schema v0, part 75: out-of-scope work cannot satisfy acceptance (AC-29; agent review 6130228167, low 1;
-- review4-lows-rest; extends 0053).
-- 0050's trace marks a delivered version in_scope:false when a run that produced its output worked on a task outside the approved
-- revision's tasks, but acceptance_blockers and gate2_accept ignored scope, so the refusal AC-29 states was displayed, not
-- enforced. acceptance_blockers now lists each such run and task, so gate2_accept refuses it as it refuses the other AC-29
-- conditions (missing coverage, blocking findings), and the trace shows it among the acceptance blockers. The runs are the ones
-- the trace reads for the delivered version: the project's run manifests whose output commit is the version's output_ref. A run
-- with no task list names no task and blocks nothing, as in the trace. As with the other blockers, only a recorded GOD override
-- of C-12 on this exact version stands in for it (0014, gate2_accept unchanged).
create or replace function acceptance_blockers(p_submission uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare s submissions; v_out jsonb; c text; v_verdict text; f record; a record; o record;
begin
  select * into s from submissions where id = p_submission;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  v_out := submission_blockers(p_submission);
  foreach c in array revision_criteria(s.revision_id) loop
    select verdict into v_verdict from assessments where submission_id = p_submission and criterion_id = c order by version desc limit 1;
    if v_verdict is null then v_out := v_out || to_jsonb(format('criterion %s not yet assessed', c));
    elsif v_verdict <> 'satisfied' then v_out := v_out || to_jsonb(format('criterion %s assessed as not satisfied', c));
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
  for o in select r.id, t.task from run_manifests r
             cross join lateral jsonb_array_elements_text(case when jsonb_typeof(r.task_scope->'tasks') = 'array' then r.task_scope->'tasks' else '[]'::jsonb end) t(task)
            where r.project_id = s.project_id and r.output_commit = s.output_ref
              and not exists (select 1 from package_revisions pr cross join lateral jsonb_array_elements(coalesce(pr.content->'tasks', '[]'::jsonb)) rt
                               where pr.id = s.revision_id and rt->>'id' = t.task)
            order by r.created_at, r.id, t.task loop
    v_out := v_out || to_jsonb(format('run %s worked on task %s, outside the approved revision''s tasks: out-of-scope work cannot satisfy acceptance (AC-29)', o.id, o.task));
  end loop;
  return v_out;
end $$;
revoke execute on function acceptance_blockers(uuid) from public, anon, authenticated;
grant execute on function acceptance_blockers(uuid) to service_role;
