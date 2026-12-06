-- CyberOS SDD — schema v0, part 154: two lows of the second state-machine audit (REC-AUDIT-006 DB1-5, DB1-7). Provisional number:
-- the merge slot gives the final one (docs/guide/agent.md, rule 5).
--
-- DB1-5. member_keys_allowed reads the latest member-key decision of a profile by decided_at. The default of decided_at is now(),
-- which is the start of the transaction. set_member_keys locks the profile row before it inserts. But a transaction that started
-- first and waited for that lock inserted the older time. So two opposite calls could invert, and the later commit lost. A trigger
-- now gives a member-key decision (member-keys-allowed, member-keys-withdrawn) the time of its insert, clock_timestamp(). That time
-- comes after the lock.
-- The other methods keep now(): a handover or an owner recovery records its decision and its other rows at one time
-- (tests/first_owner.test.ts holds them equal). The restore loads with session_replication_role = replica, so the trigger does
-- not fire there and a restored decision keeps its time. set_member_keys (last defined in 0151) is not changed.
--
-- DB1-7. expire_jobs ended a queued job refused (REQ-AI-13, 0105) with no completed_at, while the other paths that end a queued or
-- held job refused set it (end_cloud_job_refused, end_admission, the connector's refusal). It now sets completed_at = now() there.
-- The body is 0147's with that one change. tests/provider_keys.test.ts (DB1-5), tests/cloud_jobs.test.ts (DB1-7).

create or replace function installation_decisions_member_keys_time() returns trigger
language plpgsql set search_path = public as $$
begin
  new.decided_at := clock_timestamp();   -- after the profile lock that set_member_keys takes (REC-AUDIT-006 DB1-5)
  return new;
end $$;
revoke execute on function installation_decisions_member_keys_time() from public, anon, authenticated;
create trigger installation_decisions_member_keys_time before insert on installation_decisions
  for each row when (new.method in ('member-keys-allowed', 'member-keys-withdrawn')) execute function installation_decisions_member_keys_time();

create or replace function expire_jobs() returns integer
language plpgsql security definer set search_path = public as $$
declare n integer; v_sent uuid[];
begin
  perform maintenance_guard();
  update inference_jobs set status = 'expired',
         availability = availability || jsonb_build_array(jsonb_build_object('at', now(), 'event', 'expired_waiting',
           'detail', case when exists (select 1 from profiles p where p.id = profile_id and p.route_class = 'cloud')
                            then 'the server did not send the job before it expired'
                          when exists (select 1 from users u where u.id = created_by and u.kind = 'service')
                            then 'the agent identity did not claim the job before it expired'
                          else 'no paired workstation took the job before it expired' end))
   where status = 'queued' and expires_at < now();
  get diagnostics n = row_count;
  -- DEC-323: the server's sends whose lease lapsed or expired: sent, outcome unknown; locked before they are ended or requeued
  select coalesce(array_agg(id), '{}') into v_sent from (select id from inference_jobs
    where status = 'claimed' and device_id is null and identity_id is null and (expires_at < now() or lease_until < now()) order by id for update) s;
  update inference_jobs set status = 'expired', lease_until = null, claim_id = null,
         availability = availability || jsonb_build_array(jsonb_build_object('at', now(), 'event', 'expired_running', 'device_id', device_id,
           'detail', case when device_id is not null then 'the job expired while a workstation held it'
                          when identity_id is not null then 'the job expired while the agent identity held it'
                          else 'the job expired while the server held it' end)
           || case when identity_id is not null then jsonb_build_object('identity_id', identity_id) else '{}'::jsonb end)
   where status = 'claimed' and expires_at < now();
  update inference_jobs set status = 'queued', device_id = null, identity_id = null, lease_until = null, claim_id = null,
         availability = availability || jsonb_build_array(jsonb_build_object('at', now(), 'event', 'lease_lapsed', 'device_id', device_id,
           'detail', case when device_id is not null then 'the workstation stopped renewing its lease (asleep, disconnected, runtime unloaded or stopped)'
                          when identity_id is not null then 'the agent identity stopped renewing its lease; the job waits for its next claim'
                          else 'the server''s send ended without a result (stopped or timed out); the job waits for the next send' end)
           || case when identity_id is not null then jsonb_build_object('identity_id', identity_id) else '{}'::jsonb end)
   where status = 'claimed' and lease_until < now() and expires_at >= now();
  update inference_jobs set status = 'refused', refusal_reason = inference_request_refusal(project_id, profile_id), expires_at = null, completed_at = now()
   where status = 'queued' and inference_request_refusal(project_id, profile_id) is not null;   -- REQ-AI-13: ended, never handed out (0105)
  perform settle_job_reservation(x, null) from unnest(v_sent) x;   -- DEC-323: settled at the estimate, before the releases below
  update allowance_reservations r set status = 'released', amount_usd = 0
    from inference_jobs j where r.job_id = j.id and j.status in ('expired', 'refused') and r.status = 'reserved';
  perform settle_job_reservation(j.id, j.result -> 'usage') from inference_jobs j       -- completed before 0058 (F-094)
    where j.status = 'completed' and exists (select 1 from allowance_reservations r where r.job_id = j.id and r.status = 'reserved');
  return n;
end $$;
revoke execute on function expire_jobs() from public, anon, authenticated;
grant execute on function expire_jobs() to service_role;
