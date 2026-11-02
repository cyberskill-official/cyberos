-- CyberOS SDD — schema v0, part 62: no client role reads the evidence bucket directly (agent review 6130228167, medium 2).
-- 0051 created, and 0055 rewrote, evidence_member_read on storage.objects: a signed-in member could select every object under
-- the project folder through the storage API with their own session, tombstoned objects and other members' staged-but-never-
-- bound uploads included, and no object_access_log row was written. The product never reads storage as the signed-in user:
-- the bind route measures the bytes and the access route signs a 60 s URL, both with the service role, and the access route
-- signs only after authorize_object_access has checked the live binding and current membership and logged the read
-- (src/domain/attachments.ts, src/domain/readpaths.ts). So the policy is dropped and nothing replaces it: with row-level
-- security on and no policy, authenticated and anon see no row. The service role bypasses row-level security as before.
-- tests/review4_storage_read.test.ts; tests/attachments.test.ts (the bucket test now expects no direct read).

do $do$
begin
  if to_regclass('storage.objects') is null then
    raise notice 'storage schema absent: nothing to drop';
    return;
  end if;
  execute 'drop policy if exists evidence_member_read on storage.objects';
end
$do$;
