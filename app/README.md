# CyberOS SDD — application (first wave)

Implements the work packages authorized at Gate 1 (current verdicts below) under the handoff bundle
`../sdd/plan/ops/handoff-first-wave.md` (DEC-041). The approved subject under `../sdd/` is the only source;
this directory is the only writable code location.

<!-- BEGIN GENERATED STATUS — written by sdd/tools/sdd_docs.py --write; status.py --check fails when stale -->
- Constitution: CONST-SDD-001 v0.13, adopted DEC-455.
- Gate 1 verdicts: DEC-039 approved `2da52a92`; DEC-051 approve `a04a9795`; DEC-061 approve `4d33b530` (scope SDD-GUI-01, SDD-GUI-02, SDD-GUI-03, SDD-PORT-01, SDD-SOURCE-01, SDD-GOD-01, SDD-GUI-04); DEC-063 approve `4d33b530` (scope SDD-ADAPT-01, SDD-AI-PORT-01, SDD-PLAN-02, SDD-PLAN-03, SDD-READY-01); DEC-075 approve `8b8f8de8` (scope SDD-SEC-01, SDD-EVID-01, SDD-QUAL-01); DEC-082 approve `2bd486b4`; DEC-088 approve `1d7e7b9a`; DEC-090 approve `3c9db733`; DEC-149 approve `a13fd967` (scope SDD-QUAL-01); DEC-156 approve `7d66c364` (scope SDD-PILOT-01); DEC-164 approve `d71bb8f3` (scope SDD-PILOT-01); DEC-172 approve `b2001c5c`; DEC-180 approve `ef1722a7` (scope SDD-DIST-01); DEC-205 approve `246d2d18` (scope SDD-READY-01, SDD-DIST-01); DEC-229 approve `d74d07df` (scope SDD-SOURCE-01); DEC-240 approve `acd247ff` (scope SDD-UI-01); DEC-244 approve `acd247ff` (scope SDD-PORT-01); DEC-255 approve `a7474f0f` (scope SDD-STATE-01); DEC-265 approve `d00a5618` (scope SDD-OWNER-01); DEC-286 approve `5cfbb849`; DEC-291 approve `2c7592f5` (scope SDD-UX-01); DEC-297 approve `e9e154cd` (scope SDD-UX-01); DEC-306 approve `bc929d91` (scope SDD-KEYS-01, SDD-APPS-01); DEC-317 approve `fdb14a18` (scope SDD-DAY-01, SDD-VER-01, SDD-TEAM-01); DEC-326 approve `31bee1e3` (scope SDD-KEYS-01, SDD-APPS-01, SDD-TEAM-01, SDD-VER-01, SDD-DAY-01); DEC-337 approve `f7380496` (scope SDD-TEAM-01, SDD-VER-01, SDD-DAY-01); DEC-360 approve `a6510aa2` (scope SDD-MOD-01, SDD-KITOFF-01, SDD-GOD-02); DEC-364 approve `2e26ee5b` (scope SDD-MOD-01, SDD-GOD-02); DEC-369 approve `fe17afc8` (scope SDD-GOD-02); DEC-375 approve `bcca4883` (scope SDD-GOD-02); DEC-378 approve `1142b0ff` (scope SDD-GOD-02); DEC-384 approve `dd815396` (scope SDD-CH-01, SDD-AGT-01, SDD-RUN-01, SDD-ENT-01, SDD-NOTE-01, SDD-INST-01); DEC-388 approve `db7b6537` (scope SDD-GOD-02); DEC-397 approve `f9a6477c` (scope SDD-GOD-02); DEC-406 approve `12866b49` (scope SDD-GOD-02); DEC-415 approve `853b2770` (scope SDD-GOD-02); DEC-432 approve `ff960616` (scope SDD-MERGE-01); DEC-450 approve `50145466` (scope SDD-CH-01); DEC-454 approve `09df7053` (scope SDD-CH-01, SDD-MERGE-01).
- Governing approved subject: `09df7053` (DEC-454); approval state lives in these rows, never in file headers.
- Gate 2 verdicts: DEC-207 accept `3a378eed`; DEC-231 accept `fc74ddd0`; DEC-241 accept `b4aa472d`; DEC-258 accept `996f2a5f`; DEC-267 accept `16e41358`; DEC-270 accept `02ccd185`; DEC-277 accept `02ccd185`; DEC-279 accept `02ccd185`; DEC-298 accept `560d987c`; DEC-338 accept `ec2f1fea`; DEC-339 accept `ec2f1fea`; DEC-344 accept `d47504bd`; DEC-356 accept `fe2e0c3f`.
- Implementation: `app/` with 164 migrations (latest `0164_admission_end_credentials.sql`).
- Main Supabase project schema: `0088_connector_renew_held_first` (PRG-1221); pushes only with Stephen's per-push authorization — see the standing register.
- CI: `.github/workflows/kit-release.yml`, `.github/workflows/review-evidence-rerun.yml`, `.github/workflows/review-evidence.yml`, `.github/workflows/sdd-gate.yml`, `.github/workflows/sdd-release.yml`.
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
| Workstation client | `connector/*.ts` | `npm run connector -- pair <code> \| run [--once] \| forget` (Node 22.18+, type stripping): device token in the OS keychain only, loopback runtime endpoint only, stateless allow-listed requests with no tool fields, tool-call outputs refused and reported as a failed job (T-AIPORT01-02); a proposal without the draft's fields and types is refused as `invalid_output` by the connector and by the server (migration 0033, DR-1); LM Studio and Ollama route adapters detect model, context and capabilities, classify the route local, probe actual listener exposure and label each attempt T0/T1/T2 against the device's attestation (`inspect` prints the digest to attest; T-AIPORT01-03); every claim has its own claim id, so a result computed before a sleep is refused, and a stopped or unloaded runtime ends the job as `runtime_unavailable` (T-AIPORT01-04); `eval <fixtures.json> <out>` and `blind <out> <runs…>` are the evaluation harness (T-PLAN03-06, DEC-085): synthetic fixtures through the same job path, requests captured, every attempt checked against the set's `response_schema` (FX-07) with counts in the manifest, selected context sent under opaque ref_ids, blinded scoresheets in which identical proposals for one fixture share one code (dry-run proposals P-3 to P-5); the fixture set `sdd/plan/eval/fixtures.json` is generated by `node connector/eval-fixtures.ts` (T-PLAN03-02) |
| Application shells | `apple/` | One Xcode project, one SwiftUI target for macOS 14 and iOS 17 and later, Apple's frameworks only (T-APPS01-02; ADR-011): the installation's web GUI in one web view, the address entry, the sign-in hand-over through the system browser (`/auth/shell/*`), caches and storage cleared as REQ-APP-05 says; `xcodebuild -project apple/CyberOSSDD.xcodeproj -scheme CyberOSSDD -destination 'platform=macOS' test`; `apple/scripts/check_build.sh <built .app>` fails on an App Transport Security key, an extra entitlement or a package (T-APPS01-03); never in the web release archive |
| Generation | `generation/*.md`, `generation/slice-proof/` | Recipes for Spec-as-Source slices (gen-draft-v1, gen-draft-v2); the slice proof's contract inputs, deciding checks (`npm run slice:check`), base-schema fixture and isolated workspace (guide: `sdd/plan/ops/slice-proof-run.md`) |

```sh
npm install
npm run typecheck
npm test            # writes tests/reports/vitest.json
cp .env.example .env.local   # fill from the password manager; never commit
npm run dev
```

Status and evidence live in `../sdd/records/progress.md` (PRG rows), never here.
