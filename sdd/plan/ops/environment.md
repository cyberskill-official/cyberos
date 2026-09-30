---
id: OPS-ENV-001
title: Environment configuration snapshot
version: 0.1
status: living record — updated by appending dated rows; never holds secrets
derives_from: PLAN-SDD-001 §3; DEC-014, DEC-016, DEC-017, DEC-022, DEC-023
---

# Environment configuration snapshot

No keys, passwords, tokens or connection strings are recorded here. Credentials live in CyberSkill's password manager and in provider dashboards only.

## Supabase (production project)

| Item | Value | Source / date |
|---|---|---|
| Organization | CyberSkill, Pro plan, org id `ykjpbrmkqikzgddcccir` | CLI listing 2026-09-30T19:12Z |
| Project | **CyberOS**, ref `prkbpllelbuiuqntyelk` | DEC-022 |
| Region | Southeast Asia (Singapore), `ap-southeast-1` | DEC-014, CLI listing |
| Created | 2026-09-30T18:57:51Z (2026-10-01 01:57 +07) | CLI listing |
| Compute | **Small** (confirmed by Stephen, DEC-026) | DEC-026 |
| PITR | **disabled — Stephen: permanently** (DEC-026); D-025 treatment pending decision P02-8 | DEC-026 |
| Automatic backups | daily, 7-day retention (Pro default) | Supabase docs 2026-09-30 |
| Data API | enabled; automatic exposure of new tables **off** (advised) | creation form 2026-10-01 |
| Automatic RLS on new tables | **on** (confirmed, DEC-026) | DEC-026 |
| Postgres type | Postgres (default), not OrioleDB (advised) | creation form |
| Spend Cap | **on** (confirmed, DEC-026) | DEC-026 |
| Branching | not yet configured; persistent staging branch planned (plan §3.1) | — |
| GitHub integration | not connected (deliberate; deployment separately authorized) | — |
| Auth providers | none configured yet; Google work-account provider comes with SDD-GUI-01 | — |
| Storage | no buckets yet; private bucket with content-addressed objects comes with T-PLAN01-03 | — |

## Vercel

| Item | Value |
|---|---|
| Pro team | **CyberSkill (Pro) — exists** (DEC-024); platform fee already paid |
| Deploying seats | 1 included + 1 extra authorized (DEC-017); extra seat pending |
| Projects | production + previews — pending |
| Function region | `sin1` (DEC-014) |
| Blob store (mirror + daily exports) | **`cyberos-blob`, private, `SIN1`, created 2026-10-01 ~02:14 +07, empty, not yet connected to a project** (DEC-024) |
| Spend-management alert | **set** (confirmed, DEC-026) |

## Google Workspace

| Item | Value |
|---|---|
| OAuth client for Supabase Auth | pending (SDD-GUI-01) |
| Admitted pilot accounts | Stephen Cheng (approver); Demo `demo@cyberskill.world` (reviewer) — DEC-013 |

## Change log

| Date | Change | By |
|---|---|---|
| 2026-10-01 | Initial snapshot after project creation | Claude, from Stephen's report and CLI listing |
| 2026-10-01 | Vercel Pro team confirmed existing; Blob store `cyberos-blob` recorded | Claude, from Stephen's screenshot |
| 2026-10-01 | Compute Small, automatic RLS, Spend Cap and Vercel alert confirmed; PITR stated permanently off pending P02-8 | Claude, from Stephen's confirmation |
