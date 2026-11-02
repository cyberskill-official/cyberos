---
id: PLAN-MAIN-PUSH-002
kind: plan (dated annex, not approved subject)
date: 2026-10-22
status: draft for Stephen's per-push authorization under DEC-066; nothing in it has been run against main
derives_from: DEC-066, DEC-079, DEC-163; PLAN-MAIN-PUSH-001 and its run PRG-977..993; OPS-STAGING-0083-0085-20261019, OPS-PILOT-0083-0085-20261019, OPS-STAGING-0086-0087-20261022
owner: Stephen Cheng (authorization); Claude (plan, guard, checks, push under the authorization)
---

# Plan: migrations 0083 to 0087 to the main Supabase project

Main (`prkbpllelbuiuqntyelk`, pre-pilot under DEC-066, test data only) is at schema 0082 (PRG-987). Staging and pilot are at 0087 (PRG-1181, PRG-1182). This plan follows PLAN-MAIN-PUSH-001 and its run, from this Mac (DEC-079).

## 1. What the authorization covers

Proposed wording for Stephen, in session:

> Push the 5 migrations 0083_findings_converge.sql to 0087_export_archive_nonmember.sql, with the SHA-256 values of PLAN-MAIN-PUSH-002 section 2, to the main project prkbpllelbuiuqntyelk, under the guard of section 5, after the read-only checks of section 4 come back go and a data dump of main is taken (section 4.3).

It covers only those files and that project, and the read-only checks and the dump that precede them. A changed file, a no-go result or a stop part-way ends it; the next step is then asked.

## 2. The files

| File | SHA-256 | On staging | On pilot |
|---|---|---|---|
| `0083_findings_converge.sql` | `eacad3b7cfffb593b973ba93db6c36d6a8d98f45c02fe66d255616cf86f49358` | 2026-10-19, suite 111/111 | 2026-10-19 |
| `0084_complete_queues.sql` | `595e2ccd5b270ffbca46c0a8410d56d4165f60bc873aa9911237eafe4f841357` | 2026-10-19, suite 111/111 | 2026-10-19 |
| `0085_discovery_history.sql` | `db1a8e35fac33fb133a4d24c1f73e9dad6b43dd3a0a5342903488c4a483439f9` | 2026-10-19, suite 111/111 | 2026-10-19 |
| `0086_nonmember_not_found.sql` | `50f6801b42a4883a0d7f04e2719e7ca4973146bc517ed2b0b34f7b1375e89ea9` | 2026-10-22, suite 113/115 + the 2 files 16/16 at 240 s | 2026-10-22 |
| `0087_export_archive_nonmember.sql` | `ef25aa23f1914fb7ec4f306770d8c245026ecfe290a390e00b59c7fe1de9a47f` | 2026-10-22, as 0086 | 2026-10-22 |

Configuration digests as in the staging and pilot guards: `app/supabase/config.toml` `5812a40a…`, CA `prod-ca-2021.crt` `70072358…`.

## 3. Risks on main's existing rows

- 0083 adds `decisions.rationale` (nullable) with a check that null passes, creates `review_finding_resolutions`, and replaces `gate1_approve` and `gate2_accept` with a rationale argument: the app used against main must be at impl/first-wave or later.
- 0084 replaces two functions only.
- 0085 adds `assumptions.retracted_at` (nullable) and backfills it for retracted assumptions from request_log. The only data rewrite: it fails, and stops the push at 0085, if a trigger forbids updating assumptions (check 4).
- 0086 and 0087 rewrite functions by matching their exact current definitions and abort if a match is not found exactly once: they stop at that file if a function on main differs from what 0001 to 0082 produce (check 2).
- `supabase db push` (CLI 2.119.0) runs each file in its own transaction (confirmed in PRG-986): a failure stops at that file with the earlier files applied.

## 4. Before the push

### 4.1 Hashes

The five files re-hashed from the working tree at the guard's commit; equal to section 2.

### 4.2 Read-only checks on main (go / no-go)

In a READ ONLY transaction over the guarded connection (`scripts/pg-connect.mjs`, verify-full, pinned CA), PRODUCTION_DATABASE_URL the only line read:

1. Applied versions: exactly 0001 to 0082. Go: as stated.
2. Function fingerprints: `md5(pg_get_functiondef(oid))` of every public function on main, against a fresh local postgres:17 with 0001 to 0082 applied. Go: equal, except the known extra `rls_auto_enable()` (PRG-983).
3. RLS and privileges: `scripts/readonly-checks.mjs` as after PRG-987 (82 migrations, every public table with RLS, only the intended client-executable function). Go: as stated.
4. Assumptions: the count of `status = 'retracted'` rows and the triggers on `assumptions`. Go: no trigger that forbids the update.
5. Informational: row counts of decisions, deliveries without a Gate 2 decision, open review findings (they become resolvable after 0083).

### 4.3 A dump of main before the push

As PRG-985: `pg_dump` 17 (Docker postgres:17), custom format, schemas public, auth, storage and supabase_migrations, verify-full with the pinned CA, the credential only in the child's environment, to a git-ignored file under `.sdd/runs/`; its SHA-256 and size recorded, the file kept on this Mac.

## 5. The guard

The pilot guard of OPS-STAGING-0086-0087-20261022, pinned to main: HEAD and branch of the records branch, app clean, exactly the five files of section 2 after 0082, config and CA digests, helper scripts pinned, STAGING_DATABASE_URL, PILOT_DATABASE_URL and DATABASE_URL unset, PRODUCTION_DATABASE_URL naming user `postgres.prkbpllelbuiuqntyelk` on the ap-southeast-1 session pooler port 5432 with no parameters, verify-full with the pinned CA. Push mode reruns the dry run and refuses unless it lists exactly the five files in order. Its refusal path is tested offline first.

## 6. The push and the checks after

1. Migration list: 0001 to 0082 local = remote; 0083 to 0087 local only.
2. Dry run: exactly the five files.
3. `supabase db push --yes --skip-vault` under the guard, once.
4. After: migration list local = remote (87); `scripts/readonly-checks.mjs` (87 migrations, RLS, privileges); row counts compared with 4.2.5; check 2 repeated against a fresh 0001-0087 database.
5. Smoke: the local app against main (sign in, open the project, a non-member gets 404), as PRG-990..992.

## 7. What is recorded

A row each for the checks of 4.2, the dump (SHA-256, size, place), the push (guard SHA-256, these file hashes by reference, CLI version, times, output), the checks after and the smoke, with schema 0087; evidence under `sdd/records/evidence/ops/main-0083-0087-<date>/`.
