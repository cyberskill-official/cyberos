-- CyberOS SDD — schema v0, part 3: content-addressed objects and per-retrieval access checks.
-- Source: architecture §2 (delivery & evidence: objects), §4 (attachments: every download via
-- POST /objects/:sha/access, membership re-checked, 60 s URL; tombstone only); spec §7 rule 4
-- (a removed member must not retain use of a long-lived bearer URL); AC-02. Package 2da52a92.

create table if not exists objects (
  sha256        text primary key check (sha256 ~ '^[0-9a-f]{64}$'),
  size_bytes    bigint not null check (size_bytes >= 0),
  mime          text not null,
  storage_path  text not null,                          -- evidence/<projectId>/<sha256>
  mirror_status text not null default 'pending' check (mirror_status in ('pending', 'mirrored', 'failed')),
  created_at    timestamptz not null default now(),
  created_by    uuid not null references users(id)
);

-- An object may be referenced from several projects; access is decided per (object, project).
create table if not exists object_bindings (
  id          uuid primary key default gen_random_uuid(),
  sha256      text not null references objects(sha256),
  project_id  uuid not null references projects(id),
  tombstoned_at timestamptz,                            -- delete = tombstone only during the pilot
  created_at  timestamptz not null default now(),
  created_by  uuid not null references users(id),
  unique (sha256, project_id)
);

-- Every access decision is recorded (who, what, when, allowed) — evidence for AC-02 and for incident review.
create table if not exists object_access_log (
  id         uuid primary key default gen_random_uuid(),
  sha256     text not null,
  project_id uuid,
  actor_id   uuid not null,
  allowed    boolean not null,
  reason     text not null,
  created_at timestamptz not null default now()
);

alter table objects          enable row level security;
alter table object_bindings  enable row level security;
alter table object_access_log enable row level security;
create policy objects_member_read on objects for select using (
  exists (select 1 from object_bindings b where b.sha256 = objects.sha256 and b.tombstoned_at is null and is_current_member(b.project_id, auth.uid())));
create policy object_bindings_member_read on object_bindings for select using (is_current_member(project_id, auth.uid()));
-- object_access_log: no policies => no direct access.

-- Per-retrieval authorization, called by POST /objects/:sha/access. Returns a decision (never raises, so the
-- denial is committed to object_access_log): {allowed:true, storage_path, mime, size_bytes, expires_in_seconds:60}
-- or {allowed:false, reason:'forbidden'|'not_found'}. The server signs a 60 s URL only on allowed:true (architecture §4).
create or replace function authorize_object_access(p_sha text, p_project uuid, p_actor uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_path text; v_mime text; v_size bigint;
begin
  if not is_current_member(p_project, p_actor) then
    insert into object_access_log (sha256, project_id, actor_id, allowed, reason) values (p_sha, p_project, p_actor, false, 'not a current member');
    return jsonb_build_object('allowed', false, 'reason', 'forbidden');
  end if;
  select o.storage_path, o.mime, o.size_bytes into v_path, v_mime, v_size
    from objects o join object_bindings b on b.sha256 = o.sha256
    where o.sha256 = p_sha and b.project_id = p_project and b.tombstoned_at is null;
  if not found then
    insert into object_access_log (sha256, project_id, actor_id, allowed, reason) values (p_sha, p_project, p_actor, false, 'no live binding in project');
    return jsonb_build_object('allowed', false, 'reason', 'not_found');
  end if;
  insert into object_access_log (sha256, project_id, actor_id, allowed, reason) values (p_sha, p_project, p_actor, true, 'current member');
  return jsonb_build_object('allowed', true, 'storage_path', v_path, 'mime', v_mime, 'size_bytes', v_size, 'expires_in_seconds', 60);
end $$;

-- Project-scoped record reads for the GUI (REQ-J01-01: a user sees only assigned projects) — per-call checks.
create or replace function my_projects(p_actor uuid)
returns table (project_id uuid, name text, is_approver boolean) language sql stable security definer set search_path = public as $$
  select p.id, p.name, is_current_approver(p.id, p_actor)
  from projects p where is_current_member(p.id, p_actor) order by p.created_at;
$$;

create or replace function project_drafts(p_project uuid, p_actor uuid)
returns table (draft_id uuid, title text, current_version integer, updated_at timestamptz) language plpgsql stable security definer set search_path = public as $$
begin
  if not is_current_member(p_project, p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;
  return query
    select d.id, d.title, d.current_version, coalesce(max(v.created_at), d.created_at)
    from drafts d left join draft_versions v on v.draft_id = d.id
    where d.project_id = p_project group by d.id order by 4 desc;
end $$;

revoke all on function authorize_object_access(text, uuid, uuid) from public;
revoke all on function my_projects(uuid) from public;
revoke all on function project_drafts(uuid, uuid) from public;
