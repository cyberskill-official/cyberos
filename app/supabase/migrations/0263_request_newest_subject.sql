-- T-AGT01-05 (revision v0.46, item F; spec REQ-INB-03; ADR-019 points 2 and 3; DEC-248 clause 2): a waiting request for a gate reads
-- stale while the gate refuses its subject because the subject is no longer the newest. Before, only a newer approved revision made it
-- stale (0257). A later version of the same delivery makes a request for Gate 2 stale now too: no person could grant such a request.
-- 1. gate_superseded_codes gives the refusal codes of this class for a subject of a gate. gate1_approve, gate2_accept and the request
--    read it, so the request and the gate always agree.
-- 2. request_json gives stale_code, the reason of a stale request: sdd:revision_superseded, sdd:version_superseded or, for each other
--    reason, agent:request_stale. The inbox and an agent show or read this code.
-- No stored row changes. The state is derived at each read, so a waiting request from before this migration reads stale at once. Its act,
-- when it is recorded later, still makes it granted (request_state_after_act).

-- the newest version of a delivery is the one with the highest number (delivery_view's is_latest)
create function submission_version_superseded(p_submission uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from submissions x where x.delivery_id = s.delivery_id and x.version > s.version)
    from submissions s where s.id = p_submission
$$;
revoke all on function submission_version_superseded(uuid) from public, anon, authenticated, service_role;

-- the codes with which gate p_gate (1: a revision; 2: a delivery version) refuses the subject because it is no longer the newest, in the
-- order of the gate's checks; none for a subject that is the newest, or that does not exist
create function gate_superseded_codes(p_gate integer, p_subject uuid) returns text[]
language sql stable security definer set search_path = public as $$
  select array_remove(case p_gate
    when 1 then array[case when revision_out_of_date(p_subject) then 'sdd:revision_superseded' end]
    when 2 then array[case when submission_revision_superseded(p_subject) then 'sdd:revision_superseded' end,
                      case when submission_version_superseded(p_subject) then 'sdd:version_superseded' end]
    else '{}'::text[] end, null)
$$;
revoke all on function gate_superseded_codes(integer, uuid) from public, anon, authenticated, service_role;

-- the first of these codes for the subject of a request for a gate, else null
create function request_superseded_code(r approval_requests) returns text
language sql stable security definer set search_path = public as $$
  select (case when r.kind = 'gate1' then gate_superseded_codes(1, try_uuid(r.subject->>'revision'))
               when r.kind in ('gate2', 'acceptance') then gate_superseded_codes(2, try_uuid(r.subject->>'submission')) end)[1]
$$;
revoke all on function request_superseded_code(approval_requests) from public, anon, authenticated, service_role;

create or replace function request_state(r approval_requests) returns text
language sql stable security definer set search_path = public as $$
  select case when r.state = 'pending' and (request_invalid(r) or request_superseded_code(r) is not null) then 'stale' else r.state end
$$;
drop function request_superseded(approval_requests);

-- why a request is stale, else null. A waiting request that is stale for another reason too gives agent:request_stale: the act of the
-- gate does not make such a request granted. A row that is recorded stale stays stale after each act, whatever its code is
create function request_stale_code(r approval_requests) returns text
language sql stable security definer set search_path = public as $$
  select case when request_state(r) = 'stale'
              then coalesce(case when not request_invalid(r) then request_superseded_code(r) end, 'agent:request_stale') end
$$;
revoke all on function request_stale_code(approval_requests) from public, anon, authenticated, service_role;

-- The three functions below change in one place each. The change replaces the named text in the live definition, and it stops when that
-- text is not there exactly one time.
do $m$
declare v_def text; p record;
begin
  for p in select * from (values
    ('gate1_approve(uuid, text, uuid, uuid, uuid, text, text)',
     $a$  if revision_out_of_date(p_revision) then   -- the label's own function, read under the package lock (0109)$a$,
     $a$  if 'sdd:revision_superseded' = any(gate_superseded_codes(1, p_revision)) then   -- the function of the request's state, read under the package lock (0263)$a$),
    ('gate2_accept(uuid, text, uuid, uuid, uuid, jsonb, text, text)',
     $a$  if submission_revision_superseded(p_submission) then$a$,
     $a$  if 'sdd:revision_superseded' = any(gate_superseded_codes(2, p_submission)) then   -- the function of the request's state (0263)$a$),
    ('gate2_accept(uuid, text, uuid, uuid, uuid, jsonb, text, text)',
     $a$  select max(version) into v_latest from submissions where delivery_id = s.delivery_id;
  if v_latest <> s.version then
$a$,
     $a$  if 'sdd:version_superseded' = any(gate_superseded_codes(2, p_submission)) then
    select max(version) into v_latest from submissions where delivery_id = s.delivery_id;   -- for the message
$a$),
    ('request_json(approval_requests)',
     $a$'state', request_state(r), 'closed_at'$a$, $a$'state', request_state(r), 'stale_code', request_stale_code(r), 'closed_at'$a$)) x(fn, old, new)
  loop
    v_def := pg_get_functiondef(p.fn::regprocedure);
    if (length(v_def) - length(replace(v_def, p.old, ''))) / length(p.old) <> 1 then
      raise exception 'request_newest_subject: this text of % is not found exactly one time: %', p.fn, p.old;
    end if;
    execute replace(v_def, p.old, p.new);
  end loop;
end $m$;
