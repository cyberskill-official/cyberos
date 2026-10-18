-- CyberOS SDD — schema v0, part 84: complete queues (T-PILOT01-07; REQ-J01-05, AC-47; DEC-153; amends resume_view of 0015/0018/0057).
-- resume_view is redefined from its current definition (0057) with only these changes:
-- - approver: a ready revision with an unresolved blocking finding of a review of its exact subject (unresolved_blocking_findings,
--   0083) is listed as 'blocked' with the count, not as 'decide' ("Ready for your Gate 1 decision");
-- - evidence reviewer: 'assess' — the latest version of each delivery without a Gate 2 decision that this actor may assess
--   (assessment_refusal is null) and that has a criterion of its revision with no assessment yet;
-- - evidence reviewer: 'proof' — each run manifest of the project with no proof that this actor did not create (record_proof refuses
--   the run's creator); it links to the coverage inventory, where runs and their last proof are shown;
-- - submitter: 'assessment' (the latest assessment of each criterion) and 'finding' (each finding with its status) recorded on the
--   latest version of each delivery they submitted that has no Gate 2 decision, linking to the delivery;
-- - each "last action" (recent) carries href, the record it acted on: record_href(project, logged response) resolves the ids in the
--   response within that project only (delivery, revision, discovery conversation, draft, package, coverage), else the project page.
-- The view still grants nothing, decides nothing and changes no state. tests/complete_queues.test.ts.

-- the GUI page of the record a logged response names, looked up inside p_project only (an id of another project resolves to nothing)
create or replace function record_href(p_project uuid, p_response jsonb) returns text language sql stable security definer set search_path = public as $$
  with k as (
    select key, (value #>> '{}')::uuid as id from jsonb_each(case when jsonb_typeof(p_response) = 'object' then p_response else '{}'::jsonb end)
     where key like '%\_id' and jsonb_typeof(value) = 'string'
       and value #>> '{}' ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'),
  v as (select max(id::text) filter (where key = 'submission_id')::uuid as submission, max(id::text) filter (where key = 'assessment_id')::uuid as assessment,
               max(id::text) filter (where key = 'finding_id')::uuid as finding, max(id::text) filter (where key = 'decision_id')::uuid as decision,
               max(id::text) filter (where key = 'delivery_id')::uuid as delivery, max(id::text) filter (where key = 'revision_id')::uuid as revision,
               max(id::text) filter (where key = 'review_id')::uuid as review, max(id::text) filter (where key = 'conversation_id')::uuid as conversation,
               max(id::text) filter (where key = 'question_id')::uuid as question, max(id::text) filter (where key = 'proposal_id')::uuid as proposal,
               max(id::text) filter (where key = 'assumption_id')::uuid as assumption, max(id::text) filter (where key = 'draft_id')::uuid as draft,
               max(id::text) filter (where key = 'package_id')::uuid as package,
               bool_or(key in ('proof_id', 'run_manifest_id', 'coverage_unit_id', 'contract_id')) as coverage
          from k)
  select '/projects/' || p_project || coalesce(
    (select '/packages/' || s.package_id || '/deliveries/' || s.delivery_id from submissions s
      where s.project_id = p_project and s.id = coalesce(v.submission,
        (select a.submission_id from assessments a where a.id = v.assessment),
        (select f.submission_id from findings f where f.id = v.finding),
        (select d.submission_id from decisions d where d.id = v.decision))),
    (select '/packages/' || dl.package_id || '/deliveries/' || dl.id from deliveries dl where dl.project_id = p_project and dl.id = v.delivery),
    (select '/packages/' || r.package_id || '/revisions/' || r.id from package_revisions r
      where r.project_id = p_project and r.id = coalesce(v.revision,
        (select rv.revision_id from reviews rv where rv.id = v.review),
        (select d.revision_id from decisions d where d.id = v.decision))),
    (select '/discovery/' || c.id from conversations c
      where c.project_id = p_project and c.id = coalesce(v.conversation,
        (select q.conversation_id from questions q where q.id = v.question),
        (select pr.conversation_id from proposals pr where pr.id = v.proposal),
        (select a.conversation_id from assumptions a where a.id = v.assumption))),
    (select '/drafts/' || d.id from drafts d where d.project_id = p_project and d.id = v.draft),
    (select '/packages/' || pk.id from packages pk where pk.project_id = p_project and pk.id = v.package),
    case when v.coverage then '/coverage' end,
    '')
  from v;
$$;

create or replace function resume_view(p_actor uuid) returns jsonb language plpgsql stable security definer set search_path = public as $function$
declare v_projects jsonb; v_admission jsonb;
begin
  select coalesce(jsonb_agg(item order by name), '[]'::jsonb) into v_projects from (
    select p.name, jsonb_build_object(
      'project_id', p.id,
      'name', p.name,
      'is_approver', is_current_approver(p.id, p_actor),
      'waiting', coalesce((select jsonb_agg(w order by w->>'at' desc nulls last) from (
        -- approver: ready revisions without a Gate 1 decision; one with an unresolved blocking finding is blocked, not ready (0084, AC-47)
        select case when ub.n > 0
                 then jsonb_build_object('kind', 'blocked', 'label', 'Blocked — ' || ub.n || ' unresolved blocking finding' || case when ub.n = 1 then '' else 's' end
                        || ' (the raiser or you resolve each): ' || pk.title || ' — revision #' || r.rev,
                        'href', '/projects/' || p.id || '/packages/' || pk.id || '/revisions/' || r.id, 'at', r.ready_at)
                 else jsonb_build_object('kind', 'decide', 'label', 'Ready for your Gate 1 decision: ' || pk.title || ' — revision #' || r.rev,
                        'href', '/projects/' || p.id || '/packages/' || pk.id || '/revisions/' || r.id, 'at', r.ready_at) end as w
          from package_revisions r join packages pk on pk.id = r.package_id
          cross join lateral (select unresolved_blocking_findings(r.id, r.content_sha256) as n) ub
         where r.project_id = p.id and r.status = 'ready' and is_current_approver(p.id, p_actor) and not revision_out_of_date(r.id)
           and not exists (select 1 from decisions d where d.revision_id = r.id and d.gate = 1)
        union all
        -- approver: reviews recorded on those revisions
        select jsonb_build_object('kind', 'review_recorded', 'label', 'Review recorded by ' || u.email || ' on ' || pk.title || ' — revision #' || r.rev
               || ' (blocking findings: ' || rv.blocking_count || ')',
               'href', '/projects/' || p.id || '/packages/' || pk.id || '/revisions/' || r.id, 'at', rv.created_at)
          from reviews rv join package_revisions r on r.id = rv.revision_id join packages pk on pk.id = r.package_id join users u on u.id = rv.reviewer_id
         where r.project_id = p.id and r.status = 'ready' and is_current_approver(p.id, p_actor) and not revision_out_of_date(r.id)
           and not exists (select 1 from decisions d where d.revision_id = r.id and d.gate = 1)
        union all
        -- approver: paused packages
        select jsonb_build_object('kind', 'paused', 'label', 'Paused: ' || pk.title, 'href', '/projects/' || p.id || '/packages/' || pk.id,
               'at', (select max(a.created_at) from authorizations a where a.package_id = pk.id))
          from packages pk
         where pk.project_id = p.id and is_current_approver(p.id, p_actor) and current_authorization(pk.id) = 'paused'
        union all
        -- reviewer: ready revisions the current approver contributed to, with no review yet (C-11)
        select jsonb_build_object('kind', 'review_needed', 'label', 'Review needed (approver contributed): ' || pk.title || ' — revision #' || r.rev,
               'href', '/projects/' || p.id || '/packages/' || pk.id || '/revisions/' || r.id, 'at', r.ready_at)
          from package_revisions r join packages pk on pk.id = r.package_id
         where r.project_id = p.id and r.status = 'ready' and not is_current_approver(p.id, p_actor)
           and exists (select 1 from contributions c join approver_assignments aa on aa.user_id = c.human_id and aa.project_id = p.id and aa.effective_to is null
                        where c.revision_id = r.id)
           and not exists (select 1 from reviews rv where rv.revision_id = r.id)
        union all
        -- approver: latest submissions ready for a Gate 2 decision (current revision, no acceptance blocker, review present if required)
        select jsonb_build_object('kind', 'accept', 'label', 'Ready for your Gate 2 decision: ' || dl.title || ' — version ' || s.version,
               'href', '/projects/' || p.id || '/packages/' || s.package_id || '/deliveries/' || dl.id, 'at', s.created_at)
          from submissions s join deliveries dl on dl.id = s.delivery_id
         where s.project_id = p.id and is_current_approver(p.id, p_actor)
           and s.version = (select max(x.version) from submissions x where x.delivery_id = s.delivery_id)
           and not exists (select 1 from decisions d where d.submission_id = s.id and d.gate = 2)
           and jsonb_array_length(acceptance_blockers(s.id)) = 0
           and (not approver_contributed_to(s.id) or exists (select 1 from submission_reviews r where r.submission_id = s.id and r.subject_sha256 = s.content_sha256))
        union all
        -- reviewer: latest submissions the approver contributed to, with no review yet (C-11 at Gate 2)
        select jsonb_build_object('kind', 'delivery_review_needed', 'label', 'Delivery review needed (approver contributed): ' || dl.title || ' — version ' || s.version,
               'href', '/projects/' || p.id || '/packages/' || s.package_id || '/deliveries/' || dl.id, 'at', s.created_at)
          from submissions s join deliveries dl on dl.id = s.delivery_id
         where s.project_id = p.id and not is_current_approver(p.id, p_actor)
           and s.version = (select max(x.version) from submissions x where x.delivery_id = s.delivery_id)
           and not exists (select 1 from decisions d where d.submission_id = s.id and d.gate = 2)
           and approver_contributed_to(s.id)
           and not exists (select 1 from submission_reviews r where r.submission_id = s.id)
        union all
        -- evidence reviewer: latest undecided submissions this actor may assess with a criterion not yet assessed (0084, AC-47)
        select jsonb_build_object('kind', 'assess', 'label', 'Awaiting your assessment (' || ua.n || ' of ' || cardinality(revision_criteria(s.revision_id))
               || ' criteria not assessed): ' || dl.title || ' — version ' || s.version,
               'href', '/projects/' || p.id || '/packages/' || s.package_id || '/deliveries/' || dl.id, 'at', s.created_at)
          from submissions s join deliveries dl on dl.id = s.delivery_id
          cross join lateral (select count(*)::integer as n from unnest(revision_criteria(s.revision_id)) c
                               where not exists (select 1 from assessments a where a.submission_id = s.id and a.criterion_id = c)) ua
         where s.project_id = p.id and is_current_evidence_reviewer(p.id, p_actor)
           and s.version = (select max(x.version) from submissions x where x.delivery_id = s.delivery_id)
           and not exists (select 1 from decisions d where d.submission_id = s.id and d.gate = 2)
           and assessment_refusal(s.id, p_actor) is null and ua.n > 0
        union all
        -- evidence reviewer: runs with no proof yet, not created by this actor (0084, AC-47)
        select jsonb_build_object('kind', 'proof', 'label', 'Run awaiting a proof: ' || rm.kind || ' run ' || left(rm.id::text, 8)
               || coalesce(' for ' || rm.output_commit, ''),
               'href', '/projects/' || p.id || '/coverage', 'at', rm.created_at)
          from run_manifests rm
         where rm.project_id = p.id and is_current_evidence_reviewer(p.id, p_actor) and rm.created_by <> p_actor
           and not exists (select 1 from proofs pf where pf.run_manifest_id = rm.id)
        union all
        -- submitter: the latest assessment of each criterion on the latest undecided version of their deliveries (0084, AC-47)
        select jsonb_build_object('kind', 'assessment', 'label', 'Assessment on ' || dl.title || ' — version ' || s.version || ', ' || a.criterion_id || ': '
               || replace(a.verdict, '_', ' ') || ' — ' || left(a.rationale, 120),
               'href', '/projects/' || p.id || '/packages/' || s.package_id || '/deliveries/' || dl.id, 'at', a.created_at)
          from submissions s join deliveries dl on dl.id = s.delivery_id
          join lateral (select distinct on (x.criterion_id) x.* from assessments x where x.submission_id = s.id order by x.criterion_id, x.version desc) a on true
         where s.project_id = p.id and s.submitter_id = p_actor
           and s.version = (select max(x.version) from submissions x where x.delivery_id = s.delivery_id)
           and not exists (select 1 from decisions d where d.submission_id = s.id and d.gate = 2)
        union all
        -- submitter: findings on the latest undecided version of their deliveries, with their status (0084, AC-47)
        select jsonb_build_object('kind', 'finding', 'label', 'Finding F-' || f.seq || ' (' || replace(f.severity, '_', '-') || ', ' || finding_status(f.id) || ') on '
               || dl.title || ' — version ' || s.version || ': ' || left(f.text, 120),
               'href', '/projects/' || p.id || '/packages/' || s.package_id || '/deliveries/' || dl.id, 'at', f.created_at)
          from submissions s join deliveries dl on dl.id = s.delivery_id join findings f on f.submission_id = s.id
         where s.project_id = p.id and s.submitter_id = p_actor
           and s.version = (select max(x.version) from submissions x where x.delivery_id = s.delivery_id)
           and not exists (select 1 from decisions d where d.submission_id = s.id and d.gate = 2)
        union all
        -- member: the current open question of each open conversation they started
        select jsonb_build_object('kind', 'question', 'label', 'Open question: ' || left(q.text, 120),
               'href', '/projects/' || p.id || '/discovery/' || cv.id, 'at', q.created_at)
          from conversations cv
          join lateral (select * from questions q where q.conversation_id = cv.id and q.status = 'open' order by q.seq limit 1) q on true
         where cv.project_id = p.id and cv.status = 'open' and cv.created_by = p_actor
        union all
        -- member: conflict versions they authored that no later save of theirs on that draft has reconciled
        select jsonb_build_object('kind', 'conflict', 'label', 'Save conflict to reconcile: ' || d.title,
               'href', '/projects/' || p.id || '/drafts/' || d.id, 'at', dv.created_at)
          from draft_versions dv join drafts d on d.id = dv.draft_id
         where dv.project_id = p.id and dv.kind = 'conflict' and dv.created_by = p_actor
           and not exists (select 1 from draft_versions a where a.draft_id = dv.draft_id and a.kind = 'accepted'
                            and a.created_by = p_actor and a.created_at > dv.created_at)
        union all
        -- member: proposals not yet applied (theirs, or in conversations they started)
        select jsonb_build_object('kind', 'proposal', 'label', 'Proposal not applied (' || pr.status || ')',
               'href', '/projects/' || p.id || '/discovery/' || pr.conversation_id, 'at', pr.created_at)
          from proposals pr join conversations cv on cv.id = pr.conversation_id
         where pr.project_id = p.id and pr.status in ('proposed', 'conflicted')
           and (pr.created_by = p_actor or cv.created_by = p_actor)
        union all
        -- member: readiness blockers on draft revisions they created or contributed to
        select jsonb_build_object('kind', 'blockers', 'label', 'Readiness blockers (' || jsonb_array_length(readiness_blockers(r.content, r.id)) || '): '
               || pk.title || ' — revision #' || r.rev,
               'href', '/projects/' || p.id || '/packages/' || pk.id || '/revisions/' || r.id, 'at', r.created_at)
          from package_revisions r join packages pk on pk.id = r.package_id
         where r.project_id = p.id and r.status = 'draft'
           and (r.created_by = p_actor or exists (select 1 from contributions c where c.revision_id = r.id and c.human_id = p_actor))
           and jsonb_array_length(readiness_blockers(r.content, r.id)) > 0
      ) items), '[]'::jsonb),
      -- each last action links to the record it acted on (0084, REQ-J01-05)
      'recent', coalesce((select jsonb_agg(jsonb_build_object('operation', l.operation, 'at', l.created_at, 'href', record_href(p.id, l.response)) order by l.created_at desc)
                 from (select operation, created_at, response from request_log
                        where actor_id = p_actor and project_id = p.id order by created_at desc limit 5) l), '[]'::jsonb)
    ) as item
    from projects p
    where is_current_member(p.id, p_actor)
  ) s;

  -- S (organization admin): signed-in users not yet admitted. Administration data only — no project content (§3).
  if is_org_admin(p_actor) then
    select coalesce(jsonb_agg(jsonb_build_object('kind', 'admission', 'label', 'Signed in, not yet admitted: ' || email, 'at', created_at)
                    order by created_at), '[]'::jsonb)
      into v_admission from users where admitted_at is null;
  else
    v_admission := '[]'::jsonb;
  end if;

  return jsonb_build_object('projects', v_projects, 'admission', v_admission);
end $function$;

-- Privileges: service_role only (0012 default privileges; every new or redefined function stated, as since 0013).
revoke execute on function record_href(uuid, jsonb), resume_view(uuid) from public, anon, authenticated;
grant execute on function record_href(uuid, jsonb), resume_view(uuid) to service_role;
