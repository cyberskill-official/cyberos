-- CyberOS SDD — schema v0, part 90: the decision journal (T-PLAN02-08; plan section 3.2 "Detection and operators", DEC-011
-- "nightly decision-journal hash check", DEC-018; architecture section 2 "A `journal` table chains hashes of decision rows
-- nightly"; runbook sections 0, 1 and 3).
--
-- journal   one row per decision row (Gate 1 and Gate 2 verdicts), appended by the nightly job src/ops/journal.ts as the service
--           role: the decision row's SHA-256 over its canonical form (row_sha256), the previous entry's chain hash (prev_sha256;
--           64 zeros for the first) and chain_sha256 = SHA-256(prev_sha256 || row_sha256). The job recomputes every row hash and
--           the whole chain each night and alerts the operators on a break, so a decision row changed or removed behind its
--           trigger (decisions_immutable, 0039), or a journal rewritten, is detected and dates the pre-incident point (runbook
--           section 3 step 1). seq is assigned by the job (previous + 1); the primary key refuses a second run appending the same
--           position. decision_id carries no foreign key: a decision row that vanished is reported by the check, not hidden by
--           a refused delete. format names the hash format the entry's row_sha256 was made under (cyberos/decision/v2 hashes
--           the 14 columns of decisions as of 0077): the job verifies each entry under its own format, a projection of the
--           current row on that format's columns, and appends new entries under the current one. A migration that adds,
--           removes or changes a column of decisions must come with a new format in src/ops/journal.ts (FORMATS): until it does,
--           the job verifies the existing entries but appends nothing and raises one critical alert naming the column
--           (tests/journal.test.ts compares the current format with the table). The chain head is also stored outside the
--           database, in the Blob store (journal/heads/, never overwritten), and each run checks that the chain still passes
--           through the newest stored head (runbook section 1).
-- Immutable whatever the role: forbid_change (0016) refuses UPDATE and DELETE; TRUNCATE is revoked and refused by
-- forbid_truncate (0064), as for every table a BEFORE DELETE trigger guards (tests/review4_truncate.test.ts).
-- No function is added. Privileges: no client grant (RLS on, no policy; outside the privilege catalog, as maintenance_windows);
-- service_role SELECT and INSERT only. tests/journal.test.ts, tests/api/ops.test.ts.

create table if not exists journal (
  seq          bigint primary key check (seq >= 1),
  decision_id  uuid not null unique,
  format       text not null check (format ~ '^cyberos/decision/v[1-9][0-9]*$'),
  row_sha256   text not null check (row_sha256 ~ '^[0-9a-f]{64}$'),
  prev_sha256  text not null check (prev_sha256 ~ '^[0-9a-f]{64}$'),
  chain_sha256 text not null check (chain_sha256 ~ '^[0-9a-f]{64}$'),
  recorded_at  timestamptz not null default now()
);
alter table journal enable row level security;   -- no policy: no client reads it
revoke all on journal from public, anon, authenticated, service_role;
grant select, insert on journal to service_role;

drop trigger if exists journal_immutable on journal;
create trigger journal_immutable before update or delete on journal for each row execute function forbid_change();
drop trigger if exists journal_no_truncate on journal;
create trigger journal_no_truncate before truncate on journal for each statement execute function forbid_truncate();
