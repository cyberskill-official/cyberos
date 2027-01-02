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
  await expect(page.getByRole("alert").filter({ hasText: "If you typed text here that you want to keep, copy it." })).toBeVisible();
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

  // a frozen tab takes it when it wakes. The frozen state of this test browser can still answer the question, so both ways are right here;
  // the unit test (tests/ui/signed_out.test.ts) has the tab that does not answer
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
  await second.goto("/help"); await out.click();
  await expect(second.getByText("This page cannot see if another tab holds such text.")).toBeVisible();
  await second.getByRole("button", { name: "Sign out and delete the text" }).click(); await expect(signIn(second)).toBeVisible();
  await harness.signInAs("approver");
  await page.goto(address);
  await expect(box).toHaveValue("{}"); await expect(restore).toHaveCount(0);
  expect(await kept(page)).toBe("{}");
});

test("KEPT-TEXT 6 text in a form counts, and a press on a page of another account changes nothing of the account of now", async ({ page, context, harness }) => {
  const project = await harness.project("KEPT-TEXT sixth project", ["developer"]);
  const d = await harness.rpc<{ draft_id: string }>("create_draft", { p_project: project, p_title: "Account of now", p_actor: harness.id("approver"), p_request_id: randomUUID() });
  const second = await context.newPage(); const wrong = page.getByLabel("What went wrong"); const banner = (p: Page) => p.getByRole("banner");
  await harness.signInAs("approver");
  await page.goto("/notes");
  await page.getByLabel("Place found (a screen, a file or a command)").fill("a screen"); await wrong.fill("typed-text");
  await page.getByLabel("The proposed change").fill("a change"); await page.getByLabel("The evidence (no project content and no secret)").fill("a test");

  // a sign-out in another tab asks, and Go back keeps the text
  await second.goto("/help"); await second.bringToFront();
  await second.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(second.getByText("This browser holds text that you did not save or send.")).toBeVisible();
  await second.getByRole("button", { name: "Go back" }).click(); await expect(wrong).toHaveValue("typed-text");

  const third = await context.newPage(); await third.goto("/help");   // one more page of the first account
  // another account signs in and writes in the second tab; the first page cannot write for it
  await harness.signInAs("developer");
  await second.goto(`/projects/${project}/drafts/${d.draft_id}`); const box = second.getByRole("textbox", { name: "Draft content (JSON)" }); await box.fill("other-text");
  const answer = page.waitForResponse((r) => r.request().method() === "POST" && r.url().endsWith("/api/v1/notes"));
  await page.getByRole("button", { name: "Write the note" }).click(); expect((await answer).status()).toBe(403); await expect(wrong).toHaveValue("typed-text");

  // the sign-out of the first page: its text goes and it loads again; the session and the text of the second account stay
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await page.getByRole("button", { name: "Sign out and delete the text" }).click();
  await expect(banner(page).getByText(PEOPLE.developer.email)).toBeVisible(); await expect(wrong).toHaveValue("");
  const line = page.getByText("This page loaded again because the account that is signed in to this browser changed. Unsent text of the earlier account was not kept.");
  await expect(line).toBeVisible(); expect(await kept(page)).toBe("{}");
  // the other page of the first account loads again too, and says why
  await expect(banner(third).getByText(PEOPLE.developer.email)).toBeVisible(); await expect(third.getByText("This page loaded again because the account that is signed in to this browser changed.")).toBeVisible();
  await page.getByRole("button", { name: "Close", exact: true }).click(); await expect(line).toHaveCount(0); await expect(page.getByRole("main")).toBeFocused();
  await page.reload(); await expect(banner(page).getByText(PEOPLE.developer.email)).toBeVisible(); await expect(line).toHaveCount(0);
  await expect(box).toHaveValue("other-text"); expect(await kept(second)).toContain("other-text");
  await second.goto("/help"); await expect(banner(second).getByText(PEOPLE.developer.email)).toBeVisible(); expect(await kept(second)).toContain("other-text");
});

test("KEPT-TEXT 7 the Back button shows no page of the account of before", async ({ page, harness }) => {
  await harness.people("developer"); await harness.signInAs("approver");
  const account = (who: "approver" | "developer") => page.getByRole("banner").getByText(PEOPLE[who].email);
  await page.goto("/help"); await expect(account("approver")).toBeVisible();
  await harness.signInAs("developer");
  await page.getByRole("banner").getByRole("link", { name: "My work", exact: true }).click(); await expect(account("developer")).toBeVisible();
  await expect(page.getByText("This page loaded again because the account that is signed in to this browser changed.")).toBeVisible();   // My work has no Shell
  await page.goBack();
  await expect(page).toHaveURL(/\/help$/); await expect(account("developer")).toBeVisible(); await expect(account("approver")).toHaveCount(0);
});

test("KEPT-TEXT 8 a field that keeps its text after the save does not count, and a copied tab takes no mark away", async ({ page, context, harness }) => {
  const project = await harness.project("KEPT-TEXT eighth project");
  const d = await harness.rpc<{ draft_id: string }>("create_draft", { p_project: project, p_title: "Copied tab", p_actor: harness.id("approver"), p_request_id: randomUUID() });
  const out = (p: Page) => p.getByRole("button", { name: "Sign out", exact: true }); const signIn = (p: Page) => p.getByRole("heading", { level: 1, name: "Sign in" });
  await harness.signInAs("approver");
  await page.goto(`/projects/${project}?tab=people`);
  const version = page.getByLabel("Declared Spec Kit version"); await version.fill("1.2.3");
  await page.getByRole("button", { name: "Enable Spec Kit", exact: true }).click(); await expect(page.getByText("Saved as settings version 1")).toBeVisible(); await expect(version).toHaveValue("1.2.3");
  await out(page).click(); await expect(signIn(page)).toBeVisible();

  // a copy of the tab has the same session storage; it discards its text, and the first tab still keeps its own
  await harness.signInAs("approver");
  const address = `/projects/${project}/drafts/${d.draft_id}`; await page.goto(address);
  await page.getByRole("textbox", { name: "Draft content (JSON)" }).fill("first-text");
  const copy = await context.newPage(); await copy.goto("/help");
  await copy.evaluate((s) => { for (const [k, v] of Object.entries(JSON.parse(s) as Record<string, string>)) sessionStorage.setItem(k, v); }, await kept(page));
  await copy.goto(address); await copy.getByRole("button", { name: "Discard it" }).click(); await expect.poll(() => kept(copy)).toBe("{}");
  await page.goto("about:blank"); await out(copy).click();
  await expect(copy.getByText("This page cannot see if another tab holds such text.")).toBeVisible();
});

test("KEPT-TEXT 9 a page that never hears of the sign-out keeps nothing after it, and loads again when it wakes", async ({ page, context, harness }) => {
  const project = await harness.project("KEPT-TEXT ninth project", ["developer"]);
  const d = await harness.rpc<{ draft_id: string }>("create_draft", { p_project: project, p_title: "No word", p_actor: harness.id("approver"), p_request_id: randomUUID() });
  const address = `/projects/${project}/drafts/${d.draft_id}`; const box = (p: Page) => p.getByRole("textbox", { name: "Draft content (JSON)" });
  // the message and the storage event do not come to this tab
  await page.addInitScript(() => {
    Object.defineProperty(BroadcastChannel.prototype, "onmessage", { set: () => undefined, get: () => null });
    const add = window.addEventListener.bind(window) as (...a: unknown[]) => void; window.addEventListener = ((...a: unknown[]) => { if (a[0] !== "storage") add(...a); }) as typeof window.addEventListener;
  });
  const marks = () => page.evaluate(() => Object.keys(localStorage).filter((k) => /signed-in|holds-text/.test(k)));
  const second = await context.newPage();
  const signOut = async () => {
    await second.goto("/help"); await second.bringToFront(); await second.getByRole("button", { name: "Sign out", exact: true }).click();
    await expect(second.getByRole("heading", { level: 1, name: "Sign in" })).toBeVisible();
  };
  const wake = () => page.evaluate(() => { document.dispatchEvent(new Event("visibilitychange")); }).catch(() => undefined);   // the page can leave before the answer

  // the person types in the old page: no mark and no kept text; then the page wakes
  await harness.signInAs("approver"); await page.goto(address); await expect(box(page)).toBeVisible();
  await signOut(); await box(page).fill("late-text");
  expect(await marks()).toEqual([]); expect(await kept(page)).toBe("{}");
  await wake(); await expect(page.getByRole("heading", { level: 1, name: "Sign in" })).toBeVisible();

  // another person signs in, and the old page sends a save: it is refused, and no mark of the first person is there
  await harness.signInAs("approver"); await page.goto(address); await expect(box(page)).toBeVisible();
  await signOut(); await harness.signInAs("developer"); await box(page).fill('{"intent":"late"}');
  const save = page.waitForResponse((r) => r.request().method() === "PUT"); await page.getByRole("button", { name: "Save", exact: true }).click(); expect((await save).status()).toBe(403);
  expect(await marks()).toEqual([]); expect(await kept(page)).toBe("{}");

  // the same person signs in again and types in another tab: the old page does not take the new mark
  await harness.signInAs("approver"); await page.goto(address); await expect(box(page)).toBeVisible();
  await signOut(); await harness.signInAs("approver"); await second.goto(address); await box(second).fill("new-text"); await box(page).fill("late-text");
  expect(await kept(page)).toBe("{}"); await wake(); await expect(box(page)).toHaveValue("{}"); expect(await kept(second)).toContain("new-text");
});

for (const heard of [true, false]) test(`KEPT-TEXT 10 the Back button over the sign-in screen shows no page of before a sign-out (${heard ? "message" : "no message"})`, async ({ page, context, harness }) => {
  const project = await harness.project(`KEPT-TEXT tenth project ${heard}`);
  const d = await harness.rpc<{ draft_id: string }>("create_draft", { p_project: project, p_title: "Back", p_actor: harness.id("approver"), p_request_id: randomUUID() });
  if (!heard) await page.addInitScript(() => { Object.defineProperty(BroadcastChannel.prototype, "onmessage", { set: () => undefined, get: () => null }); });
  const signIn = (p: Page) => p.getByRole("heading", { level: 1, name: "Sign in" });
  await harness.signInAs("approver"); await page.goto(`/projects/${project}/drafts/${d.draft_id}`); await expect(page.getByRole("textbox", { name: "Draft content (JSON)" })).toBeVisible();
  await page.evaluate(() => { document.documentElement.dataset.first = "1"; });
  // the session ends by itself, and a link shows the sign-in screen in the same document
  await harness.signOut(); await page.getByRole("banner").getByRole("link", { name: "Approval inbox" }).click(); await expect(signIn(page)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.dataset.first)).toBe("1");
  // the person signs in and out in another tab
  await harness.signInAs("approver"); const second = await context.newPage(); await second.goto("/help");
  await second.getByRole("button", { name: "Sign out", exact: true }).click(); await expect(signIn(second)).toBeVisible();
  await page.bringToFront(); await page.goBack();
  await expect.poll(() => page.evaluate(() => document.documentElement.dataset.first ?? "new").catch(() => "")).toBe("new"); await expect(signIn(page)).toBeVisible();
  expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => /signed-in|holds-text/.test(k)))).toEqual([]); expect(await kept(page)).toBe("{}");
});
