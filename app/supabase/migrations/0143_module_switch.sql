-- CyberOS SDD — schema v0, part 143: the module switch (T-MOD01-02; spec SPEC v0.18 §24 REQ-MOD-03, REQ-MOD-09, AC-MOD-02, AC-85;
-- ADR-014 point 2; plan §22 and §6 rows MOD-02 and 85; DEC-248).
--
-- module_switches   the state of each switchable module as history, append-only and immutable (forbid_change, forbid_truncate):
--                   one row per change with the module, its new state, S and the time, and the request id. The module ids S can
--                   switch are the declared ones (app/src/domain/modules.ts, switchableIds), mirrored in the check constraint and
--                   tested equal to the file (tests/modules_switch.test.ts). No row for a module means its default. Row-level
--                   security on with no policy, no client privilege and none for service_role: module_state is its one reader and
--                   set_module_state its one writer (DEC-248 clauses 2 and 3).
-- module_state      the one function that says whether a module is on or off (DEC-248 clause 2): the newest row, or the default
--                   when there is none, `on` for `sdd` and `off` for `evolve` (plan §22), so a fresh installation and an upgraded
--                   one read both defaults with no seed row and an upgrade changes nothing a person sees. Nothing else computes a
--                   default. An id the declaration does not list as switchable (the core included) is ERR_NOT_FOUND.
-- set_module_state  S only (`[module:not_owner]`, ERR_FORBIDDEN): anyone else, a GOD holder who is not S and an unadmitted user
--                   included, is refused and nothing is stored. Under the advisory transaction lock `module:switch`; an unchanged
--                   state answers unchanged and writes nothing; otherwise one row and the request log. The `module_switched` event
--                   is appended by migration 0145 (T-MOD01-05), the record-kind guard is migration 0144's (T-MOD01-03).
--
-- Every function is granted to service_role only; set_module_state carries maintenance_guard() first, as every write function.

create table module_switches (
  id         uuid primary key default gen_random_uuid(),
  module     text not null check (module in ('sdd', 'evolve')),
  state      text not null check (state in ('on', 'off')),
  set_by     uuid not null references users(id),
  set_at     timestamptz not null default clock_timestamp(),
  request_id uuid not null unique
);
create index module_switches_module_set_at on module_switches (module, set_at desc);
alter table module_switches enable row level security;
revoke all on module_switches from public, anon, authenticated, service_role;
create trigger module_switches_immutable before update or delete on module_switches for each row execute function forbid_change();
create trigger module_switches_no_truncate before truncate on module_switches for each statement execute function forbid_truncate();

create or replace function module_state(p_module text) returns text
language plpgsql stable security definer set search_path = public as $$
declare v_default text; v_state text;
begin
  v_default := case p_module when 'sdd' then 'on' when 'evolve' then 'off' end;   -- the defaults by absence (plan §22, ADR-014 point 2)
  if v_default is null then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  select state into v_state from module_switches where module = p_module order by set_at desc limit 1;
  return coalesce(v_state, v_default);
end $$;
revoke execute on function module_state(text) from public, anon, authenticated;
grant execute on function module_state(text) to service_role;

create or replace function set_module_state(p_module text, p_state text, p_actor uuid, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; v_current text; s module_switches;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'set_module_state', p_actor); if v_resp is not null then return v_resp; end if;
  if p_actor is null or not is_admitted(p_actor) or not is_org_admin(p_actor) then
    raise exception 'ERR_FORBIDDEN: [module:not_owner] Only the organization owner switches a module on or off.' using errcode = 'P0001';
  end if;
  if p_state is null or p_state not in ('on', 'off') then
    raise exception 'ERR_UNPROCESSABLE: state must be on or off' using errcode = 'P0001';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('module:switch', 0));
  v_current := module_state(p_module);   -- under the lock; ERR_NOT_FOUND for a module that is not switchable
  if v_current = p_state then
    return jsonb_build_object('status', 'unchanged', 'module', p_module, 'state', p_state);   -- writes nothing
  end if;
  insert into module_switches (module, state, set_by, request_id) values (p_module, p_state, p_actor, p_request_id) returning * into s;
  return log_and_return(p_request_id, 'set_module_state', p_actor,
    jsonb_build_object('status', 'set', 'module', s.module, 'state', s.state, 'set_at', s.set_at));
end $$;
revoke execute on function set_module_state(text, text, uuid, uuid) from public, anon, authenticated;
grant execute on function set_module_state(text, text, uuid, uuid) to service_role;
