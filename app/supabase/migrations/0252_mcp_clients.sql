-- CyberOS SDD - schema v0, part 240: remote MCP (T-CH01-05; spec section 27 REQ-CH-04, REQ-CH-06, REQ-CH-08, AC-CH-02; ADR-017 points 2, 4
-- and 6; plan section 6 row CH-02; DEC-248 clauses 1 to 4). It depends on 0163. The number is provisional: it is taken as the next free
-- one at merge (tasks section 35). Security-sensitive (channels, credentials and access rules): reviewed at high effort.
--
-- clients      A client registers before a person signs in, so any program can register without end. Thus a registration stores
--              nothing: register_mcp_client puts the client's name and its redirect addresses in the client id itself and signs it
--              (mcp_client_issue). The id is mcp1.<payload>.<mac>. The payload is the base64url form of one canonical JSON text: v, the
--              version 1; t, the time of issue in seconds; r, a new random id; n, the name; u, the addresses. The mac is
--              HMAC-SHA256 of the payload under the installation's client key. mcp_client_open checks the mac and reads the payload.
--              The id is no secret, and a registration gives no access: a person approves each pairing in the browser.
--              An id that no person approved is valid for 24 hours after its issue (mcp_client_open).
--              mcp_clients keeps each client that a person approved. approve_pairing writes the row, one time, with r as its id.
--              From then on the row decides: a client is found by r, with no check of the mac and no end by time. A changed name
--              or address in such an id has no effect, because the row gives the two.
--              mcp_client(client id) reads one client for the approval screen, the authorization endpoint and the token endpoint.
-- client key   cyberos_private.mcp_client_key holds one row of 32 random bytes, which this migration makes on each installation. The
--              schema cyberos_private is new and is not `public`: the API does not serve it, export_snapshot copies only public, and
--              a GOD act names only tables of public. No role has a right in it. Only mcp_client_mac reads the key, for the issue
--              and for the check, and gives the mac only. A restore into a new database has a new key: a client that no person
--              approved registers again, and an approved client works.
-- label        A paired credential is for one person and one device (REQ-CH-03). The name of a remote MCP client is the client's own
--              choice, so two devices can give one name. Thus the label of a remote MCP credential is the id of its registered
--              client (r), and approve_pairing accepts no other. A new pairing replaces the credential with the same person, source and
--              label. So a remote MCP client never ends a credential of the CLI, or of another client.
--              paired_credential_name() gives the name that a person reads: the client's name, or the label of a CLI credential. The
--              two lists of 0174 give it as `name`.
-- switch       remote_mcp_state() gives S's switch: on or off. It reads installation_settings.remote_mcp_on (0163).
--              paired_credential_refusal (0163) reads the same column, so that the off state ends each remote_mcp credential at its
--              next request on any route. set_remote_mcp is S's switch: it refuses every channel but the session first
--              (approval_needs_session), then anyone but S (core:not_owner, which a GOD act that names it sets aside).
-- GOD act      set_remote_mcp is a declared operation (god.ts GOD_OPERATIONS), as set_module_state is. god_operations(),
--              god_kind_names() and the list of approval functions in propose_god_act get their new names here.
-- Privileges: the two tables are closed to every role but the owner. The four functions are granted to service_role only.

-- the redirect addresses that a client can register: https, or http on this device (the MCP authorization flow's rule). An address
-- has the characters of RFC 3986 only, and no fragment. So one character is one byte in the client id and in the page's address.
-- All addresses of one client together have at most 1,000 characters. The address of the approval page then stays below 4 KB, half
-- of the usual limit of 8 KB. The table's check asks these two functions too, so no writer stores another address.
-- The application refuses each address that these refuse, and also text that is no address (remoteMcp.ts redirectUriFault).
create function mcp_redirect_uri_allowed(p_uri text) returns boolean
  language sql immutable set search_path = public as $$
  select coalesce(length(p_uri) between 1 and 500 and p_uri ~ '^[A-Za-z0-9._~:/?@!$&''()*+,;=%[\]-]+$'
    and (p_uri ~ '^https://[^/?@]+([/?]|$)' or p_uri ~ '^http://(localhost|127\.0\.0\.1|\[::1\])(:[0-9]{1,5})?([/?]|$)'), false)
$$;
revoke execute on function mcp_redirect_uri_allowed(text) from public, anon, authenticated, service_role;
create function mcp_redirect_uris_allowed(p_uris text[]) returns boolean
  language sql immutable set search_path = public as $$
  select coalesce(array_ndims(p_uris) = 1 and cardinality(p_uris) between 1 and 5 and length(array_to_string(p_uris, '')) <= 1000, false)
    and not exists (select 1 from unnest(p_uris) u where not mcp_redirect_uri_allowed(u))
$$;
revoke execute on function mcp_redirect_uris_allowed(text[]) from public, anon, authenticated, service_role;
create function mcp_client_name_allowed(p_name text) returns boolean
  language sql immutable set search_path = public as $$
  select coalesce(p_name = btrim(p_name) and length(p_name) between 1 and 120 and p_name !~ '[[:cntrl:]]', false)
$$;
revoke execute on function mcp_client_name_allowed(text) from public, anon, authenticated, service_role;

create table mcp_clients (
  id uuid primary key,   -- r of the client id
  client_name text not null check (mcp_client_name_allowed(client_name)),
  redirect_uris text[] not null check (mcp_redirect_uris_allowed(redirect_uris)),
  created_at timestamptz not null   -- the time of the registration (t of the client id)
);
alter table mcp_clients enable row level security;
revoke all on mcp_clients from public, anon, authenticated, service_role;

create schema cyberos_private;
revoke all on schema cyberos_private from public, anon, authenticated, service_role;
create table cyberos_private.mcp_client_key (
  id smallint primary key default 1 check (id = 1),
  key bytea not null check (octet_length(key) = 32)
);
alter table cyberos_private.mcp_client_key enable row level security;
revoke all on cyberos_private.mcp_client_key from public, anon, authenticated, service_role;
insert into cyberos_private.mcp_client_key (key) select sha256(uuid_send(gen_random_uuid()) || uuid_send(gen_random_uuid()));   -- 244 random bits

-- the client id: its text forms, its mac, its issue and its check. Only functions of the database call these.
create function base64url(p bytea) returns text
  language sql immutable strict set search_path = public as $$ select translate(encode(p, 'base64'), E'+/=\n', '-_') $$;
revoke execute on function base64url(bytea) from public, anon, authenticated, service_role;

-- HMAC-SHA256 (RFC 2104) from the built-in sha256(), because the schema uses no extension for it
create function hmac_sha256(p_key bytea, p_message bytea) returns bytea
  language plpgsql immutable strict set search_path = public as $$
declare k bytea := case when octet_length(p_key) > 64 then sha256(p_key) else p_key end; v_in bytea; v_out bytea;
begin
  k := k || decode(repeat('00', 64 - octet_length(k)), 'hex'); v_in := k; v_out := k;
  for i in 0..63 loop
    v_in := set_byte(v_in, i, get_byte(k, i) # 54); v_out := set_byte(v_out, i, get_byte(k, i) # 92);   -- 0x36 and 0x5c
  end loop;
  return sha256(v_out || sha256(v_in || p_message));
end $$;
revoke execute on function hmac_sha256(bytea, bytea) from public, anon, authenticated, service_role;

create function mcp_client_mac(p_payload text) returns text
  language sql stable security definer set search_path = public as $$
  select base64url(hmac_sha256(k.key, convert_to(p_payload, 'UTF8'))) from cyberos_private.mcp_client_key k where k.id = 1
$$;
revoke execute on function mcp_client_mac(text) from public, anon, authenticated, service_role;

-- the one payload of these values: the text form of jsonb orders the names and fixes the spaces
create function mcp_client_payload(p_id uuid, p_issued bigint, p_name text, p_uris text[]) returns text
  language sql immutable set search_path = public as $$
  select base64url(convert_to(jsonb_build_object('v', 1, 't', p_issued, 'r', p_id, 'n', p_name, 'u', to_jsonb(p_uris))::text, 'UTF8'))
$$;
revoke execute on function mcp_client_payload(uuid, bigint, text, text[]) from public, anon, authenticated, service_role;

create function mcp_client_issue(p_client_name text, p_redirect_uris text[]) returns text
  language plpgsql security definer set search_path = public as $$
declare v_payload text := mcp_client_payload(gen_random_uuid(), floor(extract(epoch from now()))::bigint, p_client_name, p_redirect_uris);
        v_mac text := mcp_client_mac(v_payload);
begin
  if v_mac is null then   -- a fault of the installation, so the route answers 500 and never a registration with no client id
    raise exception '[core:invariant] This would break an internal invariant of the records, which no act changes: this installation has no key for the MCP client ids';
  end if;
  return 'mcp1.' || v_payload || '.' || v_mac;
end $$;
revoke execute on function mcp_client_issue(text, text[]) from public, anon, authenticated, service_role;

-- the payload, the mac and the JSON text of a client id, else null: the form only, with no check of the mac
create function mcp_client_id_parts(p_client_id text) returns text[]
  language plpgsql immutable set search_path = public as $$
declare v_part text[]; v_text text;
begin
  if p_client_id is null or length(p_client_id) > 4000 then return null; end if;
  v_part := regexp_match(p_client_id, '^mcp1\.([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]{43})$');
  if v_part is null then return null; end if;
  v_text := convert_from(decode(rpad(translate(v_part[1], '-_', '+/'), (length(v_part[1]) + 3) / 4 * 4, '='), 'base64'), 'UTF8');
  if jsonb_typeof(v_text::jsonb) <> 'object' then return null; end if;
  return array[v_part[1], v_part[2], v_text];
exception when data_exception then return null;   -- no base64url, no UTF-8 text or no JSON
end $$;
revoke execute on function mcp_client_id_parts(text) from public, anon, authenticated, service_role;

-- The client of an id that this installation issued in the last 24 hours, else no row. It compares the two macs in full, whatever
-- byte differs first. The payload must then be the canonical one, byte for byte. A name or an address that the rules refuse now
-- gives no row either: the rules can become stricter after the issue. The number of hours is remoteMcp.ts
-- MCP_CLIENT_UNAPPROVED_HOURS (tested equal).
create function mcp_client_open(p_client_id text) returns table (id uuid, client_name text, redirect_uris text[], issued bigint)
  language plpgsql stable security definer set search_path = public as $$
declare v_part text[] := mcp_client_id_parts(p_client_id); v_mac text; v_diff integer; j jsonb;
begin
  if v_part is null then return; end if;
  v_mac := mcp_client_mac(v_part[1]);
  select bit_or(ascii(substr(v_mac, i, 1)) # ascii(substr(v_part[2], i, 1))) into v_diff from generate_series(1, 43) i;
  if v_diff is distinct from 0 then return; end if;
  j := v_part[3]::jsonb;
  begin
    id := (j ->> 'r')::uuid; client_name := j ->> 'n'; issued := (j ->> 't')::bigint;
    redirect_uris := array(select x.u from jsonb_array_elements_text(j -> 'u') with ordinality x(u, n) order by x.n);
  exception when data_exception then return;   -- a payload of another shape
  end;
  if mcp_client_payload(id, issued, client_name, redirect_uris) is distinct from v_part[1]
     or issued < extract(epoch from now() - interval '24 hours')
     or not mcp_client_name_allowed(client_name) or not mcp_redirect_uris_allowed(redirect_uris) then return; end if;
  return next;
end $$;
revoke execute on function mcp_client_open(text) from public, anon, authenticated, service_role;

create function remote_mcp_state() returns text
  language sql stable security definer set search_path = public as $$
  select case when coalesce((select s.remote_mcp_on from installation_settings s where s.id = 1), false) then 'on' else 'off' end
$$;
revoke execute on function remote_mcp_state() from public, anon, authenticated;
grant execute on function remote_mcp_state() to service_role;   -- read-only, declared outside god_operations() (god.ts)

create function register_mcp_client(p_client_name text, p_redirect_uris text[]) returns jsonb
  language plpgsql security definer set search_path = public as $$
declare v_id text;
begin
  perform maintenance_guard();   -- it writes nothing, but no pairing can follow while a maintenance window is open (DEC-126)
  if remote_mcp_state() = 'off' then return jsonb_build_object('status', 'refused', 'reason', 'channel:remote_mcp_off'); end if;
  if not mcp_client_name_allowed(btrim(p_client_name)) or not mcp_redirect_uris_allowed(p_redirect_uris) then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: a client gives a name of 1 to 120 characters and 1 to 5 redirect addresses of at most 500 characters, together at most 1000, each https or on this device' using errcode = 'P0001';
  end if;
  v_id := mcp_client_issue(btrim(p_client_name), p_redirect_uris);
  return jsonb_build_object('status', 'registered', 'client_id', v_id, 'client_name', btrim(p_client_name), 'redirect_uris', to_jsonb(p_redirect_uris),
    'issued_at', (select o.issued from mcp_client_open(v_id) o));
end $$;
revoke execute on function register_mcp_client(text, text[]) from public, anon, authenticated;
grant execute on function register_mcp_client(text, text[]) to service_role;   -- takes no actor, declared outside god_operations() (god.ts)

-- The client of a client id: the row of r when there is one, else the client that the id itself carries. Neither: null.
create function mcp_client(p_client_id text) returns jsonb
  language plpgsql stable security definer set search_path = public as $$
declare v_id uuid := try_uuid((mcp_client_id_parts(p_client_id))[3]::jsonb ->> 'r');   -- read one time, so the row is found by its key
begin
  return (select jsonb_build_object('client_id', p_client_id, 'id', x.id, 'client_name', x.client_name, 'redirect_uris', to_jsonb(x.redirect_uris))
    from (select c.id, c.client_name, c.redirect_uris, 1 as rank from mcp_clients c where c.id = v_id
          union all select o.id, o.client_name, o.redirect_uris, 2 from mcp_client_open(p_client_id) o) x order by x.rank limit 1);
end $$;
revoke execute on function mcp_client(text) from public, anon, authenticated;
grant execute on function mcp_client(text) to service_role;   -- read-only, declared outside god_operations() (god.ts)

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

-- the label of a remote MCP credential (REQ-CH-03): one valid credential for each person, source and label
drop index paired_credentials_one_per_device;
create unique index paired_credentials_one_per_device on paired_credentials (user_id, source, device_label) where revoked_at is null;

create function paired_credential_name(p_source text, p_label text) returns text
  language sql stable security definer set search_path = public as $$
  select coalesce((select m.client_name from mcp_clients m where p_source = 'remote_mcp' and m.id::text = p_label), p_label)
$$;
revoke execute on function paired_credential_name(text, text) from public, anon, authenticated, service_role;

do $patch$
declare v_def text; p record;
begin
  for p in select * from (values
    -- the approval of a remote MCP client: it verifies the client id itself, and writes the client's row if there is none. Two
    -- approvals of one new client at once write one row: the second waits at the insert, looks again for its own stored answer, and
    -- goes on. The pairing keeps r, not the client id.
    ('approve_pairing(text, text, text, text, text, text, uuid, uuid, text)', $a$declare v_resp jsonb; v_id uuid;$a$, $a$declare v_resp jsonb; v_id uuid; v_client jsonb;$a$),
    ('approve_pairing(text, text, text, text, text, text, uuid, uuid, text)', $a$coalesce(length(btrim(p_client)), 0) not between 1 and 200$a$,
     $a$coalesce(length(btrim(p_client)), 0) not between 1 and (case when p_source = 'remote_mcp' then 4000 else 200 end)$a$),
    ('approve_pairing(text, text, text, text, text, text, uuid, uuid, text)', $a$  insert into pairing_authorizations ($a$,
     $a$  if p_source = 'remote_mcp' then
    v_client := mcp_client(p_client);
    -- an unknown client has no id, so it is refused here too
    if v_client ->> 'id' is distinct from btrim(p_device_label) or not coalesce(v_client -> 'redirect_uris' ? p_redirect_uri, false) then
      raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: this installation did not issue the client id in the last 24 hours, or the label or the redirect address is not the client''s own. Connect again from the MCP client, so that it registers again' using errcode = 'P0001';
    end if;
    insert into mcp_clients (id, client_name, redirect_uris, created_at)
      select o.id, o.client_name, o.redirect_uris, to_timestamp(o.issued) from mcp_client_open(p_client) o
      on conflict (id) do nothing;
    v_resp := replay(p_request_id, 'approve_pairing', p_actor); if v_resp is not null then return v_resp; end if;   -- a second copy of this request that waited here gets the first answer
    p_client := v_client ->> 'id';
  end if;
  insert into pairing_authorizations ($a$),
    -- the redemption: it replaces the credential of the same person, source and label
    ('redeem_pairing_code(text, text, text, text, text)', $a$hashtextextended('paired_credentials:' || a.user_id::text || ':' || a.device_label, 0)$a$,
     $a$hashtextextended('paired_credentials:' || a.user_id::text || ':' || a.source || ':' || a.device_label, 0)$a$),
    ('redeem_pairing_code(text, text, text, text, text)', $a$where user_id = a.user_id and device_label = a.device_label and revoked_at is null$a$,
     $a$where user_id = a.user_id and source = a.source and device_label = a.device_label and revoked_at is null$a$),
    -- the two lists: the name that a person reads
    ('my_paired_credentials(uuid)', $a$'device_label', c.device_label, $a$, $a$'device_label', c.device_label, 'name', paired_credential_name(c.source, c.device_label), $a$),
    ('paired_credentials_admin_view(uuid)', $a$'device_label', c.device_label,$a$, $a$'device_label', c.device_label, 'name', paired_credential_name(c.source, c.device_label),$a$),
    ('paired_credentials_admin_view(uuid)', $a$order by u.email, c.device_label, $a$, $a$order by u.email, paired_credential_name(c.source, c.device_label), $a$)) x(fn, old, new) loop
    v_def := pg_get_functiondef(p.fn::regprocedure);
    if (length(v_def) - length(replace(v_def, p.old, ''))) / length(p.old) <> 1 then raise exception '0252: anchor not found exactly once in %', p.fn; end if;
    execute replace(v_def, p.old, p.new);
  end loop;
end $patch$;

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
     $a$'set_entitlement_fetch', 'set_remote_mcp', $a$),
    -- the warnings of a statement (0241; god.ts GOD_LOCK_OUT): the switch cannot lock the organization owner out
    ('god_lock_out_decision(text)', $a$'create_direction_token'$a$, $a$'create_direction_token', 'set_remote_mcp'$a$)) x(fn, old, new) loop
    v_def := pg_get_functiondef(p.fn::regprocedure);
    if (length(v_def) - length(replace(v_def, p.old, ''))) / length(p.old) <> 1 then raise exception '0252: anchor not found exactly once in %', p.fn; end if;
    execute replace(v_def, p.old, p.new);
  end loop;
end $patch$;
