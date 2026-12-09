# Questions batch 12: the extra service_role table grants on staging, 2026-12-09

Analyst session of 2026-12-09, branch `analyst/gate2-path-2026-12-09`. One question, the open item service-role-extra-grants (PRG-3213, owner the analyst, due before the next Gate 2 candidate). The question has its options, the trade-off of each and a recommendation. Stephen can answer "as recommended" or name another option.

## G. Database grants

### G1. Staging gives service_role more table privileges than the migrations declare (service-role-extra-grants)

The facts, read back by the staging guards (readback-source:cli, `sdd/records/evidence/ops/staging-0168-2026-12-09/postcheck.txt` and `guard.py` lines 87 to 90; probe-read-2.txt of `staging-probe-repair-2026-12-09`):

- The migrations declare `SELECT, INSERT, UPDATE, DELETE` on the public tables for service_role (migration 0011, default privileges), and `schema.snapshot.sql` shows only those.
- On staging, 51 public tables give service_role more: `MAINTAIN, REFERENCES, TRIGGER` on all 51, and `TRUNCATE` on 21 of them (among them `users`, `projects`, `packages`, `devices`, `pairing_codes`, `org_policy`, `profiles`). On 4 tables (`god_holders`, `independent_reviews`, `provider_key_events`, `separation_settings`) the snapshot gives service_role only `SELECT`, and staging adds the three. The tables that migration 0064 and later migrations made immutable do not give TRUNCATE.
- The cause is very probably Supabase's own default privileges for the platform's roles, not a migration of this repository. No migration revokes them.
- Stephen allowed exactly this difference for the staging pushes of 2026-12-09 (11:10 +07, PRG-3210). The guard accepts it table by table. Production was not read: it may have the same grants. The main database is at 0088 (status.py).

Why it matters: `TRUNCATE` empties a table with no row-level `DELETE` trigger and no row-level security, so the row guards of those 21 tables do not run. `TRIGGER` lets the role add a trigger to a table. `REFERENCES` lets it add a foreign key. `MAINTAIN` lets it lock, vacuum or reindex a table. The application never needs these four. The server's service key holds service_role, so a defect in the server or a leaked key gets more than the declared rights. The read-only privilege check ("privileges and RLS as expected") does not test these four privileges.

- A (recommended): one migration revokes `MAINTAIN, REFERENCES, TRIGGER, TRUNCATE` on every table in schema public from service_role, and changes the default privileges so that new tables do not give them. A test on PGlite and a staging check prove the grants equal the snapshot. The read-only privilege check then fails on any of the four. The staging guard drops its allowed difference for the grants. Before the main push, a read-only probe of production shows its grants (Stephen's word for that read, then DEC-066 for the push). Trade-off: one more migration, a staging push and, later, a main push, each under its own authorization; it ends the difference for good. A risk: if a Supabase tool runs as service_role and needs one of the four privileges, it fails; nothing in this repository does.
- B: revoke only `TRUNCATE`, the one privilege that skips the row guards, and record `MAINTAIN, REFERENCES, TRIGGER` as an accepted platform difference. Trade-off: a smaller change, but the role can still add a trigger or a foreign key, and the guards keep an allowed difference.
- C: revoke nothing. Record all four as an accepted platform difference in `sdd/plan/ops/` (the environment snapshot), keep the guards' allowed difference, and add a read-only probe of production that records its grants. Trade-off: no migration and no push, but service_role keeps rights that no migration declares and the application does not use, and each new guard must allow the difference again.

Recommendation: A. It costs one migration and its pushes, and it makes the database match what the snapshot and the privilege check say. The build is a bug fix under C-33: the migrations already declare `SELECT, INSERT, UPDATE, DELETE` for service_role, so the analyst expects no approved text to change; the implementer confirms this before the build. Who acts after the answer: the implementer writes the migration and its test; the coordinator asks Stephen for the staging push and for the read of production; Stephen authorizes each push.

Answer: A. Stephen's answer of 2026-12-09 17:38 +07, as the coordinator relayed it: "A: revoke cả 4 (Recommended)" (DEC-463). The implementer builds the migration and its test (open item service-role-revoke-migration). The staging push and the read of production each need Stephen's own word.
