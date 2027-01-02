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

test("KEPT-TEXT 3 the sign-out asks when the tab keeps unsaved text", async ({ page, harness }) => {
  const project = await harness.project("KEPT-TEXT third project");
  const d = await harness.rpc<{ draft_id: string }>("create_draft", { p_project: project, p_title: "Sign-out draft", p_actor: harness.id("approver"), p_request_id: randomUUID() });
  await harness.signInAs("approver");
  await page.goto(`/projects/${project}/drafts/${d.draft_id}`);
  await page.getByRole("textbox", { name: "Draft content (JSON)" }).fill("first-text");
  // another page of the same tab asks too
  await page.goto("/help");
  const out = page.getByRole("button", { name: "Sign out", exact: true });
  await out.click();
  await expect(page.getByText("This browser holds text that you did not save or send. The sign-out deletes this text, in this tab and in the other tabs.")).toBeFocused();
  await page.getByRole("button", { name: "Go back" }).click();
  await expect(out).toBeFocused();
  expect(await kept(page)).toContain("first-text");
  await out.click();
  await page.getByRole("button", { name: "Sign out and delete the text" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Sign in" })).toBeVisible();
  expect(await kept(page)).toBe("{}");
  // with no unsaved text, one press signs out
  await harness.signInAs("approver");
  await page.goto("/help");
  await out.click();
  await expect(page.getByRole("heading", { level: 1, name: "Sign in" })).toBeVisible();
});

test("KEPT-TEXT 4 a save goes out only for the account that its page shows", async ({ page, context, harness }) => {
  const project = await harness.project("KEPT-TEXT fourth project", ["developer"]);
  const d = await harness.rpc<{ draft_id: string }>("create_draft", { p_project: project, p_title: "Two tabs", p_actor: harness.id("approver"), p_request_id: randomUUID() });
  const address = `/projects/${project}/drafts/${d.draft_id}`;
  const box = page.getByRole("textbox", { name: "Draft content (JSON)" }); const save = page.getByRole("button", { name: "Save", exact: true });
  await harness.signInAs("approver");
  await page.goto(address);
  await box.fill('{"intent":"first-text"}');
  // a second tab of the same browser with another account
  const second = await context.newPage();
  await harness.signInAs("developer");
  await second.goto(address);
  await expect(second.getByRole("banner").getByText(PEOPLE.developer.email)).toBeVisible();
  const answer = page.waitForResponse((r) => r.request().method() === "PUT");
  await save.click();
  expect((await answer).status()).toBe(403);
  await expect(page.getByRole("alert").filter({ hasText: "Copy the text that you want to keep." })).toBeVisible();
  await expect(box).toHaveValue('{"intent":"first-text"}');
  expect(await kept(page)).toBe("{}");
  await second.reload();
  await expect(second.getByText("version 0")).toBeVisible();
  await expect(second.getByRole("textbox", { name: "Draft content (JSON)" })).toHaveValue("{}");
  // the first account signs in again in the second tab, and the same press saves
  await harness.signInAs("approver");
  await save.click();
  await expect(page.getByText("Saved as version 1")).toBeVisible();
});

test("KEPT-TEXT 5 a sign-out reaches the other tabs of its person, and only a sign-out", async ({ page, context, harness }) => {
  const project = await harness.project("KEPT-TEXT fifth project", ["developer"]);
  const d = await harness.rpc<{ draft_id: string }>("create_draft", { p_project: project, p_title: "Other tab", p_actor: harness.id("approver"), p_request_id: randomUUID() });
  const address = `/projects/${project}/drafts/${d.draft_id}`;
  const box = page.getByRole("textbox", { name: "Draft content (JSON)" }); const restore = page.getByRole("button", { name: "Restore it" });
  const second = await context.newPage(); const out = second.getByRole("button", { name: "Sign out", exact: true });
  const signIn = (p: Page) => p.getByRole("heading", { level: 1, name: "Sign in" });
  await harness.signInAs("approver");
  await page.goto(address); await box.fill("first-text");

  // the session ends by itself: the other tab keeps the text
  await harness.signOut();
  await second.goto("/help"); await expect(signIn(second)).toBeVisible();
  await expect(box).toHaveValue("first-text"); expect(await kept(page)).toContain("first-text");

  // another person signs out in the second tab: the tab of the first person keeps the text
  await harness.signInAs("developer");
  await second.goto("/help"); await second.bringToFront();
  await out.click(); await expect(signIn(second)).toBeVisible();
  await expect(box).toHaveValue("first-text"); expect(await kept(page)).toContain("first-text");

  // the person signs out in the second tab, which holds no text; the first tab is in the background
  await harness.signInAs("approver");
  await second.goto("/help"); await second.bringToFront();
  await out.click();
  await expect(second.getByText("This browser holds text that you did not save or send.")).toBeVisible();
  await second.getByRole("button", { name: "Sign out and delete the text" }).click();
  await expect(signIn(second)).toBeVisible();
  await expect(signIn(page)).toBeVisible();
  expect(await kept(page)).toBe("{}");
  // nothing of this person stays in the browser after the sign-out
  expect(await page.evaluate((id) => Object.keys(localStorage).filter((k) => k.includes(id)), harness.id("approver"))).toEqual([]);

  // a frozen tab takes it when it wakes
  await harness.signInAs("approver");
  await page.goto(address); await box.fill("second-text");
  await second.goto("/help"); await second.bringToFront();
  const cdp = await context.newCDPSession(page);
  await cdp.send("Page.setWebLifecycleState", { state: "frozen" });
  await out.click();
  await expect(signIn(second).or(second.getByRole("button", { name: "Sign out and delete the text" }))).toBeVisible();
  if (!(await signIn(second).isVisible())) await second.getByRole("button", { name: "Sign out and delete the text" }).click();
  await expect(signIn(second)).toBeVisible();
  await cdp.send("Page.setWebLifecycleState", { state: "active" });
  await expect(signIn(page)).toBeVisible();
  expect(await kept(page)).toBe("{}");

  // a tab with no page of the application at the sign-out offers nothing when it loads again
  await harness.signInAs("approver");
  await page.goto(address); await box.fill("third-text");
  await page.goto("about:blank");
  await second.goto("/help"); await out.click(); await expect(signIn(second)).toBeVisible();
  await harness.signInAs("approver");
  await page.goto(address);
  await expect(box).toHaveValue("{}"); await expect(restore).toHaveCount(0);
  expect(await kept(page)).toBe("{}");
});
