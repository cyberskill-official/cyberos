-- CyberOS SDD — schema v0, part 27: criterion assessments by the evidence reviewer only (T-EVID01-05; spec v0.4 §2 actor E and
-- matrix, REQ-ACC-07, REQ-J05-02, §4 People and policy, §6 assess row, AC-41; constitution C-35; DEC-067, DEC-068, DEC-073;
-- Gate 1 DEC-075). Redefines record_assessment (0017) and resolve_finding (0017).
-- Each project records its evidence-reviewer designation with effective-time history, made and changed only by S (org admin),
-- as approver appointment is (0002), so the approver never chooses who checks the evidence it accepts. The evidence reviewer is a
-- current member who is not the approver. A criterion assessment is recorded only by the current evidence reviewer, never by a
-- declared contributor/operator or the submitter of that delivery and never by the approver; with no designation nobody can
-- assess and Gate 2 stays blocked by the missing assessments (AC-16). Any member still raises findings; a finding is resolved or
-- reopened only by the approver or the member who raised it. The generated-scope proof of 0026 now counts only when its
-- assessor was the designated evidence reviewer when the proof was recorded.
-- Policy: assessments keep their member-read RLS policy (0017); clients hold no write grant or write policy on them, so the only
-- write path is record_assessment, executable by service_role only.

-- ---------- designation: effective-time history; at most one current per project ----------
create table if not exists evidence_reviewer_designations (
  id             uuid primary key default gen_random_uuid(),
  project_id     uuid not null references projects(id),
  user_id        uuid not null references users(id),
  effective_from timestamptz not null default now(),
  effective_to   timestamptz,
  designated_by  uuid not null references users(id),
  ended_by       uuid references users(id),
  request_id     uuid not null unique,
  created_at     timestamptz not null default now(),
  check (effective_to is null or effective_to >= effective_from)
);
create unique index if not exists evidence_reviewer_one_current on evidence_reviewer_designations (project_id) where effective_to is null;
create index if not exists evidence_reviewer_history on evidence_reviewer_designations (project_id, effective_from desc);
alter table evidence_reviewer_designations enable row level security;
drop policy if exists evidence_reviewer_member_read on evidence_reviewer_designations;
create policy evidence_reviewer_member_read on evidence_reviewer_designations for select to authenticated using (is_current_member(project_id, auth.uid()));

-- History is closed, never rewritten: only effective_to/ended_by of the current row may be set, once.
create or replace function evidence_reviewer_history_guard() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then raise exception 'ERR_UNPROCESSABLE: evidence-reviewer designations are history and are never deleted' using errcode = 'P0001'; end if;
  if old.effective_to is not null or new.id <> old.id or new.project_id <> old.project_id or new.user_id <> old.user_id or new.effective_from <> old.effective_from
     or new.designated_by <> old.designated_by or new.request_id <> old.request_id or new.created_at <> old.created_at then
    raise exception 'ERR_UNPROCESSABLE: an evidence-reviewer designation is only ever ended, once' using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger if exists evidence_reviewer_history_guard on evidence_reviewer_designations;
create trigger evidence_reviewer_history_guard before update or delete on evidence_reviewer_designations for each row execute function evidence_reviewer_history_guard();

-- The evidence reviewer designated for a project at a point in time (null when none was).
create or replace function evidence_reviewer_at(p_project uuid, p_at timestamptz) returns uuid language sql stable security definer set search_path = public as $$
  select user_id from evidence_reviewer_designations
   where project_id = p_project and effective_from <= p_at and (effective_to is null or effective_to > p_at)
   order by effective_from desc limit 1;
$$;

-- Current evidence reviewer: designated now, still an admitted current member and not the current approver.
create or replace function is_current_evidence_reviewer(p_project uuid, p_user uuid) returns boolean language sql stable security definer set search_path = public as $$
  select p_user is not null and exists (select 1 from evidence_reviewer_designations where project_id = p_project and user_id = p_user and effective_to is null)
     and is_admitted(p_user) and is_current_member(p_project, p_user);
$$;

create or replace function current_evidence_reviewer(p_project uuid) returns jsonb language sql stable security definer set search_path = public as $$
  select (select jsonb_build_object('user_id', d.user_id, 'email', u.email, 'since', d.effective_from, 'designated_by', (select email from users where id = d.designated_by))
            from evidence_reviewer_designations d join users u on u.id = d.user_id where d.project_id = p_project and d.effective_to is null);
$$;

-- ---------- S designates or replaces the evidence reviewer (DEC-073) ----------
create or replace function designate_evidence_reviewer(p_project uuid, p_user uuid, p_actor uuid, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; v_prev uuid;
begin
  v_resp := replay(p_request_id); if v_resp is not null then return v_resp; end if;
  if not is_org_admin(p_actor) then
    raise exception 'ERR_FORBIDDEN: only S (organization admin) designates the evidence reviewer (DEC-073)' using errcode = 'P0001';
  end if;
  if not exists (select 1 from projects where id = p_project) then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if p_user is null or not is_admitted(p_user) then raise exception 'ERR_UNPROCESSABLE: the evidence reviewer must be an admitted user' using errcode = 'P0001'; end if;
  perform 1 from projects where id = p_project for update;                       -- serializes designations and approver appointments
  if not is_current_member(p_project, p_user) then
    raise exception 'ERR_UNPROCESSABLE: the evidence reviewer must be a current member of the project' using errcode = 'P0001';
  end if;
  if is_current_approver(p_project, p_user) then
    raise exception 'ERR_UNPROCESSABLE: the approver cannot be the evidence reviewer (REQ-ACC-07, DEC-073)' using errcode = 'P0001';
  end if;
  select user_id into v_prev from evidence_reviewer_designations where project_id = p_project and effective_to is null;
  if v_prev = p_user then
    return log_and_return(p_request_id, 'designate_evidence_reviewer', p_actor, jsonb_build_object('status', 'unchanged', 'project_id', p_project, 'evidence_reviewer_id', p_user));
  end if;
  update evidence_reviewer_designations set effective_to = now(), ended_by = p_actor where project_id = p_project and effective_to is null;
  insert into evidence_reviewer_designations (project_id, user_id, designated_by, request_id) values (p_project, p_user, p_actor, p_request_id);
  return log_and_return(p_request_id, 'designate_evidence_reviewer', p_actor,
    jsonb_build_object('status', 'designated', 'project_id', p_project, 'evidence_reviewer_id', p_user, 'previous_evidence_reviewer_id', v_prev));
end $$;

-- Designation history for a project's members (newest first); the delivery view and the API read it.
create or replace function evidence_reviewer_history(p_project uuid, p_actor uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not is_current_member(p_project, p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;
  return jsonb_build_object('current', current_evidence_reviewer(p_project),
    'history', coalesce((select jsonb_agg(jsonb_build_object('user_id', d.user_id, 'email', u.email, 'effective_from', d.effective_from, 'effective_to', d.effective_to,
                 'designated_by', (select email from users where id = d.designated_by), 'ended_by', (select email from users where id = d.ended_by)) order by d.effective_from desc, d.created_at desc)
               from evidence_reviewer_designations d join users u on u.id = d.user_id where d.project_id = p_project), '[]'::jsonb));
end $$;

-- Why p_actor may not assess this version (null when they may) — what the delivery view shows (AC-41 "via GUI").
create or replace function assessment_refusal(p_submission uuid, p_actor uuid) returns text language sql stable security definer set search_path = public as $$
  select case
    when evidence_reviewer_at(s.project_id, now()) is null then 'No evidence reviewer is designated for this project; nobody can record assessments (S designates one).'
    when not is_current_evidence_reviewer(s.project_id, p_actor) then 'Only the project''s evidence reviewer records criterion assessments.'
    when is_current_approver(s.project_id, p_actor) then 'The approver does not assess the evidence it accepts.'
    when p_actor = s.submitter_id or exists (select 1 from submission_declarations d where d.submission_id = s.id and d.human_id = p_actor)
      then 'You are a declared contributor or the submitter of this delivery; the evidence reviewer assesses it.'
    end
  from submissions s where s.id = p_submission;
$$;

-- ---------- the assessment and resolution functions (0017), with the REQ-ACC-07 roles ----------
create or replace function record_assessment(p_submission uuid, p_submission_sha256 text, p_criterion text, p_verdict text, p_rationale text, p_actor uuid, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; s submissions; v_version integer; v_id uuid;
begin
  v_resp := replay(p_request_id); if v_resp is not null then return v_resp; end if;
  s := submission_for_review(p_submission, p_submission_sha256, p_actor);
  -- REQ-ACC-07 (DEC-068): only the project's current evidence reviewer, never a declared contributor or operator or the submitter
  -- of this delivery, and never the approver (spec §2 E). With no current designation nobody can assess (Gate 2 stays blocked).
  if evidence_reviewer_at(s.project_id, now()) is null then
    raise exception 'ERR_FORBIDDEN: no evidence reviewer is designated for this project; no assessment can be recorded (REQ-ACC-07)' using errcode = 'P0001';
  end if;
  if not is_current_evidence_reviewer(s.project_id, p_actor) then
    raise exception 'ERR_FORBIDDEN: only the project''s evidence reviewer records criterion assessments (REQ-ACC-07)' using errcode = 'P0001';
  end if;
  if is_current_approver(s.project_id, p_actor) then
    raise exception 'ERR_FORBIDDEN: the approver does not assess the evidence it accepts (REQ-ACC-07)' using errcode = 'P0001';
  end if;
  if p_actor = s.submitter_id or exists (select 1 from submission_declarations d where d.submission_id = s.id and d.human_id = p_actor) then
    raise exception 'ERR_FORBIDDEN: a declared contributor or the submitter of this delivery does not assess it (REQ-ACC-07)' using errcode = 'P0001';
  end if;
  if not (p_criterion = any (revision_criteria(s.revision_id))) then
    raise exception 'ERR_UNPROCESSABLE: criterion % is not in the revision this submission implements', p_criterion using errcode = 'P0001';
  end if;
  if coalesce(p_verdict, '') not in ('satisfied', 'not_satisfied') then raise exception 'ERR_UNPROCESSABLE: verdict must be satisfied or not_satisfied' using errcode = 'P0001'; end if;
  if nullif(btrim(coalesce(p_rationale, '')), '') is null then raise exception 'ERR_UNPROCESSABLE: an assessment states its rationale against the evidence' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtextextended('assessment:' || p_submission || ':' || p_criterion, 0));
  select coalesce(max(version), 0) + 1 into v_version from assessments where submission_id = p_submission and criterion_id = p_criterion;
  insert into assessments (submission_id, project_id, criterion_id, version, verdict, rationale, assessor_id, request_id)
    values (p_submission, s.project_id, p_criterion, v_version, p_verdict, btrim(p_rationale), p_actor, p_request_id) returning id into v_id;
  return log_and_return(p_request_id, 'record_assessment', p_actor, jsonb_build_object('status', 'assessed', 'assessment_id', v_id, 'submission_id', p_submission,
    'package_id', s.package_id, 'criterion_id', p_criterion, 'version', v_version, 'verdict', p_verdict));
end $$;

create or replace function resolve_finding(p_finding uuid, p_status text, p_rationale text, p_actor uuid, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; f findings; v_current text; v_version integer; v_id uuid; v_package uuid;
begin
  v_resp := replay(p_request_id); if v_resp is not null then return v_resp; end if;
  select * into f from findings where id = p_finding;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if not is_current_member(f.project_id, p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;
  -- REQ-ACC-07: a finding is resolved (or reopened) by the approver or by the member who raised it
  if not (is_current_approver(f.project_id, p_actor) or f.raised_by = p_actor) then
    raise exception 'ERR_FORBIDDEN: only the approver or the member who raised F-% resolves it (REQ-ACC-07)', f.seq using errcode = 'P0001';
  end if;
  if coalesce(p_status, '') not in ('resolved', 'reopened') then raise exception 'ERR_UNPROCESSABLE: status must be resolved or reopened' using errcode = 'P0001'; end if;
  if nullif(btrim(coalesce(p_rationale, '')), '') is null then raise exception 'ERR_UNPROCESSABLE: a resolution states its rationale' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtextextended('resolution:' || p_finding, 0));
  v_current := finding_status(p_finding);
  if (p_status = 'resolved' and v_current = 'resolved') or (p_status = 'reopened' and v_current = 'open') then
    raise exception 'ERR_UNPROCESSABLE: finding F-% is already %', f.seq, v_current using errcode = 'P0001';
  end if;
  select coalesce(max(version), 0) + 1 into v_version from finding_resolutions where finding_id = p_finding;
  insert into finding_resolutions (finding_id, project_id, version, status, rationale, actor_id, request_id)
    values (p_finding, f.project_id, v_version, p_status, btrim(p_rationale), p_actor, p_request_id) returning id into v_id;
  select package_id into v_package from submissions where id = f.submission_id;
  return log_and_return(p_request_id, 'resolve_finding', p_actor, jsonb_build_object('status', p_status, 'resolution_id', v_id, 'finding_id', p_finding,
    'code', 'F-' || f.seq, 'package_id', v_package, 'version', v_version));
end $$;

-- ---------- generated-scope proof (0026): the assessor is the evidence reviewer designated at the time ----------
create or replace function generation_proof_assessor_ok(p_proof uuid, p_submission uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from proofs p join submissions s on s.id = p_submission
    where p.id = p_proof and p.project_id = s.project_id and p.assessed_by <> s.submitter_id
      and not exists (select 1 from submission_declarations d where d.submission_id = s.id and d.human_id = p.assessed_by)
      and p.assessed_by = evidence_reviewer_at(s.project_id, p.created_at));   -- 0027: the evidence reviewer designated when the proof was recorded
$$;

-- generated_scope_proof (0026) unchanged except that its refusal names the evidence reviewer.
create or replace function generated_scope_proof(p_submission uuid, p_units text[], p_contract uuid, p_run uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare s submissions; k generation_contracts; r run_manifests; p proofs; u text; v_out jsonb := '[]'::jsonb; v_units text := array_to_string(p_units, ', ');
begin
  select * into s from submissions where id = p_submission;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if p_contract is null then
    return jsonb_build_object('proof_id', null, 'blockers', jsonb_build_array(format('generated scope (AC-42): the delivery changes generated unit(s) %s and no generation manifest is attached', v_units)));
  end if;
  select * into k from generation_contracts where id = p_contract and project_id = s.project_id and frozen_at is not null;
  if not found then
    return jsonb_build_object('proof_id', null, 'blockers', jsonb_build_array('generated scope (AC-42): the attached generation manifest is not a frozen generation contract of this project'));
  end if;
  if k.revision_id is distinct from s.revision_id then
    v_out := v_out || to_jsonb(format('generated scope (AC-42): generation contract %s v%s does not match the approved generation contract — it does not belong to the approved revision this delivery implements', k.name, k.version));
  end if;
  if p_run is null then
    return jsonb_build_object('proof_id', null, 'blockers', v_out || to_jsonb(format('generated scope (AC-42): no regeneration/check evidence attached for the exact delivered output %s', s.output_ref)));
  end if;
  select * into r from run_manifests where id = p_run and project_id = s.project_id;
  if not found then
    return jsonb_build_object('proof_id', null, 'blockers', v_out || to_jsonb('generated scope (AC-42): the attached regeneration run is not a run manifest of this project'::text));
  end if;
  if r.contract_id <> k.id or r.contract_sha256 <> k.contract_sha256 then
    v_out := v_out || to_jsonb(format('generated scope (AC-42): the regeneration evidence is for another configuration — run %s used another generation contract than the attached manifest %s v%s', r.id, k.name, k.version));
  end if;
  if coalesce(r.source_hashes->>'package', '') <> s.revision_sha256 then
    v_out := v_out || to_jsonb(format('generated scope (AC-42): the regeneration ran from another source — package digest %s is not the approved revision %s', coalesce(r.source_hashes->>'package', 'none'), s.revision_sha256));
  end if;
  if r.output_commit is distinct from s.output_ref then
    v_out := v_out || to_jsonb(format('generated scope (AC-42): the regeneration evidence is for another output (%s), not the delivered output %s', coalesce(r.output_commit, 'none'), s.output_ref));
  else
    foreach u in array p_units loop
      if not exists (select 1 from jsonb_object_keys(r.output_hashes) o where units_overlap(o, u)) then
        v_out := v_out || to_jsonb(format('generated scope (AC-42): code-only patch — generated unit %s changed but the regeneration did not produce it', u));
      end if;
    end loop;
  end if;
  if exists (select 1 from jsonb_array_elements(r.results) x where x->>'outcome' is distinct from 'pass') then
    v_out := v_out || to_jsonb('generated scope (AC-42): not every approved deciding check of the regeneration passed'::text);
  end if;
  select * into p from proofs x where x.run_manifest_id = r.id and generation_proof_assessor_ok(x.id, p_submission) order by x.created_at desc, x.id desc limit 1;
  if not found then
    v_out := v_out || to_jsonb('generated scope (AC-42): the regeneration checks lack an independent assessment (by the project''s evidence reviewer, who is neither a declared contributor nor the submitter)'::text);
  elsif p.verdict <> 'pass' then
    v_out := v_out || to_jsonb('generated scope (AC-42): the independent assessment of the regeneration failed'::text);
  end if;
  return jsonb_build_object('proof_id', case when jsonb_array_length(v_out) = 0 then p.id end, 'blockers', v_out);
end $$;

-- delivery_view (0026) gains the current evidence reviewer, whether the caller is it, why the caller may not assess each version,
-- and per finding whether the caller may resolve it.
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
    'evidence_reviewer', current_evidence_reviewer(v.project_id),
    'is_evidence_reviewer', is_current_evidence_reviewer(v.project_id, p_actor),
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
                          'can_resolve', is_current_approver(fi.project_id, p_actor) or fi.raised_by = p_actor,
                          'history', coalesce((select jsonb_agg(jsonb_build_object('version', fr.version, 'status', fr.status, 'rationale', fr.rationale,
                                       'by', (select email from users where id = fr.actor_id), 'at', fr.created_at) order by fr.version)
                                       from finding_resolutions fr where fr.finding_id = fi.id), '[]'::jsonb)) order by fi.seq)
                          from findings fi where fi.submission_id = s.id), '[]'::jsonb),
        'approver_contributed', approver_contributed_to(s.id),
        'reviews', coalesce((select jsonb_agg(jsonb_build_object('reviewer', (select email from users where id = sr.reviewer_id), 'examined', sr.examined, 'at', sr.created_at,
                          'subject_sha256', sr.subject_sha256) order by sr.created_at) from submission_reviews sr where sr.submission_id = s.id), '[]'::jsonb),
        'decision', (select jsonb_build_object('id', d.id, 'verdict', d.verdict, 'actor', (select email from users where id = d.actor_id), 'decided_at', d.decided_at,
                          'subject_sha256', d.subject_sha256, 'override', decision_override(d.id), 'generated_scope', d.generated_scope) from decisions d where d.submission_id = s.id and d.gate = 2),
        'overrides', overrides_for_subject('delivery', s.id),
        'override_count', (select count(*) from overrides o where o.subject_kind = 'delivery' and o.subject_id = s.id),
        'is_latest', s.version = (select max(x.version) from submissions x where x.delivery_id = s.delivery_id),
        'generated_scope', delivery_generated_scope(s.id),
        'assessment_refusal', assessment_refusal(s.id, p_actor),
        'blockers', submission_blockers(s.id),
        'acceptance_blockers', acceptance_blockers(s.id)) order by s.version desc)
      from submissions s join package_revisions r on r.id = s.revision_id where s.delivery_id = v.id), '[]'::jsonb));
end $$;

-- Privileges: service_role only (0012 default privileges; every new or redefined function stated, as since 0013).
revoke execute on function evidence_reviewer_history_guard(), evidence_reviewer_at(uuid, timestamptz), is_current_evidence_reviewer(uuid, uuid),
  current_evidence_reviewer(uuid), designate_evidence_reviewer(uuid, uuid, uuid, uuid), evidence_reviewer_history(uuid, uuid), assessment_refusal(uuid, uuid),
  record_assessment(uuid, text, text, text, text, uuid, uuid), resolve_finding(uuid, text, text, uuid, uuid), generation_proof_assessor_ok(uuid, uuid),
  generated_scope_proof(uuid, text[], uuid, uuid), delivery_view(uuid, uuid) from public, anon, authenticated;
grant execute on function evidence_reviewer_at(uuid, timestamptz), is_current_evidence_reviewer(uuid, uuid), current_evidence_reviewer(uuid),
  designate_evidence_reviewer(uuid, uuid, uuid, uuid), evidence_reviewer_history(uuid, uuid), assessment_refusal(uuid, uuid),
  record_assessment(uuid, text, text, text, text, uuid, uuid), resolve_finding(uuid, text, text, uuid, uuid), generation_proof_assessor_ok(uuid, uuid),
  generated_scope_proof(uuid, text[], uuid, uuid), delivery_view(uuid, uuid) to service_role;
revoke all on evidence_reviewer_designations from anon;
grant select on evidence_reviewer_designations to authenticated;
grant all on evidence_reviewer_designations to service_role;
