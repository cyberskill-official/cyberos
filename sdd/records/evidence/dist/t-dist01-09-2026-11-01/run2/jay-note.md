# SDD 1.0.1 Release Candidate — Second Install Rehearsal Note (Jay)

- **Date / Time**: `2026-11-01 10:52 +07` to `2026-11-01 11:16 +07` (~24 minutes total).
- **Final installer outcome**:
  ```text
  installed: database verified and application deployed (sdd 1.0.1)
  ```
  - Exit code `0`; `install-report.json` SHA-256 `d2fc29ff11328b4f3473c61a70e7faf9079e5e67b3becca4570119e00da4f2f6`.
  - Signed in at `https://sdd-dist01-09.vercel.app` as `jay@cyberskill.world`, admitted automatically as first organization administrator (`S`), verified AI assistance is off (`No profile is in the catalog`), and created the first project **`"Jay first project"`** (approver `jay@cyberskill.world`) in **Organization administration**.

## Places unsure / stuck & guide assessment

1. **All 8 first-run guide gaps resolved in `guide/operator.md` (`sdd 1.0.1`)**:
   - Section 1 now gives `npm install -g supabase@2.119.0 vercel@58.5.1`.
   - Section 2, Step 1 now names the exact current Supabase menu locations (`Project Settings → Data API`, `Project Settings → API Keys`, top-bar `Connect → Session pooler`, and left-sidebar `Database → Settings → SSL Configuration → Download certificate`).
   - Section 2, Step 2 now follows Google Cloud's **Google Auth Platform** flow (`Get started` → **Internal** audience → **Clients**).
   - Section 2, Step 3 defines `<origin>` in place before referencing Step 4.
   - Section 2, Step 4 explicitly specifies **Private** access, nearest region, and ticking **Add a read-write token env var to this connection** for the Blob store, and distinguishes the team's `Settings → General` (`team_...`) from the project's `Settings → General` (`prj_...`).
   - Section 2, Step 5 explicitly explains Vercel's **Type: `Secret` vs `Config`** (noting `Secret` is the default and `NEXT_PUBLIC_*` requires `Config`) and gives `openssl rand -hex 32` for `CRON_SECRET`.
2. **Prebuilt deploy fix verified**:
   - The `deploy` step (`vercel` `58.5.1`) succeeded cleanly from the unpacked release candidate without needing any external `node_modules`.
3. **Two operator configuration stumbles caught by installer preflight/config checks (not guide defects)**:
   - On the first `install` invocation (`11:06 +07`), `SDD_DATABASE_URL` still contained the first run's project reference (`kdnxeeeyhqgmkwmarxsb`); the installer immediately refused with `refused: configuration: SDD_DATABASE_URL names another Supabase project than NEXT_PUBLIC_SUPABASE_URL` before touching the database.
   - On the second `install` invocation (`11:08 +07`), `VERCEL_TOKEN` still held a token that had been revoked after the first run; the installer immediately refused with `refused: configuration: VERCEL_TOKEN cannot read VERCEL_PROJECT_ID in VERCEL_ORG_ID (HTTP 403)` before touching the database.
   - After replacing both values in `run/install.env`, the third invocation (`11:10 +07`) completed end to end.
4. **Everything the guide got wrong**:
   - None found in `sdd 1.0.1`'s `guide/operator.md`.
