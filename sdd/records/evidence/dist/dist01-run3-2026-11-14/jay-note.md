Hi Stephen,

I finished the Run 3 install test of SDD (`1.0.0-candidate.3`) following `guide/operator.md` sections 1 through 5 in order.

- **Status:** Installed cleanly (`exit 0`), all post-install checks passed (`migrations`, `row-level security`, `privilege catalog` of 61 entries, `anon executes nothing beyond the catalog`, `first owner`, `sign-in`), signed in as the first owner (`jayrichman@cyberskill.world`, role `S`), checked Organization administration (`/admin`), and created a first project (**`Run 3 Install Test`**, approver `jayrichman@cyberskill.world`).
- **Live URL (left running for your network check):** `https://sdd-dist01-run3.vercel.app` (first project at `https://sdd-dist01-run3.vercel.app/projects/95688e32-e4ef-41ad-8af2-e2bb8324482a`).
- **Attached report:** `install-report.json` (`sha256: 684880aae3b423d80fbf01c07e90709e33e0a3b9bb9de8f796977bbaf10623e3`, schema `0111`, 111 migrations applied, commit `02ccd18532667c57cee9bb0f85fa7b77fa7efd4d`).
- **Cleanup note:** I have kept `install.env` and the stored secrets in place for now and will delete them once you confirm the test is finished.

---

## Short Note

### How long it took
- **2 hours 11 minutes** wall-clock from receiving and verifying the Run 3 archive (`2026-11-14 12:39:58 +0700`) through verifying the created first project (`2026-11-14 14:51:06 +0700`), including waits for manual console sign-ins, CAPTCHA, SMS/email OTPs, and Google OAuth. (The initial handshake took place earlier at `03:00:14 +0700`.)
- `node installer/cli.mjs install` itself took **`45.6s`** (`2026-11-14T07:41:25.413Z` to `2026-11-14T07:42:10.977Z`).

### Where I was unsure or stuck
1. **Stale local archive caught before extraction:** A pre-existing `sdd-1.0.0.tar.gz` in `/Users/anhtrinh/sdd-rc-1.0.0/` hashed to `976bda3413f8f76508107741fee71f89bced89fe6e3bfab5aa7f5326cad3256f` instead of your expected `2737b01044c9c8171185a5596ee5f2f7cb60dbe1fff58a8592879bfdcab88dd2`. I stopped there until I had the Run 3 files.
2. **Account sign-in / verification gates:** Supabase Cloud sign-in/sign-up had no Google login option (offered GitHub, ChatGPT, Enterprise SSO, or Email/Password with CAPTCHA), Vercel's team invite required SMS phone number OTP verification, and creating the first Vercel access token prompted a 6-digit email verification code (`Verify Your Identity`).

### Places where `guide/operator.md` differed from or omitted live UI/CLI behaviour
1. **Section 3 vs. Sections 4–5 ordering:** Section 3 tells the operator to write `install.env` before Section 4 asks to create a new, empty directory and unpack `installer`, while Section 5 runs `node installer/cli.mjs install ... --config install.env` inside that directory. Moving or writing `install.env` into the empty work directory after Section 4 wasn't explicitly mentioned.
2. **Section 2, Step 1 (Supabase UI):**
   - `Project Settings → Data API` opens `Integrations → Data API` (`Overview / Settings / Docs`), and `Project URL` appears under `Project Settings → General`, `Project Settings → API Keys`, or `Data API → Docs` rather than directly on `Data API → Settings`.
   - **Enable automatic RLS** only appears during new project creation and is not present under `Project Settings` or `Database → Settings` on an already-created empty project (`sdd-dist01-run3`).
   - `Project Settings → API Keys` presents new `Publishable` and `Secret` keys by default, while `anon` and `service_role` keys live under the `Legacy API Keys` tab.
3. **Section 2, Step 3 (Supabase Sign In / Providers):**
   - The guide says to "turn off every other provider, email sign-up and anonymous sign-ins." In the live UI, `User Signups` has a global **Allow new users to sign up** toggle ("If this is disabled, new users will not be able to sign up to your application") next to **Allow anonymous sign-ins**. Turning off that global toggle would block new Google OAuth sign-ups as well; email sign-up / password sign-in is actually disabled by turning off the **Email** provider under `Auth Providers`.
4. **Section 2, Steps 4–5 (Vercel UI & CLI):**
   - As Member on team `sdd-dist01-run3`, `Settings → Billing` was viewable read-only (`Pro Plan` / `Pro Trial`), with edit controls showing *"You need additional permissions to manage your team's plan / payment method."*
   - Token creation lives at `Account Settings → Tokens` (`/account/settings/tokens`).
   - `npx --yes vercel@58.5.1 project add ...` prints an interactive CLI upgrade prompt (`Would you like to upgrade now? (Y/n)`) right after creating the project unless stdin is closed (`< /dev/null`).
   - `Settings → Domains` listed `sdd-dist01-run3.vercel.app` immediately after `vercel project add`.
   - Connecting the Private Blob store (`sdd-dist01-run3-blob` in `sin1`) automatically created `BLOB_READ_WRITE_TOKEN` (`Secret`, `Production and Preview`) alongside `BLOB_STORE_ID` and `BLOB_WEBHOOK_PUBLIC_KEY` (`Config`, `Production and Preview`).
   - In the `Add Environment Variable` modal, `Type` defaults to `Secret` (*"You can’t reveal this value after saving"*), so all non-secret variables (including `NEXT_PUBLIC_*`) must be explicitly switched to `Config`.
5. **Section 5 (`installer/cli.mjs install` stdout):**
   - Console stdout masked `https://sdd-dist01-run3.vercel.app` as `[secret]` on the `vercel: ▲ Aliased` and `ok   deploy:` log lines, though `install-report.json` recorded the URL normally.
