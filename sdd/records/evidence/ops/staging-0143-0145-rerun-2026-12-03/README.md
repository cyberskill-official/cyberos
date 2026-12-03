# Remote suite attempts 2 and 3 of SDD-MOD-01 at 8587c5c20, 2026-12-03 and 2026-12-04

Each file is byte for byte the file in the staging worktree. Attempt 2's files were stored under run-numbered names; the guard and its command (`command.txt`) wrote them under the names in the last column. Attempt 1 and the push are in `../staging-0143-0145-2026-12-03/`. Attempt 3's report is archived as `../../staging/8587c5c2064eecbec304e19c7558ae6b888dde33/vitest.json` (SHA-256 a05bd5da2f91..., ci/MANIFEST.md, PRG-2665).

| Attempt | Head | File | Original name |
|---|---|---|---|
| all | 8587c5c20 | `guard.py` | `guard.py` (EXPECTED_HEAD 8587c5c20) |
| all | 8587c5c20 | `command.txt` | `command.txt` (attempt 3's command line) |
| all | 8587c5c20 | `validate.txt`, `list.txt` | same names (guard validate; migration list, 0001-0145 local = remote) |
| 1 | 3fc1a2346 | `previous-vitest-e4d0bfe9a3513fbb9a60e92f859bda0d4607b3a8f75da270fad4b6ab14579477.json` | `app/tests/reports/vitest.json`, saved by this guard before attempt 2 (17 failed) |
| 2 | 8587c5c20 | `suite-run2.txt` | `suite.txt` (2 files failed, 8 tests) |
| 2 | 8587c5c20 | `suite-exit-run2.txt` | `suite-exit.txt` (exit 3) |
| 2 | 8587c5c20 | `suite-time-run2.txt` | `suite-time.txt` (2026-12-03 23:08 to 23:52 +07) |
| 2 | 8587c5c20 | `vitest-run2-6a9f7d078f1c3df5736d1a669f102136f5a0c1b58cd2bf24a2a89d0bd5794535.json` | `app/tests/reports/vitest.json`, copied after attempt 2 |
| 2 | 8587c5c20 | `previous-vitest-6a9f7d078f1c3df5736d1a669f102136f5a0c1b58cd2bf24a2a89d0bd5794535.json` | `app/tests/reports/vitest.json`, saved by this guard before attempt 3 |
| 3 | 8587c5c20 | `suite.txt` | `suite.txt` (274 files passed) |
| 3 | 8587c5c20 | `suite-exit.txt` | `suite-exit.txt` (exit 0) |
| 3 | 8587c5c20 | `suite-time.txt` | `suite-time.txt` (2026-12-04 00:01 to 00:43 +07) |

The two attempt 2 reports, `vitest-run2-6a9f7d07....json` and `previous-vitest-6a9f7d07....json`, are identical (same SHA-256, the one in their names). Both are kept: commit 170e91e4c cites `vitest-run2-<sha>.json`, and the guard wrote the other under its own name.
