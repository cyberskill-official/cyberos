-- CyberOS SDD - schema v0, part 269: the repairs of the state audit of GOD (T-GOD03-09; DEC-248 clauses 1 to 4; REQ-GOD-01, REQ-GOD-04,
-- REQ-GOD-09, REQ-DIST-14, REQ-KEY-09; ADR-016 point 3). It depends on 0217, 0243, 0245, 0246, 0247, 0250 and 0268. The number is
-- provisional: it is taken as the next free one at merge. Security-sensitive (access rules): reviewed at high effort.
--
-- M-1   A GOD change that ends an admission writes the decision admission-ended, as end_admission does. Until now the screens showed such
--       a person as waiting. The migration writes the decision for the earlier acts of this kind.
-- M-3   org_admin_view says which people with no admission hold GOD, and which of them is the organization owner. The owner holds GOD as
--       owner also when the owner is not admitted.
-- M-4   The approval state approver_not_admitted: the reader is the approver, but is not admitted now. Until now the state was not_approver.
-- L-3   god_notice_people asks god_reads_record who reads the GOD record.
-- L-4   A direction token is not_directable while its identity runs unattended, because no person directs such an identity.
-- L-5   pairing_code_state() is the one function that says if a workstation pairing code is used, expired or open.
-- patch The bodies change by patch, so that a change of another part to the same function stays. Each anchor must be found exactly
--       the number of times given, or the migration stops and changes nothing.
--
-- An act can wait for its approval when this migration runs. If its token's identity runs unattended, it can no longer be approved: its
-- holder, its approver or the organization owner cancels it. No other row changes, apart from the new decisions.
-- Rollback: this part is forward-only. To undo it, a later part patches the bodies back and drops the two new functions. The decisions stay.

create function v0269_patch(p_fn text, p_old text, p_new text, p_times integer default 1) returns void
language plpgsql set search_path = public as $$
declare v_def text := pg_get_functiondef(p_fn::regprocedure);
begin
  if (length(v_def) - length(replace(v_def, p_old, ''))) / length(p_old) <> p_times then
    raise exception '0269: the anchor "%" is not found exactly % time(s) in %', left(p_old, 120), p_times, p_fn;
  end if;
  execute replace(v_def, p_old, p_new);
end $$;
revoke all on function v0269_patch(text, text, text, integer) from public, anon, authenticated, service_role;

-- M-1 -------------------------------------------------------------------------------------------------------------------------------
-- request_id is the act's run request, so one act writes one decision. The email is the one after the change: My work finds the person by it
select v0269_patch('god_admission_ended()', 'select g.operation, g.holder, g.approved_by, g.run_request_id into a from god_acts g',
  'select g.id, g.operation, g.holder, g.approved_by, g.run_request_id into a from god_acts g');
select v0269_patch('god_admission_ended()', $a$  perform end_admission_rights(old.id, a.holder, a.operation, a.approved_by, a.run_request_id);$a$,
$a$  insert into installation_decisions (method, actor_id, email, request_id, reason, subject_user)   -- 0269: ended, not waiting (DEC-248 clause 1)
    values ('admission-ended', a.holder, new.email, a.run_request_id, 'Ended by the GOD act ' || a.id || ' (' || a.operation || ').', new.id);
  perform end_admission_rights(old.id, a.holder, a.operation, a.approved_by, a.run_request_id);$a$);

-- The acts before this migration. The act's row does not say if the person was admitted when it ran. So a person who was never admitted
-- (no admitted_by) gets no decision, and neither does an act that came after another end with no admission between them.
insert into installation_decisions (method, actor_id, email, decided_at, request_id, reason, subject_user)
  select 'admission-ended', a.holder, u.email, a.decided_at, a.run_request_id, 'Ended by the GOD act ' || a.id || ' (' || a.operation || ').', u.id
    from god_acts a join users u on u.id = try_uuid(a.subject_id)
   where a.state = 'applied' and a.operation = 'god_change' and a.subject_kind = 'users' and u.kind = 'person' and u.admitted_by is not null
     and jsonb_typeof(a.args->'p_fields'->'admitted_at') = 'null'
     and not exists (select 1 from installation_decisions d
                      where d.method = 'admission-ended' and d.subject_user = u.id and d.decided_at <= a.decided_at
                        and not exists (select 1 from request_log r where r.operation = 'admit_user' and r.response->>'user_id' = u.id::text
                                          and r.created_at >= d.decided_at and r.created_at <= a.decided_at));

-- M-3 -------------------------------------------------------------------------------------------------------------------------------
select v0269_patch('org_admin_view(uuid)', $a$jsonb_build_object('user_id', u.id, 'email', u.email, 'created_at', u.created_at) order by u.created_at, u.email)$a$,
  $a$jsonb_build_object('user_id', u.id, 'email', u.email, 'created_at', u.created_at,
                          'is_god', is_current_god(u.id, 'session'), 'is_org_admin', is_org_admin(u.id)) order by u.created_at, u.email)$a$);

-- M-4 -------------------------------------------------------------------------------------------------------------------------------
-- The token comes first: the token of a person who is not admitted is never valid, and a new admission does not make a revoked one valid
select v0269_patch('god_act_approval_state(god_acts, uuid)', $a$coalesce(a.directing_user_id, a.holder) or not is_admitted(p_actor) then 'not_approver'$a$,
  $a$coalesce(a.directing_user_id, a.holder) then 'not_approver'$a$);
select v0269_patch('god_act_approval_state(god_acts, uuid)', $a$is distinct from 'valid' then 'token_not_valid'$a$,
  $a$is distinct from 'valid' then 'token_not_valid'
    when not is_admitted(p_actor) then 'approver_not_admitted'$a$);
select v0269_patch('approve_god_act(uuid, text, uuid, uuid, uuid, text)', $a$  if p_actor is distinct from v_approver or not is_admitted(p_actor) then$a$,
  $a$  if p_actor is distinct from v_approver then$a$);
select v0269_patch('approve_god_act(uuid, text, uuid, uuid, uuid, text)', $a$  -- during an open window an act not naming core:maintenance is refused, writing nothing and leaving it proposed (DEC-387)$a$,
$a$  if not is_admitted(p_actor) then   -- the state approver_not_admitted (0269), after the token as in god_act_approval_state
    raise exception 'ERR_FORBIDDEN: [god:statement_not_approved] A GOD act runs only once its approver approves the statement of the risks, naming that statement''s fingerprint. Its approver is not admitted now: the organization owner admits themselves again on the Organization screen.' using errcode = 'P0001';
  end if;
  -- during an open window an act not naming core:maintenance is refused, writing nothing and leaving it proposed (DEC-387)$a$);

-- L-3 -------------------------------------------------------------------------------------------------------------------------------
select v0269_patch('god_notice_people(timestamptz)', $a$is_current_god(u.id, 'session') or is_org_admin(u.id)$a$, 'god_reads_record(u.id)');

-- L-4 -------------------------------------------------------------------------------------------------------------------------------
-- not in may_direct: create_direction_token asks may_direct too, and answers god:identity_unattended for such an identity
select v0269_patch('direction_token_state(uuid)', 'when not may_direct(t.identity, t.person) then',
  'when not may_direct(t.identity, t.person) or exists (select 1 from service_identities s where s.user_id = t.identity and s.unattended) then');

-- L-5 -------------------------------------------------------------------------------------------------------------------------------
-- The states: used, expired, open. used includes a code that the end of its person's admission ended (0250)
create function pairing_code_state(p_used_at timestamptz, p_expires_at timestamptz) returns text
language sql stable set search_path = public as $$
  select case when p_used_at is not null then 'used' when p_expires_at <= now() then 'expired' else 'open' end
$$;
revoke all on function pairing_code_state(timestamptz, timestamptz) from public, anon, authenticated;
grant execute on function pairing_code_state(timestamptz, timestamptz) to service_role;
-- the read of My workstation: whether the person has an open code
create function pairing_code_open(p_actor uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from pairing_codes c where c.user_id = p_actor and pairing_code_state(c.used_at, c.expires_at) = 'open')
$$;
revoke all on function pairing_code_open(uuid) from public, anon, authenticated;
grant execute on function pairing_code_open(uuid) to service_role;
select v0269_patch('create_pairing_code(uuid, uuid, text)', $a$now() + interval '10 minutes'$a$, 'pairing_code_expiry(now())');
select v0269_patch('pair_device(text, text, text)', 'used_at is null and expires_at > now()', $a$pairing_code_state(used_at, expires_at) = 'open'$a$, 2);
select v0269_patch('end_admission_rights(uuid, uuid, text, uuid, uuid)',
  'update pairing_codes set used_at = now() where user_id = p_user and used_at is null and expires_at > now();',
  $a$update pairing_codes set used_at = now() where user_id = p_user and pairing_code_state(used_at, expires_at) = 'open';$a$);
-- the export of the records leaves out an open code, and the stored answer that holds one
select v0269_patch('export_snapshot()', $a$'not (x.used_at is null and x.expires_at > now())'$a$, $a$'public.pairing_code_state(x.used_at, x.expires_at) <> ''open'''$a$);
select v0269_patch('export_snapshot()', 'p.used_at is null and p.expires_at > now()', $a$public.pairing_code_state(p.used_at, p.expires_at) = ''open''$a$);

drop function v0269_patch(text, text, text, integer);
