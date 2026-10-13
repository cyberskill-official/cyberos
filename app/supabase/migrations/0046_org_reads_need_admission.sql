-- CyberOS SDD — schema v0, part 46: the organization policy and the profile catalog are read only by admitted users (REC-AUDIT-004
-- F-035, C-33 bug path under DEC-121; AC-02: unadmitted users are denied protected records through direct requests; REQ-ACC-01:
-- admission is separate from authentication; C-07). Replaces the read policies of org_policy and profiles (0005).
-- Both policies were `auth.uid() is not null`, so a workspace account that had signed in (the auth callback creates its users row)
-- but was never admitted read the spending cap and the inference profile catalog through the Data API with its session. Each policy
-- now requires the caller's own users row to be admitted. The predicate reads users under that table's own self-read policy
-- (users_self_read, 0001), so it needs no new grant: the privilege catalog is unchanged. The spec sentence stating the rule goes
-- into revision v0.8 (DEC-121, token v08-audit4-gaps). tests/audit4_reads.test.ts (F-035).

drop policy if exists org_policy_read on org_policy;
create policy org_policy_read on org_policy for select
  using (exists (select 1 from users u where u.id = auth.uid() and u.admitted_at is not null));
drop policy if exists profiles_read on profiles;
create policy profiles_read on profiles for select
  using (exists (select 1 from users u where u.id = auth.uid() and u.admitted_at is not null));
