-- T-AGT01-04 (finding AGT-1 of the state audit of SDD-AGT-01; revision v0.43, items B1 and B2; DEC-573; spec REQ-INB-03, AC-INB-01;
-- ADR-019 point 3; DEC-248 clauses 2 and 4).
-- 1. A request for a gate reads stale while the gate refuses its subject because a newer approved revision exists (B2). Before, it
--    waited in the inbox and in each notice count until a person declined it.
-- 2. A declined request of an act kind becomes granted when its act is recorded later (B1). The decline record stays.
-- 3. One function gives the state that an act writes to a request. The two triggers and raise_request call it.
-- 4. The statement of the GOD operation decline_request says what a later act does to the request.
-- No table changes. One update of stored rows is at the end: a declined request whose act was recorded before this migration.

-- The rule of Gate 2 for the revision of a delivery version: true when the package's approved revision is not the revision that the
-- version implements. gate2_accept and request_state call it. Gate 1 has its own function, revision_out_of_date.
create function submission_revision_superseded(p_submission uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select p.current_approved_revision is distinct from s.revision_id
    from submissions s join packages p on p.id = s.package_id where s.id = p_submission
$$;
revoke all on function submission_revision_superseded(uuid) from public, anon, authenticated, service_role;

-- Whether a request can no longer be granted for its own reasons: the digest of its subject changed, or its raiser no longer passes
-- the checks of a new request. An act never grants a waiting request that is stale for one of these reasons.
create function request_invalid(r approval_requests) returns boolean
language sql stable security definer set search_path = public as $$
  select request_subject_sha256(r.kind, r.subject) is distinct from r.subject_sha256
      or not (is_admitted(r.raised_by) or agent_account_current(r.raised_by))
      or (r.project_id is not null and not is_current_member(r.project_id, r.raised_by))
$$;
revoke all on function request_invalid(approval_requests) from public, anon, authenticated, service_role;

-- Whether the gate refuses the subject of the request with sdd:revision_superseded, by the function that the gate's guard calls.
create function request_superseded(r approval_requests) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(case when r.kind = 'gate1' then revision_out_of_date(try_uuid(r.subject->>'revision'))
                       when r.kind in ('gate2', 'acceptance') then submission_revision_superseded(try_uuid(r.subject->>'submission')) end, false)
$$;
revoke all on function request_superseded(approval_requests) from public, anon, authenticated, service_role;

create or replace function request_state(r approval_requests) returns text
language sql stable security definer set search_path = public as $$
  select case when r.state = 'pending' and (request_invalid(r) or request_superseded(r)) then 'stale' else r.state end
$$;

-- The state of a request after its act is recorded with the outcome p_outcome: granted, declined (a cancelled GOD act) or stale (a
-- stale GOD act). A waiting request takes the outcome. When it is invalid, it becomes stale. When it is stale only because a newer
-- approved revision exists, it takes the outcome, because the recorded act set that rule aside. A declined request changes only to
-- granted, whatever the state of its raiser. A granted, withdrawn or recorded stale request does not change.
create function request_state_after_act(r approval_requests, p_outcome text) returns text
language sql stable security definer set search_path = public as $$
  select case when r.state = 'pending' then case when request_invalid(r) then 'stale' else p_outcome end
              when r.state = 'declined' and p_outcome = 'granted' then 'granted'
              else r.state end
$$;
revoke all on function request_state_after_act(approval_requests, text) from public, anon, authenticated, service_role;

create or replace function approval_requests_close_by_decision() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_kinds text[]; v_key text; v_subject text;
begin
  if new.gate = 1 and new.verdict = 'approve' then
    v_kinds := array['gate1']; v_key := 'revision'; v_subject := new.revision_id::text;
  elsif new.gate = 2 and new.verdict = 'accept' and new.submission_id is not null then
    v_kinds := array['gate2', 'acceptance']; v_key := 'submission'; v_subject := new.submission_id::text;
  else
    return null;
  end if;
  update approval_requests q set state = request_state_after_act(q, 'granted'), closed_at = now()
   where q.kind = any(v_kinds) and q.state in ('pending', 'declined') and q.subject->>v_key = v_subject
     and q.subject_sha256 = new.subject_sha256;
  return null;
end $$;

create or replace function approval_requests_close_by_god_act() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_outcome text := case new.state when 'applied' then 'granted' when 'cancelled' then 'declined' else 'stale' end;
begin
  update approval_requests q set state = request_state_after_act(q, v_outcome), closed_at = now()
   where q.kind = 'god_act' and q.subject->>'act' = new.id::text
     and (q.state = 'pending' or (q.state = 'declined' and v_outcome = 'granted' and q.subject_sha256 = new.subject_sha256));
  return null;
end $$;

-- The functions below change in one place each. The change replaces the named text in the live definition, and it stops when that
-- text is not there exactly one time.
create function migration_act_request_patch(p_fn text, p_old text, p_new text) returns void language plpgsql as $$
declare v_def text := pg_get_functiondef(p_fn::regprocedure);
begin
  if (length(v_def) - length(replace(v_def, p_old, ''))) / length(p_old) <> 1 then
    raise exception 'act_request_state: the text to replace is not found exactly one time in %: %', p_fn, left(p_old, 80);
  end if;
  execute replace(v_def, p_old, p_new);
end $$;

-- Gate 2 reads the rule through the function that request_state calls. The package row is locked before this point.
select migration_act_request_patch('gate2_accept(uuid, text, uuid, uuid, uuid, jsonb, text, text)',
  $a$  if v_current is distinct from s.revision_id then$a$,
  $a$  if submission_revision_superseded(p_submission) then$a$);
select migration_act_request_patch('gate2_accept(uuid, text, uuid, uuid, uuid, jsonb, text, text)',
  $a$  select current_approved_revision into v_current from packages where id = s.package_id;
$a$, '');
select migration_act_request_patch('gate2_accept(uuid, text, uuid, uuid, uuid, jsonb, text, text)', $a$ v_current uuid;$a$, '');

-- raise_request: a request for an act that is already recorded closes as the act's trigger closes it.
select migration_act_request_patch('raise_request(text, uuid, jsonb, text, text, text, uuid, uuid)',
  $a$    update approval_requests set state = case when request_state(r) = 'stale' then 'stale' else 'granted' end, closed_at = now()
$a$,
  $a$    update approval_requests set state = request_state_after_act(r, 'granted'), closed_at = now()
$a$);
select migration_act_request_patch('raise_request(text, uuid, jsonb, text, text, text, uuid, uuid)',
  $a$    update approval_requests set state = case when request_state(r) = 'stale' then 'stale'
                                              else case a.state when 'applied' then 'granted' when 'cancelled' then 'declined' else 'stale' end end,
$a$,
  $a$    update approval_requests set state = request_state_after_act(r, case a.state when 'applied' then 'granted' when 'cancelled' then 'declined' else 'stale' end),
$a$);

-- the undo note of the GOD operation (god.ts GOD_OPERATIONS)
select migration_act_request_patch('god_operations()',
  $a$The record changes in place: a declined request is not granted later, and a new request is raised; the GOD record keeps the fingerprint of what was there before.$a$,
  $a$The record changes in place: a declined request for a gate verdict, an acceptance or a GOD act becomes granted when that act is recorded later, and for each other request a new one is raised; the decline stays recorded, and the GOD record keeps the fingerprint of what was there before.$a$);

drop function migration_act_request_patch(text, text, text);

-- The declined requests whose act was recorded after the decline and before this migration: the rule of DEC-573 for rows that are stored
-- already. closed_at takes the time of the act's record. As for a new act, no grant record is written: the act's own record is the
-- grant, and the decline record stays. No record says that this migration changed a request, so it prints the two numbers.
do $m$
declare v_gate integer; v_god integer;
begin
  update approval_requests q set state = 'granted', closed_at = d.decided_at
    from decisions d
   where q.state = 'declined' and q.subject_sha256 = d.subject_sha256
     and ((q.kind = 'gate1' and d.gate = 1 and d.verdict = 'approve' and q.subject->>'revision' = d.revision_id::text)
       or (q.kind in ('gate2', 'acceptance') and d.gate = 2 and d.verdict = 'accept' and q.subject->>'submission' = d.submission_id::text));
  get diagnostics v_gate = row_count;
  update approval_requests q set state = 'granted', closed_at = a.decided_at
    from god_acts a
   where q.state = 'declined' and q.kind = 'god_act' and a.state = 'applied' and q.subject->>'act' = a.id::text and q.subject_sha256 = a.subject_sha256;
  get diagnostics v_god = row_count;
  raise notice 'act_request_state: % declined gate or acceptance requests and % declined GOD act requests are now granted, because their act was recorded later', v_gate, v_god;
end $m$;
