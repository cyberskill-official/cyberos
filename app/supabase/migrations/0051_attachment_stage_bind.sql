-- CyberOS SDD — schema v0, part 51: attachment stage and bind (REC-AUDIT-004 F-052; DEC-120; spec section 7 steps 1-2;
-- architecture section 4 steps 1-2; AC-15, REQ-J05-01; T-GUI04-01 "staged->bound attachments"; Gate 1 DEC-061).
-- Until now nothing in the product uploaded or bound an object: submit_delivery refused unbound attachments ("upload and bind
-- it first") and only test SQL inserted objects. The path is:
--   1. Stage: a current admitted member asks for an upload intent for (sha256, size, type) in a project. Limits: size 1 byte to
--      100 MB, a MIME allow-list. The server answers with a signed upload URL to the private bucket `evidence` at
--      evidence/<projectId>/<sha256>/<intent id> (one path per intent); the bytes go straight to storage, never
--      through a function body. A staged intent is not evidence and expires after one hour.
--   2. Bind: the server reads the uploaded bytes back, recomputes length and SHA-256, and calls bind_attachment with what it
--      measured; only an exact match with the staged intent inserts `objects` (content-addressed, write-once) and the project's
--      `object_bindings` row. Retrieval stays POST /objects/:sha/access (60 s signed URL after a membership recheck).
-- The bucket is private and its row-level policies tie reads to current membership of the project folder; no policy allows a
-- client to insert, update or delete (uploads use the server-issued signed URL; deletion is a tombstone during the pilot).
-- The storage statements run only where the Supabase Storage schema exists (staging first under DEC-120, main only under
-- DEC-066); the in-process test database provides a stand-in (app/tests/db.ts).

create table if not exists object_uploads (
  id           uuid primary key default gen_random_uuid(),
  project_id   uuid not null references projects(id),
  sha256       text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  size_bytes   bigint not null check (size_bytes between 1 and 104857600),
  mime         text not null,
  storage_path text not null,
  status       text not null default 'staged' check (status in ('staged', 'bound')),
  expires_at   timestamptz not null default now() + interval '1 hour',
  bound_at     timestamptz,
  request_id   uuid not null unique,
  created_at   timestamptz not null default now(),
  created_by   uuid not null references users(id)
);
create index if not exists object_uploads_project on object_uploads (project_id, sha256);
-- Read and written only through the functions below (service role); no client privilege, no policy.
alter table object_uploads enable row level security;

-- The types an evidence attachment may have (architecture section 4: MIME allow-list).
create or replace function attachment_mime_allowed(p_mime text) returns boolean language sql immutable set search_path = public as $$
  select p_mime = any (array['application/pdf', 'application/json', 'application/zip', 'application/gzip', 'application/x-ndjson',
    'text/plain', 'text/markdown', 'text/csv', 'text/html', 'image/png', 'image/jpeg', 'image/gif', 'image/webp', 'video/mp4', 'video/webm']);
$$;

-- Replay bound to the actor: a request id answers only the actor who first used it; another actor's reuse is refused, never
-- answered with that actor's response (the stricter reading of replay that REC-AUDIT-004 F-033 asks of every transition).
create or replace function attachment_replay(p_request_id uuid, p_actor uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare r request_log;
begin
  select * into r from request_log where request_id = p_request_id;
  if not found then return null; end if;
  if r.actor_id is distinct from p_actor then raise exception 'ERR_CONFLICT: request id already used by another request' using errcode = 'P0001'; end if;
  return r.response;
end $$;

create or replace function stage_attachment(p_project uuid, p_sha256 text, p_size bigint, p_mime text, p_actor uuid, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; v_id uuid := gen_random_uuid(); v_path text; v_exp timestamptz;
begin
  v_resp := attachment_replay(p_request_id, p_actor); if v_resp is not null then return v_resp; end if;
  if not exists (select 1 from projects where id = p_project) then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if not is_current_member(p_project, p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtextextended('uploads:' || p_project || ':' || p_actor, 0));
  if (select count(*) from object_uploads where project_id = p_project and created_by = p_actor and status = 'staged' and expires_at > now()) >= 20 then
    raise exception 'ERR_UNPROCESSABLE: at most 20 open upload intents per member and project; bind or let some expire first' using errcode = 'P0001';
  end if;
  if p_sha256 is null or p_sha256 !~ '^[0-9a-f]{64}$' then raise exception 'ERR_UNPROCESSABLE: sha256 must be 64 lowercase hex characters' using errcode = 'P0001'; end if;
  if p_size is null or p_size < 1 then raise exception 'ERR_UNPROCESSABLE: size must be at least 1 byte' using errcode = 'P0001'; end if;
  if p_size > 104857600 then raise exception 'ERR_UNPROCESSABLE: an attachment is at most 100 MB (104857600 bytes)' using errcode = 'P0001'; end if;
  if p_mime is null or not attachment_mime_allowed(p_mime) then
    raise exception 'ERR_UNPROCESSABLE: attachment type % is not allowed', coalesce(p_mime, '(none)') using errcode = 'P0001';
  end if;
  if exists (select 1 from object_bindings b where b.sha256 = p_sha256 and b.project_id = p_project and b.tombstoned_at is null) then
    return log_and_return(p_request_id, 'stage_attachment', p_actor, jsonb_build_object('status', 'already_bound', 'project_id', p_project, 'sha256', p_sha256));
  end if;
  -- One path per upload intent, under the project folder and named by the random intent id: two stagers of one digest never
  -- share a path, so nobody can pre-claim, block or overwrite another member's upload (signed upload URLs never upsert).
  v_path := 'evidence/' || p_project || '/' || p_sha256 || '/' || v_id;
  insert into object_uploads (id, project_id, sha256, size_bytes, mime, storage_path, request_id, created_by)
    values (v_id, p_project, p_sha256, p_size, p_mime, v_path, p_request_id, p_actor) returning expires_at into v_exp;
  return log_and_return(p_request_id, 'stage_attachment', p_actor, jsonb_build_object('status', 'staged', 'upload_id', v_id, 'project_id', p_project,
    'sha256', p_sha256, 'size_bytes', p_size, 'mime', p_mime, 'storage_path', v_path, 'expires_at', v_exp));
end $$;

-- The staged intent the bind route reads back (the stager, while a current member): where the bytes are and what they must measure.
create or replace function staged_attachment(p_upload uuid, p_actor uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare u object_uploads;
begin
  select * into u from object_uploads where id = p_upload;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if not is_current_member(u.project_id, p_actor) or u.created_by <> p_actor then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;
  return jsonb_build_object('upload_id', u.id, 'project_id', u.project_id, 'sha256', u.sha256, 'size_bytes', u.size_bytes, 'mime', u.mime,
    'storage_path', u.storage_path, 'status', u.status, 'expires_at', u.expires_at);
end $$;

-- Bind: p_verified_size and p_verified_sha256 are what the server measured on the stored bytes (null when nothing was stored).
create or replace function bind_attachment(p_upload uuid, p_verified_size bigint, p_verified_sha256 text, p_actor uuid, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; u object_uploads; v_tomb timestamptz;
begin
  v_resp := attachment_replay(p_request_id, p_actor); if v_resp is not null then return v_resp; end if;
  select * into u from object_uploads where id = p_upload for update;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if not is_current_member(u.project_id, p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;
  if u.created_by <> p_actor then raise exception 'ERR_FORBIDDEN: only the member who staged this upload can bind it' using errcode = 'P0001'; end if;
  if u.status = 'bound' then
    return log_and_return(p_request_id, 'bind_attachment', p_actor, jsonb_build_object('status', 'bound', 'upload_id', u.id, 'project_id', u.project_id,
      'sha256', u.sha256, 'size_bytes', u.size_bytes, 'mime', u.mime));
  end if;
  if u.expires_at < now() then raise exception 'ERR_UNPROCESSABLE: the upload intent expired; stage the attachment again' using errcode = 'P0001'; end if;
  if p_verified_sha256 is null or p_verified_size is null then
    raise exception 'ERR_UNPROCESSABLE: the staged object was not found in storage; upload the bytes before binding' using errcode = 'P0001';
  end if;
  if p_verified_sha256 <> u.sha256 or p_verified_size <> u.size_bytes then
    raise exception 'ERR_UNPROCESSABLE: the uploaded bytes do not match the staged length and SHA-256 (measured % bytes, %); nothing was bound',
      p_verified_size, left(p_verified_sha256, 12) using errcode = 'P0001';
  end if;
  select tombstoned_at into v_tomb from object_bindings where sha256 = u.sha256 and project_id = u.project_id;
  if v_tomb is not null then
    raise exception 'ERR_CONFLICT: this object was tombstoned in the project; a tombstone is not reversed during the pilot' using errcode = 'P0001';
  end if;
  insert into objects (sha256, size_bytes, mime, storage_path, created_by) values (u.sha256, u.size_bytes, u.mime, u.storage_path, p_actor)
    on conflict (sha256) do nothing;   -- content-addressed and write-once: the first stored copy stays the record
  insert into object_bindings (sha256, project_id, created_by) values (u.sha256, u.project_id, p_actor) on conflict (sha256, project_id) do nothing;
  update object_uploads set status = 'bound', bound_at = now() where id = u.id;
  return log_and_return(p_request_id, 'bind_attachment', p_actor, jsonb_build_object('status', 'bound', 'upload_id', u.id, 'project_id', u.project_id,
    'sha256', u.sha256, 'size_bytes', u.size_bytes, 'mime', u.mime));
end $$;

-- Privileges: service_role only (0012 default privileges; every new or redefined function stated, as since 0013).
revoke execute on function attachment_replay(uuid, uuid), attachment_mime_allowed(text), stage_attachment(uuid, text, bigint, text, uuid, uuid), staged_attachment(uuid, uuid),
  bind_attachment(uuid, bigint, text, uuid, uuid) from public, anon, authenticated;
grant execute on function attachment_replay(uuid, uuid), attachment_mime_allowed(text), stage_attachment(uuid, text, bigint, text, uuid, uuid), staged_attachment(uuid, uuid),
  bind_attachment(uuid, bigint, text, uuid, uuid) to service_role;

-- ---------- the private bucket and its row-level policies (DEC-120) ----------
do $do$
begin
  if to_regclass('storage.buckets') is null then
    raise notice 'storage schema absent: bucket and policies skipped';
    return;
  end if;
  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('evidence', 'evidence', false, 104857600, array['application/pdf', 'application/json', 'application/zip', 'application/gzip', 'application/x-ndjson',
      'text/plain', 'text/markdown', 'text/csv', 'text/html', 'image/png', 'image/jpeg', 'image/gif', 'image/webp', 'video/mp4', 'video/webm'])
    on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
  -- Read: objects under evidence/<projectId>/... for current admitted members of that project. No insert, update or delete
  -- policy: clients never write the bucket directly (signed upload URLs are issued by the server after stage_attachment).
  execute 'drop policy if exists evidence_member_read on storage.objects';
  execute $p$create policy evidence_member_read on storage.objects for select to authenticated using (
    bucket_id = 'evidence'
    and (storage.foldername(name))[1] = 'evidence'
    and case when (storage.foldername(name))[2] ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
             then public.is_current_member(((storage.foldername(name))[2])::uuid, auth.uid()) else false end)$p$;
end
$do$;
