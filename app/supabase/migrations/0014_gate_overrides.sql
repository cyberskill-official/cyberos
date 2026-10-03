-- CyberOS SDD — schema v0, part 14: gate functions honour a recorded GOD override (T-GOD-02, Gate 1 half).
-- Source: baseline v0.2 D-026; constitution v0.2 C-10, C-11, C-32; spec v0.2 §6 "Gate 1 approve" row ("… or a GOD override
-- for C-11 recorded on this subject"; "one immutable verdict naming any override"), REQ-J05-04 (an override may stand in for
-- the RV review (AC-10) or a Gate 1 readiness condition (AC-09); it never substitutes for actor identity, subject digest or
-- ordering checks (AC-18)), §13 badge "<decision> — <rule> overridden by GOD <holder> (<time>)", AC-34; tasks §16 T-GOD-02.
-- Gate 1 package a04a9795 (DEC-051). Gate 2 acceptance (SDD-GUI-04) is not in the first wave; decisions.override_id is the
-- hook it will use. record_review is unchanged: GOD is not a reviewer — an override is a different record (OPS-PROP-001 §5).

alter table decisions add column if not exists override_id uuid references overrides(id);

-- The override an approver cites must be: recorded on this exact revision and digest, and for a rule this gate checks.
-- Returns the override's rule; raises otherwise. Integrity rules never reach here (overrides_rule_in_closed_list).
create or replace function gate_override_rule(p_override uuid, p_kind text, p_subject uuid, p_sha text, p_allowed text[])
returns text language plpgsql stable security definer set search_path = public as $$
declare o record;
begin
  select * into o from overrides where id = p_override;
  if not found then raise exception 'ERR_NOT_FOUND: override not found' using errcode = 'P0002'; end if;
  if o.subject_kind <> p_kind or o.subject_id <> p_subject then
    raise exception 'ERR_UNPROCESSABLE: override % was recorded on a different subject', p_override using errcode = 'P0001';
  end if;
  if o.subject_sha256 <> p_sha then raise exception 'ERR_STALE: override digest does not match the subject' using errcode = 'P0001'; end if;
  if not (o.rule_id = any (p_allowed)) then
    raise exception 'ERR_UNPROCESSABLE: override of % does not apply to this gate (accepted: %)', o.rule_id, array_to_string(p_allowed, ', ') using errcode = 'P0001';
  end if;
  return o.rule_id;
end $$;

-- Gate 1 with an optional cited override (same contract as 0006 otherwise; checks at commit under the package lock, C-14, AC-18).
drop function if exists gate1_approve(uuid, text, uuid, uuid);
create or replace function gate1_approve(p_revision uuid, p_subject_sha256 text, p_actor uuid, p_request_id uuid, p_override uuid default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; v_project uuid; v_package uuid; v_status text; v_sha text; v_pred uuid; v_current uuid; v_dec uuid; v_existing record; v_rule text;
begin
  v_resp := replay(p_request_id); if v_resp is not null then return v_resp; end if;
  select r.project_id, r.package_id, r.status, r.content_sha256, r.predecessor_id into v_project, v_package, v_status, v_sha, v_pred from package_revisions r where r.id = p_revision;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  perform 1 from packages where id = v_package for update;                       -- serializes concurrent decisions on this package
  select current_approved_revision into v_current from packages where id = v_package;
  select status into v_status from package_revisions where id = p_revision;      -- re-read under lock

  select * into v_existing from decisions where revision_id = p_revision and gate = 1;
  if found then                                                                   -- idempotent replay returns the existing decision (409 at the API)
    return log_and_return(p_request_id, 'gate1_approve', p_actor, jsonb_build_object('status', 'already_decided', 'decision_id', v_existing.id, 'verdict', v_existing.verdict, 'actor_id', v_existing.actor_id, 'decided_at', v_existing.decided_at, 'override_id', v_existing.override_id));
  end if;
  -- Never overridable (REQ-J05-04, C-32): actor identity, subject digest, ordering, immutability of decided revisions.
  if not is_current_approver(v_project, p_actor) then raise exception 'ERR_FORBIDDEN: not the current designated approver' using errcode = 'P0001'; end if;
  if p_subject_sha256 <> v_sha then raise exception 'ERR_STALE: subject digest does not match' using errcode = 'P0001'; end if;
  if v_status in ('approved', 'superseded') then raise exception 'ERR_UNPROCESSABLE: revision is not ready (status %)', v_status using errcode = 'P0001'; end if;
  -- The cited override, if any, must sit on this exact subject and name a rule Gate 1 checks (C-10 readiness, C-11 review).
  if p_override is not null then v_rule := gate_override_rule(p_override, 'revision', p_revision, v_sha, array['C-10', 'C-11']); end if;
  -- Overridable process condition 1 (C-32): readiness (C-10, AC-09). Same check order as 0006 when nothing is cited.
  if v_status <> 'ready' and v_rule is distinct from 'C-10' then
    raise exception 'ERR_UNPROCESSABLE: revision is not ready (status %)', v_status using errcode = 'P0001';
  end if;
  if v_current is not null and v_pred is distinct from v_current then
    raise exception 'ERR_STALE: a newer approved revision exists; this revision does not build on it' using errcode = 'P0001';
  end if;
  -- Overridable process condition 2: the own-contribution review (C-11, AC-10).
  if exists (select 1 from contributions where revision_id = p_revision and human_id = p_actor)
     and not exists (select 1 from reviews rv where rv.revision_id = p_revision and rv.subject_sha256 = v_sha and rv.reviewer_id <> p_actor)
     and v_rule is distinct from 'C-11' then
    raise exception 'ERR_UNPROCESSABLE: review required — the approver contributed to this subject (C-11)' using errcode = 'P0001';
  end if;
  if exists (select 1 from reviews where revision_id = p_revision and subject_sha256 = v_sha and blocking_count > 0) then
    raise exception 'ERR_UNPROCESSABLE: blocking findings recorded' using errcode = 'P0001';   -- not stood in for at Gate 1
  end if;

  insert into decisions (project_id, package_id, revision_id, gate, verdict, subject_sha256, actor_id, request_id, override_id)
    values (v_project, v_package, p_revision, 1, 'approve', v_sha, p_actor, p_request_id, p_override) returning id into v_dec;
  if v_current is not null then update package_revisions set status = 'superseded' where id = v_current; end if;
  update package_revisions set status = 'approved' where id = p_revision;
  update packages set current_approved_revision = p_revision where id = v_package;
  return log_and_return(p_request_id, 'gate1_approve', p_actor, jsonb_build_object('status', 'approved', 'decision_id', v_dec, 'revision_id', p_revision, 'subject_sha256', v_sha, 'superseded_revision_id', v_current, 'override_id', p_override, 'override_rule', v_rule));
end $$;

-- Badge data for a decision that names an override (§13): rule, holder, time, rationale.
create or replace function decision_override(p_decision uuid) returns jsonb language sql stable security definer set search_path = public as $$
  select case when d.override_id is null then null else jsonb_build_object('id', o.id, 'rule_id', o.rule_id, 'actor_id', o.actor_id, 'actor_email', u.email, 'rationale', o.rationale, 'at', o.created_at) end
  from decisions d left join overrides o on o.id = d.override_id left join users u on u.id = o.actor_id where d.id = p_decision;
$$;

-- Views: decisions carry the override they name; package/project rows carry the current approved revision's override badge.
create or replace function revision_view(p_revision uuid, p_actor uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_project uuid; v_package uuid; v_content jsonb;
begin
  select project_id, package_id, content into v_project, v_package, v_content from package_revisions where id = p_revision;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if not is_current_member(v_project, p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;
  return jsonb_build_object(
    'revision', (select jsonb_build_object('id', id, 'package_id', package_id, 'project_id', project_id, 'rev', rev, 'status', status, 'predecessor_id', predecessor_id, 'content_sha256', content_sha256, 'ready_at', ready_at, 'created_at', created_at, 'created_by', created_by) from package_revisions where id = p_revision),
    'content', v_content,
    'is_approver', is_current_approver(v_project, p_actor),
    'is_god', is_current_god(p_actor),
    'actor_contributed', exists (select 1 from contributions where revision_id = p_revision and human_id = p_actor),
    'readiness_blockers', readiness_blockers(v_content, p_revision),
    'contributions', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'human_id', c.human_id, 'email', u.email, 'kind', c.kind, 'agent_label', c.agent_label)) from contributions c join users u on u.id = c.human_id where c.revision_id = p_revision), '[]'::jsonb),
    'reviews', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'reviewer_id', reviewer_id, 'examined', examined, 'findings', findings, 'blocking_count', blocking_count, 'subject_sha256', subject_sha256, 'at', created_at)) from reviews where revision_id = p_revision), '[]'::jsonb),
    'decisions', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'gate', gate, 'verdict', verdict, 'actor_id', actor_id, 'decided_at', decided_at, 'subject_sha256', subject_sha256, 'override_id', override_id, 'override', decision_override(id))) from decisions where revision_id = p_revision), '[]'::jsonb),
    'overrides', overrides_for_subject('revision', p_revision),
    'override_rules', to_jsonb(override_rules()),
    'current_approved_revision', (select current_approved_revision from packages where id = v_package),
    'members', coalesce((select jsonb_agg(jsonb_build_object('user_id', m.user_id, 'email', u.email) order by u.email) from memberships m join users u on u.id = m.user_id where m.project_id = v_project and m.effective_to is null), '[]'::jsonb));
end $$;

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
    'overrides', coalesce((select jsonb_agg(x order by x->>'at') from package_revisions r, jsonb_array_elements(overrides_for_subject('revision', r.id)) x where r.package_id = p_package), '[]'::jsonb),
    'override_count', (select count(*) from overrides o join package_revisions r on r.id = o.subject_id and o.subject_kind = 'revision' where r.package_id = p_package),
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
                  'override_count', (select count(*) from overrides o join package_revisions r on r.id = o.subject_id and o.subject_kind = 'revision' where r.package_id = p.id),
                  'decision_override', (select decision_override(d.id) from decisions d where d.revision_id = p.current_approved_revision and d.gate = 1)) order by p.created_at) from packages p where p.project_id = p_project), '[]'::jsonb),
    'override_count', (select count(*) from overrides where project_id = p_project),
    'overrides', overrides_for_project(p_project));
end $$;

-- Privileges (0012 defaults already apply to new functions; stated for the probes, AC-35).
revoke execute on function gate_override_rule(uuid, text, uuid, text, text[]), gate1_approve(uuid, text, uuid, uuid, uuid), decision_override(uuid),
  project_view(uuid, uuid), package_view(uuid, uuid), revision_view(uuid, uuid) from public, anon, authenticated;
grant execute on function gate_override_rule(uuid, text, uuid, text, text[]), gate1_approve(uuid, text, uuid, uuid, uuid), decision_override(uuid),
  project_view(uuid, uuid), package_view(uuid, uuid), revision_view(uuid, uuid) to service_role;
