-- CyberOS SDD — schema v0, part 126: the label shown and exported (T-TEAM01-06; spec v0.15 §23 REQ-TEAM-06, REQ-EXP-03 (appended
-- sentence), AC-TEAM-04, AC-80; ADR-013 points 6 and 7; plan §21 and §6 row TEAM-04). Signatures and grants of the patched functions
-- are unchanged.
--
-- team_label_view        new: a verdict's label as the screens show it — the stored label, the gate, the independent reviewer's
--                        identity it names and the names (emails) of the people it lists; null for a verdict with no label (recorded
--                        before 0124, or loaded by the bootstrap load). service_role only.
-- resume_view            My work's decide and accept items carry `team_case`, the case their gate will apply (shown in the label's
--                        words); the accept item follows the gate's case: one person, the independent review of the exact version
--                        (independent_review_ok) in place of approver_contributed_to/own_review_present; two people and full
--                        separation as before.
-- revision_view, delivery_view, package_view
--                        each verdict carries `team_label` (team_label_view); package_view lists the package's verdicts (`verdicts`)
--                        for the History tab.
-- export_project_archive the record type `independent_review` at records/independent_reviews/<id>.json; each independent review's
--                        report listed by SHA-256 with present false; `team_size_verdicts: {one, two}` (the project's verdicts whose
--                        label's case is one or two) written into the stored manifest, so manifest_sha256 covers it.
-- export_task_bundle     `team_size_verdicts` of the package in the stored manifest.
-- keep_archive_files     keeps the independent_review body as it keeps the other four types'.
-- import_project_archive accepts the independent_review type at its path and claims it as a review is claimed (held, differs, claim or
--                        claimed-before, compared on the fields the archived file carries); the claimed actor is recorded_by.
-- trace_revision         `team_size_verdicts` (the verdicts the trace carries), each decision's `team_label`, the revision's
--                        independent reviews (report by SHA-256, present false).
-- trace_submission       its decision's `team_label` and the version's independent reviews.
-- export_archive_response and export_bundle_response return the stored manifest unchanged, as before: not patched.

create or replace function team_label_view(p_decision uuid)
 returns jsonb
 language sql
 stable security definer
 set search_path = public
as $$
  select case when d.team_label is null then null else jsonb_build_object(
    'label', d.team_label, 'gate', d.gate,
    'reviewer', (select ir.identity from independent_reviews ir where ir.id = try_uuid(d.team_label->>'independent_review_id')),
    'names', coalesce((select jsonb_object_agg(u.id, u.email) from users u
                        where u.id::text in (select jsonb_array_elements_text(d.team_label->'assessed_by')
                                             union select jsonb_array_elements_text(d.team_label->'reviewed_by'))), '{}'::jsonb)) end
    from decisions d where d.id = p_decision;
$$;
revoke all on function team_label_view(uuid) from public, anon, authenticated;
grant execute on function team_label_view(uuid) to service_role;

create or replace function resume_view(p_actor uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
                        'href', '/projects/' || p.id || '/packages/' || pk.id || '/revisions/' || r.id, 'at', r.ready_at,
                        'subject', pk.title || ' — revision #' || r.rev, 'package', pk.title,
                        'detail', ub.n || ' unresolved blocking finding' || case when ub.n = 1 then '' else 's' end || '; the raiser or you resolve each')
                 else jsonb_build_object('kind', 'decide', 'label', 'Ready for your Gate 1 decision: ' || pk.title || ' — revision #' || r.rev,
                        'href', '/projects/' || p.id || '/packages/' || pk.id || '/revisions/' || r.id, 'at', r.ready_at,
                        'subject', pk.title || ' — revision #' || r.rev, 'package', pk.title, 'detail', null,
                        'team_case', team_case(pk.id)->>'case') end as w   -- 0126 (REQ-TEAM-06): the case Gate 1 will apply
          from package_revisions r join packages pk on pk.id = r.package_id
          cross join lateral (select unresolved_blocking_findings(r.id, r.content_sha256) as n) ub
         where r.project_id = p.id and r.status = 'ready' and is_current_approver(p.id, p_actor) and not revision_out_of_date(r.id)
           and not exists (select 1 from decisions d where d.revision_id = r.id and d.gate = 1)
        union all
        -- approver: reviews recorded on those revisions
        select jsonb_build_object('kind', 'review_recorded', 'label', 'Review recorded by ' || u.email || ' on ' || pk.title || ' — revision #' || r.rev
               || ' (blocking findings: ' || rv.blocking_count || ')',
               'href', '/projects/' || p.id || '/packages/' || pk.id || '/revisions/' || r.id, 'at', rv.created_at,
               'subject', pk.title || ' — revision #' || r.rev, 'package', pk.title, 'detail', 'by ' || u.email || ', blocking findings: ' || rv.blocking_count)
          from reviews rv join package_revisions r on r.id = rv.revision_id join packages pk on pk.id = r.package_id join users u on u.id = rv.reviewer_id
         where r.project_id = p.id and r.status = 'ready' and is_current_approver(p.id, p_actor) and not revision_out_of_date(r.id)
           and not exists (select 1 from decisions d where d.revision_id = r.id and d.gate = 1)
        union all
        -- approver: paused packages
        select jsonb_build_object('kind', 'paused', 'label', 'Paused: ' || pk.title, 'href', '/projects/' || p.id || '/packages/' || pk.id,
               'at', (select max(a.created_at) from authorizations a where a.package_id = pk.id), 'subject', pk.title, 'package', pk.title, 'detail', null)
          from packages pk
         where pk.project_id = p.id and is_current_approver(p.id, p_actor) and current_authorization(pk.id) = 'paused'
        union all
        -- reviewer: ready revisions the current approver contributed to, with no review yet (C-11)
        select jsonb_build_object('kind', 'review_needed', 'label', 'Review needed (approver contributed): ' || pk.title || ' — revision #' || r.rev,
               'href', '/projects/' || p.id || '/packages/' || pk.id || '/revisions/' || r.id, 'at', r.ready_at,
               'subject', pk.title || ' — revision #' || r.rev, 'package', pk.title, 'detail', 'the project approver contributed to it')
          from package_revisions r join packages pk on pk.id = r.package_id
         where r.project_id = p.id and r.status = 'ready' and not is_current_approver(p.id, p_actor) and not revision_out_of_date(r.id)   -- 0109
           and exists (select 1 from contributions c join approver_assignments aa on aa.user_id = c.human_id and aa.project_id = p.id and aa.effective_to is null
                        where c.revision_id = r.id)
           and not exists (select 1 from reviews rv where rv.revision_id = r.id)
        union all
        -- approver: latest submissions ready for a Gate 2 decision (current revision, no acceptance blocker, review present if required)
        select jsonb_build_object('kind', 'accept', 'label', 'Ready for your Gate 2 decision: ' || dl.title || ' — version ' || s.version,
               'href', '/projects/' || p.id || '/packages/' || s.package_id || '/deliveries/' || dl.id, 'at', s.created_at,
               'subject', dl.title || ' — version ' || s.version, 'package', pk.title, 'detail', null,
               'team_case', tc.c)   -- 0126 (REQ-TEAM-06): the case Gate 2 will apply
          from submissions s join deliveries dl on dl.id = s.delivery_id join packages pk on pk.id = s.package_id
          cross join lateral (select team_case(s.package_id)->>'case' as c) tc
         where s.project_id = p.id and is_current_approver(p.id, p_actor)
           and s.version = (select max(x.version) from submissions x where x.delivery_id = s.delivery_id)
           and not exists (select 1 from decisions d where d.submission_id = s.id and d.gate = 2)
           and jsonb_array_length(acceptance_blockers(s.id)) = 0
           -- 0126 (REQ-TEAM-03): one person, the independent review of the exact version in place of the own-work review (0109)
           and case when tc.c = 'one' then independent_review_ok('delivery', s.id, s.content_sha256) is not null
                    else (not approver_contributed_to(s.id) or own_review_present(s.id)) end
        union all
        -- reviewer: latest submissions the approver contributed to, with no review yet (C-11 at Gate 2)
        select jsonb_build_object('kind', 'delivery_review_needed', 'label', 'Delivery review needed (approver contributed): ' || dl.title || ' — version ' || s.version,
               'href', '/projects/' || p.id || '/packages/' || s.package_id || '/deliveries/' || dl.id, 'at', s.created_at,
               'subject', dl.title || ' — version ' || s.version, 'package', pk.title, 'detail', 'the project approver contributed to it')
          from submissions s join deliveries dl on dl.id = s.delivery_id join packages pk on pk.id = s.package_id
         where s.project_id = p.id and not is_current_approver(p.id, p_actor)
           and s.version = (select max(x.version) from submissions x where x.delivery_id = s.delivery_id)
           and not exists (select 1 from decisions d where d.submission_id = s.id and d.gate = 2)
           and approver_contributed_to(s.id)
           and not own_review_present(s.id)   -- 0109
        union all
        -- evidence reviewer: latest undecided submissions this actor may assess with a criterion not yet assessed (0084, AC-47)
        select jsonb_build_object('kind', 'assess', 'label', 'Awaiting your assessment (' || ua.n || ' of ' || cardinality(revision_criteria(s.revision_id))
               || ' criteria not assessed): ' || dl.title || ' — version ' || s.version,
               'href', '/projects/' || p.id || '/packages/' || s.package_id || '/deliveries/' || dl.id, 'at', s.created_at,
               'subject', dl.title || ' — version ' || s.version, 'package', pk.title,
               'detail', ua.n || ' of ' || cardinality(revision_criteria(s.revision_id)) || ' criteria not assessed')
          from submissions s join deliveries dl on dl.id = s.delivery_id join packages pk on pk.id = s.package_id
          cross join lateral (select count(*)::integer as n from unnest(revision_criteria(s.revision_id)) c
                               where not exists (select 1 from assessments a where a.submission_id = s.id and a.criterion_id = c)) ua
         -- 0125 (REQ-J01-05, REQ-TEAM-04): on a one-person package the approver records them; assessment_refusal applies the case
         where s.project_id = p.id and (is_current_evidence_reviewer(p.id, p_actor) or team_case(s.package_id)->>'case' = 'one')
           and s.version = (select max(x.version) from submissions x where x.delivery_id = s.delivery_id)
           and not exists (select 1 from decisions d where d.submission_id = s.id and d.gate = 2)
           and assessment_refusal(s.id, p_actor) is null and ua.n > 0
        union all
        -- evidence reviewer: runs the latest version of a delivery names while that version has no Gate 2 decision, with no proof by the
        -- evidence reviewer of that time, not created by this actor; the item opens that delivery page (0107, REQ-J05-08, AC-61)
        select jsonb_build_object('kind', 'proof', 'label', 'Run awaiting a proof: ' || rm.kind || ' run ' || left(rm.id::text, 8)
               || coalesce(' for ' || rm.output_commit, '') || ' — ' || nd.title || ' — version ' || nd.version,
               'href', '/projects/' || p.id || '/packages/' || nd.package_id || '/deliveries/' || nd.delivery_id, 'at', rm.created_at,
               'subject', nd.title || ' — version ' || nd.version, 'package', (select x.title from packages x where x.id = nd.package_id),
               'detail', rm.kind || ' run ' || left(rm.id::text, 8) || coalesce(' for ' || rm.output_commit, ''))
          from run_manifests rm
          cross join lateral (select s.id as submission_id, s.package_id, s.delivery_id, s.version, dl.title
                                from submission_runs sr join submissions s on s.id = sr.submission_id join deliveries dl on dl.id = s.delivery_id
                               where sr.run_manifest_id = rm.id
                                 and s.version = (select max(x.version) from submissions x where x.delivery_id = s.delivery_id)
                                 and not exists (select 1 from decisions d where d.submission_id = s.id and d.gate = 2)
                               order by s.created_at desc limit 1) nd
          cross join lateral (select team_case(nd.package_id)->>'case' as c) tc
         -- 0125 (REQ-J01-05, REQ-TEAM-04): full separation as written; one and two people, whoever the case lets prove, until the proof
         -- counted_proof counts exists
         where rm.project_id = p.id
           and ((tc.c = 'full' and is_current_evidence_reviewer(p.id, p_actor) and rm.created_by <> p_actor
                 and run_reviewer_proof(rm.id) is null)
             or (tc.c <> 'full' and team_actor_allowed(nd.submission_id, p_actor, 'prove', rm.id) is null and counted_proof(rm.id, nd.submission_id) is null))
        union all
        -- submitter: the latest assessment of each criterion on the latest undecided version of their deliveries (0084, AC-47)
        select jsonb_build_object('kind', 'assessment', 'label', 'Assessment on ' || dl.title || ' — version ' || s.version || ', ' || a.criterion_id || ': '
               || replace(a.verdict, '_', ' ') || ' — ' || left(a.rationale, 120),
               'href', '/projects/' || p.id || '/packages/' || s.package_id || '/deliveries/' || dl.id, 'at', a.created_at,
               'subject', dl.title || ' — version ' || s.version, 'package', pk.title,
               'detail', a.criterion_id || ': ' || replace(a.verdict, '_', ' ') || ' — ' || left(a.rationale, 120))
          from submissions s join deliveries dl on dl.id = s.delivery_id join packages pk on pk.id = s.package_id
          join lateral (select distinct on (x.criterion_id) x.* from assessments x where x.submission_id = s.id order by x.criterion_id, x.version desc) a on true
         where s.project_id = p.id and s.submitter_id = p_actor
           and s.version = (select max(x.version) from submissions x where x.delivery_id = s.delivery_id)
           and not exists (select 1 from decisions d where d.submission_id = s.id and d.gate = 2)
        union all
        -- submitter: findings on the latest undecided version of their deliveries, with their status (0084, AC-47)
        select jsonb_build_object('kind', 'finding', 'label', 'Finding F-' || f.seq || ' (' || replace(f.severity, '_', '-') || ', ' || finding_status(f.id) || ') on '
               || dl.title || ' — version ' || s.version || ': ' || left(f.text, 120),
               'href', '/projects/' || p.id || '/packages/' || s.package_id || '/deliveries/' || dl.id, 'at', f.created_at,
               'subject', dl.title || ' — version ' || s.version, 'package', pk.title,
               'detail', 'F-' || f.seq || ', ' || replace(f.severity, '_', '-') || ', ' || finding_status(f.id) || ': ' || left(f.text, 120))
          from submissions s join deliveries dl on dl.id = s.delivery_id join packages pk on pk.id = s.package_id join findings f on f.submission_id = s.id
         where s.project_id = p.id and s.submitter_id = p_actor
           and s.version = (select max(x.version) from submissions x where x.delivery_id = s.delivery_id)
           and not exists (select 1 from decisions d where d.submission_id = s.id and d.gate = 2)
        union all
        -- member: the current open question of each open conversation they started
        select jsonb_build_object('kind', 'question', 'label', 'Open question: ' || left(q.text, 120),
               'href', '/projects/' || p.id || '/discovery/' || cv.id, 'at', q.created_at,
               'subject', (select d.title from drafts d where d.id = cv.draft_id), 'package', null, 'detail', left(q.text, 120))
          from conversations cv
          join lateral (select * from questions q where q.conversation_id = cv.id and q.status = 'open' order by q.seq limit 1) q on true
         where cv.project_id = p.id and cv.status = 'open' and cv.created_by = p_actor
        union all
        -- member: conflict versions they authored that no later save of theirs on that draft has reconciled
        select jsonb_build_object('kind', 'conflict', 'label', 'Save conflict to reconcile: ' || d.title,
               'href', '/projects/' || p.id || '/drafts/' || d.id, 'at', dv.created_at, 'subject', d.title, 'package', null, 'detail', null)
          from draft_versions dv join drafts d on d.id = dv.draft_id
         where dv.project_id = p.id and dv.kind = 'conflict' and dv.created_by = p_actor
           and not exists (select 1 from draft_versions a where a.draft_id = dv.draft_id and a.kind = 'accepted'
                            and a.created_by = p_actor and a.created_at > dv.created_at)
        union all
        -- member: proposals not yet applied (theirs, or in conversations they started)
        select jsonb_build_object('kind', 'proposal', 'label', 'Proposal not applied (' || pr.status || ')',
               'href', '/projects/' || p.id || '/discovery/' || pr.conversation_id, 'at', pr.created_at,
               'subject', (select d.title from drafts d where d.id = cv.draft_id), 'package', null, 'detail', pr.status)
          from proposals pr join conversations cv on cv.id = pr.conversation_id
         where pr.project_id = p.id and pr.status in ('proposed', 'conflicted')
           and (pr.created_by = p_actor or cv.created_by = p_actor)
        union all
        -- member: readiness blockers on draft revisions they created or contributed to
        select jsonb_build_object('kind', 'blockers', 'label', 'Readiness blockers (' || jsonb_array_length(readiness_blockers(r.content, r.id)) || '): '
               || pk.title || ' — revision #' || r.rev,
               'href', '/projects/' || p.id || '/packages/' || pk.id || '/revisions/' || r.id, 'at', r.created_at,
               'subject', pk.title || ' — revision #' || r.rev, 'package', pk.title,
               'detail', jsonb_array_length(readiness_blockers(r.content, r.id)) || ' readiness blocker' || case when jsonb_array_length(readiness_blockers(r.content, r.id)) = 1 then '' else 's' end)
          from package_revisions r join packages pk on pk.id = r.package_id
         where r.project_id = p.id and r.status = 'draft' and not revision_out_of_date(r.id)   -- 0109
           and (r.created_by = p_actor or exists (select 1 from contributions c where c.revision_id = r.id and c.human_id = p_actor))
           and jsonb_array_length(readiness_blockers(r.content, r.id)) > 0
      ) items), '[]'::jsonb),
      -- member (REQ-J01-06, 0112): each package whose external work is allowed and whose current approved revision has no delivery yet,
      -- as work to hand off or deliver; a separate list, so the items above are as they were
      'in_progress', coalesce((select jsonb_agg(jsonb_build_object('kind', 'deliver', 'label', 'Approved, no delivery yet: ' || pk.title || ' — revision #' || r.rev,
               'href', '/projects/' || p.id || '/packages/' || pk.id,
               'at', (select max(d.decided_at) from decisions d where d.revision_id = r.id and d.gate = 1),
               'subject', pk.title || ' — revision #' || r.rev, 'package', pk.title, 'detail', null) order by pk.title)
          from packages pk join package_revisions r on r.id = pk.current_approved_revision
         where pk.project_id = p.id and current_authorization(pk.id) = 'active'
           and not exists (select 1 from submissions s where s.package_id = pk.id and s.revision_id = pk.current_approved_revision)), '[]'::jsonb),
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
    select coalesce(jsonb_agg(jsonb_build_object('kind', 'admission', 'label', 'Signed in, not yet admitted: ' || email, 'at', created_at,
                    'subject', email, 'package', null, 'detail', null)
                    order by created_at), '[]'::jsonb)
      into v_admission from users where admitted_at is null;
  else
    v_admission := '[]'::jsonb;
  end if;

  return jsonb_build_object('projects', v_projects, 'admission', v_admission);
end $function$;
GRANT EXECUTE ON FUNCTION public.resume_view(p_actor uuid) TO service_role;


create or replace function revision_view(p_revision uuid, p_actor uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_project uuid; v_package uuid; v_content jsonb;
begin
  select project_id, package_id, content into v_project, v_package, v_content from package_revisions where id = p_revision;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if not is_current_member(v_project, p_actor) then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  return jsonb_build_object(
    'revision', (select jsonb_build_object('id', id, 'package_id', package_id, 'project_id', project_id, 'rev', rev, 'status', status, 'predecessor_id', predecessor_id, 'content_sha256', content_sha256, 'ready_at', ready_at, 'created_at', created_at, 'created_by', created_by, 'out_of_date', revision_out_of_date(id)) from package_revisions where id = p_revision),
    'content', v_content,
    'is_approver', is_current_approver(v_project, p_actor),
    'is_god', is_current_god(p_actor),
    'actor_contributed', exists (select 1 from contributions where revision_id = p_revision and human_id = p_actor),
    'readiness_blockers', readiness_blockers(v_content, p_revision),
    'contributions', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'human_id', c.human_id, 'email', u.email, 'kind', c.kind, 'agent_label', c.agent_label)) from contributions c join users u on u.id = c.human_id where c.revision_id = p_revision), '[]'::jsonb),
    'reviews', coalesce((select jsonb_agg(jsonb_build_object('id', rv.id, 'reviewer_id', rv.reviewer_id, 'examined', rv.examined, 'findings', rv.findings, 'blocking_count', rv.blocking_count, 'subject_sha256', rv.subject_sha256, 'at', rv.created_at,
        -- 0083 (REQ-J03-06): the review's findings, each with its resolution and whether this viewer may resolve it
        'items', coalesce((select jsonb_agg(jsonb_build_object('seq', f.seq, 'severity', f.severity, 'text', f.body,
                   'can_resolve', is_current_approver(v_project, p_actor) or rv.reviewer_id = p_actor,
                   'resolution', (select jsonb_build_object('text', x.resolution, 'by', (select email from users where id = x.actor_id), 'at', x.created_at)
                                    from review_finding_resolutions x where x.review_id = rv.id and x.seq = f.seq)) order by f.seq)
                   from review_findings_of(rv.id) f), '[]'::jsonb)) order by rv.created_at) from reviews rv where rv.revision_id = p_revision), '[]'::jsonb),
    'decisions', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'gate', gate, 'verdict', verdict, 'actor_id', actor_id, 'decided_at', decided_at, 'subject_sha256', subject_sha256, 'override_id', override_id, 'override', decision_override(id), 'rationale', rationale,
                    'team_label', team_label_view(id))) from decisions where revision_id = p_revision), '[]'::jsonb),
    'overrides', overrides_for_subject('revision', p_revision),
    'override_rules', to_jsonb(override_rules()),
    'current_approved_revision', (select current_approved_revision from packages where id = v_package),
    -- 0122 (REQ-TEAM-05, AC-81): the package's case and this revision's independent reviews
    'team_case', team_case(v_package)->>'case',
    'independent_reviews', coalesce((select jsonb_agg(jsonb_build_object('id', ir.id, 'kind', ir.reviewer_kind, 'identity', ir.identity, 'examined', ir.examined,
                          'report_sha256', ir.report_sha256, 'subject_sha256', ir.subject_sha256, 'recorded_by', (select email from users where id = ir.recorded_by),
                          'recorded_at', ir.recorded_at) order by ir.recorded_at, ir.id)
                          from independent_reviews ir where ir.subject_kind = 'revision' and ir.subject_id = p_revision), '[]'::jsonb),
    'members', coalesce((select jsonb_agg(jsonb_build_object('user_id', m.user_id, 'email', u.email) order by u.email) from memberships m join users u on u.id = m.user_id where m.project_id = v_project and m.effective_to is null), '[]'::jsonb));
end $function$;
GRANT EXECUTE ON FUNCTION public.revision_view(p_revision uuid, p_actor uuid) TO service_role;


create or replace function delivery_view(p_delivery uuid, p_actor uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v record; v_case text;
begin
  select * into v from deliveries where id = p_delivery;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if not is_current_member(v.project_id, p_actor) then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  v_case := team_case(v.package_id)->>'case';   -- 0125: the proof shown and the proof control follow the package's case
  return jsonb_build_object(
    'delivery', jsonb_build_object('id', v.id, 'project_id', v.project_id, 'package_id', v.package_id, 'title', v.title, 'created_at', v.created_at),
    'package', (select jsonb_build_object('id', id, 'title', title, 'current_approved_revision', current_approved_revision) from packages where id = v.package_id),
    'is_approver', is_current_approver(v.project_id, p_actor),
    'can_add_version', delivery_owner(v.id, p_actor),   -- DEC-137
    'evidence_reviewer', current_evidence_reviewer(v.project_id),
    'is_evidence_reviewer', is_current_evidence_reviewer(v.project_id, p_actor),
    'is_god', is_current_god(p_actor),
    'team_case', team_case(v.package_id)->>'case',   -- 0122 (REQ-TEAM-05): the package's case
    'override_rules', to_jsonb(override_rules()),
    'submissions', coalesce((select jsonb_agg(jsonb_build_object(
        'id', s.id, 'version', s.version, 'revision_id', s.revision_id, 'revision_rev', r.rev, 'revision_sha256', s.revision_sha256,
        'is_current_revision', s.revision_id = (select current_approved_revision from packages where id = v.package_id),
        'output_ref', s.output_ref, 'output_sha256', s.output_sha256, 'tool_label', s.tool_label, 'note', s.note,
        'submitter', (select email from users where id = s.submitter_id), 'content_sha256', s.content_sha256, 'at', s.created_at,
        'criteria', to_jsonb(revision_criteria(s.revision_id)),
        'declarations', coalesce((select jsonb_agg(jsonb_build_object('email', u.email, 'role', dd.role, 'agent_label', dd.agent_label) order by dd.role, u.email)
                          from submission_declarations dd join users u on u.id = dd.human_id where dd.submission_id = s.id), '[]'::jsonb),
        'evidence', coalesce((select jsonb_agg(jsonb_build_object('id', ei.id, 'criterion_id', ei.criterion_id, 'result', ei.result, 'summary', ei.summary, 'check_ref', ei.check_ref,
                          'object_sha256', ei.object_sha256, 'performer', ei.performer, 'observed_at', ei.observed_at) order by ei.criterion_id)
                          from evidence_items ei where ei.submission_id = s.id), '[]'::jsonb),
        'assessments', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'criterion_id', a.criterion_id, 'version', a.version, 'verdict', a.verdict, 'rationale', a.rationale,
                          'assessor', (select email from users where id = a.assessor_id), 'at', a.created_at,
                          'versions', (select count(*) from assessments h where h.submission_id = s.id and h.criterion_id = a.criterion_id)) order by a.criterion_id)
                          from assessments a where a.submission_id = s.id
                           and a.version = (select max(m.version) from assessments m where m.submission_id = s.id and m.criterion_id = a.criterion_id)), '[]'::jsonb),
        'findings', coalesce((select jsonb_agg(jsonb_build_object('id', fi.id, 'code', 'F-' || fi.seq, 'severity', fi.severity, 'criterion_id', fi.criterion_id, 'text', fi.text,
                          'raised_by', (select email from users where id = fi.raised_by), 'at', fi.created_at, 'status', finding_status(fi.id),
                          'can_resolve', is_current_approver(fi.project_id, p_actor) or fi.raised_by = p_actor,
                          'history', coalesce((select jsonb_agg(jsonb_build_object('version', fr.version, 'status', fr.status, 'rationale', fr.rationale,
                                       'by', (select email from users where id = fr.actor_id), 'at', fr.created_at) order by fr.version)
                                       from finding_resolutions fr where fr.finding_id = fi.id), '[]'::jsonb)) order by fi.seq)
                          from findings fi where fi.submission_id = s.id), '[]'::jsonb),
        'approver_contributed', approver_contributed_to(s.id),
        'review_present', own_review_present(s.id),   -- 0109: the review Gate 2 counts (C-11)
        'reviews', coalesce((select jsonb_agg(jsonb_build_object('reviewer', (select email from users where id = sr.reviewer_id), 'examined', sr.examined, 'at', sr.created_at,
                          'subject_sha256', sr.subject_sha256) order by sr.created_at) from submission_reviews sr where sr.submission_id = s.id), '[]'::jsonb),
        'independent_reviews', coalesce((select jsonb_agg(jsonb_build_object('id', ir.id, 'kind', ir.reviewer_kind, 'identity', ir.identity, 'examined', ir.examined,
                          'report_sha256', ir.report_sha256, 'subject_sha256', ir.subject_sha256, 'recorded_by', (select email from users where id = ir.recorded_by),
                          'recorded_at', ir.recorded_at) order by ir.recorded_at, ir.id)
                          from independent_reviews ir where ir.subject_kind = 'delivery' and ir.subject_id = s.id), '[]'::jsonb),   -- 0122 (AC-81)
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
        -- 0107 (REQ-J05-08, AC-61): each run this version names, its proof by the evidence reviewer of that time, and whether this actor
        -- is offered the proof control (the current evidence reviewer, not the run's creator, while the run awaits a proof)
        'named_runs', coalesce((select jsonb_agg(jsonb_build_object('id', rm.id, 'kind', rm.kind, 'output_commit', rm.output_commit,
                          'recorded_by', (select email from users where id = rm.created_by),
                          'proof', (select jsonb_build_object('verdict', pf.verdict, 'assessor', (select email from users where id = pf.assessed_by), 'at', pf.created_at)
                                    from proofs pf where pf.id = rp.proof_id),
                          'can_prove', rp.proof_id is null and case when v_case = 'full' then rm.created_by <> p_actor and is_current_evidence_reviewer(v.project_id, p_actor)
                                                                     else team_actor_allowed(s.id, p_actor, 'prove', rm.id) is null end) order by rm.created_at, rm.id)
                          -- 0125 (REQ-TEAM-04): full separation, run_reviewer_proof (the creator's proof skipped); one and two people, counted_proof
                          from submission_runs sr join run_manifests rm on rm.id = sr.run_manifest_id
                          cross join lateral (select case when v_case = 'full' then run_reviewer_proof(rm.id) else counted_proof(rm.id, s.id) end as proof_id) rp
                          where sr.submission_id = s.id), '[]'::jsonb)) order by s.version desc)
      from submissions s join package_revisions r on r.id = s.revision_id cross join lateral (select counted_scope_runs(s.id) as counted) cr
        cross join lateral (select scope_blockers(s.id, null, cr.counted) as blockers) sb where s.delivery_id = v.id), '[]'::jsonb));
end $function$;
GRANT EXECUTE ON FUNCTION public.delivery_view(p_delivery uuid, p_actor uuid) TO service_role;


create or replace function package_view(p_package uuid, p_actor uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_project uuid;
begin
  select project_id into v_project from packages where id = p_package;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if not is_current_member(v_project, p_actor) then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  return jsonb_build_object(
    'package', (select jsonb_build_object('id', id, 'project_id', project_id, 'title', title, 'current_approved_revision', current_approved_revision) from packages where id = p_package),
    'is_approver', is_current_approver(v_project, p_actor),
    'is_god', is_current_god(p_actor),
    'authorization', current_authorization(p_package),
    'authorization_history', coalesce((select jsonb_agg(jsonb_build_object('state', state, 'reason', reason, 'by', created_by, 'at', created_at) order by seq desc) from authorizations where package_id = p_package), '[]'::jsonb),
    'revisions', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'rev', r.rev, 'status', r.status, 'predecessor_id', r.predecessor_id, 'content_sha256', r.content_sha256, 'created_at', r.created_at, 'created_by', r.created_by, 'out_of_date', revision_out_of_date(r.id),
                  'override_count', (select count(*) from overrides o where o.subject_kind = 'revision' and o.subject_id = r.id),
                  'decision_override', (select decision_override(d.id) from decisions d where d.revision_id = r.id and d.gate = 1),
                  'team_label', (select team_label_view(d.id) from decisions d where d.revision_id = r.id and d.gate = 1)) order by r.rev desc) from package_revisions r where r.package_id = p_package), '[]'::jsonb),
    'overrides', coalesce((select jsonb_agg(x order by x->>'at') from (
                  select x from package_revisions r, jsonb_array_elements(overrides_for_subject('revision', r.id)) x where r.package_id = p_package
                  union all
                  select x from submissions s2, jsonb_array_elements(overrides_for_subject('delivery', s2.id)) x where s2.package_id = p_package) o), '[]'::jsonb),
    'override_count', ((select count(*) from overrides o join package_revisions r on r.id = o.subject_id and o.subject_kind = 'revision' where r.package_id = p_package) + (select count(*) from overrides o join submissions s2 on s2.id = o.subject_id and o.subject_kind = 'delivery' where s2.package_id = p_package)),
    'progress', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'task_ref', task_ref, 'status', status, 'note', note, 'by', created_by, 'at', created_at, 'revision_id', revision_id) order by created_at desc) from progress_reports where package_id = p_package), '[]'::jsonb),
    'exports', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'kind', kind, 'manifest_sha256', manifest_sha256, 'at', created_at, 'by', created_by) order by created_at desc) from exports where project_id = v_project), '[]'::jsonb),
    -- 0126 (REQ-TEAM-06): the package's verdicts, each with its label, for the History tab
    'verdicts', coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'gate', d.gate, 'verdict', d.verdict, 'decided_at', d.decided_at,
                  'subject', case when d.gate = 1 then 'revision #' || r.rev else dl.title || ' — version ' || s.version end,
                  'team_label', team_label_view(d.id)) order by d.decided_at desc, d.id)
                  from decisions d join package_revisions r on r.id = d.revision_id
                  left join submissions s on s.id = d.submission_id left join deliveries dl on dl.id = s.delivery_id
                 where d.package_id = p_package), '[]'::jsonb),
    'lessons', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'text', text, 'status', status) order by created_at desc) from lessons where package_id = p_package), '[]'::jsonb));
end $function$;
GRANT EXECUTE ON FUNCTION public.package_view(p_package uuid, p_actor uuid) TO service_role;


create or replace function export_project_archive(p_project uuid, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
 SET "TimeZone" TO 'UTC'
AS $function$
declare v_resp jsonb; v_pname text; v_id uuid; v_manifest jsonb; v_records jsonb; v_att jsonb; v_missing jsonb; v_history jsonb;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'export_project_archive', p_actor); if v_resp is not null then return export_archive_response((v_resp ->> 'export_id')::uuid, p_actor); end if;
  select name into v_pname from projects where id = p_project;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if not is_current_member(p_project, p_actor) then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;   -- no existence probe (DEC-160)
  if not is_current_approver(p_project, p_actor) then raise exception 'ERR_FORBIDDEN: complete archive is exported only by the current approver (U-04)' using errcode = 'P0001'; end if;
  select coalesce(jsonb_agg(x), '[]'::jsonb) into v_records from (
    select jsonb_build_object('type', 'package_revision', 'id', id, 'version', content_sha256, 'path', 'records/package_revisions/' || id || '.json', 'sha256', content_sha256) x from package_revisions where project_id = p_project
    union all select jsonb_build_object('type', 'decision', 'id', id, 'version', subject_sha256, 'path', 'records/decisions/' || id || '.json', 'sha256', canonical_sha256(to_jsonb(d))) from decisions d where project_id = p_project
    union all select jsonb_build_object('type', 'review', 'id', id, 'version', subject_sha256, 'path', 'records/reviews/' || id || '.json', 'sha256', canonical_sha256(to_jsonb(rv))) from reviews rv where project_id = p_project
    union all select jsonb_build_object('type', 'independent_review', 'id', id, 'version', subject_sha256, 'path', 'records/independent_reviews/' || id || '.json', 'sha256', canonical_sha256(to_jsonb(ir))) from independent_reviews ir where project_id = p_project   -- 0126
    union all select jsonb_build_object('type', 'draft_version', 'id', id, 'version', coalesce(version::text, 'conflict'), 'path', 'records/draft_versions/' || id || '.json', 'sha256', content_sha256) from draft_versions where project_id = p_project
  ) s;
  select coalesce(jsonb_agg(jsonb_build_object('sha256', b.sha256, 'path', 'objects/' || b.sha256, 'size', o.size_bytes, 'present', false /* the archive carries no object bytes, so each live binding is listed as missing (0102) */)), '[]'::jsonb)
    into v_att from (select b.sha256 from object_bindings b where b.project_id = p_project and b.tombstoned_at is null
                     union select ir.report_sha256 from independent_reviews ir where ir.project_id = p_project) b   -- 0126: each independent review's report
    left join objects o on o.sha256 = b.sha256;
  select coalesce(jsonb_agg(a->>'sha256'), '[]'::jsonb) into v_missing from jsonb_array_elements(v_att) a where not (a->>'present')::boolean;
  select coalesce(jsonb_agg(jsonb_build_object('at', created_at, 'operation', operation, 'actor_id', actor_id, 'request_id', request_id) order by created_at), '[]'::jsonb)
    into v_history from request_log where request_id in (select request_id from draft_versions where project_id = p_project) or request_id in (select request_id from decisions where project_id = p_project);
  v_id := gen_random_uuid();
  v_manifest := jsonb_build_object(
    'team_size_verdicts', jsonb_build_object('one', (select count(*) from decisions where project_id = p_project and team_label->>'case' = 'one'), 'two', (select count(*) from decisions where project_id = p_project and team_label->>'case' = 'two')),   -- 0126 (REQ-TEAM-06, REQ-EXP-03)
    'schemaVersion', '1.0.0', 'kind', 'project-archive',
    'project', jsonb_build_object('id', p_project, 'name', v_pname),
    'export', jsonb_build_object('id', v_id, 'instance', 'cyberos-sdd', 'actor', p_actor, 'at', now(), 'scope', jsonb_build_object('project_id', p_project, 'complete', true)),
    'records', v_records, 'attachments', v_att, 'history', 'history.ndjson', 'trace', 'trace.json',
    'completeness', jsonb_build_object('complete', jsonb_array_length(v_missing) = 0, 'missing', v_missing, 'externalOnly', '[]'::jsonb),
    'extensions', '{}'::jsonb, 'note', 'External copies cannot be recalled. Imported assertions remain claims and grant no permissions (REQ-EXP-04).');
  insert into exports (id, project_id, kind, scope, manifest, manifest_sha256, request_id, created_by)
    values (v_id, p_project, 'project-archive', v_manifest->'export'->'scope', v_manifest, canonical_sha256(v_manifest), p_request_id, p_actor);
  perform log_and_return(p_request_id, 'export_project_archive', p_actor, jsonb_build_object('status', 'exported', 'export_id', v_id, 'manifest_sha256', canonical_sha256(v_manifest)));
  return export_archive_response(v_id, p_actor);                                    -- built from the export row, as a retry is (F-033)
end $function$;
GRANT EXECUTE ON FUNCTION public.export_project_archive(p_project uuid, p_actor uuid, p_request_id uuid) TO service_role;


create or replace function export_task_bundle(p_revision uuid, p_task_ids jsonb, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_project uuid; v_pname text; v_status text; v_sha text; v_content jsonb; v_package uuid; v_id uuid; v_manifest jsonb; v_att jsonb; v_missing jsonb; v_tasks jsonb;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'export_task_bundle', p_actor); if v_resp is not null then return export_bundle_response((v_resp ->> 'export_id')::uuid, p_actor); end if;
  select r.project_id, p.name, r.status, r.content_sha256, r.content, r.package_id into v_project, v_pname, v_status, v_sha, v_content, v_package
    from package_revisions r join projects p on p.id = r.project_id where r.id = p_revision;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if not is_current_member(v_project, p_actor) then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if v_status <> 'approved' then raise exception 'ERR_UNPROCESSABLE: only an approved revision is exported as a task bundle' using errcode = 'P0001'; end if;
  select coalesce(jsonb_agg(t), '[]'::jsonb) into v_tasks from jsonb_array_elements(coalesce(v_content->'tasks', '[]'::jsonb)) t
    where p_task_ids is null or jsonb_array_length(p_task_ids) = 0 or p_task_ids ? (t->>'id');
  v_att := revision_attachments(p_revision);
  select coalesce(jsonb_agg(a->>'sha256'), '[]'::jsonb) into v_missing from jsonb_array_elements(v_att) a where not (a->>'present')::boolean;
  v_id := gen_random_uuid();
  v_manifest := jsonb_build_object(
    'team_size_verdicts', jsonb_build_object('one', (select count(*) from decisions where package_id = v_package and team_label->>'case' = 'one'), 'two', (select count(*) from decisions where package_id = v_package and team_label->>'case' = 'two')),   -- 0126 (REQ-TEAM-06, REQ-EXP-03)
    'schemaVersion', '1.0.0', 'kind', 'task-bundle',
    'project', jsonb_build_object('id', v_project, 'name', v_pname),
    'export', jsonb_build_object('id', v_id, 'instance', 'cyberos-sdd', 'actor', p_actor, 'at', now(), 'scope', jsonb_build_object('revision_id', p_revision, 'task_ids', coalesce(p_task_ids, '[]'::jsonb))),
    'records', jsonb_build_array(
      jsonb_build_object('type', 'package_revision', 'id', p_revision, 'version', v_sha, 'path', 'records/package_revision.json', 'sha256', v_sha),
      jsonb_build_object('type', 'tasks', 'id', p_revision, 'version', v_sha, 'path', 'records/tasks.json', 'sha256', canonical_sha256(v_tasks)),
      jsonb_build_object('type', 'authorization', 'id', v_package, 'version', current_authorization(v_package), 'path', 'records/authorization.json', 'sha256', canonical_sha256(to_jsonb(current_authorization(v_package))))),
    'attachments', v_att, 'history', 'history.ndjson', 'trace', 'trace.json',
    'completeness', jsonb_build_object('complete', jsonb_array_length(v_missing) = 0, 'missing', v_missing, 'externalOnly', '[]'::jsonb),
    'extensions', '{}'::jsonb);
  insert into exports (id, project_id, kind, scope, manifest, manifest_sha256, request_id, created_by)
    values (v_id, v_project, 'task-bundle', v_manifest->'export'->'scope', v_manifest, canonical_sha256(v_manifest), p_request_id, p_actor);
  perform log_and_return(p_request_id, 'export_task_bundle', p_actor, jsonb_build_object('status', 'exported', 'export_id', v_id, 'manifest_sha256', canonical_sha256(v_manifest)));
  return export_bundle_response(v_id, p_actor);                                     -- built from the export row, as a retry is (F-033)
end $function$;
GRANT EXECUTE ON FUNCTION public.export_task_bundle(p_revision uuid, p_task_ids jsonb, p_actor uuid, p_request_id uuid) TO service_role;


create or replace function keep_archive_files()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
 SET "TimeZone" TO 'UTC'
AS $function$
declare v_files jsonb := '{}'::jsonb; r jsonb; v_id uuid; v_body jsonb;
begin
  for r in select x from jsonb_array_elements(coalesce(new.manifest -> 'records', '[]'::jsonb)) x loop
    v_id := (r ->> 'id')::uuid;
    v_body := case r ->> 'type'
      when 'package_revision' then (select content from package_revisions where id = v_id and project_id = new.project_id)
      when 'decision' then (select to_jsonb(d) from decisions d where d.id = v_id and d.project_id = new.project_id)
      when 'review' then (select to_jsonb(rv) from reviews rv where rv.id = v_id and rv.project_id = new.project_id)
      when 'independent_review' then (select to_jsonb(ir) from independent_reviews ir where ir.id = v_id and ir.project_id = new.project_id)   -- 0126
      when 'draft_version' then (select content from draft_versions where id = v_id and project_id = new.project_id) end;
    if v_body is not null then v_files := v_files || jsonb_build_object(r ->> 'path', v_body); end if;
  end loop;
  insert into export_files (export_id, files) values (new.id, v_files);
  return null;
end $function$;
GRANT EXECUTE ON FUNCTION public.keep_archive_files() TO service_role;


create or replace function import_project_archive(p_project uuid, p_archive jsonb, p_identity_map jsonb, p_origin text, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
 SET "TimeZone" TO 'UTC'
AS $function$
declare
  -- lower case only, as every export writes ids: an upper-case spelling of a listed id is refused, not taken as a new record (review medium 2)
  c_uuid constant text := '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
  c_sha  constant text := '^[0-9a-f]{64}$';
  v_resp jsonb; m jsonb; v_files jsonb; v_hist jsonb; v_objs jsonb; v_map jsonb := coalesce(p_identity_map, '{}'::jsonb);
  v_origin text := nullif(btrim(coalesce(p_origin, '')), ''); v_export uuid; v_msha text; ex exports; v_prov text;
  v_missing jsonb; r jsonb; k text; v jsonb; v_body jsonb; v_here text; v_status text; v_actor text; v_seq integer := 0;
  v_claims jsonb := '[]'::jsonb; v_paths text[] := '{}'; v_atts text[] := '{}'; v_rids uuid[] := '{}'; v_rid uuid; v_at timestamptz;
  v_log record; v_prior record; v_import uuid := gen_random_uuid(); v_complete boolean;
  v_actors jsonb := '{}'::jsonb;   -- archive actor id -> mapped user id (json null when unmapped)
  n_rec jsonb := jsonb_build_object('held', 0, 'differs', 0, 'claim', 0, 'claimed_before', 0, 'missing', 0);
  n_ev  jsonb := jsonb_build_object('present', 0, 'claimed_before', 0, 'claim', 0);
  n_att jsonb := jsonb_build_object('held', 0, 'bytes_verified', 0, 'missing', 0);
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'import_project_archive', p_actor); if v_resp is not null then return v_resp; end if;
  if not is_org_admin(p_actor) then
    raise exception 'ERR_FORBIDDEN: only S runs a recovery import' using errcode = 'P0001';
  end if;
  perform 1 from projects where id = p_project;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;

  -- the archive: a project archive, manifest v1, of this project
  if p_archive is null or jsonb_typeof(p_archive) <> 'object' or jsonb_typeof(p_archive -> 'manifest') is distinct from 'object' then
    raise exception 'ERR_UNPROCESSABLE: the archive has no manifest' using errcode = 'P0001';
  end if;
  m := p_archive -> 'manifest';
  v_files := coalesce(p_archive -> 'files', '{}'::jsonb); v_hist := coalesce(p_archive -> 'history', '[]'::jsonb); v_objs := coalesce(p_archive -> 'objects', '{}'::jsonb);
  if jsonb_typeof(v_files) <> 'object' or jsonb_typeof(v_hist) <> 'array' or jsonb_typeof(v_objs) <> 'object' or jsonb_typeof(v_map) <> 'object' then
    raise exception 'ERR_UNPROCESSABLE: files and objects are objects by path, history is a list, the identity map is an object' using errcode = 'P0001';
  end if;
  if m ->> 'kind' is distinct from 'project-archive' then
    raise exception 'ERR_UNPROCESSABLE: only a project archive is recovered here (not a general importer); this is a %', coalesce(m ->> 'kind', 'file of no kind') using errcode = 'P0001';
  end if;
  if m ->> 'schemaVersion' is distinct from '1.0.0' then
    raise exception 'ERR_UNPROCESSABLE: manifest schema version % is not supported here (1.0.0)', coalesce(m ->> 'schemaVersion', '(none)') using errcode = 'P0001';
  end if;
  if jsonb_typeof(coalesce(m -> 'extensions', '{}'::jsonb)) <> 'object' then
    raise exception 'ERR_UNPROCESSABLE: manifest extensions are an object' using errcode = 'P0001';
  end if;
  for k, v in select key, value from jsonb_each(coalesce(m -> 'extensions', '{}'::jsonb)) loop
    if jsonb_typeof(v) = 'object' and v -> 'required' = 'true'::jsonb then
      raise exception 'ERR_UNPROCESSABLE: required extension % is unknown to this installation; the archive can be read but not imported', k using errcode = 'P0001';
    end if;
  end loop;
  if coalesce(m #>> '{project,id}', '') !~ c_uuid or coalesce(m #>> '{export,id}', '') !~ c_uuid then
    raise exception 'ERR_UNPROCESSABLE: the manifest names its project and its export by id' using errcode = 'P0001';
  end if;
  if (m #>> '{project,id}')::uuid <> p_project then
    raise exception 'ERR_UNPROCESSABLE: the archive is of another project (%); a recovery import restores an archive into its own project only', m #>> '{project,id}' using errcode = 'P0001';
  end if;
  v_export := (m #>> '{export,id}')::uuid; v_msha := canonical_sha256(m);

  -- duplicates: one import per archive and project (serialized per project)
  perform pg_advisory_xact_lock(hashtextextended('recovery-import:' || p_project, 0));
  if exists (select 1 from recovery_imports where project_id = p_project and (export_id = v_export or manifest_sha256 = v_msha)) then
    raise exception 'ERR_CONFLICT: this archive (export %) was already imported into this project', v_export using errcode = 'P0001';
  end if;

  -- provenance: the export recorded here with this manifest, or an origin S states
  select * into ex from exports where id = v_export;
  if found then
    if ex.kind <> 'project-archive' or ex.project_id <> p_project or ex.manifest_sha256 <> v_msha then
      raise exception 'ERR_UNPROCESSABLE: the manifest differs from the export recorded here under its id %; it is not that export', v_export using errcode = 'P0001';
    end if;
    v_prov := 'recorded-export';
  elsif v_origin is null then
    raise exception 'ERR_UNPROCESSABLE: no trusted provenance: export % is not recorded in this installation; state where the archive came from', v_export using errcode = 'P0001';
  else
    v_prov := 'operator-confirmed';
  end if;
  if v_origin is not null and (length(v_origin) > 500 or v_origin ~ '[\r\n]') then
    raise exception 'ERR_UNPROCESSABLE: the origin is one line of at most 500 characters' using errcode = 'P0001';
  end if;

  -- completeness report
  v_missing := m #> '{completeness,missing}';
  if jsonb_typeof(v_missing) is distinct from 'array' or jsonb_typeof(m #> '{completeness,complete}') is distinct from 'boolean'
     or exists (select 1 from jsonb_array_elements(v_missing) x where jsonb_typeof(x) <> 'string') then
    raise exception 'ERR_UNPROCESSABLE: the manifest has no completeness report (complete, missing)' using errcode = 'P0001';
  end if;
  v_complete := jsonb_array_length(v_missing) = 0;
  if (m #>> '{completeness,complete}')::boolean <> v_complete then
    raise exception 'ERR_UNPROCESSABLE: the completeness flag contradicts the list of missing objects' using errcode = 'P0001';
  end if;

  -- identity map: archive actor id -> an admitted user here
  for k, v in select key, value from jsonb_each(v_map) loop
    if jsonb_typeof(v) <> 'string' or v #>> '{}' !~ c_uuid or not is_admitted((v #>> '{}')::uuid) then
      raise exception 'ERR_UNPROCESSABLE: identity map: % is not an admitted user here', coalesce(v #>> '{}', 'null') using errcode = 'P0001';
    end if;
  end loop;

  -- records: each file against its manifest digest, or declared missing
  if jsonb_typeof(m -> 'records') is distinct from 'array' then
    raise exception 'ERR_UNPROCESSABLE: the manifest lists no records' using errcode = 'P0001';
  end if;
  for r in select x from jsonb_array_elements(m -> 'records') x loop
    if jsonb_typeof(r) <> 'object' or coalesce(r ->> 'type', '') not in ('package_revision', 'decision', 'review', 'draft_version', 'independent_review')
       or coalesce(r ->> 'id', '') !~ c_uuid or coalesce(r ->> 'sha256', '') !~ c_sha
       or r ->> 'path' is distinct from 'records/' || (r ->> 'type') || 's/' || (r ->> 'id') || '.json' then
      raise exception 'ERR_UNPROCESSABLE: a manifest record is not a package revision, decision, review, independent review or draft version with id, path and digest: %', left(r::text, 200) using errcode = 'P0001';
    end if;
    if (r ->> 'path') = any(v_paths) then
      raise exception 'ERR_CONFLICT: record % is listed twice', r ->> 'path' using errcode = 'P0001';
    end if;
    v_paths := v_paths || (r ->> 'path'); v_seq := v_seq + 1; v_body := null; v_actor := null;
    if v_files ? (r ->> 'path') then
      v_body := v_files -> (r ->> 'path');
      -- a record file is a JSON object: a scalar or an array is a named refusal, never an internal error (PR #363 review 6446637307 low 3)
      if jsonb_typeof(v_body) <> 'object' then
        raise exception 'ERR_UNPROCESSABLE: record file % is not a JSON object', r ->> 'path' using errcode = 'P0001';
      end if;
      if canonical_sha256(v_body) <> r ->> 'sha256' then
        raise exception 'ERR_UNPROCESSABLE: record file % does not match its manifest digest', r ->> 'path' using errcode = 'P0001';
      end if;
      v_here := case r ->> 'type'
        when 'package_revision' then (select content_sha256 from package_revisions where id = (r ->> 'id')::uuid and project_id = p_project)
        -- a decision or review row is compared on the fields the archived file carries: a column added after the export does not make it differ
        when 'decision' then (select canonical_sha256((select jsonb_object_agg(key, value) from jsonb_each(to_jsonb(d)) where v_body ? key))
                                from decisions d where d.id = (r ->> 'id')::uuid and d.project_id = p_project
                                 and not exists (select 1 from jsonb_object_keys(v_body) f where not to_jsonb(d) ? f))
        when 'review' then (select canonical_sha256((select jsonb_object_agg(key, value) from jsonb_each(to_jsonb(rv)) where v_body ? key))
                              from reviews rv where rv.id = (r ->> 'id')::uuid and rv.project_id = p_project
                               and not exists (select 1 from jsonb_object_keys(v_body) f where not to_jsonb(rv) ? f))
        -- 0126 (REQ-TEAM-06): an independent review is compared as a review is
        when 'independent_review' then (select canonical_sha256((select jsonb_object_agg(key, value) from jsonb_each(to_jsonb(ir)) where v_body ? key))
                              from independent_reviews ir where ir.id = (r ->> 'id')::uuid and ir.project_id = p_project
                               and not exists (select 1 from jsonb_object_keys(v_body) f where not to_jsonb(ir) ? f))
        when 'draft_version' then (select content_sha256 from draft_versions where id = (r ->> 'id')::uuid and project_id = p_project) end;
      if v_here = r ->> 'sha256' then v_status := 'held';
      elsif v_here is not null then v_status := 'differs';
      else
        select c.sha256 into v_prior from recovery_claims c
         where c.project_id = p_project and c.kind = 'record' and c.record_type = r ->> 'type' and c.record_id = r ->> 'id' and c.body is not null limit 1;
        if not found then v_status := 'claim';
        elsif v_prior.sha256 = r ->> 'sha256' then v_status := 'claimed-before';
        else raise exception 'ERR_CONFLICT: record % was imported before with other content', r ->> 'path' using errcode = 'P0001';
        end if;
      end if;
      v_actor := case r ->> 'type' when 'decision' then v_body ->> 'actor_id' when 'review' then v_body ->> 'reviewer_id' when 'independent_review' then v_body ->> 'recorded_by' end;
    elsif v_missing ? (r ->> 'id') or v_missing ? (r ->> 'path') then
      v_status := 'missing';
    else
      raise exception 'ERR_UNPROCESSABLE: record % is missing and not declared missing', r ->> 'path' using errcode = 'P0001';
    end if;
    n_rec := jsonb_set(n_rec, array[replace(v_status, '-', '_')], to_jsonb((n_rec ->> replace(v_status, '-', '_'))::int + 1));
    v_claims := v_claims || jsonb_build_object('seq', v_seq, 'kind', 'record', 'record_type', r ->> 'type', 'record_id', r ->> 'id', 'path', r ->> 'path',
                                               'sha256', r ->> 'sha256', 'body', v_body, 'claimed_actor', v_actor, 'status', v_status);
  end loop;
  for k in select jsonb_object_keys(v_files) loop
    if not (k = any(v_paths)) and k is distinct from m ->> 'trace' then
      raise exception 'ERR_UNPROCESSABLE: file % is not listed in the manifest', k using errcode = 'P0001';
    end if;
  end loop;

  -- attachments: held here by hash, or carried with matching bytes, or declared missing
  if jsonb_typeof(coalesce(m -> 'attachments', '[]'::jsonb)) <> 'array' then
    raise exception 'ERR_UNPROCESSABLE: manifest attachments are a list' using errcode = 'P0001';
  end if;
  for r in select x from jsonb_array_elements(coalesce(m -> 'attachments', '[]'::jsonb)) x loop
    if jsonb_typeof(r) <> 'object' or coalesce(r ->> 'sha256', '') !~ c_sha or r ->> 'path' is distinct from 'objects/' || (r ->> 'sha256')
       or jsonb_typeof(r -> 'present') is distinct from 'boolean' or (r ->> 'sha256') = any(v_atts) then
      raise exception 'ERR_UNPROCESSABLE: a manifest attachment is not an object digest with its path and presence, listed once: %', left(r::text, 200) using errcode = 'P0001';
    end if;
    v_atts := v_atts || (r ->> 'sha256'); v_seq := v_seq + 1;
    if (r ->> 'present')::boolean then
      if v_objs ? (r ->> 'path') and v_objs ->> (r ->> 'path') is distinct from r ->> 'sha256' then
        raise exception 'ERR_UNPROCESSABLE: attachment % does not match the digest of its bytes in the archive', r ->> 'sha256' using errcode = 'P0001';
      end if;
      if exists (select 1 from objects where sha256 = r ->> 'sha256') then v_status := 'held';
      elsif v_objs ? (r ->> 'path') then v_status := 'bytes-verified';
      else raise exception 'ERR_UNPROCESSABLE: attachment % is marked present but its bytes are missing and not declared missing', r ->> 'sha256' using errcode = 'P0001';
      end if;
    elsif v_missing ? (r ->> 'sha256') then v_status := 'missing';
    else raise exception 'ERR_UNPROCESSABLE: attachment % is marked absent but not declared missing', r ->> 'sha256' using errcode = 'P0001';
    end if;
    n_att := jsonb_set(n_att, array[replace(v_status, '-', '_')], to_jsonb((n_att ->> replace(v_status, '-', '_'))::int + 1));
    v_claims := v_claims || jsonb_build_object('seq', v_seq, 'kind', 'attachment', 'path', r ->> 'path', 'sha256', r ->> 'sha256', 'status', v_status);
  end loop;
  for k in select x from jsonb_array_elements_text(v_missing) x loop
    if not (k = any(v_atts) or k = any(v_paths) or exists (select 1 from jsonb_array_elements(m -> 'records') x where x ->> 'id' = k)) then
      raise exception 'ERR_UNPROCESSABLE: the completeness report lists % as missing, which the manifest does not list', k using errcode = 'P0001';
    end if;
  end loop;

  -- history: each event once, agreeing with this installation's log and with earlier imports
  for r in select x from jsonb_array_elements(v_hist) x loop
    if jsonb_typeof(r) <> 'object' or coalesce(r ->> 'request_id', '') !~ c_uuid or coalesce(btrim(r ->> 'operation'), '') = ''
       or length(r ->> 'operation') > 100 or (r ->> 'actor_id' is not null and r ->> 'actor_id' !~ c_uuid)
       or coalesce(r ->> 'at', '') !~ '^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(\.\d+)?([+-]\d{2}(:?\d{2})?|Z)$' then
      raise exception 'ERR_UNPROCESSABLE: a history event is not {at, operation, actor_id, request_id}: %', left(r::text, 200) using errcode = 'P0001';
    end if;
    v_rid := (r ->> 'request_id')::uuid;
    -- a time the pattern admits but the calendar does not (2026-02-30, 25:00) is a named refusal, not an internal error
    -- (PR #363 review 6446387074 low 6)
    begin v_at := (r ->> 'at')::timestamptz;
    exception when data_exception then   -- 22008 out of range, 22009 an offset such as +99:00, 22007 a format the pattern let through
      raise exception 'ERR_UNPROCESSABLE: a history event''s time is not a real time: %', left(r ->> 'at', 40) using errcode = 'P0001';
    end;
    if v_rid = any(v_rids) then
      raise exception 'ERR_CONFLICT: event % is listed twice in the history (duplicate event)', v_rid using errcode = 'P0001';
    end if;
    v_rids := v_rids || v_rid; v_seq := v_seq + 1;
    select operation, actor_id into v_log from request_log where request_id = v_rid;
    if found then
      if v_log.operation is distinct from r ->> 'operation' or v_log.actor_id::text is distinct from r ->> 'actor_id' then
        raise exception 'ERR_CONFLICT: event % contradicts this installation''s log', v_rid using errcode = 'P0001';
      end if;
      v_status := 'present';
    else
      select operation, claimed_actor into v_prior from recovery_claims where project_id = p_project and kind = 'event' and request_id = v_rid limit 1;
      if not found then v_status := 'claim';
      elsif v_prior.operation = r ->> 'operation' and v_prior.claimed_actor is not distinct from r ->> 'actor_id' then v_status := 'claimed-before';
      else raise exception 'ERR_CONFLICT: event % was imported before as another operation or actor', v_rid using errcode = 'P0001';
      end if;
    end if;
    n_ev := jsonb_set(n_ev, array[replace(v_status, '-', '_')], to_jsonb((n_ev ->> replace(v_status, '-', '_'))::int + 1));
    v_claims := v_claims || jsonb_build_object('seq', v_seq, 'kind', 'event', 'operation', r ->> 'operation', 'request_id', v_rid, 'claimed_at', v_at,
                                               'claimed_actor', r ->> 'actor_id', 'status', v_status);
  end loop;

  -- identity mapping: the identity map, else the same id when the export is recorded here and the id is an admitted user.
  -- The map names only actors of this archive; an actor this installation knows maps to itself or not at all, and any other maps to
  -- a different admitted user who is not also an actor of the archive, so no claim is relabelled onto someone else (review medium 1).
  for v_actor in select distinct a from (
      select x ->> 'claimed_actor' a from jsonb_array_elements(v_claims) x union all select m #>> '{export,actor}') s where a is not null loop
    v_actors := v_actors || jsonb_build_object(v_actor, 'null'::jsonb);
  end loop;
  for k, v in select key, value from jsonb_each(v_map) loop
    if not v_actors ? k then
      raise exception 'ERR_UNPROCESSABLE: identity map: % is not an actor of this archive', left(k, 100) using errcode = 'P0001';
    end if;
    if v #>> '{}' = k then continue; end if;   -- confirming an id as itself relabels nobody
    if exists (select 1 from users where id::text = k) then
      raise exception 'ERR_UNPROCESSABLE: identity map: % is a user of this installation and keeps its own id', k using errcode = 'P0001';
    end if;
    if v_actors ? (v #>> '{}') then
      raise exception 'ERR_UNPROCESSABLE: identity map: % is itself an actor of this archive; two actors cannot become one user', v #>> '{}' using errcode = 'P0001';
    end if;
  end loop;
  if (select count(distinct value) from jsonb_each(v_map)) <> (select count(*) from jsonb_each(v_map)) then
    raise exception 'ERR_UNPROCESSABLE: identity map: two archive actors map to the same user' using errcode = 'P0001';
  end if;
  for v_actor in select key from jsonb_each(v_actors) loop
    v_actors := v_actors || jsonb_build_object(v_actor, case
      when v_map ? v_actor then v_map -> v_actor
      when v_prov = 'recorded-export' and v_actor ~ c_uuid and is_admitted(v_actor::uuid) then to_jsonb(v_actor)
      else 'null'::jsonb end);
  end loop;

  v_resp := jsonb_build_object('status', 'imported', 'import_id', v_import, 'project_id', p_project, 'export_id', v_export, 'manifest_sha256', v_msha,
    'provenance', v_prov, 'complete', v_complete, 'records', n_rec, 'events', n_ev, 'attachments', n_att,
    'actors', jsonb_build_object(
      'mapped', coalesce((select jsonb_agg(key order by key) from jsonb_each(v_actors) where value <> 'null'::jsonb), '[]'::jsonb),
      'unmapped', coalesce((select jsonb_agg(key order by key) from jsonb_each(v_actors) where value = 'null'::jsonb), '[]'::jsonb)),
    'note', 'Imported assertions are claims: they grant no permission, role, approval or verdict here (REQ-EXP-04).');
  insert into recovery_imports (id, project_id, export_id, manifest, manifest_sha256, provenance, origin, identity_map, summary, complete, imported_by, request_id)
    values (v_import, p_project, v_export, m, v_msha, v_prov, v_origin, v_actors, v_resp, v_complete, p_actor, p_request_id);
  insert into recovery_claims (import_id, project_id, seq, kind, record_type, record_id, path, sha256, body, operation, request_id, claimed_at, claimed_actor, mapped_user_id, status)
    select v_import, p_project, (x ->> 'seq')::int, x ->> 'kind', x ->> 'record_type', x ->> 'record_id', x ->> 'path', x ->> 'sha256',
           case when jsonb_typeof(x -> 'body') = 'null' then null else x -> 'body' end, x ->> 'operation', (x ->> 'request_id')::uuid,
           (x ->> 'claimed_at')::timestamptz, x ->> 'claimed_actor', (v_actors ->> (x ->> 'claimed_actor'))::uuid, x ->> 'status'
      from jsonb_array_elements(v_claims) x;
  return log_and_return(p_request_id, 'import_project_archive', p_actor, v_resp);
end $function$;
GRANT EXECUTE ON FUNCTION public.import_project_archive(p_project uuid, p_archive jsonb, p_identity_map jsonb, p_origin text, p_actor uuid, p_request_id uuid) TO service_role;


create or replace function trace_revision(p_revision uuid, p_actor uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_project uuid; v_content jsonb; v_sha text; v_status text; v_package uuid; v_tasks jsonb; v_task_ids jsonb;
begin
  select project_id, content, content_sha256, status, package_id into v_project, v_content, v_sha, v_status, v_package from package_revisions where id = p_revision;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if not is_current_member(v_project, p_actor) then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  v_tasks := case when jsonb_typeof(v_content->'tasks') = 'array' then v_content->'tasks' else '[]'::jsonb end;
  v_task_ids := coalesce((select jsonb_agg(t->>'id') from jsonb_array_elements(v_tasks) t where t->>'id' is not null), '[]'::jsonb);
  return jsonb_build_object(
    'team_size_verdicts', jsonb_build_object('one', (select count(*) from decisions where revision_id = p_revision and team_label->>'case' = 'one'), 'two', (select count(*) from decisions where revision_id = p_revision and team_label->>'case' = 'two')),   -- 0126 (REQ-TEAM-06): the verdicts this trace carries
    'revision', jsonb_build_object('id', p_revision, 'status', v_status, 'content_sha256', v_sha),
    'policy_version', v_content->>'policy_version',
    'adr_refs', coalesce(v_content->'adr_refs', '[]'::jsonb),
    'criteria', coalesce((select jsonb_agg(jsonb_build_object('id', c->>'id', 'check', c->>'check', 'covered', coalesce(c->>'check', '') <> '')) from jsonb_array_elements(coalesce(v_content->'criteria', '[]'::jsonb)) c), '[]'::jsonb),
    'tasks', coalesce(v_content->'tasks', '[]'::jsonb),
    'contributions', coalesce((select jsonb_agg(jsonb_build_object('human_id', human_id, 'kind', kind, 'agent_label', agent_label)) from contributions where revision_id = p_revision), '[]'::jsonb),
    'reviews', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'reviewer_id', reviewer_id, 'blocking_count', blocking_count, 'subject_sha256', subject_sha256)) from reviews where revision_id = p_revision), '[]'::jsonb),
    'decisions', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'gate', gate, 'verdict', verdict, 'actor_id', actor_id, 'decided_at', decided_at, 'subject_sha256', subject_sha256, 'team_label', team_label)) from decisions where revision_id = p_revision), '[]'::jsonb),
    'independent_reviews', coalesce((select jsonb_agg(jsonb_build_object('id', ir.id, 'subject_kind', ir.subject_kind, 'subject_id', ir.subject_id, 'subject_sha256', ir.subject_sha256, 'reviewer_kind', ir.reviewer_kind, 'identity', ir.identity, 'examined', ir.examined, 'report', jsonb_build_object('sha256', ir.report_sha256, 'path', 'objects/' || ir.report_sha256, 'present', false), 'recorded_by', ir.recorded_by, 'recorded_at', ir.recorded_at) order by ir.recorded_at, ir.id)
      from independent_reviews ir where ir.subject_kind = 'revision' and ir.subject_id = p_revision), '[]'::jsonb),   -- 0126
    'progress', coalesce((select jsonb_agg(jsonb_build_object('task_ref', task_ref, 'status', status, 'by', created_by, 'at', created_at) order by created_at) from progress_reports where revision_id = p_revision), '[]'::jsonb),
    'authorization', current_authorization(v_package),
    'deliveries', coalesce((select jsonb_agg(jsonb_build_object('id', dl.id, 'title', dl.title, 'created_at', dl.created_at,
        'submissions', (select jsonb_agg(trace_submission(s.id, v_sha, v_tasks, v_task_ids) order by s.version desc)
                          from submissions s where s.delivery_id = dl.id and s.revision_id = p_revision)) order by dl.created_at, dl.id)
      from deliveries dl where exists (select 1 from submissions s where s.delivery_id = dl.id and s.revision_id = p_revision)), '[]'::jsonb));
end $function$;
GRANT EXECUTE ON FUNCTION public.trace_revision(p_revision uuid, p_actor uuid) TO service_role;


create or replace function trace_submission(p_submission uuid, p_revision_sha256 text, p_tasks jsonb, p_task_ids jsonb)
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
    'in_scope', not exists (select 1 from jsonb_array_elements(v_runs) r where (r->>'counted')::boolean and jsonb_array_length(r->'out_of_scope_tasks') > 0),
    'decision', case when v_dec.id is null then null else jsonb_build_object('id', v_dec.id, 'gate', v_dec.gate, 'verdict', v_dec.verdict,
                  'actor_id', v_dec.actor_id, 'decided_at', v_dec.decided_at, 'subject_sha256', v_dec.subject_sha256, 'override_id', v_dec.override_id,
                  'generated_scope', v_dec.generated_scope, 'team_label', v_dec.team_label) end,
    'independent_reviews', coalesce((select jsonb_agg(jsonb_build_object('id', ir.id, 'subject_kind', ir.subject_kind, 'subject_id', ir.subject_id, 'subject_sha256', ir.subject_sha256, 'reviewer_kind', ir.reviewer_kind, 'identity', ir.identity, 'examined', ir.examined, 'report', jsonb_build_object('sha256', ir.report_sha256, 'path', 'objects/' || ir.report_sha256, 'present', false), 'recorded_by', ir.recorded_by, 'recorded_at', ir.recorded_at) order by ir.recorded_at, ir.id)
      from independent_reviews ir where ir.subject_kind = 'delivery' and ir.subject_id = s.id), '[]'::jsonb),   -- 0126
    'accepted', v_dec.id is not null and v_dec.verdict = 'accept',   -- 0109: the predicate accepted_submissions uses
    'acceptance_blockers', acceptance_blockers(s.id));
end $function$;
GRANT EXECUTE ON FUNCTION public.trace_submission(p_submission uuid, p_revision_sha256 text, p_tasks jsonb, p_task_ids jsonb) TO service_role;

