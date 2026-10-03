# CyberOS

CyberOS is CyberSkill's new internal working platform, rebuilt from scratch. SDD — Spec-Driven Development — is its first module, with a usable GUI from the first working increment, and the means by which the rest of CyberOS will be built.

## Status (derived from `sdd/records/`; run `python3 sdd/tools/status.py` for the live view)

- **Product Baseline v0.2** is accepted (2026-10-02, DEC-046) and governs where it differs from [v0.1](docs/product/baseline.md) (2026-09-30, DEC-001). Both are frozen byte-for-byte with custody tags `baseline-v0.1-accepted` and `baseline-v0.2-accepted`.
- **Constitution v0.2** is adopted (DEC-047).
- **Gate 1** has approved two exact packages: the first wave (`2da52a92`, DEC-039) and the GOD-role revision v0.2 (`a04a9795`, DEC-051). The approved subject lives under `sdd/`; approved files keep the frontmatter they had when hashed, so approval state is derived from the gate rows, never from a file header.
- **Implementation** of the first wave and SDD-GOD-01 lives under [`app/`](app/README.md) on branch `impl/first-wave` (DEC-041). Its tasks are *reported complete* with checks under PGlite and on a Supabase staging branch; **no Gate 2 has accepted anything**, and nothing is deployed, released or in live use.
- **Provisioned** (authorized by DEC-017 as amended; recorded in `sdd/plan/ops/environment.md`): Supabase project `CyberOS` (Singapore, Small compute, PITR off by decision, migrations 0001–0012 applied), a persistent staging branch, Google sign-in via Supabase Auth, a private evidence bucket, a private Vercel Blob store. No Vercel project is deployed.
- What is in force now: [`sdd/records/standing.md`](sdd/records/standing.md). Decisions: [`sdd/records/decisions.md`](sdd/records/decisions.md). Work status: [`sdd/records/progress.md`](sdd/records/progress.md). Entry point for agents: [`AGENTS.md`](AGENTS.md).

The remote's default branch `main` is the **legacy** CyberOS (v1.14.0) and is not this product; its disposition is an open decision (T-BOOT-06). Work happens on `impl/first-wave`.

## Direction

Staged Spec-as-Truth / Spec-as-Source; a native SDD core with independently optional Spec Kit and OpenSpec export/diagnostic adapters (off by default); agent-agnostic and provider-independent, with workstation inference (LM Studio, Ollama) first; hosting on Vercel with Supabase and Google work-account sign-in; two human gates with exact-subject evidence and no waivers other than a recorded GOD override (D-026). Coding, generation and testing remain external.

## Layout

```
docs/product/            accepted records and their review evidence (frozen)
sdd/constitution.md      governing constraints
sdd/specs/               versioned specification sets
sdd/plan/                engineering plan, architecture, ADRs; ops/ and eval/ living annexes
sdd/tasks/               bounded tasks and deciding evidence
sdd/records/             decision log, progress log, standing register, dated records
sdd/tools/               read-only status tool
app/                     implementation (Next.js + Supabase), branch impl/first-wave
.github/workflows/       tests-only CI for app/, records check for sdd/
```
