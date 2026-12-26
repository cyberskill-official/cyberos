-- T-GOD02-10 (REQ-GOD-04, REQ-GOD-06, REQ-GOD-09; AC-105, the approver and cancel parts; ADR-016 point 3; revision v0.44 items A and
-- B, DEC-581).
-- 1. The approver of record of an unattended act is always a person. god_approver_of_record gives the approver of the entry of the
--    grant. When that approver is an agent, it follows the grants back until it finds a person. Before, propose_god_act took the
--    granter, who can be an agent.
-- 2. The organization owner also cancels a proposed act whose holding changed after the proposal. god_act_owner_cancels is the one
--    function that says which acts the owner cancels. Before, no person could cancel such an act when its holder could not sign in.
-- 3. The GOD page gets the list of these acts for the owner (god_record_view). The owner reads the record also when a GOD act revoked
--    the owner's own holding: god_reads_record says who reads the whole record (REQ-GOD-08), for the view, the export and the entries
--    of a project. Before, these three asked only for a holding, and the owner did not get the list when it was needed.
-- No table and no stored row changes, and no entry changes. The text of each statement changes, so an act that waits for its approval
-- when this migration runs is stale at its approval: its holder proposes it again.

-- The entry of the grant under which p_holder held GOD just before the entry p_before: as the organization owner (god_holding_ref
-- takes that holding first), else its last grant as a holder. Null when the record has no such entry.
create function god_holding_grant(p_holder uuid, p_before bigint) returns bigint
language sql stable security definer set search_path = public as $$
  with owner_grant as (                                  -- the entry that made the owner of that moment
    select g.seq, g.holder_id from god_record g
     where g.entry_kind = 'grant' and g.subject_kind in ('installation_decisions', 'org_admins') and g.seq < p_before
     order by g.seq desc limit 1)
  select coalesce(
    (select o.seq from owner_grant o
      where o.holder_id = p_holder
        and not exists (select 1 from god_record r
                         where r.entry_kind = 'revocation' and r.subject_kind in ('installation_decisions', 'org_admins')
                           and r.holder_id = p_holder and r.seq > o.seq and r.seq < p_before)),
    (select g.seq from god_record g
      where g.entry_kind = 'grant' and g.subject_kind = 'god_holders' and g.holder_id = p_holder and g.seq < p_before
      order by g.seq desc limit 1))
$$;
revoke all on function god_holding_grant(uuid, bigint) from public, anon, authenticated, service_role;

-- The approver of record that the entry of a grant gives (REQ-GOD-09): its approver when that is a person. When it is an agent, the
-- approver of record of the grant under which that agent held GOD when it made the grant, and so on back. Each step goes to an
-- earlier entry, so the search ends. Null when the record does not lead to a person who has an account.
-- One limit, for entries of before this migration only: a GOD change that started an ended holding again made an entry that keeps the
-- first granter. When the approver of that entry is an agent with two grants, the time of the first granter can give the approver of
-- the earlier grant. An entry of after this migration names a person.
create function god_approver_of_record(p_grant bigint) returns uuid
language plpgsql stable security definer set search_path = public as $$
declare g god_record; v_made bigint;
begin
  select * into g from god_record r where r.seq = p_grant and r.entry_kind = 'grant';
  while g.seq is not null and g.approver_id is not null loop
    if exists (select 1 from users u where u.id = g.approver_id and u.kind = 'person') then return g.approver_id; end if;
    -- no account: an agent that a GOD act deleted is still an agent in its own entries. A deleted person ends the search
    if not exists (select 1 from users u where u.id = g.approver_id)
       and not exists (select 1 from god_record r where r.holder_id = g.approver_id and r.holder_kind = 'service') then return null; end if;
    -- an entry of an act names the approver of the act, not the holder who made the grant. When that approver granted the maker, the
    -- time of that grant decides, because the approver can have a newer grant now
    v_made := null;
    if g.granter_id is distinct from g.approver_id then
      select r.seq into v_made from god_record r where r.seq = god_holding_grant(g.granter_id, g.seq) and r.granter_id = g.approver_id;
    end if;
    select * into g from god_record r where r.seq = god_holding_grant(g.approver_id, coalesce(v_made, g.seq));
  end loop;
  return null;
end $$;
revoke all on function god_approver_of_record(bigint) from public, anon, authenticated, service_role;

-- The grant and the approver of record of the acts that an agent makes under its standing statement: the one function that the
-- statement and the act use. A holding made before the GOD record has no entry of its own: its granter is then the approver.
create function god_unattended_grant(p_holder uuid, out grant_seq bigint, out approver uuid)
language plpgsql stable security definer set search_path = public as $$
declare v_ref text := god_holding_ref(p_holder);
begin
  select max(g.seq) into grant_seq from god_record g where g.entry_kind = 'grant' and g.subject_kind = 'god_holders' and g.subject_id = v_ref;
  if grant_seq is not null then
    approver := god_approver_of_record(grant_seq);
  else
    select u.id into approver from god_holders h join users u on u.id = h.granted_by and u.kind = 'person' where h.id::text = v_ref;
  end if;
end $$;
revoke all on function god_unattended_grant(uuid) from public, anon, authenticated, service_role;

-- The proposed acts that the organization owner cancels, besides those that they hold or direct: a directed act whose token is not
-- valid (revision v0.26.8), and an act whose holding is not the one that it was proposed under (revision v0.44).
create function god_act_owner_cancels(a god_acts) returns boolean
language sql stable security definer set search_path = public as $$
  select a.state = 'proposed'
     and (coalesce(direction_token_state(a.direction_token) <> 'valid', false) or god_act_approval_state(a, null) = 'holding_changed')
$$;
revoke all on function god_act_owner_cancels(god_acts) from public, anon, authenticated, service_role;

-- The approval state: holding_changed comes before the state of the reader, because then nobody can approve the act. So the owner, who
-- is not its approver, reads this state too.
create or replace function god_act_approval_state(a god_acts, p_actor uuid) returns text
language sql stable security definer set search_path = public as $$
  select case
    when a.state <> 'proposed' or a.unattended then 'not_proposed'
    when god_holding_ref(a.holder) is distinct from a.holder_ref then 'holding_changed'
    when p_actor is null or p_actor is distinct from coalesce(a.directing_user_id, a.holder) or not is_admitted(p_actor) then 'not_approver'
    when a.direction_token is not null and direction_token_state(a.direction_token) is distinct from 'valid' then 'token_not_valid'
    else 'waits' end
$$;

-- Who reads the whole GOD record (REQ-GOD-08): a current holder, and the organization owner in the signed-in session, also when a GOD
-- act revoked the holding that the owner has as the owner.
create function god_reads_record(p_actor uuid, p_channel text default 'session') returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(is_current_god(p_actor, p_channel) or (p_channel = 'session' and is_org_admin(p_actor)), false)
$$;
revoke all on function god_reads_record(uuid, text) from public, anon, authenticated;
grant execute on function god_reads_record(uuid, text) to service_role;

-- Each change below replaces a part of a function in its present text. The part must be there exactly one time.
do $do$
declare x record; v_def text;
begin
  for x in select * from (values
    -- the approver of record, from the entry of the grant
    (1, 'propose_god_act(text, jsonb, text, text, text, jsonb, text, text, uuid, uuid, text)'::regprocedure,
$a$    -- applied at once under the standing statement; the approver of record is the granter named in the grant's entry, who approved
    -- that statement, also after a handover or a recovery of the owner role or the end of the granter's admission (revision v0.26.8,
    -- REQ-GOD-09). The entry cites the grant's entry, which carries the standing statement and its digest (REQ-GOD-03, REQ-GOD-04)
    select max(g.seq) into v_grant_seq from god_record g where g.entry_kind = 'grant' and g.subject_kind = 'god_holders' and g.subject_id::text = v_ref;
    select g.granter_id into v_granter from god_record g where g.seq = v_grant_seq;
    if v_granter is null then select h.granted_by into v_granter from god_holders h where h.id::text = v_ref; end if;   -- a holding with no grant entry of its own
    v_applied := god_apply_act(v_id, v_granter, v_grant_seq);$a$,
$b$    -- applied at once under the standing statement. god_unattended_grant gives the approver of record and the grant's entry, as it did
    -- for the statement. The entry cites the grant's entry, which carries the standing statement and its digest (REQ-GOD-03, REQ-GOD-04)
    select u.approver, u.grant_seq into v_granter, v_grant_seq from god_unattended_grant(p_actor) u;
    v_applied := god_apply_act(v_id, v_granter, v_grant_seq);$b$),
    (2, 'propose_god_act(text, jsonb, text, text, text, jsonb, text, text, uuid, uuid, text)'::regprocedure,
$a$  v_statement := god_statement(p_actor, $a$,
$b$  -- no person of the record approves this act: the grant's approver, or a person before them, has no account now (revision v0.44)
  if v_unattended and (select u.approver from god_unattended_grant(p_actor) u) is null then
    raise exception 'ERR_UNPROCESSABLE: [god:approver_missing] The person who approved this agent''s grant of GOD has no account now, so nobody answers for the act.' using errcode = 'P0001';
  end if;
  v_statement := god_statement(p_actor, $b$),
    -- the statement names the approver of record
    (3, 'god_statement(uuid, text, text[], text, text, text, jsonb, uuid, boolean, jsonb)'::regprocedure,
$a$the person who granted this agent the override right approves it through the standing statement approved at the grant, and it applies at once.'
$a$,
$b$the approver of record of this agent''s override right approves it through the standing statement approved at the grant, and it applies at once. That person: '
           || god_statement_label((select u.approver from god_unattended_grant(p_holder) u)) || '.'
$b$),
    (4, 'god_statement(uuid, text, text[], text, text, text, jsonb, uuid, boolean, jsonb)'::regprocedure,
     'the holder (for an agent, also the person who granted it the role)', 'the holder (for an agent, also the holder who granted it the role)'),
    -- the cancel
    (5, 'cancel_god_act(uuid, uuid, uuid)'::regprocedure,
$a$a directed act whose direction token is no longer valid.' using errcode = 'P0002';$a$,
$b$a directed act whose direction token is no longer valid or a proposed act whose holding changed.' using errcode = 'P0002';$b$),
    (6, 'cancel_god_act(uuid, uuid, uuid)'::regprocedure,
$a$  -- the organization owner, who sees every act, cancels one they do not hold or direct only when it is directed and its token is no
  -- longer valid (revision v0.26.8): the token's state from the one function that gives it
  if p_actor is distinct from a.holder and p_actor is distinct from a.directing_user_id
     and (a.direction_token is null or direction_token_state(a.direction_token) = 'valid') then
    raise exception 'ERR_FORBIDDEN: [god:not_act_party] Only a GOD act''s holder and the person directing it cancel the act, and the organization owner a directed act whose direction token is no longer valid.' using errcode = 'P0001';
  end if;$a$,
$b$  -- the organization owner, who sees every act, cancels one they do not hold or direct only when god_act_owner_cancels says so
  if a.state = 'proposed' and p_actor is distinct from a.holder and p_actor is distinct from a.directing_user_id and not god_act_owner_cancels(a) then
    raise exception 'ERR_FORBIDDEN: [god:not_act_party] Only a GOD act''s holder and the person directing it cancel the act, and the organization owner a directed act whose direction token is no longer valid or a proposed act whose holding changed.' using errcode = 'P0001';
  end if;$b$),
    (7, 'god_act_view(uuid, uuid)'::regprocedure,
$a$or (is_org_admin(p_actor) and v_state is distinct from 'valid' and v_state is not null)), false));$a$,
$b$or (is_org_admin(p_actor) and god_act_owner_cancels(a))), false));$b$),
    -- the owner's list on the GOD page
    (8, 'god_record_view(uuid, text)'::regprocedure,
$a$    'entries', coalesce($a$,
$b$    -- the proposed acts whose holding changed, for the organization owner, who cancels them (revision v0.44)
    'changed_acts', case when is_org_admin(p_actor) then coalesce((select jsonb_agg(jsonb_build_object('act_id', a.id, 'operation', a.operation,
        'subject_kind', a.subject_kind, 'holder', god_actor_name(a.holder), 'created_at', a.created_at) order by a.created_at, a.id)
      from god_acts a where a.state = 'proposed' and god_act_approval_state(a, p_actor) = 'holding_changed'), '[]'::jsonb) else '[]'::jsonb end,
    'entries', coalesce($b$),
    -- who reads the record
    (9, 'god_record_view(uuid, text)'::regprocedure, 'p_actor is null or not is_current_god(p_actor, p_channel)', 'not god_reads_record(p_actor, p_channel)'),
    (10, 'export_god_record(uuid, jsonb)'::regprocedure, 'p_actor is null or not is_current_god(p_actor)', 'not god_reads_record(p_actor, p_channel => ''session'')'),
    (11, 'god_entries_for_project(uuid, uuid, text)'::regprocedure, 'is_current_god(p_actor, p_channel)', 'god_reads_record(p_actor, p_channel)'),
    -- the code of the refusal of an act that no person answers for
    (12, 'god_never_set_aside()'::regprocedure, $a$    ('god:owner_identity_unattended'),
$a$, $b$    ('god:owner_identity_unattended'),
    -- T-GOD02-10 (revision v0.44): the approver of record of the agent has no account
    ('god:approver_missing'),
$b$)
  ) v(n, fn, was, now) order by n loop
    v_def := pg_get_functiondef(x.fn);
    if (length(v_def) - length(replace(v_def, x.was, ''))) / length(x.was) <> 1 then
      raise exception 'god_approver_chain: anchor % not found exactly once in %', x.n, x.fn;
    end if;
    execute replace(v_def, x.was, x.now);
  end loop;
end $do$;
