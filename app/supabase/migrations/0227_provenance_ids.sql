-- CyberOS SDD - schema v0, part 227: the views give the ids of the loaded records that the pages show (pr427-provenance-rest;
-- review 1b M-5). The number is provisional: the merge gives it the next free number.
--
-- The bootstrap loader writes provenance for review_finding_resolutions, submission_declarations and submission_reviews. The
-- pages show a provenance line for a record by its id. These views did not give the ids, so the pages showed no line for them.
-- revision_view  as migration 0218, but each resolution of a review finding has its id. can_resolve reads
--                finding_resolver_refusals (in this file): a person who is not a current member does not resolve.
--                raiser_can_resolve (new) is true when the raiser of the finding may resolve it now. It reads the same
--                function with the raiser as the actor. For each different raiser, the function runs two times: one time for the
--                reader (can_resolve) and one time for the raiser (raiser_can_resolve).
-- delivery_view  as its last definition, but each declaration and each review of a version has its id. can_resolve as in
--                revision_view, one call for each different raiser.
-- finding_resolver_refusals, resolve_review_finding, resolve_finding (blocking-count-reader; DEC-248 clause 2): one function
--                gives the refusals of a resolution. Both operations raise from it, and both views read it. Before, a view
--                offered the control to a former member who raised the finding, and the operation refused that person.
-- open_blocking_findings, unresolved_blocking_findings (blocking-count-reader; DEC-248 clause 2): one function gives the open
--                blocking findings of a revision's text. unresolved_blocking_findings counts its rows: gate1_approve,
--                bootstrap_load, resume_view and revision_view read the same count as before. revision_view gives
--                blocks_gate1 for each item from this function. Before, the screen decided with its own copy of the rule
--                and called a blocking finding on an older text "open (blocks plan approval, Gate 1)".
-- Nothing else changes. Privileges: as before; finding_resolver_refusals and open_blocking_findings are for the owner only.
-- The signatures do not change.

-- finding_resolver_refusals(p_project, p_raiser, p_actor) returns text[]: the refusals that resolve_review_finding and
-- resolve_finding give the actor for a finding, in their order. The first is C-06-membership: the actor is not a current member.
-- The second is sdd:not_resolver: the actor is neither the current approver nor the person who raised the finding.
-- An empty list: the actor resolves it.
-- Both operations and both views (can_resolve) read this one function (blocking-count-reader; DEC-248 clause 2).
create or replace function finding_resolver_refusals(p_project uuid, p_raiser uuid, p_actor uuid)
returns text[] language sql stable security definer set search_path = public as $$
  select array_remove(array[
    case when not coalesce(is_current_member(p_project, p_actor), false) then 'C-06-membership' end,
    case when not (coalesce(is_current_approver(p_project, p_actor), false) or coalesce(p_raiser = p_actor, false)) then 'sdd:not_resolver' end], null)
$$;
revoke execute on function finding_resolver_refusals(uuid, uuid, uuid) from public, anon, authenticated, service_role;

-- open_blocking_findings(p_revision, p_sha) returns (review_id, seq): the findings that stop Gate 1 for that text. A finding is in
-- the list when its review is of the text p_sha, its severity is blocking, and it has no resolution.
create or replace function open_blocking_findings(p_revision uuid, p_sha text)
returns table(review_id uuid, seq integer) language sql stable security definer set search_path = public as $$
  select rv.id, f.seq from reviews rv cross join lateral review_findings_of(rv.id) f
   where rv.revision_id = p_revision and rv.subject_sha256 = p_sha and f.severity = 'blocking'
     and not exists (select 1 from review_finding_resolutions x where x.review_id = rv.id and x.seq = f.seq)
$$;
revoke execute on function open_blocking_findings(uuid, text) from public, anon, authenticated, service_role;

-- unresolved_blocking_findings: as its last definition (the same signature, result and grant), but it counts the rows of
-- open_blocking_findings.
CREATE OR REPLACE FUNCTION public.unresolved_blocking_findings(p_revision uuid, p_sha text)
 RETURNS integer
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select count(*)::integer from open_blocking_findings(p_revision, p_sha);
$function$;

CREATE OR REPLACE FUNCTION public.resolve_review_finding(p_review uuid, p_seq integer, p_resolution text, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; rv reviews; v_package uuid; v_id uuid; v_why text[];
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'resolve_review_finding', p_actor); if v_resp is not null then return v_resp; end if;
  select * into rv from reviews where id = p_review;
  if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  if not is_current_member(rv.project_id, p_actor) then if not god_set_aside('C-06-membership', 'reviews', p_review) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;   -- before any lock or disclosure
  select package_id into v_package from package_revisions where id = rv.revision_id;
  perform 1 from projects where id = rv.project_id for no key update;             -- orders the authority checks with appointment and removal (F-089)
  perform 1 from packages where id = v_package for share;                         -- ordered with a Gate 1 deciding this package
  v_why := finding_resolver_refusals(rv.project_id, rv.reviewer_id, p_actor);   -- the rule that revision_view's can_resolve reads (DEC-248 clause 2)
  if 'C-06-membership' = any(v_why) then if not god_set_aside('C-06-membership', 'reviews', p_review) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;   -- under the lock (review4)
  if not exists (select 1 from review_findings_of(p_review) f where f.seq = p_seq) then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  -- REQ-ACC-07: a finding is resolved by the approver or by the member who raised it (the reviewer)
  if 'sdd:not_resolver' = any(v_why) then
    if not god_set_aside('sdd:not_resolver', 'reviews', p_review) then raise exception 'ERR_FORBIDDEN: [sdd:not_resolver] This is refused because only the approver or the member who raised a finding resolves it. Ask one of them. Detail: only the approver or the member who raised finding % resolves it (REQ-ACC-07)', p_seq using errcode = 'P0001'; end if;
  end if;
  if nullif(btrim(coalesce(p_resolution, '')), '') is null then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: a resolution states what resolved the finding' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtextextended('review-finding:' || p_review || ':' || p_seq, 0));
  if exists (select 1 from review_finding_resolutions where review_id = p_review and seq = p_seq) then
    if not god_set_aside('sdd:finding_state', 'reviews', p_review) then raise exception 'ERR_UNPROCESSABLE: [sdd:finding_state] This is refused because the finding is already in that state, and a resolution is never changed. Reload the finding. Detail: finding % is already resolved; a resolution is never changed', p_seq using errcode = 'P0001'; end if;
  end if;
  insert into review_finding_resolutions (review_id, seq, project_id, resolution, actor_id, request_id)
    values (p_review, p_seq, rv.project_id, btrim(p_resolution), p_actor, p_request_id) returning id into v_id;
  return log_and_return(p_request_id, 'resolve_review_finding', p_actor, jsonb_build_object('status', 'resolved', 'resolution_id', v_id, 'review_id', p_review,
    'seq', p_seq, 'revision_id', rv.revision_id, 'package_id', v_package));
end $function$;

CREATE OR REPLACE FUNCTION public.resolve_finding(p_finding uuid, p_status text, p_rationale text, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; f findings; v_current text; v_version integer; v_id uuid; v_package uuid; v_why text[];
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'resolve_finding', p_actor); if v_resp is not null then return v_resp; end if;
  select * into f from findings where id = p_finding;
  if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  v_why := finding_resolver_refusals(f.project_id, f.raised_by, p_actor);   -- the rule that delivery_view's can_resolve reads (DEC-248 clause 2)
  if 'C-06-membership' = any(v_why) then if not god_set_aside('C-06-membership', 'findings', p_finding) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;
  -- REQ-ACC-07: a finding is resolved (or reopened) by the approver or by the member who raised it
  if 'sdd:not_resolver' = any(v_why) then
    if not god_set_aside('sdd:not_resolver', 'findings', p_finding) then raise exception 'ERR_FORBIDDEN: [sdd:not_resolver] This is refused because only the approver or the member who raised a finding resolves it. Ask one of them. Detail: only the approver or the member who raised F-% resolves it (REQ-ACC-07)', f.seq using errcode = 'P0001'; end if;
  end if;
  if coalesce(p_status, '') not in ('resolved', 'reopened') then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: status must be resolved or reopened' using errcode = 'P0001'; end if;
  if nullif(btrim(coalesce(p_rationale, '')), '') is null then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: a resolution states its rationale' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtextextended('resolution:' || p_finding, 0));
  v_current := finding_status(p_finding);
  if (p_status = 'resolved' and v_current = 'resolved') or (p_status = 'reopened' and v_current = 'open') then
    if not god_set_aside('sdd:finding_state', 'findings', p_finding) then raise exception 'ERR_UNPROCESSABLE: [sdd:finding_state] This is refused because the finding is already in that state, and a resolution is never changed. Reload the finding. Detail: finding F-% is already %', f.seq, v_current using errcode = 'P0001'; end if;
  end if;
  select coalesce(max(version), 0) + 1 into v_version from finding_resolutions where finding_id = p_finding;
  insert into finding_resolutions (finding_id, project_id, version, status, rationale, actor_id, request_id)
    values (p_finding, f.project_id, v_version, p_status, btrim(p_rationale), p_actor, p_request_id) returning id into v_id;
  select package_id into v_package from submissions where id = f.submission_id;
  return log_and_return(p_request_id, 'resolve_finding', p_actor, jsonb_build_object('status', p_status, 'resolution_id', v_id, 'finding_id', p_finding,
    'code', 'F-' || f.seq, 'package_id', v_package, 'version', v_version));
end $function$;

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
    'independent_reviews', coalesce((select jsonb_agg(jsonb_build_object('id', ir.id, 'kind', ir.reviewer_kind, 'identity', ir.identity, 'examined', ir.examined,
                          'report_sha256', ir.report_sha256, 'subject_sha256', ir.subject_sha256, 'recorded_by', (select email from users where id = ir.recorded_by),
                          'recorded_at', ir.recorded_at) order by ir.recorded_at, ir.id)
                          from independent_reviews ir where ir.subject_kind = 'revision' and ir.subject_id = p_revision), '[]'::jsonb),
    'members', coalesce((select jsonb_agg(jsonb_build_object('user_id', m.user_id, 'email', u.email) order by u.email) from memberships m join users u on u.id = m.user_id where m.project_id = v_project and m.effective_to is null), '[]'::jsonb));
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
                          'recorded_at', ir.recorded_at) order by ir.recorded_at, ir.id)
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
