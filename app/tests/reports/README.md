# Check evidence

`npm test` writes `vitest.json` here (ignored by git). Summaries are reported in `sdd/records/progress.md` PRG rows with the commit hash they were run at.

Each run overwrites `vitest.json`, so a report that a row or a Gate 2 record cites is archived byte-exact under `sdd/records/evidence/` with `sdd/tools/archive_evidence.py archive --kind ci|staging ...` before the next run, and the row cites its `report-sha256:` (ADR-007 section 8).

Concurrency: PGlite runs are single-connection, so AC-08 "parallel" saves and AC-18 double approvals are serialised by the database there. In remote mode (`STAGING_DATABASE_URL`, `tests/db.ts` opens a pg pool of up to 8 connections) the same tests race on separate connections against the staging branch: first run in PRG-051 (resolves AC-08-parallel and AC-18-parallel), stored for example as the staging report of 9f2b8f97 (PRG-291, row in `sdd/records/evidence/ci/MANIFEST.md`).
