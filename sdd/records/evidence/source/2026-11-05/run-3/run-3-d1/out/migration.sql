-- gen-draft-v2: discovery draft persistence slice (architecture §2 "Discovery & source", §3 "Save draft"; spec J-02,
-- REQ-J02-04, §6 "Save discovery/source draft", §13 "Save conflict"; constitution C-07, C-08). Runs once after base.sql.

-- Drafts: one row per discovery/source draft; current_version is the latest accepted version (0 = nothing saved yet).
create table drafts (
  id              uuid primary key default gen_random_uuid(),
  project_id      uuid not null references projects(id),
  title           text not null default '',
  current_version integer not null default 0 check (current_version >= 0),
  created_by      uuid not null references users(id),
  created_at      timestamptz not null default now()
);
create index drafts_project_idx on drafts (project_id);

-- Every save, accepted or conflicting, is one immutable row: nothing is lost, nothing overwritten.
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
  response       jsonb,                                  -- the response recorded for request_id (idempotent replay)
  created_by     uuid not null references users(id),
  created_at     timestamptz not null default now(),
  constraint draft_versions_version_by_kind check (
    (kind = 'accepted' and version is not null and version >= 1) or (kind = 'conflict' and version is null)
  )
);
-- At most one accepted row per (draft_id, version).
create unique index draft_versions_accepted_version_uq on draft_versions (draft_id, version) where kind = 'accepted';
create index draft_versions_draft_idx on draft_versions (draft_id, created_at);
create index draft_versions_project_idx on draft_versions (project_id);

-- Rows are never updated or deleted, whoever the caller is (privileged roles bypass RLS, not triggers).
create function draft_versions_immutable() returns trigger language plpgsql set search_path = public as $$
begin
  raise exception 'draft_versions rows are immutable';
end;
$$;
create trigger draft_versions_no_update before update or delete on draft_versions
  for each row execute function draft_versions_immutable();
create trigger draft_versions_no_truncate before truncate on draft_versions
  for each statement execute function draft_versions_immutable();

-- Row-level security: members of the project read; no policy allows direct writes (C-07).
alter table drafts enable row level security;
alter table draft_versions enable row level security;

create policy drafts_select_members on drafts
  for select using (is_current_member(project_id, auth.uid()));
create policy draft_versions_select_members on draft_versions
  for select using (is_current_member(project_id, auth.uid()));

-- The one write path. Trusts p_actor (the server supplies the session's user), so only the server may call it.
create function save_draft(
  p_project          uuid,
  p_draft            uuid,
  p_expected_version integer,
  p_content          jsonb,
  p_actor            uuid,
  p_request_id       uuid
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_recorded jsonb;
  v_draft    drafts%rowtype;
  v_current  jsonb;
  v_sha      text;
  v_response jsonb;
begin
  if p_request_id is null or p_actor is null or p_project is null or p_draft is null then
    raise exception 'ERR_NOT_FOUND';
  end if;

  -- Idempotent by request id: a request seen before returns its recorded response and writes nothing.
  select dv.response into v_recorded from draft_versions dv where dv.request_id = p_request_id;
  if found then
    return v_recorded;
  end if;

  -- Authorization: admitted, current member of the project (not a member, not admitted, removed -> not found).
  if not coalesce(is_current_member(p_project, p_actor), false) then
    raise exception 'ERR_NOT_FOUND';
  end if;

  -- Serialize concurrent saves on this draft; an unknown draft or another project's draft is not found.
  select * into v_draft from drafts d where d.id = p_draft and d.project_id = p_project for update;
  if not found then
    raise exception 'ERR_NOT_FOUND';
  end if;

  -- A concurrent duplicate of this request may have committed while we waited for the lock.
  select dv.response into v_recorded from draft_versions dv where dv.request_id = p_request_id;
  if found then
    return v_recorded;
  end if;

  if p_content is null or jsonb_typeof(p_content) <> 'object' then
    raise exception 'ERR_UNPROCESSABLE';
  end if;
  if p_expected_version is null or p_expected_version < 0 then
    raise exception 'ERR_UNPROCESSABLE';
  end if;

  v_sha := encode(sha256(convert_to(p_content::text, 'UTF8')), 'hex');

  if p_expected_version = v_draft.current_version then
    v_response := jsonb_build_object('status', 'saved', 'version', v_draft.current_version + 1);
    insert into draft_versions (draft_id, project_id, kind, version, base_version, content, content_sha256,
                                request_id, response, created_by)
    values (p_draft, p_project, 'accepted', v_draft.current_version + 1, p_expected_version, p_content, v_sha,
            p_request_id, v_response, p_actor);
    update drafts set current_version = v_draft.current_version + 1 where id = p_draft;
    return v_response;
  end if;

  -- Stale save (human or AI proposal alike, C-08): keep the caller's content as a conflict row, return both versions.
  select dv.content into v_current from draft_versions dv
   where dv.draft_id = p_draft and dv.kind = 'accepted' and dv.version = v_draft.current_version;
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

revoke execute on function save_draft(uuid, uuid, integer, jsonb, uuid, uuid) from public;
revoke execute on function save_draft(uuid, uuid, integer, jsonb, uuid, uuid) from anon;
revoke execute on function save_draft(uuid, uuid, integer, jsonb, uuid, uuid) from authenticated;
revoke execute on function draft_versions_immutable() from public;
revoke execute on function draft_versions_immutable() from anon;
revoke execute on function draft_versions_immutable() from authenticated;
