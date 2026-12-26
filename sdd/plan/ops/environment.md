---
id: OPS-ENV-001
title: Environment configuration snapshot
version: 0.1
status: living record — updated by appending dated rows; never holds secrets
derives_from: PLAN-SDD-001 §3; DEC-014, DEC-016, DEC-017, DEC-022, DEC-023 (working mode; its PITR deferral reading is superseded), DEC-026, DEC-027, DEC-066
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
| PITR | **permanently off** (DEC-026); D-025 kept via 30-minute logical exports (DEC-027, ADR-004) | DEC-027 |
| Automatic backups | daily, 7-day retention (Pro default) | Supabase docs 2026-09-30 |
| Data API | enabled; exposed schemas public + graphql_public; automatic exposure of new tables **off** — privileges are granted explicitly by migrations 0011/0012 | creation form 2026-10-01; PRG-054/056 |
| Automatic RLS on new tables | **on** (confirmed, DEC-026) | DEC-026 |
| Postgres type | Postgres (default), not OrioleDB (advised) | creation form |
| Spend Cap | **on** (confirmed, DEC-026) | DEC-026 |
| Branching | **enabled; persistent branch `staging`, ref `aizqfuyuyghzzwgyiffm`, created 2026-10-01T17:34:53Z** (PRG-050) | CLI |
| SSL enforcement (server rejects non-TLS Postgres and pooler connections) | **staging on** (Stephen, dashboard, 2026-10-05 ~01:59 +07; a plaintext probe gets ESSLREQUIRED); **main on** (Stephen's authorization "Authorize, toggle now (Recommended)", dashboard, 2026-10-05 ~02:39 +07; verified TLS to "Supabase Root 2021 CA" works, plaintext gets ESSLREQUIRED). Clients verify against the pinned CA `app/supabase/prod-ca-2021.crt` either way (AC-40) (PRG-287, PRG-298) | `supabase ssl-enforcement get` 2026-10-05 02:39 +07 |
| GitHub integration | not connected (deliberate; deployment separately authorized) | — |
| Auth providers | **Google enabled** (client "CyberOS Supabase Auth", GCP project CyberOS, consent Internal); Site URL http://localhost:3000; redirect http://localhost:3000/auth/callback (PRG-050) | dashboard |
| Storage | bucket **`evidence`**, private (PRG-050) | dashboard |
| Schema | main at `0082_acknowledge_runs_owner_versions` (PRG-987, under a DEC-066 per-push authorization; 0035 at PRG-514); `staging` runs ahead of main, migrations reach it first (0074 at PRG-794), and its current schema is the latest `staging-schema:` token in progress.md. This row is not kept by hand from here on: the current main schema is the "Main Supabase project schema" line of the generated status block in AGENTS.md (from the `main-schema:` token in progress.md, written by `sdd_docs.py`), and the push history is in standing.md section 3. History: 0001-0012 on main (DEC-042) and staging, 2026-10-02 | PRG-053/054/056, PRG-510, PRG-514, PRG-987 |
| API keys in use | legacy JWT anon + service_role (the new `sb_secret_` key was rejected on the REST path on 2026-10-02 — revisit) ; Supabase CLI token renewed by Stephen on 2026-12-26, expires 2027-03-26 (his words: "đã đổi khóa Supabase, hạn 26/3/2027"; PRG-5216). Asked, not confirmed by him: the name `cyberos-cli-2026-12`, the scope of the CyberOS project only, and the deletion of `cyberos-cli-2026-10b` as the last step. Earlier: `cyberos-cli-2026-10b`, expiry 2027-01-02 (PRG-174). Use `supabase login --token`: `supabase login` with no token makes a token with the full access of the account | PRG-054, PRG-5216 |

## Vercel

| Item | Value |
|---|---|
| Pro team | **CyberSkill (Pro) — exists** (DEC-024); platform fee already paid |
| Deploying seats | 1 (Stephen); extra seat authorized but not taken up (DEC-029) |
| Projects | production — pending; **`cyberos-preview`** (pilot preview, root `app/`, `sin1`, `noindex`, Supabase branch `pilot`; DEC-158, DEC-159; runbook §9) |
| Function region | `sin1` (DEC-014) |
| Blob store (mirror + daily exports) | **`cyberos-blob`, private, `SIN1`, created 2026-10-01 ~02:14 +07, empty, not yet connected to a project** (DEC-024) |
| Spend-management alert | **set** (confirmed, DEC-026) |

## Google Workspace

| Item | Value |
|---|---|
| OAuth client for Supabase Auth | **created** — "CyberOS Supabase Auth" (Web), redirect https://prkbpllelbuiuqntyelk.supabase.co/auth/v1/callback; consent screen Internal (PRG-050) |
| Admitted pilot accounts | Stephen Cheng `thai-anh.trinh@cyberskill.world` (approver); Demo `demo@cyberskill.world` (reviewer) — DEC-013, DEC-030 |

## GitHub release signing (DEC-225, DEC-242)

| Item | Value |
|---|---|
| Team allowed to create `sdd-v*` tags | `sdd-release` (id 20606031, closed), only member Stephen (`zintaen`) |
| Environment | `release`, deployment rule: tags `sdd-v*` only; one required reviewer since 2026-12-23 (DEC-549, PRG-4502, PRG-4503). The push of the tag starts the run, and the job `sign` waits until the reviewer approves it in GitHub. Administrators can bypass this rule |
| Signing key | secret `SDD_RELEASE_SIGNING_KEY` (set 2026-11-10T07:56:12Z), OpenSSH ed25519 without passphrase, namespace `sdd-release`; offline copy in Stephen's password manager; key files deleted from his Mac |
| Public half | `ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIHIAMrquQKgBzaVdOdq0a9/IPrqJoYxc1aqBWuqXx+28 sdd release` |
| Fingerprint | `SHA256:g98AYDWw4HItwqLcwa2Q9p7mh6SGznH7eQ6uF6CxOac` |
| Tag ruleset | `protect-sdd-release-tags` (id 26925953) on `refs/tags/sdd-v*`: creation, update, deletion restricted; bypass team `sdd-release` only |

## Daywalk environment (temporary, DEC-345; removed 2026-12-02 after SDD-DAY-01's Gate 2, DEC-356, PRG-2619)

Removed 2026-12-02 with Stephen's authorization: Blob store cyberos-daywalk-blob (deleted by Stephen in the dashboard, 4,020 blobs), Vercel project cyberos-daywalk, Supabase branch daywalk (switched to non-persistent, then deleted), the `DAYWALK_DATABASE_URL` line of `app/.env.local`, the worktree daywalk-deploy3, and the branch's Google OAuth redirect (removed by Stephen). No token or keychain item was made for read-backs. The table below is kept as the record of what existed.

| Item | Value | Source / date |
|---|---|---|
| Supabase branch | `daywalk`, ref `ybxksutdsfffcmvcksii`, parent `prkbpllelbuiuqntyelk`, persistent, no data copied, created 2026-11-30 11:01:34Z (18:01 +07) by Stephen; no migration pushed yet | `supabase branches list` 2026-11-30 18:02 +07 |
| Vercel project | `cyberos-daywalk`, `prj_6cCA5ZE7UtIYOvYoVmmDZFvBJIKo`, team `cyberskill-world`, created 18:03:53 +07 by Stephen with `vercel project add`; Node.js 26.x and no region at creation, to be set to 24.x and `sin1` | `vercel project inspect` 2026-11-30 18:04 +07 |
| Project settings | Node.js 24.x, function region `sin1` (set by Stephen 18:10 +07) | Vercel API 2026-11-30 |
| Blob store | `cyberos-daywalk-blob`, `store_VjPpaREQTWfJlzlq`, private, `sin1`, connected to `cyberos-daywalk` | Vercel API 2026-11-30 |
| Variables (Production, names) | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (sensitive), `APP_ORIGIN`, `GOOGLE_WORKSPACE_DOMAIN`, `ORGANIZATION_NAME`, `FIRST_OWNER_EMAIL`, `CRON_SECRET` (sensitive), and the three Blob variables (Production and Preview); values not read | Vercel API 2026-11-30 |
| Branch sign-in | Google only, sign-up on (`auth/v1/settings`); Site URL `https://cyberos-daywalk.vercel.app`, redirect `/auth/callback`, OAuth client callback `https://ybxksutdsfffcmvcksii.supabase.co/auth/v1/callback` as Stephen reported, unverified until the first sign-in | 2026-11-30 |
| Schema | 0001 to 0142 (0089 to 0142 pushed by Stephen through the daywalk guard, 2026-11-30); one row, org_policy | guard list and readonly checks |
| Local access | `DAYWALK_DATABASE_URL` in `app/.env.local` (session pooler, host `aws-1-ap-southeast-1`); removed at teardown | shape checked, value not read |
| To remove afterwards | branch `daywalk`, the Vercel project and its Blob store, the OAuth redirect added for the branch, the `DAYWALK_DATABASE_URL` line, any token and keychain item made for read-backs | DEC-345 |

## Drill environment (temporary, DEC-210; removed after the drill, open item drill-env)

**Removed 2026-11-13 01:26 to 01:35 +07 after the drill (PRG-2020):** restore project `cyberos-drill-restore` (`fscrwdiciqhufufoyghv`), branch `drill`, Blob store `cyberos-drill-blob` (emptied first: 1,198 blobs), Vercel project `cyberos-drill`, the three drill callbacks of the OAuth client, Vercel token `cyberos-drill`, keychain items `vercel-cyberos-drill` and `blob-cyberos-drill`, the two `DRILL…` lines of `app/.env.local`. The table below is kept as the record of what existed.

| Item | Value | Source / date |
|---|---|---|
| Supabase branch | `drill`, ref `cwwtyvfktiwhxioxdqkt`, persistent, no production data, `ap-southeast-1`; created by Stephen 2026-11-12 13:08 +07; no migration pushed yet | `supabase branches list` 2026-11-12 |
| Branch sign-in | Google only (client "CyberOS Supabase Auth"); Site URL `https://cyberos-drill.vercel.app`, redirect `https://cyberos-drill.vercel.app/auth/callback`; callback `https://cwwtyvfktiwhxioxdqkt.supabase.co/auth/v1/callback` added to the OAuth client | providers: `auth/v1/settings` 2026-11-12; URLs and callback as Stephen reported, unverified until the sign-in test |
| Vercel project | `cyberos-drill`, `prj_1MZ0MWnXIYkM5Dbr8kUHBbcxwsmk`, team `cyberskill-world`, function region `sin1`, Node.js 24.x, address `cyberos-drill.vercel.app`; no deployment yet | Vercel API 2026-11-12 |
| Blob store | `cyberos-drill-blob`, private, `sin1`, connected to `cyberos-drill`, Production only | Vercel API 2026-11-12 |
| Variables (Production only, names) | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (sensitive), `APP_ORIGIN`, `GOOGLE_WORKSPACE_DOMAIN`, `ORGANIZATION_NAME`, `FIRST_OWNER_EMAIL`, `CRON_SECRET` (sensitive), `BLOB_READ_WRITE_TOKEN` (sensitive), `BLOB_STORE_ID`, `BLOB_WEBHOOK_PUBLIC_KEY`; values not read | Vercel API 2026-11-12 |
| Access for read-backs | Vercel token `cyberos-drill` (7 days, team scope) in Stephen's keychain item `vercel-cyberos-drill`; revoked at teardown | Stephen, 2026-11-12 |
| To remove afterwards | the restore project (not created yet), branch `drill`, the Blob store, the Vercel project, the OAuth callback, the token and its keychain item | DEC-210 |

## Change log

| Date | Change | By |
|---|---|---|
| 2026-10-01 | Initial snapshot after project creation | Claude, from Stephen's report and CLI listing |
| 2026-10-01 | Vercel Pro team confirmed existing; Blob store `cyberos-blob` recorded | Claude, from Stephen's screenshot |
| 2026-10-01 | Compute Small, automatic RLS, Spend Cap and Vercel alert confirmed; PITR stated permanently off pending P02-8 | Claude, from Stephen's confirmation |
| 2026-10-01 | P02-8 = A: 30-minute exports adopted; Drive second copy recorded; single deploying seat | Claude, from DEC-027..030 |
| 2026-10-02 | F-02 provisioning: Google provider, bucket, staging branch, migrations 0001–0012 on main and staging, S bootstrap row | Claude, from Stephen's actions (PRG-050..056) |
| 2026-10-04 | CLI token renewed as `cyberos-cli-2026-10b`, expires 2027-01-02; older tokens revoked (row added 2026-10-12, the edit of 9b4c48ee had none) | Claude, from PRG-173..175 |
| 2026-10-05 | SSL enforcement on for staging, then for main under its own authorization; TLS verified, plaintext refused (row added 2026-10-12, the edits of ce94de97 and 6ca2314f had none) | Claude, from PRG-287, PRG-298 |
| 2026-10-12 | Schema row brought to 0035 on main and staging and pointed at the generated status line; derives_from adds DEC-026, DEC-027 and DEC-066 beside DEC-023, whose PITR deferral reading is superseded (REC-AUDIT-004 F-085) | Claude (implementer, batch A of DEC-119) |
| 2026-10-14 | Schema row: staging was still shown at 0035 after PRG-794 brought it to 0074; it now points at the `staging-schema:` token (REC-AUDIT-004 F-085) | Claude (implementer), from PRG-794 |
| 2026-10-16 | Schema row: main at 0082 after the push of 0036 to 0082 (PRG-987) | Claude (implementer), from PRG-987 |
| 2026-10-22 | Pilot preview `cyberos-preview` recorded (DEC-158, DEC-159, PRG-1079, PRG-1087); runbook §9 added (T-PILOT01-10) | Claude, from the records |
| 2026-11-10 | GitHub release signing set by Stephen as DEC-242 names it; read back by gh api (PRG-1776) | Claude, from API read-back |
| 2026-11-12 | Drill environment section added: branch `drill`, Vercel project `cyberos-drill`, its Blob store and variables (DEC-210, PRG-2003) | Claude, from CLI and API read-backs and Stephen's reports |
| 2026-11-13 | Drill environment removed after the drill (teardown read back, PRG-2020) | Claude (analyst), from Stephen's actions |
| 2026-11-30 | Daywalk environment section added: branch `daywalk`, Vercel project `cyberos-daywalk`, its Blob store (DEC-345, PRG-2549) | Claude, from CLI and API read-backs and Stephen's reports |
| 2026-12-02 | Daywalk environment removed after SDD-DAY-01's Gate 2 (teardown read back, PRG-2619) | Claude (analyst), from its own and Stephen's actions |
