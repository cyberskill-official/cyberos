---
id: OPS-CLOUD-001
title: Cloud Claude Code sessions — environment and working rules
version: 0.1
status: living annex — never holds secrets
derives_from: DEC-078; DEC-079; C-37; DEC-169; DEC-170; DEC-176; DEC-066; DEC-069 as amended by DEC-078
---

# Cloud Claude Code sessions

A cloud session (claude.ai/code, the Claude app, `claude --cloud`) works on this repository like a local one. Since constitution v0.8 (C-37, DEC-169 to DEC-172) the agent carries its own work through delivery in a cloud session as in a local one: push its branch, open the pull request, follow and fix the checks, merge when the conditions hold, delete the branch (AGENTS.md, "Delivery"). Its GitHub access is the session's own GitHub connection, which the cloud proxy supplies on every request (DEC-170 as restated by DEC-176); the proxy refuses GraphQL and deleting a branch, so Stephen deletes the merged branch. Earlier rules (C-37 v0.5 to v0.7: the agent pushed only its session branch and Stephen opened and merged) are superseded.

## Working rules

- Commit on the session branch, one task per commit as AGENTS.md says. At the end of the work, run the checks in a single-branch clone (PRG-324), then push the session branch (`git push -u origin <session branch>`; on Stephen's machine `origin` is an SSH remote with a read-only deploy key, so the agent pushes there over HTTPS by the command in AGENTS.md, Delivery, DEC-444) and carry it through pull request and merge as AGENTS.md "Delivery" says. Never push `impl/first-wave`, a tag or another session's branch, never force-push, never approve a pull request or review your own work. End the session's report with the pull request link and whether it merged.
- Everything else in AGENTS.md applies unchanged: the arrival protocol, per-action authorization for consequential steps, staging before main, migrations to main only under DEC-066 per-push authorization, no test run against main.
- The environment holds the production connection string and service-role key (Stephen's choice in DEC-078). Since DEC-079 an Anthropic-hosted cloud session does no database work at all — read-only checks, dry runs and main pushes run in Remote Control on Stephen's Mac — so a cloud session never uses them. Removing them and the Supabase CLI token from the environment is open as `cloud-secrets` (PRG-399). *(Corrected 2026-10-05, REC-AUDIT-003: this line used to allow their use, contradicting DEC-079.)*
- Only `STAGING_DATABASE_URL` points the test suite at a database, and `app/tests/db.ts` refuses any database other than the staging branch.
- Timestamps: the VM has no time zone set; use `TZ=Asia/Ho_Chi_Minh date '+%Y-%m-%d %H:%M %z'` or the UTC fallback in AGENTS.md. The session-start hook prints the current time.

## Environment (claude.ai/code → environment → Edit)

Use a **personal** environment, never an organization-shared one: anyone who can use an environment can read its variables and setup script.

**Name:** `cyberos`.

**Network access:** Custom, with "Also include default list of common package managers" checked, and these allowed domains:

```text
*.supabase.com
*.supabase.co
```

**Environment variables** (`.env` format; paste the values from `app/.env.local` on Stephen's machine, plus the Supabase CLI token):

```text
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
STAGING_DATABASE_URL=
PRODUCTION_DATABASE_URL=
SUPABASE_ACCESS_TOKEN=
```

No `GH_TOKEN`: the proxy replaces any token a request carries, so it was never used and is removed (DEC-176, superseding DEC-170's token).

**Setup script** (runs as root on Ubuntu 24.04 before Claude Code starts; cached for about seven days when it finishes within five minutes):

```bash
#!/bin/bash
# CyberOS cloud environment (sdd/plan/ops/cloud-sessions.md). Node 22 and PostgreSQL 16 (psql) are pre-installed.
npm install -g supabase >/tmp/setup-supabase.log 2>&1 || echo "supabase CLI not installed; see /tmp/setup-supabase.log"
exit 0
```

The repository's `.claude/settings.json` runs `sdd/tools/cloud_session_start.sh` at every session start: in the cloud it runs `npm ci` in `app/` when `node_modules` is missing or older than the lockfile and prints the Node and Supabase CLI versions and the time; on a local machine it exits at once.

## First cloud session: checks before relying on it

Run these in the first session and record the results in a progress row:

1. `cd app && node scripts/readonly-checks.mjs STAGING_DATABASE_URL`. Cloud sessions send outbound traffic through Anthropic's HTTP/HTTPS security proxy; whether a Postgres connection to `*.pooler.supabase.com:5432` gets through is not documented. "RESULT: privileges and RLS as expected" means the database steps (remote runs, staging pushes, read-only checks) can run in the cloud. A hang or connection error means they stay on Stephen's machine.
2. `supabase --version`. The CLI's installer downloads from GitHub releases, which the cloud proxy may refuse; if it is missing, CLI steps stay local.
3. `gh api repos/cyberskill-official/cyberos --jq '.full_name, .permissions.push'`: the session reaches the repository with push access, so the agent can open and merge its pull request (C-37 v0.8, DEC-170). If it does not, stop and tell Stephen. Do not use `gh auth status` here: it checks the token over GraphQL, which the cloud proxy refuses with 403 ("GitHub GraphQL is not available from Claude Code sessions"), and `gh` reports that as an invalid token. The proxy also replaces whatever token a request carries with the session's own GitHub credential (a made-up `GH_TOKEN` answers as zintaen), so a cloud session cannot test `GH_TOKEN` itself (PRG-1235, DEC-176).

### Results of the first cloud session (2026-10-05, PRG-310)

1. **Postgres is not reachable from the cloud.** `readonly-checks.mjs STAGING_DATABASE_URL` hung until killed; a bare TCP connect to `aws-0-ap-southeast-1.pooler.supabase.com:5432` timed out. The proxy's own notes (`/root/.ccr/README.md`, "Not supported through the proxy") list raw-TCP databases as unsupported. So remote runs, staging and main pushes, `supabase db …` commands and the read-only checks **stay on Stephen's machine**. HTTPS works: the project's REST endpoint answers and the Management API answered 200 with the CLI token.
2. **Supabase CLI** 2.119.0 is installed by the setup script. Its HTTPS (Management API) commands can run here; its database commands cannot (point 1).
3. **Create PR**: not offered while the branch is unpushed (PRG-319, check failed). Resolved by C-37 v0.5 (DEC-081): the agent pushes the session branch and Stephen opens the PR on GitHub. Create PR was still not visible for a pushed branch (PRG-337). It appeared later the same day (PRG-349): Create PR on the session screen opened #238, #240–#243 for the pushed session branches, each with author zintaen (Stephen's account), so DEC-069 and the non-author approval of review-evidence hold. Its generated description twice overstated the checks (#238, #243); the agent compares the description with the task rows and corrects it on GitHub with Stephen's approval. After a merge GitHub deletes the session branch; the next task's push recreates it, and a **new** PR is needed — the merged one never picks up later commits (PR #240 was missed once, PRG-351).

**In-process test runs in a cloud session (PRG-347).** The `cyberos` environment exports `STAGING_DATABASE_URL` (so `app/tests/db.ts` switches to remote mode and every database test hangs at the unreachable pooler until its 60 s hook timeout) and `NODE_ENV=development` (so the `next build` inside `tests/api/headers.test.ts` fails prerendering `/404`). Run the PGlite suite as `cd app && env -u NODE_ENV -u STAGING_DATABASE_URL -u PRODUCTION_DATABASE_URL npm test`; CI and the Mac are unaffected.

Also found: the cloud checkout is a **shallow clone without tags**. `status.py` then shows the custody tags as missing and reports false ledger failures for commits older than the clone depth (24 for PRG-184). Run `git fetch --unshallow --tags origin` before trusting `status.py` in a cloud session; with full history it reported 0 failures. (Open: `cloud-shallow-clone`, the session-start hook could do this.)

## Database steps: Remote Control on Stephen's Mac (DEC-079)

An Anthropic-hosted cloud session cannot reach Postgres at any network level: its proxy carries HTTP/HTTPS only (results above). Database steps run instead in a Claude Code session on Stephen's Mac that he drives from claude.ai/code or the Claude app, using Remote Control. It uses the Mac's network, files and `app/.env.local`.

Start it (once per working stretch):

1. On the Mac, in the repository root (the folder with AGENTS.md): `claude remote-control`. The first run asks `Enable Remote Control? (y/n)` and, in a folder not yet trusted, `Trust <directory>? [y/N]`; answer `y` to both. The command needs a claude.ai sign-in (`claude`, then `/login`), not an API key.
2. Open the session from the list at claude.ai/code, or scan the QR code (spacebar toggles it) with the Claude app.
3. Give it the usual kickoff prompt from AGENTS.md, then the database step, for example `cd app && set -a && source .env.local && set +a && node scripts/readonly-checks.mjs STAGING_DATABASE_URL`.

Already in a Claude Code session on the Mac? `/remote-control` (or `/rc`) connects that session instead. Ctrl+C stops the server; `claude remote-control` in the same folder brings its sessions back for about four hours.

Rules: it is a local session, so AGENTS.md applies as on the Mac. The agent carries its own work through delivery as AGENTS.md "Delivery" says (C-37 v0.8); main pushes keep DEC-066 per-push authorization. If the Mac sleeps or drops off the network, the session reconnects when it is back; nothing runs while it is away. Keep one writing session per clone: do not run a cloud session and a Remote Control session on the same branch at the same time.

What goes where:

| Work | Where |
|---|---|
| Code, records, in-process (PGlite) tests, status tool | Cloud session or Remote Control |
| Read-only checks, staging pushes, remote suite, main pushes (DEC-066) | Remote Control (or at the Mac) |
| Dashboard settings, browser sign-ins | Stephen, by hand |

## What stays on Stephen's machine regardless

Dashboard settings (SSL enforcement, Auth, branching), anything needing a browser sign-in, and every database step (through Remote Control from anywhere, DEC-079).
