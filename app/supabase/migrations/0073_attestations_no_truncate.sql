-- CyberOS SDD — schema v0, part 73: no role truncates device_attestations (agent review 6131483403, low 7; extends 0064).
-- device_attestations is history: a row is superseded or revoked, never deleted (0029, 0031). It has no BEFORE DELETE row
-- guard, so 0064's selection skipped it, and service_role kept TRUNCATE from 0029's `grant all`. Now, as for the tables
-- of 0064: TRUNCATE is revoked from public, anon, authenticated and service_role, and the BEFORE TRUNCATE statement trigger
-- forbid_truncate() (0064) refuses it whatever the role, with 0064's one exemption (the staging suite's reset as the
-- migration role with cyberos.staging_reset on). Row updates are unchanged: record_attestation and revoke_attestation still
-- set superseded_at and revoked_at. deliveries also keeps TRUNCATE, but a cascade from it is refused by privilege before
-- it reaches a guarded table (review 6131483403), so it is not changed here. tests/review5_attestations_truncate.test.ts.

revoke truncate on device_attestations from public, anon, authenticated, service_role;
drop trigger if exists device_attestations_no_truncate on device_attestations;
create trigger device_attestations_no_truncate before truncate on device_attestations
  for each statement execute function forbid_truncate();
