-- CyberOS SDD — schema v0, part 13: role GOD and recorded overrides (T-GOD-01).
-- Source: baseline v0.2 §3 and D-026 (DEC-046); constitution v0.2 C-05a, C-32 (DEC-047); spec v0.2 §2 actor G and matrix rows
-- "Grant/revoke GOD" (S only) and "Record GOD override" (G only), REQ-ACC-05, REQ-J05-04, AC-34, AC-35; tasks §16 T-GOD-01.
-- Gate 1 package a04a9795 (DEC-051). This part records roles and overrides only; the gate functions start honouring an
-- override in T-GOD-02. Authority model unchanged: callable by service_role from server code only (0011/0012 defaults).

-- ---------- holders (one or more humans; Stephen first; granted and revoked only by S — DEC-045) ----------
create table if not exists god_holders (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references users(id),
  effective_from timestamptz not null default now(),
  effective_to   timestamptz,
  granted_by     uuid not null references users(id),
  revoked_by     uuid references users(id),
  created_at     timestamptz not null default now()
);
create index if not exists god_holders_current_idx on god_holders (user_id) where effective_to is null;
alter table god_holders enable row level security;
create policy god_holders_self_read on god_holders for select using (user_id = auth.uid());

create or replace function is_current_god(p_user uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from god_holders where user_id = p_user and effective_to is null) and is_admitted(p_user);
$$;

-- ---------- overrides: append-only, visible to project members (C-32: explicit, recorded, immutable, displayed) ----------
-- Closed list of PROCESS rules (C-32). Integrity rules (C-07, C-08, C-14, C-17, C-30) are not in the list and never will be.
create or replace function override_rules() returns text[] language sql immutable as $$
  select array['C-10', 'C-11', 'C-12', 'C-26', 'C-06-membership'];
$$;

create table if not exists overrides (
  id             uuid primary key default gen_random_uuid(),
  project_id     uuid not null references projects(id),
  rule_id        text not null,
  subject_kind   text not null check (subject_kind in ('revision', 'delivery')),
  subject_id     uuid not null,
  subject_sha256 text not null,
  actor_id       uuid not null references users(id),     -- the individual holder (C-05a); never a service identity
  rationale      text not null,
  created_at     timestamptz not null default now(),
  request_id     uuid not null unique,
  constraint overrides_rule_in_closed_list check (rule_id = any (override_rules()))
);
create index if not exists overrides_subject_idx on overrides (subject_kind, subject_id);
create index if not exists overrides_project_idx on overrides (project_id, created_at desc);
alter table overrides enable row level security;
create policy overrides_member_read on overrides for select using (is_current_member(project_id, auth.uid()));

-- Immutable: no update, no delete — not even by the service role (C-32 "immutable", C-14 history is never rewritten).
create or replace function overrides_immutable() returns trigger language plpgsql as $$
begin raise exception 'ERR_FORBIDDEN: overrides are append-only (C-32)' using errcode = 'P0001'; end $$;
drop trigger if exists overrides_no_update on overrides;
create trigger overrides_no_update before update or delete on overrides for each row execute function overrides_immutable();

-- ---------- S grants / revokes GOD (REQ-ACC-05) ----------
create or replace function grant_god(p_user uuid, p_actor uuid, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; v_id uuid;
begin
  v_resp := replay(p_request_id); if v_resp is not null then return v_resp; end if;
  if not is_org_admin(p_actor) then raise exception 'ERR_FORBIDDEN: only S grants GOD (DEC-045)' using errcode = 'P0001'; end if;
  if not is_admitted(p_user) then raise exception 'ERR_UNPROCESSABLE: holder must be an admitted human user' using errcode = 'P0001'; end if;
  if exists (select 1 from god_holders where user_id = p_user and effective_to is null) then
    v_resp := jsonb_build_object('status', 'unchanged', 'user_id', p_user);
  else
    insert into god_holders (user_id, granted_by) values (p_user, p_actor) returning id into v_id;
    v_resp := jsonb_build_object('status', 'granted', 'user_id', p_user, 'holder_id', v_id);
  end if;
  return log_and_return(p_request_id, 'grant_god', p_actor, v_resp);
end $$;

create or replace function revoke_god(p_user uuid, p_actor uuid, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; v_n integer;
begin
  v_resp := replay(p_request_id); if v_resp is not null then return v_resp; end if;
  if not is_org_admin(p_actor) then raise exception 'ERR_FORBIDDEN: only S revokes GOD (DEC-045)' using errcode = 'P0001'; end if;
  update god_holders set effective_to = now(), revoked_by = p_actor where user_id = p_user and effective_to is null;
  get diagnostics v_n = row_count;
  -- recorded overrides are untouched by design (REQ-ACC-05): revocation governs subsequent actions only
  v_resp := jsonb_build_object('status', case when v_n > 0 then 'revoked' else 'unchanged' end, 'user_id', p_user);
  return log_and_return(p_request_id, 'revoke_god', p_actor, v_resp);
end $$;

-- ---------- G records an override (REQ-J05-04; AC-34, AC-35) ----------
-- Subject kinds: 'revision' now; 'delivery' arrives with SDD-GUI-04 (Gate 2) and is refused until then so no override
-- can be recorded against a subject the system cannot digest-check.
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
  elsif p_subject_kind = 'delivery' then
    raise exception 'ERR_UNPROCESSABLE: delivery subjects are not available until SDD-GUI-04' using errcode = 'P0001';
  else
    raise exception 'ERR_UNPROCESSABLE: subject_kind must be revision or delivery' using errcode = 'P0001';
  end if;
  insert into overrides (project_id, rule_id, subject_kind, subject_id, subject_sha256, actor_id, rationale, request_id)
    values (p_project, p_rule, p_subject_kind, p_subject_id, p_subject_sha256, p_actor, btrim(p_rationale), p_request_id) returning id into v_id;
  return log_and_return(p_request_id, 'record_override', p_actor,
    jsonb_build_object('status', 'recorded', 'override_id', v_id, 'rule_id', p_rule, 'subject_kind', p_subject_kind, 'subject_id', p_subject_id, 'subject_sha256', p_subject_sha256, 'actor_id', p_actor));
end $$;

-- Overrides of a subject or of a whole project, for the views and the GUI badges (AC-34: never silent).
create or replace function overrides_for_subject(p_kind text, p_id uuid) returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'rule_id', o.rule_id, 'subject_kind', o.subject_kind, 'subject_id', o.subject_id, 'subject_sha256', o.subject_sha256,
            'actor_id', o.actor_id, 'actor_email', u.email, 'rationale', o.rationale, 'at', o.created_at) order by o.created_at)
          from overrides o join users u on u.id = o.actor_id where o.subject_kind = p_kind and o.subject_id = p_id), '[]'::jsonb);
$$;
create or replace function overrides_for_project(p_project uuid) returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'rule_id', o.rule_id, 'subject_kind', o.subject_kind, 'subject_id', o.subject_id, 'subject_sha256', o.subject_sha256,
            'actor_id', o.actor_id, 'actor_email', u.email, 'rationale', o.rationale, 'at', o.created_at) order by o.created_at desc)
          from overrides o join users u on u.id = o.actor_id where o.project_id = p_project), '[]'::jsonb);
$$;

-- ---------- read views gain the override facts and the caller's GOD status (replaces the 0008 definitions) ----------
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
                  'override_count', (select count(*) from overrides o join package_revisions r on r.id = o.subject_id and o.subject_kind = 'revision' where r.package_id = p.id)) order by p.created_at) from packages p where p.project_id = p_project), '[]'::jsonb),
    'override_count', (select count(*) from overrides where project_id = p_project),
    'overrides', overrides_for_project(p_project));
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
                  'override_count', (select count(*) from overrides o where o.subject_kind = 'revision' and o.subject_id = r.id)) order by r.rev desc) from package_revisions r where r.package_id = p_package), '[]'::jsonb),
    'overrides', coalesce((select jsonb_agg(x order by x->>'at') from package_revisions r, jsonb_array_elements(overrides_for_subject('revision', r.id)) x where r.package_id = p_package), '[]'::jsonb),
    'progress', coalesce((select jsonb_agg(jsonb_build_object('task_ref', task_ref, 'status', status, 'note', note, 'by', created_by, 'at', created_at, 'revision_id', revision_id) order by created_at desc) from progress_reports where package_id = p_package), '[]'::jsonb),
    'exports', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'kind', kind, 'manifest_sha256', manifest_sha256, 'at', created_at, 'by', created_by) order by created_at desc) from exports where project_id = v_project), '[]'::jsonb),
    'lessons', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'text', text, 'status', status) order by created_at desc) from lessons where package_id = p_package), '[]'::jsonb));
end $$;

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
    'decisions', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'gate', gate, 'verdict', verdict, 'actor_id', actor_id, 'decided_at', decided_at, 'subject_sha256', subject_sha256)) from decisions where revision_id = p_revision), '[]'::jsonb),
    'overrides', overrides_for_subject('revision', p_revision),
    'override_rules', to_jsonb(override_rules()),
    'current_approved_revision', (select current_approved_revision from packages where id = v_package),
    'members', coalesce((select jsonb_agg(jsonb_build_object('user_id', m.user_id, 'email', u.email) order by u.email) from memberships m join users u on u.id = m.user_id where m.project_id = v_project and m.effective_to is null), '[]'::jsonb));
end $$;

-- Privileges: 0012 default privileges already make every new function service_role-only; state it for the probes (AC-35).
revoke execute on function is_current_god(uuid), override_rules(), grant_god(uuid, uuid, uuid), revoke_god(uuid, uuid, uuid),
  record_override(uuid, text, text, uuid, text, text, uuid, uuid), overrides_for_subject(text, uuid), overrides_for_project(uuid),
  project_view(uuid, uuid), package_view(uuid, uuid), revision_view(uuid, uuid) from public, anon, authenticated;
grant execute on function is_current_god(uuid), override_rules(), grant_god(uuid, uuid, uuid), revoke_god(uuid, uuid, uuid),
  record_override(uuid, text, text, uuid, text, text, uuid, uuid), overrides_for_subject(text, uuid), overrides_for_project(uuid),
  project_view(uuid, uuid), package_view(uuid, uuid), revision_view(uuid, uuid) to service_role;
revoke all on god_holders, overrides from anon;
grant select on god_holders, overrides to authenticated;   -- reads governed by RLS (self / project members)
