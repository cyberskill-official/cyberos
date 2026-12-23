-- CyberOS SDD - schema v0, part 218: the revision page names a past reviewer and a past decider by address, also after they
-- left the project (db-gates-2 #2; audit-2026-11-10-state-machines.md "Project membership"). The number is provisional: the merge
-- gives it the next free number. Security-sensitive (a read path): review it at high effort.
--
-- revision_view  as before. Each element of reviews carries reviewer_email, and each element of decisions carries actor_email.
--                Both are read from users, as the function already reads the author of a resolution. Before, the page found
--                the person in members. members lists current members only, so a reviewer or an approver who left showed as an
--                id. members stays current-only, because the accountable-human selector needs exactly that. Readers of the
--                view see these addresses only where they already saw the person's id. The project's readers already see the
--                addresses of the authors of contributions and resolutions.
--                The view also carries unresolved_blocking_findings. It is the count that the [C-10] guard of gate1_approve
--                reads, from the same function unresolved_blocking_findings(revision, content digest). So the page shows
--                "blocked" from the one source in the database, and does not derive it from the review items (DEC-248).
-- Privileges: as before. The signature does not change.

CREATE OR REPLACE FUNCTION public.revision_view(p_revision uuid, p_actor uuid, p_channel text DEFAULT 'session'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_owner uuid; v_project uuid; v_package uuid; v_content jsonb;
begin
  select project_id, package_id, content into v_project, v_package, v_content from package_revisions where id = p_revision;
  if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  -- S, when the reader is a current GOD holder and S is the approver: the holder records S's verdict here (D-083; 0185)
  v_owner := approver_owner_for(v_project, p_actor, p_channel);
  if not is_current_member(v_project, p_actor) and v_owner is null then if not god_set_aside_record('C-06-membership', 'package_revisions', p_revision) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;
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
    'unresolved_blocking_findings', unresolved_blocking_findings(p_revision, (select content_sha256 from package_revisions where id = p_revision)),
    'contributions', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'human_id', c.human_id, 'email', u.email, 'kind', c.kind, 'agent_label', c.agent_label)) from contributions c join users u on u.id = c.human_id where c.revision_id = p_revision), '[]'::jsonb),
    'reviews', coalesce((select jsonb_agg(jsonb_build_object('id', rv.id, 'reviewer_id', rv.reviewer_id, 'reviewer_email', (select email from users where id = rv.reviewer_id), 'examined', rv.examined, 'findings', rv.findings, 'blocking_count', rv.blocking_count, 'subject_sha256', rv.subject_sha256, 'at', rv.created_at,
        -- 0083 (REQ-J03-06): the review's findings, each with its resolution and whether this viewer may resolve it
        'items', coalesce((select jsonb_agg(jsonb_build_object('seq', f.seq, 'severity', f.severity, 'text', f.body,
                   'can_resolve', is_current_approver(v_project, p_actor) or rv.reviewer_id = p_actor,
                   'resolution', (select jsonb_build_object('text', x.resolution, 'by', (select email from users where id = x.actor_id), 'at', x.created_at)
                                    from review_finding_resolutions x where x.review_id = rv.id and x.seq = f.seq)) order by f.seq)
                   from review_findings_of(rv.id) f), '[]'::jsonb)) order by rv.created_at) from reviews rv where rv.revision_id = p_revision), '[]'::jsonb),
    'decisions', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'gate', gate, 'verdict', verdict, 'actor_id', actor_id, 'actor_email', (select u.email from users u where u.id = decisions.actor_id), 'decided_at', decided_at, 'subject_sha256', subject_sha256, 'override_id', override_id, 'override', decision_override(id), 'rationale', rationale,
                    'team_label', team_label_view(id))) from decisions where revision_id = p_revision), '[]'::jsonb),
    'overrides', overrides_for_subject('revision', p_revision),
    'override_rules', to_jsonb(override_rules()),
    'current_approved_revision', (select current_approved_revision from packages where id = v_package),
    -- 0123 (REQ-TEAM-05, AC-81): the package's case and this revision's independent reviews
    'team_case', team_case(v_package)->>'case',
    'independent_reviews', coalesce((select jsonb_agg(jsonb_build_object('id', ir.id, 'kind', ir.reviewer_kind, 'identity', ir.identity, 'examined', ir.examined,
                          'report_sha256', ir.report_sha256, 'subject_sha256', ir.subject_sha256, 'recorded_by', (select email from users where id = ir.recorded_by),
                          'recorded_at', ir.recorded_at) order by ir.recorded_at, ir.id)
                          from independent_reviews ir where ir.subject_kind = 'revision' and ir.subject_id = p_revision), '[]'::jsonb),
    'members', coalesce((select jsonb_agg(jsonb_build_object('user_id', m.user_id, 'email', u.email) order by u.email) from memberships m join users u on u.id = m.user_id where m.project_id = v_project and m.effective_to is null), '[]'::jsonb));
end $function$;

revoke execute on function revision_view(uuid, uuid, text) from public, anon, authenticated;
grant execute on function revision_view(uuid, uuid, text) to service_role;
