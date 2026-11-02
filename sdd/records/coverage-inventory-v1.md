# Coverage inventory v1 (first Gate 2, DEC-200)

The recorded coverage inventory the first Gate 2 cites for its generated-scope statement (AC-42): **not applicable**. Its version is the SHA-256 of this file. It replaces nothing in the product; the product's own inventory (REQ-SRC-03) takes over at T-SETUP01-02. Prepared by the implementer session of T-READY01-01 (Claude, coding agent); it is a record, not an assessment.

- Candidate: `impl/first-wave` at `3a378eed33cba129c045042458820b954b64a42e`, app tree `090c16baa36c9b42cf798fdaddbd814c113f7cff`.
- Generated scope means a unit produced under a frozen generation contract with a run manifest and an independently assessed proof (REQ-SRC-01, AC-42). No unit of the candidate is one.

| Unit | What it is | Files | How it was produced | Demonstrated generated scope |
|---|---|---|---|---|
| `app/src/app` | routes and pages (Next.js) | 115 | authored in sessions, no generation contract | no |
| `app/src/ui` | GUI components | 13 | authored in sessions, no generation contract | no |
| `app/src/domain` | domain operations | 21 | authored in sessions, no generation contract | no |
| `app/src/db` | database access | 2 | authored in sessions, no generation contract | no |
| `app/src/adapters` | toolkit adapters | 7 | authored in sessions, no generation contract | no |
| `app/src/handoff` | agent handoff | 2 | authored in sessions, no generation contract | no |
| `app/src/security` | security headers and checks | 1 | authored in sessions, no generation contract | no |
| `app/src/ops` | operations jobs | 4 | authored in sessions, no generation contract | no |
| `app/src/config` | installation configuration | 1 | authored in sessions, no generation contract | no |
| `app/src/middleware.ts` | request middleware | 1 | authored in sessions, no generation contract | no |
| `app/supabase/migrations` | schema migrations | 97 | authored in sessions, no generation contract | no |
| `app/connector` | AI connector | 12 | authored in sessions, no generation contract | no |
| `app/installer` | installer | 33 | authored in sessions, no generation contract | no |
| `app/scripts` | scripts | 9 | authored in sessions, no generation contract | no |
| `app/tests` | Vitest tests | 155 | authored in sessions, no generation contract | no |
| `app/e2e` | Playwright tests | 14 | authored in sessions, no generation contract | no |

Notes:
- `app/supabase/schema.snapshot.sql` is derived from the migrations by `app/scripts/schema-snapshot.mjs` and checked by CI; it is a check artefact, not generated scope.
- `app/generation/gen-draft-v1.md` is a draft recipe for the discovery-draft proof slice. No generation contract has been frozen from it and no run or proof exists; the slice proof is T-SOURCE01-03/04, after this gate. The slice's code in `app/src` was authored in sessions like the rest.
