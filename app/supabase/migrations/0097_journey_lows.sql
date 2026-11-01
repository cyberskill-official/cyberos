-- CyberOS SDD — schema v0, part 97: the user-journey lows of the 2026-11 monthly review (DEC-155 (e): lows a user meets are not
-- batched). Both functions are redefined unchanged except for the lines marked; their grants stand (create or replace keeps them).
--
-- first_owner             also refuses (other-identity) an account that carries a password: an account made through the admin API
--                         with a password has no email identity, so 0094's identity check did not see it, and it could have become
--                         the installation's S (PR #364 review 6447969765 low 2).
-- import_project_archive  answers a record file that is not a JSON object, and a history time the pattern admits but the calendar
--                         does not, with ERR_UNPROCESSABLE (422) instead of an internal error (PR #363 reviews 6446637307 low 3,
--                         6446387074 low 6).

create or replace function first_owner(p_actor uuid, p_request_id uuid, p_configured_email text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; v_email text; v_auth jsonb; v_id uuid; v_at timestamptz;
        v_conf text := nullif(lower(btrim(coalesce(p_configured_email, ''))), '');
begin
  perform maintenance_guard();
  -- one first sign-in at a time: a concurrent one waits here, then reads the state the first committed
  lock table installation_settings in exclusive mode;
  v_resp := replay(p_request_id, 'first_owner', p_actor); if v_resp is not null then return v_resp; end if;
  if exists (select 1 from org_admins) or exists (select 1 from installation_decisions where method = 'first-owner') then
    return jsonb_build_object('status', 'refused', 'reason', 'closed');   -- any S ever, not only a current one (review low 4)
  end if;
  select first_owner_email into v_email from installation_settings where id = 1;
  if v_email is not null and v_conf is not null and v_email <> v_conf then
    return jsonb_build_object('status', 'refused', 'reason', 'misconfigured');   -- the settings table and the configuration disagree
  end if;
  v_email := coalesce(v_email, v_conf);
  if v_email is null then return jsonb_build_object('status', 'refused', 'reason', 'not-configured'); end if;
  select to_jsonb(u) into v_auth from auth.users u where u.id = p_actor;
  if v_auth is null or coalesce((v_auth->>'is_anonymous')::boolean, false) or coalesce(v_auth->>'role', 'authenticated') <> 'authenticated' then
    return jsonb_build_object('status', 'refused', 'reason', 'not-a-person');
  end if;
  if v_auth->>'email_confirmed_at' is null then return jsonb_build_object('status', 'refused', 'reason', 'unverified'); end if;
  if lower(btrim(coalesce(v_auth->>'email', ''))) <> v_email then return jsonb_build_object('status', 'refused', 'reason', 'other-email'); end if;
  -- verified by the identity provider for this very address: a Google identity whose verified email is the configured one. The
  -- account's email_confirmed_at survives an email change, so it alone does not prove the configured address (review medium 2).
  if not exists (select 1 from auth.identities i where i.user_id = p_actor and i.provider = 'google'
                   and lower(btrim(coalesce(i.identity_data->>'email', ''))) = v_email and i.identity_data->>'email_verified' = 'true') then
    return jsonb_build_object('status', 'refused', 'reason', 'unverified');
  end if;
  -- an account made in advance with the owner's address (a password sign-up, then linked to Google) would share S with whoever
  -- holds the password: only an account whose identities are all Google is admitted (PR #364 review, low 2)
  -- nor an account that carries a password: one set through the admin API has no email identity for the check above to see
  -- (2026-11 monthly review, PR #364 review 6447969765 low 2)
  if exists (select 1 from auth.identities i where i.user_id = p_actor and i.provider <> 'google')
     or coalesce(v_auth->>'encrypted_password', '') <> '' then
    return jsonb_build_object('status', 'refused', 'reason', 'other-identity');
  end if;
  if not exists (select 1 from users where id = p_actor) then return jsonb_build_object('status', 'refused', 'reason', 'no-user-row'); end if;

  update users set admitted_at = coalesce(admitted_at, now()), admitted_by = coalesce(admitted_by, p_actor) where id = p_actor;
  insert into org_admins (user_id, created_by) values (p_actor, p_actor);
  insert into installation_decisions (method, actor_id, email, request_id) values ('first-owner', p_actor, v_email, p_request_id)
    returning id, decided_at into v_id, v_at;
  return log_and_return(p_request_id, 'first_owner', p_actor, jsonb_build_object('status', 'admitted', 'user_id', p_actor,
    'decision_id', v_id, 'method', 'first-owner', 'decided_at', v_at));
end $$;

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
      -- a record file is a JSON object: a scalar or an array is a named refusal, never an internal error (PR #363 review 6446637307 low 3)
      if jsonb_typeof(v_body) <> 'object' then
        raise exception 'ERR_UNPROCESSABLE: record file % is not a JSON object', r ->> 'path' using errcode = 'P0001';
      end if;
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
    v_rid := (r ->> 'request_id')::uuid;
    -- a time the pattern admits but the calendar does not (2026-02-30, 25:00) is a named refusal, not an internal error
    -- (PR #363 review 6446387074 low 6)
    begin v_at := (r ->> 'at')::timestamptz;
    exception when data_exception then   -- 22008 out of range, 22009 an offset such as +99:00, 22007 a format the pattern let through
      raise exception 'ERR_UNPROCESSABLE: a history event''s time is not a real time: %', left(r ->> 'at', 40) using errcode = 'P0001';
    end;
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
