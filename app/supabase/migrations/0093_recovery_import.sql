-- CyberOS SDD — schema v0, part 93: trusted recovery import of one project archive (T-PORT01-03; SDD-PORT-01, Gate 1 DEC-061;
-- REQ-EXP-02 "trusted recovery", REQ-EXP-03 manifest fields, REQ-EXP-04, AC-23 "trusted recovery rejects forged authority";
-- architecture section 5, manifest v1). Not a general importer, and not the whole-database restore of the logical export
-- (scripts/restore-export.mjs, 0091): it reads the project archive export_project_archive produces, into that same project.
--
-- export_archive_response   now also returns `files`: each record the manifest lists, at its manifest path (records/<type>s/<id>.json),
--                           checked against its manifest digest (a record that no longer matches refuses, as the task bundle does,
--                           0036). The archive zip therefore holds the record files its manifest names (REQ-EXP-02, AC-23). It and
--                           export_project_archive hash rows under TimeZone UTC, so a row's digest does not depend on the session.
-- export_files              the record files of each project archive, kept by a trigger when the export is made; the download returns
--                           them, so a column added to decisions or reviews later does not make an older archive refuse (PR #363 review).
-- recovery_imports          one row per import: destination project, the archive's export id, manifest and manifest digest,
--                           provenance ('recorded-export': this installation recorded that export with the same manifest digest;
--                           'operator-confirmed': it did not, and S stated the origin, kept in `origin`), identity map, summary,
--                           completeness, who and when. Unique per project by export id and by manifest digest (no re-import).
-- recovery_claims           what the archive asserts, one row per record, attachment and history event, with its status:
--                           record      held (this project holds the record with the same digest) | differs (it holds the id with
--                                       other content; its own record stands) | claim (not held here) | claimed-before (an earlier
--                                       import claimed the same content) | missing (declared missing by the archive)
--                           attachment  held (the object is held here by hash) | bytes-verified (archived bytes match; not stored by
--                                       this path) | missing (declared missing)
--                           event       present (this installation's log has it, same operation and actor) | claimed-before | claim
--                           with the claimed actor (the archive's id) and the mapped user, if any.
--                           Both tables are history: UPDATE and DELETE refused (forbid_change), TRUNCATE revoked and refused (0064);
--                           RLS on, no policy, no client grant. No permission check reads them: only import_project_archive and
--                           recovery_imports_view name them (tests/recovery_import.test.ts). An imported decision, approval,
--                           verdict or role is a claim and never a decision, membership, approver, S or GOD row (REQ-EXP-04).
-- import_project_archive    S only. maintenance_guard first; replay scoped to the operation and actor; then, refusing with nothing
--                           written at the first failure: the destination exists; the archive is a project archive of manifest
--                           schema 1.0.0 with no unknown required extension; its project is the destination; it was not imported
--                           before; provenance (above); completeness flag and missing list agree; identity map entries name
--                           admitted users; each listed record's file matches its digest or the record is declared missing, no
--                           record listed twice, no unlisted file; each present attachment is held here or carried with matching
--                           bytes, each absent one declared missing; each missing entry names a listed record or attachment; each
--                           history event is well formed, listed once, and agrees with this installation's log and with earlier
--                           imports. Actors map by the identity map, or by id when the export is recorded here and the id is an
--                           admitted user; the rest stay claimed ids; nobody is created.
-- recovery_imports_view     S only: the last 50 imports with provenance, origin, completeness and counts.

-- export_files: the record files of a project archive, kept when the export is made (an AFTER INSERT trigger on exports, in the
-- export's own transaction, under TimeZone UTC). A later column on decisions or reviews changes the live row's digest, so the
-- archive download returns these kept files and does not re-hash live rows (PR #363 review, medium 3); exports made before this
-- migration have none and fall back to the live rows.
create table if not exists export_files (
  export_id  uuid primary key references exports(id),
  files      jsonb not null,
  created_at timestamptz not null default now()
);
alter table export_files enable row level security;   -- no policy, no client grant
revoke all on export_files from public, anon, authenticated, service_role;
drop trigger if exists export_files_immutable on export_files;
create trigger export_files_immutable before update or delete on export_files for each row execute function forbid_change();
drop trigger if exists export_files_no_truncate on export_files;
create trigger export_files_no_truncate before truncate on export_files for each statement execute function forbid_truncate();

create or replace function keep_archive_files() returns trigger
language plpgsql security definer set search_path = public set "TimeZone" = 'UTC' as $$
declare v_files jsonb := '{}'::jsonb; r jsonb; v_id uuid; v_body jsonb;
begin
  for r in select x from jsonb_array_elements(coalesce(new.manifest -> 'records', '[]'::jsonb)) x loop
    v_id := (r ->> 'id')::uuid;
    v_body := case r ->> 'type'
      when 'package_revision' then (select content from package_revisions where id = v_id and project_id = new.project_id)
      when 'decision' then (select to_jsonb(d) from decisions d where d.id = v_id and d.project_id = new.project_id)
      when 'review' then (select to_jsonb(rv) from reviews rv where rv.id = v_id and rv.project_id = new.project_id)
      when 'draft_version' then (select content from draft_versions where id = v_id and project_id = new.project_id) end;
    if v_body is not null then v_files := v_files || jsonb_build_object(r ->> 'path', v_body); end if;
  end loop;
  insert into export_files (export_id, files) values (new.id, v_files);
  return null;
end $$;
drop trigger if exists exports_keep_archive_files on exports;
create trigger exports_keep_archive_files after insert on exports for each row when (new.kind = 'project-archive') execute function keep_archive_files();

create or replace function export_archive_response(p_export uuid, p_actor uuid) returns jsonb
language plpgsql stable security definer set search_path = public set "TimeZone" = 'UTC' as $$
declare e exports; v_history jsonb; v_files jsonb := '{}'::jsonb; v_kept jsonb; r jsonb; v_id uuid; v_body jsonb;
begin
  select * into e from exports where id = p_export and kind = 'project-archive';
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if not is_current_approver(e.project_id, p_actor) then
    raise exception 'ERR_FORBIDDEN: complete archive is exported only by the current approver (U-04)' using errcode = 'P0001';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('at', created_at, 'operation', operation, 'actor_id', actor_id, 'request_id', request_id) order by created_at), '[]'::jsonb)
    into v_history from request_log
   where (request_id in (select request_id from draft_versions where project_id = e.project_id)
       or request_id in (select request_id from decisions where project_id = e.project_id))
     and created_at <= e.created_at;
  select files into v_kept from export_files where export_id = e.id;   -- kept at export time; null for an export made before 0093
  for r in select x from jsonb_array_elements(e.manifest -> 'records') x loop
    v_id := (r ->> 'id')::uuid;
    v_body := case when v_kept is not null then v_kept -> (r ->> 'path') else case r ->> 'type'
      when 'package_revision' then (select content from package_revisions where id = v_id and project_id = e.project_id)
      when 'decision' then (select to_jsonb(d) from decisions d where d.id = v_id and d.project_id = e.project_id)
      when 'review' then (select to_jsonb(rv) from reviews rv where rv.id = v_id and rv.project_id = e.project_id)
      when 'draft_version' then (select content from draft_versions where id = v_id and project_id = e.project_id) end end;
    if v_body is null or canonical_sha256(v_body) is distinct from r ->> 'sha256' then
      raise exception 'ERR_CONFLICT: export % no longer matches its manifest (%)', p_export, r ->> 'path' using errcode = 'P0001';
    end if;
    v_files := v_files || jsonb_build_object(r ->> 'path', v_body);
  end loop;
  return jsonb_build_object('status', 'exported', 'export_id', e.id, 'manifest', e.manifest, 'manifest_sha256', e.manifest_sha256,
                            'files', v_files, 'history', v_history);
end $$;
alter function export_project_archive(uuid, uuid, uuid) set "TimeZone" = 'UTC';

create table if not exists recovery_imports (
  id              uuid primary key default gen_random_uuid(),
  project_id      uuid not null references projects(id),
  export_id       uuid not null,
  manifest        jsonb not null,
  manifest_sha256 text not null check (manifest_sha256 ~ '^[0-9a-f]{64}$'),
  provenance      text not null check (provenance in ('recorded-export', 'operator-confirmed')),
  origin          text check (origin is null or (length(btrim(origin)) between 1 and 500 and origin !~ '[\r\n]')),
  identity_map    jsonb not null,
  summary         jsonb not null,
  complete        boolean not null,
  imported_by     uuid not null references users(id),
  request_id      uuid not null unique,
  created_at      timestamptz not null default now(),
  constraint recovery_imports_origin_stated check (provenance = 'recorded-export' or origin is not null),
  constraint recovery_imports_once_by_export unique (project_id, export_id),
  constraint recovery_imports_once_by_manifest unique (project_id, manifest_sha256)
);
create table if not exists recovery_claims (
  id             uuid primary key default gen_random_uuid(),
  import_id      uuid not null references recovery_imports(id),
  project_id     uuid not null references projects(id),
  seq            integer not null check (seq >= 1),
  kind           text not null check (kind in ('record', 'attachment', 'event')),
  record_type    text,
  record_id      text,
  path           text,
  sha256         text,
  body           jsonb,
  operation      text,
  request_id     uuid,
  claimed_at     timestamptz,
  claimed_actor  text,
  mapped_user_id uuid references users(id),
  status         text not null check (status in ('held', 'differs', 'claim', 'claimed-before', 'missing', 'present', 'bytes-verified')),
  created_at     timestamptz not null default now(),
  constraint recovery_claims_seq unique (import_id, seq)
);
create index if not exists recovery_claims_records on recovery_claims (project_id, record_type, record_id) where kind = 'record';
create index if not exists recovery_claims_events on recovery_claims (project_id, request_id) where kind = 'event';

alter table recovery_imports enable row level security;   -- no policy, no client grant
alter table recovery_claims enable row level security;
revoke all on recovery_imports, recovery_claims from public, anon, authenticated, service_role;
grant select on recovery_imports, recovery_claims to service_role;
drop trigger if exists recovery_imports_immutable on recovery_imports;
create trigger recovery_imports_immutable before update or delete on recovery_imports for each row execute function forbid_change();
drop trigger if exists recovery_imports_no_truncate on recovery_imports;
create trigger recovery_imports_no_truncate before truncate on recovery_imports for each statement execute function forbid_truncate();
drop trigger if exists recovery_claims_immutable on recovery_claims;
create trigger recovery_claims_immutable before update or delete on recovery_claims for each row execute function forbid_change();
drop trigger if exists recovery_claims_no_truncate on recovery_claims;
create trigger recovery_claims_no_truncate before truncate on recovery_claims for each statement execute function forbid_truncate();

create or replace function import_project_archive(p_project uuid, p_archive jsonb, p_identity_map jsonb, p_origin text, p_actor uuid, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = public set "TimeZone" = 'UTC' as $$
declare
  -- lower case only, as every export writes ids: an upper-case spelling of a listed id is refused, not taken as a new record (review medium 2)
  c_uuid constant text := '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
  c_sha  constant text := '^[0-9a-f]{64}$';
  v_resp jsonb; m jsonb; v_files jsonb; v_hist jsonb; v_objs jsonb; v_map jsonb := coalesce(p_identity_map, '{}'::jsonb);
  v_origin text := nullif(btrim(coalesce(p_origin, '')), ''); v_export uuid; v_msha text; ex exports; v_prov text;
  v_missing jsonb; r jsonb; k text; v jsonb; v_body jsonb; v_here text; v_status text; v_actor text; v_seq integer := 0;
  v_claims jsonb := '[]'::jsonb; v_paths text[] := '{}'; v_atts text[] := '{}'; v_rids uuid[] := '{}'; v_rid uuid; v_at timestamptz;
  v_log record; v_prior record; v_import uuid := gen_random_uuid(); v_complete boolean;
  v_actors jsonb := '{}'::jsonb;   -- archive actor id -> mapped user id (json null when unmapped)
  n_rec jsonb := jsonb_build_object('held', 0, 'differs', 0, 'claim', 0, 'claimed_before', 0, 'missing', 0);
  n_ev  jsonb := jsonb_build_object('present', 0, 'claimed_before', 0, 'claim', 0);
  n_att jsonb := jsonb_build_object('held', 0, 'bytes_verified', 0, 'missing', 0);
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'import_project_archive', p_actor); if v_resp is not null then return v_resp; end if;
  if not is_org_admin(p_actor) then
    raise exception 'ERR_FORBIDDEN: only S runs a recovery import' using errcode = 'P0001';
  end if;
  perform 1 from projects where id = p_project;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;

  -- the archive: a project archive, manifest v1, of this project
  if p_archive is null or jsonb_typeof(p_archive) <> 'object' or jsonb_typeof(p_archive -> 'manifest') is distinct from 'object' then
    raise exception 'ERR_UNPROCESSABLE: the archive has no manifest' using errcode = 'P0001';
  end if;
  m := p_archive -> 'manifest';
  v_files := coalesce(p_archive -> 'files', '{}'::jsonb); v_hist := coalesce(p_archive -> 'history', '[]'::jsonb); v_objs := coalesce(p_archive -> 'objects', '{}'::jsonb);
  if jsonb_typeof(v_files) <> 'object' or jsonb_typeof(v_hist) <> 'array' or jsonb_typeof(v_objs) <> 'object' or jsonb_typeof(v_map) <> 'object' then
    raise exception 'ERR_UNPROCESSABLE: files and objects are objects by path, history is a list, the identity map is an object' using errcode = 'P0001';
  end if;
  if m ->> 'kind' is distinct from 'project-archive' then
    raise exception 'ERR_UNPROCESSABLE: only a project archive is recovered here (not a general importer); this is a %', coalesce(m ->> 'kind', 'file of no kind') using errcode = 'P0001';
  end if;
  if m ->> 'schemaVersion' is distinct from '1.0.0' then
    raise exception 'ERR_UNPROCESSABLE: manifest schema version % is not supported here (1.0.0)', coalesce(m ->> 'schemaVersion', '(none)') using errcode = 'P0001';
  end if;
  if jsonb_typeof(coalesce(m -> 'extensions', '{}'::jsonb)) <> 'object' then
    raise exception 'ERR_UNPROCESSABLE: manifest extensions are an object' using errcode = 'P0001';
  end if;
  for k, v in select key, value from jsonb_each(coalesce(m -> 'extensions', '{}'::jsonb)) loop
    if jsonb_typeof(v) = 'object' and v -> 'required' = 'true'::jsonb then
      raise exception 'ERR_UNPROCESSABLE: required extension % is unknown to this installation; the archive can be read but not imported', k using errcode = 'P0001';
    end if;
  end loop;
  if coalesce(m #>> '{project,id}', '') !~ c_uuid or coalesce(m #>> '{export,id}', '') !~ c_uuid then
    raise exception 'ERR_UNPROCESSABLE: the manifest names its project and its export by id' using errcode = 'P0001';
  end if;
  if (m #>> '{project,id}')::uuid <> p_project then
    raise exception 'ERR_UNPROCESSABLE: the archive is of another project (%); a recovery import restores an archive into its own project only', m #>> '{project,id}' using errcode = 'P0001';
  end if;
  v_export := (m #>> '{export,id}')::uuid; v_msha := canonical_sha256(m);

  -- duplicates: one import per archive and project (serialized per project)
  perform pg_advisory_xact_lock(hashtextextended('recovery-import:' || p_project, 0));
  if exists (select 1 from recovery_imports where project_id = p_project and (export_id = v_export or manifest_sha256 = v_msha)) then
    raise exception 'ERR_CONFLICT: this archive (export %) was already imported into this project', v_export using errcode = 'P0001';
  end if;

  -- provenance: the export recorded here with this manifest, or an origin S states
  select * into ex from exports where id = v_export;
  if found then
    if ex.kind <> 'project-archive' or ex.project_id <> p_project or ex.manifest_sha256 <> v_msha then
      raise exception 'ERR_UNPROCESSABLE: the manifest differs from the export recorded here under its id %; it is not that export', v_export using errcode = 'P0001';
    end if;
    v_prov := 'recorded-export';
  elsif v_origin is null then
    raise exception 'ERR_UNPROCESSABLE: no trusted provenance: export % is not recorded in this installation; state where the archive came from', v_export using errcode = 'P0001';
  else
    v_prov := 'operator-confirmed';
  end if;
  if v_origin is not null and (length(v_origin) > 500 or v_origin ~ '[\r\n]') then
    raise exception 'ERR_UNPROCESSABLE: the origin is one line of at most 500 characters' using errcode = 'P0001';
  end if;

  -- completeness report
  v_missing := m #> '{completeness,missing}';
  if jsonb_typeof(v_missing) is distinct from 'array' or jsonb_typeof(m #> '{completeness,complete}') is distinct from 'boolean'
     or exists (select 1 from jsonb_array_elements(v_missing) x where jsonb_typeof(x) <> 'string') then
    raise exception 'ERR_UNPROCESSABLE: the manifest has no completeness report (complete, missing)' using errcode = 'P0001';
  end if;
  v_complete := jsonb_array_length(v_missing) = 0;
  if (m #>> '{completeness,complete}')::boolean <> v_complete then
    raise exception 'ERR_UNPROCESSABLE: the completeness flag contradicts the list of missing objects' using errcode = 'P0001';
  end if;

  -- identity map: archive actor id -> an admitted user here
  for k, v in select key, value from jsonb_each(v_map) loop
    if jsonb_typeof(v) <> 'string' or v #>> '{}' !~ c_uuid or not is_admitted((v #>> '{}')::uuid) then
      raise exception 'ERR_UNPROCESSABLE: identity map: % is not an admitted user here', coalesce(v #>> '{}', 'null') using errcode = 'P0001';
    end if;
  end loop;

  -- records: each file against its manifest digest, or declared missing
  if jsonb_typeof(m -> 'records') is distinct from 'array' then
    raise exception 'ERR_UNPROCESSABLE: the manifest lists no records' using errcode = 'P0001';
  end if;
  for r in select x from jsonb_array_elements(m -> 'records') x loop
    if jsonb_typeof(r) <> 'object' or coalesce(r ->> 'type', '') not in ('package_revision', 'decision', 'review', 'draft_version')
       or coalesce(r ->> 'id', '') !~ c_uuid or coalesce(r ->> 'sha256', '') !~ c_sha
       or r ->> 'path' is distinct from 'records/' || (r ->> 'type') || 's/' || (r ->> 'id') || '.json' then
      raise exception 'ERR_UNPROCESSABLE: a manifest record is not a package revision, decision, review or draft version with id, path and digest: %', left(r::text, 200) using errcode = 'P0001';
    end if;
    if (r ->> 'path') = any(v_paths) then
      raise exception 'ERR_CONFLICT: record % is listed twice', r ->> 'path' using errcode = 'P0001';
    end if;
    v_paths := v_paths || (r ->> 'path'); v_seq := v_seq + 1; v_body := null; v_actor := null;
    if v_files ? (r ->> 'path') then
      v_body := v_files -> (r ->> 'path');
      if canonical_sha256(v_body) <> r ->> 'sha256' then
        raise exception 'ERR_UNPROCESSABLE: record file % does not match its manifest digest', r ->> 'path' using errcode = 'P0001';
      end if;
      v_here := case r ->> 'type'
        when 'package_revision' then (select content_sha256 from package_revisions where id = (r ->> 'id')::uuid and project_id = p_project)
        -- a decision or review row is compared on the fields the archived file carries: a column added after the export does not make it differ
        when 'decision' then (select canonical_sha256((select jsonb_object_agg(key, value) from jsonb_each(to_jsonb(d)) where v_body ? key))
                                from decisions d where d.id = (r ->> 'id')::uuid and d.project_id = p_project
                                 and not exists (select 1 from jsonb_object_keys(v_body) f where not to_jsonb(d) ? f))
        when 'review' then (select canonical_sha256((select jsonb_object_agg(key, value) from jsonb_each(to_jsonb(rv)) where v_body ? key))
                              from reviews rv where rv.id = (r ->> 'id')::uuid and rv.project_id = p_project
                               and not exists (select 1 from jsonb_object_keys(v_body) f where not to_jsonb(rv) ? f))
        when 'draft_version' then (select content_sha256 from draft_versions where id = (r ->> 'id')::uuid and project_id = p_project) end;
      if v_here = r ->> 'sha256' then v_status := 'held';
      elsif v_here is not null then v_status := 'differs';
      else
        select c.sha256 into v_prior from recovery_claims c
         where c.project_id = p_project and c.kind = 'record' and c.record_type = r ->> 'type' and c.record_id = r ->> 'id' and c.body is not null limit 1;
        if not found then v_status := 'claim';
        elsif v_prior.sha256 = r ->> 'sha256' then v_status := 'claimed-before';
        else raise exception 'ERR_CONFLICT: record % was imported before with other content', r ->> 'path' using errcode = 'P0001';
        end if;
      end if;
      v_actor := case r ->> 'type' when 'decision' then v_body ->> 'actor_id' when 'review' then v_body ->> 'reviewer_id' end;
    elsif v_missing ? (r ->> 'id') or v_missing ? (r ->> 'path') then
      v_status := 'missing';
    else
      raise exception 'ERR_UNPROCESSABLE: record % is missing and not declared missing', r ->> 'path' using errcode = 'P0001';
    end if;
    n_rec := jsonb_set(n_rec, array[replace(v_status, '-', '_')], to_jsonb((n_rec ->> replace(v_status, '-', '_'))::int + 1));
    v_claims := v_claims || jsonb_build_object('seq', v_seq, 'kind', 'record', 'record_type', r ->> 'type', 'record_id', r ->> 'id', 'path', r ->> 'path',
                                               'sha256', r ->> 'sha256', 'body', v_body, 'claimed_actor', v_actor, 'status', v_status);
  end loop;
  for k in select jsonb_object_keys(v_files) loop
    if not (k = any(v_paths)) and k is distinct from m ->> 'trace' then
      raise exception 'ERR_UNPROCESSABLE: file % is not listed in the manifest', k using errcode = 'P0001';
    end if;
  end loop;

  -- attachments: held here by hash, or carried with matching bytes, or declared missing
  if jsonb_typeof(coalesce(m -> 'attachments', '[]'::jsonb)) <> 'array' then
    raise exception 'ERR_UNPROCESSABLE: manifest attachments are a list' using errcode = 'P0001';
  end if;
  for r in select x from jsonb_array_elements(coalesce(m -> 'attachments', '[]'::jsonb)) x loop
    if jsonb_typeof(r) <> 'object' or coalesce(r ->> 'sha256', '') !~ c_sha or r ->> 'path' is distinct from 'objects/' || (r ->> 'sha256')
       or jsonb_typeof(r -> 'present') is distinct from 'boolean' or (r ->> 'sha256') = any(v_atts) then
      raise exception 'ERR_UNPROCESSABLE: a manifest attachment is not an object digest with its path and presence, listed once: %', left(r::text, 200) using errcode = 'P0001';
    end if;
    v_atts := v_atts || (r ->> 'sha256'); v_seq := v_seq + 1;
    if (r ->> 'present')::boolean then
      if v_objs ? (r ->> 'path') and v_objs ->> (r ->> 'path') is distinct from r ->> 'sha256' then
        raise exception 'ERR_UNPROCESSABLE: attachment % does not match the digest of its bytes in the archive', r ->> 'sha256' using errcode = 'P0001';
      end if;
      if exists (select 1 from objects where sha256 = r ->> 'sha256') then v_status := 'held';
      elsif v_objs ? (r ->> 'path') then v_status := 'bytes-verified';
      else raise exception 'ERR_UNPROCESSABLE: attachment % is marked present but its bytes are missing and not declared missing', r ->> 'sha256' using errcode = 'P0001';
      end if;
    elsif v_missing ? (r ->> 'sha256') then v_status := 'missing';
    else raise exception 'ERR_UNPROCESSABLE: attachment % is marked absent but not declared missing', r ->> 'sha256' using errcode = 'P0001';
    end if;
    n_att := jsonb_set(n_att, array[replace(v_status, '-', '_')], to_jsonb((n_att ->> replace(v_status, '-', '_'))::int + 1));
    v_claims := v_claims || jsonb_build_object('seq', v_seq, 'kind', 'attachment', 'path', r ->> 'path', 'sha256', r ->> 'sha256', 'status', v_status);
  end loop;
  for k in select x from jsonb_array_elements_text(v_missing) x loop
    if not (k = any(v_atts) or k = any(v_paths) or exists (select 1 from jsonb_array_elements(m -> 'records') x where x ->> 'id' = k)) then
      raise exception 'ERR_UNPROCESSABLE: the completeness report lists % as missing, which the manifest does not list', k using errcode = 'P0001';
    end if;
  end loop;

  -- history: each event once, agreeing with this installation's log and with earlier imports
  for r in select x from jsonb_array_elements(v_hist) x loop
    if jsonb_typeof(r) <> 'object' or coalesce(r ->> 'request_id', '') !~ c_uuid or coalesce(btrim(r ->> 'operation'), '') = ''
       or length(r ->> 'operation') > 100 or (r ->> 'actor_id' is not null and r ->> 'actor_id' !~ c_uuid)
       or coalesce(r ->> 'at', '') !~ '^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(\.\d+)?([+-]\d{2}(:?\d{2})?|Z)$' then
      raise exception 'ERR_UNPROCESSABLE: a history event is not {at, operation, actor_id, request_id}: %', left(r::text, 200) using errcode = 'P0001';
    end if;
    v_rid := (r ->> 'request_id')::uuid; v_at := (r ->> 'at')::timestamptz;
    if v_rid = any(v_rids) then
      raise exception 'ERR_CONFLICT: event % is listed twice in the history (duplicate event)', v_rid using errcode = 'P0001';
    end if;
    v_rids := v_rids || v_rid; v_seq := v_seq + 1;
    select operation, actor_id into v_log from request_log where request_id = v_rid;
    if found then
      if v_log.operation is distinct from r ->> 'operation' or v_log.actor_id::text is distinct from r ->> 'actor_id' then
        raise exception 'ERR_CONFLICT: event % contradicts this installation''s log', v_rid using errcode = 'P0001';
      end if;
      v_status := 'present';
    else
      select operation, claimed_actor into v_prior from recovery_claims where project_id = p_project and kind = 'event' and request_id = v_rid limit 1;
      if not found then v_status := 'claim';
      elsif v_prior.operation = r ->> 'operation' and v_prior.claimed_actor is not distinct from r ->> 'actor_id' then v_status := 'claimed-before';
      else raise exception 'ERR_CONFLICT: event % was imported before as another operation or actor', v_rid using errcode = 'P0001';
      end if;
    end if;
    n_ev := jsonb_set(n_ev, array[replace(v_status, '-', '_')], to_jsonb((n_ev ->> replace(v_status, '-', '_'))::int + 1));
    v_claims := v_claims || jsonb_build_object('seq', v_seq, 'kind', 'event', 'operation', r ->> 'operation', 'request_id', v_rid, 'claimed_at', v_at,
                                               'claimed_actor', r ->> 'actor_id', 'status', v_status);
  end loop;

  -- identity mapping: the identity map, else the same id when the export is recorded here and the id is an admitted user.
  -- The map names only actors of this archive; an actor this installation knows maps to itself or not at all, and any other maps to
  -- a different admitted user who is not also an actor of the archive, so no claim is relabelled onto someone else (review medium 1).
  for v_actor in select distinct a from (
      select x ->> 'claimed_actor' a from jsonb_array_elements(v_claims) x union all select m #>> '{export,actor}') s where a is not null loop
    v_actors := v_actors || jsonb_build_object(v_actor, 'null'::jsonb);
  end loop;
  for k, v in select key, value from jsonb_each(v_map) loop
    if not v_actors ? k then
      raise exception 'ERR_UNPROCESSABLE: identity map: % is not an actor of this archive', left(k, 100) using errcode = 'P0001';
    end if;
    if v #>> '{}' = k then continue; end if;   -- confirming an id as itself relabels nobody
    if exists (select 1 from users where id::text = k) then
      raise exception 'ERR_UNPROCESSABLE: identity map: % is a user of this installation and keeps its own id', k using errcode = 'P0001';
    end if;
    if v_actors ? (v #>> '{}') then
      raise exception 'ERR_UNPROCESSABLE: identity map: % is itself an actor of this archive; two actors cannot become one user', v #>> '{}' using errcode = 'P0001';
    end if;
  end loop;
  if (select count(distinct value) from jsonb_each(v_map)) <> (select count(*) from jsonb_each(v_map)) then
    raise exception 'ERR_UNPROCESSABLE: identity map: two archive actors map to the same user' using errcode = 'P0001';
  end if;
  for v_actor in select key from jsonb_each(v_actors) loop
    v_actors := v_actors || jsonb_build_object(v_actor, case
      when v_map ? v_actor then v_map -> v_actor
      when v_prov = 'recorded-export' and v_actor ~ c_uuid and is_admitted(v_actor::uuid) then to_jsonb(v_actor)
      else 'null'::jsonb end);
  end loop;

  v_resp := jsonb_build_object('status', 'imported', 'import_id', v_import, 'project_id', p_project, 'export_id', v_export, 'manifest_sha256', v_msha,
    'provenance', v_prov, 'complete', v_complete, 'records', n_rec, 'events', n_ev, 'attachments', n_att,
    'actors', jsonb_build_object(
      'mapped', coalesce((select jsonb_agg(key order by key) from jsonb_each(v_actors) where value <> 'null'::jsonb), '[]'::jsonb),
      'unmapped', coalesce((select jsonb_agg(key order by key) from jsonb_each(v_actors) where value = 'null'::jsonb), '[]'::jsonb)),
    'note', 'Imported assertions are claims: they grant no permission, role, approval or verdict here (REQ-EXP-04).');
  insert into recovery_imports (id, project_id, export_id, manifest, manifest_sha256, provenance, origin, identity_map, summary, complete, imported_by, request_id)
    values (v_import, p_project, v_export, m, v_msha, v_prov, v_origin, v_actors, v_resp, v_complete, p_actor, p_request_id);
  insert into recovery_claims (import_id, project_id, seq, kind, record_type, record_id, path, sha256, body, operation, request_id, claimed_at, claimed_actor, mapped_user_id, status)
    select v_import, p_project, (x ->> 'seq')::int, x ->> 'kind', x ->> 'record_type', x ->> 'record_id', x ->> 'path', x ->> 'sha256',
           case when jsonb_typeof(x -> 'body') = 'null' then null else x -> 'body' end, x ->> 'operation', (x ->> 'request_id')::uuid,
           (x ->> 'claimed_at')::timestamptz, x ->> 'claimed_actor', (v_actors ->> (x ->> 'claimed_actor'))::uuid, x ->> 'status'
      from jsonb_array_elements(v_claims) x;
  return log_and_return(p_request_id, 'import_project_archive', p_actor, v_resp);
end $$;

create or replace function recovery_imports_view(p_actor uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_org_admin(p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;
  return jsonb_build_object('imports', coalesce((select jsonb_agg(x order by x ->> 'created_at' desc) from (
    select jsonb_build_object('import_id', i.id, 'project_id', i.project_id, 'project', p.name, 'export_id', i.export_id, 'provenance', i.provenance,
             'origin', i.origin, 'complete', i.complete, 'records', i.summary -> 'records', 'events', i.summary -> 'events',
             'attachments', i.summary -> 'attachments', 'actors', i.summary -> 'actors', 'imported_by', u.email, 'created_at', i.created_at) x
      from recovery_imports i join projects p on p.id = i.project_id join users u on u.id = i.imported_by
     order by i.created_at desc limit 50) s), '[]'::jsonb));
end $$;

revoke execute on function import_project_archive(uuid, jsonb, jsonb, text, uuid, uuid), recovery_imports_view(uuid) from public, anon, authenticated;
grant execute on function import_project_archive(uuid, jsonb, jsonb, text, uuid, uuid), recovery_imports_view(uuid) to service_role;
