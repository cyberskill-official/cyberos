# Staging push of migrations 0174 to 0239, and the full remote suite

Run on 2026-12-26 (+07) at commit `baa9092573df208c57647a46eaa5a47ffb023c8a` (the merge of pull request 739, which is in main). The folder has the date of the guard, 2026-12-25. Staging went from 173 to 239 applied migrations in one push of 66 files.

## Ground

- DEC-464 with DEC-575 authorizes pushes to staging in advance, until the last Gate 2 of SDD, on four conditions. The migrations are merged. The guard has an independent review with 0 high and 0 medium findings. The run stops at a wrong state. The coordinator reports the result to Stephen.
- DEC-588: no backup of staging before this push.
- DEC-587: the agent runs the full remote suite after the push and reports to Stephen.
- The guard is `guard.py`, SHA-256 `9c18218c41e90e9ccd24b2caeb8029ccf1a9d40d490523c3436fb7fad9b6bff5`. Its last review was at commit `790b6694656777b21082a95c048f15bdd37e0427` of the branch impl/staging-push-0239, with 0 high, 0 medium and 0 low findings. `container-test.txt` shows its test on a local container: 91 checks, all passed.
- Before the run, the migrations of main (`132c5c16a318a13eecdee773c8b49ce3623a6d95`) and of the pinned commit were the same git tree, `8a73e072bb80119d7a6a32364a56711e33ed4c80`.

## Steps

The time is the end of the step, in +07.

| Step | End | Exit | Result | Run by |
|---|---|---|---|---|
| merge-check | before 00:01:19 | 0 | the pinned commit is on main | the guard's agent |
| once | 00:31:43 | 0 | 265 locked packages, with a changed registry (below) | the guard's agent |
| validate | 00:31:59 | 0 | the pins of the commit, the files, the CLI and the address (`validate.txt`) | the guard's agent |
| list | 00:32:09 | 0 | staging holds 0001 to 0173 (`list.txt`) | the guard's agent |
| dry-run | 00:32:54 | 0 | the state "before", and exactly the 66 pinned files (`dry-run.txt`) | the guard's agent |
| push | 00:43:12 | 0 | `PUSHED: staging holds 0001 to 0239`, the state "fresh" (`push.txt`) | the coordinator |
| postcheck | 00:43:57 | 0 | the state "fresh" (`postcheck.txt`) | the coordinator |
| readonly | 00:44:05 | 0 | `RESULT: privileges and RLS as expected` (`readonly.txt`) | the coordinator |
| suite | 03:17 | 3 | stop S21: 4841 tests passed, 20 failed, 102 not run; the state after it is "tested" (`suite.txt`) | the coordinator |

Facts of the push:

- The GOD record held 428 entries before and after the push. Its chain was whole.
- No live GOD holding existed. No table of `public` had a row for a person, a project or a credential.
- `module_core_writers` went from 5 to 9 rows. The migrations write these rows.
- The schema agrees with the snapshot of the commit. The only differences are the function `rls_auto_enable` of Supabase and the count in the title.
- After the push no installation row, no entitlement key and no entitlement file existed.

## Differences from command.txt

1. **The registry of "once".** The reviewed line used JFrog (`https://cyberskill.jfrog.io/artifactory/api/npm/npm-virtual/`). That line ran first and ended with E409, because the server is not active. It installed nothing. Stephen then ended the use of JFrog on 2026-12-26 ("tôi không muốn dùng jfrog nữa", I do not want to use JFrog any more; DEC-597). The line that ran is `npm ci --registry https://registry.npmjs.org/ --userconfig /dev/null`. The lock file did not change, and each installed package has the version of the lock file. The lock file has an integrity value for 244 of the 265 installed packages. For the other 21, nothing compared the content (`once.txt`). `command.txt` in this folder has the new line. The reviewed text has SHA-256 `eaca81d0078a3bd5221feca9223995060e6022e6eaf22836340a19c6928d77f5`. It is the first commit of this folder.
2. **Who ran the push.** The auto mode of Claude Code refused the push of the guard's agent, before the command started ("Destructive or Unwanted Actions"). The agent made one attempt, tried no other form and reported it. The coordinator then asked Stephen in the chat and named the push of 0174 to 0239 to staging and the full suite on it. Stephen answered "đồng ý" (I agree) at 00:41:07 (+07). The question stood in the chat from 00:34:37. The coordinator ran the lines of the reviewed `command.txt` unchanged, from push to suite.

## The suite

The run took from 00:49 to 03:16 and ended with stop S21: 391 files, 4841 tests passed, 20 failed, 102 not run. Two failures are the known faults. The other 18 are new. The analysis gives a test or harness cause for all 18. The container shows each cause. For the first owner test, the staging log does not confirm it. The analysis found no product fault, no wrong grant and no fault of a migration.

The proofs ran on 2026-12-26 on a local PostgreSQL 17 container at the pinned commit, with migrations 0001 to 0239. A delay proxy gave each trip to the database 48 ms or 126 ms. No proof used staging. `analysis.txt` has the result lines, the probe and the proxy.

| Failed test | Error text | Verdict |
|---|---|---|
| `api/export_freshness`: configured: 503 with export fail ... | the answer also has `"schema": "ok"` | known |
| `mirror`: a database call that does not answer within its timeout ... | Expected `mirror_parity_last ...`, received `maintenance_guard did not answer within 30000 ms` | known |
| `first_owner`: the second handover waits for the first's open transaction ... | `hand_over_org_admin did not wait for the other handover: no lock orders them` | A |
| `first_owner`: the recovered sign-in and a handover at once ... | expected `god:not_owner`, got `core:owner_lock_busy` | A |
| `first_owner`: B's first sign-in waits for A's open transaction ... | `core:owner_lock_busy` | A |
| `cli/cyberos_runner`: M-2: a review session that runs longer than the lease ... | timed out in 60000 ms | B |
| `cli/cyberos_runner`: a git failure before the review session is tried again ... | timed out in 60000 ms | B |
| `api/paired_credentials`: every approval function refuses each channel but session ... | timed out in 60000 ms | B |
| `ui/package_revision_screens`: a paused package in another stage ... | timed out in 60000 ms | B |
| `ui/package_revision_screens`: two open findings: a GOD holder who is not the approver ... | timed out in 60000 ms | B |
| `ui/package_revision_screens`: the person who raised a finding and is no longer a member ... | timed out in 60000 ms | B |
| `ui/package_revision_screens`: an out-of-date draft ... | timed out in 60000 ms | B |
| `ui/plain_language`: project, package, revision, delivery and administration pages ... | timed out in 60000 ms | B |
| `cli/cyberos_runner`: runner-checkout-attributes: the same when the worktree starts from the runner's branch ... | expected 401 to be 200 | C |
| `cli/cyberos_runner`: runner-review-folder-attributes: the merge of a moved base ... | expected 401 to be 200 | C |
| `ui/package_revision_screens`: a finding on an older text stops nothing | expected [] to deeply equal ['decide'] | C |
| `ui/package_revision_screens`: two findings of a person who left ... | Connection terminated | C |
| `ui/package_revision_screens`: a GOD holder who is a member and can record the verdict ... | permission denied for table god_holders | C |
| `ui/package_revision_screens`: a draft complete that can be decided by a readiness override ... | permission denied for function god_subject_sha256 | C |
| `ui/package_revision_screens`: a draft with readiness blockers that can be decided by a readiness override ... | permission denied for function god_subject_sha256 | C |

**A: the test expects one of two correct answers.** The second call waits for the owner lock for 800 ms (migration 0231). After that it is refused with core:owner_lock_busy. A slow trip keeps the first call open for longer than 800 ms.

- The three tests pass with no delay and at 48 ms. At 126 ms the same three fail, and only these, when the file runs alone on its own database.
- One earlier run at 126 ms had a fourth failure, "the configured person's two callbacks race". The race probe used the same database at that time. In the run alone this test passes.
- On the container all three fail with "did not wait for ...". On staging the first one has this text, and the other two show core:owner_lock_busy. The text depends on the moment at which the test looks.
- A probe held the first handover open for 0 to 3000 ms, 5 times for each of 7 lengths. The second call always waited. It got god:not_owner up to 700 ms, and core:owner_lock_busy from 900 ms. It never moved the role, and one owner stayed.
- For the first test in the table, the staging log does not hold the final answer of the second call. So its cause on staging is very probable, not proved.
- The log also has one unhandled error, core:owner_lock_busy. It comes from the call `first_owner` in the third test.

**B: the test needs more than 60 seconds at this trip time.** With a long limit all eight pass at 48 ms:

| Test | At 48 ms | At 126 ms |
|---|---|---|
| M-2: a review session that runs longer than the lease | 221 s | no end in 600 s |
| a git failure before the review session | 89 s | 201 s |
| every approval function refuses each channel but session | 61 s | over 60 s |
| an out-of-date draft | 47 s | 117 s |
| two open findings | 34 s | 83 s |
| the person who raised a finding and is no longer a member | 26 s | 63 s |
| a paused package in another stage | 26 s | 63 s |
| project, package, revision, delivery and administration pages | 25 s | over 60 s |

- So the first two cannot pass the limit of 60 seconds at the usual speed of staging, and the third is at the limit. The other five fail only when the trips are slow.
- The test M-2 sends a heartbeat each 100 ms and does not wait for its answer. The answers take longer, so the calls pile up. The product sends one each 60 seconds.
- In the approvals test each refused call closes its connection, and the next call opens a new one.

**C: a result of a time-out before it.** Vitest does not stop a test that timed out. That test goes on and changes the shared connection, its role and the signed-in person of the next test.

- With a limit of 45 or 60 seconds at 126 ms, all five kinds of error text came back on the container, which has only the grants of the migrations.
- With a limit of 600 seconds at 126 ms, all 19 tests of `package_revision_screens` pass. The two runner tests of this table pass with that limit at 48 ms and at 126 ms, when the test M-2 does not run before them at 126 ms.

**The speed of staging in this run is an estimate.** Nobody measured a trip on staging. The time of a test on staging, minus its time with no distance, was divided by its number of calls to the database. The number of calls comes from the container, for eight files (`analysis.txt`, part 3). This gives about 45 ms for one trip in most of these files, and about 130 to 150 ms in some periods. In `api/god_check` it changed from 46 to 127 ms at about 01:26, in the middle of the file. It was slow in the counted files that ran at 01:34 to 01:37 and at 02:11 to 02:23. At 02:41 it was about 45 ms, a few minutes after a high load of the Mac (103 to 126 at 02:35). So the load is not a likely cause. But no load is written down for the slow periods, and their cause is not known.

**The smallest fixes**

1. `app/vitest.config.mts`: a time limit of 300 seconds when `STAGING_DATABASE_URL` is set. This one line is for B and C.
2. The test M-2: a longer time between heartbeats in the remote mode, with a longer review session and lease.
3. The three owner tests: read the final answer of the second call, accept god:not_owner or core:owner_lock_busy, and check that one owner stays.
4. The two known faults: the fixes `14b8aa945`, `0c90714f4` and `08b603c0b` are on main. They came after the pinned commit.

Two faults of tests were known before the run, and both compare as equal only when the test name and the error text agree:

- `tests/api/export_freshness.test.ts`, "configured: 503 with export fail ...". The assertion does not expect the check `schema`, which the answer has.
- `tests/mirror.test.ts`, "a database call that does not answer within its timeout fails the sweep". It gets "maintenance_guard did not answer ..." and expects "mirror_parity_last ...".

## What the suite left on staging

The guard read staging after the suite, in a read-only session (the end of `suite.txt`). The result is the state "tested".

- `god_record` has 1002 entries: 362 acts, 470 grants, 164 revocations, 3 corrections and 3 credentials. It had 428 before the suite. The chain is whole. The tests cannot remove these entries.
- There is no live GOD holding.
- One installation row, one entitlement key of the release `test` and one entitlement file stay. SDD is entitled. The guard does not read the switch of the module.
- 4 people, 1 project, 3 memberships, 1 approver assignment, 1 owner of the organization, 1 organization policy, 1 device, 1 pairing code, 1 pairing failure and 1 request log entry stay from the last test files.
- 4 module events, 9 rows of `module_core_writers` and 64 rows of `module_record_kinds` are there.
- The schema agrees with the snapshot, with the same two permitted differences as before the suite.

The next guard of staging meets this state, and not an empty one. It must accept 1002 or more entries of `god_record` with a whole chain, and the test rows.

`leftovers.sql` holds count queries that split these rows into live and ended ones. Nobody ran them on staging. They print no name, address, hash or token.

## Files

- `command.txt`, `guard.py`, `STOPS.md`, `make_pins.py`, `guard_container_test.py`, `container-test.txt`: the run order, the guard and its proof.
- `analysis.txt`: the proofs of the section "The suite".
- `<step>.txt` and `<step>-exit.txt`: the output and the exit of each step. `once.txt` states the change of "once".
- The report of the suite, `suite-vitest-7926bc61.json`, is in `sdd/records/evidence/staging/baa9092573df208c57647a46eaa5a47ffb023c8a/vitest.json`. Its SHA-256 is `7926bc613624b68b80bb9e7493d70e208bf1695fc0f6456e5380a3296b04d825`.
