-- CyberOS SDD - schema v0, part 257: the strong acts of the organization owner in the browser, and off in a window (T-CH01-07, revision
-- v0.46 items C and D, DEC-592; spec section 27 REQ-CH-04 and REQ-CH-06, section 29 REQ-UPD-03, REQ-KEY-02; ADR-017 point 4; plan section 6
-- row CH-01; DEC-248 clauses 1 to 4). It depends on 0175, 0207, 0237 and 0241. The number is provisional: it is taken as the next free
-- one at merge. Security-sensitive (key handling and access rules): reviewed at high effort.
--
-- rule     Each act of the organization owner that changes who has access, a secret, where data is sent, or whether the installation runs
--          is done only in the owner's signed-in browser session. Any other channel gets approval_needs_session.
-- owner    Seven functions serve only the organization owner: set_maintenance, set_member_keys, add_catalog_profile (two forms),
--          set_profile_enabled, import_project_archive, remove_member_by_owner and record_release. Each refuses another channel as its
--          first statement, as each approval function does (channels.ts APPROVAL_FUNCTIONS).
-- shared   Three functions serve the owner and another role: save_provider_key, remove_provider_key and add_member. Only the act of the
--          owner refuses another channel. owner_act_of_shared() is the one place that says which act that is. The other role keeps the
--          present way: a member saves and removes their own key, and the approver adds a person or an agent account.
-- order    The refusal of a shared function comes after the maintenance window's check and before the replay of a repeated request, so a
--          credential never gets the first answer of a request that the owner made in the browser.
-- GOD act  An act for an act of the rule names channel:approval_needs_session, and each other rule that refuses its holder.
--          propose_god_act refuses an act that does not name it, so nobody approves an act that cannot apply.
-- off      set_remote_mcp and set_entitlement_fetch with "off" write during a maintenance window. With each other value they do not. The
--          off path takes the owner lock, as the revocation of a paired credential does (0170), and it logs through god_log_and_return,
--          which has no maintenance check.
-- patch    The bodies change by patch, so that a change of another part to the same function stays. Each anchor must be found exactly
--          one time, or the migration stops and changes nothing.
--
-- Rollback: this part is forward-only. To undo it, a later part patches the bodies back and drops owner_act_of_shared. No row changes.

create function owner_act_of_shared(p_fn text, p_actor uuid, p_args jsonb) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(case p_fn
    -- a kind or a cause that is null counts as the act of the owner, because the functions then ask for the owner's authority
    when 'save_provider_key' then p_args->>'p_owner_kind' is distinct from 'member'
    when 'remove_provider_key' then p_args->>'p_owner_kind' is distinct from 'member' or p_args->>'p_cause' is distinct from 'removed_by_owner'
    -- the owner's own path of add_member (ADR-019 point 1): an agent account, to any project
    when 'add_member' then is_org_admin(p_actor)
      and exists (select 1 from service_identities i where i.user_id = try_uuid(p_args->>'p_user') and i.purpose = 'agent')
  end, false)
$$;
revoke execute on function owner_act_of_shared(text, uuid, jsonb) from public, anon, authenticated;
grant execute on function owner_act_of_shared(text, uuid, jsonb) to service_role;

-- the channel, as the last parameter: a new signature, so the old function goes and the grant is made again
do $patch$
declare v_def text; v_guard text; v_anchor text; v_new regprocedure; p record;
        c_raise constant text := $a$ then
    raise exception 'ERR_FORBIDDEN: [channel:approval_needs_session] An approval is given only in the person''s signed-in browser session, never with a credential.' using errcode = 'P0001';
  end if;
$a$;
begin
  for p in select * from (values
    ('set_maintenance(boolean, text, uuid, uuid)', null),
    ('set_profile_enabled(uuid, boolean, text, uuid, uuid)', null),
    ('import_project_archive(uuid, jsonb, jsonb, text, uuid, uuid)', null),
    ('remove_member_by_owner(uuid, uuid, uuid, uuid)', null),
    ('record_release(uuid, text, text, text, text, jsonb, text, uuid, uuid)', null),
    ('add_catalog_profile(text, text, text, text, text, text, text, text, timestamptz, text, text, numeric, uuid, uuid)', null),
    ('add_catalog_profile(text, text, text, text, text, text, text, text, timestamptz, uuid, uuid)', null),
    ('save_provider_key(uuid, uuid, text, text, text, integer, uuid, uuid)', $a$jsonb_build_object('p_owner_kind', p_owner_kind)$a$),
    ('remove_provider_key(uuid, text, uuid, text, uuid, uuid)', $a$jsonb_build_object('p_owner_kind', p_owner_kind, 'p_cause', p_cause)$a$),
    ('add_member(uuid, uuid, uuid, uuid)', $a$jsonb_build_object('p_user', p_user)$a$)) x(fn, args) loop
    v_def := pg_get_functiondef(p.fn::regprocedure);
    if (length(v_def) - length(replace(v_def, E'p_request_id uuid)\n RETURNS ', ''))) / length(E'p_request_id uuid)\n RETURNS ') <> 1 then
      raise exception '0257: the parameters of % are not in the form expected', p.fn; end if;
    v_def := replace(v_def, E'p_request_id uuid)\n RETURNS ', E'p_request_id uuid, p_channel text DEFAULT ''session''::text)\n RETURNS ');
    if p.args is null then   -- the owner's function: the channel before all else
      v_anchor := E'\nbegin\n';
      v_guard := v_anchor || $a$  if p_channel is distinct from 'session'$a$ || c_raise;
    else                     -- a shared function: the act of the owner only, before the replay
      v_anchor := E'\nbegin\n  perform maintenance_guard();\n';
      v_guard := v_anchor || format($a$  if p_channel is distinct from 'session' and owner_act_of_shared(%L, p_actor, %s)$a$, split_part(p.fn, '(', 1), p.args) || c_raise;
    end if;
    if (length(v_def) - length(replace(v_def, v_anchor, ''))) / length(v_anchor) <> 1 then raise exception '0257: anchor not found exactly once in %', p.fn; end if;
    v_def := replace(v_def, v_anchor, v_guard);
    if p.fn like 'add_catalog_profile(%' and p.fn not like '%numeric%' then   -- the short form calls the long one: it passes the channel on
      if (length(v_def) - length(replace(v_def, 'null, null, null, p_actor, p_request_id)', ''))) / length('null, null, null, p_actor, p_request_id)') <> 1 then
        raise exception '0257: the call of the long form is not found exactly once in %', p.fn; end if;
      v_def := replace(v_def, 'null, null, null, p_actor, p_request_id)', 'null, null, null, p_actor, p_request_id, p_channel)');
    end if;
    execute format('drop function %s', p.fn::regprocedure);
    execute v_def;
    v_new := (left(p.fn, length(p.fn) - 1) || ', text)')::regprocedure;
    execute format('revoke execute on function %s from public, anon, authenticated', v_new);
    execute format('grant execute on function %s to service_role', v_new);
  end loop;
end $patch$;

-- set_member_keys takes the channel since 0185; the two switches
do $patch$
declare v_def text; p record;
begin
  for p in select * from (values
    ('set_member_keys(uuid, boolean, text, uuid, uuid, text)', E'\nbegin\n  perform maintenance_guard();\n', E'\nbegin\n' || $a$  if p_channel is distinct from 'session' then
    raise exception 'ERR_FORBIDDEN: [channel:approval_needs_session] An approval is given only in the person''s signed-in browser session, never with a credential.' using errcode = 'P0001';
  end if;
  perform maintenance_guard();
$a$),
    ('set_remote_mcp(text, uuid, uuid, text)', E'  perform maintenance_guard();\n', $a$  -- off also writes during a maintenance window; on does not (REQ-CH-04, DEC-592)
  if p_state is distinct from 'off' then perform maintenance_guard(); else perform owner_lock(); end if;
$a$),
    ('set_remote_mcp(text, uuid, uuid, text)', 'return log_and_return(', 'return god_log_and_return('),
    ('set_entitlement_fetch(text, uuid, uuid, text)', E'  perform maintenance_guard();\n', $a$  -- off also writes during a maintenance window; on does not (REQ-UPD-03, DEC-592)
  if p_state is distinct from 'off' then perform maintenance_guard(); else perform owner_lock(); end if;
$a$),
    ('set_entitlement_fetch(text, uuid, uuid, text)', 'return log_and_return(', 'return god_log_and_return(')) x(fn, old, new) loop
    v_def := pg_get_functiondef(p.fn::regprocedure);
    if (length(v_def) - length(replace(v_def, p.old, ''))) / length(p.old) <> 1 then raise exception '0257: anchor not found exactly once in %', p.fn; end if;
    execute replace(v_def, p.old, p.new);
  end loop;
end $patch$;

-- the proposal of a GOD act: the list of the approval functions, and the act of the owner of a shared function. The two replacements are
-- one change, because each alone is no valid body
do $patch$
declare v_def text := pg_get_functiondef('propose_god_act(text, jsonb, text, text, text, jsonb, text, text, uuid, uuid, text)'::regprocedure); p record;
begin
  for p in select * from (values
    ($a$if op.fn = any(array['gate1_approve', $a$, $a$if (op.fn = any(array['gate1_approve', $a$),
    ($a$'clear_runner_stop'])
$a$, $a$'clear_runner_stop',
                     'set_maintenance', 'set_member_keys', 'add_catalog_profile', 'set_profile_enabled', 'import_project_archive',
                     'remove_member_by_owner', 'record_release'])
         or owner_act_of_shared(op.fn, p_actor, v_args))
$a$)) x(old, new) loop
    if (length(v_def) - length(replace(v_def, p.old, ''))) / length(p.old) <> 1 then raise exception '0257: anchor not found exactly once in propose_god_act'; end if;
    v_def := replace(v_def, p.old, p.new);
  end loop;
  execute v_def;
end $patch$;
