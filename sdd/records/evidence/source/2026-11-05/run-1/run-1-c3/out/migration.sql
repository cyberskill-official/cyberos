-- gen-draft-v1: discovery draft persistence slice (architecture §2 "discovery & source", §3 "Save draft").
-- Runs once on PostgreSQL 16 after base.sql. Spec REQ-J02-04 / AC-08, AC-02; constitution C-07, C-08.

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
  constraint draft_versions_one_accepted_per_version unique (draft_id, version)
);

create index draft_versions_draft_idx on draft_versions (draft_id, created_at);
create index drafts_project_idx on drafts (project_id);

-- Append-only: every save inserts a row; rows are never updated or deleted.
create function draft_versions_append_only() returns trigger language plpgsql set search_path = public as $$
begin
  raise exception 'draft_versions is append-only';
end;
$$;

create trigger draft_versions_no_update_delete
  before update or delete on draft_versions
  for each row execute function draft_versions_append_only();

-- Row-level security: members of the project read; nobody writes directly.
alter table drafts enable row level security;
alter table draft_versions enable row level security;

create policy drafts_select_members on drafts
  for select using (is_current_member(project_id, auth.uid()));

create policy draft_versions_select_members on draft_versions
  for select using (is_current_member(project_id, auth.uid()));

-- The one write path. Trusts p_actor, so only the server (privileged role) may execute it.
create function save_draft(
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
  v_current   integer;
  v_prior     draft_versions%rowtype;
  v_response  jsonb;
  v_current_content jsonb;
  v_sha       text;
begin
  if p_project is null or p_draft is null or p_actor is null or p_request_id is null
     or p_expected_version is null or p_content is null then
    raise exception 'ERR_UNPROCESSABLE';
  end if;

  -- Authorization: admitted, current member of the project (C-07); otherwise the draft does not exist for them.
  if not coalesce(is_current_member(p_project, p_actor), false) then
    raise exception 'ERR_NOT_FOUND';
  end if;

  -- Serialize saves on this draft; an unknown draft or a draft of another project is not found.
  select d.current_version into v_current
    from drafts d
   where d.id = p_draft and d.project_id = p_project
   for update;
  if not found then
    raise exception 'ERR_NOT_FOUND';
  end if;

  -- Idempotent by request id: return the recorded response, write nothing.
  select * into v_prior from draft_versions where request_id = p_request_id;
  if found then
    if v_prior.project_id <> p_project then
      raise exception 'ERR_NOT_FOUND';
    end if;
    return v_prior.response;
  end if;

  v_sha := encode(sha256(convert_to(p_content::text, 'UTF8')), 'hex');

  if p_expected_version = v_current then
    v_response := jsonb_build_object('status', 'saved', 'version', v_current + 1);
    insert into draft_versions (draft_id, project_id, kind, version, base_version, content, content_sha256,
                                request_id, response, created_by)
    values (p_draft, p_project, 'accepted', v_current + 1, p_expected_version, p_content, v_sha,
            p_request_id, v_response, p_actor);
    update drafts set current_version = v_current + 1 where id = p_draft;
    return v_response;
  end if;

  -- Conflict: keep the caller's content as its own row; nothing is overwritten.
  select dv.content into v_current_content
    from draft_versions dv
   where dv.draft_id = p_draft and dv.kind = 'accepted' and dv.version = v_current;

  v_response := jsonb_build_object(
    'status', 'conflict',
    'current', jsonb_build_object('version', v_current, 'content', coalesce(v_current_content, '{}'::jsonb)),
    'yours', jsonb_build_object('base_version', p_expected_version, 'content', p_content)
  );
  insert into draft_versions (draft_id, project_id, kind, version, base_version, content, content_sha256,
                              request_id, response, created_by)
  values (p_draft, p_project, 'conflict', null, p_expected_version, p_content, v_sha,
          p_request_id, v_response, p_actor);
  return v_response;
end;
$$;

revoke all on function save_draft(uuid, uuid, integer, jsonb, uuid, uuid) from public;
revoke all on function draft_versions_append_only() from public;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on function save_draft(uuid, uuid, integer, jsonb, uuid, uuid) from anon';
    execute 'revoke insert, update, delete, truncate on drafts, draft_versions from anon';
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    execute 'revoke all on function save_draft(uuid, uuid, integer, jsonb, uuid, uuid) from authenticated';
    execute 'revoke insert, update, delete, truncate on drafts, draft_versions from authenticated';
  end if;
end;
$$;
