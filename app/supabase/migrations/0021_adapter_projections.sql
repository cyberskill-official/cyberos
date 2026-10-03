-- CyberOS SDD — schema v0, part 21: toolkit adapter configuration and projections (T-ADAPT01-01, groundwork for T-ADAPT01-03;
-- spec v0.3 §9 REQ-ADP-02/03/04/05, AC-24/25; baseline v0.2 §7; ADR-002; architecture §2 adapter_configs/projections, §6; Gate 1 DEC-063).
-- Adapters are off by default and project-scoped. The approver (A) enables or disables an adapter from the catalog this build ships
-- (S's catalog, U-04); every change is a new configuration generation, and a projection names the generation it was made under, so a
-- late write after a change is refused (REQ-ADP-04). A projection is an immutable export of one identified approved revision — its
-- files, stable-ID mapping, losses and diagnostics stored in one row, i.e. published atomically or not at all. Nothing here writes
-- decisions, scope, authorization or acceptance, and nothing parses toolkit output back (parseProposal excluded; C-19).

create table if not exists adapter_configs (
  id          uuid primary key default gen_random_uuid(),
  project_id  uuid not null references projects(id),
  adapter     text not null check (adapter in ('speckit', 'openspec')),
  generation  integer not null check (generation >= 1),
  enabled     boolean not null,
  declared    jsonb not null default '{}'::jsonb,       -- the project's declared external-tool configuration (probe input)
  actor_id    uuid not null references users(id),
  request_id  uuid not null unique,
  created_at  timestamptz not null default now(),
  unique (project_id, adapter, generation)
);

create table if not exists projections (
  id                uuid primary key default gen_random_uuid(),
  project_id        uuid not null references projects(id),
  package_id        uuid not null references packages(id),
  revision_id       uuid not null references package_revisions(id),
  revision_sha256   text not null,
  adapter           text not null,
  adapter_version   text not null,
  template_digest   text not null check (template_digest ~ '^[0-9a-f]{64}$'),
  config_generation integer not null,
  namespace         text not null,
  files             jsonb not null,      -- [{path, sha256, bytes, content}]
  mapping           jsonb not null,
  loss              jsonb not null,
  diagnostics       jsonb not null,
  manifest          jsonb not null,
  manifest_sha256   text not null,
  request_id        uuid not null unique,
  created_by        uuid not null references users(id),
  created_at        timestamptz not null default now(),
  unique (revision_id, adapter, adapter_version, template_digest, config_generation)   -- idempotent operation/base/configuration key
);
create index if not exists projections_revision on projections (revision_id, created_at desc);

drop trigger if exists adapter_configs_immutable on adapter_configs;
create trigger adapter_configs_immutable before update or delete on adapter_configs for each row execute function forbid_change();
drop trigger if exists projections_immutable on projections;
create trigger projections_immutable before update or delete on projections for each row execute function forbid_change();

alter table adapter_configs enable row level security;
alter table projections enable row level security;
drop policy if exists adapter_configs_member_read on adapter_configs;
create policy adapter_configs_member_read on adapter_configs for select to authenticated using (is_current_member(project_id, auth.uid()));
drop policy if exists projections_member_read on projections;
create policy projections_member_read on projections for select to authenticated using (is_current_member(project_id, auth.uid()));

-- Current configuration of one adapter in one project (absent = never configured = disabled, generation 0).
create or replace function adapter_config(p_project uuid, p_adapter text) returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce((select jsonb_build_object('adapter', c.adapter, 'enabled', c.enabled, 'generation', c.generation, 'declared', c.declared,
                     'by', (select email from users where id = c.actor_id), 'at', c.created_at)
                     from adapter_configs c where c.project_id = p_project and c.adapter = p_adapter order by c.generation desc limit 1),
                  jsonb_build_object('adapter', p_adapter, 'enabled', false, 'generation', 0, 'declared', '{}'::jsonb));
$$;

-- A enables/disables an adapter or changes its declared tool configuration; every call is a new generation (history kept).
create or replace function set_adapter_config(p_project uuid, p_adapter text, p_enabled boolean, p_declared jsonb, p_actor uuid, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; v_gen integer;
begin
  v_resp := replay(p_request_id); if v_resp is not null then return v_resp; end if;
  if not is_current_approver(p_project, p_actor) then raise exception 'ERR_FORBIDDEN: only the designated approver manages project adapters (U-04)' using errcode = 'P0001'; end if;
  if p_adapter is null or p_adapter not in ('speckit', 'openspec') then raise exception 'ERR_UNPROCESSABLE: adapter must be speckit or openspec (catalog)' using errcode = 'P0001'; end if;
  if p_enabled is null then raise exception 'ERR_UNPROCESSABLE: enabled is required' using errcode = 'P0001'; end if;
  if p_declared is not null and jsonb_typeof(p_declared) <> 'object' then raise exception 'ERR_UNPROCESSABLE: declared must be an object' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtextextended('adapter:' || p_project || ':' || p_adapter, 0));
  select coalesce(max(generation), 0) + 1 into v_gen from adapter_configs where project_id = p_project and adapter = p_adapter;
  insert into adapter_configs (project_id, adapter, generation, enabled, declared, actor_id, request_id)
    values (p_project, p_adapter, v_gen, p_enabled, coalesce(p_declared, '{}'::jsonb), p_actor, p_request_id);
  return log_and_return(p_request_id, 'set_adapter_config', p_actor, jsonb_build_object('status', 'configured', 'project_id', p_project, 'adapter', p_adapter,
    'enabled', p_enabled, 'generation', v_gen));
end $$;

-- What the server needs to compute a projection: the exact revision, its predecessor (delta base), its package ordinal (stable
-- feature number), the project name and the adapter configuration. Members only.
create or replace function projection_source(p_revision uuid, p_adapter text, p_actor uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare r package_revisions; v jsonb;
begin
  select * into r from package_revisions where id = p_revision;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if not is_current_member(r.project_id, p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;
  select jsonb_build_object('revision_id', r.id, 'rev', r.rev, 'status', r.status, 'content', r.content, 'content_sha256', r.content_sha256, 'created_at', r.created_at,
      'package_id', p.id, 'package_title', p.title, 'project_id', r.project_id, 'project_name', pr.name,
      'package_ordinal', (select count(*) from packages q where q.project_id = p.project_id and (q.created_at, q.id) <= (p.created_at, p.id)),
      'config', adapter_config(r.project_id, p_adapter),
      'predecessor', (select jsonb_build_object('revision_id', q.id, 'rev', q.rev, 'status', q.status, 'content', q.content, 'content_sha256', q.content_sha256)
                        from package_revisions q where q.id = r.predecessor_id))   -- the base an OpenSpec delta is computed against
    into v from packages p join projects pr on pr.id = p.project_id where p.id = r.package_id;
  return v;
end $$;

-- Publish one projection atomically. Re-checks everything the server computed against: membership, exact approved revision digest,
-- adapter enabled at that configuration generation (a late write after a change is refused), file integrity and safe paths, and
-- no error diagnostics. The same revision/adapter/version/template/generation returns the existing projection (idempotent retry).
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

-- Projections of a revision (members only): metadata, losses and diagnostics; file contents via projection_files.
create or replace function revision_projections(p_revision uuid, p_actor uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_project uuid;
begin
  select project_id into v_project from package_revisions where id = p_revision;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if not is_current_member(v_project, p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;
  return jsonb_build_object(
    'adapters', jsonb_build_array(adapter_config(v_project, 'speckit'), adapter_config(v_project, 'openspec')),
    'projections', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'adapter', p.adapter, 'adapter_version', p.adapter_version, 'template_digest', p.template_digest,
        'config_generation', p.config_generation, 'namespace', p.namespace, 'manifest', p.manifest, 'manifest_sha256', p.manifest_sha256, 'loss', p.loss,
        'diagnostics', p.diagnostics, 'by', (select email from users where id = p.created_by), 'at', p.created_at,
        'current_generation', p.config_generation = (adapter_config(v_project, p.adapter)->>'generation')::integer) order by p.created_at desc)
      from projections p where p.revision_id = p_revision), '[]'::jsonb));
end $$;

create or replace function projection_files(p_projection uuid, p_actor uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare p projections;
begin
  select * into p from projections where id = p_projection;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if not is_current_member(p.project_id, p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;
  return jsonb_build_object('manifest', p.manifest, 'manifest_sha256', p.manifest_sha256, 'namespace', p.namespace, 'files', p.files);
end $$;

-- Privileges: service_role only for functions (0012 default privileges; stated for the probes); member reads via RLS.
revoke execute on function adapter_config(uuid, text), set_adapter_config(uuid, text, boolean, jsonb, uuid, uuid), projection_source(uuid, text, uuid),
  record_projection(uuid, text, text, text, text, integer, text, jsonb, jsonb, jsonb, jsonb, uuid, uuid), revision_projections(uuid, uuid), projection_files(uuid, uuid)
  from public, anon, authenticated;
grant execute on function adapter_config(uuid, text), set_adapter_config(uuid, text, boolean, jsonb, uuid, uuid), projection_source(uuid, text, uuid),
  record_projection(uuid, text, text, text, text, integer, text, jsonb, jsonb, jsonb, jsonb, uuid, uuid), revision_projections(uuid, uuid), projection_files(uuid, uuid)
  to service_role;
revoke all on adapter_configs, projections from anon;
grant select on adapter_configs, projections to authenticated;
grant all on adapter_configs, projections to service_role;
