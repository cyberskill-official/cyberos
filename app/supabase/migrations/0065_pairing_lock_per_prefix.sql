-- CyberOS SDD — schema v0, part 65: a wrong pairing code never stops a valid one, and the code is long enough that its space
-- bounds enumeration (agent review 6130228167, medium 7, and the two security reviews of its fix; corrects 0048, REC-AUDIT-004
-- F-034, DEC-121; the file name is kept from the first version of this fix, which locked per prefix).
-- 0048 counted failures organization-wide and locked every exchange at 10 in a rolling 10 minutes; refusals during the lock
-- were not recorded, so the oldest failure aged out and the next wrong code re-locked pairing and expired every outstanding
-- code, the real member's included. One unauthenticated wrong code a minute kept everyone from pairing, not the "up to 10
-- minutes" 0048's header claimed. A lock per guessed prefix (this fix's first version) still let a burst across every prefix
-- block pairing. The database cannot tell an attacker's correct guess from the member's code, so any lock or ceiling that
-- refuses a lookup also refuses members, and one that never refuses a correct code cannot bound lookups. The code space does.
-- Now (POST /api/v1/connector/pair still takes no session):
--   - create_pairing_code issues 20 upper-case hex characters (80 bits; was 8, 32 bits), still valid 10 minutes;
--   - pair_device compares the presented value upper-cased with spaces and hyphens removed (so XXXX-XXXX-... grouping works);
--     a value that is not 20 hex characters is refused as invalid_or_expired without a lookup and is not counted;
--   - a valid outstanding code always redeems: no failure count, lock or ceiling refuses it, and no failure expires a code;
--   - a wrong guess is counted in one row per minute (pairing_failures: at = the minute, n), rows past the window pruned in the
--     same call, so the table holds at most 11 rows whatever arrives. Past an organization-wide ceiling of 1000 wrong guesses in
--     a rolling 10 minutes a wrong guess is answered {status: 'refused', reason: 'locked', retry_after_seconds} and still
--     counted. The ceiling tells a well-behaved client to back off and makes an attack visible; it does not refuse lookups.
-- Bound (the success probability of enumeration, with no rate limit assumed): each well-formed guess matches one of K
-- outstanding codes with probability at most K / 2^80 (2^80 = 1.21e24). Over G guesses, P <= G * K / 2^80.
--   - one code's 10-minute life at 10,000 guesses a second (G = 6e6) against K = 1000 outstanding codes: P <= 5e-15;
--   - a year at 31,700 guesses a second (G = 1e12) against K = 1000: P <= 8.3e-10.
--   With 32-bit codes the same year would give P = 1 many times over, and the 1000-in-10-minutes ceiling enforced as a lock
--   (G <= 5.3e7 a year) would still give P <= 0.012 per outstanding code a year while letting anyone block pairing for a
--   price of 100 requests a minute; hence the longer code rather than a lock.
-- Codes issued before this migration (8 characters) no longer match the format and are refused; they expire within 10 minutes
-- anyway, and the member issues a new one. Exchanges serialize on one advisory lock, so counts are exact. Input validation
-- (token hash, device name) and the admission check of the code's owner still raise as before and are not counted.
-- pairing_failures stays RLS on, no policy, no client grant. tests/review4_pairing.test.ts, tests/audit4_pairing.test.ts,
-- tests/api/audit4_pairing.test.ts.

drop table if exists pairing_failures;
create table pairing_failures (
  at timestamptz not null,               -- the minute the failures fell in
  n  integer not null check (n > 0)
);
create index pairing_failures_at on pairing_failures (at);
alter table pairing_failures enable row level security;
revoke all on pairing_failures from public, anon, authenticated;

do $$
declare v_def text; v_old text := $a$substr(encode(sha256(convert_to(gen_random_uuid()::text, 'UTF8')), 'hex'), 1, 8)$a$;
begin
  v_def := pg_get_functiondef('create_pairing_code(uuid, uuid)'::regprocedure);
  if (length(v_def) - length(replace(v_def, v_old, ''))) / length(v_old) <> 1 then
    raise exception '0065: the code expression not found exactly once in create_pairing_code';
  end if;
  execute replace(v_def, v_old, $a$substr(encode(sha256(convert_to(gen_random_uuid()::text, 'UTF8')), 'hex'), 1, 20)$a$);   -- 80 bits (review4 M7)
end $$;

create or replace function pair_device(p_code text, p_device_name text, p_token_hash text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_code text := upper(regexp_replace(coalesce(p_code, ''), '[[:space:]-]', '', 'g')); v_user uuid; v_id uuid; v_fail integer; v_free timestamptz;
        v_minute timestamptz := date_trunc('minute', now());
        c_ceiling constant integer := 1000; c_window constant interval := interval '10 minutes';
begin
  perform maintenance_guard();
  if p_token_hash !~ '^[0-9a-f]{64}$' then raise exception 'ERR_UNPROCESSABLE: token hash must be a sha256 hex digest' using errcode = 'P0001'; end if;
  if coalesce(length(btrim(p_device_name)), 0) = 0 or length(p_device_name) > 100 then raise exception 'ERR_UNPROCESSABLE: device name' using errcode = 'P0001'; end if;
  if v_code !~ '^[0-9A-F]{20}$' then
    return jsonb_build_object('status', 'refused', 'reason', 'invalid_or_expired');   -- not a code: not looked up, not counted
  end if;
  perform pg_advisory_xact_lock(hashtextextended('pairing', 0));               -- counts are exact under concurrent exchanges
  delete from pairing_failures where at <= now() - c_window;                    -- the table never outgrows the window
  select user_id into v_user from pairing_codes where code = v_code and used_at is null and expires_at > now() for update;
  if found then                                                                 -- a valid code always redeems (review4 M7)
    if not is_admitted(v_user) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;
    update pairing_codes set used_at = now() where code = v_code;
    insert into devices (user_id, name, token_hash) values (v_user, btrim(p_device_name), p_token_hash) returning id into v_id;
    return jsonb_build_object('status', 'paired', 'device_id', v_id, 'user_id', v_user);
  end if;
  select coalesce(sum(n), 0) into v_fail from pairing_failures where at > now() - c_window;
  update pairing_failures set n = n + 1 where at = v_minute;                    -- every wrong guess is counted; no code is expired
  if not found then insert into pairing_failures (at, n) values (v_minute, 1); end if;
  if v_fail >= c_ceiling then
    -- the ceiling clears when the oldest minute whose later failures are below it leaves the window
    select at into v_free from (
      select at, coalesce(sum(n) over (order by at desc rows between unbounded preceding and 1 preceding), 0) as later
        from pairing_failures where at > now() - c_window) b
     where later < c_ceiling order by at limit 1;
    return jsonb_build_object('status', 'refused', 'reason', 'locked',
      'retry_after_seconds', greatest(1, ceil(extract(epoch from (coalesce(v_free, v_minute) + c_window - now()))))::integer);
  end if;
  return jsonb_build_object('status', 'refused', 'reason', 'invalid_or_expired');
end $$;

-- Privileges: service_role only (0012 default privileges; every new or redefined function stated, as since 0013).
revoke execute on function pair_device(text, text, text), create_pairing_code(uuid, uuid) from public, anon, authenticated;
grant execute on function pair_device(text, text, text), create_pairing_code(uuid, uuid) to service_role;
