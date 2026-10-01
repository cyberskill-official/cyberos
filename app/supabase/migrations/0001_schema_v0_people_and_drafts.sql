-- CyberOS SDD — schema v0, part 1: people & policy, discovery drafts.
-- Source: sdd/plan/architecture.md §2 (physical schema v0), §3 (protected operations API),
-- spec REQ-J02-04 (draft save with expected version; conflict keeps both), REQ-ACC / AC-02, AC-08.
-- Package 2da52a92 (DEC-039). Append-only: no physical deletes during the pilot.

-- Uses built-in gen_random_uuid() and sha256() (Postgres 13+/11+); no extension required.

-- ---------- people & policy ----------
create table if not exists users (
  id          uuid primary key,                 -- = auth.users.id
  email       text not null unique,
  display_name text,
  admitted_at timestamptz,                      -- admission is separate from authentication (T-GUI01-01)
  admitted_by uuid references users(id),
  created_at  timestamptz not null default now()
);

create table if not exists projects (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  created_at  timestamptz not null default now(),
  created_by  uuid not null references users(id)
);

create table if not exists memberships (
  id             uuid primary key default gen_random_uuid(),
  project_id     uuid not null references projects(id),
  user_id        uuid not null references users(id),
  role           text not null default 'member' check (role in ('member')),
  effective_from timestamptz not null default now(),
  effective_to   timestamptz,                   -- null = current
  created_at     timestamptz not null default now(),
  created_by     uuid not null references users(id)
);
create index if not exists memberships_current_idx on memberships (project_id, user_id) where effective_to is null;

create table if not exists approver_assignments (
  id             uuid primary key default gen_random_uuid(),
  project_id     uuid not null references projects(id),
  user_id        uuid not null references users(id),
  effective_from timestamptz not null default now(),
  effective_to   timestamptz,
  created_at     timestamptz not null default now(),
  created_by     uuid not null references users(id)
);
create unique index if not exists approver_current_uq on approver_assignments (project_id) where effective_to is null;

-- ---------- discovery drafts (proof slice, architecture §8) ----------
create table if not exists drafts (
  id              uuid primary key default gen_random_uuid(),
  project_id      uuid not null references projects(id),
  title           text not null default '',
  current_version integer not null default 0,
  created_at      timestamptz not null default now(),
  created_by      uuid not null references users(id)
);

-- Every save inserts a row. kind = 'accepted' advances current_version; kind = 'conflict' keeps the
-- losing contribution (REQ-J02-04: conflict keeps both rows). Rows are immutable.
create table if not exists draft_versions (
  id             uuid primary key default gen_random_uuid(),
  draft_id       uuid not null references drafts(id),
  project_id     uuid not null references projects(id),
  kind           text not null check (kind in ('accepted', 'conflict')),
  version        integer,                        -- set for accepted rows
  base_version   integer not null,               -- the version the author was editing
  content        jsonb not null,
  content_sha256 text not null,
  request_id     uuid not null,
  created_at     timestamptz not null default now(),
  created_by     uuid not null references users(id)
);
create unique index if not exists draft_versions_accepted_uq on draft_versions (draft_id, version) where kind = 'accepted';
create index if not exists draft_versions_draft_idx on draft_versions (draft_id, created_at);

-- Idempotent replay of protected operations (architecture §3: requestId on every request).
create table if not exists request_log (
  request_id uuid primary key,
  operation  text not null,
  actor_id   uuid not null,
  response   jsonb not null,
  created_at timestamptz not null default now()
);

-- ---------- helpers ----------
create or replace function is_current_member(p_project uuid, p_user uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from memberships m
    join users u on u.id = m.user_id
    where m.project_id = p_project and m.user_id = p_user
      and m.effective_to is null and u.admitted_at is not null
  );
$$;

create or replace function canonical_sha256(p jsonb)
returns text language sql immutable as $$
  select encode(sha256(convert_to(p::text, 'UTF8')), 'hex');
$$;

-- ---------- transition: save_draft (REQ-J02-04, AC-08) ----------
-- Returns jsonb: {status:'saved', version} | {status:'conflict', current:{version,content}, yours:{base_version,content}}
-- Raises ERR_FORBIDDEN (-> 403) for non-members / non-admitted / actor mismatch; ERR_NOT_FOUND (-> 404).
create or replace function save_draft(
  p_project uuid, p_draft uuid, p_expected_version integer, p_content jsonb, p_actor uuid, p_request_id uuid
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_current integer;
  v_current_content jsonb;
  v_sha text;
  v_resp jsonb;
begin
  -- idempotent replay
  select response into v_resp from request_log where request_id = p_request_id;
  if found then return v_resp; end if;

  if not is_current_member(p_project, p_actor) then
    raise exception 'ERR_FORBIDDEN' using errcode = 'P0001';
  end if;

  select current_version into v_current from drafts where id = p_draft and project_id = p_project for update;
  if not found then
    raise exception 'ERR_NOT_FOUND' using errcode = 'P0002';
  end if;

  v_sha := canonical_sha256(p_content);

  if p_expected_version = v_current then
    insert into draft_versions (draft_id, project_id, kind, version, base_version, content, content_sha256, request_id, created_by)
      values (p_draft, p_project, 'accepted', v_current + 1, p_expected_version, p_content, v_sha, p_request_id, p_actor);
    update drafts set current_version = v_current + 1 where id = p_draft;
    v_resp := jsonb_build_object('status', 'saved', 'version', v_current + 1, 'content_sha256', v_sha);
  else
    insert into draft_versions (draft_id, project_id, kind, version, base_version, content, content_sha256, request_id, created_by)
      values (p_draft, p_project, 'conflict', null, p_expected_version, p_content, v_sha, p_request_id, p_actor);
    select content into v_current_content from draft_versions
      where draft_id = p_draft and kind = 'accepted' and version = v_current;
    v_resp := jsonb_build_object(
      'status', 'conflict',
      'current', jsonb_build_object('version', v_current, 'content', coalesce(v_current_content, '{}'::jsonb)),
      'yours',   jsonb_build_object('base_version', p_expected_version, 'content', p_content, 'content_sha256', v_sha));
  end if;

  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'save_draft', p_actor, v_resp);
  return v_resp;
end $$;

create or replace function create_draft(p_project uuid, p_title text, p_actor uuid, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_resp jsonb;
begin
  select response into v_resp from request_log where request_id = p_request_id;
  if found then return v_resp; end if;
  if not is_current_member(p_project, p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;
  insert into drafts (project_id, title, created_by) values (p_project, p_title, p_actor) returning id into v_id;
  v_resp := jsonb_build_object('status', 'created', 'draft_id', v_id, 'version', 0);
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'create_draft', p_actor, v_resp);
  return v_resp;
end $$;

-- ---------- RLS: member-scoped reads; no direct writes (writes only via the functions above) ----------
alter table users               enable row level security;
alter table projects            enable row level security;
alter table memberships         enable row level security;
alter table approver_assignments enable row level security;
alter table drafts              enable row level security;
alter table draft_versions      enable row level security;
alter table request_log         enable row level security;

create policy users_self_read on users for select using (id = auth.uid());
create policy projects_member_read on projects for select using (is_current_member(id, auth.uid()));
create policy memberships_member_read on memberships for select using (is_current_member(project_id, auth.uid()));
create policy approver_member_read on approver_assignments for select using (is_current_member(project_id, auth.uid()));
create policy drafts_member_read on drafts for select using (is_current_member(project_id, auth.uid()));
create policy draft_versions_member_read on draft_versions for select using (is_current_member(project_id, auth.uid()));
-- request_log: no policies => no direct access.

-- Functions are callable by authenticated users; authority is checked inside.
revoke all on function save_draft(uuid, uuid, integer, jsonb, uuid, uuid) from public;
revoke all on function create_draft(uuid, text, uuid, uuid) from public;
