-- CyberOS SDD — schema v0, part 22: adapter toggles with recorded probes (T-ADAPT01-03; spec v0.3 §9 REQ-ADP-02/04, AC-24; baseline v0.2
-- §7 configuration table; Gate 1 DEC-063). Each configuration generation now carries the server's probe of the adapter's pinned
-- contract against the declared external-tool configuration (nothing executed, nothing inspected on a workstation). An enabled but
-- incompatible adapter refuses projections with its reasons and supported range; only that dependent action is disabled. A probe
-- made against another adapter version is stale and must be redone. Configuration history is readable by members.

alter table adapter_configs add column if not exists probe jsonb;   -- {compatible, declaredVersion, supportedRange, reasons, adapterVersion, templateDigest}

create or replace function adapter_config(p_project uuid, p_adapter text) returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce((select jsonb_build_object('adapter', c.adapter, 'enabled', c.enabled, 'generation', c.generation, 'declared', c.declared, 'probe', c.probe,
                     'by', (select email from users where id = c.actor_id), 'at', c.created_at)
                     from adapter_configs c where c.project_id = p_project and c.adapter = p_adapter order by c.generation desc limit 1),
                  jsonb_build_object('adapter', p_adapter, 'enabled', false, 'generation', 0, 'declared', '{}'::jsonb, 'probe', null));
$$;

drop function if exists set_adapter_config(uuid, text, boolean, jsonb, uuid, uuid);
create or replace function set_adapter_config(p_project uuid, p_adapter text, p_enabled boolean, p_declared jsonb, p_actor uuid, p_request_id uuid, p_probe jsonb default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; v_gen integer;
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
  select coalesce(max(generation), 0) + 1 into v_gen from adapter_configs where project_id = p_project and adapter = p_adapter;
  insert into adapter_configs (project_id, adapter, generation, enabled, declared, probe, actor_id, request_id)
    values (p_project, p_adapter, v_gen, p_enabled, coalesce(p_declared, '{}'::jsonb), p_probe, p_actor, p_request_id);
  return log_and_return(p_request_id, 'set_adapter_config', p_actor, jsonb_build_object('status', 'configured', 'project_id', p_project, 'adapter', p_adapter,
    'enabled', p_enabled, 'generation', v_gen, 'probe', p_probe));
end $$;

-- record_projection (0021) with the compatibility check added after the generation check.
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

-- Adapter states and configuration history of a project (members): what is on, at which generation, declared vs supported.
create or replace function project_adapters(p_project uuid, p_actor uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not is_current_member(p_project, p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;
  return jsonb_build_object('is_approver', is_current_approver(p_project, p_actor),
    'adapters', jsonb_build_array(adapter_config(p_project, 'speckit'), adapter_config(p_project, 'openspec')),
    'history', coalesce((select jsonb_agg(jsonb_build_object('adapter', c.adapter, 'generation', c.generation, 'enabled', c.enabled, 'declared', c.declared,
        'compatible', c.probe->'compatible', 'by', (select email from users where id = c.actor_id), 'at', c.created_at) order by c.created_at desc, c.generation desc)
      from adapter_configs c where c.project_id = p_project), '[]'::jsonb),
    'projections', (select count(*) from projections where project_id = p_project));
end $$;

revoke execute on function adapter_config(uuid, text), set_adapter_config(uuid, text, boolean, jsonb, uuid, uuid, jsonb), project_adapters(uuid, uuid),
  record_projection(uuid, text, text, text, text, integer, text, jsonb, jsonb, jsonb, jsonb, uuid, uuid) from public, anon, authenticated;
grant execute on function adapter_config(uuid, text), set_adapter_config(uuid, text, boolean, jsonb, uuid, uuid, jsonb), project_adapters(uuid, uuid),
  record_projection(uuid, text, text, text, text, integer, text, jsonb, jsonb, jsonb, jsonb, uuid, uuid) to service_role;
