-- CyberOS SDD — schema v0, part 63: a reported cost never settles above the estimate (agent review 6130228167, medium 4;
-- 0058, REC-AUDIT-004 F-094; DEC-125 "the reported cost, or the estimate when none").
-- 0058 settled a paid job at any usage.cost_usd from 0 to 99999999 the connector reported. A report above the estimate
-- settled at that amount, and since a settled row has no correcting function the next create_inference_request of every
-- member was refused at the cap until the period reset. Now:
-- - allowance_reservations.reported_cost_usd records what the result reported (rounded to 4 places, any number from
--   -99999999 to 99999999; null when the result reported none or something else), so a lying or broken connector is visible;
-- - a paid reservation settles at least(greatest(reported, 0), estimate): never above the estimate the cap admitted, never
--   below 0; with no report it settles at the estimate as before. A zero-cost profile's reservation is released at 0 as before.
-- What this does not close: a connector that reports 0 still settles at 0, as DEC-125 takes a reported cost. Holding a paid
-- reservation at its estimate whatever is reported would close that, and is a decision for the analyst (spec debt).
-- settle_job_reservation is redefined from its current definition (0060's maintenance guard kept) with only the anchored text
-- changed; the block fails the migration unless each anchor occurs exactly once. tests/review4_settlement.test.ts.

alter table allowance_reservations add column if not exists reported_cost_usd numeric(12,4);

do $$
declare p record; v_def text;
begin
  for p in select * from (values
    (1, $a$(p_usage ->> 'cost_usd')::numeric between 0 and 99999999 then$a$,
        $a$(p_usage ->> 'cost_usd')::numeric between -99999999 and 99999999 then$a$),
    (2, $a$amount_usd = case when v_paid then coalesce(v_cost, amount_usd) else 0 end$a$,
        $a$amount_usd = case when v_paid then least(greatest(coalesce(v_cost, amount_usd), 0), amount_usd) else 0 end,   -- bounded (review4 M4)
         reported_cost_usd = v_cost$a$)) as t(n, old, new)
  order by n
  loop
    v_def := pg_get_functiondef('settle_job_reservation(uuid, jsonb)'::regprocedure);
    if (length(v_def) - length(replace(v_def, p.old, ''))) / length(p.old) <> 1 then
      raise exception '0063: anchor % not found exactly once in settle_job_reservation', p.n;
    end if;
    execute replace(v_def, p.old, p.new);
  end loop;
end $$;

-- Privileges: service_role only (0012 default privileges; every redefined function stated, as since 0013).
revoke execute on function settle_job_reservation(uuid, jsonb) from public, anon, authenticated;
grant execute on function settle_job_reservation(uuid, jsonb) to service_role;
