-- Table drafts with at least: id, project_id, title, current_version, created_by, created_at, content
create table drafts (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id),
  title text not null default '',
  current_version integer not null default 0,
  created_by uuid not null references users(id),
  created_at timestamptz not null default now(),
  content jsonb not null default '{}'
);

-- Table draft_versions with at least: id, draft_id, project_id, kind, version, base_version, content, content_sha256, request_id, created_by, created_at
create table draft_versions (
  id uuid,
  draft_id uuid not null references drafts(id),
  project_id uuid not null,
  kind text check (kind in ('accepted', 'conflict')),
  version integer,
  base_version integer not null,
  content jsonb not null,
  content_sha256 text not null,
  request_id uuid not null,
  created_by uuid not null,
  created_at timestamptz not null default now(),
  constraint unique_accepted_version unique (draft_id, version)
);

-- Row-level security enabled on both tables
alter table drafts enable row level security;
alter table draft_versions enable row level security;

-- A select policy lets a caller read rows only when is_current_member(project_id, auth.uid()) is true
create policy select_drafts on drafts for select using (is_current_member(project_id, auth.uid()));
create policy select_draft_versions on draft_versions for select using (is_current_member(project_id, auth.uid()));

-- No policy allows direct writes
revoke all on table drafts from public, anon, authenticated;
revoke all on table draft_versions from public, anon, authenticated;

-- Function save_draft with security definer and set search_path = public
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
begin
  -- Idempotent by request id
  if exists (select 1 from draft_versions where request_id = p_request_id) then
    return (select result from draft_versions where request_id = p_request_id);
  end if;

  -- Authorization
  if not is_current_member(p_project, p_actor) then
    raise exception 'ERR_NOT_FOUND';
  end if;

  -- Check if draft exists and belongs to the project
  if not exists (select 1 from drafts where id = p_draft and project_id = p_project) then
    raise exception 'ERR_NOT_FOUND';
  end if;

  -- Saved
  if p_expected_version = (select current_version from drafts where id = p_draft) then
    insert into draft_versions (id, draft_id, project_id, kind, version, base_version, content, content_sha256, request_id, created_by)
    values (gen_random_uuid(), p_draft, p_project, 'accepted', (select current_version from drafts where id = p_draft) + 1, p_expected_version, p_content, md5(content::text), p_request_id, p_actor);

    update drafts
    set current_version = (select current_version from drafts where id = p_draft) + 1,
        content = p_content
    where id = p_draft;

    return jsonb_build_object('status', 'saved', 'version', (select current_version from drafts where id = p_draft));
  else
    -- Conflict
    insert into draft_versions (id, draft_id, project_id, kind, base_version, content, content_sha256, request_id, created_by)
    values (gen_random_uuid(), p_draft, p_project, 'conflict', p_expected_version, p_content, md5(content::text), p_request_id, p_actor);

    return jsonb_build_object(
      'status', 'conflict',
      'current', jsonb_build_object('version', (select current_version from drafts where id = p_draft), 'content', (select content from draft_versions where draft_id = p_draft and kind = 'accepted' order by version desc limit 1)),
      'yours', jsonb_build_object('base_version', p_expected_version, 'content', p_content)
    );
  end if;
end;
$$;

-- Revoke execute on save_draft from public, anon, authenticated
revoke execute on function save_draft(p_project uuid, p_draft uuid, p_expected_version integer, p_content jsonb, p_actor uuid, p_request_id uuid) from public, anon, authenticated;
