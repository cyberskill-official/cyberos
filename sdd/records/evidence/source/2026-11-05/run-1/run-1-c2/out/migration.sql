-- gen-draft-v1: discovery draft persistence slice (architecture §2 "Discovery & source", §3 "Save draft").
-- Runs once, after base.sql. PostgreSQL 16.

-- Drafts: one row per draft; current_version is the latest accepted version (0 = nothing saved yet).
create table drafts (
  id              uuid primary key default gen_random_uuid(),
  project_id      uuid not null references projects(id),
  title           text not null default '',
  current_version integer not null default 0 check (current_version >= 0),
  created_by      uuid not null references users(id),
  created_at      timestamptz not null default now(),
  unique (id, project_id)
);

-- Draft versions: append-only. Every save inserts one row: an accepted version, or a conflict row keeping the
-- caller's content. The recorded response makes a save idempotent by request id.
create table draft_versions (
  id             uuid primary key default gen_random_uuid(),
  draft_id       uuid not null,
  project_id     uuid not null references projects(id),
  kind           text not null check (kind in ('accepted', 'conflict')),
  version        integer,
  base_version   integer not null check (base_version >= 0),
  content        jsonb not null,
  content_sha256 text not null check (content_sha256 ~ '^[0-9a-f]{64}$'),
  request_id     uuid not null unique,
  response       jsonb not null,
  created_by     uuid not null references users(id),
  created_at     timestamptz not null default now(),
  foreign key (draft_id, project_id) references drafts(id, project_id),
  constraint draft_versions_version_by_kind check (
    (kind = 'accepted' and version is not null and version >= 1) or (kind = 'conflict' and version is null)
  ),
  -- At most one accepted row per (draft_id, version); conflict rows have a null version and never collide.
  constraint draft_versions_one_accepted_per_version unique (draft_id, version)
);

create index draft_versions_draft_idx on draft_versions (draft_id, created_at);

-- Rows of draft_versions are never updated or deleted.
create function draft_versions_immutable() returns trigger
language plpgsql set search_path = public as $$
begin
  raise exception 'draft_versions rows are immutable';
end;
$$;

create trigger draft_versions_no_update_delete
  before update or delete on draft_versions
  for each row execute function draft_versions_immutable();

-- Row-level security: members read; nobody writes directly (writes go through save_draft only).
alter table drafts enable row level security;
alter table draft_versions enable row level security;

create policy drafts_select_member on drafts
  for select using (is_current_member(project_id, auth.uid()));

create policy draft_versions_select_member on draft_versions
  for select using (is_current_member(project_id, auth.uid()));

revoke insert, update, delete, truncate on drafts, draft_versions from public, anon, authenticated;

-- The one protected transition for saving a draft. Trusts p_actor, so only the server may call it.
create function save_draft(
  p_project          uuid,
  p_draft            uuid,
  p_expected_version integer,
  p_content          jsonb,
  p_actor            uuid,
  p_request_id       uuid
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_draft    drafts%rowtype;
  v_prior    draft_versions%rowtype;
  v_current  jsonb;
  v_version  integer;
  v_response jsonb;
  v_sha      text;
begin
  if p_project is null or p_draft is null or p_actor is null or p_request_id is null then
    raise exception 'ERR_NOT_FOUND';
  end if;

  -- Authorization: an admitted, current member of the project only.
  if not coalesce(is_current_member(p_project, p_actor), false) then
    raise exception 'ERR_NOT_FOUND';
  end if;

  -- Serialize concurrent saves on this draft.
  select * into v_draft from drafts where id = p_draft and project_id = p_project for update;
  if not found then
    raise exception 'ERR_NOT_FOUND';
  end if;

  -- Idempotency: a request id seen before returns its recorded response and writes nothing.
  select * into v_prior from draft_versions where request_id = p_request_id;
  if found then
    if v_prior.draft_id = p_draft and v_prior.project_id = p_project and v_prior.created_by = p_actor then
      return v_prior.response;
    end if;
    raise exception 'ERR_REQUEST_ID_REUSED';
  end if;

  if p_expected_version is null or p_expected_version < 0
     or p_content is null or jsonb_typeof(p_content) <> 'object' then
    raise exception 'ERR_UNPROCESSABLE';
  end if;

  v_sha := encode(sha256(convert_to(p_content::text, 'UTF8')), 'hex');

  if p_expected_version = v_draft.current_version then
    v_version := v_draft.current_version + 1;
    v_response := jsonb_build_object('status', 'saved', 'version', v_version);

    insert into draft_versions (draft_id, project_id, kind, version, base_version, content, content_sha256,
                                request_id, response, created_by)
    values (p_draft, p_project, 'accepted', v_version, p_expected_version, p_content, v_sha,
            p_request_id, v_response, p_actor);

    update drafts set current_version = v_version where id = p_draft;
    return v_response;
  end if;

  -- Conflict: keep the caller's content as its own row; overwrite nothing.
  select content into v_current from draft_versions
   where draft_id = p_draft and kind = 'accepted' and version = v_draft.current_version;

  v_response := jsonb_build_object(
    'status', 'conflict',
    'current', jsonb_build_object('version', v_draft.current_version, 'content', coalesce(v_current, '{}'::jsonb)),
    'yours', jsonb_build_object('base_version', p_expected_version, 'content', p_content)
  );

  insert into draft_versions (draft_id, project_id, kind, version, base_version, content, content_sha256,
                              request_id, response, created_by)
  values (p_draft, p_project, 'conflict', null, p_expected_version, p_content, v_sha,
          p_request_id, v_response, p_actor);

  return v_response;
end;
$$;

revoke execute on function save_draft(uuid, uuid, integer, jsonb, uuid, uuid) from public, anon, authenticated;
revoke execute on function draft_versions_immutable() from public, anon, authenticated;
