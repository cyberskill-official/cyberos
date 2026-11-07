# Coverage inventory v2 (slice proof, DEC-215)

The recorded coverage inventory after the slice proof (REQ-SRC-03, AC-33). Its version is the SHA-256 of this file. It
follows v1 (`sdd/records/coverage-inventory-v1.md`, DEC-200), which stays as it was. As DEC-215 decides, the generated
slice is proof only: it is listed as demonstrated generated scope, and the product keeps its own hand-written draft slice,
listed as transitional with the proof linked. The product's own inventory (REQ-SRC-03) takes over at T-SETUP01-02.
Prepared by the implementer session of T-SOURCE01-03/04 (Claude, coding agent); it is a record, not an assessment.

- Candidate: `impl/first-wave` at `74eaa29873b9b88f811926a5a919d64f8bbcdfcf`, app tree `7795b70bf663abdc42f889ffb3c1996bcb6a4e28`.
- Generated scope means a unit produced under a frozen generation contract with a run manifest and an independently
  assessed proof (REQ-SRC-01, AC-42).

## Demonstrated generated scope

| Unit | What it is | Contract | Runs (manifest) | Proof | Eligibility |
|---|---|---|---|---|---|
| Slice proof: discovery draft persistence (architecture §8) | `migration.sql`, `route.ts`, `ConflictView.tsx` generated from gen-draft-v1 and gen-draft-v2; kept outside the product | `contract-gen-draft-v1.r7.approved.json` 57cfd9b3, `contract-gen-draft-v2.r7.approved.json` 7675bcdd | run 1 clean regeneration (`run-1/run-1-c4/manifest.json`), run 2 repair (`run-2/run-2-c1/manifest.json`), run 3 handoff (`run-3/run-3-d1/manifest.json`); all 5 of 5 | Demo's independent assessment (G7, pending:slice-g7) and the Gate 2 verdict (pending:slice-gate2), not yet recorded | demonstrated once both are recorded; the next expansion repeats the proof |

Paths are under `sdd/records/evidence/source/2026-11-05/`; the outputs are copied beside each manifest and held in the
private repositories `cyberskill-official/slice-proof-run-1-c4`, `-run-2-c1` and `-run-3-d1`.

## Transitional (hand-written, proof linked)

| Unit | What it is | Files | Linked proof |
|---|---|---|---|
| Product draft slice | the product's own discovery draft save/load with conflict detection: `app/src/domain/drafts.ts`, `app/src/app/api/v1/projects/[projectId]/drafts/route.ts` and `[draftId]/route.ts`, `app/src/app/projects/[projectId]/drafts/[draftId]/` (page, DraftEditor, ConflictState), the draft tables of `app/supabase/migrations/0001_schema_v0_people_and_drafts.sql` | 7 | the slice proof above (same behaviour, generated separately; DEC-215: not replaced) |

## Not generated scope

| Unit | What it is | Files | How it was produced |
|---|---|---|---|
| `app/src/app` | routes and pages (Next.js), less the draft slice's | 118 | authored in sessions, no generation contract |
| `app/src/ui` | GUI components | 14 | authored in sessions |
| `app/src/domain` | domain operations, less `drafts.ts` | 21 | authored in sessions |
| `app/src/db` | database access | 2 | authored in sessions |
| `app/src/adapters` | toolkit adapters | 7 | authored in sessions |
| `app/src/handoff` | agent handoff | 2 | authored in sessions |
| `app/src/security` | security headers and checks | 1 | authored in sessions |
| `app/src/ops` | operations jobs | 4 | authored in sessions |
| `app/src/config` | installation configuration | 1 | authored in sessions |
| `app/src/middleware.ts` | request middleware | 1 | authored in sessions |
| `app/supabase/migrations` | schema migrations, less 0001's draft tables | 101 | authored in sessions |
| `app/connector` | AI connector | 13 | authored in sessions |
| `app/installer` | installer | 33 | authored in sessions |
| `app/scripts` | scripts | 10 | authored in sessions |
| `app/tests` | Vitest tests | 161 | authored in sessions |
| `app/e2e` | Playwright tests | 14 | authored in sessions |
| `app/generation` | the slice proof's recipes, contracts, deciding checks, harness and positive-control reference | 20 | authored in sessions; inputs and checks of the proof, not its output |

File counts are at the candidate commit and include the draft slice's files in their folders.

## Next bounded expansion

Package readiness + Gate 1 transition (architecture §8), run under the same method with the conditions of the Gate 2
verdict once recorded (no synced claude.ai content in the session; a record of the model served). Not started.
