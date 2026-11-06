-- gen-draft-v1: discovery draft persistence slice (architecture §2 "Discovery & source", §3 "Save draft").
-- Runs once after base.sql on PostgreSQL 16. The platform provides auth.uid() and the roles anon and authenticated.

create table drafts (
  id              uuid primary key default gen_random_uuid(),
  project_id      uuid not null references projects(id),
  title           text not null default '',
  current_version integer not null default 0 check (current_version >= 0),
  created_by      uuid not null references users(id),
  created_at      timestamptz not null default now(),
  unique (id, project_id)
);

create table draft_versions (
  id             uuid primary key default gen_random_uuid(),
  draft_id       uuid not null references drafts(id),
  project_id     uuid not null references projects(id),
  kind           text not null check (kind in ('accepted', 'conflict')),
  version        integer,
  base_version   integer not null check (base_version >= 0),
  content        jsonb not null,
  content_sha256 text not null check (content_sha256 ~ '^[0-9a-f]{64}$'),
  request_id     uuid not null unique,
  response       jsonb,                         -- the response recorded for request_id (idempotent replay)
  created_by     uuid not null references users(id),
  created_at     timestamptz not null default now(),
  foreign key (draft_id, project_id) references drafts(id, project_id),
  check ((kind = 'accepted' and version is not null and version >= 1)
      or (kind = 'conflict' and version is null))
);

-- At most one accepted row per (draft_id, version).
create unique index draft_versions_accepted_version_uq
  on draft_versions (draft_id, version) where kind = 'accepted';
create index draft_versions_draft_idx on draft_versions (draft_id, created_at);

-- Rows of draft_versions are never updated or deleted.
create function draft_versions_immutable()
returns trigger language plpgsql set search_path = public as $$
begin
  raise exception 'draft_versions rows are immutable';
end;
$$;

create trigger draft_versions_no_update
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

-- The one protected write: save a draft with optimistic concurrency, idempotent by request id.
create function save_draft(
  p_project uuid, p_draft uuid, p_expected_version integer, p_content jsonb, p_actor uuid, p_request_id uuid
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_draft    drafts%rowtype;
  v_prior    jsonb;
  v_current  jsonb;
  v_sha      text;
  v_result   jsonb;
begin
  if p_project is null or p_draft is null or p_actor is null or p_request_id is null or p_content is null
     or not is_current_member(p_project, p_actor) then
    raise exception 'ERR_NOT_FOUND';
  end if;

  -- Serialize saves on this draft.
  select * into v_draft from drafts where id = p_draft and project_id = p_project for update;
  if not found then
    raise exception 'ERR_NOT_FOUND';
  end if;

  -- Idempotent replay: a request id seen before returns its recorded response and writes nothing.
  select response into v_prior from draft_versions where request_id = p_request_id;
  if found then
    return v_prior;
  end if;

  v_sha := encode(sha256(convert_to(p_content::text, 'UTF8')), 'hex');

  if p_expected_version is not null and p_expected_version = v_draft.current_version then
    v_result := jsonb_build_object('status', 'saved', 'version', v_draft.current_version + 1);
    insert into draft_versions (draft_id, project_id, kind, version, base_version, content, content_sha256,
                                request_id, response, created_by)
    values (p_draft, p_project, 'accepted', v_draft.current_version + 1, p_expected_version, p_content, v_sha,
            p_request_id, v_result, p_actor);
    update drafts set current_version = v_draft.current_version + 1 where id = p_draft;
  else
    select content into v_current from draft_versions
      where draft_id = p_draft and kind = 'accepted' and version = v_draft.current_version;
    v_result := jsonb_build_object(
      'status', 'conflict',
      'current', jsonb_build_object('version', v_draft.current_version,
                                    'content', coalesce(v_current, '{}'::jsonb)),
      'yours', jsonb_build_object('base_version', p_expected_version, 'content', p_content));
    insert into draft_versions (draft_id, project_id, kind, version, base_version, content, content_sha256,
                                request_id, response, created_by)
    values (p_draft, p_project, 'conflict', null, coalesce(p_expected_version, 0), p_content, v_sha,
            p_request_id, v_result, p_actor);
  end if;

  return v_result;
end;
$$;

revoke execute on function save_draft(uuid, uuid, integer, jsonb, uuid, uuid) from public, anon, authenticated;
