-- CyberOS SDD — schema v0, part 134: a cloud request on the organization's key counts against the shared cap when the provider may
-- have charged for it (DEC-323, Stephen: "Count it if charged"; audit open item audit-failed-job-spend-fix, the #585 review's M1;
-- REQ-AI-07, REQ-KEY-04, REQ-KEY-05; ADR-010). Before this a sent job that then failed or was refused released its reservation at
-- USD 0, so a draft that makes every answer invalid could spend without limit. Now its reservation ends by what happened at the
-- provider, which the sender reports through the reason it already gives cloud_fail (one reason, one outcome; no new argument):
--
--   not sent, or the provider refused with an error: released (as before)
--       key_unavailable, invalid_request (before anything leaves the server); key_invalid (401), provider_forbidden (403),
--       provider_rate_limited (429), provider_unavailable (5xx), provider_error (any other non-2xx); a refusal at the claim
--   the provider answered successfully, whatever SDD then does with the answer: settled at the estimate
--       invalid_output, tool_call_output (cloud_fail); every cloud_result, stored or refused (requester out, profile paused or
--       unselected, key changed: cloud_job_refusal, or store_job_result's REQ-AI-13 refusal), settled with the usage it reports
--   the outcome is unknown: settled at the estimate
--       provider_timeout, provider_unreachable (no answer or a dropped connection, which may follow a charged request; it also
--       covers a connection never made, so it may over-count, never under-count); a lease the server held that lapses or expires
--       (expire_jobs); a job the server holds that its requester cancels (cancel_inference_job) or whose requester's admission
--       ends (end_admission): the send may already be at the provider, and its own result or failure then finds the claim gone
--
-- A job requeued after a lapsed lease is sent again on a new reservation, taken at the claim; refused cap when the cap cannot cover
-- it. Member-key jobs reserve nothing (REQ-KEY-05), so for them nothing changes. Workstation jobs are unchanged.
--
-- cloud_failure_charged  the reasons above that settle; one declaration, read by cloud_fail (and pinned in the tests to the
--                        sender's list, app/src/domain/providers/index.ts)
-- cloud_fail             settles before ending the job when the reason is charged, on the job the server holds under this claim;
--                        the release in end_cloud_job_refused and fail_held_job then finds nothing reserved
-- cloud_result           settles with the answer's usage before anything else, on the job the server holds under this claim; the
--                        releases in end_cloud_job_refused and store_job_result's refusal then find nothing reserved
-- cloud_claim            a job sent before (attempts > 0) on the organization's key with nothing reserved reserves its estimate
--                        again through reserve_allowance; refused cap through end_cloud_job_refused when the cap cannot cover it
-- expire_jobs            locks the server-held jobs whose lease lapsed or expired (job rows first, then org_policy in the settle,
--                        the order cloud_result and cloud_fail keep), ends or requeues them as before, then settles them
-- cancel_inference_job   a job the server holds (claimed, no device) is settled before the cancel's release (job row, then
--                        org_policy, as cloud_result); a queued job and a workstation's are released as before (agent review H1)
-- end_admission          the person's jobs the server holds have their reservations marked settled before the jobs end refused;
--                        the job rows are locked first (the order cloud_fail and cloud_result keep: job, then reservation;
--                        review round 2 M1), then a plain update, not settle_job_reservation: end_admission holds the person's
--                        users row and reserve_allowance holds org_policy while its insert takes that row for key share (H2)
--
-- Each function is redefined from its current definition with only the anchored text changed; the block fails the migration unless
-- each anchor occurs exactly once (as 0066). AC-07 and REQ-AI-13 read otherwise and are restated by the analyst (spec-debt-DEC-323).
-- Signatures and grants are unchanged. tests/api/cloud_spend.test.ts, tests/cloud_jobs.test.ts (PGlite, one connection).

create or replace function cloud_failure_charged(p_reason text) returns boolean
language sql immutable set search_path = public as $$
  select coalesce(p_reason in ('invalid_output', 'tool_call_output', 'provider_timeout', 'provider_unreachable'), false);
$$;
revoke execute on function cloud_failure_charged(text) from public, anon, authenticated;
grant execute on function cloud_failure_charged(text) to service_role;

do $$
declare p record; v_def text;
begin
  for p in select * from (values
    (1, 'cloud_fail(uuid, uuid, text, integer, text, uuid)'::regprocedure,
     $a$  if found then
    v_refusal := cloud_job_refusal(p_job);$a$,
     $a$  if found then
    if cloud_failure_charged(p_reason) then perform settle_job_reservation(p_job, null); end if;   -- DEC-323: sent, may be charged
    v_refusal := cloud_job_refusal(p_job);$a$),
    (2, 'cloud_result(uuid, uuid, jsonb, uuid)'::regprocedure,
     $a$  if found then
    v_refusal := cloud_job_refusal(p_job);$a$,
     $a$  if found then
    perform settle_job_reservation(p_job, p_result -> 'usage');   -- DEC-323: the provider answered, so it counts, stored or refused
    v_refusal := cloud_job_refusal(p_job);$a$),
    (3, 'cloud_claim(uuid)'::regprocedure,
     $a$declare v_job inference_jobs; v_prof profiles; v_claim uuid := gen_random_uuid(); v_refusal text;$a$,
     $a$declare v_job inference_jobs; v_prof profiles; v_claim uuid := gen_random_uuid(); v_refusal text; v_resv jsonb;$a$),
    (4, 'cloud_claim(uuid)'::regprocedure,
     $a$  select * into v_prof from profiles where id = v_job.profile_id;
$a$,
     $a$  select * into v_prof from profiles where id = v_job.profile_id;
  -- DEC-323: sent before and its reservation settled when the lease lapsed: this send takes a new one, or is refused cap
  if v_job.attempts > 0 and v_job.key_source = 'organization'
     and not exists (select 1 from allowance_reservations where job_id = v_job.id and status = 'reserved') then
    v_resv := reserve_allowance(v_job.id, case when v_prof.paid then v_prof.est_cost_usd else 0 end, v_job.created_by, gen_random_uuid());
    if v_resv->>'status' = 'refused' then
      perform end_cloud_job_refused(v_job.id, 'cap');
      return jsonb_build_object('status', 'refused', 'job_id', v_job.id, 'reason', 'cap');
    end if;
  end if;
$a$),
    (5, 'expire_jobs()'::regprocedure,
     $a$declare n integer;$a$,
     $a$declare n integer; v_sent uuid[];$a$),
    (6, 'expire_jobs()'::regprocedure,
     $a$  get diagnostics n = row_count;
$a$,
     $a$  get diagnostics n = row_count;
  -- DEC-323: the server's sends whose lease lapsed or expired: sent, outcome unknown; locked before they are ended or requeued
  select coalesce(array_agg(id), '{}') into v_sent from (select id from inference_jobs
    where status = 'claimed' and device_id is null and (expires_at < now() or lease_until < now()) order by id for update) s;
$a$),
    (7, 'expire_jobs()'::regprocedure,
     $a$  update allowance_reservations r set status = 'released', amount_usd = 0
$a$,
     $a$  perform settle_job_reservation(x, null) from unnest(v_sent) x;   -- DEC-323: settled at the estimate, before the releases below
  update allowance_reservations r set status = 'released', amount_usd = 0
$a$),
    (8, 'cancel_inference_job(uuid, uuid, uuid)'::regprocedure,
     $a$  update allowance_reservations set status = 'released', amount_usd = 0 where job_id = p_job and status = 'reserved';$a$,
     $a$  if v_job.status = 'claimed' and v_job.device_id is null then perform settle_job_reservation(p_job, null); end if;   -- DEC-323: may be at the provider
  update allowance_reservations set status = 'released', amount_usd = 0 where job_id = p_job and status = 'reserved';$a$),
    (9, 'end_admission(uuid, text, uuid, uuid)'::regprocedure,
     $a$  update inference_jobs set status = 'refused', refusal_reason = 'requester_not_member'$a$,
     $a$  perform 1 from inference_jobs where created_by = p_user and status in ('queued', 'claimed') order by id for update;   -- job rows first, as cloud_fail
  update allowance_reservations r set status = 'settled'   -- DEC-323: the server's sends in flight may be at the provider
    from inference_jobs j where r.job_id = j.id and j.created_by = p_user and j.status = 'claimed' and j.device_id is null
     and r.status = 'reserved' and r.amount_usd > 0;
  update inference_jobs set status = 'refused', refusal_reason = 'requester_not_member'$a$)
  ) as t(n, fn, old, new)
  order by n
  loop
    v_def := pg_get_functiondef(p.fn);
    if (length(v_def) - length(replace(v_def, p.old, ''))) / length(p.old) <> 1 then
      raise exception '0134: anchor % not found exactly once in %', p.n, p.fn;
    end if;
    execute replace(v_def, p.old, p.new);
  end loop;
end $$;

-- Privileges: service_role only, as before (create or replace keeps them; stated, as since 0013).
revoke execute on function cloud_fail(uuid, uuid, text, integer, text, uuid), cloud_result(uuid, uuid, jsonb, uuid), cloud_claim(uuid), expire_jobs(),
  cancel_inference_job(uuid, uuid, uuid), end_admission(uuid, text, uuid, uuid) from public, anon, authenticated;
grant execute on function cloud_fail(uuid, uuid, text, integer, text, uuid), cloud_result(uuid, uuid, jsonb, uuid), cloud_claim(uuid), expire_jobs(),
  cancel_inference_job(uuid, uuid, uuid), end_admission(uuid, text, uuid, uuid) to service_role;
