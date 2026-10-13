-- CyberOS SDD — schema v0, part 36: an idempotent replay answers only the actor who made the request, and only for the same
-- operation (REC-AUDIT-004 F-033, C-33 bug path; AC-02, C-07, REQ-J01-03, REQ-SEC-03). Replaces replay(uuid) (0002) with
-- replay(uuid, text, uuid) and rewrites every caller.
-- replay(request_id) returned request_log.response for any request id, and every transition function called it before its
-- authorization check, so a signed-in session that learned someone else's request id read that call's recorded response (an
-- export bundle, a project archive, a pairing code) through any transition endpoint, and an id reused on another operation
-- returned the other operation's response. The connector already had the scoped form (connector_replay, 0028).
-- Now: no row, null (the call proceeds); a row of the same operation and actor, its response (a retry); a row of another
-- operation or another actor, ERR_CONFLICT (409), never the response. request_log keeps its primary key on request_id.
-- Callers: each transition function that replays logs exactly one operation, named like the function, with p_actor as the
-- actor; the block below checks that for every caller, then redefines it from its current definition with the two calls
--   replay(p_request_id)                                                → replay(p_request_id, '<function>', p_actor)
--   select response into v_resp from request_log where request_id = …;  → the same through replay(…, '<function>', p_actor)
-- (the second form is the inline replay of save_draft, create_draft, reserve_allowance and settle_reservation; it keeps
-- setting FOUND). Nothing else in any function changes; the regenerated schema snapshot shows each result. The block fails
-- the migration if a caller does not fit the rule or an unscoped read remains. tests/replay_scope.test.ts.

create or replace function replay(p_request_id uuid, p_op text, p_actor uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_log record;
begin
  select operation, actor_id, response into v_log from request_log where request_id = p_request_id;
  if not found then return null; end if;
  if v_log.operation is distinct from p_op or v_log.actor_id is distinct from p_actor then
    raise exception 'ERR_CONFLICT: request id already used for another request' using errcode = 'P0001';
  end if;
  return v_log.response;
end $$;

do $$
declare f record; v_ops text[]; v_def text; v_left integer;
begin
  for f in
    select p.oid, p.proname, p.prosrc from pg_proc p join pg_namespace s on s.oid = p.pronamespace
    where s.nspname = 'public' and p.proname not in ('replay', 'connector_replay')
      and (p.prosrc ~ 'replay\(p_request_id\)' or p.prosrc ~ 'from request_log where request_id = p_request_id')
    order by p.proname
  loop
    select array_agg(distinct t.m[1]) into v_ops
      from regexp_matches(f.prosrc, '(?:request_log \(request_id, operation, actor_id, response\)\s+values \(p_request_id|log_and_return\(p_request_id), ''([a-z0-9_]+)'', p_actor', 'g') as t(m);
    if v_ops is null or cardinality(v_ops) <> 1 or v_ops[1] <> f.proname then
      raise exception '0036: % logs operations % with p_actor; expected exactly its own name', f.proname, v_ops;
    end if;
    v_def := pg_get_functiondef(f.oid);
    v_def := replace(v_def, 'replay(p_request_id)', format('replay(p_request_id, %L, p_actor)', f.proname));
    v_def := replace(v_def, 'select response into v_resp from request_log where request_id = p_request_id;',
                     format('select r into v_resp from replay(p_request_id, %L, p_actor) r where r is not null;', f.proname));
    execute v_def;
    -- Privileges: service_role only (0012 default privileges; every redefined function stated, as since 0013).
    execute format('revoke execute on function %s from public, anon, authenticated', f.oid::regprocedure);
    execute format('grant execute on function %s to service_role', f.oid::regprocedure);
  end loop;
  select count(*) into v_left from pg_proc p join pg_namespace s on s.oid = p.pronamespace
    where s.nspname = 'public' and p.proname not in ('replay', 'connector_replay')
      and (p.prosrc ~ 'replay\(p_request_id\)' or p.prosrc ~ 'from request_log where request_id = p_request_id');
  if v_left <> 0 then raise exception '0036: % functions still read request_log by request id alone', v_left; end if;
end $$;

drop function replay(uuid);

-- Privileges: service_role only (0012 default privileges; stated for the probes).
revoke execute on function replay(uuid, text, uuid) from public, anon, authenticated;
grant execute on function replay(uuid, text, uuid) to service_role;
