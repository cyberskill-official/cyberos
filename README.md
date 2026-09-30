# CyberOS

CyberOS is CyberSkill's new internal working platform, rebuilt from scratch. SDD — Spec-Driven Development — is its first module, with a usable GUI from the first working increment, and the means by which the rest of CyberOS will be built.

## Status

[Product Baseline v0.1](docs/product/baseline.md) is **accepted for detailed engineering planning only** (2026-09-30). Its accepted subject is frozen (SHA-256 `7f0bba0f2b4123ca121cb978633d586a02cfef64f5c82c737a0fe49ee743681e`; custody tag `baseline-v0.1-accepted`). Planning artifacts live under `sdd/`; see [`AGENTS.md`](AGENTS.md) for the layout and rules.

No implementation, provisioning, spending or deployment has started. Implementation requires Gate 1 on an exact specification/plan/task package; delivery requires Gate 2; release requires separate authorization. Decisions are recorded in [`sdd/records/decisions.md`](sdd/records/decisions.md).

## Direction

Staged Spec-as-Truth / Spec-as-Source; a native SDD core with independently optional Spec Kit and OpenSpec export/diagnostic adapters (off by default); agent-agnostic and provider-independent, with workstation inference (LM Studio, Ollama) first; hosting on Vercel with Supabase and Google work-account sign-in; two human gates with exact-subject evidence and no waivers. Coding, generation and testing remain external.

## Layout

```
docs/product/            accepted record and its review evidence (frozen)
sdd/constitution.md      governing constraints
sdd/specs/               versioned specification sets
sdd/plan/                engineering plan and ADRs
sdd/tasks/               bounded tasks and deciding evidence
sdd/records/             append-only decision log
```
