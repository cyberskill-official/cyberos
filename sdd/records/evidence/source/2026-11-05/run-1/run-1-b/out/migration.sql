-- PostgreSQL 16 migration script for the discovery draft persistence slice
-- Runs once after base.sql

-- Create drafts table
create table drafts (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id),
  title text not null default '',
  current_version integer not null default 0,
  created_by uuid not null references users(id),
  created_at timestamptz not null default now()
);

-- Create draft_versions table
create table draft_versions (
  id uuid,
  draft_id uuid references drafts(id),
  project_id uuid,
  kind text check (kind in ('accepted', 'conflict')),
  version integer,
  base_version integer not null,
  content jsonb not null,
  content_sha256 text not null,
  request_id uuid not null,
  created_by uuid not null,
  created_at timestamptz not null default now(),
  unique (draft_id, version)
);

-- Enable row-level security
alter table drafts enable row level security;
alter table draft_versions enable row level security;

-- Create select policy for row-level security
create policy select_drafts on drafts
  for select
  using (is_current_member(project_id, auth.uid()));

create policy select_draft_versions on draft_versions
  for select
  using (is_current_member(project_id, auth.uid()));

-- Create save_draft function
create or replace function save_draft(
  p_project uuid,
  p_draft uuid,
  p_expected_version integer,
  p_content jsonb,
  p_actor uuid,
  p_request_id uuid
) returns jsonb
language sql
security definer
set search_path = public
as $$
declare
  existing_version integer;
  new_version integer;
  conflict_row draft_versions;
begin
  -- Check if the request id has been seen before
  if exists (select 1 from draft_versions where request_id = p_request_id) then
    return (select result from draft_versions where request_id = p_request_id);
  end if;

  -- Check authorization
  if not is_current_member(p_project, p_actor) then
    raise exception 'ERR_NOT_FOUND';
  end if;

  -- Check if the draft exists and belongs to the project
  select current_version into existing_version
  from drafts
  where id = p_draft and project_id = p_project;

  if existing_version is null then
    raise exception 'ERR_NOT_FOUND';
  end if;

  -- Save the draft
  if p_expected_version = existing_version then
    new_version := existing_version + 1;
    insert into draft_versions (id, draft_id, project_id, kind, version, base_version, content, content_sha256, request_id, created_by)
    values (gen_random_uuid(), p_draft, p_project, 'accepted', new_version, p_expected_version, p_content, md5(content::text), p_request_id, p_actor);

    update drafts
    set current_version = new_version
    where id = p_draft;

    return jsonb_build_object('status', 'saved', 'version', new_version);
  else
    -- Conflict
    insert into draft_versions (id, draft_id, project_id, kind, version, base_version, content, content_sha256, request_id, created_by)
    values (gen_random_uuid(), p_draft, p_project, 'conflict', null, p_expected_version, p_content, md5(content::text), p_request_id, p_actor);

    return jsonb_build_object(
      'status', 'conflict',
      'current', (select jsonb_build_object('version', current_version, 'content', content) from draft_versions where draft_id = p_draft and kind = 'accepted' order by version desc limit 1),
      'yours', jsonb_build_object('base_version', p_expected_version, 'content', p_content)
    );
  end if;
end;
$$;

-- Revoke execute on save_draft from public, anon, and authenticated
revoke execute on function save_draft(p_project uuid, p_draft uuid, p_expected_version integer, p_content jsonb, p_actor uuid, p_request_id uuid) from public, anon, authenticated;
