// Self-test of the CSP guard the smoke specs run under (AC-38; e2e/csp-guard.ts): a page whose policy blocks an inline
// script must be reported — through the context-wide install the smoke fixtures use, and through installCspGuard(page),
// whose assertNone() then throws. The fixtures' teardown fails a smoke spec on any such report. Runs offline (no app).
import { test as base, expect, type Page } from "@playwright/test";
import { installCspGuard, installCspGuardOnContext, pageViolations } from "./csp-guard";

const seeded = async (page: Page) => {
  await page.route("https://csp-selftest.invalid/", (r) => r.fulfill({ contentType: "text/html", headers: { "content-security-policy": "script-src 'none'" },
    body: "<!doctype html><title>seeded</title><script>document.title = 'ran'</script>" }));
  await page.goto("https://csp-selftest.invalid/");
  expect(await page.title()).toBe("seeded");   // the inline script was blocked, not run
};

base("CSP guard reports a seeded violation", async ({ page, context }) => {
  await installCspGuardOnContext(context);   // the same install the smoke fixtures make
  await seeded(page);
  await expect.poll(async () => (await pageViolations(page)).length).toBeGreaterThan(0);
});

base("CSP guard per page: assertNone() fails on a seeded violation", async ({ page }) => {
  const csp = await installCspGuard(page);
  await seeded(page);
  await expect.poll(async () => (await csp.violations()).length).toBeGreaterThan(0);
  await expect(csp.assertNone()).rejects.toThrow(/CSP violations/);
});
