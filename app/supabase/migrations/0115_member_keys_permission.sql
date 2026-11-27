-- CyberOS SDD — schema v0, part 115: S's permission for member keys per cloud profile, and the key screens' reads (T-KEYS01-02;
-- spec v0.14 §19 REQ-KEY-02, REQ-KEY-03, REQ-KEY-04, REQ-KEY-07, REQ-KEY-10; AC-KEY-01, AC-73, AC-74; ADR-010 points 1 and 7;
-- plan §17 and §6 rows KEY-01 and 74; DEC-300, DEC-306).
--
-- installation_decisions   two more methods: member-keys-allowed (with the profile and the SHA-256 of the statement S was shown)
--                          and member-keys-withdrawn (with the profile). The other methods keep no profile; the table stays
--                          immutable (only columns and constraints change). The methods are declared once in
--                          app/src/domain/membership.ts INSTALLATION_DECISION_METHODS (tests/value_sets.test.ts).
-- member_keys_statement    the statement S reads before allowing member keys: the organization does not check the training and
--                          retention settings of members' own provider accounts.
-- member_keys_allowed      replaces 0113's: the profile's latest member-keys decision is an allowing.
-- set_member_keys          S allows (the statement's current SHA-256 confirmed) or withdraws member keys for one cloud profile; a
--                          withdrawal removes every member key of that profile in the same transaction, each removal recorded
--                          with the cause withdrawn (DEC-300). Anyone else is refused not_owner and nothing is recorded.
-- provider_keys_admin_view S's AI tab: per cloud profile, the organization key's slot (state and time, never a key) and whether
--                          member keys are allowed, since when and by whom; the statement and its SHA-256.
-- my_provider_keys_view    a person's own slots: each cloud profile that allows member keys now or on which they have a key or a
--                          history entry, with its state and time, and their own history entries (T-KEYS01-03's screen).
-- member_keys_offered      whether at least one enabled profile allows member keys now: the frame's My AI keys link.

alter table installation_decisions add column if not exists profile_id uuid references profiles(id);
alter table installation_decisions add column if not exists statement_sha256 text check (statement_sha256 is null or statement_sha256 ~ '^[0-9a-f]{64}$');
alter table installation_decisions drop constraint installation_decisions_method_check;
alter table installation_decisions add constraint installation_decisions_method_check check (method = any (array['first-owner', 'handover',
  'owner-recovery-started', 'owner-recovery-cancelled', 'owner-recovery-sign-in', 'member-keys-allowed', 'member-keys-withdrawn']));
alter table installation_decisions add constraint installation_decisions_profile_check check (
  (method in ('member-keys-allowed', 'member-keys-withdrawn')) = (profile_id is not null)
  and (method = 'member-keys-allowed') = (statement_sha256 is not null));
create index if not exists installation_decisions_member_keys on installation_decisions (profile_id, decided_at) where profile_id is not null;

create or replace function member_keys_statement() returns text
language sql immutable security definer set search_path = public as $$
  select 'Members will use their own provider keys for this profile. The organization does not check the training and retention '
      || 'settings of members'' own provider accounts: each member''s provider account may train on or retain what is sent with '
      || 'their key, under that account''s own settings. Requests on a member''s key are paid by that member and do not count '
      || 'against the shared allowance.'
$$;
revoke execute on function member_keys_statement() from public, anon, authenticated;
grant execute on function member_keys_statement() to service_role;

create or replace function member_keys_allowed(p_profile uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select d.method = 'member-keys-allowed' from installation_decisions d
                    where d.profile_id = p_profile order by d.decided_at desc, d.id desc limit 1), false);
$$;
revoke execute on function member_keys_allowed(uuid) from public, anon, authenticated;
grant execute on function member_keys_allowed(uuid) to service_role;

create or replace function set_member_keys(p_profile uuid, p_allowed boolean, p_statement_sha256 text, p_actor uuid, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; v_email text; v_sha text := encode(sha256(convert_to(member_keys_statement(), 'UTF8')), 'hex'); v_removed integer := 0; v_decision uuid;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'set_member_keys', p_actor); if v_resp is not null then return v_resp; end if;
  if p_actor is null or not is_admitted(p_actor) or not is_org_admin(p_actor) then
    return jsonb_build_object('status', 'refused', 'reason', 'not_owner');   -- REQ-KEY-02: S only; nothing recorded
  end if;
  if p_allowed is null then raise exception 'ERR_UNPROCESSABLE: allowed must be true or false' using errcode = 'P0001'; end if;
  perform 1 from profiles where id = p_profile for update;   -- one decision at a time per profile
  if not found then raise exception 'ERR_NOT_FOUND: no such profile' using errcode = 'P0001'; end if;
  if profile_key_provider(p_profile) is null then raise exception 'ERR_UNPROCESSABLE: member keys are for a cloud profile of the catalog (REQ-KEY-01)' using errcode = 'P0001'; end if;
  if p_allowed and p_statement_sha256 is distinct from v_sha then
    raise exception 'ERR_UNPROCESSABLE: confirm the statement about members'' own provider accounts as currently shown; reload the page if it changed' using errcode = 'P0001';
  end if;
  if member_keys_allowed(p_profile) = p_allowed then
    v_resp := jsonb_build_object('status', 'unchanged', 'profile_id', p_profile, 'allowed', p_allowed);
  else
    select email into v_email from users where id = p_actor;
    insert into installation_decisions (method, actor_id, email, request_id, profile_id, statement_sha256)
      values (case when p_allowed then 'member-keys-allowed' else 'member-keys-withdrawn' end, p_actor, v_email, p_request_id, p_profile,
              case when p_allowed then v_sha end) returning id into v_decision;
    if not p_allowed then   -- DEC-300: withdrawal removes every member key of the profile, in this transaction
      v_removed := drop_provider_keys(array(select id from provider_keys where profile_id = p_profile and owner_kind = 'member' order by id for update),
                                      'withdrawn', p_actor, p_request_id);
    end if;
    v_resp := jsonb_build_object('status', case when p_allowed then 'allowed' else 'withdrawn' end, 'profile_id', p_profile, 'allowed', p_allowed,
                                 'decision_id', v_decision, 'removed', v_removed, 'statement_sha256', case when p_allowed then v_sha end);
  end if;
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'set_member_keys', p_actor, v_resp);
  return v_resp;
end $$;
revoke execute on function set_member_keys(uuid, boolean, text, uuid, uuid) from public, anon, authenticated;
grant execute on function set_member_keys(uuid, boolean, text, uuid, uuid) to service_role;

-- A slot as every screen shows it (REQ-KEY-07): saved or invalid from its row; removed when there is no row and its last event is a
-- removal (with the cause and time); none otherwise. Never a ciphertext.
create or replace function provider_key_slot(p_profile uuid, p_owner_kind text, p_owner_user uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(
    (select jsonb_build_object('state', k.state, 'provider', k.provider, 'saved_at', k.saved_at)
       from provider_keys k where k.profile_id = p_profile and k.owner_kind = p_owner_kind and k.owner_user is not distinct from p_owner_user),
    (select jsonb_build_object('state', 'removed', 'removed_at', e.at, 'cause', e.cause)
       from provider_key_events e where e.profile_id = p_profile and e.owner_kind = p_owner_kind and e.owner_user is not distinct from p_owner_user
       and e.event = 'removed' and not exists (select 1 from provider_key_events l where l.profile_id = e.profile_id and l.owner_kind = e.owner_kind
         and l.owner_user is not distinct from e.owner_user and l.at > e.at)
       order by e.at desc limit 1),
    jsonb_build_object('state', 'none'));
$$;
revoke execute on function provider_key_slot(uuid, text, uuid) from public, anon, authenticated, service_role;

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
                    where d.profile_id = p.id order by d.decided_at desc, d.id desc limit 1)))
      order by p.name) from profiles p where profile_key_provider(p.id) is not null), '[]'::jsonb));
end $$;
revoke execute on function provider_keys_admin_view(uuid) from public, anon, authenticated;
grant execute on function provider_keys_admin_view(uuid) to service_role;

create or replace function my_provider_keys_view(p_actor uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if p_actor is null or not is_admitted(p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;
  return jsonb_build_object(
    'profiles', coalesce((select jsonb_agg(jsonb_build_object('profile_id', p.id, 'name', p.name, 'provider', profile_key_provider(p.id), 'enabled', p.enabled,
        'member_keys_allowed', member_keys_allowed(p.id), 'slot', provider_key_slot(p.id, 'member', p_actor)) order by p.name)
      from profiles p where profile_key_provider(p.id) is not null
        and (member_keys_allowed(p.id) or exists (select 1 from provider_key_events e where e.profile_id = p.id and e.owner_kind = 'member' and e.owner_user = p_actor))), '[]'::jsonb),
    'history', coalesce((select jsonb_agg(jsonb_build_object('profile_id', e.profile_id, 'profile', p.name, 'event', e.event, 'cause', e.cause, 'at', e.at,
        'by_self', e.actor_id is not distinct from p_actor) order by e.at desc, e.id)
      from provider_key_events e join profiles p on p.id = e.profile_id where e.owner_kind = 'member' and e.owner_user = p_actor), '[]'::jsonb));
end $$;
revoke execute on function my_provider_keys_view(uuid) from public, anon, authenticated;
grant execute on function my_provider_keys_view(uuid) to service_role;

create or replace function member_keys_offered() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles p where p.enabled and profile_key_provider(p.id) is not null and member_keys_allowed(p.id));
$$;
revoke execute on function member_keys_offered() from public, anon, authenticated;
grant execute on function member_keys_offered() to service_role;
