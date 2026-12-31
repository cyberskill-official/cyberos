-- CyberOS SDD - schema v0, part 278: the values of thirteen kinds of record that a GOD act does not change, or changes only with one more code (REQ-GOD-05,
-- REQ-ENT-04, REQ-MOD-03, D-083). It depends on 0277. The number is provisional: it is taken as the next free one at merge.
-- Security-sensitive (access rules): reviewed at high effort.
--
-- Every table keeps its GOD change and its GOD delete (REQ-GOD-05). Some values decide a rule that no act sets aside, so a guard refuses them in an act, in the
-- manner of god_direction_tokens (0179) and device_attestations (0274):
--   shell_handovers: the person, the verifier and the code of a sign-in handover, a later end, and each value of a used one. The codes core:handover_*,
--     which shell_handover_take answers, are never set aside. An act can still mark an open row as used, make its end earlier, and delete each row.
--   module_core_writers and module_record_kinds: the columns that module_write_allowed and module_record_guard read. They decide which writes a module that is
--     not entitled refuses, and the entitlement stays outside a GOD act (REQ-ENT-04).
--   users.kind and service_identities: an act whose holder is an agent or service identity (is_identity) changes the kind of no account, and makes, changes or
--     deletes no row of service_identities (god:identity_change_person_only). An act of a person can still change both.
--   service_credentials: such an act also makes no credential, changes no account or fingerprint of one, and makes none valid for longer or valid again
--     (god:credential_change_person_only). It can still end a credential, or delete it. god_act_of_identity() is the one definition of such an act.
--   paired_credentials, pairing_codes, pairing_authorizations and devices: an act of each holder, the owner included, issues one only for the account of its own holder and
--     changes the account of none. On one of another account it changes no value that decides who can use it, and makes it not valid for longer or valid again
--     (god:pairing_own_account_only). It can make one end sooner, end it or delete it. An identity also issues no paired credential and changes
--     nothing of its own pairing, except to make it end sooner, end it one time or delete it.
--     pair_device runs with no act, so it asks the same question of the act that issued the code. mcp_clients: no act changes the id or an address of a registered client.
--     The triggers of these tables decide when the act applies. propose_god_act has no list of its own of the ways to these rows, because a second list can miss a
--     way. So an act of a directed identity waits, and its approval is refused with the same sentence and changes nothing.
--   users.id and service_identities.user_id: no act changes them, because a sign-in and a service credential name them. No act makes a person an
--     identity by a row of service_identities, and a service credential of an account whose kind is person is ended (service_credential_state).
--   runners: an act of an agent account does not take its own runner off it (agent:runner_owner_act; D-083). A runner of another account keeps its GOD change and delete.
-- Two acts get the code of the rule that they set aside:
--   module_switches: an act of a holder who is not the owner names module:not_owner when it deletes a switch, or changes which switch of a module is the
--     newest one, or its state or time. module_newest_switch() is the one definition: module_status reads it, and god_act_moves_switch compares it before and after the act.
--   users: a delete of a person names the codes of a separation setting and of a module switch that go along, as a direct delete of each does.
--
-- At the upgrade each open sign-in handover, pairing code and pairing authorization ends, so a person who waits with one starts again.
--
-- Rollback: this part is forward-only. To undo it, a later part drops the triggers, puts the bodies of 0277 back, and drops the functions of this part.

create function v0278_patch(p_fn text, p_old text, p_new text) returns void
language plpgsql set search_path = public as $$
declare v_def text := pg_get_functiondef(p_fn::regprocedure);
begin
  if (length(v_def) - length(replace(v_def, p_old, ''))) / length(p_old) <> 1 then
    raise exception '0278: the anchor "%" is not found exactly one time in %', left(p_old, 120), p_fn;
  end if;
  execute replace(v_def, p_old, p_new);
end $$;

-- An agent or service identity: the one definition of this part. An account with a row in service_identities is one, whatever its kind says.
create function is_identity(p_user uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select is_service_user(p_user) or exists (select 1 from service_identities where user_id = p_user)
$$;
revoke all on function is_identity(uuid) from public, anon, authenticated, service_role;

create function shell_handovers_fixed() returns trigger
language plpgsql set search_path = public as $$
begin
  if coalesce(current_setting('cyberos.god_act', true), '') = '' then return new; end if;
  if (new.id, new.user_id, new.challenge, new.code_hash) is distinct from (old.id, old.user_id, old.challenge, old.code_hash)
     or new.expires_at > old.expires_at or (old.used_at is not null and new is distinct from old) then
    raise exception 'ERR_CONFLICT: [core:invariant] This would break an internal invariant of the records, which no act changes: a sign-in handover keeps the person, the verifier and the code; its end is only made earlier, and a used one stays as it is' using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke all on function shell_handovers_fixed() from public, anon, authenticated, service_role;
create trigger shell_handovers_fixed before update on shell_handovers for each row execute function shell_handovers_fixed();

select v0278_patch('god_never_set_aside()', $a$    ('god:token_created_fixed'),$a$, $b$    ('god:token_created_fixed'),
    ('god:identity_change_person_only'),   -- 0278
    ('god:credential_change_person_only'),   -- 0278
    ('god:pairing_own_account_only'),   -- 0278$b$);

-- If the holder of the act is an agent or service identity: the one definition. An act that has no known holder counts as one of an identity.
create function god_act_of_identity(p_act uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select not exists (select 1 from god_acts a where a.id = p_act and not is_identity(a.holder))
$$;
revoke all on function god_act_of_identity(uuid) from public, anon, authenticated, service_role;

-- If an act runs and it is an act of an identity.
create function god_act_by_identity() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(current_setting('cyberos.god_act', true), '') <> '' and god_act_of_identity(try_uuid(current_setting('cyberos.god_act', true)))
$$;
revoke all on function god_act_by_identity() from public, anon, authenticated, service_role;

create function identity_change_person_only() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (tg_op <> 'UPDATE' or new is distinct from old) and god_act_by_identity() then
    raise exception 'ERR_FORBIDDEN: [god:identity_change_person_only] A GOD act changes whether an account is a person or an identity, or registers, changes or retires an agent or service identity, only when a person holds the act.' using errcode = 'P0001';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
revoke all on function identity_change_person_only() from public, anon, authenticated, service_role;
create trigger service_identities_change_person_only before insert or update or delete on service_identities for each row execute function identity_change_person_only();
-- a TRUNCATE fires no row trigger: no client or service role has it, and it is refused, as for each table that a BEFORE DELETE row trigger guards (0064)
revoke truncate on service_identities from public, anon, authenticated, service_role;
create trigger service_identities_no_truncate before truncate on service_identities for each statement execute function forbid_truncate();
create trigger users_change_person_only before update of kind on users for each row when (old.kind is distinct from new.kind) execute function identity_change_person_only();

create function credential_change_person_only() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if god_act_by_identity() and (tg_op = 'INSERT' or (new.identity, new.credential_sha256) is distinct from (old.identity, old.credential_sha256)
       or new.expires_at > old.expires_at or (old.ended_at is not null and new.ended_at is null)) then
    raise exception 'ERR_FORBIDDEN: [god:credential_change_person_only] Only a GOD act of a person issues a credential of an agent or service identity, changes whom one names or its fingerprint, or makes one valid for longer or valid again.' using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke all on function credential_change_person_only() from public, anon, authenticated, service_role;
create trigger service_credentials_change_person_only before insert or update on service_credentials for each row execute function credential_change_person_only();

-- A pairing signs an account in, so an act of each holder keeps the pairings of the other accounts. The arguments: the column that ends the record, 'all' when each holder
-- may issue one for the own account ('person' when only a person may), the column of the account, the columns that decide who can use the record, '-', and the other
-- columns that an act of an identity does not change. A registered client has no end and no account.
create function pairing_own_account_only() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_act uuid := try_uuid(current_setting('cyberos.god_act', true)); n jsonb := to_jsonb(new); o jsonb := case when tg_op = 'UPDATE' then to_jsonb(old) end;
        v_identity boolean; v_own boolean; v_columns text[] := tg_argv[2:tg_nargs - 1]; v_ok boolean;
begin
  if coalesce(current_setting('cyberos.god_act', true), '') = '' then return new; end if;
  v_identity := god_act_of_identity(v_act);
  v_own := exists (select 1 from god_acts a where a.id = v_act and a.holder::text = n ->> tg_argv[2] and (tg_op = 'INSERT' or a.holder::text = o ->> tg_argv[2]));
  if tg_op = 'INSERT' then
    v_ok := v_own and (tg_argv[1] = 'all' or not v_identity);
  elsif v_own and not v_identity then v_ok := true;   -- the own account of a person
  else
    if not v_identity then v_columns := v_columns[1:array_position(v_columns, '-') - 1]; end if;
    v_ok := not exists (select 1 from unnest(v_columns) c where n -> c is distinct from o -> c)
            and not coalesce((n ->> 'expires_at')::timestamptz > (o ->> 'expires_at')::timestamptz, false)
            and not (o ->> tg_argv[0] is not null and (n ->> tg_argv[0] is null or (v_identity and tg_argv[1] = 'all' and n is distinct from o)));   -- for an identity an ended pairing stays as it is
  end if;
  if not v_ok then
    raise exception 'ERR_FORBIDDEN: [god:pairing_own_account_only] A GOD act issues a pairing or a paired credential only for the account of its own holder. It moves none to another account, and it changes no value that decides who can use one of another account, and no address of a registered client.%', case when v_identity and v_own
      then ' Detail: an act of an agent or service identity issues no paired credential, and keeps its own pairing as it is, except to end it' else '' end using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke all on function pairing_own_account_only() from public, anon, authenticated, service_role;
create trigger paired_credentials_own_account_only before insert or update on paired_credentials for each row
  execute function pairing_own_account_only('revoked_at', 'person', 'user_id', 'hash', 'source', '-');
create trigger pairing_codes_own_account_only before insert or update on pairing_codes for each row
  execute function pairing_own_account_only('used_at', 'all', 'user_id', 'code_sha256', 'god_act_id', '-', 'created_at');
create trigger pairing_authorizations_own_account_only before insert or update on pairing_authorizations for each row
  execute function pairing_own_account_only('used_at', 'all', 'user_id', 'code_sha256', 'client', 'source', 'code_challenge', 'redirect_uri', 'credential_id', '-', 'id', 'device_label', 'created_at');
create trigger devices_own_account_only before insert or update on devices for each row
  execute function pairing_own_account_only('revoked_at', 'all', 'user_id', 'token_hash', '-', 'id', 'name', 'paired_at', 'last_seen_at');
-- a registered client: a pairing sends its code to one of the addresses. An approval writes only what the client itself registered, so an insert has no rule here
create trigger mcp_clients_own_account_only before update on mcp_clients for each row execute function pairing_own_account_only('', 'all', '', 'id', 'redirect_uris', '-');
-- pair_device runs with no act, so it reads the act that issued the code: a code of an act pairs only the account of the holder of that act
select v0278_patch('pair_device(text, text, text)', $a$  if v_act is not null then $a$, $b$  if v_act is not null and not exists (select 1 from god_acts a where a.id = v_act and a.holder = v_user) then   -- 0278
    raise exception 'ERR_FORBIDDEN: [god:pairing_own_account_only] A GOD act issues a pairing or a paired credential only for the account of its own holder. It moves none to another account, and it changes no value that decides who can use one of another account, and no address of a registered client.' using errcode = 'P0001';
  end if;
  if v_act is not null then $b$);

-- Each sign-in handover, pairing code and pairing authorization that is open at the upgrade ends here, so each open one follows the rules of this part from its start. They live
-- ten minutes at most, and the person starts again. Nobody used them, so only their time ends (end_cause needs a use). A used or ended one does not change.
-- An end is later than the start, so a start that is later than now goes back too. The guard of the modules waits here: this step does not depend on a switch or a declaration.
alter table pairing_codes disable trigger pairing_codes_module_guard;
update shell_handovers set created_at = least(created_at, clock_timestamp() - interval '1 second'), expires_at = clock_timestamp() where used_at is null and expires_at > clock_timestamp();
update pairing_codes set created_at = least(created_at, clock_timestamp() - interval '1 second'), expires_at = clock_timestamp() where used_at is null and expires_at > clock_timestamp();
update pairing_authorizations set created_at = least(created_at, clock_timestamp() - interval '1 second'), expires_at = clock_timestamp() where used_at is null and expires_at > clock_timestamp();
alter table pairing_codes enable trigger pairing_codes_module_guard;

-- the id of an account is what a sign-in names, so no act changes it
create function users_id_fixed() returns trigger
language plpgsql set search_path = public as $$
begin
  if coalesce(current_setting('cyberos.god_act', true), '') <> '' then
    raise exception 'ERR_CONFLICT: [core:invariant] This would break an internal invariant of the records, which no act changes: an account keeps its id, because a sign-in names it' using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke all on function users_id_fixed() from public, anon, authenticated, service_role;
create trigger users_id_fixed before update of id on users for each row when (old.id is distinct from new.id) execute function users_id_fixed();
-- a service credential signs the account of its identity in, so no act gives the identity another account, or the account of a person. The part of the trigger
-- service_identities_god_end_all for a change of user_id stays, but nothing uses it now: its function does nothing outside an act
create function service_identities_user_fixed() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(current_setting('cyberos.god_act', true), '') <> ''
     and (case when tg_op = 'UPDATE' then new.user_id is distinct from old.user_id else not is_service_user(new.user_id) end) then
    raise exception 'ERR_CONFLICT: [core:invariant] This would break an internal invariant of the records, which no act changes: an agent or service identity keeps its account, and it never gets the account of a person, because its credential names it' using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke all on function service_identities_user_fixed() from public, anon, authenticated, service_role;
create trigger service_identities_user_fixed before insert or update of user_id on service_identities for each row execute function service_identities_user_fixed();

-- The state of a service credential, still one definition. The credential of an account whose kind is person is ended: it signs nobody in.
create function service_credential_state(p_ended_at timestamptz, p_expires_at timestamptz, p_retired_at timestamptz, p_account uuid) returns text
language sql stable security definer set search_path = public as $$
  select case when p_retired_at is not null then 'retired'
              when p_ended_at is not null or not is_service_user(p_account) then 'ended'
              when p_expires_at is null or p_expires_at <= now() then 'expired'
              else 'usable' end
$$;
revoke all on function service_credential_state(timestamptz, timestamptz, timestamptz, uuid) from public, anon, authenticated, service_role;
do $$ declare f text; begin
  foreach f in array array['agent_account_current(uuid)', 'org_admin_view(uuid)', 'resolve_service_credential(text)'] loop
    perform v0278_patch(f, 'service_credential_state(c.ended_at, c.expires_at, s.retired_at)', 'service_credential_state(c.ended_at, c.expires_at, s.retired_at, s.user_id)');
  end loop;
end $$;
drop function service_credential_state(timestamptz, timestamptz, timestamptz);
-- a new credential of such an account would be ended from its start, so the rotation says it
select v0278_patch('rotate_service_credential(uuid, timestamptz, text, uuid, uuid, text)', $a$  if s.retired_at is not null then$a$, $b$  if not is_service_user(p_identity) then   -- 0278
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the account of this identity is a person now, so its credential stays ended. Register a new identity' using errcode = 'P0001';
  end if;
  if s.retired_at is not null then$b$);

create function module_declaration_fixed() returns trigger
language plpgsql set search_path = public as $$
begin
  -- the arguments name the columns that the guards of the modules read
  if coalesce(current_setting('cyberos.god_act', true), '') <> ''
     and exists (select 1 from unnest(tg_argv[0:tg_nargs - 1]) c where to_jsonb(new) -> c is distinct from to_jsonb(old) -> c) then
    raise exception 'ERR_CONFLICT: [core:invariant] This would break an internal invariant of the records, which no act changes: % says which writes a module that is not entitled refuses', tg_table_name using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke all on function module_declaration_fixed() from public, anon, authenticated, service_role;
create trigger module_core_writers_fixed before update on module_core_writers for each row execute function module_declaration_fixed('name', 'kind');
create trigger module_record_kinds_fixed before update on module_record_kinds for each row execute function module_declaration_fixed('record_kind', 'module');

-- If the act takes a runner off the account of its own holder: a change of the account, a delete, or a delete that takes the runner along. Only a delete of these
-- four kinds can take a runner along (tests/god_kind_guards.test.ts reads the foreign keys), so no other delete makes the list of its dependents here.
create function god_act_frees_runner(p_holder uuid, p_operation text, p_kind text, p_id text, p_args jsonb) returns boolean
language plpgsql stable security definer set search_path = public as $$
begin
  if not exists (select 1 from runners r where r.agent_account = p_holder) then return false; end if;
  if p_operation = 'god_change' then
    return coalesce(p_kind = 'runners' and p_args->'p_fields' ? 'agent_account', false)
       and exists (select 1 from runners r where r.id = try_uuid(p_id) and r.agent_account = p_holder and r.agent_account is distinct from try_uuid(p_args->'p_fields'->>'agent_account'));
  elsif p_operation is distinct from 'god_delete' or not coalesce(p_kind = any(array['runners', 'service_identities', 'profiles', 'users']), false) then return false; end if;
  return exists (select 1 from jsonb_array_elements(jsonb_build_array(jsonb_build_object('kind', p_kind, 'key', p_id)) || coalesce(god_dependents(p_kind, p_id), '[]'::jsonb)) x
                   join runners r on x->>'kind' = 'runners' and r.id::text = x->>'key' and r.agent_account = p_holder);
end $$;
revoke all on function god_act_frees_runner(uuid, text, text, text, jsonb) from public, anon, authenticated, service_role;
create function god_act_runner_guard(p_holder uuid, p_operation text, p_kind text, p_id text, p_args jsonb) returns void
language plpgsql stable security definer set search_path = public as $$
begin
  -- an account that has a runner gives no verdict, also not by a direct change (0275), and its act does not take that runner off it
  if god_gives_verdict(p_operation, p_kind, p_id, p_args) then perform owner_act_runner_guard(p_holder); end if;
  if god_act_frees_runner(p_holder, p_operation, p_kind, p_id, p_args) then
    raise exception 'ERR_FORBIDDEN: [agent:runner_owner_act] This is refused because an agent account that has a runner does not do the acts of the organization owner: a gate verdict, an acceptance, the grant of a request or a decision on member keys. No GOD act sets this aside. Detail: an act of an agent account does not take its own runner off it' using errcode = 'P0001';
  end if;
end $$;
revoke all on function god_act_runner_guard(uuid, text, text, text, jsonb) from public, anon, authenticated, service_role;
select v0278_patch('propose_god_act(text, jsonb, text, text, text, jsonb, text, text, uuid, uuid, text)', 'if god_gives_verdict(p_operation, p_subject_kind, p_subject_id, v_args) then perform owner_act_runner_guard(p_actor); end if;',
  'perform god_act_runner_guard(p_actor, p_operation, p_subject_kind, p_subject_id, v_args);   -- 0278');
select v0278_patch('god_act_stale_reason(god_acts, uuid)', $a$     or god_change_one_step(a.operation$a$, $a$     or god_act_frees_runner(a.holder, a.operation, a.subject_kind, a.subject_id, a.args)   -- 0278
     or god_change_one_step(a.operation$a$);

-- The newest switch of a module: the one definition. `p_gone` leaves these switches out, and `p_new` stands for a switch as an act makes it.
create function module_newest_switch(p_module text, p_gone uuid[] default '{}', p_new module_switches default null) returns setof module_switches
language sql stable security definer set search_path = public as $$
  select s.* from (select m.* from module_switches m where m.id <> all(p_gone) union all select (p_new).* where (p_new).id is not null) s
   where s.module = p_module order by s.set_at desc, s.seq desc limit 1
$$;
revoke all on function module_newest_switch(text, uuid[], module_switches) from public, anon, authenticated, service_role;
select v0278_patch('module_status(text)', 'select * into s from module_switches where module = p_module order by set_at desc, seq desc limit 1;', 'select * into s from module_newest_switch(p_module);   -- 0278');

-- If the act changes what the newest switch of a module says, or when it was set (entitlement_lapsed_after reads the time). A delete of a switch always counts: a
-- delete of a person asks this for each switch that goes along, and two switches can say the same.
create function god_act_moves_switch(p_operation text, p_id text, p_args jsonb) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare v_old module_switches; v_new module_switches;
begin
  select * into v_old from module_switches where id = try_uuid(p_id);
  if v_old.id is null then return false; end if;
  if p_operation = 'god_delete' then return true; elsif p_operation is distinct from 'god_change' then return false; end if;
  v_new := jsonb_populate_record(v_old, p_args->'p_fields');
  return exists (select 1 from unnest(array[v_old.module, v_new.module]) m
                  where (select (a.state, a.set_at) from module_newest_switch(m) a) is distinct from (select (b.state, b.set_at) from module_newest_switch(m, array[v_old.id], v_new) b));
exception when data_exception then return false;   -- a value that is not of its type: the change itself fails
end $$;
revoke all on function god_act_moves_switch(text, text, jsonb) from public, anon, authenticated, service_role;
select v0278_patch('god_act_unnamed_codes(text, text, text, jsonb, uuid, text[])', $a$begin
  if p_operation = 'god_change' and p_kind = 'release_items'$a$, $a$begin
  -- 0278: the refusal of set_module_state
  if p_kind = 'module_switches' then
    return case when v_owner or 'module:not_owner' = any(p_codes) or not god_act_moves_switch(p_operation, p_id, p_args) then '{}'::text[] else array['module:not_owner'] end;
  end if;
  if p_operation = 'god_change' and p_kind = 'release_items'$a$);

select v0278_patch('god_act_unnamed_codes(text, text, text, jsonb, uuid, text[])', $a$array['memberships', 'approver_assignments', 'approval_requests']) loop$a$,
  $a$array['memberships', 'approver_assignments', 'approval_requests', 'separation_settings', 'module_switches']) loop   -- 0278: the setting and the switches too$a$);

drop function v0278_patch(text, text, text);
