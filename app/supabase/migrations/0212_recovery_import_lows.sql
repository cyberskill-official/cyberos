-- CyberOS SDD - schema v0, part 212: the recovery import's open review findings (pr363-review-lows parts 5, 7, 9, 11, 12, L1 and
-- L2; PR #363 reviews 6446387074 and 6446725506; T-PORT01-03, REQ-EXP-04, AC-23). The number is provisional: the merge gives it
-- the next free number. Security-sensitive (a trusted import that the organization owner runs): review it at high effort.
--
-- import_project_archive  as migration 0127, with these changes:
--   5   A history event that this installation logged for another project, or for no project (an organization request such
--       as grant_god), is refused with sdd:input_shape. The log row names the project of the request. The export reads its
--       history from the project's draft versions and decisions (export_archive_response), so these rows also prove the
--       project. A GOD act can delete a draft version, but its log row stays. So the event of a deleted draft is still
--       present (review 1a H-1 of batch D2).
--   7   The archive is at most 32 MiB of JSON (c_max_bytes). A larger archive is refused with sdd:input_shape, before any check.
--       The claims are collected in an array (array_append), not in a jsonb value that is built again for each item. Each
--       list finds its first repeated item with one window query, not item by item (review 1a L-1). The loop raises it
--       at the place of that item, after its shape check. So the codes and the order of the refusals do not change (review
--       2 L-1). The listing checks are set queries too. So the work grows with the archive, not with its square. The
--       platform's own request limit still applies before the route runs.
--   9   An attachment is "held" only when this project holds the object (a current object_bindings row of the project). An
--       object that only another project holds is not held here. Its bytes must then be in the archive, else the attachment
--       is refused.
--   11  The manifest names its trace trace.json and its history history.ndjson, as the export writes them. Only trace.json is
--       free of the listing check. So a manifest cannot exempt another file or point the history at another entry.
--   12  An extension is required when its value of required is not false and not null. The string "true" makes it required.
--   L1  A decision, review or independent review of this project can lack a key of the archived file, or its file can be {}.
--       Such a record is "differs", not a new claim.
--   L2  The actor of a record body (actor_id, reviewer_id, recorded_by) is a lower-case id or none. Another spelling is
--       refused.
-- Not here: part 4 (whether operator-confirmed provenance is trusted) is Stephen's decision (S1). Part 8 (unlisted objects) is
-- in app/src/domain/recovery.ts (batch N2).
-- Privileges: as before. The signature does not change.

CREATE OR REPLACE FUNCTION public.import_project_archive(p_project uuid, p_archive jsonb, p_identity_map jsonb, p_origin text, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
 SET "TimeZone" TO 'UTC'
AS $function$
declare
  -- lower case only, as every export writes ids: an upper-case spelling of a listed id is refused, not taken as a new record (review medium 2)
  c_uuid constant text := '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
  c_sha  constant text := '^[0-9a-f]{64}$';
  c_max_bytes constant integer := 33554432;   -- 32 MiB of archive JSON (finding 7)
  v_exists boolean;
  v_resp jsonb; m jsonb; v_files jsonb; v_hist jsonb; v_objs jsonb; v_map jsonb := coalesce(p_identity_map, '{}'::jsonb);
  v_origin text := nullif(btrim(coalesce(p_origin, '')), ''); v_export uuid; v_msha text; ex exports; v_prov text;
  v_missing jsonb; r jsonb; k text; v jsonb; v_body jsonb; v_here text; v_status text; v_actor text; v_seq integer := 0;
  v_claims jsonb[] := '{}'; v_rid uuid; v_at timestamptz;
  v_ord bigint; v_dup bigint;   -- the place of an item in its list, and the place of the first repeated item (review 2 L-1)
  v_log record; v_prior record; v_import uuid := gen_random_uuid(); v_complete boolean;
  v_actors jsonb := '{}'::jsonb;   -- archive actor id -> mapped user id (json null when unmapped)
  n_rec jsonb := jsonb_build_object('held', 0, 'differs', 0, 'claim', 0, 'claimed_before', 0, 'missing', 0);
  n_ev  jsonb := jsonb_build_object('present', 0, 'claimed_before', 0, 'claim', 0);
  n_att jsonb := jsonb_build_object('held', 0, 'bytes_verified', 0, 'missing', 0);
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'import_project_archive', p_actor); if v_resp is not null then return v_resp; end if;
  if not is_org_admin(p_actor) then
    if not god_set_aside('core:not_owner', 'projects', p_project) then raise exception 'ERR_FORBIDDEN: [core:not_owner] only the organization owner runs a recovery import' using errcode = 'P0001'; end if;
  end if;
  perform 1 from projects where id = p_project;
  if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;

  -- the archive: a project archive, manifest v1, of this project
  if p_archive is null or jsonb_typeof(p_archive) <> 'object' or jsonb_typeof(p_archive -> 'manifest') is distinct from 'object' then
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: the archive has no manifest' using errcode = 'P0001';
  end if;
  -- the archive's size: at most c_max_bytes of JSON (PR #363 review 6446387074 finding 7)
  if octet_length(p_archive::text) > c_max_bytes then
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: the archive is larger than % bytes of JSON, the most a recovery import takes', c_max_bytes using errcode = 'P0001';
  end if;
  m := p_archive -> 'manifest';
  v_files := coalesce(p_archive -> 'files', '{}'::jsonb); v_hist := coalesce(p_archive -> 'history', '[]'::jsonb); v_objs := coalesce(p_archive -> 'objects', '{}'::jsonb);
  if jsonb_typeof(v_files) <> 'object' or jsonb_typeof(v_hist) <> 'array' or jsonb_typeof(v_objs) <> 'object' or jsonb_typeof(v_map) <> 'object' then
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: files and objects are objects by path, history is a list, the identity map is an object' using errcode = 'P0001';
  end if;
  if m ->> 'kind' is distinct from 'project-archive' then
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: only a project archive is recovered here (not a general importer); this is a %', coalesce(m ->> 'kind', 'file of no kind') using errcode = 'P0001';
  end if;
  if m ->> 'schemaVersion' is distinct from '1.0.0' then
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: manifest schema version % is not supported here (1.0.0)', coalesce(m ->> 'schemaVersion', '(none)') using errcode = 'P0001';
  end if;
  if jsonb_typeof(coalesce(m -> 'extensions', '{}'::jsonb)) <> 'object' then
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: manifest extensions are an object' using errcode = 'P0001';
  end if;
  for k, v in select key, value from jsonb_each(coalesce(m -> 'extensions', '{}'::jsonb)) loop
    -- any value of required other than false or null is required: the string "true" too (finding 12)
    if jsonb_typeof(v) = 'object' and coalesce(v -> 'required', 'null'::jsonb) not in ('false'::jsonb, 'null'::jsonb) then
      raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: required extension % is unknown to this installation; the archive can be read but not imported', k using errcode = 'P0001';
    end if;
  end loop;
  if coalesce(m #>> '{project,id}', '') !~ c_uuid or coalesce(m #>> '{export,id}', '') !~ c_uuid then
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: the manifest names its project and its export by id' using errcode = 'P0001';
  end if;
  if (m #>> '{project,id}')::uuid <> p_project then
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: the archive is of another project (%); a recovery import restores an archive into its own project only', m #>> '{project,id}' using errcode = 'P0001';
  end if;
  -- the trace and the history files have the names the export writes: a manifest cannot point them at another entry (finding 11)
  if coalesce(m ->> 'trace', 'trace.json') <> 'trace.json' or coalesce(m ->> 'history', 'history.ndjson') <> 'history.ndjson' then
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: the manifest names its trace trace.json and its history history.ndjson, as the export writes them' using errcode = 'P0001';
  end if;
  v_export := (m #>> '{export,id}')::uuid; v_msha := canonical_sha256(m);

  -- duplicates: one import per archive and project (serialized per project)
  perform pg_advisory_xact_lock(hashtextextended('recovery-import:' || p_project, 0));
  if exists (select 1 from recovery_imports where project_id = p_project and (export_id = v_export or manifest_sha256 = v_msha)) then
    if not god_set_aside('sdd:archive_imported', 'projects', p_project) then raise exception 'ERR_CONFLICT: [sdd:archive_imported] This is refused because this archive was already imported into this project. Nothing needs to be done. Detail: this archive (export %) was already imported into this project', v_export using errcode = 'P0001'; end if;
  end if;

  -- provenance: the export recorded here with this manifest, or an origin S states
  select * into ex from exports where id = v_export;
  if found then
    if ex.kind <> 'project-archive' or ex.project_id <> p_project or ex.manifest_sha256 <> v_msha then
      raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: the manifest differs from the export recorded here under its id %; it is not that export', v_export using errcode = 'P0001';
    end if;
    v_prov := 'recorded-export';
  elsif v_origin is null then
    if not god_set_aside('sdd:provenance_missing', 'projects', p_project) then raise exception 'ERR_UNPROCESSABLE: [sdd:provenance_missing] This is refused because the archive''s export is not recorded here. State where the archive came from. Detail: no trusted provenance: export % is not recorded in this installation; state where the archive came from', v_export using errcode = 'P0001'; end if;
  else
    v_prov := 'operator-confirmed';
  end if;
  if v_origin is not null and (length(v_origin) > 500 or v_origin ~ '[\r\n]') then
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: the origin is one line of at most 500 characters' using errcode = 'P0001';
  end if;

  -- completeness report
  v_missing := m #> '{completeness,missing}';
  if jsonb_typeof(v_missing) is distinct from 'array' or jsonb_typeof(m #> '{completeness,complete}') is distinct from 'boolean'
     or exists (select 1 from jsonb_array_elements(v_missing) x where jsonb_typeof(x) <> 'string') then
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: the manifest has no completeness report (complete, missing)' using errcode = 'P0001';
  end if;
  v_complete := jsonb_array_length(v_missing) = 0;
  if (m #>> '{completeness,complete}')::boolean <> v_complete then
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: the completeness flag contradicts the list of missing objects' using errcode = 'P0001';
  end if;

  -- identity map: archive actor id -> an admitted user here
  for k, v in select key, value from jsonb_each(v_map) loop
    if jsonb_typeof(v) <> 'string' or v #>> '{}' !~ c_uuid or not is_admitted((v #>> '{}')::uuid) then
      if not god_set_aside('sdd:person_not_admitted', 'projects', p_project) then raise exception 'ERR_UNPROCESSABLE: [sdd:person_not_admitted] This is refused because the person named must be an admitted person, not an agent or service identity. Name an admitted person. Detail: identity map: % is not an admitted user here', coalesce(v #>> '{}', 'null') using errcode = 'P0001'; end if;
    end if;
  end loop;

  -- records: each file against its manifest digest, or declared missing
  if jsonb_typeof(m -> 'records') is distinct from 'array' then
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: the manifest lists no records' using errcode = 'P0001';
  end if;
  -- each list finds its first repeated item with one window query, not item by item (review 1a L-1). The loop raises it at
  -- its own place, after the shape check of that item, so the codes and the order of the refusals stay as before (review 2 L-1)
  select min(o) into v_dup from (select o, row_number() over (partition by x ->> 'path' order by o) as n
                                   from jsonb_array_elements(m -> 'records') with ordinality t(x, o) where x ->> 'path' is not null) q where n > 1;
  for r, v_ord in select x, o from jsonb_array_elements(m -> 'records') with ordinality t(x, o) loop
    if jsonb_typeof(r) <> 'object' or coalesce(r ->> 'type', '') not in ('package_revision', 'decision', 'review', 'draft_version', 'independent_review')
       or coalesce(r ->> 'id', '') !~ c_uuid or coalesce(r ->> 'sha256', '') !~ c_sha
       or r ->> 'path' is distinct from 'records/' || (r ->> 'type') || 's/' || (r ->> 'id') || '.json' then
      raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: a manifest record is not a package revision, decision, review, independent review or draft version with id, path and digest: %', left(r::text, 200) using errcode = 'P0001';
    end if;
    if v_ord = v_dup then
      raise exception 'ERR_CONFLICT: [sdd:invariant] This would break an internal invariant of the records, which no act changes: record % is listed twice', left(r ->> 'path', 200) using errcode = 'P0001';
    end if;
    v_seq := v_seq + 1; v_body := null; v_actor := null;
    if v_files ? (r ->> 'path') then
      v_body := v_files -> (r ->> 'path');
      -- a record file is a JSON object: a scalar or an array is a named refusal, never an internal error (PR #363 review 6446637307 low 3)
      if jsonb_typeof(v_body) <> 'object' then
        raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: record file % is not a JSON object', r ->> 'path' using errcode = 'P0001';
      end if;
      if canonical_sha256(v_body) <> r ->> 'sha256' then
        raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: record file % does not match its manifest digest', r ->> 'path' using errcode = 'P0001';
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
        -- 0127 (REQ-TEAM-06): an independent review is compared as a review is
        when 'independent_review' then (select canonical_sha256((select jsonb_object_agg(key, value) from jsonb_each(to_jsonb(ir)) where v_body ? key))
                              from independent_reviews ir where ir.id = (r ->> 'id')::uuid and ir.project_id = p_project
                               and not exists (select 1 from jsonb_object_keys(v_body) f where not to_jsonb(ir) ? f))
        when 'draft_version' then (select content_sha256 from draft_versions where id = (r ->> 'id')::uuid and project_id = p_project) end;
      -- a row of this project whose fields differ from the file's keys (an extra key, or {}) differs: it is not a claim (low 1 of
      -- PR #363 review 6446725506)
      v_exists := case r ->> 'type'
        when 'decision' then exists (select 1 from decisions where id = (r ->> 'id')::uuid and project_id = p_project)
        when 'review' then exists (select 1 from reviews where id = (r ->> 'id')::uuid and project_id = p_project)
        when 'independent_review' then exists (select 1 from independent_reviews where id = (r ->> 'id')::uuid and project_id = p_project)
        else v_here is not null end;
      if v_here = r ->> 'sha256' then v_status := 'held';
      elsif v_here is not null or v_exists then v_status := 'differs';
      else
        select c.sha256 into v_prior from recovery_claims c
         where c.project_id = p_project and c.kind = 'record' and c.record_type = r ->> 'type' and c.record_id = r ->> 'id' and c.body is not null limit 1;
        if not found then v_status := 'claim';
        elsif v_prior.sha256 = r ->> 'sha256' then v_status := 'claimed-before';
        else raise exception 'ERR_CONFLICT: [sdd:invariant] This would break an internal invariant of the records, which no act changes: record % was imported before with other content', r ->> 'path' using errcode = 'P0001';
        end if;
      end if;
      v_actor := case r ->> 'type' when 'decision' then v_body ->> 'actor_id' when 'review' then v_body ->> 'reviewer_id' when 'independent_review' then v_body ->> 'recorded_by' end;
      -- one id spelling: the actor of a record body is a lower-case id or none (low 2 of PR #363 review 6446725506)
      if v_actor is not null and v_actor !~ c_uuid then
        raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: record file % names its actor by a value that is not a lower-case id', r ->> 'path' using errcode = 'P0001';
      end if;
    elsif v_missing ? (r ->> 'id') or v_missing ? (r ->> 'path') then
      v_status := 'missing';
    else
      raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: record % is missing and not declared missing', r ->> 'path' using errcode = 'P0001';
    end if;
    n_rec := jsonb_set(n_rec, array[replace(v_status, '-', '_')], to_jsonb((n_rec ->> replace(v_status, '-', '_'))::int + 1));
    v_claims := array_append(v_claims, jsonb_build_object('seq', v_seq, 'kind', 'record', 'record_type', r ->> 'type', 'record_id', r ->> 'id', 'path', r ->> 'path',
                                               'sha256', r ->> 'sha256', 'body', v_body, 'claimed_actor', v_actor, 'status', v_status));
  end loop;
  select f into k from jsonb_object_keys(v_files) f
    where f <> 'trace.json' and f not in (select x ->> 'path' from jsonb_array_elements(m -> 'records') x where x ->> 'path' is not null) limit 1;
  if found then
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: file % is not listed in the manifest', left(k, 200) using errcode = 'P0001';
  end if;

  -- attachments: held here by hash, or carried with matching bytes, or declared missing
  if jsonb_typeof(coalesce(m -> 'attachments', '[]'::jsonb)) <> 'array' then
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: manifest attachments are a list' using errcode = 'P0001';
  end if;
  select min(o) into v_dup from (select o, row_number() over (partition by x ->> 'sha256' order by o) as n
                                   from jsonb_array_elements(coalesce(m -> 'attachments', '[]'::jsonb)) with ordinality t(x, o) where x ->> 'sha256' is not null) q where n > 1;
  for r, v_ord in select x, o from jsonb_array_elements(coalesce(m -> 'attachments', '[]'::jsonb)) with ordinality t(x, o) loop
    if jsonb_typeof(r) <> 'object' or coalesce(r ->> 'sha256', '') !~ c_sha or r ->> 'path' is distinct from 'objects/' || (r ->> 'sha256')
       or jsonb_typeof(r -> 'present') is distinct from 'boolean' then
      raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: a manifest attachment is not an object digest with its path and presence, listed once: %', left(r::text, 200) using errcode = 'P0001';
    end if;
    if v_ord = v_dup then
      raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: a manifest attachment is not an object digest with its path and presence, listed once: %', left(r::text, 200) using errcode = 'P0001';
    end if;
    v_seq := v_seq + 1;
    if (r ->> 'present')::boolean then
      if v_objs ? (r ->> 'path') and v_objs ->> (r ->> 'path') is distinct from r ->> 'sha256' then
        raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: attachment % does not match the digest of its bytes in the archive', r ->> 'sha256' using errcode = 'P0001';
      end if;
      -- held by this project: an object of another project only is not held here (finding 9)
      if exists (select 1 from objects o join object_bindings b on b.sha256 = o.sha256
                  where o.sha256 = r ->> 'sha256' and b.project_id = p_project and b.tombstoned_at is null) then v_status := 'held';
      elsif v_objs ? (r ->> 'path') then v_status := 'bytes-verified';
      else raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: attachment % is marked present but its bytes are missing and not declared missing', r ->> 'sha256' using errcode = 'P0001';
      end if;
    elsif v_missing ? (r ->> 'sha256') then v_status := 'missing';
    else raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: attachment % is marked absent but not declared missing', r ->> 'sha256' using errcode = 'P0001';
    end if;
    n_att := jsonb_set(n_att, array[replace(v_status, '-', '_')], to_jsonb((n_att ->> replace(v_status, '-', '_'))::int + 1));
    v_claims := array_append(v_claims, jsonb_build_object('seq', v_seq, 'kind', 'attachment', 'path', r ->> 'path', 'sha256', r ->> 'sha256', 'status', v_status));
  end loop;
  select x into k from jsonb_array_elements_text(v_missing) x
    where x not in (select a ->> 'sha256' from jsonb_array_elements(coalesce(m -> 'attachments', '[]'::jsonb)) a where a ->> 'sha256' is not null)
      and x not in (select y ->> 'path' from jsonb_array_elements(m -> 'records') y where y ->> 'path' is not null)
      and x not in (select y ->> 'id' from jsonb_array_elements(m -> 'records') y where y ->> 'id' is not null) limit 1;
  if found then
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: the completeness report lists % as missing, which the manifest does not list', left(k, 200) using errcode = 'P0001';
  end if;

  -- history: each event once, agreeing with this installation's log and with earlier imports
  select min(o) into v_dup from (select o, row_number() over (partition by x ->> 'request_id' order by o) as n
                                   from jsonb_array_elements(v_hist) with ordinality t(x, o) where x ->> 'request_id' is not null) q where n > 1;
  for r, v_ord in select x, o from jsonb_array_elements(v_hist) with ordinality t(x, o) loop
    if jsonb_typeof(r) <> 'object' or coalesce(r ->> 'request_id', '') !~ c_uuid or coalesce(btrim(r ->> 'operation'), '') = ''
       or length(r ->> 'operation') > 100 or (r ->> 'actor_id' is not null and r ->> 'actor_id' !~ c_uuid)
       or coalesce(r ->> 'at', '') !~ '^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(\.\d+)?([+-]\d{2}(:?\d{2})?|Z)$' then
      raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: a history event is not {at, operation, actor_id, request_id}: %', left(r::text, 200) using errcode = 'P0001';
    end if;
    v_rid := (r ->> 'request_id')::uuid;
    -- a time the pattern admits but the calendar does not (2026-02-30, 25:00) is a named refusal, not an internal error
    -- (PR #363 review 6446387074 low 6)
    begin v_at := (r ->> 'at')::timestamptz;
    exception when data_exception then   -- 22008 out of range, 22009 an offset such as +99:00, 22007 a format the pattern let through
      raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: a history event''s time is not a real time: %', left(r ->> 'at', 40) using errcode = 'P0001';
    end;
    if v_ord = v_dup then
      raise exception 'ERR_CONFLICT: [sdd:invariant] This would break an internal invariant of the records, which no act changes: event % is listed twice in the history (duplicate event)', v_rid using errcode = 'P0001';
    end if;
    v_seq := v_seq + 1;
    select operation, actor_id, project_id into v_log from request_log where request_id = v_rid;
    -- finding 5: an event that this installation logged for another project, or for no project (an organization request), is
    -- refused. The log names the project of the request. The export reads its history from the project's draft versions and
    -- decisions, so these rows also prove the project. A GOD act can delete a draft and its draft_versions row (review 1a H-1).
    -- The log row stays, so the event of a deleted draft is still present.
    if found and v_log.project_id is distinct from p_project
       and not (exists (select 1 from draft_versions where request_id = v_rid and project_id = p_project)
                or exists (select 1 from decisions where request_id = v_rid and project_id = p_project)) then
      raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: event % is a request of this installation outside this project', v_rid using errcode = 'P0001';
    end if;
    if found then
      if v_log.operation is distinct from r ->> 'operation' or v_log.actor_id::text is distinct from r ->> 'actor_id' then
        raise exception 'ERR_CONFLICT: [sdd:invariant] This would break an internal invariant of the records, which no act changes: event % contradicts this installation''s log', v_rid using errcode = 'P0001';
      end if;
      v_status := 'present';
    else
      select operation, claimed_actor into v_prior from recovery_claims where project_id = p_project and kind = 'event' and request_id = v_rid limit 1;
      if not found then v_status := 'claim';
      elsif v_prior.operation = r ->> 'operation' and v_prior.claimed_actor is not distinct from r ->> 'actor_id' then v_status := 'claimed-before';
      else raise exception 'ERR_CONFLICT: [sdd:invariant] This would break an internal invariant of the records, which no act changes: event % was imported before as another operation or actor', v_rid using errcode = 'P0001';
      end if;
    end if;
    n_ev := jsonb_set(n_ev, array[replace(v_status, '-', '_')], to_jsonb((n_ev ->> replace(v_status, '-', '_'))::int + 1));
    v_claims := array_append(v_claims, jsonb_build_object('seq', v_seq, 'kind', 'event', 'operation', r ->> 'operation', 'request_id', v_rid, 'claimed_at', v_at,
                                               'claimed_actor', r ->> 'actor_id', 'status', v_status));
  end loop;

  -- identity mapping: the identity map, else the same id when the export is recorded here and the id is an admitted user.
  -- The map names only actors of this archive; an actor this installation knows maps to itself or not at all, and any other maps to
  -- a different admitted user who is not also an actor of the archive, so no claim is relabelled onto someone else (review medium 1).
  for v_actor in select distinct a from (
      select x ->> 'claimed_actor' a from unnest(v_claims) x union all select m #>> '{export,actor}') s where a is not null loop
    v_actors := v_actors || jsonb_build_object(v_actor, 'null'::jsonb);
  end loop;
  for k, v in select key, value from jsonb_each(v_map) loop
    if not v_actors ? k then
      raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: identity map: % is not an actor of this archive', left(k, 100) using errcode = 'P0001';
    end if;
    if v #>> '{}' = k then continue; end if;   -- confirming an id as itself relabels nobody
    if exists (select 1 from users where id::text = k) then
      raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: identity map: % is a user of this installation and keeps its own id', k using errcode = 'P0001';
    end if;
    if v_actors ? (v #>> '{}') then
      raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: identity map: % is itself an actor of this archive; two actors cannot become one user', v #>> '{}' using errcode = 'P0001';
    end if;
  end loop;
  if (select count(distinct value) from jsonb_each(v_map)) <> (select count(*) from jsonb_each(v_map)) then
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: identity map: two archive actors map to the same user' using errcode = 'P0001';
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
      from unnest(v_claims) x;
  return log_and_return(p_request_id, 'import_project_archive', p_actor, v_resp);
end $function$;
revoke execute on function import_project_archive(uuid, jsonb, jsonb, text, uuid, uuid) from public, anon, authenticated;
grant execute on function import_project_archive(uuid, jsonb, jsonb, text, uuid, uuid) to service_role;
