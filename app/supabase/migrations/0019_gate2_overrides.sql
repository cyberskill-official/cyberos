-- CyberOS SDD — schema v0, part 19: GOD override at Gate 2 (T-GOD-02b; spec v0.3 REQ-J05-04, §6 "Gate 2 accept … or a GOD override recorded
-- on this subject for the specific condition", §13 badge; AC-10 Gate 2 part, AC-16, AC-18, AC-34; constitution C-11, C-12, C-32; Gate 1 DEC-061).
-- An override's 'delivery' subject is one exact delivered version (a submission) at its record digest. Gate 2 accepts a cited override of
-- C-11 in place of the own-contribution review, or of C-12 in place of evidence sufficiency (unassessed / not-satisfied criteria, open
-- blocking findings, missing or failing evidence). It never stands in for actor identity, the submission digest, a superseded revision
-- (C-14 ordering, AC-14), a newer version (AC-17) or missing attribution (C-09). The verdict names the override; views show it (AC-34).

-- record_override (0013): 'delivery' subjects are now digest-checked submissions.
create or replace function record_override(p_project uuid, p_rule text, p_subject_kind text, p_subject_id uuid, p_subject_sha256 text, p_rationale text, p_actor uuid, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; v_id uuid; v_sha text; v_proj uuid;
begin
  v_resp := replay(p_request_id); if v_resp is not null then return v_resp; end if;
  if not is_current_god(p_actor) then raise exception 'ERR_FORBIDDEN: not a current GOD holder' using errcode = 'P0001'; end if;
  if not is_current_member(p_project, p_actor) then raise exception 'ERR_FORBIDDEN: membership required even for GOD (C-07)' using errcode = 'P0001'; end if;
  if not (p_rule = any (override_rules())) then
    raise exception 'ERR_UNPROCESSABLE: rule % is not an overridable process rule (C-32); integrity rules can never be overridden', p_rule using errcode = 'P0001';
  end if;
  if coalesce(btrim(p_rationale), '') = '' then raise exception 'ERR_UNPROCESSABLE: rationale is required' using errcode = 'P0001'; end if;
  if p_subject_kind = 'revision' then
    select content_sha256, project_id into v_sha, v_proj from package_revisions where id = p_subject_id;
    if not found or v_proj <> p_project then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
    if v_sha <> p_subject_sha256 then raise exception 'ERR_STALE: subject digest does not match' using errcode = 'P0001'; end if;
  elsif p_subject_kind = 'delivery' then                                          -- one exact delivered version (a submission)
    select content_sha256, project_id into v_sha, v_proj from submissions where id = p_subject_id;
    if not found or v_proj <> p_project then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
    if v_sha <> p_subject_sha256 then raise exception 'ERR_STALE: subject digest does not match' using errcode = 'P0001'; end if;
  else
    raise exception 'ERR_UNPROCESSABLE: subject_kind must be revision or delivery' using errcode = 'P0001';
  end if;
  insert into overrides (project_id, rule_id, subject_kind, subject_id, subject_sha256, actor_id, rationale, request_id)
    values (p_project, p_rule, p_subject_kind, p_subject_id, p_subject_sha256, p_actor, btrim(p_rationale), p_request_id) returning id into v_id;
  return log_and_return(p_request_id, 'record_override', p_actor,
    jsonb_build_object('status', 'recorded', 'override_id', v_id, 'rule_id', p_rule, 'subject_kind', p_subject_kind, 'subject_id', p_subject_id, 'subject_sha256', p_subject_sha256, 'actor_id', p_actor));
end $$;

-- The 4-argument shape is replaced by one with an optional override (as 0014 did for gate1_approve).
drop function if exists gate2_accept(uuid, text, uuid, uuid);
create or replace function gate2_accept(p_submission uuid, p_submission_sha256 text, p_actor uuid, p_request_id uuid, p_override uuid default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; s submissions; v_current uuid; v_latest integer; v_existing record; v_block jsonb; v_dec uuid; v_rule text;
begin
  v_resp := replay(p_request_id); if v_resp is not null then return v_resp; end if;
  select * into s from submissions where id = p_submission;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  perform 1 from packages where id = s.package_id for update;                    -- serializes with Gate 1 supersession and other Gate 2 calls
  select current_approved_revision into v_current from packages where id = s.package_id;

  select * into v_existing from decisions where submission_id = p_submission and gate = 2;
  if found then                                                                    -- the decision stands; a retry returns it (409 at the API)
    return log_and_return(p_request_id, 'gate2_accept', p_actor, jsonb_build_object('status', 'already_decided', 'decision_id', v_existing.id,
      'verdict', v_existing.verdict, 'actor_id', v_existing.actor_id, 'decided_at', v_existing.decided_at, 'package_id', s.package_id, 'override_id', v_existing.override_id));
  end if;
  if not is_current_approver(s.project_id, p_actor) then raise exception 'ERR_FORBIDDEN: not the current designated approver' using errcode = 'P0001'; end if;
  if p_submission_sha256 is distinct from s.content_sha256 then raise exception 'ERR_STALE: submission digest does not match' using errcode = 'P0001'; end if;
  if v_current is distinct from s.revision_id then
    raise exception 'ERR_STALE: the package''s approved revision has changed; this submission implements a superseded revision (AC-14)' using errcode = 'P0001';
  end if;
  select max(version) into v_latest from submissions where delivery_id = s.delivery_id;
  if v_latest <> s.version then
    raise exception 'ERR_STALE: version % of this delivery exists; only the latest version can be accepted (AC-17)', v_latest using errcode = 'P0001';
  end if;
  -- Never overridable (REQ-J05-04, C-32): actor, digest, superseded scope (C-14 ordering), latest version (AC-17), attribution (C-09).
  if not exists (select 1 from submission_declarations d where d.submission_id = p_submission and d.role = 'contributor') then
    raise exception 'ERR_UNPROCESSABLE: no accountable contributor declared (U-06, C-09); attribution is never overridden' using errcode = 'P0001';
  end if;
  -- The cited override, if any, must sit on this exact delivered version and name a rule Gate 2 checks (C-11 review, C-12 evidence).
  if p_override is not null then v_rule := gate_override_rule(p_override, 'delivery', p_submission, s.content_sha256, array['C-11', 'C-12']); end if;
  if v_rule is distinct from 'C-11' and approver_contributed_to(p_submission)
     and not exists (select 1 from submission_reviews r where r.submission_id = p_submission and r.subject_sha256 = s.content_sha256 and r.reviewer_id <> p_actor) then
    raise exception 'ERR_UNPROCESSABLE: review required — the approver contributed to this delivery (C-11, U-06 A)' using errcode = 'P0001';
  end if;
  v_block := acceptance_blockers(p_submission);
  if jsonb_array_length(v_block) > 0 and v_rule is distinct from 'C-12' then
    raise exception 'ERR_UNPROCESSABLE: not acceptable: %', (select string_agg(x, '; ') from jsonb_array_elements_text(v_block) x) using errcode = 'P0001';
  end if;

  insert into decisions (project_id, package_id, revision_id, submission_id, gate, verdict, subject_sha256, actor_id, request_id, override_id)
    values (s.project_id, s.package_id, s.revision_id, p_submission, 2, 'accept', s.content_sha256, p_actor, p_request_id, p_override) returning id into v_dec;
  return log_and_return(p_request_id, 'gate2_accept', p_actor, jsonb_build_object('status', 'accepted', 'decision_id', v_dec, 'submission_id', p_submission,
    'package_id', s.package_id, 'subject_sha256', s.content_sha256, 'override_id', p_override, 'override_rule', v_rule,
    'overridden_blockers', case when v_rule = 'C-12' then v_block else '[]'::jsonb end));
end $$;

-- delivery_view (0018) gains the decision's override, the overrides on each version, their count and the caller's GOD status.
create or replace function delivery_view(p_delivery uuid, p_actor uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v record;
begin
  select * into v from deliveries where id = p_delivery;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if not is_current_member(v.project_id, p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;
  return jsonb_build_object(
    'delivery', jsonb_build_object('id', v.id, 'project_id', v.project_id, 'package_id', v.package_id, 'title', v.title, 'created_at', v.created_at),
    'package', (select jsonb_build_object('id', id, 'title', title, 'current_approved_revision', current_approved_revision) from packages where id = v.package_id),
    'is_approver', is_current_approver(v.project_id, p_actor),
    'is_god', is_current_god(p_actor),
    'override_rules', to_jsonb(override_rules()),
    'submissions', coalesce((select jsonb_agg(jsonb_build_object(
        'id', s.id, 'version', s.version, 'revision_id', s.revision_id, 'revision_rev', r.rev, 'revision_sha256', s.revision_sha256,
        'is_current_revision', s.revision_id = (select current_approved_revision from packages where id = v.package_id),
        'output_ref', s.output_ref, 'output_sha256', s.output_sha256, 'tool_label', s.tool_label, 'note', s.note,
        'submitter', (select email from users where id = s.submitter_id), 'content_sha256', s.content_sha256, 'at', s.created_at,
        'criteria', to_jsonb(revision_criteria(s.revision_id)),
        'declarations', coalesce((select jsonb_agg(jsonb_build_object('email', u.email, 'role', dd.role, 'agent_label', dd.agent_label) order by dd.role, u.email)
                          from submission_declarations dd join users u on u.id = dd.human_id where dd.submission_id = s.id), '[]'::jsonb),
        'evidence', coalesce((select jsonb_agg(jsonb_build_object('criterion_id', ei.criterion_id, 'result', ei.result, 'summary', ei.summary, 'check_ref', ei.check_ref,
                          'object_sha256', ei.object_sha256, 'performer', ei.performer, 'observed_at', ei.observed_at) order by ei.criterion_id)
                          from evidence_items ei where ei.submission_id = s.id), '[]'::jsonb),
        'assessments', coalesce((select jsonb_agg(jsonb_build_object('criterion_id', a.criterion_id, 'version', a.version, 'verdict', a.verdict, 'rationale', a.rationale,
                          'assessor', (select email from users where id = a.assessor_id), 'at', a.created_at,
                          'versions', (select count(*) from assessments h where h.submission_id = s.id and h.criterion_id = a.criterion_id)) order by a.criterion_id)
                          from assessments a where a.submission_id = s.id
                           and a.version = (select max(m.version) from assessments m where m.submission_id = s.id and m.criterion_id = a.criterion_id)), '[]'::jsonb),
        'findings', coalesce((select jsonb_agg(jsonb_build_object('id', fi.id, 'code', 'F-' || fi.seq, 'severity', fi.severity, 'criterion_id', fi.criterion_id, 'text', fi.text,
                          'raised_by', (select email from users where id = fi.raised_by), 'at', fi.created_at, 'status', finding_status(fi.id),
                          'history', coalesce((select jsonb_agg(jsonb_build_object('version', fr.version, 'status', fr.status, 'rationale', fr.rationale,
                                       'by', (select email from users where id = fr.actor_id), 'at', fr.created_at) order by fr.version)
                                       from finding_resolutions fr where fr.finding_id = fi.id), '[]'::jsonb)) order by fi.seq)
                          from findings fi where fi.submission_id = s.id), '[]'::jsonb),
        'approver_contributed', approver_contributed_to(s.id),
        'reviews', coalesce((select jsonb_agg(jsonb_build_object('reviewer', (select email from users where id = sr.reviewer_id), 'examined', sr.examined, 'at', sr.created_at,
                          'subject_sha256', sr.subject_sha256) order by sr.created_at) from submission_reviews sr where sr.submission_id = s.id), '[]'::jsonb),
        'decision', (select jsonb_build_object('id', d.id, 'verdict', d.verdict, 'actor', (select email from users where id = d.actor_id), 'decided_at', d.decided_at,
                          'subject_sha256', d.subject_sha256, 'override', decision_override(d.id)) from decisions d where d.submission_id = s.id and d.gate = 2),
        'overrides', overrides_for_subject('delivery', s.id),
        'override_count', (select count(*) from overrides o where o.subject_kind = 'delivery' and o.subject_id = s.id),
        'is_latest', s.version = (select max(x.version) from submissions x where x.delivery_id = s.delivery_id),
        'blockers', submission_blockers(s.id),
        'acceptance_blockers', acceptance_blockers(s.id)) order by s.version desc)
      from submissions s join package_revisions r on r.id = s.revision_id where s.delivery_id = v.id), '[]'::jsonb));
end $$;

-- package_view and project_view (0014): a package's override list and counts include overrides on that package's delivered versions.
create or replace function package_view(p_package uuid, p_actor uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_project uuid;
begin
  select project_id into v_project from packages where id = p_package;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if not is_current_member(v_project, p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;
  return jsonb_build_object(
    'package', (select jsonb_build_object('id', id, 'project_id', project_id, 'title', title, 'current_approved_revision', current_approved_revision) from packages where id = p_package),
    'is_approver', is_current_approver(v_project, p_actor),
    'is_god', is_current_god(p_actor),
    'authorization', current_authorization(p_package),
    'authorization_history', coalesce((select jsonb_agg(jsonb_build_object('state', state, 'reason', reason, 'by', created_by, 'at', created_at) order by created_at desc) from authorizations where package_id = p_package), '[]'::jsonb),
    'revisions', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'rev', r.rev, 'status', r.status, 'predecessor_id', r.predecessor_id, 'content_sha256', r.content_sha256, 'created_at', r.created_at, 'created_by', r.created_by,
                  'override_count', (select count(*) from overrides o where o.subject_kind = 'revision' and o.subject_id = r.id),
                  'decision_override', (select decision_override(d.id) from decisions d where d.revision_id = r.id and d.gate = 1)) order by r.rev desc) from package_revisions r where r.package_id = p_package), '[]'::jsonb),
    'overrides', coalesce((select jsonb_agg(x order by x->>'at') from (
                  select x from package_revisions r, jsonb_array_elements(overrides_for_subject('revision', r.id)) x where r.package_id = p_package
                  union all
                  select x from submissions s2, jsonb_array_elements(overrides_for_subject('delivery', s2.id)) x where s2.package_id = p_package) o), '[]'::jsonb),
    'override_count', ((select count(*) from overrides o join package_revisions r on r.id = o.subject_id and o.subject_kind = 'revision' where r.package_id = p_package) + (select count(*) from overrides o join submissions s2 on s2.id = o.subject_id and o.subject_kind = 'delivery' where s2.package_id = p_package)),
    'progress', coalesce((select jsonb_agg(jsonb_build_object('task_ref', task_ref, 'status', status, 'note', note, 'by', created_by, 'at', created_at, 'revision_id', revision_id) order by created_at desc) from progress_reports where package_id = p_package), '[]'::jsonb),
    'exports', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'kind', kind, 'manifest_sha256', manifest_sha256, 'at', created_at, 'by', created_by) order by created_at desc) from exports where project_id = v_project), '[]'::jsonb),
    'lessons', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'text', text, 'status', status) order by created_at desc) from lessons where package_id = p_package), '[]'::jsonb));
end $$;

create or replace function project_view(p_project uuid, p_actor uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not is_current_member(p_project, p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;
  return jsonb_build_object(
    'project', (select jsonb_build_object('id', id, 'name', name) from projects where id = p_project),
    'is_approver', is_current_approver(p_project, p_actor),
    'is_god', is_current_god(p_actor),
    'approver_id', (select user_id from approver_assignments where project_id = p_project and effective_to is null),
    'members', coalesce((select jsonb_agg(jsonb_build_object('user_id', m.user_id, 'email', u.email) order by u.email) from memberships m join users u on u.id = m.user_id where m.project_id = p_project and m.effective_to is null), '[]'::jsonb),
    'drafts', coalesce((select jsonb_agg(jsonb_build_object('draft_id', draft_id, 'title', title, 'current_version', current_version, 'updated_at', updated_at)) from project_drafts(p_project, p_actor)), '[]'::jsonb),
    'conversations', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'draft_id', draft_id, 'intent', intent, 'status', status) order by created_at desc) from conversations where project_id = p_project), '[]'::jsonb),
    'packages', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'title', p.title, 'current_approved_revision', p.current_approved_revision, 'authorization', current_authorization(p.id),
                  'revisions', (select count(*) from package_revisions r where r.package_id = p.id),
                  'override_count', ((select count(*) from overrides o join package_revisions r on r.id = o.subject_id and o.subject_kind = 'revision' where r.package_id = p.id) + (select count(*) from overrides o join submissions s2 on s2.id = o.subject_id and o.subject_kind = 'delivery' where s2.package_id = p.id)),
                  'decision_override', (select decision_override(d.id) from decisions d where d.revision_id = p.current_approved_revision and d.gate = 1)) order by p.created_at) from packages p where p.project_id = p_project), '[]'::jsonb),
    'override_count', (select count(*) from overrides where project_id = p_project),
    'overrides', overrides_for_project(p_project));
end $$;

-- Privileges: service_role only (0012 default privileges; stated for the probes).
revoke execute on function record_override(uuid, text, text, uuid, text, text, uuid, uuid), gate2_accept(uuid, text, uuid, uuid, uuid),
  delivery_view(uuid, uuid), package_view(uuid, uuid), project_view(uuid, uuid) from public, anon, authenticated;
grant execute on function record_override(uuid, text, text, uuid, text, text, uuid, uuid), gate2_accept(uuid, text, uuid, uuid, uuid),
  delivery_view(uuid, uuid), package_view(uuid, uuid), project_view(uuid, uuid) to service_role;
