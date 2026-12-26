-- CyberOS SDD - schema v0, part 269: the gaps of the state audit of 2026-12-26 (sdd/records/audit-2026-12-26-five-places.md, findings L-4 to L-7 and L-9;
-- DEC-248 clauses 1 to 4). It depends on 0241, 0245, 0250, 0253 and 0257. The number is provisional: it is taken as the next free one at merge.
--
-- patch    The bodies change by patch, so that a change of another part to the same function stays. Each row states
--          how many times its anchor is in the body. When the number differs, the migration stops and changes nothing.
--
-- Rollback: this part is forward-only. To undo it, a later part patches the bodies back and drops what this part adds.

-- one replacement in one function; it stops when the anchor is not found exactly p_times. The migration drops it at its end
create function state_gaps_patch(p_fn text, p_old text, p_new text, p_times integer default 1) returns void
language plpgsql set search_path = public as $$
declare v_def text := pg_get_functiondef(p_fn::regprocedure); v_n integer := (length(v_def) - length(replace(v_def, p_old, ''))) / length(p_old);
begin
  if v_n <> p_times then raise exception '0269: the anchor "%" is found % times in %, not %', left(p_old, 80), v_n, p_fn, p_times; end if;
  execute replace(v_def, p_old, p_new);
end $$;
revoke execute on function state_gaps_patch(text, text, text, integer) from public, anon, authenticated;

-- L-4: whether a pairing code is open is decided in one place, on the clock of the database -----------------------------------------------
create function pairing_code_open(c pairing_codes) returns boolean language sql stable set search_path = public as $$
  select c.used_at is null and c.expires_at > now()
$$;
revoke execute on function pairing_code_open(pairing_codes) from public, anon, authenticated, service_role;

-- the page My workstation asks this, and does not compare the times itself
create function has_open_pairing_code(p_user uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from pairing_codes c where c.user_id = p_user and pairing_code_open(c))
$$;
revoke execute on function has_open_pairing_code(uuid) from public, anon, authenticated;
grant execute on function has_open_pairing_code(uuid) to service_role;

select state_gaps_patch('pair_device(text, text, text)', 'from pairing_codes where code_sha256 = v_sha and used_at is null and expires_at > now()',
  'from pairing_codes c where c.code_sha256 = v_sha and pairing_code_open(c)', 2);
select state_gaps_patch('end_admission_rights(uuid, uuid, text, uuid, uuid)', 'update pairing_codes set used_at = now() where user_id = p_user and used_at is null and expires_at > now()',
  'update pairing_codes c set used_at = now() where c.user_id = p_user and pairing_code_open(c)');
-- the export leaves an open code out, and the answer that holds its text
select state_gaps_patch('export_snapshot()', '''not (x.used_at is null and x.expires_at > now())''', '''not public.pairing_code_open(x)''');
select state_gaps_patch('export_snapshot()', '''and p.used_at is null and p.expires_at > now()))''', '''and public.pairing_code_open(p)))''');

-- L-5: during a maintenance window no job is ended, because that is a write. The view then gives each job as expire_jobs leaves it after the
-- window: a job past its end, or past its lease with its GOD act used, is expired. Another job past its lease waits again. A waiting job
-- that expire_jobs refuses is refused.
select state_gaps_patch('inference_job_view(uuid, uuid)', $a$  select count(*), max(last_seen_at) into v_devices, v_seen from devices$a$, $a$  -- outside a window expire_jobs did this above, so nothing changes here (0269)
  if v_job.status in ('queued', 'claimed') and v_job.expires_at < now() then v_job.status := 'expired';
  elsif v_job.status = 'claimed' and v_job.lease_until < now() then
    v_job.status := case when v_job.queue_act_id is not null then 'expired' else 'queued' end;
    if v_job.status = 'queued' then v_job.device_id := null; v_job.identity_id := null; end if;
  end if;
  if v_job.status = 'queued' then
    v_job.refusal_reason := inference_request_refusal(v_job.project_id, v_job.profile_id);
    if v_job.refusal_reason is not null then v_job.status := 'refused'; v_job.expires_at := null; end if;
  end if;
  select count(*), max(last_seen_at) into v_devices, v_seen from devices$a$);

-- L-6: "newest" is read from a time, and the writer waits for a lock first. now() is the start of the transaction, so a writer that waited
-- wrote an older time than the writer before it. clock_timestamp() is read at the insert, after the lock. installation_decisions has it
-- since DB1-5. profile_enablements is the same class: profile_catalog_view reads its newest row. proofs.created_at keeps now(): the
-- times of the approvers and of the evidence reviewers come from now() too, and counted_proof compares it with them. The newest proof is
-- read by proofs.seq. The time of the record of a proof is in a column of its own, below.
alter table provider_key_events alter column at set default clock_timestamp();
alter table decisions alter column decided_at set default clock_timestamp();
alter table profile_enablements alter column decided_at set default clock_timestamp();
-- a request that a verdict closes takes the time of the record of the verdict (0257), so it reads that time
select state_gaps_patch('approval_requests_close_by_decision()', 'closed_at = now()', 'closed_at = new.decided_at');
-- a decided version counts only a proof that was recorded by the time of its decision (0220). record_proof waits for the coverage lock that
-- gate2_accept holds. So a proof whose transaction starts before the decision can be recorded after it, and created_at does not show that.
-- An old proof takes created_at, so an old decision counts the same proofs as before. The triggers are off only for that one update.
alter table proofs add column recorded_at timestamptz;
alter table proofs disable trigger user;
update proofs set recorded_at = created_at;
alter table proofs enable trigger user;
alter table proofs alter column recorded_at set default clock_timestamp(), alter column recorded_at set not null;
select state_gaps_patch('counted_proof(uuid, uuid)', 'pf.created_at <= v_decided', 'pf.recorded_at <= v_decided', 2);
select state_gaps_patch('counted_proof(uuid, uuid)', 'x.created_at <= v_decided', 'x.recorded_at <= v_decided');
-- the time that the answer gives is the time of the event
select state_gaps_patch('save_provider_key(uuid, uuid, text, text, text, integer, uuid, uuid, text)', $a$ -- a replacement: the old row goes in the same transaction (ADR-010 point 1)
$a$, $a$ -- a replacement: the old row goes in the same transaction (ADR-010 point 1)
  v_at := clock_timestamp();   -- after each lock, the lock of the old row included (0269)
$a$);
select state_gaps_patch('remove_provider_key(uuid, text, uuid, text, uuid, uuid, text)', $a$    perform drop_provider_keys(array[v_id], p_cause, p_actor, p_request_id);
$a$, $a$    perform drop_provider_keys(array[v_id], p_cause, p_actor, p_request_id);
    select max(e.at) into v_at from provider_key_events e where e.request_id = p_request_id and e.event = 'removed';   -- 0269
$a$);

-- L-7: a state and the columns that belong to it agree. One constraint for each table, as work_items_held and god_acts_decided. A row of an
-- old form gets the value that its own record gives, and no value is made up. Each constraint is valid, because a restore writes each row
-- again and PostgreSQL checks also a NOT VALID constraint then. So a constraint accepts the empty value of a row that has no record of it.
-- a job that expires has its end time, as each other job that ended after it waited
select state_gaps_patch('expire_jobs()', $a$set status = 'expired',
$a$, $a$set status = 'expired', completed_at = now(),
$a$);
select state_gaps_patch('expire_jobs()', $a$set status = 'expired', lease_until = null, claim_id = null,
$a$, $a$set status = 'expired', completed_at = now(), lease_until = null, claim_id = null,
$a$, 2);
-- before 0030 an expired job kept its lease; each expiry since 0030 has its time in the last entry of `availability`
update inference_jobs set lease_until = null, claim_id = null,
       completed_at = coalesce(completed_at, (availability -> -1 ->> 'at')::timestamptz, expires_at) where status = 'expired';
alter table inference_jobs add constraint inference_jobs_state_columns check (
  (status = 'claimed') = (lease_until is not null) and (status <> 'claimed' or claim_id is not null)
  and (claim_id is null or status in ('claimed', 'completed', 'failed'))
  and (status = 'refused') = (refusal_reason is not null) and (status = 'cancelled') = (cancelled_at is not null)
  and (status = 'failed') = (failure is not null)
  and case when status in ('completed', 'expired', 'failed') then completed_at is not null
           when status = 'refused' then true   -- empty: refused at its creation, so created_at is the time
           else completed_at is null end);
-- a retraction before 0085 that is in no log keeps an empty time ("not recorded"). set_assumption_status writes the time of a new one
alter table assumptions add constraint assumptions_retracted check (retracted_at is null or status = 'retracted');
alter table object_uploads add constraint object_uploads_bound check ((status = 'bound') = (bound_at is not null));
alter table proposals add constraint proposals_applied check ((status = 'applied') = (applied_version is not null));
alter table lessons add constraint lessons_adopted check ((status = 'adopted-in-revision') = (adopted_in is not null));
alter table work_items add constraint work_items_closed check ((state in ('done', 'stopped')) = (closed_by is not null));
alter table device_attestations add constraint device_attestations_revoked check ((revoked_at is null) = (revoked_by is null));

-- L-9: a paired workstation names who revoked it, as an attestation and a paired credential do: the person, or the actor of the end of the
-- admission. A row from before this part takes the actor from the log: the entry of revoke_device, or the entry of end_admission of the same
-- time. A row with no such entry keeps an empty value ("not recorded"). revoke_device and end_admission_rights (0245) write the person of a new one.
alter table devices add column revoked_by uuid references users(id);
update devices d set revoked_by = coalesce(
         (select l.actor_id from request_log l where l.operation = 'revoke_device' and l.response ->> 'device_id' = d.id::text
             and l.response ->> 'status' = 'revoked' order by l.created_at limit 1),
         -- the end of the admission: its log entry has the time of its transaction, as the row has
         (select l.actor_id from request_log l where l.operation = 'end_admission' and l.response ->> 'user_id' = d.user_id::text
             and l.response ->> 'status' = 'ended' and l.created_at = d.revoked_at limit 1))
 where d.revoked_at is not null;
alter table devices add constraint devices_revoked check (revoked_by is null or revoked_at is not null);
select state_gaps_patch('revoke_device(uuid, uuid, uuid)', 'update devices set revoked_at = now() where id = p_device', 'update devices set revoked_at = now(), revoked_by = p_actor where id = p_device');
select state_gaps_patch('end_admission_rights(uuid, uuid, text, uuid, uuid)', 'update devices set revoked_at = now() where user_id = p_user', 'update devices set revoked_at = now(), revoked_by = p_actor where user_id = p_user');

drop function state_gaps_patch(text, text, text, integer);
