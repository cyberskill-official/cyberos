-- CyberOS SDD — schema v0, part 112: the home view's items as separate values (T-UX01-04; spec v0.12 REQ-J01-06, AC-66; plan
-- section 16 "Work queue" and section 6 row 66; DEC-281 (2)).
--
-- resume_view  replaced, read-only as before (same signature, STABLE SECURITY DEFINER, same grant, no table, policy or write
--              function touched). Every item keeps kind, label, href and at, and also carries its subject (the package, draft or
--              delivery with its revision or version), its package title and a detail, as separate values, so the home screen
--              composes its one sentence per item in app/src/ui/steps.ts and no sentence is written here. Each project adds
--              in_progress: to a current member, each package whose external work is allowed (current_authorization active) and
--              whose current approved revision has no delivery yet (no submission against it), kind deliver, linking to the
--              package. It is derived only from records every current member may already read, and like the rest of the view it
--              grants nothing, decides nothing and changes no state. The waiting items and their order are unchanged.

create or replace function public.resume_view(p_actor uuid)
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
                        'subject', pk.title || ' — revision #' || r.rev, 'package', pk.title, 'detail', null) end as w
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
               'subject', dl.title || ' — version ' || s.version, 'package', pk.title, 'detail', null)
          from submissions s join deliveries dl on dl.id = s.delivery_id join packages pk on pk.id = s.package_id
         where s.project_id = p.id and is_current_approver(p.id, p_actor)
           and s.version = (select max(x.version) from submissions x where x.delivery_id = s.delivery_id)
           and not exists (select 1 from decisions d where d.submission_id = s.id and d.gate = 2)
           and jsonb_array_length(acceptance_blockers(s.id)) = 0
           and (not approver_contributed_to(s.id) or own_review_present(s.id))   -- 0109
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
         where s.project_id = p.id and is_current_evidence_reviewer(p.id, p_actor)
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
          cross join lateral (select s.package_id, s.delivery_id, s.version, dl.title
                                from submission_runs sr join submissions s on s.id = sr.submission_id join deliveries dl on dl.id = s.delivery_id
                               where sr.run_manifest_id = rm.id
                                 and s.version = (select max(x.version) from submissions x where x.delivery_id = s.delivery_id)
                                 and not exists (select 1 from decisions d where d.submission_id = s.id and d.gate = 2)
                               order by s.created_at desc limit 1) nd
         where rm.project_id = p.id and is_current_evidence_reviewer(p.id, p_actor) and rm.created_by <> p_actor
           and run_reviewer_proof(rm.id) is null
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

