// unsaved-text (REQ-J02-04; spec section 13): the unsaved text of a draft is kept per person, run in a real browser. The unit test
// of the same rules is tests/ui/kept_text.test.ts.
import { randomUUID } from "node:crypto";
import type { Page } from "@playwright/test";
import { test, expect, PEOPLE } from "./fixtures";

const kept = (p: Page) => p.evaluate(() => JSON.stringify({ ...sessionStorage }));

test("KEPT-TEXT 1 unsaved text is kept per person", async ({ page, harness }) => {
  const project = await harness.project("KEPT-TEXT project", ["developer"]);
  const d = await harness.rpc<{ draft_id: string }>("create_draft", { p_project: project, p_title: "Shared draft", p_actor: harness.id("approver"), p_request_id: randomUUID() });
  const address = `/projects/${project}/drafts/${d.draft_id}`;
  const box = page.getByRole("textbox", { name: "Draft content (JSON)" }); const restore = page.getByRole("button", { name: "Restore it" });

  // a key that names no person is removed
  await harness.signInAs("approver");
  await page.goto("/help");
  await page.evaluate((id) => sessionStorage.setItem(`cyberos:draft:${id}:unsaved`, "no-person-text"), d.draft_id);
  await page.goto(address);
  await expect.poll(() => kept(page)).not.toContain("no-person-text");
  await expect(restore).toHaveCount(0);

  // the person gets the text back after a new sign-in
  await box.fill('{"intent":"first-text"}');
  await harness.signOut();
  await page.goto(address);
  await expect(page.getByRole("heading", { level: 1, name: "Sign in" })).toBeVisible();
  await harness.signInAs("approver");
  await page.goto(address);
  await restore.click();
  await expect(box).toHaveValue('{"intent":"first-text"}');

  // the page offers and keeps only the text of its person
  await harness.signInAs("developer");
  await page.goto(address);
  await expect(page.getByRole("banner").getByText(PEOPLE.developer.email)).toBeVisible();
  await expect.poll(() => kept(page)).not.toContain("first-text");
  await expect(restore).toHaveCount(0);
  await expect(box).toHaveValue("{}");
});

test("KEPT-TEXT 2 each screen keeps only the text of its person", async ({ page, harness }) => {
  const project = await harness.project("KEPT-TEXT second project", ["developer"]);
  const d = await harness.rpc<{ draft_id: string }>("create_draft", { p_project: project, p_title: "Other draft", p_actor: harness.id("approver"), p_request_id: randomUUID() });
  await harness.signInAs("approver");
  await page.goto(`/projects/${project}/drafts/${d.draft_id}`);
  await page.getByRole("textbox", { name: "Draft content (JSON)" }).fill("first-text");
  expect(await kept(page)).toContain("first-text");
  await harness.signInAs("developer");
  await page.goto("/");
  await expect.poll(() => kept(page)).not.toContain("first-text");
});
