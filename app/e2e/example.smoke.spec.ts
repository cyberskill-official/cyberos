// The example (T-DAY01-08; plan §6 rows DAY-06 and 77; REQ-DAY-09; AC-DAY-06, AC-77 example part): signed out, /help/example shows
// the sign-in screen; a person not admitted reaches it from the waiting statement's Help link through the journey; walking every
// stage for every role shows the nine stages, each view marked "Example, not a record", sends no request other than GET (every
// request of the page captured), writes no request-log row, leaves the row count of every table unchanged and nothing in the
// browser's storage.
import { createClient } from "@supabase/supabase-js";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test, expect } from "./fixtures";
import { E2E } from "./support/env";
import { pageStructure, structureProblems } from "./support/structure";
import { pageWording, wordingProblems } from "./support/wording";
import { STAGES } from "../src/ui/steps";
import { ROLES } from "../src/ui/roles";

const service = createClient(E2E.supabaseURL, E2E.serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
// every table the migrations create; one a later migration dropped answers an error, counted as such both times
const MIGRATIONS = join(__dirname, "..", "supabase", "migrations");
const TABLES = [...new Set(readdirSync(MIGRATIONS).filter((f) => f.endsWith(".sql"))
  .flatMap((f) => [...readFileSync(join(MIGRATIONS, f), "utf8").matchAll(/create table (?:if not exists )?(?:public\.)?([a-z_][a-z0-9_]*)/gi)].map((m) => m[1].toLowerCase())))].sort();
const counts = async () => Object.fromEntries(await Promise.all(TABLES.map(async (t) => {
  const { data, error } = await service.from(t).select("*");
  return [t, error ? "unreadable" : (data ?? []).length] as const;
})));

// this smoke signs in as its own waiting person and admits them after it, so J-01 still admits the last waiting person (open low 8)
test.afterEach(async ({ harness }) => { await harness.admitIfWaiting("example"); });

test("example signed out, from the waiting statement, every stage for every role, GET only, nothing written", async ({ page, harness }) => {
  test.setTimeout(300_000);
  await harness.people("approver"); await harness.signOut();
  await page.goto("/help/example?stage=work&role=member");
  await expect(page.getByRole("heading", { level: 1, name: "Sign in" })).toBeVisible();
  await expect(page.getByText("Example, not a record")).toHaveCount(0);

  // a person not admitted: My work's waiting statement, Help, the journey's link to the example
  await harness.signInAs("example");
  await page.goto("/");
  await page.locator("[data-purpose]").getByRole("link", { name: "Help" }).click();
  await page.locator("#stage-plan-approval").getByRole("link", { name: "See the example at this stage" }).click();
  await expect(page).toHaveURL(/\/help\/example\?stage=plan-approval$/);
  await expect(page.locator("[data-example-view]")).toHaveCount(4);

  expect(TABLES.length).toBeGreaterThan(30);
  const before = await counts();
  const methods: string[] = [];
  page.on("request", (r) => methods.push(`${r.method()} ${new URL(r.url()).pathname}`));
  await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
  for (const role of ROLES) for (const [stage, s] of Object.entries(STAGES)) {
    await page.goto(`/help/example?stage=${stage}&role=${role.id}`);
    await expect(page.locator(`[data-stage="${stage}"]`)).toContainText(s.title);
    const views = page.locator("[data-example-view]");
    await expect(views).toHaveCount(4);
    for (const v of await views.all()) await expect(v.getByText("Example, not a record")).toBeVisible();
    await expect(page.locator("[data-example-action]")).toContainText(role.words);
    await expect(page.locator("main form, main button, main input, main select, main textarea, main a[href^='/api/']")).toHaveCount(0);
    // the structure and wording checks, each term's first use linked to help included
    expect([...structureProblems(await pageStructure(page), false, { trail: false }), ...wordingProblems(await pageWording(page))], `${stage} as ${role.id}`).toEqual([]);
  }
  await harness.shot(page, "example-accepted");
  // the example's own links are ordinary navigations too
  await page.locator('nav[aria-label="Example stage"]').getByRole("link").first().click();
  await expect(page).toHaveURL(/stage=no-revision/);
  await page.waitForLoadState("networkidle");

  expect(methods.length).toBeGreaterThan(0);
  expect(methods.filter((m) => !m.startsWith("GET "))).toEqual([]);
  expect(await counts()).toEqual(before);
  expect(await page.evaluate(() => [localStorage.length, sessionStorage.length])).toEqual([0, 0]);
});
