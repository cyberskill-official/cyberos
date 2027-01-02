// unsaved-text: the focus after an action goes to the control or to the result (T-QUAL01-06), also in Safari. Safari does not focus a
// clicked button: it gives the focus to the nearest parent that can take it. So the main part of a page takes no focus, except for
// the time after the Close button of the line of src/ui/accountChanged.tsx. The config runs this file in Chromium and in WebKit.
import { randomUUID } from "node:crypto";
import { test, expect } from "./fixtures";

test("FOCUS-MAIN 1 the focus after an action and after the line of a changed account", async ({ page, harness }) => {
  const project = await harness.project("FOCUS-MAIN project");
  const d = await harness.rpc<{ draft_id: string }>("create_draft", { p_project: project, p_title: "Focus draft", p_actor: harness.id("approver"), p_request_id: randomUUID() });
  await harness.signInAs("approver");
  const main = page.getByRole("main"); const save = page.getByRole("button", { name: "Save", exact: true });
  await page.goto(`/projects/${project}/drafts/${d.draft_id}`);
  await page.getByRole("textbox", { name: "Draft content (JSON)" }).fill('{"intent":"x"}');
  await save.click(); await expect(page.getByText("Saved as version 1")).toBeVisible(); await expect(save).toBeFocused();

  // the button is disabled after the write, so the result gets the focus
  await page.goto("/notes");
  await page.getByLabel("Place found (a screen, a file or a command)").fill("a screen"); await page.getByLabel("What went wrong").fill("a fault");
  await page.getByLabel("The proposed change").fill("a change"); await page.getByLabel("The evidence (no project content and no secret)").fill("a test");
  await page.getByRole("button", { name: "Write the note" }).click();
  const said = page.getByRole("status").filter({ hasText: "The note is written." }); await expect(said).toBeVisible(); await expect(said).toBeFocused();

  // the line of a changed account: Close gives the focus to the page, and only for this time
  await page.evaluate(() => sessionStorage.setItem("cyberos-account-changed", "1")); await page.reload();
  await page.getByRole("button", { name: "Close", exact: true }).click(); await expect(main).toBeFocused();
  await page.getByLabel("What went wrong").focus(); await expect(main).not.toHaveAttribute("tabindex");
});
