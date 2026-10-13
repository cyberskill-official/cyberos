-- CyberOS SDD — schema v0, part 72: pairing takes no global lock (agent review 6131483403, low 5; corrects 0065).
-- 0065 serialized every well-formed, unauthenticated pair_device call on one advisory lock (inherited from 0048) so that the
-- failure count was exact, and every call pruned pairing_failures first. A flood of wrong guesses therefore queued valid
-- redemptions behind it and held pool connections while they waited. Since 0065 the count only feeds the 'locked' hint (an
-- 80-bit code bounds enumeration, and a valid code always redeems), so an approximate count is enough. Now:
--   - pair_device takes no advisory lock; a valid redemption reads pairing_codes and never touches pairing_failures;
--   - on the failure path it prunes rows past the window, reads the window's sum and counts itself with one upsert on the
--     minute (a unique index on at), so two first guesses of a minute cannot make two rows. Concurrent guesses may each see a
--     sum that misses the others (the hint is approximate); the upsert itself loses no count.
-- Rate-limiting the route at the edge is not done here (no middleware limits it; review 6131483403 low 5 suggests it).
-- pair_device is redefined from its current definition with only the anchored text changed; the block fails the migration
-- unless each anchor occurs exactly once. tests/review5_pairing.test.ts, tests/review4_pairing.test.ts.
-- Correction to 0068's header (review 6131483403 low 6; 0068 is applied history and is not edited): it says set_maintenance
-- now checks S before replay "as every other transition function since 0037 does". That is not so. add_member,
-- remove_member, record_review, declare_contribution and apply_proposal (among others) still call replay before any
-- authorization. Replay is scoped to request, operation and actor, so a replayed answer never crosses users; the order is
-- the same low as review 6130228167 noted on 0036, not a rule the transition functions share.

-- one row a minute: merge any duplicates (none can exist under 0065's lock), then make the minute unique
with d as (delete from pairing_failures returning at, n)
insert into pairing_failures (at, n) select at, sum(n)::integer from d group by at;
drop index if exists pairing_failures_at;
create unique index pairing_failures_minute on pairing_failures (at);

do $$
declare p record; v_def text;
begin
  for p in select * from (values
    (1, $a$  perform pg_advisory_xact_lock(hashtextextended('pairing', 0));               -- counts are exact under concurrent exchanges
  delete from pairing_failures where at <= now() - c_window;                    -- the table never outgrows the window
$a$, ''),
    (2, $a$  select coalesce(sum(n), 0) into v_fail from pairing_failures where at > now() - c_window;
  update pairing_failures set n = n + 1 where at = v_minute;                    -- every wrong guess is counted; no code is expired
  if not found then insert into pairing_failures (at, n) values (v_minute, 1); end if;
$a$, $a$  delete from pairing_failures where at <= now() - c_window;                    -- the table never outgrows the window (failure path only, 0072)
  select coalesce(sum(n), 0) into v_fail from pairing_failures where at > now() - c_window;
  insert into pairing_failures (at, n) values (v_minute, 1)                     -- every wrong guess is counted; no code is expired
    on conflict (at) do update set n = pairing_failures.n + 1;                  -- one row a minute without a lock (0072)
$a$)
  ) as t(n, old, new)
  order by n
  loop
    v_def := pg_get_functiondef('pair_device(text, text, text)'::regprocedure);
    if (length(v_def) - length(replace(v_def, p.old, ''))) / length(p.old) <> 1 then
      raise exception '0072: anchor % not found exactly once in pair_device', p.n;
    end if;
    execute replace(v_def, p.old, p.new);
  end loop;
end $$;

-- Privileges: service_role only (0012 default privileges; every new or redefined function stated, as since 0013).
revoke execute on function pair_device(text, text, text) from public, anon, authenticated;
grant execute on function pair_device(text, text, text) to service_role;
