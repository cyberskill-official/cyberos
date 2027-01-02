-- CyberOS SDD - schema v0, part 279: the owner whose access ended, the owner recovery on the server, and who accepts a delivery (REQ-DIST-14, REQ-DIST-15,
-- REQ-GOD-05, REQ-GOD-09, REQ-TEAM-03, C-11, D-083). It depends on 0278. The number is provisional: it is taken as the next free one at merge.
-- Security-sensitive (access rules): reviewed at high effort.
--
-- 1. The owner whose access ended. owner_access_ended() is the one definition: a person who is not admitted, or an agent or service identity that is retired.
--    owner_access_guard() refuses each act of such an owner (god:owner_access_ended). Each function that lets the owner act calls it, or asks for the admission
--    itself. tests/owner_access.test.ts reads the functions.
--    Two acts stay: the owner admits themselves again, and hands the role over. Both pass an open maintenance window (owner_way_back_guard), because this owner
--    cannot end the window.
--    Reads stay (section 6). The list of the final export of the projects waits too, because it opens an export.
-- 2. The owner recovery starts and stops only on the server. stop_owner_recovery() is the command of the operator. Its decision names the operator, as the
--    start does. The application has no cancel. A handover is refused while a recovery waits, also by a GOD act.
-- 3. The person who accepts a delivery did not record an assessment of it that counts now. That is the newest assessment for a criterion, in a project of two
--    or more counted people (sdd:separation_of_duties). When a holder records the acceptance for S, this holds for both people. A new assessment by another
--    person ends it. Only a GOD act of a person sets it aside.
--    No act of an agent or service identity takes away an assessment of a person that counts, also when the act names the code. This holds for a change,
--    a delete and a newer assessment that the act records.
-- 4. The work of an agent or service identity in a delivery counts as the work of the person who answered for it at that time (C-11). Each change of that
--    person is recorded, also a direct change by a GOD act.
-- 5. An agent or service identity never accepts a delivery in which it did a part, or whose evidence it assessed (agent:own_delivery). Each assessment counts,
--    not only the newest one. No act of an identity sets this aside. No act of an identity takes such a part or assessment of any account away. None changes
--    the maker of a run that an identity made.
--    A GOD act of a person that names the code can do these things. A change of the maker or the time of such a run names C-11.
--    An identity can accept the delivery of another identity, also when the same person answers for both.
--
-- No row changes at the upgrade. A pending owner recovery stays pending.
--
-- Rollback: this part is forward-only. To undo it, a later part puts the bodies of 0278 back and drops the functions of this part.

create function v0279_patch(p_fn text, p_old text, p_new text) returns void
language plpgsql set search_path = public as $$
declare v_def text := pg_get_functiondef(p_fn::regprocedure);
begin
  if (length(v_def) - length(replace(v_def, p_old, ''))) / length(p_old) <> 1 then
    raise exception '0279: the anchor "%" is not found exactly one time in %', left(p_old, 120), p_fn;
  end if;
  execute replace(v_def, p_old, p_new);
end $$;

-- ---- 1. The owner whose access ended ----

create function owner_access_ended(p_user uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(is_org_admin(p_user) and not is_admitted(p_user)
    and not exists (select 1 from service_identities i where i.user_id = p_user and i.retired_at is null), false)
$$;
revoke all on function owner_access_ended(uuid) from public, anon, authenticated, service_role;

create function owner_access_guard(p_actor uuid) returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if owner_access_ended(p_actor) then
    raise exception 'ERR_FORBIDDEN: [god:owner_access_ended] The access of the organization owner ended, so this act waits. The owner first admits themselves again on the Organization screen, or hands the role over.' using errcode = 'P0001';
  end if;
end $$;
revoke all on function owner_access_guard(uuid) from public, anon, authenticated, service_role;

-- The first guard of the two acts that stay: maintenance_guard, and the owner whose access ended passes an open window. The locks are the same, in the same order.
create function owner_way_back_guard(p_actor uuid, p_owner_change boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  lock table maintenance_windows in row share mode;   -- the first lock of each write (ADR-015 point 2)
  perform owner_lock(p_owner_change);
  if not owner_access_ended(p_actor) then perform maintenance_window_check(); end if;
end $$;
revoke all on function owner_way_back_guard(uuid, boolean) from public, anon, authenticated, service_role;

-- The guard comes after the first replay, so a second copy of a request that was done gets the first answer. bootstrap_load has no replay.
create function v0279_owner_act(p_fn text) returns void
language plpgsql set search_path = public as $$
declare v_def text := pg_get_functiondef(p_fn::regprocedure); v_new text;
begin
  v_new := regexp_replace(v_def, case when position('replay(' in v_def) > 0 then '(replay\([^;]*;[^;]*;\s*end if;)' else '(perform maintenance_guard\(\);)' end,
    E'\\1\n  perform owner_access_guard(p_actor);   -- 0279');
  if v_new = v_def then raise exception '0279: no place for the guard of the owner in %', p_fn; end if;
  execute v_new;
end $$;
select v0279_owner_act(f) from unnest(array[
  'add_catalog_profile(text, text, text, text, text, text, text, text, timestamptz, text, text, numeric, uuid, uuid, text)', 'add_member(uuid, uuid, uuid, uuid, text)',
  'appoint_approver(uuid, uuid, uuid, uuid, text)', 'bootstrap_load(jsonb, uuid, uuid)', 'cancel_god_act(uuid, uuid, uuid)',
  'correct_god_entry(bigint, text, jsonb, uuid, uuid, text)', 'create_project(text, uuid, uuid, uuid, text)', 'designate_evidence_reviewer(uuid, uuid, uuid, uuid, text)',
  'end_admission(uuid, text, uuid, uuid, text)', 'grant_god(uuid, uuid, uuid, text)', 'grant_god(uuid, text, uuid, uuid, text)',
  'import_project_archive(uuid, jsonb, jsonb, text, uuid, uuid, text)', 'register_service_identity(text, uuid, boolean, timestamptz, text, uuid, uuid, text)',
  'register_service_identity(text, uuid, boolean, text, timestamptz, text, uuid, uuid, text)', 'retire_service_identity(uuid, uuid, uuid, text)',
  'revoke_god(uuid, uuid, uuid, text)', 'rotate_service_credential(uuid, timestamptz, text, uuid, uuid, text)', 'set_answerable_person(uuid, uuid, uuid, uuid, text)',
  'set_maintenance(boolean, text, uuid, uuid, text)', 'set_profile_enabled(uuid, boolean, text, uuid, uuid, text)']) f;
drop function v0279_owner_act(text);
-- before the locks too: a caller who is refused stops no write (revision v0.38)
select v0279_patch('set_maintenance(boolean, text, uuid, uuid, text)', '  -- the two locks before the owner check that lets the call write (T-OWNER01-03)',
  '  perform owner_access_guard(p_actor);   -- 0279
  -- the two locks before the owner check that lets the call write (T-OWNER01-03)');
-- a person ends the attestation of their own device with their own right
select v0279_patch('revoke_attestation(uuid, uuid, uuid, text)', '  update device_attestations set revoked_at = now()',
  '  if v_owner is distinct from p_actor then perform owner_access_guard(p_actor); end if;   -- 0279
  update device_attestations set revoked_at = now()');
-- the two acts that stay
select v0279_patch('admit_user(uuid, text, uuid, uuid, text)', '  perform maintenance_guard();
', '  perform owner_way_back_guard(case when p_user = p_actor then p_actor end, false);   -- 0279: the maintenance guard, and the way back of the owner
');
select v0279_patch('admit_user(uuid, text, uuid, uuid, text)', '  -- a service identity is never admitted: to admission',
  '  if p_user is distinct from p_actor then perform owner_access_guard(p_actor); end if;   -- 0279
  -- a service identity is never admitted: to admission');
select v0279_patch('hand_over_org_admin(uuid, uuid, uuid, text)', 'perform maintenance_guard(true);', 'perform owner_way_back_guard(p_actor, true);   -- 0279: the maintenance guard, and the way back of the owner
');
select v0279_patch('hand_over_org_admin(uuid, uuid, uuid, text)', 'return log_and_return(p_request_id,', 'return god_log_and_return(p_request_id,');   -- its guard ran above
select v0279_patch('move_org_admin(uuid, text, uuid, uuid)', 'perform maintenance_guard(true);', 'perform owner_way_back_guard(case when p_method = ''handover'' then p_actor end, true);   -- 0279: as hand_over_org_admin');

-- ---- 2. The owner recovery on the server ----

alter table installation_decisions drop constraint installation_decisions_method_check;
alter table installation_decisions add constraint installation_decisions_method_check check (method = any (array['first-owner', 'handover', 'owner-recovery-started',
  'owner-recovery-stopped', 'owner-recovery-cancelled', 'owner-recovery-sign-in', 'member-keys-allowed', 'member-keys-withdrawn', 'admission-ended', 'owner-recovery-address-moved']));
-- a decision has an actor, or it is the start or the stop of an owner recovery and names the operator and the reason
alter table installation_decisions drop constraint installation_decisions_who_check;
alter table installation_decisions add constraint installation_decisions_who_check check (
  ((method = any (array['owner-recovery-started', 'owner-recovery-stopped'])) = (actor_id is null)) and ((actor_id is null) = (operator is not null))
  and (((operator is not null) or method = 'admission-ended') = (reason is not null)));

create function stop_owner_recovery(p_operator text, p_reason text, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_op text := btrim(coalesce(p_operator, '')); v_reason text := btrim(coalesce(p_reason, '')); v_email text; v_lapsed boolean; v_id uuid; v_at timestamptz;
begin
  perform maintenance_guard(true);
  lock table installation_settings in exclusive mode;   -- the owner lock, before any state is read: a recovered sign-in waits, or this waits for it
  if v_op = '' or length(v_op) > 200 then return jsonb_build_object('status', 'refused', 'reason', 'core:input_shape', 'cause', 'malformed-operator'); end if;
  if v_reason = '' or length(v_reason) > 1000 then return jsonb_build_object('status', 'refused', 'reason', 'core:input_shape', 'cause', 'malformed-reason'); end if;
  select owner_recovery_email, not exists (select 1 from owner_recovery_pending()) into v_email, v_lapsed from installation_settings where id = 1;
  if v_email is null or v_lapsed then
    return jsonb_build_object('status', 'refused', 'reason', case when v_email is null then 'core:record_missing' else 'core:recovery_lapsed' end);
  end if;
  insert into installation_decisions (method, actor_id, operator, reason, email, request_id)
    values ('owner-recovery-stopped', null, v_op, v_reason, v_email, p_request_id) returning id, decided_at into v_id, v_at;
  update installation_settings set owner_recovery_email = null, owner_recovery_started_at = null, owner_recovery_decision_id = null, updated_at = now() where id = 1;
  return jsonb_build_object('status', 'stopped', 'method', 'owner-recovery-stopped', 'email', v_email, 'decision_id', v_id, 'decided_at', v_at);
end $$;
revoke all on function stop_owner_recovery(text, text, uuid) from public, anon, authenticated, service_role;

-- no act writes, changes or deletes the decision of a stop, as of a start
do $$ declare v text := pg_get_functiondef('installation_decisions_owner_fixed()'::regprocedure); begin
  if (length(v) - length(replace(v, $a$'owner-recovery-started', $a$, ''))) / length($a$'owner-recovery-started', $a$) <> 2 then raise exception '0279: installation_decisions_owner_fixed has another body'; end if;
  execute replace(v, $a$'owner-recovery-started', $a$, $a$'owner-recovery-started', 'owner-recovery-stopped', $a$);
end $$;

drop function cancel_owner_recovery(uuid, uuid, uuid, text);
drop function owner_role_by_god_act();
select v0279_patch('propose_god_act(text, jsonb, text, text, text, jsonb, text, text, uuid, uuid, text)', '''cancel_owner_recovery'', ', '');
-- a handover waits while a recovery waits, also a handover by a GOD act. So a handover ends no recovery and keeps none
select v0279_patch('hand_over_org_admin(uuid, uuid, uuid, text)', '  if p_to = p_actor and not god_set_aside(', '  if exists (select 1 from owner_recovery_pending()) then   -- 0279
    raise exception ''ERR_FORBIDDEN: [god:recovery_cancel_not_owner] The owner recovery waits, and only the command of the operator on the server stops it. While it waits, no GOD act changes it, the owner role is not handed over, and no maintenance window starts.'' using errcode = ''P0001'';
  end if;
  if p_to = p_actor and not god_set_aside(');
select v0279_patch('move_org_admin(uuid, text, uuid, uuid)', '  -- a handover keeps a pending owner recovery when it is a GOD act, or when handover_keeps_owner_recovery() holds (ADR-016
  -- point 2; REQ-DIST-15; revision v0.30, R18). Else it ends the recovery (AC-65). Read before the move, of the outgoing S.
  v_keep := p_method = ''handover'' and (v_act is not null or handover_keeps_owner_recovery());
', '');
select v0279_patch('move_org_admin(uuid, text, uuid, uuid)', 'if not v_keep then', 'if p_method <> ''handover'' or v_act is null then   -- 0279: no recovery waits at a handover, so it clears only a lapsed one; a GOD act changes none');
select v0279_patch('move_org_admin(uuid, text, uuid, uuid)', ' v_keep boolean;', '');
drop function handover_keeps_owner_recovery();

-- a change of the rows of the role gives it to nobody while a recovery waits. The recovery itself ends the current row and adds one
create function org_admins_recovery_waits() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from owner_recovery_pending()) then
    raise exception 'ERR_FORBIDDEN: [god:recovery_cancel_not_owner] The owner recovery waits, and only the command of the operator on the server stops it. While it waits, no GOD act changes it, the owner role is not handed over, and no maintenance window starts.' using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke all on function org_admins_recovery_waits() from public, anon, authenticated, service_role;
create trigger org_admins_recovery_waits before update of user_id, effective_to on org_admins for each row
  when (new.effective_to is null and (old.effective_to is not null or old.user_id is distinct from new.user_id)) execute function org_admins_recovery_waits();
-- the start is the operator's command too, as the stop
revoke execute on function start_owner_recovery(text, text, text, uuid) from service_role;

-- ---- 3 to 5. Who accepts a delivery ----

-- The person who answered for an identity at a time: the changes are kept as written (service_identity_answerable_changes)
create function identity_answerable_at(p_identity uuid, p_at timestamptz) returns uuid
language sql stable security definer set search_path = public as $$
  select coalesce((select c.from_user from service_identity_answerable_changes c where c.identity = p_identity and c.changed_at > p_at order by c.changed_at limit 1),
                  (select i.answerable_user_id from service_identities i where i.user_id = p_identity))
$$;
revoke all on function identity_answerable_at(uuid, timestamptz) from public, anon, authenticated, service_role;

-- set_answerable_person writes the change itself. A direct change by a GOD act writes it here
create function service_identities_answerable_kept() returns trigger
language plpgsql security definer set search_path = public as $$
declare a god_acts;
begin
  select * into a from god_acts where id = try_uuid(nullif(current_setting('cyberos.god_act', true), ''));
  if a.args ? 'p_fields' then
    insert into service_identity_answerable_changes (identity, from_user, to_user, changed_by) values (new.user_id, old.answerable_user_id, new.answerable_user_id, a.holder);
  end if;
  return null;
end $$;
revoke all on function service_identities_answerable_kept() from public, anon, authenticated, service_role;
create trigger service_identities_answerable_kept after update of answerable_user_id on service_identities for each row
  when (old.answerable_user_id is distinct from new.answerable_user_id) execute function service_identities_answerable_kept();

-- The work of identities in one version of a delivery: its submission, its declarations, and each run that it names or counts. `p_run`: the run that an acceptance cites
create function delivery_identity_work(p_submission uuid, p_run uuid default null) returns table(account uuid, at timestamptz, what text)
language sql stable security definer set search_path = public as $$
  select w.* from submissions s cross join lateral (
      select s.submitter_id as account, s.created_at as at, 'submitted' as what
      union all select d.human_id, s.created_at, 'contribution:' || d.id from submission_declarations d where d.submission_id = s.id
      union all select r.created_by, r.created_at, 'run:' || r.id from run_manifests r where r.id = any(counted_scope_runs(s.id, p_run))) w
   where s.id = p_submission and is_identity(w.account)
$$;
revoke all on function delivery_identity_work(uuid, uuid) from public, anon, authenticated, service_role;
-- If the person answered for an identity when it did a part of this version
create function delivery_answered_for(p_submission uuid, p_person uuid, p_run uuid default null) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from delivery_identity_work(p_submission, p_run) w where identity_answerable_at(w.account, w.at) = p_person)
$$;
revoke all on function delivery_answered_for(uuid, uuid, uuid) from public, anon, authenticated, service_role;

-- If an assessment of this exact version that counts now is of the account, in a project of two or more counted people. The newest one for a criterion counts, as at Gate 2
create function delivery_assessed_by(p_submission uuid, p_account uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from (select distinct on (t.criterion_id) t.assessor_id from assessments t where t.submission_id = p_submission order by t.criterion_id, t.version desc) a
                  where a.assessor_id = p_account)
     and coalesce(jsonb_array_length((select team_case(s.package_id) from submissions s where s.id = p_submission)->'counted') >= 2, false)
$$;
revoke all on function delivery_assessed_by(uuid, uuid) from public, anon, authenticated, service_role;

-- If the identity did a part of this version, or recorded an assessment of it, the newest one or an earlier one: it does not accept it, in a project of any size
create function identity_own_delivery(p_account uuid, p_submission uuid, p_run uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select is_identity(p_account) and (exists (select 1 from assessments a where a.submission_id = p_submission and a.assessor_id = p_account)
    or exists (select 1 from delivery_identity_work(p_submission, p_run) w where w.account = p_account))
$$;
revoke all on function identity_own_delivery(uuid, uuid, uuid) from public, anon, authenticated, service_role;
create function identity_own_delivery_guard(p_own boolean) returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if p_own then
    raise exception 'ERR_FORBIDDEN: [agent:own_delivery] This is refused because an agent or service identity does not accept a delivery in which it did a part or whose evidence it assessed. Its act does not take such a part or assessment away from any account. It does not change the maker of a run that an identity made. Another account accepts the delivery.' using errcode = 'P0001';
  end if;
end $$;
revoke all on function identity_own_delivery_guard(boolean) from public, anon, authenticated, service_role;

select v0279_patch('gate2_accept(uuid, text, uuid, uuid, uuid, jsonb, text, text)', $a$  if not is_current_approver(s.project_id, p_actor) then if not god_set_aside('sdd:not_approver'$a$,
$b$  -- 0279: the account that accepts, also when it accepts for S
  perform identity_own_delivery_guard(identity_own_delivery(coalesce(v_holder, p_actor), p_submission, try_uuid(p_generated_scope->>'run_manifest_id')));
  if not is_current_approver(s.project_id, p_actor) then if not god_set_aside('sdd:not_approver'$b$);
-- This check comes after the blockers. So the approver reads first which criterion the evidence reviewer assesses again. A cited override of C-12 does not
-- set this aside. Only a GOD act of a person sets aside the assessment that counts, for the acceptance of a delivery. An agent or service identity can name
-- the code for an acceptance, or for a change that gives a verdict. Such an act is refused when it is proposed. The acceptance itself refuses it again.
create function separation_by_person_only(p_holder uuid, p_operation text, p_kind text, p_id text, p_args jsonb) returns void
language plpgsql stable security definer set search_path = public as $$
begin
  perform identity_own_delivery_guard(god_act_own_delivery(p_holder, p_operation, p_kind, p_id, p_args));   -- that refusal comes first, as at the acceptance
  if coalesce(is_identity(p_holder), false) and (p_operation = 'gate2_accept' or (p_kind = 'decisions' and god_gives_verdict(p_operation, p_kind, p_id, p_args))) then
    raise exception 'ERR_FORBIDDEN: [sdd:separation_of_duties] This is refused because one person does not hold two roles that check each other on one subject: approver, evidence reviewer, contributor, submitter or run creator. Ask another member to do it. Detail: only a GOD act of a person sets this aside for the acceptance of a delivery' using errcode = 'P0001';
  end if;
end $$;
revoke all on function separation_by_person_only(uuid, text, text, text, jsonb) from public, anon, authenticated, service_role;
-- Both people: S, for whom the acceptance is recorded, and the holder who records it
select v0279_patch('gate2_accept(uuid, text, uuid, uuid, uuid, jsonb, text, text)', '  insert into decisions select g.* from gate_verdict_row(2,', $b$  if delivery_assessed_by(p_submission, p_actor) or (v_holder is not null and delivery_assessed_by(p_submission, v_holder)) then
    if is_identity(coalesce(v_holder, p_actor)) or not god_set_aside('sdd:separation_of_duties', 'submissions', p_submission) then raise exception 'ERR_FORBIDDEN: [sdd:separation_of_duties] This is refused because one person does not hold two roles that check each other on one subject: approver, evidence reviewer, contributor, submitter or run creator. Ask another member to do it. Detail: the person who accepts a delivery did not record an assessment of it that counts now, in a project of two or more people' using errcode = 'P0001'; end if;
  end if;
  insert into decisions select g.* from gate_verdict_row(2,$b$);
-- a direct change of a decision names the same code, for the holder and for S
select v0279_patch('gate2_rule_codes(uuid, uuid, jsonb, text)', $a$  v_out := array['channel:approval_needs_session'] || gate_right_codes(x.project_id, p_holder)$a$,
$b$  v_out := array['channel:approval_needs_session']
    || case when delivery_assessed_by(x.id, p_holder) or delivery_assessed_by(x.id, v_actor) then array['sdd:separation_of_duties'] else '{}'::text[] end
    || gate_right_codes(x.project_id, p_holder)$b$);

-- the part of the approver, and of a holder who accepts: their own part, or the work of an identity for which they answered (C-11)
-- `p_run`: the run that the acceptance cites, so that C-11 and agent:own_delivery read the same runs
drop function approver_contributed_to(uuid);
create function approver_contributed_to(p_submission uuid, p_run uuid default null) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from submissions s join approver_assignments a on a.project_id = s.project_id and a.effective_to is null
                 where s.id = p_submission
                   and (exists (select 1 from submission_declarations d where d.submission_id = s.id and d.human_id = a.user_id) or delivery_answered_for(s.id, a.user_id, p_run)));
$$;
revoke all on function approver_contributed_to(uuid, uuid) from public, anon, authenticated;
grant execute on function approver_contributed_to(uuid, uuid) to service_role;
-- the same function with the cited run as its last argument
create function v0279_with_run(p_fn text, p_last text, p_old text, p_new text) returns void
language plpgsql set search_path = public as $$
declare v_def text := pg_get_functiondef(p_fn::regprocedure);
begin
  if (length(v_def) - length(replace(v_def, p_old, ''))) / length(p_old) <> 1 or position(p_last || ')' in v_def) = 0 then raise exception '0279: % has another body', p_fn; end if;
  execute 'drop function ' || p_fn;
  execute replace(regexp_replace(v_def, p_last || '\)', p_last || ', p_run uuid default null)'), p_old, p_new);
  execute 'revoke all on function ' || regexp_replace(p_fn, '\)$', ', uuid)') || ' from public, anon, authenticated, service_role';
end $$;
select v0279_with_run('review_condition_met(text, uuid, uuid, text)', 'p_case text', 'approver_contributed_to(p_subject)', 'approver_contributed_to(p_subject, p_run)');
grant execute on function review_condition_met(text, uuid, uuid, text, uuid) to service_role;
select v0279_with_run('gate_review_codes(text, uuid, uuid, jsonb)', 'p_case jsonb', $a$p_approver, p_case->>'case')$a$, $b$p_approver, p_case->>'case', p_run)$b$);
select v0279_with_run('holder_review_condition_met(text, uuid, uuid)', 'p_holder uuid', $a$            or exists (select 1 from submissions where id = p_subject and submitter_id = p_holder)$a$,
$b$            or exists (select 1 from submissions where id = p_subject and submitter_id = p_holder)
            or delivery_answered_for(p_subject, p_holder, p_run)   -- 0279$b$);
drop function v0279_with_run(text, text, text, text);
select v0279_patch('gate2_accept(uuid, text, uuid, uuid, uuid, jsonb, text, text)', $a$p_actor, v_case->>'case')$a$, $b$p_actor, v_case->>'case', try_uuid(p_generated_scope->>'run_manifest_id'))$b$);
select v0279_patch('gate2_accept(uuid, text, uuid, uuid, uuid, jsonb, text, text)', 'p_actor) then p_actor end)) then', $b$p_actor) then p_actor end), try_uuid(p_generated_scope->>'run_manifest_id')) then$b$);
select v0279_patch('gate2_rule_codes(uuid, uuid, jsonb, text)', 'team_case(x.package_id));', 'team_case(x.package_id), v_run);');
select v0279_patch('gate2_rule_codes(uuid, uuid, jsonb, text)', 'then p_holder end) then', 'then p_holder end, v_run) then');
select v0279_patch('gate_verdict_row(integer, uuid, uuid, uuid, uuid, text, text, jsonb, uuid)', 'approver_contributed_to(p_subject)', $b$approver_contributed_to(p_subject, try_uuid(p_scope->>'run_manifest_id'))$b$);
select v0279_patch('delivery_part_reviewed(uuid, uuid)', $a$d.submission_id = p_submission and d.human_id = p_person)$a$,
$b$d.submission_id = p_submission and d.human_id = p_person) and not delivery_answered_for(p_submission, p_person)$b$);

-- The fields that say who made a run and when, which a direct change gives another value, for a run that an identity made. A value that is not of its type: the change itself fails
create function god_run_maker_change(p_operation text, p_kind text, p_id text, p_args jsonb) returns text[]
language plpgsql stable security definer set search_path = public as $$
declare o run_manifests; n run_manifests;
begin
  if p_operation is distinct from 'god_change' or p_kind is distinct from 'run_manifests' then return '{}'; end if;
  o := jsonb_populate_record(null::run_manifests, god_subject_row(p_kind, p_id));
  if not coalesce(is_identity(o.created_by), false) then return '{}'; end if;
  n := jsonb_populate_record(o, p_args->'p_fields');
  return array_remove(array[case when n.created_by is distinct from o.created_by then 'created_by' end, case when n.created_at is distinct from o.created_at then 'created_at' end], null);
exception when data_exception then return '{}';
end $$;
revoke all on function god_run_maker_change(text, text, text, jsonb) from public, anon, authenticated, service_role;

-- An identity that proposes such an acceptance, or a direct change that gives it, is refused at once. An act that waits goes stale when the account got a part.
-- The same holds for a change of the maker of a run that an identity made, also when no version names the run: a later version can name or cite it
create function god_act_own_delivery(p_holder uuid, p_operation text, p_kind text, p_id text, p_args jsonb) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare v decisions; v_run uuid;
begin
  if p_operation = 'gate2_accept' then v.submission_id := try_uuid(p_id); v_run := try_uuid(p_args->'p_generated_scope'->>'run_manifest_id');
  elsif p_kind = 'decisions' and god_gives_verdict(p_operation, p_kind, p_id, p_args) then
    v := god_new_verdict(god_subject_row(p_kind, p_id), p_args->'p_fields'); v_run := try_uuid(v.generated_scope->>'run_manifest_id');
  end if;
  return coalesce(identity_own_delivery(p_holder, v.submission_id, v_run), false)
    or coalesce(is_identity(p_holder), false) and 'created_by' = any(god_run_maker_change(p_operation, p_kind, p_id, p_args));
end $$;
revoke all on function god_act_own_delivery(uuid, text, text, text, jsonb) from public, anon, authenticated, service_role;
select v0279_patch('god_act_runner_guard(uuid, text, text, text, jsonb)', '  if god_act_frees_runner(', '  perform identity_own_delivery_guard(god_act_own_delivery(p_holder, p_operation, p_kind, p_id, p_args));   -- 0279
  if god_act_frees_runner(');
select v0279_patch('god_act_stale_reason(god_acts, uuid)', '     or god_change_one_step(a.operation', '     or god_act_own_delivery(a.holder, a.operation, a.subject_kind, a.subject_id, a.args)   -- 0279
     or god_change_one_step(a.operation');

-- An act that changes the maker or the time of such a run names C-11: they say whose work the run is. The other codes of the change stay
select v0279_patch('god_act_unnamed_codes(text, text, text, jsonb, uuid, text[])', '  -- the gate asks a run for each changed file, and', $b$  if not 'C-11' = any(p_codes) and cardinality(god_run_maker_change(p_operation, p_kind, p_id, p_args)) > 0 then   -- 0279
    return array['C-11'] || god_act_unnamed_codes(p_operation, p_kind, p_id, p_args, p_holder, p_codes || 'C-11'::text);
  end if;
  -- the gate asks a run for each changed file, and$b$);

-- A GOD act that takes one of these conditions away names its code, as for each condition of Gate 2 (0277). `own`: the person of the pair is an identity.
-- An act of a person names agent:own_delivery. An act of an identity cannot name it, so it takes no part and no assessment of any identity off a delivery
select v0279_patch('god_gate2_codes(jsonb, boolean)', 'b.approver, x.package_id, x.project_id, x.submitter_id, x.content_sha256 as sha from jsonb_to_recordset(p_pairs) as b(delivery uuid, person uuid, approver boolean)',
  'b.approver, is_identity(b.person) as own, x.package_id, x.project_id, x.submitter_id, x.content_sha256 as sha from jsonb_to_recordset(p_pairs) as b(delivery uuid, person uuid, approver boolean)');
select v0279_patch('god_gate2_codes(jsonb, boolean)', $a$              union all select 'C-11#holder:submitted' where p.submitter_id = p.person$a$,
$b$              union all select 'C-11#holder:submitted' where p.submitter_id = p.person
              union all select 'C-11#holder:answers:' || w.what from delivery_identity_work(p.delivery) w where identity_answerable_at(w.account, w.at) = p.person   -- 0279$b$);
select v0279_patch('god_gate2_codes(jsonb, boolean)', $a$and q.subject->>'submission' = p.delivery::text and q.raised_by = p.person) end$a$,
$b$and q.subject->>'submission' = p.delivery::text and q.raised_by = p.person) end
         || case when p.own or (jsonb_array_length(k.c->'counted') >= 2 and not is_identity(p.person)) then array(   -- 0279
              select case when p.own then 'agent:own_delivery#assessor:' || a.id else 'sdd:separation_of_duties#assessor:' || a.criterion_id end from assessments a where a.submission_id = p.delivery and a.assessor_id = p.person
                 and (p.own or not exists (select 1 from assessments n where n.submission_id = a.submission_id and n.criterion_id = a.criterion_id and n.version > a.version))
              union all select 'agent:own_delivery#part:' || w.what from delivery_identity_work(p.delivery) w where p.own and w.account = p.person) else '{}'::text[] end$b$);
-- An act of an identity that records an assessment is compared as a change is. A newer assessment can take away the assessment of a person that counts.
-- Only the codes of that assessment are compared: the act sets no other rule aside, and its record does not say so. An act of a person that records an
-- assessment is not compared. A new assessment by another person ends the old one.
do $d$ declare v_def text := pg_get_functiondef('god_gate2_conditions(god_acts)'::regprocedure);
  v_first text := $a$  if not coalesce(a.operation = any(array['god_change', 'god_delete']), false) or a.subject_kind = 'job_route' then return; end if;$a$;
  v_last text := $a$x->>'kind' = 'submissions' and x->>'key' = u::text));
  end if;$a$;
  v_select text := '    select g.* from god_gate2_codes((';
  v_where text := '     where cardinality(g.codes) > 0;';
  v_codes text := $a$case when a.operation = 'record_assessment' then array(select c from unnest(g.codes) c where c like 'sdd:separation_of_duties#assessor:%') else g.codes end$a$;
begin
  if (length(v_def) - length(replace(v_def, v_first, ''))) / length(v_first) <> 1 or (length(v_def) - length(replace(v_def, v_last, ''))) / length(v_last) <> 1
     or (length(v_def) - length(replace(v_def, v_select, ''))) / length(v_select) <> 1 or (length(v_def) - length(replace(v_def, v_where, ''))) / length(v_where) <> 1 then
    raise exception '0279: god_gate2_conditions has another body';
  end if;
  execute replace(replace(replace(replace(v_def, v_first, $b$  if a.operation = 'record_assessment' and coalesce(is_identity(a.holder), false) then   -- 0279
    v_ids := array[try_uuid(a.subject_id)];
  else
$b$ || v_first), v_last, v_last || $b$
  end if;   -- 0279$b$),
    v_select, '    select g.delivery, g.person, g.approver, ' || v_codes || ' from god_gate2_codes((   -- 0279'),
    v_where, '     where cardinality(' || v_codes || ') > 0;');
end $d$;
-- Each act that records an assessment takes the lock of that assessment before the compare, as record_assessment takes it. So a person's assessment that
-- is recorded at the same time is in the compare, or comes after the act.
select v0279_patch('god_act_delivery_lock(text, text, text, jsonb)', '  if not coalesce(p_operation = any(array[''god_change'', ''god_delete'']) and god_kind_named(p_kind), false) then return; end if;',
$b$  if p_operation = 'record_assessment' then   -- 0279
    perform pg_advisory_xact_lock(hashtextextended('assessment:' || try_uuid(p_id) || ':' || coalesce(p_args->>'p_criterion', ''), 0)); return;
  end if;
  if not coalesce(p_operation = any(array['god_change', 'god_delete']) and god_kind_named(p_kind), false) then return; end if;$b$);
select v0279_patch('god_gate2_conditions(god_acts)', $a$d.submission_id = s.id and d.human_id = w.p)$a$, $b$d.submission_id = s.id and d.human_id = w.p) or delivery_answered_for(s.id, w.p)$b$);
select v0279_patch('god_gate2_conditions(god_acts)', $a$          union select s.submitter_id union$a$,
$b$          union select t.assessor_id from assessments t where t.submission_id = s.id union select v.p from delivery_identity_work(s.id) y cross join lateral (values (y.account), (identity_answerable_at(y.account, y.at))) v(p)   -- 0279
          union select s.submitter_id union$b$);
-- the deliveries that a change of an identity, or of the record of who answered for it, can reach
select v0279_patch('god_gate2_scope(text, jsonb)', 'declare v_id uuid; v_run uuid;', 'declare v_id uuid; v_identity uuid; v_run uuid;');
select v0279_patch('god_gate2_scope(text, jsonb)', $a$  v_id := case p_kind
    when 'finding_resolutions'$a$, $b$  v_identity := try_uuid(p_row->>(case p_kind when 'users' then 'id' when 'service_identities' then 'user_id' when 'service_identity_answerable_changes' then 'identity' end));   -- 0279
  if v_identity is not null then
    return query select s.id from submissions s where s.submitter_id = v_identity or exists (select 1 from submission_declarations d where d.submission_id = s.id and d.human_id = v_identity)
      or exists (select 1 from run_manifests r where r.project_id = s.project_id and r.created_by = v_identity)
      or exists (select 1 from assessments t where t.submission_id = s.id and t.assessor_id = v_identity);
  end if;
  v_id := case p_kind
    when 'finding_resolutions'$b$);
select v0279_patch('god_run_guarded(god_acts, jsonb)', '    if cardinality(v_lost) > 0 then', '    perform identity_own_delivery_guard(''agent:own_delivery'' = any(v_lost) and is_identity(a.holder));   -- 0279
    if ''sdd:separation_of_duties'' = any(v_lost) and coalesce(is_identity(a.holder), false) then   -- 0279
      raise exception ''ERR_FORBIDDEN: [sdd:separation_of_duties] This is refused because one person does not hold two roles that check each other on one subject: approver, evidence reviewer, contributor, submitter or run creator. Ask another member to do it. Detail: only a GOD act of a person takes away an assessment that counts'' using errcode = ''P0001'';
    end if;
    if cardinality(v_lost) > 0 then');
-- An identity that takes away an assessment of a person that counts is refused, also when the act names the code. The other codes that the act names stay set aside
select v0279_patch('god_run_guarded(god_acts, jsonb)', $a$cross join lateral (select array(select c from unnest(b.codes) c where split_part(c, '#', 1) <> all(a.rule_codes)) as codes)$a$,
  $b$cross join lateral (select array(select c from unnest(b.codes) c where split_part(c, '#', 1) <> all(a.rule_codes)
                                             or (c like 'sdd:separation_of_duties#assessor:%' and coalesce(is_identity(a.holder), false))) as codes)$b$);
-- the try at the proposal passes this refusal on, so nobody is asked to approve an act that cannot pass
select v0279_patch('god_act_try(uuid)', $a$      if position('sets aside rules that the act does not name' in sqlerrm) > 0 then raise; end if;$a$, $b$      if position('sets aside rules that the act does not name' in sqlerrm) > 0 or position('[agent:own_delivery]' in sqlerrm) > 0
        or position('only a GOD act of a person takes away an assessment that counts' in sqlerrm) > 0 then raise; end if;   -- 0279$b$);
select v0279_patch('propose_god_act(text, jsonb, text, text, text, jsonb, text, text, uuid, uuid, text)', '    -- the caller''s value after a fixed phrase', '    perform identity_own_delivery_guard(c = ''agent:own_delivery'' and is_identity(p_actor));   -- 0279: only an act of a person names it
    if c = ''sdd:separation_of_duties'' then perform separation_by_person_only(p_actor, p_operation, p_subject_kind, p_subject_id, p_args); end if;   -- 0279
    -- the caller''s value after a fixed phrase');
select v0279_patch('god_rule_texts()', $a$     -- review of a1022cc16, H1$a$, $b$     ('agent:own_delivery', 'This is refused because an agent or service identity does not accept a delivery in which it did a part or whose evidence it assessed. Its act does not take such a part or assessment away from any account. It does not change the maker of a run that an identity made. Another account accepts the delivery.', 'What the act lets through stays recorded; this act does not undo it.'),   -- 0279
     -- review of a1022cc16, H1$b$);

-- the page says why the reader does not accept, and shows no control that is refused
select v0279_patch('delivery_view(uuid, uuid, text)', '        ''approver_contributed'', approver_contributed_to(s.id),', '        ''approver_contributed'', approver_contributed_to(s.id),
        ''assessed_by_reader'', delivery_assessed_by(s.id, p_actor) or (v_owner is not null and delivery_assessed_by(s.id, v_owner)),   -- 0279: the reader, or S for whom it accepts
        ''assessed_by_owner'', v_owner is not null and delivery_assessed_by(s.id, v_owner),   -- 0279');

-- no act sets this aside
select v0279_patch('god_never_set_aside()', $a$    ('agent:runner_owner_act'),$a$, $b$    ('agent:runner_owner_act'),
    ('god:owner_access_ended'),   -- 0279$b$);

-- ---- 6. The reads of the owner whose access ended ----
-- A read is not an act: the current owner reads what the owner place reads, also with no admission or when retired (REQ-DIST-14, AC-LAD-20). A read that the
-- person has as a member or as an approver still needs the admission. A former owner reads nothing of the owner place. Each act stays behind its own check.
select v0279_patch(f || ')', '  if p_actor is null or not is_admitted(p_actor) or not is_org_admin(p_actor) then',
  '  if p_actor is null or not is_org_admin(p_actor) then   -- 0279: a read of the owner place')
  from unnest(array['separation_view(uuid', 'update_check_view(uuid', 'entitlement_view(jsonb, uuid']) f;
select v0279_patch('entitlement_notice(uuid)', 'p_actor is not null and is_admitted(p_actor) and is_org_admin(p_actor)', 'p_actor is not null and is_org_admin(p_actor)');   -- 0279
select v0279_patch('note_reader(improvement_notes, uuid)', 'then is_admitted(p_actor) and is_org_admin(p_actor)', 'then is_org_admin(p_actor)   -- 0279: a note outside a project is a read of the owner place
');
select v0279_patch('notes_view(uuid, uuid, uuid, text)', $a$'reads_outside', coalesce(is_admitted(p_actor) and is_org_admin(p_actor), false),$a$,
  $b$'reads_outside', coalesce(is_org_admin(p_actor), false),   -- 0279$b$);
select v0279_patch('work_item_reader(work_items, uuid)', '((is_admitted(p_actor) and (is_org_admin(p_actor) or is_current_approver(w.project_id, p_actor)))',
  '(is_org_admin(p_actor) or (is_admitted(p_actor) and is_current_approver(w.project_id, p_actor))   -- 0279: the owner place reads; the approver needs the admission
');
select v0279_patch('runner_reader(runners, uuid)', 'runner_manager(r, p_actor) or', 'runner_manager(r, p_actor) or is_org_admin(p_actor) or');   -- 0279: runner_manager stays the check of the acts
select v0279_patch('runners_view(uuid)', $a$'agent_accounts', case when coalesce(is_org_admin(p_actor) and is_admitted(p_actor), false) then$a$,
  $b$'agent_accounts', case when coalesce(is_org_admin(p_actor), false) then   -- 0279: a read of the owner place; can_set_runners stays an act$b$);
select v0279_patch('runners_view(uuid)', $a$'profiles', case when coalesce(is_org_admin(p_actor) and is_admitted(p_actor), false) then$a$,
  $b$'profiles', case when coalesce(is_org_admin(p_actor), false) then   -- 0279$b$);
select v0279_patch('runners_view(uuid)', 'where coalesce(is_admitted(p_actor) and (is_org_admin(p_actor) or is_current_approver(pr.id, p_actor)), false)),',
  'where coalesce(is_org_admin(p_actor) or (is_admitted(p_actor) and is_current_approver(pr.id, p_actor)), false)),   -- 0279');

-- The requests that wait for the owner place. request_rule_person() is who_grants() without the admission: it names the person that the rule names. Only the
-- three reads use it, and only for the current owner. who_grants() stays the check of each act, so the owner whose access ended grants nothing
do $d$ declare v_def text := pg_get_functiondef('who_grants(uuid)'::regprocedure); v_old text := '  if v is null or not is_admitted(v) or not exists';
begin
  if (length(v_def) - length(replace(v_def, v_old, ''))) / length(v_old) <> 1 then raise exception '0279: who_grants has another body'; end if;
  execute replace(replace(v_def, 'public.who_grants(p_request uuid)', 'public.request_rule_person(p_request uuid)'), v_old, '  if v is null or not exists');
end $d$;
revoke all on function request_rule_person(uuid) from public, anon, authenticated, service_role;
create function owner_reads_request(p_request uuid, p_actor uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select p_actor is not null and coalesce(is_org_admin(p_actor), false) and request_rule_person(p_request) is not distinct from p_actor
$$;
revoke all on function owner_reads_request(uuid, uuid) from public, anon, authenticated, service_role;
select v0279_patch('request_view(uuid, uuid, text)', 'request_person_current(r, p_actor)) or who_grants(r.id) = p_actor',
  'request_person_current(r, p_actor)) or who_grants(r.id) = p_actor or owner_reads_request(r.id, p_actor)');   -- 0279
select v0279_patch('requests_view(uuid, text)', '(r.raised_by <> p_actor and (who_grants(r.id) = p_actor or (me.god',
  '(r.raised_by <> p_actor and (who_grants(r.id) = p_actor or owner_reads_request(r.id, p_actor) or (me.god');   -- 0279
select v0279_patch('requests_view(uuid, text)', 'request_person_current(c, p_actor)) or who_grants(c.id) = p_actor',
  'request_person_current(c, p_actor)) or who_grants(c.id) = p_actor or owner_reads_request(c.id, p_actor)');   -- 0279
select v0279_patch('requests_waiting(uuid)', 'and (who_grants(r.id) = p_actor or request_holder_may_grant',
  'and (who_grants(r.id) = p_actor or owner_reads_request(r.id, p_actor) or request_holder_may_grant');   -- 0279

-- A wider read never opens a write: each act that reads one of these readers refuses the owner whose access ended first, after the first replay
select v0279_patch(f || ')', format('  v_resp := replay(p_request_id, %L, p_actor); if v_resp is not null then return v_resp; end if;%s', split_part(f, '(', 1), e),
  format(E'  v_resp := replay(p_request_id, %L, p_actor); if v_resp is not null then return v_resp; end if;%s\n  perform owner_access_guard(p_actor);   -- 0279', split_part(f, '(', 1), e))
  from (values ('stop_work_item(uuid, uuid, uuid', ''), ('clear_runner_stop(uuid, uuid, uuid, text', ''), ('set_runner_stop(uuid, uuid, uuid', ''),
               ('send_notes(uuid[], text[], uuid, uuid, text', '   -- the wait may have let the first copy end'),
               ('edit_note(uuid, text, text, text, text, text, text, text, uuid, uuid', '   -- the wait may have let the first copy end')) x(f, e);

drop function v0279_patch(text, text, text);
