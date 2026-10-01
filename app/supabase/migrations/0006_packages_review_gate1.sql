-- CyberOS SDD — schema v0, part 6: packages, immutable revisions, contributions, reviews, Gate 1, authorization, progress.
-- Source: spec §6 contract rows "Mark package ready; record review", "Gate 1 approve", "Pause/resume; report progress";
-- REQ-J03-01..04, REQ-J06-01, REQ-J05-03; constitution C-09, C-11, C-13, C-14; AC-09, AC-10, AC-11, AC-13, AC-14, AC-18;
-- architecture §2 (approved work), §3 (412 stale, 422 unresolved attribution / review required, 409 already decided).

create table if not exists packages (
  id                       uuid primary key default gen_random_uuid(),
  project_id               uuid not null references projects(id),
  title                    text not null,
  current_approved_revision uuid,                       -- exactly one current approved revision per package (or none)
  created_at               timestamptz not null default now(),
  created_by               uuid not null references users(id)
);

-- Immutable once created: content never changes; status moves draft → ready → approved → superseded.
-- Any edit = a new revision with predecessor = the edited one (C-13, AC-11).
create table if not exists package_revisions (
  id             uuid primary key default gen_random_uuid(),
  package_id     uuid not null references packages(id),
  project_id     uuid not null references projects(id),
  rev            integer not null,
  predecessor_id uuid references package_revisions(id),
  content        jsonb not null,          -- {spec_set, criteria:[{id, text, check}], plan, tasks:[...], policy_version, adr_refs:[...]}
  content_sha256 text not null,
  status         text not null default 'draft' check (status in ('draft', 'ready', 'approved', 'superseded')),
  ready_at       timestamptz, ready_by uuid references users(id),
  created_at     timestamptz not null default now(),
  created_by     uuid not null references users(id),
  unique (package_id, rev)
);
alter table packages add constraint packages_current_fk foreign key (current_approved_revision) references package_revisions(id);

-- Accountable human contributors (C-09). Agent identity is recorded separately and is never attribution (AC-10).
create table if not exists contributions (
  id             uuid primary key default gen_random_uuid(),
  revision_id    uuid not null references package_revisions(id),
  project_id     uuid not null references projects(id),
  human_id       uuid not null references users(id),
  kind           text not null check (kind in ('authored', 'applied', 'directed')),
  agent_label    text,                    -- e.g. 'Claude Fable 5.1' — informational only
  subject_sha256 text not null,
  created_at     timestamptz not null default now(),
  created_by     uuid not null references users(id)
);

create table if not exists reviews (
  id             uuid primary key default gen_random_uuid(),
  revision_id    uuid not null references package_revisions(id),
  project_id     uuid not null references projects(id),
  reviewer_id    uuid not null references users(id),
  subject_sha256 text not null,
  findings       jsonb not null default '[]'::jsonb,
  blocking_count integer not null default 0,
  examined       text not null,           -- what was examined (DEC-034..038 lesson: a verdict without examination is not evidence)
  created_at     timestamptz not null default now()
);

create table if not exists decisions (
  id             uuid primary key default gen_random_uuid(),
  project_id     uuid not null references projects(id),
  package_id     uuid not null references packages(id),
  revision_id    uuid not null references package_revisions(id),
  gate           integer not null check (gate in (1, 2)),
  verdict        text not null check (verdict in ('approve', 'accept', 'reject')),
  subject_sha256 text not null,
  actor_id       uuid not null references users(id),
  decided_at     timestamptz not null default now(),
  request_id     uuid not null unique
);
create unique index if not exists decisions_one_per_revision_gate on decisions (revision_id, gate);

create table if not exists authorizations (
  id         uuid primary key default gen_random_uuid(),
  package_id uuid not null references packages(id),
  project_id uuid not null references projects(id),
  state      text not null check (state in ('active', 'paused')),
  reason     text,
  created_at timestamptz not null default now(),
  created_by uuid not null references users(id)
);

create table if not exists progress_reports (
  id          uuid primary key default gen_random_uuid(),
  package_id  uuid not null references packages(id),
  revision_id uuid references package_revisions(id),
  project_id  uuid not null references projects(id),
  task_ref    text,
  status      text not null check (status in ('not started', 'in progress', 'blocked', 'reported complete')),
  note        text,
  created_at  timestamptz not null default now(),
  created_by  uuid not null references users(id)
);

alter table packages          enable row level security;
alter table package_revisions enable row level security;
alter table contributions     enable row level security;
alter table reviews           enable row level security;
alter table decisions         enable row level security;
alter table authorizations    enable row level security;
alter table progress_reports  enable row level security;
create policy packages_member_read     on packages          for select using (is_current_member(project_id, auth.uid()));
create policy revisions_member_read    on package_revisions for select using (is_current_member(project_id, auth.uid()));
create policy contributions_member_read on contributions    for select using (is_current_member(project_id, auth.uid()));
create policy reviews_member_read      on reviews           for select using (is_current_member(project_id, auth.uid()));
create policy decisions_member_read    on decisions         for select using (is_current_member(project_id, auth.uid()));
create policy authorizations_member_read on authorizations  for select using (is_current_member(project_id, auth.uid()));
create policy progress_member_read     on progress_reports  for select using (is_current_member(project_id, auth.uid()));

-- ---------- helpers ----------
create or replace function log_and_return(p_request_id uuid, p_op text, p_actor uuid, p_resp jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
begin insert into request_log (request_id, operation, actor_id, response) values (p_request_id, p_op, p_actor, p_resp); return p_resp; end $$;

-- ---------- T-GUI03-01: packages and immutable revisions ----------
create or replace function create_package(p_project uuid, p_title text, p_actor uuid, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; v_id uuid;
begin
  v_resp := replay(p_request_id); if v_resp is not null then return v_resp; end if;
  if not is_current_member(p_project, p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;
  insert into packages (project_id, title, created_by) values (p_project, p_title, p_actor) returning id into v_id;
  insert into authorizations (package_id, project_id, state, reason, created_by) values (v_id, p_project, 'active', 'created', p_actor);
  return log_and_return(p_request_id, 'create_package', p_actor, jsonb_build_object('status', 'created', 'package_id', v_id));
end $$;

create or replace function create_revision(p_package uuid, p_predecessor uuid, p_content jsonb, p_actor uuid, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; v_project uuid; v_rev integer; v_id uuid; v_sha text;
begin
  v_resp := replay(p_request_id); if v_resp is not null then return v_resp; end if;
  select project_id into v_project from packages where id = p_package;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if not is_current_member(v_project, p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;
  if p_predecessor is not null and not exists (select 1 from package_revisions where id = p_predecessor and package_id = p_package) then
    raise exception 'ERR_UNPROCESSABLE: predecessor is not a revision of this package' using errcode = 'P0001';
  end if;
  perform 1 from packages where id = p_package for update;
  select coalesce(max(rev), 0) + 1 into v_rev from package_revisions where package_id = p_package;
  v_sha := canonical_sha256(p_content);
  insert into package_revisions (package_id, project_id, rev, predecessor_id, content, content_sha256, created_by)
    values (p_package, v_project, v_rev, p_predecessor, p_content, v_sha, p_actor) returning id into v_id;
  return log_and_return(p_request_id, 'create_revision', p_actor, jsonb_build_object('status', 'created', 'revision_id', v_id, 'rev', v_rev, 'content_sha256', v_sha));
end $$;

-- Readiness checks (REQ-J03-04): add no gate; return blockers.
create or replace function readiness_blockers(p_content jsonb, p_revision uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v jsonb := '[]'::jsonb; c jsonb;
begin
  if coalesce(p_content->>'policy_version', '') = '' then v := v || '"policy version missing"'::jsonb; end if;
  if jsonb_typeof(p_content->'criteria') is distinct from 'array' or jsonb_array_length(p_content->'criteria') = 0 then v := v || '"no criteria"'::jsonb; end if;
  if jsonb_typeof(p_content->'tasks') is distinct from 'array' or jsonb_array_length(p_content->'tasks') = 0 then v := v || '"no bounded tasks"'::jsonb; end if;
  if jsonb_typeof(p_content->'criteria') = 'array' then
    for c in select * from jsonb_array_elements(p_content->'criteria') loop
      if coalesce(c->>'check', '') = '' then v := v || to_jsonb('criterion ' || coalesce(c->>'id', '?') || ' has no deciding check'); end if;
    end loop;
  end if;
  if jsonb_typeof(p_content->'open_inputs') = 'array' then
    for c in select * from jsonb_array_elements(p_content->'open_inputs') loop
      if coalesce(c->>'owner', '') = '' then v := v || to_jsonb('open input ' || coalesce(c->>'id', '?') || ' has no owner'); end if;
    end loop;
  end if;
  if not exists (select 1 from contributions where revision_id = p_revision) then v := v || '"no contribution declared (U-06)"'::jsonb; end if;
  return v;
end $$;

create or replace function declare_contribution(p_revision uuid, p_human uuid, p_kind text, p_agent_label text, p_actor uuid, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; v_project uuid; v_status text; v_sha text; v_id uuid;
begin
  v_resp := replay(p_request_id); if v_resp is not null then return v_resp; end if;
  select project_id, status, content_sha256 into v_project, v_status, v_sha from package_revisions where id = p_revision;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if not is_current_member(v_project, p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;
  if v_status in ('approved', 'superseded') then raise exception 'ERR_STALE: revision already decided' using errcode = 'P0001'; end if;
  if not is_admitted(p_human) then raise exception 'ERR_UNPROCESSABLE: contributor must be an admitted user (agent identity is not attribution)' using errcode = 'P0001'; end if;
  insert into contributions (revision_id, project_id, human_id, kind, agent_label, subject_sha256, created_by) values (p_revision, v_project, p_human, p_kind, p_agent_label, v_sha, p_actor) returning id into v_id;
  return log_and_return(p_request_id, 'declare_contribution', p_actor, jsonb_build_object('status', 'declared', 'contribution_id', v_id));
end $$;

create or replace function mark_ready(p_revision uuid, p_subject_sha256 text, p_actor uuid, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; v_project uuid; v_status text; v_sha text; v_content jsonb; v_block jsonb;
begin
  v_resp := replay(p_request_id); if v_resp is not null then return v_resp; end if;
  select project_id, status, content_sha256, content into v_project, v_status, v_sha, v_content from package_revisions where id = p_revision for update;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if not is_current_member(v_project, p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;
  if p_subject_sha256 <> v_sha then raise exception 'ERR_STALE: subject digest does not match' using errcode = 'P0001'; end if;
  if v_status <> 'draft' then return log_and_return(p_request_id, 'mark_ready', p_actor, jsonb_build_object('status', 'unchanged', 'revision_status', v_status)); end if;
  v_block := readiness_blockers(v_content, p_revision);
  if jsonb_array_length(v_block) > 0 then
    return log_and_return(p_request_id, 'mark_ready', p_actor, jsonb_build_object('status', 'blocked', 'blockers', v_block));
  end if;
  update package_revisions set status = 'ready', ready_at = now(), ready_by = p_actor where id = p_revision;
  return log_and_return(p_request_id, 'mark_ready', p_actor, jsonb_build_object('status', 'ready', 'revision_id', p_revision, 'content_sha256', v_sha));
end $$;

-- ---------- T-GUI03-02: exact-subject review and Gate 1 ----------
create or replace function record_review(p_revision uuid, p_subject_sha256 text, p_examined text, p_findings jsonb, p_blocking integer, p_actor uuid, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; v_project uuid; v_status text; v_sha text; v_id uuid;
begin
  v_resp := replay(p_request_id); if v_resp is not null then return v_resp; end if;
  select project_id, status, content_sha256 into v_project, v_status, v_sha from package_revisions where id = p_revision;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if not is_current_member(v_project, p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;
  if is_current_approver(v_project, p_actor) then raise exception 'ERR_FORBIDDEN: the approver cannot review their own subject (C-11)' using errcode = 'P0001'; end if;
  if p_subject_sha256 <> v_sha then raise exception 'ERR_STALE: subject digest does not match' using errcode = 'P0001'; end if;
  if v_status <> 'ready' then raise exception 'ERR_UNPROCESSABLE: only a ready revision is reviewed' using errcode = 'P0001'; end if;
  if coalesce(p_examined, '') = '' then raise exception 'ERR_UNPROCESSABLE: state what was examined' using errcode = 'P0001'; end if;
  insert into reviews (revision_id, project_id, reviewer_id, subject_sha256, findings, blocking_count, examined)
    values (p_revision, v_project, p_actor, v_sha, coalesce(p_findings, '[]'::jsonb), coalesce(p_blocking, 0), p_examined) returning id into v_id;
  return log_and_return(p_request_id, 'record_review', p_actor, jsonb_build_object('status', 'reviewed', 'review_id', v_id, 'blocking_count', coalesce(p_blocking, 0)));
end $$;

-- Gate 1: one immutable verdict; predecessor superseded atomically; all checks at commit under the package lock (C-14, AC-18).
create or replace function gate1_approve(p_revision uuid, p_subject_sha256 text, p_actor uuid, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; v_project uuid; v_package uuid; v_status text; v_sha text; v_pred uuid; v_current uuid; v_dec uuid; v_existing record;
begin
  v_resp := replay(p_request_id); if v_resp is not null then return v_resp; end if;
  select r.project_id, r.package_id, r.status, r.content_sha256, r.predecessor_id into v_project, v_package, v_status, v_sha, v_pred from package_revisions r where r.id = p_revision;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  perform 1 from packages where id = v_package for update;                       -- serializes concurrent decisions on this package
  select current_approved_revision into v_current from packages where id = v_package;
  select status into v_status from package_revisions where id = p_revision;      -- re-read under lock

  select * into v_existing from decisions where revision_id = p_revision and gate = 1;
  if found then                                                                   -- idempotent replay returns the existing decision (409 at the API)
    return log_and_return(p_request_id, 'gate1_approve', p_actor, jsonb_build_object('status', 'already_decided', 'decision_id', v_existing.id, 'verdict', v_existing.verdict, 'actor_id', v_existing.actor_id, 'decided_at', v_existing.decided_at));
  end if;
  if not is_current_approver(v_project, p_actor) then raise exception 'ERR_FORBIDDEN: not the current designated approver' using errcode = 'P0001'; end if;
  if p_subject_sha256 <> v_sha then raise exception 'ERR_STALE: subject digest does not match' using errcode = 'P0001'; end if;
  if v_status <> 'ready' then raise exception 'ERR_UNPROCESSABLE: revision is not ready (status %)', v_status using errcode = 'P0001'; end if;
  if v_current is not null and v_pred is distinct from v_current then
    raise exception 'ERR_STALE: a newer approved revision exists; this revision does not build on it' using errcode = 'P0001';
  end if;
  if exists (select 1 from contributions where revision_id = p_revision and human_id = p_actor)
     and not exists (select 1 from reviews rv where rv.revision_id = p_revision and rv.subject_sha256 = v_sha and rv.reviewer_id <> p_actor) then
    raise exception 'ERR_UNPROCESSABLE: review required — the approver contributed to this subject (C-11)' using errcode = 'P0001';
  end if;
  if exists (select 1 from reviews where revision_id = p_revision and subject_sha256 = v_sha and blocking_count > 0) then
    raise exception 'ERR_UNPROCESSABLE: blocking findings recorded' using errcode = 'P0001';
  end if;

  insert into decisions (project_id, package_id, revision_id, gate, verdict, subject_sha256, actor_id, request_id)
    values (v_project, v_package, p_revision, 1, 'approve', v_sha, p_actor, p_request_id) returning id into v_dec;
  if v_current is not null then update package_revisions set status = 'superseded' where id = v_current; end if;
  update package_revisions set status = 'approved' where id = p_revision;
  update packages set current_approved_revision = p_revision where id = v_package;
  return log_and_return(p_request_id, 'gate1_approve', p_actor, jsonb_build_object('status', 'approved', 'decision_id', v_dec, 'revision_id', p_revision, 'subject_sha256', v_sha, 'superseded_revision_id', v_current));
end $$;

-- ---------- T-GUI03-03: authorization (A only) and progress (members), two independent histories ----------
create or replace function set_authorization(p_package uuid, p_state text, p_reason text, p_actor uuid, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; v_project uuid;
begin
  v_resp := replay(p_request_id); if v_resp is not null then return v_resp; end if;
  select project_id into v_project from packages where id = p_package;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if not is_current_approver(v_project, p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;
  if p_state not in ('active', 'paused') then raise exception 'ERR_UNPROCESSABLE: state must be active or paused' using errcode = 'P0001'; end if;
  insert into authorizations (package_id, project_id, state, reason, created_by) values (p_package, v_project, p_state, p_reason, p_actor);
  return log_and_return(p_request_id, 'set_authorization', p_actor, jsonb_build_object('status', p_state, 'package_id', p_package));
end $$;

create or replace function current_authorization(p_package uuid) returns text language sql stable security definer set search_path = public as $$
  select state from authorizations where package_id = p_package order by created_at desc, id desc limit 1;
$$;

create or replace function report_progress(p_package uuid, p_revision uuid, p_task_ref text, p_status text, p_note text, p_actor uuid, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; v_project uuid; v_id uuid;
begin
  v_resp := replay(p_request_id); if v_resp is not null then return v_resp; end if;
  select project_id into v_project from packages where id = p_package;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if not is_current_member(v_project, p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;
  insert into progress_reports (package_id, revision_id, project_id, task_ref, status, note, created_by) values (p_package, p_revision, v_project, p_task_ref, p_status, p_note, p_actor) returning id into v_id;
  return log_and_return(p_request_id, 'report_progress', p_actor, jsonb_build_object('status', 'reported', 'report_id', v_id));
end $$;

revoke all on function create_package(uuid, text, uuid, uuid) from public;
revoke all on function create_revision(uuid, uuid, jsonb, uuid, uuid) from public;
revoke all on function declare_contribution(uuid, uuid, text, text, uuid, uuid) from public;
revoke all on function mark_ready(uuid, text, uuid, uuid) from public;
revoke all on function record_review(uuid, text, text, jsonb, integer, uuid, uuid) from public;
revoke all on function gate1_approve(uuid, text, uuid, uuid) from public;
revoke all on function set_authorization(uuid, text, text, uuid, uuid) from public;
revoke all on function report_progress(uuid, uuid, text, text, text, uuid, uuid) from public;
