-- T-STATE02-09 (revision v0.39, DEC-556; spec REQ-UI-03 (7), AC-93): after a lost answer and a new read of the page, a second press
-- is a new request. These two functions do not record the same thing two times: they answer with the record that exists, give it
-- the status `unchanged` and write nothing. No table and no data change; duplicates that exist stay.

-- set_adapter_config: under the adapter lock, the newest generation is compared with the four values that this call would store.
-- The rest of the body is as before.
CREATE OR REPLACE FUNCTION public.set_adapter_config(p_project uuid, p_adapter text, p_enabled boolean, p_declared jsonb, p_actor uuid, p_request_id uuid, p_probe jsonb DEFAULT NULL::jsonb, p_adapter_version text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_gen integer; v_pin text; c adapter_configs;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'set_adapter_config', p_actor); if v_resp is not null then return v_resp; end if;
  if not is_current_approver(p_project, p_actor) then if not god_set_aside('sdd:not_approver', 'projects', p_project) then raise exception 'ERR_FORBIDDEN: [sdd:not_approver] This is refused because only the project''s designated approver does this. Ask the approver, or ask the organization owner to appoint a new approver. Detail: only the designated approver manages project adapters (U-04)' using errcode = 'P0001'; end if; end if;
  if p_adapter is null or p_adapter not in ('speckit', 'openspec') then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: adapter must be speckit or openspec (catalog)' using errcode = 'P0001'; end if;
  if p_enabled is null then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: enabled is required' using errcode = 'P0001'; end if;
  if p_declared is not null and jsonb_typeof(p_declared) <> 'object' then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: declared must be an object' using errcode = 'P0001'; end if;
  if p_probe is not null and (jsonb_typeof(p_probe) <> 'object' or jsonb_typeof(p_probe->'compatible') <> 'boolean') then
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: probe must be an object with a boolean compatible' using errcode = 'P0001';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('adapter:' || p_project || ':' || p_adapter, 0));
  v_pin := adapter_config(p_project, p_adapter)->>'adapter_version';
  if v_pin is not null and p_adapter_version is not null and p_adapter_version <> v_pin then
    if not god_set_aside('sdd:adapter_pinned', 'projects', p_project) then raise exception 'ERR_UNPROCESSABLE: [sdd:adapter_pinned] This is refused because the project is pinned to another toolkit export version; a version changes only through a migration. Dry-run a migration first. Detail: % is pinned to adapter version %; changing it is a migration — dry-run first (REQ-ADP-06)', p_adapter, v_pin using errcode = 'P0001'; end if;
  end if;
  -- the same settings as the newest generation: the answer is that generation, nothing is written, and no projection goes stale
  select * into c from adapter_configs where project_id = p_project and adapter = p_adapter order by generation desc limit 1;
  if found and c.enabled = p_enabled and c.declared = coalesce(p_declared, '{}'::jsonb) and c.probe is not distinct from p_probe
     and c.adapter_version is not distinct from coalesce(v_pin, p_adapter_version) then
    return jsonb_build_object('status', 'unchanged', 'project_id', p_project, 'adapter', p_adapter,
      'enabled', c.enabled, 'generation', c.generation, 'probe', c.probe, 'adapter_version', c.adapter_version);
  end if;
  select coalesce(max(generation), 0) + 1 into v_gen from adapter_configs where project_id = p_project and adapter = p_adapter;
  insert into adapter_configs (project_id, adapter, generation, enabled, declared, probe, adapter_version, actor_id, request_id)
    values (p_project, p_adapter, v_gen, p_enabled, coalesce(p_declared, '{}'::jsonb), p_probe, coalesce(v_pin, p_adapter_version), p_actor, p_request_id);
  return log_and_return(p_request_id, 'set_adapter_config', p_actor, jsonb_build_object('status', 'configured', 'project_id', p_project, 'adapter', p_adapter,
    'enabled', p_enabled, 'generation', v_gen, 'probe', p_probe, 'adapter_version', coalesce(v_pin, p_adapter_version)));
end $function$;

-- select_context: under a lock for each conversation, a selection of the same reference and content fingerprint that is not removed is
-- the answer. A changed content is a new selection, as before. The rest of the body is as before.
CREATE OR REPLACE FUNCTION public.select_context(p_conversation uuid, p_ref_type text, p_ref_id text, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_project uuid; v_sha text; v_id uuid;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'select_context', p_actor); if v_resp is not null then return v_resp; end if;
  select project_id into v_project from conversations where id = p_conversation and status = 'open';
  if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  if not is_current_member(v_project, p_actor) then if not god_set_aside('C-06-membership', 'conversations', p_conversation) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;
  -- the lock of one conversation, as in create_inference_request: the second of two copies in flight waits, then reads the first row
  perform 1 from conversations where id = p_conversation for no key update;
  if p_ref_type = 'draft' then
    select v.content_sha256 into v_sha from drafts d join draft_versions v on v.draft_id = d.id and v.kind = 'accepted' and v.version = d.current_version
      where d.id = p_ref_id::uuid and d.project_id = v_project;
  elsif p_ref_type = 'object' then
    select o.sha256 into v_sha from objects o join object_bindings b on b.sha256 = o.sha256 and b.project_id = v_project and b.tombstoned_at is null
      where o.sha256 = p_ref_id;
  else
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: unknown ref_type' using errcode = 'P0001';
  end if;
  if v_sha is null then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;   -- not in this project (or no content yet): same answer as absent
  -- the same reference with the same content is selected and not removed: the answer is that selection, and nothing is written
  select id into v_id from context_selections
    where conversation_id = p_conversation and removed_at is null and ref_type = p_ref_type and ref_id = p_ref_id and content_sha256 = v_sha
    order by created_at, id limit 1;
  if found then return jsonb_build_object('status', 'unchanged', 'selection_id', v_id, 'content_sha256', v_sha); end if;
  insert into context_selections (conversation_id, project_id, ref_type, ref_id, content_sha256, created_by)
    values (p_conversation, v_project, p_ref_type, p_ref_id, v_sha, p_actor) returning id into v_id;
  v_resp := jsonb_build_object('status', 'selected', 'selection_id', v_id, 'content_sha256', v_sha);
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'select_context', p_actor, v_resp);
  return v_resp;
end $function$;
