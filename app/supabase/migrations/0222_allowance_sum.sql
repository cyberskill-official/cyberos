-- CyberOS SDD - schema v0, part 222: one function adds the amounts of the shared AI budget (review of N2b, L-4; lows-fix batch D2).
-- The number is provisional: the merge gives it the next free number.
--
-- allowance_sum(p_period text, p_statuses text[]) returns numeric
--          the sum of amount_usd of the period's reservations in the statuses given, or 0 when there is none. It is the one
--          calculation of the reserved and the settled amount (DEC-248 clause 2). It is granted to service_role, the role of its
--          present readers. The server reads the reserved amount after it ends a job that it cannot send. Today
--          answerWithoutKeks in app/src/domain/providers/index.ts reads allowance_reservations page by page. That caller changes
--          to this function after batch N2b merges.
-- allowance_status, reserve_allowance, shared_ai_budget_reached
--          as before, but each reads its sums from allowance_sum. request_inference answers allowance_status. So its reserved
--          amount comes from the same function.
-- Privileges: as before. No signature changes.

create or replace function allowance_sum(p_period text, p_statuses text[])
returns numeric language sql stable security definer set search_path = public as $$
  select coalesce(sum(amount_usd), 0) from allowance_reservations where period = p_period and status = any(p_statuses);
$$;
revoke execute on function allowance_sum(text, text[]) from public, anon, authenticated;
grant execute on function allowance_sum(text, text[]) to service_role;

CREATE OR REPLACE FUNCTION public.allowance_status()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select jsonb_build_object(
    'cap_usd', (select cap_usd from org_policy where id = 1),
    'reset_period', (select reset_period from org_policy where id = 1),
    'period', current_period(),
    'reserved_usd', allowance_sum(current_period(), array['reserved']),
    'settled_usd',  allowance_sum(current_period(), array['settled']),
    'runner_usd', runner_spend_in_period(current_period()));
$function$;
CREATE OR REPLACE FUNCTION public.reserve_allowance(p_job uuid, p_amount numeric, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_cap numeric; v_used numeric; v_id uuid; v_resp jsonb;
begin
  perform maintenance_guard();
  select r into v_resp from replay(p_request_id, 'reserve_allowance', p_actor) r where r is not null; if found then return v_resp; end if;  -- retry never double-reserves
  perform expire_jobs();                                                                             -- expired estimates released before the count (F-094)
  select cap_usd into v_cap from org_policy where id = 1 for update;                                                   -- concurrent reservations serialize here
  v_used := allowance_sum(current_period(), array['reserved', 'settled']);   -- 0222: the one sum (allowance_sum)
  v_used := v_used + runner_spend_in_period(current_period());   -- the runners' spending counts against the shared budget (REQ-RUN-04)
  if p_amount > 0 and v_used + p_amount > v_cap and not god_set_aside_record('sdd:allowance_cap', 'inference_jobs', p_job) then
    v_resp := jsonb_build_object('status', 'refused', 'reason', 'sdd:allowance_cap', 'cap_usd', v_cap, 'committed_usd', v_used, 'requested_usd', p_amount, 'period', current_period());
  else
    insert into allowance_reservations (job_id, period, amount_usd, status, request_id, created_by) values (p_job, current_period(), p_amount, 'reserved', p_request_id, p_actor) returning id into v_id;
    v_resp := jsonb_build_object('status', 'reserved', 'reservation_id', v_id, 'amount_usd', p_amount, 'cap_usd', v_cap, 'committed_usd', v_used + p_amount, 'period', current_period());
  end if;
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'reserve_allowance', p_actor, v_resp);
  return v_resp;
end $function$;
CREATE OR REPLACE FUNCTION public.shared_ai_budget_reached()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select allowance_sum(current_period(), array['reserved', 'settled'])
         + runner_spend_in_period(current_period())
         >= coalesce((select cap_usd from org_policy where id = 1), 0)
$function$;

revoke execute on function allowance_status() from public, anon, authenticated;
grant execute on function allowance_status() to service_role;
revoke execute on function reserve_allowance(uuid, numeric, uuid, uuid) from public, anon, authenticated;
grant execute on function reserve_allowance(uuid, numeric, uuid, uuid) to service_role;
revoke execute on function shared_ai_budget_reached() from public, anon, authenticated, service_role;
