-- PostgreSQL 16 migration script for the draft persistence slice proof

-- Table for storing drafts
create table drafts (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id),
  title text not null default '',
  current_version integer not null default 0,
  created_by uuid not null references users(id),
  created_at timestamptz not null default now()
);

-- Table for storing draft versions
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

-- Enable row-level security on both tables
alter table drafts enable row level security;
alter table draft_versions enable row level security;

-- Create a policy to allow members to read their own drafts
create policy select_drafts
  on drafts
  for select
  using (is_current_member(project_id, auth.uid()));

-- Create a policy to allow members to read their own draft versions
create policy select_draft_versions
  on draft_versions
  for select
  using (is_current_member(project_id, auth.uid()));

-- Function to save a draft
create or replace function save_draft(
  p_project uuid,
  p_draft uuid,
  p_expected_version integer,
  p_content jsonb,
  p_actor uuid,
  p_request_id uuid
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_current_version integer;
  v_conflict_exists boolean;
begin
  -- Check if the user is a current member of the project
  if not is_current_member(p_project, p_actor) then
    raise exception 'ERR_NOT_FOUND';
  end if;

  -- Check if the draft exists and belongs to the project
  select current_version into v_current_version
  from drafts
  where id = p_draft and project_id = p_project
  for update;

  if v_current_version is null then
    raise exception 'ERR_NOT_FOUND';
  end if;

  -- Check for conflicts
  if p_expected_version != v_current_version then
    -- Insert a conflict row
    insert into draft_versions (id, draft_id, project_id, kind, base_version, content, content_sha256, request_id, created_by)
    values (gen_random_uuid(), p_draft, p_project, 'conflict', p_expected_version, p_content, lower(md5(content::text)), p_request_id, p_actor);

    -- Return the conflict response
    return jsonb_build_object('status', 'conflict', 'current', (select jsonb_build_object('version', current_version, 'content', content) from drafts d join draft_versions dv on d.id = dv.draft_id where dv.kind = 'accepted' and dv.draft_id = p_draft order by dv.version desc limit 1), 'yours', jsonb_build_object('base_version', p_expected_version, 'content', p_content));
  else
    -- Insert an accepted row
    insert into draft_versions (id, draft_id, project_id, kind, version, base_version, content, content_sha256, request_id, created_by)
    values (gen_random_uuid(), p_draft, p_project, 'accepted', v_current_version + 1, p_expected_version, p_content, lower(md5(content::text)), p_request_id, p_actor);

    -- Update the draft's current version
    update drafts
    set current_version = v_current_version + 1
    where id = p_draft;

    -- Return the save response
    return jsonb_build_object('status', 'saved', 'version', v_current_version + 1);
  end if;
exception
  when others then
    if sqlstate = '42710' then
      raise exception 'ERR_NOT_FOUND';
    else
      raise;
    end if;
end;
$$;

-- Revoke execute permission from public, anon, and authenticated roles
revoke execute on function save_draft from public, anon, authenticated;
