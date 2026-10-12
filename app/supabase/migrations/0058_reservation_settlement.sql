-- CyberOS SDD — schema v0, part 58: a completed job's reservation is settled with its result, and the cap decision no longer
-- waits for a claim or a job view to release expired reservations (REC-AUDIT-004 F-094, C-33 bug path; AC-07, REQ-AI-07, C-22).
-- connector_result marked a job completed and left its reservation 'reserved' for the whole period (settle_reservation had no
-- caller outside the tests), and expire_jobs, the only expiry-driven release, ran only from connector_claim and
-- inference_job_view, so reserve_allowance could count an expired job's estimate against the cap. Over-counting only, so AC-07
-- held; nothing was observable under DEC-021 (cap USD 0, every reservation 0).
-- Now:
-- - settle_job_reservation(job, usage): a paid profile's reservation is settled at usage.cost_usd when the result reports a
--   non-negative number, else at its estimate (never under-counted); a zero-cost profile's is released at 0. It takes the
--   org_policy row lock as settle_reservation does (lock order: job row, then org_policy; nothing holds org_policy while it
--   waits for a job row).
-- - connector_result calls it in the same transaction as the completion.
-- - expire_jobs also settles any completed job still holding a reservation (rows completed before this migration, backfilled
--   below as well).
-- - reserve_allowance runs expire_jobs before it takes the org_policy lock and counts, so an expired job's estimate is released
--   before any cap decision, without a scheduler.
-- The settlement rule is not stated by the approved spec (spec debt for the analyst to record). A scheduled expire_jobs (pg_cron
-- or a cron route) is a provisioning decision and is not part of this migration.
-- Each function is redefined from its current definition with only the anchored text changed (the block fails the migration
-- unless each anchor occurs exactly once). tests/audit4_settlement.test.ts.

create or replace function settle_job_reservation(p_job uuid, p_usage jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare v_paid boolean; v_cost numeric;
begin
  if not exists (select 1 from allowance_reservations where job_id = p_job and status = 'reserved') then return; end if;
  perform 1 from org_policy where id = 1 for update;                                -- serializes with reserve_allowance's count
  select coalesce(p.paid, false) into v_paid from inference_jobs j left join profiles p on p.id = j.profile_id where j.id = p_job;
  if jsonb_typeof(p_usage -> 'cost_usd') = 'number' and (p_usage ->> 'cost_usd')::numeric between 0 and 99999999 then
    v_cost := round((p_usage ->> 'cost_usd')::numeric, 4);
  end if;
  update allowance_reservations set status = case when v_paid then 'settled' else 'released' end,
         amount_usd = case when v_paid then coalesce(v_cost, amount_usd) else 0 end
   where job_id = p_job and status = 'reserved';
end $$;

do $$
declare p record; v_def text;
begin
  for p in select * from (values
    (1, 'connector_result(text, uuid, uuid, jsonb, uuid)'::regprocedure,
        $a$completed_at = now(), lease_until = null where id = p_job;$a$,
        $a$completed_at = now(), lease_until = null where id = p_job;
  perform settle_job_reservation(p_job, p_result -> 'usage');                      -- settled with its result (F-094)$a$),
    (2, 'expire_jobs()'::regprocedure,
        $a$from inference_jobs j where r.job_id = j.id and j.status = 'expired' and r.status = 'reserved';$a$,
        $a$from inference_jobs j where r.job_id = j.id and j.status = 'expired' and r.status = 'reserved';
  perform settle_job_reservation(j.id, j.result -> 'usage') from inference_jobs j       -- completed before 0058 (F-094)
    where j.status = 'completed' and exists (select 1 from allowance_reservations r where r.job_id = j.id and r.status = 'reserved');$a$),
    (3, 'reserve_allowance(uuid, numeric, uuid, uuid)'::regprocedure,
        $a$select cap_usd into v_cap from org_policy where id = 1 for update;$a$,
        $a$perform expire_jobs();                                                                             -- expired estimates released before the count (F-094)
  select cap_usd into v_cap from org_policy where id = 1 for update;$a$)) as t(n, fn, old, new)
  order by n
  loop
    v_def := pg_get_functiondef(p.fn);
    if (length(v_def) - length(replace(v_def, p.old, ''))) / length(p.old) <> 1 then
      raise exception '0058: anchor % not found exactly once in %', p.n, p.fn;
    end if;
    execute replace(v_def, p.old, p.new);
  end loop;
end $$;

-- Backfill: reservations of jobs completed before this migration.
select settle_job_reservation(j.id, j.result -> 'usage') from inference_jobs j
 where j.status = 'completed' and exists (select 1 from allowance_reservations r where r.job_id = j.id and r.status = 'reserved');

-- Privileges: service_role only (0012 default privileges; every new or redefined function stated, as since 0013).
revoke execute on function settle_job_reservation(uuid, jsonb), connector_result(text, uuid, uuid, jsonb, uuid), expire_jobs(),
  reserve_allowance(uuid, numeric, uuid, uuid) from public, anon, authenticated;
grant execute on function settle_job_reservation(uuid, jsonb), connector_result(text, uuid, uuid, jsonb, uuid), expire_jobs(),
  reserve_allowance(uuid, numeric, uuid, uuid) to service_role;
