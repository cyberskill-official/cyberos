# Coverage inventory v4 (candidate.3, DEC-231)

This file is the recorded coverage inventory at the frozen candidate (REQ-SRC-03, AC-33). Its version is the SHA-256 of this file. It follows v3 (`sdd/records/coverage-inventory-v3.md` sha256:4ee2f01de5acbdedbcbca17ad17059cf96e589a784cf97fcb38696aad8aab2a1, DEC-274), which stays as it was, because records cite its hash. The units, the counts and the candidate commit are the same as in v3. Only two statements are corrected (dist01-ev7-03, PRG-2112, PRG-4223). The row of the slice proof said that the assessment and the Gate 2 verdict were not yet recorded, but DEC-231 had recorded both on 2026-11-07. The last section now cites the conditions of DEC-231. An implementer session prepared this file on 2026-12-23 (Claude). It is a record, not an assessment.

- Candidate: `impl/first-wave` at `02ccd18532667c57cee9bb0f85fa7b77fa7efd4d` (tag `sdd-v1.0.0-candidate.3`), app tree `1d731d0f17ae704d63743858685ac628e0bcef69`.
- Generated scope means a unit produced under a frozen generation contract with a run manifest and an independently assessed proof (REQ-SRC-01, AC-42).

## Demonstrated generated scope

| Unit | What it is | Contract | Runs (manifest) | Proof | Eligibility |
|---|---|---|---|---|---|
| Slice proof: discovery draft persistence (architecture §8) | `migration.sql`, `route.ts`, `ConflictView.tsx` generated from gen-draft-v1 and gen-draft-v2; kept outside the product | `contract-gen-draft-v1.r7.approved.json` 57cfd9b3, `contract-gen-draft-v2.r7.approved.json` 7675bcdd | run 1 clean regeneration (`run-1/run-1-c4/manifest.json`), run 2 repair (`run-2/run-2-c1/manifest.json`), run 3 handoff (`run-3/run-3-d1/manifest.json`); all 5 of 5 | Demo's independent assessment (G7, review 5810846253 on PR #464, no blocking finding) and the Gate 2 verdict, accept with conditions (DEC-231; PRG-1702) | demonstrated, both are recorded; the next expansion repeats the proof |

Paths are under `sdd/records/evidence/source/2026-11-05/`; the outputs are copied beside each manifest and held in the private repositories `cyberskill-official/slice-proof-run-1-c4`, `-run-2-c1` and `-run-3-d1`.

## Transitional (hand-written, proof linked)

| Unit | What it is | Files | Linked proof |
|---|---|---|---|
| Product draft slice | the product's own discovery draft save/load with conflict detection: `app/src/domain/drafts.ts`, `app/src/app/api/v1/projects/[projectId]/drafts/route.ts` and `[draftId]/route.ts`, `app/src/app/projects/[projectId]/drafts/[draftId]/` (page, DraftEditor, ConflictState), the draft tables of `app/supabase/migrations/0001_schema_v0_people_and_drafts.sql` | 7 | the slice proof above (same behaviour, generated separately; DEC-215: not replaced) |

## Not generated scope

| Unit | What it is | Files | How it was produced |
|---|---|---|---|
| `app/src/app` | routes and pages (Next.js), less the draft slice's | 125 | authored in sessions, no generation contract |
| `app/src/ui` | GUI components | 15 | authored in sessions |
| `app/src/domain` | domain operations, less `drafts.ts` | 21 | authored in sessions |
| `app/src/db` | database access | 2 | authored in sessions |
| `app/src/adapters` | toolkit adapters | 7 | authored in sessions |
| `app/src/handoff` | agent handoff | 2 | authored in sessions |
| `app/src/security` | security headers and checks | 1 | authored in sessions |
| `app/src/ops` | operations jobs | 4 | authored in sessions |
| `app/src/config` | installation configuration | 1 | authored in sessions |
| `app/src/middleware.ts` | request middleware | 1 | authored in sessions |
| `app/supabase/migrations` | schema migrations, less 0001's draft tables | 111 | authored in sessions |
| `app/connector` | AI connector | 13 | authored in sessions |
| `app/installer` | installer | 33 | authored in sessions |
| `app/scripts` | scripts | 10 | authored in sessions |
| `app/tests` | Vitest tests | 196 | authored in sessions |
| `app/e2e` | Playwright tests | 15 | authored in sessions |
| `app/generation` | the slice proof's recipes, contracts, deciding checks, harness and positive-control reference | 20 | authored in sessions; inputs and checks of the proof, not its output |
| `sdd/tools` | SDD tooling: records check, release and kit builders, precheck, their tests and templates | 45 | authored in sessions |
| `docs/guide` | guides for operator, approver, member, reviewer, agent, org admin and kit | 11 | authored in sessions |
| `docs/releases` | release notes | 1 | authored in sessions |

File counts are at the candidate commit (git ls-tree) and include the draft slice's files in their folders.

## Next bounded expansion

Package readiness and Gate 1 transition (architecture §8), run under the same method with the conditions of the Gate 2 verdict (DEC-231): the cloud session holds no synced claude.ai content, and the model actually served is recorded. Not started at the candidate commit.
