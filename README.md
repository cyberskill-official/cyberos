# CyberOS

CyberOS is CyberSkill's new internal working platform, rebuilt from scratch. SDD — Spec-Driven Delivery — is its first module, with a usable GUI from the first working increment, and the means by which the rest of CyberOS will be built.

## Status (derived from `sdd/records/`; run `python3 sdd/tools/status.py` for the live view)

- **Product Baseline v0.2** is accepted (2026-10-02, DEC-046) and governs where it differs from [v0.1](docs/product/baseline.md) (2026-09-30, DEC-001). Both are frozen byte-for-byte with custody tags `baseline-v0.1-accepted` and `baseline-v0.2-accepted`.
- **Governing records, derived** (constitution, gate verdicts, implementation, main database — regenerated from the logs, never edited by hand):

<!-- BEGIN GENERATED STATUS — written by sdd/tools/sdd_docs.py --write; status.py --check fails when stale -->
- Constitution: CONST-SDD-001 v0.21, adopted DEC-616.
- Gate 1 verdicts: DEC-039 approved `2da52a92`; DEC-051 approve `a04a9795`; DEC-061 approve `4d33b530` (scope SDD-GUI-01, SDD-GUI-02, SDD-GUI-03, SDD-PORT-01, SDD-SOURCE-01, SDD-GOD-01, SDD-GUI-04); DEC-063 approve `4d33b530` (scope SDD-ADAPT-01, SDD-AI-PORT-01, SDD-PLAN-02, SDD-PLAN-03, SDD-READY-01); DEC-075 approve `8b8f8de8` (scope SDD-SEC-01, SDD-EVID-01, SDD-QUAL-01); DEC-082 approve `2bd486b4`; DEC-088 approve `1d7e7b9a`; DEC-090 approve `3c9db733`; DEC-149 approve `a13fd967` (scope SDD-QUAL-01); DEC-156 approve `7d66c364` (scope SDD-PILOT-01); DEC-164 approve `d71bb8f3` (scope SDD-PILOT-01); DEC-172 approve `b2001c5c`; DEC-180 approve `ef1722a7` (scope SDD-DIST-01); DEC-205 approve `246d2d18` (scope SDD-READY-01, SDD-DIST-01); DEC-229 approve `d74d07df` (scope SDD-SOURCE-01); DEC-240 approve `acd247ff` (scope SDD-UI-01); DEC-244 approve `acd247ff` (scope SDD-PORT-01); DEC-255 approve `a7474f0f` (scope SDD-STATE-01); DEC-265 approve `d00a5618` (scope SDD-OWNER-01); DEC-286 approve `5cfbb849`; DEC-291 approve `2c7592f5` (scope SDD-UX-01); DEC-297 approve `e9e154cd` (scope SDD-UX-01); DEC-306 approve `bc929d91` (scope SDD-KEYS-01, SDD-APPS-01); DEC-317 approve `fdb14a18` (scope SDD-DAY-01, SDD-VER-01, SDD-TEAM-01); DEC-326 approve `31bee1e3` (scope SDD-KEYS-01, SDD-APPS-01, SDD-TEAM-01, SDD-VER-01, SDD-DAY-01); DEC-337 approve `f7380496` (scope SDD-TEAM-01, SDD-VER-01, SDD-DAY-01); DEC-360 approve `a6510aa2` (scope SDD-MOD-01, SDD-KITOFF-01, SDD-GOD-02); DEC-364 approve `2e26ee5b` (scope SDD-MOD-01, SDD-GOD-02); DEC-369 approve `fe17afc8` (scope SDD-GOD-02); DEC-375 approve `bcca4883` (scope SDD-GOD-02); DEC-378 approve `1142b0ff` (scope SDD-GOD-02); DEC-384 approve `dd815396` (scope SDD-CH-01, SDD-AGT-01, SDD-RUN-01, SDD-ENT-01, SDD-NOTE-01, SDD-INST-01); DEC-388 approve `db7b6537` (scope SDD-GOD-02); DEC-397 approve `f9a6477c` (scope SDD-GOD-02); DEC-406 approve `12866b49` (scope SDD-GOD-02); DEC-415 approve `853b2770` (scope SDD-GOD-02); DEC-432 approve `ff960616` (scope SDD-MERGE-01); DEC-450 approve `50145466` (scope SDD-CH-01); DEC-454 approve `09df7053` (scope SDD-CH-01, SDD-MERGE-01); DEC-458 approve `c64cbded` (scope SDD-CH-01, SDD-AGT-01, SDD-RUN-01, SDD-GOD-02); DEC-460 approve `b6713b94` (scope SDD-AGT-01, SDD-RUN-01, SDD-GOD-02); DEC-462 approve `1042fe97` (scope SDD-AGT-01, SDD-CH-01, SDD-GOD-02); DEC-474 approve `1f458e21` (scope SDD-AGT-01, SDD-CH-01); DEC-480 approve `3c7ce908` (scope SDD-MERGE-01); DEC-486 approve `f8513179` (scope SDD-MERGE-01); DEC-493 approve `88577f46` (scope SDD-MERGE-01); DEC-510 approve `3db65298` (scope SDD-MERGE-01, SDD-GOD-03); DEC-517 approve `6969e3c1` (scope SDD-STATE-02, SDD-RUN-01, SDD-GOD-03, SDD-CH-01, SDD-MERGE-01, SDD-ENT-01); DEC-528 approve `6d20d0d7` (scope SDD-RUN-01); DEC-530 approve `e8f03ef9` (scope SDD-RUN-01); DEC-536 approve `956f2e8d` (scope SDD-RUN-01, SDD-MERGE-01); DEC-538 approve `7fac8492` (scope SDD-RUN-01); DEC-542 approve `bc0378e5` (scope SDD-PLAN-02, SDD-PORT-01, SDD-DIST-01, SDD-DAY-01, SDD-KEYS-01, SDD-STATE-01, SDD-MOD-01, SDD-SEC-01, SDD-UX-01); DEC-547 approve `5e97c0f7` (scope SDD-PILOT-01, SDD-DIST-01); DEC-551 approve `bca1f7e4` (scope SDD-KEYS-01, SDD-UI-01, SDD-PILOT-01, SDD-GOD-02, SDD-GOD-03, SDD-OWNER-01, SDD-TEAM-01, SDD-PLAN-02, SDD-STATE-02); DEC-553 approve `710a9373` (scope SDD-UI-01, SDD-STATE-02, SDD-PILOT-01, SDD-OWNER-01, SDD-GOD-02, SDD-GOD-03); DEC-558 approve `121abaf0` (scope SDD-UI-01, SDD-STATE-02, SDD-OWNER-01, SDD-MERGE-01); DEC-560 approve `ce176520` (scope SDD-UI-01, SDD-STATE-02); DEC-562 approve `4458ad52` (scope SDD-UI-01, SDD-STATE-02, SDD-CH-01, SDD-GOD-02, SDD-AI-PORT-01); DEC-565 approve `a5f7a0e8` (scope SDD-CONST-01); DEC-579 approve `9fa80c43` (scope SDD-INST-01, SDD-AGT-01, SDD-NOTE-01, SDD-CH-01, SDD-KEYS-01, SDD-GOD-02, SDD-MOD-01, SDD-DAY-01, SDD-KITOFF-01, SDD-MERGE-01); DEC-585 approve `b6be986b` (scope SDD-GOD-02, SDD-KEYS-01, SDD-GOD-03, SDD-ENT-01); DEC-590 approve `c8f2be94` (scope SDD-NOTE-01, SDD-MERGE-01, SDD-AGT-01, SDD-GOD-02, SDD-KEYS-01); DEC-594 approve `b9c1767c` (scope SDD-NOTE-01, SDD-GOD-02, SDD-CH-01, SDD-ENT-01, SDD-AGT-01, SDD-DAY-01); DEC-610 approve `ee239964` (scope SDD-KEYS-01, SDD-AGT-01, SDD-STATE-02, SDD-TEAM-01, SDD-QUAL-01, SDD-CH-01, SDD-ENT-01); DEC-615 approve `4031acbd` (scope SDD-CH-01, SDD-GOD-02, SDD-GOD-03, SDD-AGT-01, SDD-ENT-01, SDD-TEAM-01, SDD-UX-01, SDD-QUAL-01).
- Governing approved subject: `4031acbd` (DEC-615); approval state lives in these rows, never in file headers.
- Gate 2 verdicts: DEC-207 accept `3a378eed`; DEC-231 accept `fc74ddd0`; DEC-241 accept `b4aa472d`; DEC-258 accept `996f2a5f`; DEC-267 accept `16e41358`; DEC-270 accept `02ccd185`; DEC-277 accept `02ccd185`; DEC-279 accept `02ccd185`; DEC-298 accept `560d987c`; DEC-338 accept `ec2f1fea`; DEC-339 accept `ec2f1fea`; DEC-344 accept `d47504bd`; DEC-356 accept `fe2e0c3f`; DEC-539 accept `ec4423f2`.
- Implementation: `app/` with 239 migrations (latest `0239_inbox_and_identity_state.sql`).
- Main Supabase project schema: `0088_connector_renew_held_first` (PRG-1221); pushes only with Stephen's per-push authorization — see the standing register.
- CI: `.github/workflows/kit-release.yml`, `.github/workflows/review-evidence-rerun.yml`, `.github/workflows/review-evidence.yml`, `.github/workflows/sdd-gate.yml`, `.github/workflows/sdd-release.yml`.
- Live view: `python3 sdd/tools/status.py`; what is in force: `sdd/records/standing.md`.
<!-- END GENERATED STATUS -->

- **Implementation** lives under [`app/`](app/README.md) on branch `impl/first-wave` (DEC-041). Its tasks are *reported complete* with checks under PGlite and on a Supabase staging branch. The main Supabase project is a **pre-pilot** environment until SETUP-01 (DEC-066): its schema is not accepted capability, and no application is deployed, released or in live use.
- **Provisioned** (authorized by DEC-017 as amended; recorded in `sdd/plan/ops/environment.md`): Supabase project `CyberOS` (Singapore, Small compute, PITR off by decision; schema as in the block above), a persistent staging branch, Google sign-in via Supabase Auth, a private evidence bucket, a private Vercel Blob store. No Vercel project is deployed.
- What is in force now: [`sdd/records/standing.md`](sdd/records/standing.md). Decisions: [`sdd/records/decisions.md`](sdd/records/decisions.md). Work status: [`sdd/records/progress.md`](sdd/records/progress.md). Entry point for agents: [`AGENTS.md`](AGENTS.md). Role guides: [`docs/guide/`](docs/guide/README.md).

The default branch is `impl/first-wave` (DEC-053). Branch `legacy/v1` (formerly `main`) holds the **legacy** CyberOS v1.14.0 and is not this product.

## Direction

Staged Spec-as-Truth / Spec-as-Source; a native SDD core with independently optional Spec Kit and OpenSpec export/diagnostic adapters (off by default); agent-agnostic and provider-independent, with workstation inference (LM Studio, Ollama) first; hosting on Vercel with Supabase and Google work-account sign-in; two human gates with exact-subject evidence and no waivers other than a recorded GOD override (D-026). Coding, generation and testing remain external.

## Layout

```
docs/product/            accepted records and their review evidence (frozen)
docs/constitution.md     governing constraints for every module
sdd/specs/               versioned specification sets
sdd/plan/                engineering plan, architecture, ADRs; ops/ and eval/ living annexes
sdd/tasks/               bounded tasks and deciding evidence
sdd/records/             decision log, progress log, standing register, dated records
sdd/tools/               SDD tools: status and records checks, generated docs, stored evidence,
                         review evidence, the kit (installer, release, read-only view), precheck.sh
app/                     implementation (Next.js + Supabase), branch impl/first-wave
.github/workflows/       sdd-gate.yml (the required gate: its steps are the list, precheck.sh
                         rehearses them), review-evidence, kit-release
```
