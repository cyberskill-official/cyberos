-- CyberOS SDD — schema v0, part 96: a profile is not re-enabled by a plain SQL update (pr378-review-lows; spec section 18
-- REQ-DIST-08, REQ-AI-01; baseline v0.3 D-022). Review of PR #378: the service role could still set profiles.enabled to true by SQL,
-- skipping the D-022 confirmation record, and the admin page could then credit an older confirmation to that enable.
--
-- profile_enable_guard   BEFORE UPDATE on profiles: a change of enabled from false to true is refused (ERR_FORBIDDEN) unless the
--                        transaction-local setting sdd.profile_enable is 'on', which only set_profile_enabled sets, around its
--                        update. Disabling by SQL stays possible (it turns AI off, never on); an INSERT is not checked (a profile
--                        inserted enabled has no confirmation, and the admin page credits none to it). This stops an accidental
--                        enable by an ordinary update, not a deliberate one: a service-role SQL session can set the setting or
--                        insert an enabled row itself (review M2 of PR #380); the application's only enable path is the function.
-- set_profile_enabled    as in 0095, with the setting on around its update.
-- Privileges: the trigger function's EXECUTE is revoked from PUBLIC, anon and authenticated (the convention since 0013).
-- tests/profile_enablement.test.ts.

create or replace function profile_enable_guard() returns trigger language plpgsql set search_path = public as $$
begin
  if not old.enabled and new.enabled and current_setting('sdd.profile_enable', true) is distinct from 'on' then
    raise exception 'ERR_FORBIDDEN: a profile is enabled only through set_profile_enabled' using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger if exists profiles_enable_guard on profiles;
create trigger profiles_enable_guard before update on profiles for each row execute function profile_enable_guard();

create or replace function set_profile_enabled(p_profile uuid, p_enabled boolean, p_conditions_sha256 text, p_actor uuid, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; v_prev boolean; v_text text := profile_conditions(); v_sha text := encode(sha256(convert_to(profile_conditions(), 'UTF8')), 'hex');
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'set_profile_enabled', p_actor); if v_resp is not null then return v_resp; end if;
  if not is_org_admin(p_actor) then raise exception 'ERR_FORBIDDEN: only S enables or disables a profile (REQ-AI-01)' using errcode = 'P0001'; end if;
  if p_enabled is null then raise exception 'ERR_UNPROCESSABLE: enabled must be true or false' using errcode = 'P0001'; end if;
  select enabled into v_prev from profiles where id = p_profile for update;
  if not found then raise exception 'ERR_NOT_FOUND: no such profile' using errcode = 'P0001'; end if;
  if p_enabled and p_conditions_sha256 is distinct from v_sha then
    raise exception 'ERR_UNPROCESSABLE: confirm the D-022 conditions as currently shown (no provider training, retention of 30 days or less) to enable a profile; reload the page if they changed' using errcode = 'P0001';
  end if;
  if v_prev = p_enabled then
    v_resp := jsonb_build_object('status', 'unchanged', 'profile_id', p_profile, 'enabled', p_enabled);
  else
    perform set_config('sdd.profile_enable', 'on', true);   -- profile_enable_guard lets this update through
    update profiles set enabled = p_enabled where id = p_profile;
    perform set_config('sdd.profile_enable', '', true);
    insert into profile_enablements (profile_id, enabled, conditions, conditions_sha256, actor_id, request_id)
      values (p_profile, p_enabled, case when p_enabled then v_text end,
              case when p_enabled then v_sha end, p_actor, p_request_id);
    v_resp := jsonb_build_object('status', case when p_enabled then 'enabled' else 'disabled' end, 'profile_id', p_profile, 'enabled', p_enabled,
                                 'conditions_sha256', case when p_enabled then v_sha end);
  end if;
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'set_profile_enabled', p_actor, v_resp);
  return v_resp;
end $$;

revoke execute on function profile_enable_guard() from public, anon, authenticated;
revoke execute on function set_profile_enabled(uuid, boolean, text, uuid, uuid) from public, anon, authenticated;
grant execute on function set_profile_enabled(uuid, boolean, text, uuid, uuid) to service_role;
