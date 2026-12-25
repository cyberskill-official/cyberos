-- CyberOS SDD - schema v0, part 265: the gaps of the state audit of 2026-12-26 (REC state-audit-five-gaps, findings L-4 to L-7 and L-9;
-- DEC-248 clauses 1 to 4). It depends on 0241 and 0257. The number is provisional: it is taken as the next free one at merge.
--
-- patch    The bodies change by patch, so that a change of another part to the same function stays. Each anchor must be found exactly
--          the number of times that its row states, or the migration stops and changes nothing.
--
-- Rollback: this part is forward-only. To undo it, a later part patches the bodies back and drops what this part adds.

-- one replacement in one function; it stops when the anchor is not found exactly p_times. The migration drops it at its end
create function state_gaps_patch(p_fn text, p_old text, p_new text, p_times integer default 1) returns void
language plpgsql set search_path = public as $$
declare v_def text := pg_get_functiondef(p_fn::regprocedure); v_n integer := (length(v_def) - length(replace(v_def, p_old, ''))) / length(p_old);
begin
  if v_n <> p_times then raise exception '0265: the anchor "%" is found % times in %, not %', left(p_old, 80), v_n, p_fn, p_times; end if;
  execute replace(v_def, p_old, p_new);
end $$;
revoke execute on function state_gaps_patch(text, text, text, integer) from public, anon, authenticated;

-- L-4: whether a pairing code is open is decided in one place, on the clock of the database -----------------------------------------------
create function pairing_code_open(c pairing_codes) returns boolean language sql stable set search_path = public as $$
  select c.used_at is null and c.expires_at > now()
$$;
revoke execute on function pairing_code_open(pairing_codes) from public, anon, authenticated;
grant execute on function pairing_code_open(pairing_codes) to service_role;

-- the page My workstation asks this, and does not compare the times itself
create function has_open_pairing_code(p_user uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from pairing_codes c where c.user_id = p_user and pairing_code_open(c))
$$;
revoke execute on function has_open_pairing_code(uuid) from public, anon, authenticated;
grant execute on function has_open_pairing_code(uuid) to service_role;

select state_gaps_patch('pair_device(text, text, text)', 'from pairing_codes where code_sha256 = v_sha and used_at is null and expires_at > now()',
  'from pairing_codes c where c.code_sha256 = v_sha and pairing_code_open(c)', 2);
-- the export leaves an open code out, and the answer that holds its text
select state_gaps_patch('export_snapshot()', '''not (x.used_at is null and x.expires_at > now())''', '''not public.pairing_code_open(x)''');
select state_gaps_patch('export_snapshot()', '''and p.used_at is null and p.expires_at > now()))''', '''and public.pairing_code_open(p)))''');

-- L-5: during a maintenance window no job is ended, because that is a write. The view then gives each job as expire_jobs leaves it after the
-- window: a job past its end, or past its lease with its GOD act used, is expired. Another job past its lease waits again. A waiting job
-- that expire_jobs refuses is refused.
select state_gaps_patch('inference_job_view(uuid, uuid)', $a$  select count(*), max(last_seen_at) into v_devices, v_seen from devices$a$, $a$  -- outside a window expire_jobs did this above, so nothing changes here (0265)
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
-- since DB1-5. profile_enablements is the same class: profile_catalog_view reads its newest row.
alter table provider_key_events alter column at set default clock_timestamp();
alter table decisions alter column decided_at set default clock_timestamp();
alter table proofs alter column created_at set default clock_timestamp();
alter table profile_enablements alter column decided_at set default clock_timestamp();
-- the time that the answer gives is the time of the event
select state_gaps_patch('save_provider_key(uuid, uuid, text, text, text, integer, uuid, uuid, text)', $a$ -- a replacement: the old row goes in the same transaction (ADR-010 point 1)
$a$, $a$ -- a replacement: the old row goes in the same transaction (ADR-010 point 1)
  v_at := clock_timestamp();   -- after each lock, the lock of the old row included (0265)
$a$);
select state_gaps_patch('remove_provider_key(uuid, text, uuid, text, uuid, uuid, text)', $a$    perform drop_provider_keys(array[v_id], p_cause, p_actor, p_request_id);
$a$, $a$    perform drop_provider_keys(array[v_id], p_cause, p_actor, p_request_id);
    select max(e.at) into v_at from provider_key_events e where e.request_id = p_request_id and e.event = 'removed';   -- 0265
$a$);

drop function state_gaps_patch(text, text, text, integer);
