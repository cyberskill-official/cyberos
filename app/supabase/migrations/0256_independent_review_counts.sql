-- T-TEAM01-02 (revision v0.28, DEC-416 DB1-10 A; spec REQ-TEAM-05, AC-81; plan row 81; ADR-013 point 5). It closes db1-10-views-flag.
-- independent_review_ok is the one function that says which independent review counts. gate1_approve and gate2_accept read it, and so
-- does review_condition_met. This migration does two things:
-- 1. independent_review_ok gives the full answer. Before, its callers added the rule that only a one-person package counts such a
--    review. Now the function has that rule. For a decided subject it gives the review that the decision names in its label. So a new
--    member, a removed report or a new review does not change the answer about a recorded decision.
-- 2. revision_view, delivery_view and the trace (trace_revision and trace_submission; the exports carry it) give `counts` for each
--    independent review. They read it from independent_review_ok, and no view computes it again. The two views also give the setting
--    full_separation_required, which is one reason why no independent review counts.
-- No table changes, no stored row changes and no privilege changes. The gates accept and refuse as before: they read the function only
-- for a one-person package and before the decision. Each body is a copy of the body in the schema snapshot of migration 0255, with only
-- these changes.

CREATE OR REPLACE FUNCTION public.independent_review_ok(p_kind text, p_subject uuid, p_sha text)
 RETURNS uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  -- The review that a gate counts for this exact digest, or null (DEC-416 DB1-10).
  -- A decided subject: the review that the decision names in its label. The label is a fact and does not change.
  -- An undecided subject: the newest valid review (the newest recorded_at, then the highest id), only while one person is counted.
  with s as (select r.package_id, d.id as decision, d.subject_sha256, d.team_label
               from package_revisions r left join decisions d on d.revision_id = r.id and d.gate = 1
              where p_kind = 'revision' and r.id = p_subject
             union all
             select x.package_id, d.id, d.subject_sha256, d.team_label
               from submissions x left join decisions d on d.submission_id = x.id and d.gate = 2
              where p_kind = 'delivery' and x.id = p_subject)
  select case when s.decision is not null then case when s.subject_sha256 = p_sha then try_uuid(s.team_label->>'independent_review_id') end
              when team_case(s.package_id)->>'case' = 'one' then
                (select r.id from independent_reviews_valid(p_kind, p_subject, p_sha) r order by r.recorded_at desc, r.id desc limit 1) end
    from s;
$function$;

CREATE OR REPLACE FUNCTION public.revision_view(p_revision uuid, p_actor uuid, p_channel text DEFAULT 'session'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_owner uuid; v_project uuid; v_package uuid; v_content jsonb; v_sha text; v_open jsonb; v_open_n integer;
begin
  select project_id, package_id, content, content_sha256 into v_project, v_package, v_content, v_sha from package_revisions where id = p_revision;
  if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  -- S, when the reader is a current GOD holder and S is the approver: the holder records S's verdict here (D-083; 0185)
  v_owner := approver_owner_for(v_project, p_actor, p_channel);
  if not is_current_member(v_project, p_actor) and v_owner is null then if not god_set_aside_record('C-06-membership', 'package_revisions', p_revision) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;
  -- the open blocking findings of the current text, read one time: the count and blocks_gate1 of each item come from this list.
  -- The list is a jsonb object with one key "review id:seq" for each finding, so each item finds its key by a lookup.
  select count(*)::integer, coalesce(jsonb_object_agg(o.review_id::text || ':' || o.seq, true), '{}'::jsonb) into v_open_n, v_open
    from open_blocking_findings(p_revision, v_sha) o;
  return jsonb_build_object(
    'revision', (select jsonb_build_object('id', id, 'package_id', package_id, 'project_id', project_id, 'rev', rev, 'status', status, 'predecessor_id', predecessor_id, 'content_sha256', content_sha256, 'ready_at', ready_at, 'created_at', created_at, 'created_by', created_by, 'out_of_date', revision_out_of_date(id)) from package_revisions where id = p_revision),
    'content', v_content,
    'is_approver', is_current_approver(v_project, p_actor), 'for_owner', v_owner is not null,
    'reader_member', is_current_member(v_project, p_actor),
    'is_god', is_current_god(p_actor, p_channel),
    'actor_contributed', exists (select 1 from contributions where revision_id = p_revision and human_id = p_actor),
    'review_condition_met', review_condition_met('revision', p_revision, coalesce(v_owner, p_actor), team_case(v_package)->>'case')
      and holder_review_condition_met('revision', p_revision, case when v_owner is not null and v_owner <> p_actor then p_actor end),   -- 0132 (M-1): the gate's condition
    'readiness_blockers', readiness_blockers(v_content, p_revision),
    'unresolved_blocking_findings', v_open_n,   -- the count of unresolved_blocking_findings: the rows of open_blocking_findings
    'contributions', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'human_id', c.human_id, 'email', u.email, 'kind', c.kind, 'agent_label', c.agent_label)) from contributions c join users u on u.id = c.human_id where c.revision_id = p_revision), '[]'::jsonb),
    'reviews', coalesce((select jsonb_agg(jsonb_build_object('id', rv.id, 'reviewer_id', rv.reviewer_id, 'reviewer_email', (select email from users where id = rv.reviewer_id), 'examined', rv.examined, 'findings', rv.findings, 'blocking_count', rv.blocking_count, 'subject_sha256', rv.subject_sha256, 'at', rv.created_at,
        -- 0083 (REQ-J03-06): the review's findings, each with its resolution and whether this viewer may resolve it
        'items', coalesce((select jsonb_agg(jsonb_build_object('seq', f.seq, 'severity', f.severity, 'text', f.body,
                   'can_resolve', cr.can_resolve,   -- the one rule (finding_resolver_refusals), for each different raiser
                   'raiser_can_resolve', cr.raiser_can_resolve,   -- whether the raiser may resolve it now (the same rule, the raiser as actor)
                   'blocks_gate1', v_open ? (rv.id::text || ':' || f.seq),   -- the finding stops Gate 1 of the current text (open_blocking_findings)
                   'resolution', (select jsonb_build_object('id', x.id, 'text', x.resolution, 'by', (select email from users where id = x.actor_id), 'at', x.created_at)
                                    from review_finding_resolutions x where x.review_id = rv.id and x.seq = f.seq)) order by f.seq)
                   from review_findings_of(rv.id) f), '[]'::jsonb)) order by rv.created_at) from reviews rv
        join (select d.reviewer_id, cardinality(finding_resolver_refusals(v_project, d.reviewer_id, p_actor)) = 0 as can_resolve,
                     cardinality(finding_resolver_refusals(v_project, d.reviewer_id, d.reviewer_id)) = 0 as raiser_can_resolve
                from (select distinct x.reviewer_id from reviews x where x.revision_id = p_revision) d offset 0) cr   -- offset 0: two calls for each raiser, one for the reader and one for the raiser
          on cr.reviewer_id is not distinct from rv.reviewer_id
       where rv.revision_id = p_revision), '[]'::jsonb),
    'decisions', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'gate', gate, 'verdict', verdict, 'actor_id', actor_id, 'actor_email', (select u.email from users u where u.id = decisions.actor_id), 'decided_at', decided_at, 'subject_sha256', subject_sha256, 'override_id', override_id, 'override', decision_override(id), 'rationale', rationale,
                    'team_label', team_label_view(id))) from decisions where revision_id = p_revision), '[]'::jsonb),
    'overrides', overrides_for_subject('revision', p_revision),
    'override_rules', to_jsonb(override_rules()),
    'current_approved_revision', (select current_approved_revision from packages where id = v_package),
    -- 0123 (REQ-TEAM-05, AC-81): the package's case and this revision's independent reviews
    'team_case', team_case(v_package)->>'case',
    'full_separation_required', team_case(v_package)->'full_separation_required',   -- 0256: the page says why no independent review counts
    'independent_reviews', coalesce((select jsonb_agg(jsonb_build_object('id', ir.id, 'kind', ir.reviewer_kind, 'identity', ir.identity, 'examined', ir.examined,
                          'report_sha256', ir.report_sha256, 'subject_sha256', ir.subject_sha256, 'recorded_by', (select email from users where id = ir.recorded_by),
                          'recorded_at', ir.recorded_at,
                          'counts', coalesce(ir.id = independent_review_ok('revision', p_revision, (select content_sha256 from package_revisions where id = p_revision)), false)) order by ir.recorded_at, ir.id)   -- 0256 (DEC-416)
                          from independent_reviews ir where ir.subject_kind = 'revision' and ir.subject_id = p_revision), '[]'::jsonb),
    'members', coalesce((select jsonb_agg(jsonb_build_object('user_id', m.user_id, 'email', u.email) order by u.email) from memberships m join users u on u.id = m.user_id where m.project_id = v_project and m.effective_to is null and is_admitted(m.user_id)), '[]'::jsonb));
end $function$;

CREATE OR REPLACE FUNCTION public.delivery_view(p_delivery uuid, p_actor uuid, p_channel text DEFAULT 'session'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_owner uuid; v record; v_case text;
begin
  select * into v from deliveries where id = p_delivery;
  if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  -- S, when the reader is a current GOD holder and S is the approver: the holder records S's acceptance here (D-083; 0185)
  v_owner := approver_owner_for(v.project_id, p_actor, p_channel);
  if not is_current_member(v.project_id, p_actor) and v_owner is null then if not god_set_aside_record('C-06-membership', 'deliveries', v.id) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;
  v_case := team_case(v.package_id)->>'case';   -- 0126: the proof shown and the proof control follow the package's case
  return jsonb_build_object(
    'delivery', jsonb_build_object('id', v.id, 'project_id', v.project_id, 'package_id', v.package_id, 'title', v.title, 'created_at', v.created_at),
    'package', (select jsonb_build_object('id', id, 'title', title, 'current_approved_revision', current_approved_revision) from packages where id = v.package_id),
    'is_approver', is_current_approver(v.project_id, p_actor), 'for_owner', v_owner is not null,
    'reader_member', is_current_member(v.project_id, p_actor),
    'can_add_version', delivery_owner(v.id, p_actor),   -- DEC-137
    'evidence_reviewer', current_evidence_reviewer(v.project_id),
    'is_evidence_reviewer', is_current_evidence_reviewer(v.project_id, p_actor),
    'is_god', is_current_god(p_actor, p_channel),
    'full_separation_required', team_case(v.package_id)->'full_separation_required',   -- 0256: the page says why no independent review counts
    'team_case', team_case(v.package_id)->>'case',   -- 0123 (REQ-TEAM-05): the package's case
    'override_rules', to_jsonb(override_rules()),
    'submissions', coalesce((select jsonb_agg(jsonb_build_object(
        'id', s.id, 'version', s.version, 'revision_id', s.revision_id, 'revision_rev', r.rev, 'revision_sha256', s.revision_sha256,
        'is_current_revision', s.revision_id = (select current_approved_revision from packages where id = v.package_id),
        'output_ref', s.output_ref, 'output_sha256', s.output_sha256, 'tool_label', s.tool_label, 'note', s.note,
        'submitter', (select email from users where id = s.submitter_id), 'content_sha256', s.content_sha256, 'at', s.created_at,
        'criteria', to_jsonb(revision_criteria(s.revision_id)),
        'declarations', coalesce((select jsonb_agg(jsonb_build_object('id', dd.id, 'email', u.email, 'role', dd.role, 'agent_label', dd.agent_label) order by dd.role, u.email)
                          from submission_declarations dd join users u on u.id = dd.human_id where dd.submission_id = s.id), '[]'::jsonb),
        'evidence', coalesce((select jsonb_agg(jsonb_build_object('id', ei.id, 'criterion_id', ei.criterion_id, 'result', ei.result, 'result_schema', ei.result_schema, 'summary', ei.summary, 'check_ref', ei.check_ref,
                          'object_sha256', ei.object_sha256, 'performer', ei.performer, 'observed_at', ei.observed_at) order by ei.criterion_id)
                          from evidence_items ei where ei.submission_id = s.id), '[]'::jsonb),
        'assessments', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'criterion_id', a.criterion_id, 'version', a.version, 'verdict', a.verdict, 'rationale', a.rationale,
                          'assessor', (select email from users where id = a.assessor_id), 'at', a.created_at,
                          'versions', (select count(*) from assessments h where h.submission_id = s.id and h.criterion_id = a.criterion_id)) order by a.criterion_id)
                          from assessments a where a.submission_id = s.id
                           and a.version = (select max(m.version) from assessments m where m.submission_id = s.id and m.criterion_id = a.criterion_id)), '[]'::jsonb),
        'findings', coalesce((select jsonb_agg(jsonb_build_object('id', fi.id, 'code', 'F-' || fi.seq, 'severity', fi.severity, 'criterion_id', fi.criterion_id, 'text', fi.text,
                          'raised_by', (select email from users where id = fi.raised_by), 'at', fi.created_at, 'status', finding_status(fi.id),
                          'can_resolve', fr.can_resolve,   -- the one rule (finding_resolver_refusals), once for each different raiser
                          'history', coalesce((select jsonb_agg(jsonb_build_object('version', fr.version, 'status', fr.status, 'rationale', fr.rationale,
                                       'by', (select email from users where id = fr.actor_id), 'at', fr.created_at) order by fr.version)
                                       from finding_resolutions fr where fr.finding_id = fi.id), '[]'::jsonb)) order by fi.seq)
                          from findings fi
                          join (select d.raised_by, cardinality(finding_resolver_refusals(s.project_id, d.raised_by, p_actor)) = 0 as can_resolve
                                  from (select distinct x.raised_by from findings x where x.submission_id = s.id) d offset 0) fr
                            on fr.raised_by is not distinct from fi.raised_by
                         where fi.submission_id = s.id), '[]'::jsonb),
        'approver_contributed', approver_contributed_to(s.id),
        'review_present', own_review_present(s.id),   -- 0109: the review Gate 2 counts (C-11)
        'review_condition_met', review_condition_met('delivery', s.id, coalesce(v_owner, p_actor), v_case)
          and holder_review_condition_met('delivery', s.id, case when v_owner is not null and v_owner <> p_actor then p_actor end),   -- 0132 (H-1): the gate's condition, by its case
        'reviews', coalesce((select jsonb_agg(jsonb_build_object('id', sr.id, 'reviewer', (select email from users where id = sr.reviewer_id), 'examined', sr.examined, 'at', sr.created_at,
                          'subject_sha256', sr.subject_sha256) order by sr.created_at) from submission_reviews sr where sr.submission_id = s.id), '[]'::jsonb),
        'independent_reviews', coalesce((select jsonb_agg(jsonb_build_object('id', ir.id, 'kind', ir.reviewer_kind, 'identity', ir.identity, 'examined', ir.examined,
                          'report_sha256', ir.report_sha256, 'subject_sha256', ir.subject_sha256, 'recorded_by', (select email from users where id = ir.recorded_by),
                          'recorded_at', ir.recorded_at,
                          'counts', coalesce(ir.id = independent_review_ok('delivery', s.id, s.content_sha256), false)) order by ir.recorded_at, ir.id)   -- 0256 (DEC-416)
                          from independent_reviews ir where ir.subject_kind = 'delivery' and ir.subject_id = s.id), '[]'::jsonb),   -- 0123 (AC-81)
        'decision', (select jsonb_build_object('id', d.id, 'verdict', d.verdict, 'actor', (select email from users where id = d.actor_id), 'decided_at', d.decided_at,
                          'subject_sha256', d.subject_sha256, 'override', decision_override(d.id), 'generated_scope', d.generated_scope, 'rationale', d.rationale,
                          'team_label', team_label_view(d.id)) from decisions d where d.submission_id = s.id and d.gate = 2),
        'overrides', overrides_for_subject('delivery', s.id),
        'override_count', (select count(*) from overrides o where o.subject_kind = 'delivery' and o.subject_id = s.id),
        'is_latest', s.version = (select max(x.version) from submissions x where x.delivery_id = s.delivery_id),
        'generated_scope', delivery_generated_scope(s.id, cr.counted),
        'assessment_refusal', assessment_refusal(s.id, p_actor),
        'blockers', submission_blockers(s.id),
        'acceptance_blockers', acceptance_blockers_unscoped(s.id) || sb.blockers,   -- 0081: scope_blockers once per version
        'scope_blockers', sb.blockers,
        'runs', coalesce((select jsonb_agg(sr.run_manifest_id order by sr.run_manifest_id) from submission_runs sr where sr.submission_id = s.id), '[]'::jsonb),
        -- 0107 (REQ-J05-08, AC-61): each run this version names, the proof that counts for it, and whether this actor is offered the
        -- proof control (0141: proof_offered, while the version has no proof that counts)
        'named_runs', coalesce((select jsonb_agg(jsonb_build_object('id', rm.id, 'kind', rm.kind, 'output_commit', rm.output_commit,
                          'recorded_by', (select email from users where id = rm.created_by),
                          'proof', (select jsonb_build_object('verdict', pf.verdict, 'assessor', (select email from users where id = pf.assessed_by), 'at', pf.created_at)
                                    from proofs pf where pf.id = rp.proof_id),
                          -- 0130 (state audit M-1): who may record is record_proof's rule (proof_write_rule), which proof_offered asks
                          -- 0133 (review R2-M-1): full separation, the evidence reviewer's newest proof when it is recorded but does not
                          -- count at Gate 2, with the reason generation_proof_assessor_ok refuses it where one of its checks names it
                          'uncounted_proof', case when rp.proof_id is null and rp.uncounted is not null then
                                       (select jsonb_build_object('verdict', pf.verdict, 'assessor', (select email from users where id = pf.assessed_by), 'at', pf.created_at,
                                          'reason', case when pf.assessed_by = s.submitter_id then 'submitter'
                                                         when exists (select 1 from submission_declarations d where d.submission_id = s.id and d.human_id = pf.assessed_by) then 'declared'
                                                         when not exists (select 1 from decisions d where d.submission_id = s.id and d.gate = 2)
                                                              and is_current_approver(s.project_id, pf.assessed_by) then 'approver' end)
                                          from proofs pf where pf.id = rp.uncounted) end,
                          -- 0141 (T-TEAM01-12, DEC-335 answer 12): offered while this version has no proof that counts, by proof_offered
                          -- 0254 (REQ-J05-08): why no proof of this run counts at Gate 2, or null
                          'contract_refusal', proof_contract_refusal(rm.contract_id, s.id),
                          'can_prove', proof_offered(rm.id, s.id, p_actor)) order by rm.created_at, rm.id)
                          -- 0126 (REQ-TEAM-04): full separation, run_reviewer_proof (the creator's proof skipped); one and two people, counted_proof
                          from submission_runs sr join run_manifests rm on rm.id = sr.run_manifest_id
                          -- 0132 (review M-2): the proof shown is the one Gate 2 counts, in every case. 0141: run_reviewer_proof only names the
                          -- uncounted proof shown (full separation); it no longer decides the awaited proof or can_prove
                          cross join lateral (select counted_proof(rm.id, s.id) as proof_id,
                                                     case when v_case = 'full' then run_reviewer_proof(rm.id) end as uncounted) rp
                          where sr.submission_id = s.id), '[]'::jsonb)) order by s.version desc)
      from submissions s join package_revisions r on r.id = s.revision_id cross join lateral (select counted_scope_runs(s.id) as counted) cr
        cross join lateral (select scope_blockers(s.id, null, cr.counted) as blockers) sb where s.delivery_id = v.id), '[]'::jsonb));
end $function$;

CREATE OR REPLACE FUNCTION public.trace_revision(p_revision uuid, p_actor uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_project uuid; v_content jsonb; v_sha text; v_status text; v_package uuid; v_tasks jsonb; v_task_ids jsonb;
begin
  select project_id, content, content_sha256, status, package_id into v_project, v_content, v_sha, v_status, v_package from package_revisions where id = p_revision;
  if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  if not is_current_member(v_project, p_actor) then if not god_set_aside_record('C-06-membership', 'package_revisions', p_revision) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;
  v_tasks := case when jsonb_typeof(v_content->'tasks') = 'array' then v_content->'tasks' else '[]'::jsonb end;
  v_task_ids := coalesce((select jsonb_agg(t->>'id') from jsonb_array_elements(v_tasks) t where t->>'id' is not null), '[]'::jsonb);
  return jsonb_build_object(
    'team_size_verdicts', jsonb_build_object('one', (select count(*) from decisions where revision_id = p_revision and team_label->>'case' = 'one'), 'two', (select count(*) from decisions where revision_id = p_revision and team_label->>'case' = 'two')),   -- 0127 (REQ-TEAM-06): the verdicts this trace carries
    'revision', jsonb_build_object('id', p_revision, 'status', v_status, 'content_sha256', v_sha),
    'policy_version', v_content->>'policy_version',
    'adr_refs', coalesce(v_content->'adr_refs', '[]'::jsonb),
    'criteria', coalesce((select jsonb_agg(jsonb_build_object('id', c->>'id', 'check', c->>'check', 'covered', coalesce(c->>'check', '') <> '')) from jsonb_array_elements(coalesce(v_content->'criteria', '[]'::jsonb)) c), '[]'::jsonb),
    'tasks', coalesce(v_content->'tasks', '[]'::jsonb),
    'contributions', coalesce((select jsonb_agg(jsonb_build_object('human_id', human_id, 'kind', kind, 'agent_label', agent_label)) from contributions where revision_id = p_revision), '[]'::jsonb),
    'reviews', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'reviewer_id', reviewer_id, 'blocking_count', blocking_count, 'subject_sha256', subject_sha256)) from reviews where revision_id = p_revision), '[]'::jsonb),
    'decisions', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'gate', gate, 'verdict', verdict, 'actor_id', actor_id, 'decided_at', decided_at, 'subject_sha256', subject_sha256, 'team_label', team_label)) from decisions where revision_id = p_revision), '[]'::jsonb),
    'independent_reviews', coalesce((select jsonb_agg(jsonb_build_object('id', ir.id, 'subject_kind', ir.subject_kind, 'subject_id', ir.subject_id, 'subject_sha256', ir.subject_sha256, 'reviewer_kind', ir.reviewer_kind, 'identity', ir.identity, 'examined', ir.examined, 'report', jsonb_build_object('sha256', ir.report_sha256, 'path', 'objects/' || ir.report_sha256, 'present', false), 'recorded_by', ir.recorded_by, 'recorded_at', ir.recorded_at,
        'counts', coalesce(ir.id = independent_review_ok('revision', p_revision, v_sha), false)) order by ir.recorded_at, ir.id)   -- 0256 (DEC-416)
      from independent_reviews ir where ir.subject_kind = 'revision' and ir.subject_id = p_revision), '[]'::jsonb),   -- 0127
    'progress', coalesce((select jsonb_agg(jsonb_build_object('task_ref', task_ref, 'status', status, 'by', created_by, 'at', created_at) order by created_at) from progress_reports where revision_id = p_revision), '[]'::jsonb),
    'authorization', current_authorization(v_package),
    'deliveries', coalesce((select jsonb_agg(jsonb_build_object('id', dl.id, 'title', dl.title, 'created_at', dl.created_at,
        'submissions', (select jsonb_agg(trace_submission(s.id, v_sha, v_tasks, v_task_ids) order by s.version desc)
                          from submissions s where s.delivery_id = dl.id and s.revision_id = p_revision)) order by dl.created_at, dl.id)
      from deliveries dl where exists (select 1 from submissions s where s.delivery_id = dl.id and s.revision_id = p_revision)), '[]'::jsonb));
end $function$;

CREATE OR REPLACE FUNCTION public.trace_submission(p_submission uuid, p_revision_sha256 text, p_tasks jsonb, p_task_ids jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare s submissions; v_dec decisions; v_runs jsonb; v_criteria jsonb; v_run_ids uuid[]; v_counted uuid[];
begin
  select * into s from submissions where id = p_submission;
  if not found then return null; end if;
  select * into v_dec from decisions d where d.submission_id = s.id and d.gate = 2;
  -- the runs that produced this exact delivered output: same output commit in the project, or the run the decision cites
  v_counted := counted_scope_runs(s.id, null);   -- the runs Gate 2 counts (0078): in_scope agrees with the gate
  select coalesce(array_agg(r.id order by r.created_at, r.id), '{}') into v_run_ids from run_manifests r
   where r.project_id = s.project_id
     and (same_commit(r.output_commit, s.output_ref) or r.id = try_uuid(v_dec.generated_scope->>'run_manifest_id'));   -- DEC-135
  select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'kind', r.kind, 'contract_id', r.contract_id, 'output_commit', r.output_commit,
           'task_scope', r.task_scope, 'results', r.results, 'created_at', r.created_at,
           'all_checks_passed', not exists (select 1 from jsonb_array_elements(r.results) x where x->>'outcome' is distinct from 'pass'),
           'counted', r.id = any(v_counted), 'recorded_by', r.created_by,
           'out_of_scope_tasks', case when not task_scope_ok(r.task_scope) then jsonb_build_array(unreadable_task_scope())   -- 0081
             else coalesce((select jsonb_agg(t order by t) from jsonb_array_elements_text(coalesce(r.task_scope->'tasks', '[]'::jsonb)) t
             where not p_task_ids ? t), '[]'::jsonb) end) order by r.created_at, r.id), '[]'::jsonb)
    into v_runs from run_manifests r where r.id = any(v_run_ids);
  select coalesce(jsonb_agg(jsonb_build_object(
           'criterion_id', c->>'id', 'check', c->>'check',
           'tasks', coalesce((select jsonb_agg(t->>'id' order by t->>'id') from jsonb_array_elements(p_tasks) t
                               where jsonb_typeof(t->'criteria') = 'array' and t->'criteria' ? (c->>'id')), '[]'::jsonb),
           'evidence', coalesce((select jsonb_agg(jsonb_build_object('result', ei.result, 'result_schema', ei.result_schema, 'summary', ei.summary, 'check_ref', ei.check_ref,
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
    'in_scope', not exists (select 1 from jsonb_array_elements(v_runs) r where (r->>'counted')::boolean and jsonb_array_length(r->'out_of_scope_tasks') > 0),
    'decision', case when v_dec.id is null then null else jsonb_build_object('id', v_dec.id, 'gate', v_dec.gate, 'verdict', v_dec.verdict,
                  'actor_id', v_dec.actor_id, 'decided_at', v_dec.decided_at, 'subject_sha256', v_dec.subject_sha256, 'override_id', v_dec.override_id,
                  'generated_scope', v_dec.generated_scope, 'team_label', v_dec.team_label) end,
    'independent_reviews', coalesce((select jsonb_agg(jsonb_build_object('id', ir.id, 'subject_kind', ir.subject_kind, 'subject_id', ir.subject_id, 'subject_sha256', ir.subject_sha256, 'reviewer_kind', ir.reviewer_kind, 'identity', ir.identity, 'examined', ir.examined, 'report', jsonb_build_object('sha256', ir.report_sha256, 'path', 'objects/' || ir.report_sha256, 'present', false), 'recorded_by', ir.recorded_by, 'recorded_at', ir.recorded_at,
        'counts', coalesce(ir.id = independent_review_ok('delivery', s.id, s.content_sha256), false)) order by ir.recorded_at, ir.id)   -- 0256 (DEC-416)
      from independent_reviews ir where ir.subject_kind = 'delivery' and ir.subject_id = s.id), '[]'::jsonb),   -- 0127
    'accepted', v_dec.id is not null and v_dec.verdict = 'accept',   -- 0109: the predicate accepted_submissions uses
    'acceptance_blockers', acceptance_blockers(s.id));
end $function$;
