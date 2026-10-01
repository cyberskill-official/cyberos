# Check evidence

`npm test` writes `vitest.json` here (ignored by git). Summaries are reported in `sdd/records/progress.md` PRG rows
with the commit hash they were run at. PGlite runs are single-connection: AC-08 "parallel" saves are serialised
by the database; the true concurrent race (parallel API calls against a Supabase branch) is a pending check.
