-- T-GOD02-15 (REQ-GOD-01, REQ-DIST-14; AC-109; DEC-584; ADR-016 point 2; plan section 6 row 109).
-- A handover makes no GOD holding for an outgoing owner who may not hold GOD: a person who is not admitted, or an identity that is
-- retired. Before, such an owner got a live holding, so a later admission gave GOD back with no grant.
-- The handover goes through in both cases, because it is the way out. Its answer and its decision row name the cause, and the GOD
-- record gets no grant entry for that owner. An identity that is not retired and has no standing statement stays as before: the
-- handover is refused with god:standing_statement_missing.
-- A holding that an earlier handover made is not changed here.
-- The statement of a handover act says it too, so a handover act that waits becomes stale: its holder proposes it again.
-- The change is made by anchor, so a change of the same function by another migration before this one stays.

alter table installation_decisions add column no_holding_cause text;
alter table installation_decisions add constraint installation_decisions_no_holding_cause_check
  check (no_holding_cause is null or (method = 'handover' and no_holding_cause in ('god:holder_not_admitted', 'god:identity_retired')));
comment on column installation_decisions.no_holding_cause is
  'Why the handover made no GOD holding for the outgoing owner (the code), or null when no cause stopped it (T-GOD02-15).';

do $$
declare a record; v_def text;
begin
  select pg_get_functiondef('public.move_org_admin(uuid, text, uuid, uuid)'::regprocedure) into strict v_def;
  for a in select * from (values
    ($a$v_regranted boolean := false;$a$,
     $b$v_regranted boolean := false; v_none text;$b$),
    ($a$  -- the decision names the new S's sign-in address;$a$,
     $b$  -- an outgoing owner who may not hold GOD gets no holding from the handover, and the cause is recorded (0248; REQ-GOD-01, AC-109).
  -- It applies only when the handover would make a holding: the owner held GOD as S and has no holding of their own.
  if p_method = 'handover' and v_from is not null and v_from <> p_to and v_from_as_s
     and not exists (select 1 from god_holders where user_id = v_from and effective_to is null) then
    if (select kind from users where id = v_from) = 'service' then
      if not exists (select 1 from service_identities i where i.user_id = v_from and i.retired_at is null) then v_none := 'god:identity_retired'; end if;
    elsif not is_admitted(v_from) then v_none := 'god:holder_not_admitted'; end if;
  end if;
  -- the decision names the new S's sign-in address;$b$),
    ($a$insert into installation_decisions (method, actor_id, email, request_id, god_act_id)$a$,
     $b$insert into installation_decisions (method, actor_id, email, request_id, god_act_id, no_holding_cause)$b$),
    ($a$case when p_method = 'handover' then v_act end)$a$,
     $b$case when p_method = 'handover' then v_act end, v_none)$b$),
    ($a$  elsif v_from is not null and v_from <> p_to and v_from_as_s$a$,
     $b$  elsif v_none is null and v_from is not null and v_from <> p_to and v_from_as_s$b$),
    ($a$'decision_id', v_id, 'decided_at', v_at);$a$,
     $b$'decision_id', v_id, 'decided_at', v_at)
    || case when v_none is null then '{}'::jsonb else jsonb_build_object('no_holding_cause', v_none) end;$b$)
  ) t(old, new) loop
    if (length(v_def) - length(replace(v_def, a.old, ''))) / length(a.old) <> 1 then
      raise exception 'god_outgoing_owner: the anchor "%" of move_org_admin is not there exactly one time', a.old;
    end if;
    v_def := replace(v_def, a.old, a.new);
  end loop;
  execute v_def;
end $$;

-- the effect that the statement of a handover act shows (god.ts GOD_OPERATIONS)
do $$
declare v_def text; v_old constant text := 'The outgoing owner keeps GOD as a holder until it is revoked.';
begin
  select pg_get_functiondef('public.god_operations()'::regprocedure) into strict v_def;
  if (length(v_def) - length(replace(v_def, v_old, ''))) / length(v_old) <> 1 then
    raise exception 'god_outgoing_owner: the sentence of the handover in god_operations is not there exactly one time';
  end if;
  execute replace(v_def, v_old, v_old || ' An outgoing owner who is not admitted, or who is a retired agent or service identity, keeps none.');
end $$;
