# SDD 1.0.0 Release Candidate — Install Rehearsal Note (Jay)

- **Date / Time**: `2026-10-31 22:41 +07` to `2026-11-01 00:00 +07` (active install progression `23:18 +07` to `00:00 +07`, ~42 minutes; initial stop at `22:41 +07` caught a mis-split SHA-256 check value before opening the archive).
- **Final installer outcome**:
  ```text
  not installed: deploy failed; the database is installed, the application is not deployed
  ```
  - All 96 migrations (`0001`–`0096`) applied cleanly, the first owner email (`jay@cyberskill.world`) was written, and all 6 post-apply `verify` checks passed (`migrations`, `row-level security`, `privilege catalog`, `anon executes nothing beyond the catalog`, `first owner`, `sign-in`).
  - The `deploy` step failed when invoking `vercel` (`58.5.1`) on the unpacked prebuilt output because `.vc-config.json` inside the archive's `.func` directories references `node_modules/…` paths outside `.vercel/output` that are not included in the release archive:
    ```text
    vercel: Error: Please ensure project dependencies have been installed:
    vercel: File does not exist: "node_modules/@swc/helpers/_/_interop_require_default/package.json"
    ```

## Places unsure / stuck & what `guide/operator.md` got wrong

1. **Out-of-band check values (Before Section 1)**:
   - On the first check at `22:41 +07`, `shasum -a 256 sdd-1.0.0.tar.gz` (`976bda3413f8f76508107741fee71f89bced89fe6e3bfab5aa7f5326cad3256f`) differed from the initially supplied SHA-256 in the middle 41 hex characters (and the initially supplied fingerprint lacked the capital `S` in `OkyysSCmu`). Stopped before opening the archive as instructed, then proceeded once the corrected values were supplied.
2. **Section 1 — Missing CLI install commands**:
   - Section 1 states that `supabase` must be at exactly `2.119.0` and `vercel` at exactly `58.5.1`, and gives the `--version` commands, but does not give the command to install those exact versions (`npm install -g supabase@2.119.0 vercel@58.5.1`).
3. **Section 2, Step 1 — Supabase dashboard navigation paths changed**:
   - The guide says `Project Settings → Database → SSL Configuration → Download certificate`, and says to collect the URL, keys, and session pooler connection string "From the project's settings".
   - In the current Supabase dashboard, `Project Settings` no longer has a `Database` item:
     - The CA certificate (`SSL Configuration → Download certificate`) is in the main left sidebar under **`Database → Settings`**.
     - The session pooler port `5432` connection string is under the top-bar **`Connect`** button.
     - The Project URL is under **`Project Settings → Data API`** (or **`Connect`**).
     - The public (`anon` / publishable) and `service_role` / secret keys are under **`Project Settings → API Keys`**.
4. **Section 2, Step 2 — Google Cloud OAuth menu names and order**:
   - The guide says: *"In Google Cloud → APIs & Services → Credentials, create an OAuth client of type Web application... On the OAuth consent screen, choose Internal"*.
   - In Google Cloud's current **Google Auth Platform** (`Overview / Branding / Audience / Clients`), a fresh project shows *"Google Auth Platform not configured yet"* and requires clicking **`Get started`** (setting App Information, choosing **`Internal`** under **Audience**, and Contact Information) **before** it allows creating an OAuth client under **`Clients`**.
5. **Section 2, Step 3 — Forward-reference to Step 4's application origin**:
   - Step 3 instructs setting Supabase's `Site URL` and `Redirect URLs` to *"your application's origin (step 4)"* before Step 4 has decided the application's origin.
6. **Section 2, Step 4 — Vercel `Create Blob Store` modal defaults & `Team ID`**:
   - The guide says: *"Connect a Blob store to the project (Storage → Create → Blob); Vercel adds `BLOB_READ_WRITE_TOKEN` to its environment."*
   - In the `Create Blob Store` modal:
     - The checkbox **`Add a read-write token env var to this connection`** is **unchecked by default**. Without checking it, Vercel only creates `BLOB_STORE_ID` and `BLOB_WEBHOOK_PUBLIC_KEY` and does **not** add `BLOB_READ_WRITE_TOKEN`.
     - The modal also asks for **Access** (`Private (Recommended)` vs `Public`) and **Region**, neither of which the guide mentions (`Private` is required so database exports and attachments are not public).
   - Finding `Team ID` (`team_...`) under Team `Settings → General` was also easy to confuse with Project `Settings → General` (`prj_...`).
7. **Section 2, Step 5 — Vercel Environment Variables `Secret` vs `Config` type & `CRON_SECRET`**:
   - The guide says *"mark it Sensitive"* for `SUPABASE_SERVICE_ROLE_KEY` and `CRON_SECRET`.
   - Vercel's `Add Environment Variable` dialog now uses **Type: `Secret` vs `Config`**, with **`Secret` selected by default**. Entering `NEXT_PUBLIC_SUPABASE_URL` or `NEXT_PUBLIC_SUPABASE_ANON_KEY` with the default `Secret` type fails with:
     `Environment variables with a public framework prefix cannot use 'visibility: secret'. Use 'visibility: config' instead.`
     The guide should tell the operator to switch Type to **`Config`** for the 6 non-secret variables and keep **`Secret`** for `SUPABASE_SERVICE_ROLE_KEY` and `CRON_SECRET`.
   - The guide also asks for *"a random value of at least 16 characters"* for `CRON_SECRET` without giving a generation command (e.g. `openssl rand -hex 16`).
