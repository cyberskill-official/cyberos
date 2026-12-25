-- T-STATE02-05 leaves (open item notice-residuals-adr012; revision v0.43, item H; spec REQ-MOD-06, REQ-DAY-06; ADR-012 point 3 and
-- ADR-014 point 5; DEC-248 clauses 1 to 3): the first reach after a switch on while the mail settings do not match.
-- 1. module_switches.mail_verified: when S switches SDD on, the switch records whether a verification of the mail settings was stored
--    then. The notice job's rule for a person's first reach after the switch on reads only this record (notices.ts resumedSince).
-- 2. module_status gives the record of the newest switch beside its time.
-- 3. The record of each earlier switch on is written one time, from the stored rows.

alter table module_switches add column mail_verified boolean;
comment on column module_switches.mail_verified is
  'For a switch on of sdd: whether a verification of the mail settings was stored at the switch. Null for each other row.';

-- One time, for the switches made before this migration: yes when the stored verification is before the switch on, or when the notice
-- job reached a person before it, because a run reached people only while the mail settings matched their verification. The rows of
-- the switch history do not change after this.
alter table module_switches disable trigger module_switches_immutable;
update module_switches s set mail_verified =
     exists (select 1 from installation_settings i where i.id = 1 and i.mail_verified_at < s.set_at)
  or exists (select 1 from notice_observations o where o.observed_at < s.set_at)
 where s.module = 'sdd' and s.state = 'on';
alter table module_switches enable trigger module_switches_immutable;

-- A new column in the answer needs a new function. The body is the body in the schema snapshot, with the new column.
drop function module_status(text);
create function module_status(p_module text) returns table(state text, since timestamptz, entitlement text, mail_verified boolean)
language plpgsql stable security definer set search_path = public as $$
declare v_default text; s module_switches; v_state text; v_entitlement text;
begin
  v_default := case p_module when 'sdd' then 'on' when 'evolve' then 'off' end;   -- the defaults by absence (plan §22, ADR-014 point 2)
  if v_default is null then raise exception 'ERR_NOT_FOUND: [core:input_shape] An input is not of the shape the operation takes.' using errcode = 'P0002'; end if;
  v_entitlement := entitlement_state(p_module);
  select * into s from module_switches where module = p_module order by set_at desc, seq desc limit 1;
  v_state := case when s.id is null then v_default else s.state end;
  -- on only while entitled and with no lapse after S's newest switch, or after the installation row when S never switched
  if v_state = 'on' and (v_entitlement <> 'entitled'
       or entitlement_lapsed_after(p_module, coalesce(s.set_at, (select created_at from installation)))) then
    v_state := 'off';
  end if;
  return query select v_state, s.set_at, v_entitlement, s.mail_verified;
end $$;
revoke all on function module_status(text) from public, anon, authenticated, service_role;
grant execute on function module_status(text) to service_role;

-- set_module_state writes the record with the switch, in one insert. The change replaces the named text in the live definition, and it
-- stops when that text is not there exactly one time.
do $m$
declare v_def text := pg_get_functiondef('set_module_state(text, text, uuid, uuid, text)'::regprocedure);
  v_old constant text := $a$  insert into module_switches (module, state, set_by, request_id) values (p_module, p_state, p_actor, p_request_id) returning * into s;$a$;
  v_new constant text := $a$  -- a switch on of sdd records whether the mail settings had been verified (ADR-012 point 3, ADR-014 point 5)
  insert into module_switches (module, state, set_by, request_id, mail_verified)
    values (p_module, p_state, p_actor, p_request_id, case when p_module = 'sdd' and p_state = 'on'
      then exists (select 1 from installation_settings where id = 1 and mail_verified_at is not null) end) returning * into s;$a$;
begin
  if (length(v_def) - length(replace(v_def, v_old, ''))) / length(v_old) <> 1 then
    raise exception 'notice_switch_on: the insert of set_module_state is not found exactly one time';
  end if;
  execute replace(v_def, v_old, v_new);
end $m$;
