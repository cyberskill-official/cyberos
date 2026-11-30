# TEAM-03 file check at d47504bdd (T-TEAM01-08 rerun, phase close of SDD-TEAM-01)

- Commit tested: d47504bdd6c9f6018262bb21206cf3ebc4da0b0d (merge of PR #617, migration 0142). Base of the diff: e7e69ffd3, the base of the first T-TEAM01-08 run (PRG-2339, PRG-2340).
- `files.txt`: the 19 files of plan §6 row TEAM-03. `team03.diff`: `git diff e7e69ffd3 d47504bdd` over them. Nothing in them changed between 15cfe9fd5 and d47504bdd.
- Edited lines:
  - `app/tests/assessments.test.ts:150-151`: allowed, first kind (T-TEAM01-11, PRG-2492).
  - `app/tests/api/gate2.test.ts:94`, `app/tests/ui/delivery_gate2_states.test.ts:38-39, 74, 95`: help-link markup from T-DAY01-07 (ab522a819, ae891b65c; PRG-2430). Not one of the kinds row TEAM-03 allows. Stephen chose option A on 2026-11-30: they are recorded as a deviation in the Gate 2 manifest, and the open item team03-third-kind is opened (the analyst records the decision).
  - No other line.
- Runs, local mode with STAGING_DATABASE_URL unset:
  - the 19 files: 19 files, 158 passed (`team03-run.txt`, `team03-vitest.json`);
  - the team suites (tests/team_*, tests/ui/team_*, tests/db/resume_view): 14 files, 125 passed (`team-suites-run.txt`, `team-suites-vitest.json`).
- State audit: separate.
