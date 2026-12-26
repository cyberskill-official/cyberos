-- CyberOS SDD - schema v0, part 272: the repairs of the state audit of GOD (T-GOD03-09; DEC-248 clauses 1 to 4; REQ-GOD-01, REQ-GOD-04,
-- REQ-GOD-09, REQ-DIST-14, REQ-KEY-09; ADR-016 point 3). It depends on 0217, 0243, 0245, 0246, 0247, 0250, 0268 and 0269. The number is
-- provisional: it is taken as the next free one at merge. Security-sensitive (access rules): reviewed at high effort.
--
-- M-1   A GOD change that ends an admission writes the decision admission-ended, as end_admission does. Until now the screens showed such
--       a person as waiting. The migration writes the decision for the earlier acts of this kind.
-- M-3   org_admin_view says which people with no admission hold GOD, and which of them is the organization owner. The owner holds GOD as
--       owner also when the owner is not admitted.
-- M-4   The approval state approver_not_admitted: the reader is the approver, but is not admitted now. Until now the state was not_approver.
-- L-3   god_record_reader() says who reads the whole GOD record in a signed-in session. god_reads_record and god_notice_people ask it.
-- L-4   A direction token is not_directable while its identity runs unattended, because no person directs such an identity.
-- L-5   create_pairing_code takes the time of the expiry from pairing_code_expiry().
-- patch The bodies change by patch, so that a change of another part to the same function stays. Each anchor must be found exactly
--       the number of times given, or the migration stops and changes nothing.
--
-- An act can wait for its approval when this migration runs. If its token's identity runs unattended, it can no longer be approved: its
-- holder, its approver or the organization owner cancels it. No other row changes, apart from the new decisions.
-- Rollback: this part is forward-only. To undo it, a later part patches the bodies back and drops god_record_reader. The decisions stay.

create function v0272_patch(p_fn text, p_old text, p_new text, p_times integer default 1) returns void
language plpgsql set search_path = public as $$
declare v_def text := pg_get_functiondef(p_fn::regprocedure);
begin
  if (length(v_def) - length(replace(v_def, p_old, ''))) / length(p_old) <> p_times then
    raise exception '0272: the anchor "%" is not found exactly % time(s) in %', left(p_old, 120), p_times, p_fn;
  end if;
  execute replace(v_def, p_old, p_new);
end $$;
revoke all on function v0272_patch(text, text, text, integer) from public, anon, authenticated, service_role;

-- M-1 -------------------------------------------------------------------------------------------------------------------------------
-- request_id is the act's run request, so one act writes one decision. The email is the one after the change: My work finds the person by it
select v0272_patch('god_admission_ended()', 'select g.operation, g.holder, g.approved_by, g.run_request_id into a from god_acts g',
  'select g.id, g.operation, g.holder, g.approved_by, g.run_request_id into a from god_acts g');
select v0272_patch('god_admission_ended()', $a$  perform end_admission_rights(old.id, a.holder, a.operation, a.approved_by, a.run_request_id);$a$,
$a$  insert into installation_decisions (method, actor_id, email, request_id, reason, subject_user)   -- 0272: ended, not waiting (DEC-248 clause 1)
    values ('admission-ended', a.holder, new.email, a.run_request_id, 'Ended by the GOD act ' || a.id || ' (' || a.operation || ').', new.id);
  perform end_admission_rights(old.id, a.holder, a.operation, a.approved_by, a.run_request_id);$a$);

-- The acts before this migration, found by their GOD record entries (REQ-KEY-09, revision v0.48). An act gets the decision only when the
-- request log shows an admission of the person before it (admit_user, first_owner or recover_owner), with no end between the two, and no
-- decision of an ended admission comes after it. Without that proof the person gets none: a decision could then show a wrong end.
-- decided_at is the time when the act was applied. A person whose row an act deleted has no row for a decision to name, unless the same
-- account signed in again.
with ends as (
  select a.id, a.operation, a.holder, a.run_request_id, a.decided_at as at, u.id as person, u.email
    from god_acts a join users u on u.id = try_uuid(a.subject_id)
   where a.state = 'applied' and a.subject_kind = 'users' and u.kind = 'person'
     and (a.operation = 'god_delete' or (a.operation = 'god_change' and jsonb_typeof(a.args->'p_fields'->'admitted_at') = 'null'))
     and exists (select 1 from god_record r where r.act_id = a.id and r.operation = a.operation and r.entry_kind <> 'carried')
), admissions as (
  select case when l.operation = 'admit_user' then try_uuid(l.response->>'user_id') else l.actor_id end as person, l.created_at as at
    from request_log l where l.operation in ('admit_user', 'first_owner', 'recover_owner')
)
insert into installation_decisions (method, actor_id, email, decided_at, request_id, reason, subject_user)
  select 'admission-ended', e.holder, e.email, e.at, e.run_request_id, 'Ended by the GOD act ' || e.id || ' (' || e.operation || ').', e.person
    from ends e
   where not exists (select 1 from installation_decisions d where d.method = 'admission-ended' and d.subject_user = e.person and d.decided_at >= e.at)
     and exists (select 1 from admissions m where m.person = e.person and m.at <= e.at
       and not exists (select 1 from ends x where x.person = e.person and x.id <> e.id and x.at >= m.at and x.at <= e.at)
       and not exists (select 1 from installation_decisions d where d.method = 'admission-ended' and d.subject_user = e.person
                        and d.decided_at >= m.at and d.decided_at <= e.at));

-- M-3 -------------------------------------------------------------------------------------------------------------------------------
select v0272_patch('org_admin_view(uuid)', $a$jsonb_build_object('user_id', u.id, 'email', u.email, 'created_at', u.created_at) order by u.created_at, u.email)$a$,
  $a$jsonb_build_object('user_id', u.id, 'email', u.email, 'created_at', u.created_at,
                          'is_god', is_current_god(u.id, 'session'), 'is_org_admin', is_org_admin(u.id)) order by u.created_at, u.email)$a$);

-- M-4 -------------------------------------------------------------------------------------------------------------------------------
-- The token comes first: the token of a person who is not admitted is never valid, and a new admission does not make a revoked one valid
select v0272_patch('god_act_approval_state(god_acts, uuid)', $a$coalesce(a.directing_user_id, a.holder) or not is_admitted(p_actor) then 'not_approver'$a$,
  $a$coalesce(a.directing_user_id, a.holder) then 'not_approver'$a$);
select v0272_patch('god_act_approval_state(god_acts, uuid)', $a$is distinct from 'valid' then 'token_not_valid'$a$,
  $a$is distinct from 'valid' then 'token_not_valid'
    when not is_admitted(p_actor) then 'approver_not_admitted'$a$);
select v0272_patch('approve_god_act(uuid, text, uuid, uuid, uuid, text)', $a$  if p_actor is distinct from v_approver or not is_admitted(p_actor) then$a$,
  $a$  if p_actor is distinct from v_approver then$a$);
select v0272_patch('approve_god_act(uuid, text, uuid, uuid, uuid, text)', $a$  -- during an open window an act not naming core:maintenance is refused, writing nothing and leaving it proposed (DEC-387)$a$,
$a$  if not is_admitted(p_actor) then   -- the state approver_not_admitted (0272), after the token as in god_act_approval_state
    raise exception 'ERR_FORBIDDEN: [god:statement_not_approved] A GOD act runs only once its approver approves the statement of the risks, naming that statement''s fingerprint. Its approver is not admitted now: the organization owner admits themselves again on the Organization screen.' using errcode = 'P0001';
  end if;
  -- during an open window an act not naming core:maintenance is refused, writing nothing and leaving it proposed (DEC-387)$a$);

-- L-3 -------------------------------------------------------------------------------------------------------------------------------
-- A job has no channel, so it calls no function that takes one (ADR-017 point 4). So the rule of the session is a function of its own
create function god_record_reader(p_user uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(is_current_god(p_user, 'session') or is_org_admin(p_user), false)
$$;
revoke all on function god_record_reader(uuid) from public, anon, authenticated, service_role;
select v0272_patch('god_reads_record(uuid, text)', $a$coalesce(is_current_god(p_actor, p_channel) or (p_channel = 'session' and is_org_admin(p_actor)), false)$a$,
  $a$case when p_channel = 'session' then god_record_reader(p_actor) else coalesce(is_current_god(p_actor, p_channel), false) end$a$);
select v0272_patch('god_notice_people(timestamptz)', $a$is_current_god(u.id, 'session') or is_org_admin(u.id)$a$, 'god_record_reader(u.id)');

-- L-4 -------------------------------------------------------------------------------------------------------------------------------
-- not in may_direct: create_direction_token asks may_direct too, and answers god:identity_unattended for such an identity
select v0272_patch('direction_token_state(uuid)', 'when not may_direct(t.identity, t.person) then',
  'when not may_direct(t.identity, t.person) or exists (select 1 from service_identities s where s.user_id = t.identity and s.unattended) then');

-- L-5 -------------------------------------------------------------------------------------------------------------------------------
-- 0269 (state gaps) made pairing_code_open(), the one function that says if a pairing code is open. This is the rest: the time of the
-- expiry comes from pairing_code_expiry() alone
select v0272_patch('create_pairing_code(uuid, uuid, text)', $a$now() + interval '10 minutes'$a$, 'pairing_code_expiry(now())');

drop function v0272_patch(text, text, text, integer);
