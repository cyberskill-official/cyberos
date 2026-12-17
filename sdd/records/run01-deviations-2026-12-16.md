---
id: REC-RUN01-DEV-001
kind: completion annex
date: 2026-12-16
status: the files of T-RUN01-01 to T-RUN01-04 outside their Files column, and the placement of migrations 0208 to 0210, as at ecea6d891 (impl/first-wave after PR #717); and, in the section 'PR #719' (PRG-4182), those of PR #719 (merge ec4423f24); closes the open item run01-v031-placement (PRG-4006); cited by the analyst rows that close it
derives_from: tasks v0.47 section 0 "Planned files" (tasks.md:19); tasks v0.47 section 37; revision v0.31 section 3; revision v0.33 section 3
owner: Claude (analyst per DEC-041)
---

# SDD-RUN-01: files outside the Files column, and the placement of the migrations

The approved text allows each point below as a stated deviation. Tasks v0.47 section 0 (tasks.md:19) says: "a file the task must touch beyond them is stated in the completion row's `deviations:`, never added silently". So no approved text changes. Some completion rows are pushed and stated `deviations: none` for a commit that touched a file outside the Files column. This annex states those files. The rows stay as they are (append-only), and the analyst row that cites this annex corrects them, as PRG-4023 corrected PRG-4020.

The list comes from `git log --no-merges --name-only ecea6d891` for each commit whose subject begins with the task id. It leaves out the progress and decision records. "Stated" names the row that already stated the file. "Stated here" means that this annex is the first statement.

## The placement of the migrations

- `0208_runner_stopped_runners.sql` (T-RUN01-01, 315ebc0f7, PRG-4000). Revision v0.31 section 3 says "Code changes, all in T-RUN01-03" and "No other code. No migration." The approved codes of v0.31 make `report_work_item` take the state `stopped`, and the function before 0208 did not take it, so a migration was necessary. Tasks v0.47 puts `app/supabase/migrations/*_runners.sql` in the Files of T-RUN01-01, not of T-RUN01-03, and the name of 0208 matches that pattern. So 0208 under T-RUN01-01 agrees with the approved tasks. The manifest sentence was a build note, and it does not govern after Gate 1 (the approved subject is the hashed files of tasks.md:17; the code list of v0.31 section 3 was not applied in the package commit, so the heading 'they govern after its Gate 1 verdict' does not reach it). PRG-4006 stated the point.
- `0209_runner_state_audit.sql` (T-RUN01-04, fb3f36512 and 519be7f44, PRG-4069). The fixes of the state audit at 598bb4c6f are under T-RUN01-04, whose Files are `docs/guide/**` and `sdd/records/evidence/**`. The name does not match `*_runners.sql`. Stated in PRG-4069 and in the audit record (sdd/records/evidence/run01/state-audit-598bb4c6f-2026-12-16.md, section "Files and checks of the fixes").
- `0210_heartbeat_runners.sql` (T-RUN01-01, 1386466b3, PRG-4093). Revision v0.33 section 3 puts it in T-RUN01-01 and names it to match `*_runners.sql`. Inside the Files column.
- Plan section 29 "Planned migrations" (P) names `runners.sql` and, from revision v0.33, `heartbeat_runners.sql`. It does not name 0208 or 0209. The list is marked (P), a proposed mechanism. 0208 makes `report_work_item` take a state that the approved codes of revision v0.31 name, and 0209 fixes findings of the state audit within the approved texts (PRG-4069). Neither adds a requirement.

## T-RUN01-01 (Files: `app/supabase/migrations/*_runners.sql`, `app/src/app/api/_lib.ts`, `app/src/app/api/v1/runners/**`, `app/src/app/api/v1/work-items/**`, `app/tests/api/runners.test.ts`, `app/tests/api/work_items.test.ts`)

- `app/supabase/schema.snapshot.sql`: regenerated for each migration; the schema check (`schema:check`) requires it. Stated: PRG-3882, PRG-3919, PRG-4000. Stated here: 27257781a (PRG-3889), d829bb4a3 (PRG-3892), 49bd2cd80 (PRG-3897), c191dc155 (PRG-3906), 11fb03632 (PRG-3909), 1386466b3 (PRG-4093).
- `app/src/domain/export.ts`: `SCHEMA_MIGRATION` names the newest migration; `tests/logical_export.test.ts` requires it. Stated: PRG-4023 (716006481). Stated here: 1386466b3 (PRG-4093).
- `app/src/domain/agents.ts`, `app/src/domain/god.ts`, `app/src/domain/channels.ts`, `app/src/domain/modules.ts`, `app/supabase/privilege-catalog.ts`: the declarations of the new routes, functions, refusal codes and operations (DEC-248 clause 1, REQ-GOD-05). Stated: PRG-3882 ("declarations"), PRG-3921, PRG-3928, PRG-4006. Stated here: `agents.ts` in 27257781a (PRG-3889) and 49bd2cd80 (PRG-3897); `god.ts` in d829bb4a3 (PRG-3892); `modules.ts` in 27257781a (PRG-3889); `privilege-catalog.ts` in 27257781a (PRG-3889), d829bb4a3 (PRG-3892) and 49bd2cd80 (PRG-3897).
- `app/tests/agents_declaration.test.ts`, `app/tests/god_declaration.test.ts`, `app/tests/api/paired_credentials.test.ts`, `app/tests/audit4_maintenance.test.ts`, `app/tests/api/service_device_routes.test.ts`, `app/tests/service_actor.test.ts`, `app/tests/api/approval_requests.test.ts`: tests that read a fixed list or count of declarations, routes or functions. Stated: PRG-3882 ("sweep tests"), PRG-3919, PRG-3921, PRG-3928. Stated here: `agents_declaration.test.ts` in 27257781a (PRG-3889); `god_declaration.test.ts` in d829bb4a3 (PRG-3892), 49bd2cd80 (PRG-3897) and 1386466b3 (PRG-4093).
- `app/src/app/runners/RunnerList.tsx`, `app/tests/ui/runners.test.ts`: the screen and its test follow a changed answer of the API (the write refusal, `heard_from`); these are files of T-RUN01-02. Stated: PRG-4006 (315ebc0f7). Stated here: 27257781a (PRG-3889), d829bb4a3 (PRG-3892), 1386466b3 (PRG-4093).
- `app/src/app/projects/[projectId]/discovery/[conversationId]/ContextAndRequest.tsx`, `app/src/domain/inference.ts`, `app/src/ui/outcomes.ts`, `app/tests/ui/compose_outcome.test.ts`: the words and outcome of the new refusal codes where a person sees them. Stated here: d829bb4a3 (PRG-3892).
- `AGENTS.md`, `README.md`, `app/README.md`: only the generated status block, which `sdd/tools/sdd_docs.py --write` rewrites; `status.py --check` fails when it is stale. Stated here: 1386466b3 (PRG-4093).

## T-RUN01-02 (Files: `app/src/app/runners/**`, `app/tests/ui/runners.test.ts`)

- `app/src/domain/modules.ts`, `app/tests/ui/action_inventory_added.ts`, `app/tests/ui/module_off.test.ts`: the declaration of the new screen and its operations, and the tests that list them. Stated: PRG-3883 ("modules.ts screen, inventory"), PRG-3930. Stated here: `module_off.test.ts` in 4f74850fe (PRG-3883).
- `app/src/app/projects/[projectId]/discovery/[conversationId]/ContextAndRequest.tsx`: one import merged (review L-3). Stated: PRG-3899.
- `app/cli/runner_merge.mjs`, `app/cli/runner_merge.d.mts`: the entries of the three `agent_request_` codes in MERGE_STEPS, which the screen words read (revision v0.33 section 3, DEC-248 clause 1); files of T-RUN01-03. Stated here: 7ff918d94 (PRG-4095).

## T-RUN01-03 (Files: `app/cli/**`, `app/tests/cli/cyberos_runner.test.ts`, `sdd/tools/governed_paths.py`, `sdd/tools/test_governed_paths.py`, `app/src/app/api/v1/packages/[packageId]/route.ts`, `app/tests/api/package_read.test.ts`)

- `docs/guide/runner.md`: the operator's guide follows the code of revision v0.33 (the codes of a request's end, auto-merge off at a stop); a file of T-RUN01-04. PRG-4097 named the guide sections. Stated here: ab537e634 (PRG-4097), 31ee04303 (PRG-4103).

## T-RUN01-04 (Files: `docs/guide/**`, `sdd/records/evidence/**`)

- The fixes of the state audit at 598bb4c6f change files of T-RUN01-01 to T-RUN01-03: `app/cli/runner.mjs`, `app/cli/runner.d.mts`, `app/cli/runner_merge.mjs`, `app/cli/runner_merge.d.mts`, `app/src/app/api/_lib.ts`, `app/src/app/api/v1/runners/_runners.ts`, `app/src/app/api/v1/runners/route.ts`, `app/src/app/api/v1/work-items/[workItemId]/report/route.ts`, `app/src/app/runners/RunnerList.tsx`, `app/src/app/runners/words.ts`, `app/src/domain/agents.ts`, `app/src/domain/errors.ts`, `app/src/domain/export.ts`, `app/supabase/migrations/0209_runner_state_audit.sql`, `app/supabase/schema.snapshot.sql`, `app/tests/api/runners.test.ts`, `app/tests/api/work_items.test.ts`, `app/tests/cli/cyberos_runner.test.ts`, `app/tests/ui/runners.test.ts`, and the generated status block of `AGENTS.md`, `README.md` and `app/README.md`. Stated: PRG-4069 ("T-RUN01-01 to -03 files") and the audit record, for fb3f36512 and e3ba2b984. Stated here: 519be7f44 (PRG-4075), 9d61cf337 (PRG-4078), 5f63e62b5 (PRG-4081), bd38ab7e1 (PRG-4084), which change `app/cli/runner.mjs`, `app/cli/runner.d.mts`, `app/cli/runner_merge.mjs`, `app/src/app/runners/words.ts`, `app/supabase/migrations/0209_runner_state_audit.sql` and `app/tests/cli/cyberos_runner.test.ts`.

## PR #719 (correction row PRG-4182)

PR #719 (merge ec4423f24) changed these files outside the Files column of their task:

- T-RUN01-02, 80f65993e: `app/cli/runner_merge.mjs` and `app/cli/runner_merge.d.mts`.
- T-RUN01-03, `docs/guide/runner.md`: 85bc857dd, 3405e946d, a43274352, d393a88b3 and ae7121bab.
- T-RUN01-03, `app/src/app/runners/words.ts`: a43274352, ffa8f3016 and ae7121bab.
- T-RUN01-03, `app/tests/ui/runners.test.ts`: a43274352.
- T-RUN01-03, `sdd/tools/test_status.py`: ddb71dd87 and ae7121bab.

## What stays

No file above adds a behavior that the approved texts do not state. The Gate 2 candidate of SDD-RUN-01 cites this annex with the completion rows.
