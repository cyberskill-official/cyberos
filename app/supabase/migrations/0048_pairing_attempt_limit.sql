-- CyberOS SDD — schema v0, part 48: the pairing-code exchange counts failed attempts and locks at a limit (REC-AUDIT-004 F-034,
-- code fix under DEC-121; REQ-AI-08, REQ-AI-09. The spec sentence stating the bound goes into revision v0.8, token
-- v08-audit4-gaps). Adds pairing_failures and redefines pair_device (0028).
-- POST /api/v1/connector/pair takes no session, the code is 8 hex characters valid 10 minutes, and nothing counted or slowed a
-- wrong guess. Now:
--   - a wrong, used or expired code is recorded in pairing_failures and refused. The refusal is returned ({status: 'refused',
--     reason: 'invalid_or_expired'}) rather than raised, so the record commits; the domain wrapper (src/domain/connector.ts) turns
--     any refusal into 403 as before;
--   - at 10 failures within a rolling 10 minutes pairing locks: the failure that reaches the limit invalidates every outstanding
--     code (expires_at = now()), and while the window holds 10 failures every exchange, a right code included, is refused
--     ({status: 'refused', reason: 'locked', retry_after_seconds}). The lock lifts by itself; the member then issues a new code.
--     The bound is organization-wide because a wrong guess names no code; a burst of wrong codes can delay pairing for up to 10
--     minutes, never pair a device;
--   - exchanges serialize on one advisory lock, so concurrent failures are counted exactly.
-- Input validation (token hash, device name) and the admission check of the code's owner still raise as before and are not
-- counted. pairing_failures holds only a timestamp; RLS on, no policy, no grant beyond the service role (0011 defaults).
-- tests/audit4_pairing.test.ts, tests/api/audit4_pairing.test.ts.

create table if not exists pairing_failures (
  id bigint generated always as identity primary key,
  at timestamptz not null default now()
);
create index if not exists pairing_failures_at on pairing_failures (at);
alter table pairing_failures enable row level security;

create or replace function pair_device(p_code text, p_device_name text, p_token_hash text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_user uuid; v_id uuid; v_fail integer; v_oldest timestamptz;
        c_limit constant integer := 10; c_window constant interval := interval '10 minutes';
begin
  if p_token_hash !~ '^[0-9a-f]{64}$' then raise exception 'ERR_UNPROCESSABLE: token hash must be a sha256 hex digest' using errcode = 'P0001'; end if;
  if coalesce(length(btrim(p_device_name)), 0) = 0 or length(p_device_name) > 100 then raise exception 'ERR_UNPROCESSABLE: device name' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtextextended('pairing', 0));               -- counts are exact under concurrent exchanges
  select count(*), min(at) into v_fail, v_oldest from pairing_failures where at > now() - c_window;
  if v_fail >= c_limit then
    return jsonb_build_object('status', 'refused', 'reason', 'locked',
      'retry_after_seconds', greatest(1, ceil(extract(epoch from (v_oldest + c_window - now()))))::integer);
  end if;
  select user_id into v_user from pairing_codes where code = p_code and used_at is null and expires_at > now() for update;
  if not found then
    insert into pairing_failures default values;
    if v_fail + 1 >= c_limit then
      update pairing_codes set expires_at = now() where used_at is null and expires_at > now();   -- every outstanding code
    end if;
    return jsonb_build_object('status', 'refused', 'reason', 'invalid_or_expired');
  end if;
  if not is_admitted(v_user) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;
  update pairing_codes set used_at = now() where code = p_code;
  insert into devices (user_id, name, token_hash) values (v_user, btrim(p_device_name), p_token_hash) returning id into v_id;
  return jsonb_build_object('status', 'paired', 'device_id', v_id, 'user_id', v_user);
end $$;

-- Privileges: service_role only (0012 default privileges; every new or redefined function stated, as since 0013).
revoke execute on function pair_device(text, text, text) from public, anon, authenticated;
grant execute on function pair_device(text, text, text) to service_role;
