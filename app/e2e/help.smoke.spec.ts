// Help (T-DAY01-07; plan §6 rows DAY-02 and 77; REQ-DAY-07, REQ-DAY-08; AC-DAY-02, AC-77 help part): signed out, /help shows the
// sign-in screen; a person signed in and not admitted reaches help from the waiting statement's Help link; every screen reached has
// the Help link in its frame, and on each the first use of every glossary term links to its help entry; the stage line links to the
// journey with its stage marked; loading help writes no request-log row and nothing to local or session storage.
import { createClient } from "@supabase/supabase-js";
import type { Page } from "@playwright/test";
import { test, expect, content } from "./fixtures";
import { E2E } from "./support/env";
import { pageStructure, structureProblems } from "./support/structure";
import { pageTermUses, pageWording, termLinkProblems, wordingProblems } from "./support/wording";

const service = createClient(E2E.supabaseURL, E2E.serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
const requestLogRows = async () => { const { data, error } = await service.from("request_log").select("*"); if (error) throw new Error(error.message); return (data ?? []).length; };
const storage = (p: Page) => p.evaluate(() => [localStorage.length, sessionStorage.length]);

// this smoke signs in as its own waiting person and admits them after it, so J-01 still admits the last waiting person (open low 8)
test.afterEach(async ({ harness }) => { await harness.admitIfWaiting("helpreader"); });

test("help signed out, from the waiting statement, on every screen, the stage line, nothing written", async ({ page, harness }) => {
  test.setTimeout(240_000);
  // signed out: the sign-in screen, with its one action
  await harness.people("approver"); await harness.signOut();
  await page.goto("/help");
  await expect(page.getByRole("heading", { level: 1, name: "Sign in" })).toBeVisible();
  await expect(page.locator("[data-app-frame]")).toHaveCount(0);
  await expect(page.locator("[id^=term-]")).toHaveCount(0);

  // signed in, not admitted: the waiting statement carries the Help link, and help opens with its three parts
  await harness.signInAs("helpreader");
  await page.goto("/");
  await page.locator("[data-purpose]").getByRole("link", { name: "Help" }).click();
  await expect(page).toHaveURL(/\/help$/);
  await expect(page.getByRole("heading", { level: 1, name: "Help" })).toBeVisible();
  await expect(page.locator("main h2")).toHaveText(["Glossary", "The journey", "The roles"]);
  expect([...structureProblems(await pageStructure(page), false, { trail: false }), ...wordingProblems(await pageWording(page))]).toEqual([]);
  await harness.shot(page, "help-not-admitted");

  // every screen reached: the Help link in the frame, and each term's first use a link to its entry
  const project = await harness.project("Help project", ["developer"]);
  const { packageId, revisionId } = await harness.approvedRevision(project, "developer", content("Help"));
  const P = `/projects/${project}`; const K = `${P}/packages/${packageId}`;
  await harness.signInAs("approver");
  const found: Array<{ address: string; problems: string[] }> = [];
  for (const address of ["/", "/devices", "/admin", P, `${P}?tab=people`, K, `${K}/revisions/${revisionId}`, "/help"]) {
    await page.goto(address);
    await expect(page.locator("h1")).toHaveCount(1);
    const problems = [...termLinkProblems(await pageTermUses(page))];
    if ((await page.locator('[data-app-frame] a[href="/help"]').count()) !== 1) problems.push("no Help link in the frame");
    if (problems.length) found.push({ address, problems });
  }
  expect(found).toEqual([]);

  // the stage line links to its stage in the journey, marked as the current one
  await page.goto(K);
  const stage = await page.locator("[data-stage]").first().getAttribute("data-stage");
  await page.locator("[data-stage]").first().getByRole("link").first().click();
  await expect(page).toHaveURL(new RegExp(`/help\\?stage=${stage}#stage-${stage}$`));
  await expect(page.locator('[aria-current="step"]')).toHaveAttribute("id", `stage-${stage}`);
  await harness.shot(page, "help-stage-marked");

  // loading help writes no row and nothing to the browser's storage
  await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
  const before = await requestLogRows();
  await page.goto("/help?stage=work"); await page.waitForLoadState("networkidle");
  await page.goto("/help"); await page.waitForLoadState("networkidle");
  expect(await requestLogRows()).toBe(before);
  expect(await storage(page)).toEqual([0, 0]);
});
