-- CyberOS SDD — schema v0, part 23: adapter version pins and migrations (T-ADAPT01-04; spec v0.3 §9 REQ-ADP-06, AC-28; baseline v0.2
-- §7 "Compatibility and upstream changes"; Gate 1 DEC-063). A project's adapter configuration is pinned to an adapter version. A newer
-- shipped version is never applied automatically: the approver runs a dry-run (re-projection side by side, semantic diff, dropped
-- fields, rollback rehearsal — computed by the server and recorded with its digest), then applies exactly that report, and can roll
-- back. Every step is an immutable record; configuration rows stay as the backup of the previous state; projections already published
-- are kept. Nothing here touches approved subjects, decisions or acceptance.

alter table adapter_configs add column if not exists adapter_version text;

create table if not exists adapter_migrations (
  id                uuid primary key default gen_random_uuid(),
  project_id        uuid not null references projects(id),
  adapter           text not null check (adapter in ('speckit', 'openspec')),
  step              text not null check (step in ('dry_run', 'failed', 'applied', 'rolled_back')),
  from_version      text not null,
  to_version        text not null,
  config_generation integer not null,          -- dry_run/failed: the generation the report was computed at; applied/rolled_back: the generation created
  report            jsonb not null,
  report_sha256     text not null,
  actor_id          uuid not null references users(id),
  request_id        uuid not null unique,
  created_at        timestamptz not null default now()
);
create index if not exists adapter_migrations_project on adapter_migrations (project_id, adapter, created_at desc);
drop trigger if exists adapter_migrations_immutable on adapter_migrations;
create trigger adapter_migrations_immutable before update or delete on adapter_migrations for each row execute function forbid_change();
alter table adapter_migrations enable row level security;
drop policy if exists adapter_migrations_member_read on adapter_migrations;
create policy adapter_migrations_member_read on adapter_migrations for select to authenticated using (is_current_member(project_id, auth.uid()));

create or replace function adapter_config(p_project uuid, p_adapter text) returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce((select jsonb_build_object('adapter', c.adapter, 'enabled', c.enabled, 'generation', c.generation, 'declared', c.declared, 'probe', c.probe,
                     'adapter_version', coalesce(c.adapter_version, c.probe->>'adapterVersion'),
                     'by', (select email from users where id = c.actor_id), 'at', c.created_at)
                     from adapter_configs c where c.project_id = p_project and c.adapter = p_adapter order by c.generation desc limit 1),
                  jsonb_build_object('adapter', p_adapter, 'enabled', false, 'generation', 0, 'declared', '{}'::jsonb, 'probe', null, 'adapter_version', null));
$$;

-- Enable/disable/declare keeps the pin: a first configuration pins the version the server names; changing it later is a migration.
drop function if exists set_adapter_config(uuid, text, boolean, jsonb, uuid, uuid, jsonb);
create or replace function set_adapter_config(p_project uuid, p_adapter text, p_enabled boolean, p_declared jsonb, p_actor uuid, p_request_id uuid,
                                              p_probe jsonb default null, p_adapter_version text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; v_gen integer; v_pin text;
begin
  v_resp := replay(p_request_id); if v_resp is not null then return v_resp; end if;
  if not is_current_approver(p_project, p_actor) then raise exception 'ERR_FORBIDDEN: only the designated approver manages project adapters (U-04)' using errcode = 'P0001'; end if;
  if p_adapter is null or p_adapter not in ('speckit', 'openspec') then raise exception 'ERR_UNPROCESSABLE: adapter must be speckit or openspec (catalog)' using errcode = 'P0001'; end if;
  if p_enabled is null then raise exception 'ERR_UNPROCESSABLE: enabled is required' using errcode = 'P0001'; end if;
  if p_declared is not null and jsonb_typeof(p_declared) <> 'object' then raise exception 'ERR_UNPROCESSABLE: declared must be an object' using errcode = 'P0001'; end if;
  if p_probe is not null and (jsonb_typeof(p_probe) <> 'object' or jsonb_typeof(p_probe->'compatible') <> 'boolean') then
    raise exception 'ERR_UNPROCESSABLE: probe must be an object with a boolean compatible' using errcode = 'P0001';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('adapter:' || p_project || ':' || p_adapter, 0));
  v_pin := adapter_config(p_project, p_adapter)->>'adapter_version';
  if v_pin is not null and p_adapter_version is not null and p_adapter_version <> v_pin then
    raise exception 'ERR_UNPROCESSABLE: % is pinned to adapter version %; changing it is a migration — dry-run first (REQ-ADP-06)', p_adapter, v_pin using errcode = 'P0001';
  end if;
  select coalesce(max(generation), 0) + 1 into v_gen from adapter_configs where project_id = p_project and adapter = p_adapter;
  insert into adapter_configs (project_id, adapter, generation, enabled, declared, probe, adapter_version, actor_id, request_id)
    values (p_project, p_adapter, v_gen, p_enabled, coalesce(p_declared, '{}'::jsonb), p_probe, coalesce(v_pin, p_adapter_version), p_actor, p_request_id);
  return log_and_return(p_request_id, 'set_adapter_config', p_actor, jsonb_build_object('status', 'configured', 'project_id', p_project, 'adapter', p_adapter,
    'enabled', p_enabled, 'generation', v_gen, 'probe', p_probe, 'adapter_version', coalesce(v_pin, p_adapter_version)));
end $$;

-- record_projection (0022) with the pinned-version check added.
create or replace function record_projection(p_revision uuid, p_revision_sha256 text, p_adapter text, p_adapter_version text, p_template_digest text,
  p_config_generation integer, p_namespace text, p_files jsonb, p_mapping jsonb, p_loss jsonb, p_diagnostics jsonb, p_actor uuid, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; r package_revisions; v_cfg jsonb; v_existing projections; f jsonb; v_paths text[] := '{}'; v_manifest jsonb; v_id uuid;
begin
  v_resp := replay(p_request_id); if v_resp is not null then return v_resp; end if;
  select * into r from package_revisions where id = p_revision;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if not is_current_member(r.project_id, p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;
  if r.status not in ('approved', 'superseded') then raise exception 'ERR_UNPROCESSABLE: only an approved revision is projected (status %)', r.status using errcode = 'P0001'; end if;
  if p_revision_sha256 is distinct from r.content_sha256 then raise exception 'ERR_STALE: revision digest does not match' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtextextended('adapter:' || r.project_id || ':' || p_adapter, 0));   -- serializes with configuration changes
  v_cfg := adapter_config(r.project_id, p_adapter);
  if not (v_cfg->>'enabled')::boolean then
    raise exception 'ERR_UNPROCESSABLE: adapter % is not enabled for this project; native work is unaffected (REQ-ADP-04)', p_adapter using errcode = 'P0001';
  end if;
  if (v_cfg->>'generation')::integer is distinct from p_config_generation then
    raise exception 'ERR_STALE: adapter configuration changed (generation % now %); a late projection is refused (REQ-ADP-04)', p_config_generation, v_cfg->>'generation' using errcode = 'P0001';
  end if;
  if v_cfg->'probe' is not null and v_cfg->'probe' <> 'null'::jsonb and not coalesce((v_cfg->'probe'->>'compatible')::boolean, false) then   -- 0022: incompatible = dependent action disabled
    raise exception 'ERR_UNPROCESSABLE: adapter % is incompatible with the declared tool configuration (%; supported %); native work is unaffected (REQ-ADP-04)',
      p_adapter, (select string_agg(x, '; ') from jsonb_array_elements_text(coalesce(v_cfg->'probe'->'reasons', '[]'::jsonb)) x), v_cfg->'probe'->>'supportedRange' using errcode = 'P0001';
  end if;
  if (v_cfg->>'adapter_version') is not null and (v_cfg->>'adapter_version') is distinct from p_adapter_version then   -- 0023: the pinned adapter version
    raise exception 'ERR_STALE: this project is pinned to % adapter version %, not %; versions change only through a migration (REQ-ADP-06)', p_adapter, v_cfg->>'adapter_version', p_adapter_version using errcode = 'P0001';
  end if;
  if v_cfg->'probe' is not null and v_cfg->'probe' <> 'null'::jsonb and (v_cfg->'probe'->>'adapterVersion') is distinct from p_adapter_version then
    raise exception 'ERR_STALE: the configuration was probed against adapter version %, not %; re-probe by saving the configuration again', v_cfg->'probe'->>'adapterVersion', p_adapter_version using errcode = 'P0001';
  end if;
  select * into v_existing from projections where revision_id = p_revision and adapter = p_adapter and adapter_version = p_adapter_version
    and template_digest = p_template_digest and config_generation = p_config_generation;
  if found then
    return log_and_return(p_request_id, 'record_projection', p_actor, jsonb_build_object('status', 'unchanged', 'projection_id', v_existing.id,
      'manifest_sha256', v_existing.manifest_sha256, 'files', jsonb_array_length(v_existing.files)));
  end if;
  if jsonb_typeof(p_files) is distinct from 'array' or jsonb_array_length(p_files) = 0 then raise exception 'ERR_UNPROCESSABLE: files must be a non-empty array' using errcode = 'P0001'; end if;
  for f in select * from jsonb_array_elements(p_files) loop
    if coalesce(f->>'path', '') !~ '^[A-Za-z0-9._-][A-Za-z0-9._/-]*$' or (f->>'path') ~ '(^|/)\.\.(/|$)' or (f->>'path') ~ '//' then
      raise exception 'ERR_UNPROCESSABLE: unsafe projected path %', f->>'path' using errcode = 'P0001';
    end if;
    if (f->>'path') = any (v_paths) then raise exception 'ERR_UNPROCESSABLE: duplicate projected path %', f->>'path' using errcode = 'P0001'; end if;
    if jsonb_typeof(f->'content') is distinct from 'string' or encode(sha256(convert_to(f->>'content', 'UTF8')), 'hex') is distinct from f->>'sha256'
       or octet_length(convert_to(f->>'content', 'UTF8')) is distinct from (f->>'bytes')::integer then
      raise exception 'ERR_UNPROCESSABLE: projected file % does not match its digest or size', f->>'path' using errcode = 'P0001';
    end if;
    v_paths := v_paths || (f->>'path');
  end loop;
  if exists (select 1 from jsonb_array_elements(coalesce(p_diagnostics, '[]'::jsonb)) x where x->>'severity' = 'error') then
    raise exception 'ERR_UNPROCESSABLE: the projection failed validation; nothing was published' using errcode = 'P0001';
  end if;
  v_manifest := jsonb_build_object('schema', 'cyberos-projection/1', 'adapter', p_adapter, 'adapter_version', p_adapter_version, 'template_digest', p_template_digest,
    'config_generation', p_config_generation, 'namespace', p_namespace, 'source', jsonb_build_object('revision_id', p_revision, 'rev', r.rev, 'content_sha256', r.content_sha256),
    'files', (select jsonb_agg(jsonb_build_object('path', x->>'path', 'sha256', x->>'sha256', 'bytes', (x->>'bytes')::integer) order by x->>'path') from jsonb_array_elements(p_files) x),
    'losses', jsonb_array_length(coalesce(p_loss->'losses', '[]'::jsonb)), 'gaps', jsonb_array_length(coalesce(p_loss->'gaps', '[]'::jsonb)),
    'authority', 'none — export only; approvals, scope and acceptance are CyberOS records');
  insert into projections (project_id, package_id, revision_id, revision_sha256, adapter, adapter_version, template_digest, config_generation, namespace,
                           files, mapping, loss, diagnostics, manifest, manifest_sha256, request_id, created_by)
    values (r.project_id, r.package_id, p_revision, r.content_sha256, p_adapter, p_adapter_version, p_template_digest, p_config_generation, p_namespace,
            p_files, coalesce(p_mapping, '[]'::jsonb), coalesce(p_loss, '{}'::jsonb), coalesce(p_diagnostics, '[]'::jsonb), v_manifest, canonical_sha256(v_manifest), p_request_id, p_actor)
    returning id into v_id;
  return log_and_return(p_request_id, 'record_projection', p_actor, jsonb_build_object('status', 'published', 'projection_id', v_id,
    'manifest_sha256', canonical_sha256(v_manifest), 'files', jsonb_array_length(p_files)));
end $$;

-- Everything the server needs for a dry-run: each package's current approved revision with its predecessor, and the files of the
-- latest projection of it made with the currently pinned version (for the rollback rehearsal). Members only.
create or replace function project_projection_sources(p_project uuid, p_adapter text, p_actor uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_cfg jsonb;
begin
  if not is_current_member(p_project, p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;
  v_cfg := adapter_config(p_project, p_adapter);
  return jsonb_build_object('config', v_cfg, 'sources', coalesce((select jsonb_agg(projection_source(p.current_approved_revision, p_adapter, p_actor)
        || jsonb_build_object('published', (select jsonb_build_object('id', x.id, 'manifest', x.manifest, 'config_generation', x.config_generation)
              from projections x where x.revision_id = p.current_approved_revision and x.adapter = p_adapter and x.adapter_version = v_cfg->>'adapter_version'
              order by x.created_at desc limit 1)) order by p.created_at)
      from packages p where p.project_id = p_project and p.current_approved_revision is not null), '[]'::jsonb));
end $$;

-- Dry-run (or failed dry-run): A records the server's report for from → to at the current configuration generation.
create or replace function record_migration_dry_run(p_project uuid, p_adapter text, p_from text, p_to text, p_report jsonb, p_ok boolean, p_actor uuid, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; v_cfg jsonb; v_id uuid;
begin
  v_resp := replay(p_request_id); if v_resp is not null then return v_resp; end if;
  if not is_current_approver(p_project, p_actor) then raise exception 'ERR_FORBIDDEN: only the designated approver migrates project adapters' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtextextended('adapter:' || p_project || ':' || p_adapter, 0));
  v_cfg := adapter_config(p_project, p_adapter);
  if (v_cfg->>'generation')::integer = 0 then raise exception 'ERR_UNPROCESSABLE: % has never been configured for this project; nothing to migrate', p_adapter using errcode = 'P0001'; end if;
  if p_from is distinct from v_cfg->>'adapter_version' then raise exception 'ERR_STALE: the project is pinned to %, not %', v_cfg->>'adapter_version', p_from using errcode = 'P0001'; end if;
  if p_to is null or p_to = p_from then raise exception 'ERR_UNPROCESSABLE: the target version must differ from the pinned version' using errcode = 'P0001'; end if;
  if jsonb_typeof(p_report) is distinct from 'object' or p_ok is null then raise exception 'ERR_UNPROCESSABLE: report and ok are required' using errcode = 'P0001'; end if;
  insert into adapter_migrations (project_id, adapter, step, from_version, to_version, config_generation, report, report_sha256, actor_id, request_id)
    values (p_project, p_adapter, case when p_ok then 'dry_run' else 'failed' end, p_from, p_to, (v_cfg->>'generation')::integer, p_report, canonical_sha256(p_report), p_actor, p_request_id)
    returning id into v_id;
  return log_and_return(p_request_id, 'record_migration_dry_run', p_actor, jsonb_build_object('status', case when p_ok then 'dry_run' else 'failed' end,
    'migration_id', v_id, 'report_sha256', canonical_sha256(p_report), 'from_version', p_from, 'to_version', p_to, 'config_generation', (v_cfg->>'generation')::integer));
end $$;

-- Apply exactly a recorded successful dry-run whose configuration has not changed since; the previous generation stays as the backup.
create or replace function apply_adapter_migration(p_project uuid, p_adapter text, p_to text, p_report_sha256 text, p_probe jsonb, p_actor uuid, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; v_cfg jsonb; m adapter_migrations; v_gen integer;
begin
  v_resp := replay(p_request_id); if v_resp is not null then return v_resp; end if;
  if not is_current_approver(p_project, p_actor) then raise exception 'ERR_FORBIDDEN: only the designated approver migrates project adapters' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtextextended('adapter:' || p_project || ':' || p_adapter, 0));
  v_cfg := adapter_config(p_project, p_adapter);
  select * into m from adapter_migrations where project_id = p_project and adapter = p_adapter order by created_at desc, id desc limit 1;
  if not found or m.step not in ('dry_run', 'failed') then raise exception 'ERR_UNPROCESSABLE: no dry-run recorded for this migration; dry-run first (REQ-ADP-06)' using errcode = 'P0001'; end if;
  if m.step = 'failed' then raise exception 'ERR_UNPROCESSABLE: the latest dry-run failed; the current configuration stays (REQ-ADP-06)' using errcode = 'P0001'; end if;
  if m.to_version is distinct from p_to or m.report_sha256 is distinct from p_report_sha256 then
    raise exception 'ERR_STALE: this is not the latest recorded dry-run (target or report digest differs)' using errcode = 'P0001';
  end if;
  if m.config_generation is distinct from (v_cfg->>'generation')::integer or m.from_version is distinct from v_cfg->>'adapter_version' then
    raise exception 'ERR_STALE: the configuration changed since the dry-run; dry-run again' using errcode = 'P0001';
  end if;
  if p_probe is null or jsonb_typeof(p_probe->'compatible') <> 'boolean' or not (p_probe->>'compatible')::boolean or (p_probe->>'adapterVersion') is distinct from p_to then
    raise exception 'ERR_UNPROCESSABLE: version % is not compatible with the declared configuration; the current configuration stays', p_to using errcode = 'P0001';
  end if;
  v_gen := (v_cfg->>'generation')::integer + 1;
  insert into adapter_configs (project_id, adapter, generation, enabled, declared, probe, adapter_version, actor_id, request_id)
    values (p_project, p_adapter, v_gen, (v_cfg->>'enabled')::boolean, v_cfg->'declared', p_probe, p_to, p_actor, gen_random_uuid());
  insert into adapter_migrations (project_id, adapter, step, from_version, to_version, config_generation, report, report_sha256, actor_id, request_id)
    values (p_project, p_adapter, 'applied', m.from_version, p_to, v_gen, jsonb_build_object('dry_run', m.id), m.report_sha256, p_actor, p_request_id);
  return log_and_return(p_request_id, 'apply_adapter_migration', p_actor, jsonb_build_object('status', 'applied', 'adapter', p_adapter, 'from_version', m.from_version,
    'to_version', p_to, 'generation', v_gen, 'backup_generation', v_gen - 1));
end $$;

-- Roll back the latest applied migration: a new generation pinned to the previous version (history kept; nothing deleted).
create or replace function rollback_adapter_migration(p_project uuid, p_adapter text, p_probe jsonb, p_actor uuid, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; v_cfg jsonb; m adapter_migrations; v_gen integer;
begin
  v_resp := replay(p_request_id); if v_resp is not null then return v_resp; end if;
  if not is_current_approver(p_project, p_actor) then raise exception 'ERR_FORBIDDEN: only the designated approver migrates project adapters' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtextextended('adapter:' || p_project || ':' || p_adapter, 0));
  v_cfg := adapter_config(p_project, p_adapter);
  select * into m from adapter_migrations where project_id = p_project and adapter = p_adapter and step in ('applied', 'rolled_back') order by created_at desc, id desc limit 1;
  if not found or m.step <> 'applied' or m.to_version is distinct from v_cfg->>'adapter_version' then
    raise exception 'ERR_UNPROCESSABLE: no applied migration to roll back for the pinned version' using errcode = 'P0001';
  end if;
  if p_probe is null or (p_probe->>'adapterVersion') is distinct from m.from_version then raise exception 'ERR_UNPROCESSABLE: probe of the previous version is required' using errcode = 'P0001'; end if;
  v_gen := (v_cfg->>'generation')::integer + 1;
  insert into adapter_configs (project_id, adapter, generation, enabled, declared, probe, adapter_version, actor_id, request_id)
    values (p_project, p_adapter, v_gen, (v_cfg->>'enabled')::boolean, v_cfg->'declared', p_probe, m.from_version, p_actor, gen_random_uuid());
  insert into adapter_migrations (project_id, adapter, step, from_version, to_version, config_generation, report, report_sha256, actor_id, request_id)
    values (p_project, p_adapter, 'rolled_back', m.to_version, m.from_version, v_gen, jsonb_build_object('applied', m.id), m.report_sha256, p_actor, p_request_id);
  return log_and_return(p_request_id, 'rollback_adapter_migration', p_actor, jsonb_build_object('status', 'rolled_back', 'adapter', p_adapter,
    'from_version', m.to_version, 'to_version', m.from_version, 'generation', v_gen));
end $$;

-- project_adapters (0022) gains pins and migration history.
create or replace function project_adapters(p_project uuid, p_actor uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not is_current_member(p_project, p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;
  return jsonb_build_object('is_approver', is_current_approver(p_project, p_actor),
    'adapters', jsonb_build_array(adapter_config(p_project, 'speckit'), adapter_config(p_project, 'openspec')),
    'history', coalesce((select jsonb_agg(jsonb_build_object('adapter', c.adapter, 'generation', c.generation, 'enabled', c.enabled, 'declared', c.declared,
        'adapter_version', coalesce(c.adapter_version, c.probe->>'adapterVersion'), 'compatible', c.probe->'compatible', 'by', (select email from users where id = c.actor_id), 'at', c.created_at)
        order by c.created_at desc, c.generation desc) from adapter_configs c where c.project_id = p_project), '[]'::jsonb),
    'migrations', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'adapter', m.adapter, 'step', m.step, 'from_version', m.from_version, 'to_version', m.to_version,
        'config_generation', m.config_generation, 'report_sha256', m.report_sha256, 'report', m.report, 'by', (select email from users where id = m.actor_id), 'at', m.created_at)
        order by m.created_at desc) from adapter_migrations m where m.project_id = p_project), '[]'::jsonb),
    'projections', (select count(*) from projections where project_id = p_project));
end $$;

revoke execute on function adapter_config(uuid, text), set_adapter_config(uuid, text, boolean, jsonb, uuid, uuid, jsonb, text), project_adapters(uuid, uuid),
  record_projection(uuid, text, text, text, text, integer, text, jsonb, jsonb, jsonb, jsonb, uuid, uuid), project_projection_sources(uuid, text, uuid),
  record_migration_dry_run(uuid, text, text, text, jsonb, boolean, uuid, uuid), apply_adapter_migration(uuid, text, text, text, jsonb, uuid, uuid),
  rollback_adapter_migration(uuid, text, jsonb, uuid, uuid) from public, anon, authenticated;
grant execute on function adapter_config(uuid, text), set_adapter_config(uuid, text, boolean, jsonb, uuid, uuid, jsonb, text), project_adapters(uuid, uuid),
  record_projection(uuid, text, text, text, text, integer, text, jsonb, jsonb, jsonb, jsonb, uuid, uuid), project_projection_sources(uuid, text, uuid),
  record_migration_dry_run(uuid, text, text, text, jsonb, boolean, uuid, uuid), apply_adapter_migration(uuid, text, text, text, jsonb, uuid, uuid),
  rollback_adapter_migration(uuid, text, jsonb, uuid, uuid) to service_role;
revoke all on adapter_migrations from anon;
grant select on adapter_migrations to authenticated;
grant all on adapter_migrations to service_role;
