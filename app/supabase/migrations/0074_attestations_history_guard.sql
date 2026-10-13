-- CyberOS SDD — schema v0, part 74: device_attestations rows are never deleted or rewritten (agent review 6138206684, low 4;
-- extends 0073 and 0056).
-- device_attestations is history: a row is superseded or revoked, never deleted (0029, 0031). 0073 stopped TRUNCATE, but
-- service_role kept DELETE and UPDATE of every column from 0029's `grant all`. Every UPDATE the schema's functions perform on
-- the table was inspected, and none deletes from it:
--   record_attestation (0029, 0031)   superseded_at, null to now(), on the device's current row
--   revoke_attestation (0029)         revoked_at and revoked_by, null to a value
-- (0031's one-off backfill of expires_at ran before this guard existed.) Now, as for the effective ranges of 0056:
-- - DELETE is revoked from public, anon, authenticated and service_role;
-- - a BEFORE UPDATE OR DELETE row trigger, range_end_guard('superseded_at', 'revoked_at', 'revoked_by') (0056), refuses every
--   DELETE and every UPDATE that changes another column or changes one of those three other than from null to a value, whatever
--   the role, the migration owner included. A later migration that must backfill the table disables the trigger for that one
--   statement, as 0049 did.
-- UPDATE stays granted to service_role (0056: service_role immutability is enforced by triggers, not grants). With a BEFORE
-- DELETE row trigger the table is now inside 0064's selection, whose TRUNCATE treatment 0073 already gave it.
-- tests/review6_attestations_history.test.ts.

revoke delete on device_attestations from public, anon, authenticated, service_role;
drop trigger if exists device_attestations_guard on device_attestations;
create trigger device_attestations_guard before update or delete on device_attestations
  for each row execute function range_end_guard('superseded_at', 'revoked_at', 'revoked_by');
