# T-DIST01-09 observer log

Observer: Anh. Installer: Jay. Release: sdd 1.0.0 candidate.
Started (date, time +07): 2026-10-31 23:18 +07 (after 22:41 +07 pre-open SHA-256 check caught the mis-split check values)
Ended (date, time +07): 2026-11-01 00:00 +07
Outcome (last installer line, or where the run stopped): not installed: deploy failed; the database is installed, the application is not deployed

Answer only with a pointer into the guide ("see section 2 step 3") or "the guide does not say". Never explain, never take
the keyboard. Log every question, including the ones answered by a pointer.

| # | Time | Guide section Jay was in | Jay's question or stumble (Jay's words) | Answer given | Guide gap? |
|---|---|---|---|---|---|
| 1 | 23:21 +07 | Section 1 | `supabase` and `vercel` are not installed; how do I install the exact versions 2.119.0 and 58.5.1? | the guide does not say | yes |
| 2 | 23:25 +07 | Section 2, step 1 | In Supabase `Project Settings`, there is no `Database` tab for `SSL Configuration → Download certificate` or the connection string. | the guide does not say | yes |
| 3 | 23:32 +07 | Section 2, step 2 | Google Cloud shows `Google Auth Platform not configured yet` (`Overview / Branding / Audience / Clients`) instead of `APIs & Services → Credentials` and requires configuring the platform before creating a client. | the guide does not say | yes |
| 4 | 23:44 +07 | Section 2, step 4 | In Vercel's `Create Blob Store` dialog, `Add a read-write token env var to this connection` is unchecked by default (only `BLOB_STORE_ID` and `BLOB_WEBHOOK_PUBLIC_KEY` are listed), and it asks for `Private` vs `Public` access and Region. | the guide does not say | yes |
| 5 | 23:46 +07 | Section 2, step 4 | Opened Project `Settings → General` (`prj_...`) instead of Team `Settings → General` when looking for `Team ID` (`team_...`). | see section 2 step 4 ("the team ID is under the team's Settings → General") | yes (easy to confuse project vs team Settings → General) |
| 6 | 23:48 +07 | Section 2, step 5 | Vercel `Add Environment Variable` defaults to `Type: Secret` and rejects `NEXT_PUBLIC_SUPABASE_ANON_KEY` with `Environment variables with a public framework prefix cannot use 'visibility: secret'. Use 'visibility: config' instead.` | the guide does not say | yes |
| 7 | 23:56 +07 | Section 5 | First run refused: `SUPABASE_SERVICE_ROLE_KEY is malformed` (pasted the `anon` key twice instead of the `service_role` key). | see section 3 (`SUPABASE_SERVICE_ROLE_KEY`: the project's service-role or secret key) | no |
| 8 | 23:59 +07 | Section 5 | Second run applied all 96 migrations and passed all 6 `verify` checks, then failed at `deploy` with `vercel: Error: Please ensure project dependencies have been installed: File does not exist: "node_modules/@swc/helpers/_/_interop_require_default/package.json"`. | stopped per `for-jay.md` (`not installed:`) | release archive / builder defect |
