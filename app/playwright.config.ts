// Playwright smoke (T-QUAL01-04; DEC-072; plan §3.1b): one happy-path spec per journey J-01…J-05, a screenshot of each
// screen state reached, every spec under the CSP guard (e2e/fixtures.ts). Vitest stays the runner for everything else.
//
//   npm run test:e2e                      local mode (default): builds the app and serves it against a local stand-in for
//                                         the Supabase APIs on PGlite with the real migrations (e2e/support/local-supabase.mjs)
//   E2E_MODE=staging npm run test:e2e     the app, already built and started by the operator against the STAGING branch,
//                                         at E2E_BASE_URL; the harness creates synthetic users and their sessions through
//                                         E2E_SUPABASE_URL (must be the staging branch) with E2E_SUPABASE_ANON_KEY and
//                                         E2E_SUPABASE_SERVICE_ROLE_KEY, E2E_ORGANIZATION_NAME = the app's ORGANIZATION_NAME and
//                                         E2E_SIGN_IN_DOMAIN = the app's GOOGLE_WORKSPACE_DOMAIN.
//                                         Never main: the harness refuses any other project.
//
// Evidence: screenshots go to sdd/records/evidence/e2e/<commit>/<journey>/ with SHA256SUMS and run.json, and a row in
// sdd/records/evidence/e2e/MANIFEST.md (plan §3.1a, ADR-007); E2E_EVIDENCE=0 keeps them in test-results/ only.
// Browsers: PLAYWRIGHT_BROWSERS_PATH as installed on the machine (this version uses Chromium build 1255). The focus smoke runs in
// WebKit too (build 2388), because Safari does not focus a clicked button. `--project=chromium` leaves it out.
import { defineConfig, devices } from "@playwright/test";
import { E2E } from "./e2e/support/env";

export default defineConfig({
  testDir: "e2e",
  testMatch: /.*\.(smoke|selftest)\.spec\.ts$/,
  fullyParallel: false,
  workers: 1,                       // journeys share one database; serialized like remote Vitest runs (plan §3.1b)
  retries: 0,                       // a smoke that needs a retry is a failure
  timeout: 120_000,
  expect: { timeout: 15_000 },
  forbidOnly: true,
  outputDir: "test-results",
  reporter: [["list"], ["./e2e/support/evidence-reporter.ts"]],
  use: {
    ...devices["Desktop Chrome"],
    baseURL: E2E.baseURL,
    viewport: { width: 1280, height: 900 },
    locale: "en-GB",
    timezoneId: "Asia/Saigon",
    trace: "retain-on-failure",
  },
  projects: [
    { name: "chromium" },
    { name: "webkit", testMatch: /focus_main\.smoke\.spec\.ts$/, use: { ...devices["Desktop Safari"], browserName: "webkit", viewport: { width: 1280, height: 900 } } },
  ],
  webServer: E2E.mode === "local" ? [
    { command: "node e2e/support/local-supabase.mjs", url: `${E2E.supabaseURL}/__health`, timeout: 120_000, reuseExistingServer: process.env.E2E_REUSE === "1", stdout: "pipe" },
    {
      // the app as deployed: production build, unchanged; only its Supabase URL and keys point at the local stand-in
      command: `npx next build && npx next start -H 127.0.0.1 -p ${E2E.appPort}`,
      url: E2E.baseURL, timeout: 600_000, reuseExistingServer: process.env.E2E_REUSE === "1",
      env: {
        NEXT_PUBLIC_SUPABASE_URL: E2E.supabaseURL, NEXT_PUBLIC_SUPABASE_ANON_KEY: E2E.anonKey, SUPABASE_SERVICE_ROLE_KEY: E2E.serviceKey,
        // installation configuration (T-DIST01-01; no defaults): a fictitious organization on a reserved domain
        GOOGLE_WORKSPACE_DOMAIN: E2E.signInDomain, ORGANIZATION_NAME: E2E.organizationName,
        NEXT_TELEMETRY_DISABLED: "1", NEXT_IGNORE_INCORRECT_LOCKFILE: "1",
      },
    },
  ] : undefined,
});
