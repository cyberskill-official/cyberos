-- CyberOS SDD - schema v0, part 240: remote MCP (T-CH01-05; spec section 27 REQ-CH-04, REQ-CH-06, REQ-CH-08, AC-CH-02; ADR-017 points 2, 4
-- and 6; plan section 6 row CH-02; DEC-248 clauses 1 to 4). It depends on 0163. The number is provisional: it is taken as the next free
-- one at merge (tasks section 35). Security-sensitive (channels, credentials and access rules): reviewed at high effort.
--
-- clients      mcp_clients keeps each registered MCP client: its name and its redirect addresses. A client is public: it has no
--              secret, and its id is no secret. A registration gives no access: a person approves each pairing in the browser.
--              register_mcp_client is the one writer. It takes no actor, because a client registers before a person signs in. It
--              writes nothing while the switch is off (status form, channel:remote_mcp_off).
--              mcp_client(id) reads one client for the approval screen and for the authorization endpoint.
-- switch       remote_mcp_state() gives S's switch: on or off. It reads installation_settings.remote_mcp_on (0163).
--              paired_credential_refusal (0163) reads the same column, so that the off state ends each remote_mcp credential at its
--              next request on any route. set_remote_mcp is S's switch: it refuses every channel but the session first
--              (approval_needs_session), then anyone but S (core:not_owner, which a GOD act that names it sets aside).
-- GOD act      set_remote_mcp is a declared operation (god.ts GOD_OPERATIONS), as set_module_state is. god_operations(),
--              god_kind_names() and the list of approval functions in propose_god_act get their new names here.
-- Privileges: the table is closed to every role but the owner. The four functions are granted to service_role only.

-- the redirect addresses that a client can register: https, or http on this device (the MCP authorization flow's rule). A
-- fragment, a space or a control character is never part of one. The application checks more (remoteMcp.ts redirectUriFault).
create function mcp_redirect_uri_allowed(p_uri text) returns boolean
  language sql immutable set search_path = public as $$
  select coalesce(length(p_uri) between 1 and 2000 and p_uri !~ '[[:space:][:cntrl:]#\\]'
    and (p_uri ~ '^https://[^/?@]+([/?]|$)' or p_uri ~ '^http://(localhost|127\.0\.0\.1|\[::1\])(:[0-9]{1,5})?([/?]|$)'), false)
$$;
revoke execute on function mcp_redirect_uri_allowed(text) from public, anon, authenticated, service_role;

create table mcp_clients (
  id uuid primary key default gen_random_uuid(),
  client_name text not null check (client_name = btrim(client_name) and length(client_name) between 1 and 120 and client_name !~ '[[:cntrl:]]'),
  redirect_uris text[] not null check (cardinality(redirect_uris) between 1 and 10),
  created_at timestamptz not null default now()
);
alter table mcp_clients enable row level security;
revoke all on mcp_clients from public, anon, authenticated, service_role;

create function remote_mcp_state() returns text
  language sql stable security definer set search_path = public as $$
  select case when coalesce((select s.remote_mcp_on from installation_settings s where s.id = 1), false) then 'on' else 'off' end
$$;
revoke execute on function remote_mcp_state() from public, anon, authenticated;
grant execute on function remote_mcp_state() to service_role;   -- read-only, declared outside god_operations() (god.ts)

create function register_mcp_client(p_client_name text, p_redirect_uris text[]) returns jsonb
  language plpgsql security definer set search_path = public as $$
declare c mcp_clients;
begin
  perform maintenance_guard();   -- a write refuses while a maintenance window is open (DEC-126)
  if remote_mcp_state() = 'off' then return jsonb_build_object('status', 'refused', 'reason', 'channel:remote_mcp_off'); end if;
  if coalesce(length(btrim(p_client_name)), 0) not between 1 and 120 or btrim(p_client_name) ~ '[[:cntrl:]]'
     or coalesce(cardinality(p_redirect_uris), 0) not between 1 and 10
     or exists (select 1 from unnest(p_redirect_uris) u where not mcp_redirect_uri_allowed(u)) then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: a client gives a name of 1 to 120 characters and 1 to 10 redirect addresses, each https or on this device' using errcode = 'P0001';
  end if;
  insert into mcp_clients (client_name, redirect_uris) values (btrim(p_client_name), p_redirect_uris) returning * into c;
  return jsonb_build_object('status', 'registered', 'client_id', c.id, 'client_name', c.client_name, 'redirect_uris', to_jsonb(c.redirect_uris), 'created_at', c.created_at);
end $$;
revoke execute on function register_mcp_client(text, text[]) from public, anon, authenticated;
grant execute on function register_mcp_client(text, text[]) to service_role;   -- takes no actor, declared outside god_operations() (god.ts)

create function mcp_client(p_client uuid) returns jsonb
  language sql stable security definer set search_path = public as $$
  select jsonb_build_object('client_id', c.id, 'client_name', c.client_name, 'redirect_uris', to_jsonb(c.redirect_uris)) from mcp_clients c where c.id = p_client
$$;
revoke execute on function mcp_client(uuid) from public, anon, authenticated;
grant execute on function mcp_client(uuid) to service_role;   -- read-only, declared outside god_operations() (god.ts)

create function set_remote_mcp(p_state text, p_actor uuid, p_request_id uuid, p_channel text default 'session') returns jsonb
  language plpgsql security definer set search_path = public as $$
declare v_resp jsonb;
begin
  if p_channel is distinct from 'session' then
    raise exception 'ERR_FORBIDDEN: [channel:approval_needs_session] An approval is given only in the person''s signed-in browser session, never with a credential.' using errcode = 'P0001';
  end if;
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'set_remote_mcp', p_actor); if v_resp is not null then return v_resp; end if;
  if p_actor is null or not is_admitted(p_actor) or not is_org_admin(p_actor) then
    if not god_set_aside('core:not_owner', 'installation', god_installation_id()) then raise exception 'ERR_FORBIDDEN: [core:not_owner] Only the organization owner does this.' using errcode = 'P0001'; end if;
  end if;
  if p_state is null or p_state not in ('on', 'off') then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: state must be on or off' using errcode = 'P0001';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('remote_mcp:switch', 0));
  v_resp := replay(p_request_id, 'set_remote_mcp', p_actor); if v_resp is not null then return v_resp; end if;   -- a second copy of this request that waited here gets the first answer
  if remote_mcp_state() = p_state then
    return jsonb_build_object('status', 'unchanged', 'state', p_state);   -- writes nothing
  end if;
  insert into installation_settings (id, remote_mcp_on, updated_at) values (1, p_state = 'on', now())
    on conflict (id) do update set remote_mcp_on = excluded.remote_mcp_on, updated_at = excluded.updated_at;
  return log_and_return(p_request_id, 'set_remote_mcp', p_actor, jsonb_build_object('status', 'set', 'state', p_state, 'set_at', now()));
end $$;
revoke execute on function set_remote_mcp(text, uuid, uuid, text) from public, anon, authenticated;
grant execute on function set_remote_mcp(text, uuid, uuid, text) to service_role;

-- the GOD act's declarations (god.ts, tested equal): the operation, the name of the record kind, and the approval function
do $patch$
declare v_def text; p record;
begin
  for p in select * from (values
    ('god_operations()', $a$    ('set_notice_setting', 'set_notice_setting',$a$,
     $a$    ('set_remote_mcp', 'set_remote_mcp', 'installation', null, null, 'none',
     'Turns remote MCP on or off for the installation, as given. While it is on, MCP clients on other machines reach the installation at a public address.',
     'It is not undone by this act: it is turned the other way, as a new record; this one stays.'),
    ('set_notice_setting', 'set_notice_setting',$a$),
    ('god_kind_names()', $a$"pairing_authorizations": "approved pairings",$a$,
     $a$"pairing_authorizations": "approved pairings",
    "mcp_clients": "registered MCP clients",$a$),
    ('propose_god_act(text, jsonb, text, text, text, jsonb, text, text, uuid, uuid, text)', $a$'set_entitlement_fetch', $a$,
     $a$'set_entitlement_fetch', 'set_remote_mcp', $a$)) x(fn, old, new) loop
    v_def := pg_get_functiondef(p.fn::regprocedure);
    if (length(v_def) - length(replace(v_def, p.old, ''))) / length(p.old) <> 1 then raise exception '0240: anchor not found exactly once in %', p.fn; end if;
    execute replace(v_def, p.old, p.new);
  end loop;
end $patch$;
