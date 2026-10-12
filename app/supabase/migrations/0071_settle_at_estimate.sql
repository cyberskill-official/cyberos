-- CyberOS SDD — schema v0, part 71: a paid AI job always settles at its estimate (DEC-128, revising DEC-125; agent review
-- 6130228167 medium 4). After 0063 a paid reservation settled at least(greatest(reported, 0), estimate), so a connector
-- reporting cost 0 settled at 0 and escaped the spending cap. Now a paid reservation settles at its estimate whatever is
-- reported; reported_cost_usd (0063) keeps the report for reporting only. A zero-cost profile still releases at 0.
-- settle_job_reservation is redefined from its current definition (0060's maintenance guard kept) with only the anchored
-- text changed; the block fails the migration unless the anchor occurs exactly once. tests/review4_settlement.test.ts.

do $$
declare v_def text; v_old text := $a$least(greatest(coalesce(v_cost, amount_usd), 0), amount_usd)$a$;
begin
  v_def := pg_get_functiondef('settle_job_reservation(uuid, jsonb)'::regprocedure);
  if (length(v_def) - length(replace(v_def, v_old, ''))) / length(v_old) <> 1 then
    raise exception '0071: anchor not found exactly once in settle_job_reservation';
  end if;
  execute replace(v_def, v_old, 'amount_usd');
end $$;

revoke execute on function settle_job_reservation(uuid, jsonb) from public, anon, authenticated;
grant execute on function settle_job_reservation(uuid, jsonb) to service_role;
