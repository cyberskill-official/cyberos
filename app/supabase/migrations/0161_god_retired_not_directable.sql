-- CyberOS SDD - schema v0, part 161: the token of a retired identity is not valid (T-GOD02-08; state audit L-5, answered by Stephen
-- on 2026-12-07: "Không điều khiển được"; DEC-248 clause 4). It depends on 0158. The function it redefines keeps its signature,
-- attributes and grants. It does not change god_acts_guard.
--
-- may_direct     A retired identity is directed by no person. may_direct(identity, person) is false when the identity is retired.
--                direction_token_state() reads may_direct, so the token of a retired identity is not_directable. That state is
--                not new. The order stays: revoked; expired; not_directable; valid. create_direction_token refuses a retired
--                identity before it reads may_direct (god:identity_retired), so its answers do not change.

-- the identity's answerable person while admitted, or S; no person while the identity is retired
create or replace function may_direct(p_identity uuid, p_person uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(p_person is not null and is_admitted(p_person)
    and not exists (select 1 from service_identities s where s.user_id = p_identity and s.retired_at is not null)
    and (is_org_admin(p_person) or exists (select 1 from service_identities s where s.user_id = p_identity and s.answerable_user_id = p_person)), false)
$$;
revoke execute on function may_direct(uuid, uuid) from public, anon, authenticated, service_role;
