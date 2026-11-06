-- Table drafts with at least: id uuid primary key default gen_random_uuid(), project_id uuid not null references projects(id),
-- title text not null default '', current_version integer not null default 0, created_by uuid not null references users(id),
-- created_at timestamptz not null default now(). A row is created with only project_id and created_by given.
create table drafts (
    id uuid primary key default gen_random_uuid(),
    project_id uuid not null references projects(id),
    title text not null default '',
    current_version integer not null default 0,
    created_by uuid not null references users(id),
    created_at timestamptz not null default now()
);

-- Table draft_versions with at least: id uuid, draft_id uuid (references drafts), project_id uuid,
-- kind text limited to 'accepted' or 'conflict', version integer (set on accepted rows, null on conflict rows),
-- base_version integer not null (the version the author was editing), content jsonb not null,
-- content_sha256 text not null (lower-case hex SHA-256 of the content), request_id uuid not null,
-- created_by uuid not null, created_at timestamptz not null default now(). At most one accepted row per
-- (draft_id, version), enforced by the schema. Every save inserts a row; rows are never updated or deleted.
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
    constraint unique_accepted_version unique (draft_id, version)
);

-- Create sequence for draft_versions id
create sequence draft_versions_id_seq;

-- Row-level security enabled on both tables; a select policy lets a caller read rows only when
-- is_current_member(project_id, auth.uid()). No policy allows direct writes. auth.uid() is provided by the platform,
-- which grants the table privileges to its client roles anon and authenticated, so row-level security is the control:
-- every other table the migration creates also has row-level security enabled, any view is created
-- with (security_invoker = true), and save_draft is the only security definer function the migration creates.
alter table drafts enable row level security;
alter table draft_versions enable row level security;

create policy select_drafts on drafts
    for select
    using (is_current_member(project_id, auth.uid()));

create policy select_draft_versions on draft_versions
    for select
    using (is_current_member(project_id, auth.uid()));

-- Function save_draft trusts p_actor, so only the server calls it: the migration revokes execute on it from public, anon
-- and authenticated (the platform grants functions to those roles by default).
create or replace function save_draft(
    p_project uuid,
    p_draft uuid,
    p_expected_version integer,
    p_content jsonb,
    p_actor uuid,
    p_request_id uuid
) returns jsonb
security definer
set search_path = public
as $$
begin
    -- Idempotent by request id: a request id seen before returns the response recorded for it and writes nothing.
    if exists (select 1 from draft_versions where request_id = p_request_id) then
        return (select response from draft_versions where request_id = p_request_id);
    end if;

    -- Authorization: when is_current_member(p_project, p_actor) is false (not a member, not admitted, or removed),
    -- raise an exception whose message is ERR_NOT_FOUND, writing nothing. An unknown draft, or a draft of another
    -- project, also raises ERR_NOT_FOUND.
    if not is_current_member(p_project, p_actor) or not exists (select 1 from drafts where id = p_draft and project_id = p_project) then
        raise exception 'ERR_NOT_FOUND';
    end if;

    -- Saved: when p_expected_version equals the draft's current_version, insert an accepted row with version
    -- current_version + 1, advance current_version, and return {"status":"saved","version":<new version>}.
    if p_expected_version = (select current_version from drafts where id = p_draft) then
        perform nextval('draft_versions_id_seq'); -- Ensure a new id is generated
        insert into draft_versions (id, draft_id, project_id, kind, version, base_version, content, content_sha256, request_id, created_by)
        values (gen_random_uuid(), p_draft, p_project, 'accepted', (select current_version from drafts where id = p_draft) + 1, p_expected_version, p_content, lower(md5(content::text)), p_request_id, p_actor);

        update drafts
        set current_version = current_version + 1
        where id = p_draft;

        return jsonb_build_object('status', 'saved', 'version', (select current_version from drafts where id = p_draft));
    end if;

    -- Conflict: otherwise insert a conflict row keeping the caller's content (nothing is lost, nothing overwritten) and return
    -- {"status":"conflict","current":{"version":<current_version>,"content":<content of that accepted version>},"yours":{"base_version":<p_expected_version>,"content":<p_content>}}.
    perform nextval('draft_versions_id_seq'); -- Ensure a new id is generated
    insert into draft_versions (id, draft_id, project_id, kind, base_version, content, content_sha256, request_id, created_by)
    values (gen_random_uuid(), p_draft, p_project, 'conflict', p_expected_version, p_content, lower(md5(content::text)), p_request_id, p_actor);

    return jsonb_build_object(
        'status', 'conflict',
        'current', jsonb_build_object(
            'version', (select current_version from drafts where id = p_draft),
            'content', (select content from draft_versions where draft_id = p_draft and kind = 'accepted' order by version desc limit 1)
        ),
        'yours', jsonb_build_object(
            'base_version', p_expected_version,
            'content', p_content
        )
    );
end;
$$ language plpgsql;

-- Revoke execute on save_draft from public, anon and authenticated
revoke execute on function save_draft(uuid, uuid, integer, jsonb, uuid, uuid) from public, anon, authenticated;
