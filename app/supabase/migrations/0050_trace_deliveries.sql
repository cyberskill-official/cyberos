-- CyberOS SDD — schema v0, part 50: the AC-29 trace reaches the exact delivery (REC-AUDIT-004 F-022; AC-29, REQ-SRC-03;
-- plan section 6 row 29 "policy/ADR → criterion → task → check → run → exact delivery"; T-PORT01-01; Gate 1 DEC-061).
-- trace_revision (0007) returned 'deliveries' as a hard-coded empty array. It now lists every delivery that claims this revision
-- and, for each submitted version: the exact identifiers (output reference and digest, submission digest, the revision digest
-- the submitter cited and whether it is stale), per criterion the bounded tasks that name it, the deciding check, the submitted
-- evidence, the latest assessment and the run results for that criterion; the run manifests that produced the delivered output
-- (same output commit, or the run the Gate 2 decision cites) with the tasks each run names outside the revision's bounded tasks;
-- the Gate 2 decision; and the acceptance blockers. A version is in scope when no run that produced it names a task outside the
-- bounded tasks; out-of-scope work is shown, never hidden. Read-only: nothing here records or accepts anything.

create or replace function trace_revision(p_revision uuid, p_actor uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_project uuid; v_content jsonb; v_sha text; v_status text; v_package uuid; v_tasks jsonb; v_task_ids jsonb;
begin
  select project_id, content, content_sha256, status, package_id into v_project, v_content, v_sha, v_status, v_package from package_revisions where id = p_revision;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if not is_current_member(v_project, p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;
  v_tasks := case when jsonb_typeof(v_content->'tasks') = 'array' then v_content->'tasks' else '[]'::jsonb end;
  v_task_ids := coalesce((select jsonb_agg(t->>'id') from jsonb_array_elements(v_tasks) t where t->>'id' is not null), '[]'::jsonb);
  return jsonb_build_object(
    'revision', jsonb_build_object('id', p_revision, 'status', v_status, 'content_sha256', v_sha),
    'policy_version', v_content->>'policy_version',
    'adr_refs', coalesce(v_content->'adr_refs', '[]'::jsonb),
    'criteria', coalesce((select jsonb_agg(jsonb_build_object('id', c->>'id', 'check', c->>'check', 'covered', coalesce(c->>'check', '') <> '')) from jsonb_array_elements(coalesce(v_content->'criteria', '[]'::jsonb)) c), '[]'::jsonb),
    'tasks', coalesce(v_content->'tasks', '[]'::jsonb),
    'contributions', coalesce((select jsonb_agg(jsonb_build_object('human_id', human_id, 'kind', kind, 'agent_label', agent_label)) from contributions where revision_id = p_revision), '[]'::jsonb),
    'reviews', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'reviewer_id', reviewer_id, 'blocking_count', blocking_count, 'subject_sha256', subject_sha256)) from reviews where revision_id = p_revision), '[]'::jsonb),
    'decisions', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'gate', gate, 'verdict', verdict, 'actor_id', actor_id, 'decided_at', decided_at, 'subject_sha256', subject_sha256)) from decisions where revision_id = p_revision), '[]'::jsonb),
    'progress', coalesce((select jsonb_agg(jsonb_build_object('task_ref', task_ref, 'status', status, 'by', created_by, 'at', created_at) order by created_at) from progress_reports where revision_id = p_revision), '[]'::jsonb),
    'authorization', current_authorization(v_package),
    'deliveries', coalesce((select jsonb_agg(jsonb_build_object('id', dl.id, 'title', dl.title, 'created_at', dl.created_at,
        'submissions', (select jsonb_agg(trace_submission(s.id, v_sha, v_tasks, v_task_ids) order by s.version desc)
                          from submissions s where s.delivery_id = dl.id and s.revision_id = p_revision)) order by dl.created_at, dl.id)
      from deliveries dl where exists (select 1 from submissions s where s.delivery_id = dl.id and s.revision_id = p_revision)), '[]'::jsonb));
end $$;

-- One submitted version, traced (helper of trace_revision; the caller has checked membership).
create or replace function trace_submission(p_submission uuid, p_revision_sha256 text, p_tasks jsonb, p_task_ids jsonb) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare s submissions; v_dec decisions; v_runs jsonb; v_criteria jsonb; v_run_ids uuid[];
begin
  select * into s from submissions where id = p_submission;
  if not found then return null; end if;
  select * into v_dec from decisions d where d.submission_id = s.id and d.gate = 2;
  -- the runs that produced this exact delivered output: same output commit in the project, or the run the decision cites
  select coalesce(array_agg(r.id order by r.created_at, r.id), '{}') into v_run_ids from run_manifests r
   where r.project_id = s.project_id
     and (r.output_commit = s.output_ref or r.id = try_uuid(v_dec.generated_scope->>'run_manifest_id'));
  select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'kind', r.kind, 'contract_id', r.contract_id, 'output_commit', r.output_commit,
           'task_scope', r.task_scope, 'results', r.results, 'created_at', r.created_at,
           'all_checks_passed', not exists (select 1 from jsonb_array_elements(r.results) x where x->>'outcome' is distinct from 'pass'),
           'out_of_scope_tasks', coalesce((select jsonb_agg(t order by t) from jsonb_array_elements_text(
               case when jsonb_typeof(r.task_scope->'tasks') = 'array' then r.task_scope->'tasks' else '[]'::jsonb end) t
             where not p_task_ids ? t), '[]'::jsonb)) order by r.created_at, r.id), '[]'::jsonb)
    into v_runs from run_manifests r where r.id = any(v_run_ids);
  select coalesce(jsonb_agg(jsonb_build_object(
           'criterion_id', c->>'id', 'check', c->>'check',
           'tasks', coalesce((select jsonb_agg(t->>'id' order by t->>'id') from jsonb_array_elements(p_tasks) t
                               where jsonb_typeof(t->'criteria') = 'array' and t->'criteria' ? (c->>'id')), '[]'::jsonb),
           'evidence', coalesce((select jsonb_agg(jsonb_build_object('result', ei.result, 'summary', ei.summary, 'check_ref', ei.check_ref,
                                   'object_sha256', ei.object_sha256, 'performer', ei.performer, 'observed_at', ei.observed_at) order by ei.id)
                                 from evidence_items ei where ei.submission_id = s.id and ei.criterion_id = c->>'id'), '[]'::jsonb),
           'assessment', (select jsonb_build_object('verdict', a.verdict, 'version', a.version, 'assessor_id', a.assessor_id, 'at', a.created_at)
                            from assessments a where a.submission_id = s.id and a.criterion_id = c->>'id' order by a.version desc limit 1),
           'run_results', coalesce((select jsonb_agg(jsonb_build_object('run_manifest_id', r.id, 'check', x->>'check', 'outcome', x->>'outcome', 'evidence', x->>'evidence')
                                      order by r.created_at, r.id, x->>'check')
                                    from run_manifests r cross join lateral jsonb_array_elements(r.results) x
                                    where r.id = any(v_run_ids) and x->>'criterion' = c->>'id'), '[]'::jsonb)) order by c->>'id'), '[]'::jsonb)
    into v_criteria from package_revisions pr cross join lateral jsonb_array_elements(coalesce(pr.content->'criteria', '[]'::jsonb)) c where pr.id = s.revision_id;
  return jsonb_build_object(
    'id', s.id, 'version', s.version, 'created_at', s.created_at,
    'is_latest', s.version = (select max(x.version) from submissions x where x.delivery_id = s.delivery_id),
    'output_ref', s.output_ref, 'output_sha256', s.output_sha256, 'content_sha256', s.content_sha256,
    'revision_sha256', s.revision_sha256, 'stale', s.revision_sha256 is distinct from p_revision_sha256,
    'criteria', v_criteria,
    'runs', v_runs,
    'in_scope', not exists (select 1 from jsonb_array_elements(v_runs) r where jsonb_array_length(r->'out_of_scope_tasks') > 0),
    'decision', case when v_dec.id is null then null else jsonb_build_object('id', v_dec.id, 'gate', v_dec.gate, 'verdict', v_dec.verdict,
                  'actor_id', v_dec.actor_id, 'decided_at', v_dec.decided_at, 'subject_sha256', v_dec.subject_sha256, 'override_id', v_dec.override_id,
                  'generated_scope', v_dec.generated_scope) end,
    'accepted', v_dec.id is not null and v_dec.verdict = 'accept' and v_dec.subject_sha256 = s.content_sha256,
    'acceptance_blockers', acceptance_blockers(s.id));
end $$;

-- Privileges: service_role only (0012 default privileges; every new or redefined function stated, as since 0013).
revoke execute on function trace_revision(uuid, uuid), trace_submission(uuid, text, jsonb, jsonb) from public, anon, authenticated;
grant execute on function trace_revision(uuid, uuid), trace_submission(uuid, text, jsonb, jsonb) to service_role;
