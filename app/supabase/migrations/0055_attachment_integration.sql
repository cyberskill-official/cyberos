-- CyberOS SDD — schema v0, part 55: the attachment path (0051, REC-AUDIT-004 F-052, DEC-120) brought in line with the
-- database fixes written beside it (0036 F-033, 0047 F-037). The two branches were built in parallel from one base, so 0051
-- carried its own replay and called is_current_member(uuid, uuid) from a policy:
-- 1. attachment_replay read request_log by request id itself; it now answers through replay(request id, operation, actor),
--    the one scoped replay 0036 left, so no function reads request_log by request id alone (tests/replay_scope.test.ts).
-- 2. the evidence bucket's read policy evaluated is_current_member(<project>, auth.uid()) as the signed-in role, which 0047
--    took EXECUTE away from; it now uses is_member_here(<project>), the same predicate bound to the session
--    (tests/attachments.test.ts, the private bucket and its membership policies).

create or replace function attachment_replay(p_request_id uuid, p_actor uuid, p_op text) returns jsonb
language sql stable security definer set search_path = public as $$
  select replay(p_request_id, p_op, p_actor)
$$;

do $do$
begin
  if to_regclass('storage.objects') is null then
    raise notice 'storage schema absent: policy skipped';
    return;
  end if;
  execute 'drop policy if exists evidence_member_read on storage.objects';
  execute $p$create policy evidence_member_read on storage.objects for select to authenticated using (
    bucket_id = 'evidence'
    and (storage.foldername(name))[1] = 'evidence'
    and case when (storage.foldername(name))[2] ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
             then public.is_member_here(((storage.foldername(name))[2])::uuid) else false end)$p$;
end
$do$;
