-- CyberOS SDD — schema v0, part 161: the cron sweep also takes a server send whose lease lapsed (REQ-KEY-11, AC-75; ADR-010
-- point 5; DEC-323; REC-AUDIT-006 DB1-2). Provisional number: the merge slot gives the final one (docs/guide/agent.md, rule 5).
--
-- Before: in an installation with no workstation, a server send that stopped after cloud_claim (the function timed out or was
-- stopped) left its job 'claimed' with lease_until in the past. Only expire_jobs requeues such a job, and only connector_claim,
-- cloud_claim, inference_job_view and set_profile_enabled run it. cloud_queued_jobs listed queued jobs only, so with no other
-- queued cloud job the sweep never called cloud_claim, and the job stayed held until someone opened it. Meanwhile the
-- one-request-per-conversation trigger counted it as in flight until it expired (DEC-248 clause 3: the connector and view paths
-- had a sweep, the server-send path had none).
--
-- cloud_queued_jobs(limit): also lists the cloud jobs that the server holds (device_id and identity_id null) and whose lease
-- lapsed. It lists them with the queued ones, oldest first. The sweep calls cloud_claim for each id. cloud_claim runs expire_jobs
-- first. expire_jobs requeues the job, or ends it if it expired. Then cloud_claim claims the job as attempt n + 1, with a new
-- reservation when DEC-323 asks for one. So the sweep runs expire_jobs through the write function that it already calls.
-- cloud_queued_jobs stays a STABLE read, as god.ts classifies it. In maintenance cloud_claim refuses before expire_jobs, as before.
-- The signature and the grants do not change.
-- tests/cloud_jobs.test.ts.

create or replace function cloud_queued_jobs(p_limit integer) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(id order by created_at), '[]'::jsonb) from (
    select j.id, j.created_at from inference_jobs j join profiles p on p.id = j.profile_id
     where p.route_class = 'cloud'
       and ((j.status = 'queued' and j.expires_at > now())
            -- the server's send whose lease lapsed: cloud_claim's expire_jobs requeues or ends it (DEC-323)
            or (j.status = 'claimed' and j.device_id is null and j.identity_id is null and j.lease_until < now()))
     order by j.created_at limit greatest(0, least(coalesce(p_limit, 50), 500))) q;
$$;
revoke execute on function cloud_queued_jobs(integer) from public, anon, authenticated;
grant execute on function cloud_queued_jobs(integer) to service_role;
