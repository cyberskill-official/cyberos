# CyberOS SDD — application (first wave)

Implements the work packages authorized at Gate 1 (current verdicts below) under the handoff bundle
`../sdd/plan/ops/handoff-first-wave.md` (DEC-041). The approved subject under `../sdd/` is the only source;
this directory is the only writable code location.

<!-- BEGIN GENERATED STATUS — written by sdd/tools/sdd_docs.py --write; status.py --check fails when stale -->
- Constitution: CONST-SDD-001 v0.6, adopted DEC-087.
- Gate 1 verdicts: DEC-039 approved `2da52a92`; DEC-051 approve `a04a9795`; DEC-061 approve `4d33b530` (scope SDD-GUI-01, SDD-GUI-02, SDD-GUI-03, SDD-PORT-01, SDD-SOURCE-01, SDD-GOD-01, SDD-GUI-04); DEC-063 approve `4d33b530` (scope SDD-ADAPT-01, SDD-AI-PORT-01, SDD-PLAN-02, SDD-PLAN-03, SDD-READY-01); DEC-075 approve `8b8f8de8` (scope SDD-SEC-01, SDD-EVID-01, SDD-QUAL-01); DEC-082 approve `2bd486b4`; DEC-088 approve `1d7e7b9a`; DEC-090 approve `3c9db733`.
- Governing approved subject: `3c9db733` (DEC-090); approval state lives in these rows, never in file headers.
- Gate 2 verdicts: none yet — nothing is accepted; implementation is *reported complete* only (C-15).
- Implementation: `app/` with 31 migrations (latest `0031_attestation_max_age.sql`).
- Main Supabase project schema: `0031_attestation_max_age` (PRG-378); pushes only with Stephen's per-push authorization — see the standing register.
- CI: `.github/workflows/review-evidence-rerun.yml`, `.github/workflows/review-evidence.yml`, `.github/workflows/sdd-gate.yml`.
- Live view: `python3 sdd/tools/status.py`; what is in force: `sdd/records/standing.md`.
<!-- END GENERATED STATUS -->

| Layer | Where | Rule |
|---|---|---|
| Schema and transitions | `supabase/migrations/*.sql` | Writes happen only in `security definer` functions that check identity, membership, admission, expected version and idempotency (`request_id`) — architecture §§2–3 |
| Domain | `src/domain/**` | Thin typed wrappers over the functions; fixed error taxonomy (401/403/404/409/412/422) |
| API | `src/app/api/v1/**` | Route handlers; session from the Supabase Auth cookie; service role only server-side |
| UI | `src/app/**` | Spec §13 states (conflict state keeps both versions) |
| Checks | `tests/**` | Vitest; migrations run under PGlite (in-process Postgres) with an `auth.uid()` shim; with `STAGING_DATABASE_URL` set they run against the persistent staging branch instead (remote mode, staging only); `tests/api/**` runs the real route handlers against PGlite (status-code conformance) |
| Connector | `src/app/api/v1/connector/**`, `src/app/api/v1/inference/jobs/**` | Workstation bridge (architecture §7): pair with a one-time code, bearer device token (hash stored), claim with 60 s lease and a claim id, result stored as an editable proposal; the job view states waiting / running / unavailable (no paired workstation connected) / failed / expired with reasons and availability events; cancel; one request in flight per conversation |
| Workstation client | `connector/*.ts` | `npm run connector -- pair <code> \| run [--once] \| forget` (Node 22.18+, type stripping): device token in the OS keychain only, loopback runtime endpoint only, stateless allow-listed requests with no tool fields, tool-call outputs refused and reported as a failed job (T-AIPORT01-02); LM Studio and Ollama route adapters detect model, context and capabilities, classify the route local, probe actual listener exposure and label each attempt T0/T1/T2 against the device's attestation (`inspect` prints the digest to attest; T-AIPORT01-03); every claim has its own claim id, so a result computed before a sleep is refused, and a stopped or unloaded runtime ends the job as `runtime_unavailable` (T-AIPORT01-04); `eval <fixtures.json> <out>` and `blind <out> <runs…>` are the evaluation harness (T-PLAN03-06, DEC-085): synthetic fixtures through the same job path, requests captured, blinded scoresheets |
| Generation | `generation/*.md` | Recipes for Spec-as-Source slices (gen-draft-v1); frozen by hash in `generation_contracts` |

```sh
npm install
npm run typecheck
npm test            # writes tests/reports/vitest.json
cp .env.example .env.local   # fill from the password manager; never commit
npm run dev
```

Status and evidence live in `../sdd/records/progress.md` (PRG rows), never here.
