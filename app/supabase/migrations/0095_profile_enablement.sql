-- CyberOS SDD — schema v0, part 95: AI is off until S enables a profile, after the D-022 conditions (T-DIST01-07; spec section 18
-- REQ-DIST-08, REQ-AI-01; baseline v0.3 D-022, D-033, U-16 B).
-- A fresh installation has no profile row, so no enabled profile (0005: profiles.enabled defaults to false). Until now a profile was
-- enabled only by SQL; this part gives S the one way to do it, and records what S confirmed.
--
-- profile_enablements   history of enable and disable, one row per change: the profile, the new state, the actor (S), the time,
--                       the request id, and for an enable the exact D-022 conditions text S confirmed with its SHA-256. UPDATE and
--                       DELETE refused (forbid_change, 0016), TRUNCATE refused (forbid_truncate, 0064); no client grant, no policy.
-- profile_conditions    the D-022 conditions text, in this one place: the view returns it for the screen, the setter records it.
--                       the software cannot verify a customer's provider contract, so it is a configuration check S confirms.
-- set_profile_enabled   S only (maintenance_guard first). Enabling needs p_conditions_sha256, the SHA-256 of the conditions text the
--                       screen showed, equal to the current text's (ERR_UNPROCESSABLE otherwise, also when the text changed since);
--                       the same state again answers unchanged and records nothing. Replay of the same request id (0036).
-- profile_catalog_view  S only: the conditions text with its SHA-256 and each profile's name, route, model id, paid flag and state, with the last
--                       enable's actor and time. No prompt, output or credential is stored on a profile.
-- Privileges: EXECUTE revoked from PUBLIC, anon and authenticated, granted to service_role; the privilege catalog declares the three
-- objects client-inaccessible (tests/privilege-catalog.ts NO_CLIENT_ACCESS). tests/profile_enablement.test.ts.

create table if not exists profile_enablements (
  id                 uuid primary key default gen_random_uuid(),
  profile_id         uuid not null references profiles(id),
  enabled            boolean not null,
  conditions         text,
  conditions_sha256  text check (conditions_sha256 ~ '^[0-9a-f]{64}$'),
  actor_id           uuid not null references users(id),
  decided_at         timestamptz not null default now(),
  request_id         uuid not null unique,
  check (not enabled or (conditions is not null and conditions_sha256 is not null))
);
create index if not exists profile_enablements_profile_idx on profile_enablements (profile_id, decided_at desc);
alter table profile_enablements enable row level security;   -- no policy: no client reads it
revoke all on profile_enablements from public, anon, authenticated, service_role;
grant select on profile_enablements to service_role;
drop trigger if exists profile_enablements_immutable on profile_enablements;
create trigger profile_enablements_immutable before update or delete on profile_enablements for each row execute function forbid_change();
drop trigger if exists profile_enablements_no_truncate on profile_enablements;
create trigger profile_enablements_no_truncate before truncate on profile_enablements for each statement execute function forbid_truncate();

create or replace function profile_conditions() returns text language sql immutable set search_path = public as $$
  select 'Before you enable this profile, confirm that its provider is configured so that: (1) it does not train on your '
      || 'organization''s inputs or outputs; (2) it keeps them for 30 days or less in ordinary operation. Any legal or abuse '
      || 'exception to either must be disclosed by the provider and acceptable to you. This software cannot verify your provider '
      || 'contract: check the provider''s actual configuration before you confirm.'
$$;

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
    update profiles set enabled = p_enabled where id = p_profile;
    insert into profile_enablements (profile_id, enabled, conditions, conditions_sha256, actor_id, request_id)
      values (p_profile, p_enabled, case when p_enabled then v_text end,
              case when p_enabled then v_sha end, p_actor, p_request_id);
    v_resp := jsonb_build_object('status', case when p_enabled then 'enabled' else 'disabled' end, 'profile_id', p_profile, 'enabled', p_enabled,
                                 'conditions_sha256', case when p_enabled then v_sha end);
  end if;
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'set_profile_enabled', p_actor, v_resp);
  return v_resp;
end $$;

create or replace function profile_catalog_view(p_actor uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not is_org_admin(p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;
  return jsonb_build_object(
    'conditions', profile_conditions(), 'conditions_sha256', encode(sha256(convert_to(profile_conditions(), 'UTF8')), 'hex'),
    'profiles', coalesce((select jsonb_agg(jsonb_build_object('profile_id', p.id, 'name', p.name, 'runtime', p.runtime, 'route_class', p.route_class,
                  'model_id', p.model_id, 'paid', p.paid, 'enabled', p.enabled,
                  'last_enabled', (select jsonb_build_object('at', e.decided_at, 'by', u.email, 'conditions_sha256', e.conditions_sha256)
                                   from profile_enablements e join users u on u.id = e.actor_id
                                   where e.profile_id = p.id and e.enabled order by e.decided_at desc limit 1))
                  order by p.name) from profiles p), '[]'::jsonb));
end $$;

revoke execute on function profile_conditions(), set_profile_enabled(uuid, boolean, text, uuid, uuid), profile_catalog_view(uuid) from public, anon, authenticated;
grant execute on function profile_conditions(), set_profile_enabled(uuid, boolean, text, uuid, uuid), profile_catalog_view(uuid) to service_role;
