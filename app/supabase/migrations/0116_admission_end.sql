-- CyberOS SDD — schema v0, part 116: S ends a person's admission, and removes one member's key (T-KEYS01-06; spec v0.14 §19 REQ-KEY-09,
-- REQ-KEY-10; AC-KEY-03 admission part, AC-03, AC-74; ADR-010 point 7; plan §17 and §6 rows KEY-03, 03 and 74; DEC-300, DEC-306).
--
-- installation_decisions  one more method, admission-ended, naming the person (subject_user, their email in email) and S's reason;
--                         the who-check now lets an actor's row carry a reason for this method only. Immutable as before.
-- end_admission           S ends one person's admission in one transaction: refused, writing nothing, while the person is the
--                         organization owner (owner), a current approver (approver) or evidence reviewer (evidence-reviewer) of a
--                         project, or the only current GOD holder (only-god-holder); else records the decision with actor, person,
--                         time and reason; takes them out of the admitted state (admitted_at and admitted_by cleared: the waiting
--                         statement at their next sign-in, listed again as waiting, admitted again only by S's ordinary admit act);
--                         ends their current memberships; revokes a GOD holding of theirs as S's revocation; revokes their paired
--                         devices; ends their queued and handed-out requests refused requester_not_member, releasing reservations;
--                         deletes their key slots, each removal recorded with the cause admission_ended. Attribution is untouched.
-- provider_keys_admin_view  as 0115, and per profile the member slots that hold a key (saved or invalid), with the member and the
--                         time saved, never a key: S's list to remove one member's key (remove_provider_key, cause removed_by_s).

alter table installation_decisions add column if not exists subject_user uuid references users(id);
alter table installation_decisions drop constraint installation_decisions_method_check;
alter table installation_decisions add constraint installation_decisions_method_check check (method = any (array['first-owner', 'handover',
  'owner-recovery-started', 'owner-recovery-cancelled', 'owner-recovery-sign-in', 'member-keys-allowed', 'member-keys-withdrawn', 'admission-ended']));
alter table installation_decisions drop constraint installation_decisions_who_check;
alter table installation_decisions add constraint installation_decisions_who_check check (
  ((method = 'owner-recovery-started') = (actor_id is null)) and ((actor_id is null) = (operator is not null))
  and ((operator is not null or method = 'admission-ended') = (reason is not null)));
alter table installation_decisions add constraint installation_decisions_subject_check check ((method = 'admission-ended') = (subject_user is not null));

create or replace function end_admission(p_user uuid, p_reason text, p_actor uuid, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; v_email text; v_admitted timestamptz; v_refusal text; v_decision uuid;
        v_members integer; v_god integer; v_devices integer; v_jobs integer; v_keys integer;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'end_admission', p_actor); if v_resp is not null then return v_resp; end if;
  if p_actor is null or not is_org_admin(p_actor) then return jsonb_build_object('status', 'refused', 'reason', 'not-owner'); end if;
  if p_reason is null or btrim(p_reason) = '' or length(p_reason) > 1000 then
    raise exception 'ERR_UNPROCESSABLE: give the reason for ending this admission (1 to 1000 characters)' using errcode = 'P0001';
  end if;
  perform 1 from org_admins where effective_to is null for update;   -- serializes with the owner moves (0110)
  select email, admitted_at into v_email, v_admitted from users where id = p_user for update;
  if not found then raise exception 'ERR_NOT_FOUND: no such person' using errcode = 'P0001'; end if;
  v_refusal := case
    when v_admitted is null then 'not-admitted'
    when is_org_admin(p_user) then 'owner'
    when exists (select 1 from approver_assignments a where a.user_id = p_user and a.effective_to is null and is_current_member(a.project_id, p_user)) then 'approver'
    when exists (select 1 from evidence_reviewer_designations e where e.user_id = p_user and e.effective_to is null) then 'evidence-reviewer'
    when is_current_god(p_user) and not exists (select 1 from god_holders g where g.effective_to is null and g.user_id <> p_user) then 'only-god-holder'
  end;
  if v_refusal is not null then return jsonb_build_object('status', 'refused', 'reason', v_refusal); end if;

  insert into installation_decisions (method, actor_id, email, request_id, reason, subject_user)
    values ('admission-ended', p_actor, v_email, p_request_id, btrim(p_reason), p_user) returning id into v_decision;
  update users set admitted_at = null, admitted_by = null where id = p_user;
  update memberships set effective_to = now() where user_id = p_user and effective_to is null;
  get diagnostics v_members = row_count;
  update god_holders set effective_to = now(), revoked_by = p_actor where user_id = p_user and effective_to is null;
  get diagnostics v_god = row_count;
  update devices set revoked_at = now() where user_id = p_user and revoked_at is null;
  get diagnostics v_devices = row_count;
  update inference_jobs set status = 'refused', refusal_reason = 'requester_not_member', expires_at = null, lease_until = null, claim_id = null, completed_at = now()
   where created_by = p_user and status in ('queued', 'claimed');
  get diagnostics v_jobs = row_count;
  update allowance_reservations r set status = 'released', amount_usd = 0
    from inference_jobs j where r.job_id = j.id and j.created_by = p_user and j.status = 'refused' and r.status = 'reserved';
  v_keys := drop_provider_keys(array(select id from provider_keys where owner_kind = 'member' and owner_user = p_user order by id for update),
                               'admission_ended', p_actor, p_request_id);
  v_resp := jsonb_build_object('status', 'ended', 'user_id', p_user, 'decision_id', v_decision, 'memberships_ended', v_members, 'god_revoked', v_god > 0,
                               'devices_revoked', v_devices, 'requests_ended', v_jobs, 'keys_removed', v_keys);
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'end_admission', p_actor, v_resp);
  return v_resp;
end $$;
revoke execute on function end_admission(uuid, text, uuid, uuid) from public, anon, authenticated;
grant execute on function end_admission(uuid, text, uuid, uuid) to service_role;

create or replace function provider_keys_admin_view(p_actor uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_org_admin(p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;
  return jsonb_build_object(
    'statement', member_keys_statement(), 'statement_sha256', encode(sha256(convert_to(member_keys_statement(), 'UTF8')), 'hex'),
    'profiles', coalesce((select jsonb_agg(jsonb_build_object('profile_id', p.id, 'name', p.name, 'provider', profile_key_provider(p.id), 'enabled', p.enabled,
        'organization_key', provider_key_slot(p.id, 'organization', null),
        'member_keys', jsonb_build_object('allowed', member_keys_allowed(p.id),
          'last', (select jsonb_build_object('method', d.method, 'at', d.decided_at, 'by', d.email) from installation_decisions d
                    where d.profile_id = p.id order by d.decided_at desc, d.id desc limit 1)),
        'member_slots', coalesce((select jsonb_agg(jsonb_build_object('user_id', k.owner_user, 'email', u.email, 'state', k.state, 'saved_at', k.saved_at) order by u.email)
          from provider_keys k join users u on u.id = k.owner_user where k.profile_id = p.id and k.owner_kind = 'member'), '[]'::jsonb))
      order by p.name) from profiles p where profile_key_provider(p.id) is not null), '[]'::jsonb));
end $$;
revoke execute on function provider_keys_admin_view(uuid) from public, anon, authenticated;
grant execute on function provider_keys_admin_view(uuid) to service_role;
