// The full journey of a module-improvement note in the browser (T-NOTE01-01; plan section 6 row NOTE-01; spec REQ-NOTE-01, REQ-NOTE-02,
// AC-NOTE-01; AC-45, AC-68, AC-70): a person writes a note with a synthetic secret and a line of a project record, sees the two flags
// and no way to send, edits the note, sees the exact text, sends it, and saves the export file, which is the previewed text byte for
// byte. Each state is read by the checks of the structure, the wording and the accessibility. The local application has no
// MODULE_ORIGIN and is not the build of a release.
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import { test, expect } from "./fixtures";
import { pageStructure, structureProblems } from "./support/structure";
import { pageWording, wordingProblems } from "./support/wording";

const check = async (p: Page) => expect([...structureProblems(await pageStructure(p), false, { trail: false }), ...wordingProblems(await pageWording(p))]).toEqual([]);
/** A synthetic key of the form of one rule, made here, so this file holds no key. */
const SECRET = ["AK", "IA", "Q7M2X5RT3VNPK6WZ"].join("");

test("NOTES write, two flags, no send, edit, preview, send, export file", async ({ page, harness }) => {
  const said = async (text: string) => { await expect(page.getByRole("status").filter({ hasText: text })).toBeVisible(); await harness.announced(page, text); };
  const run = randomUUID().slice(0, 8); const place = `the /admin screen ${run}`; const recorded = `Synthetic draft title of a project record ${run}`;
  const project = await harness.project("Notes project", ["developer"]);
  await harness.rpc("create_draft", { p_project: project, p_title: recorded, p_actor: harness.id("approver"), p_request_id: randomUUID() });
  await harness.signInAs("developer");
  await page.goto("/notes");
  await expect(page.getByLabel("Module version")).toHaveValue("unknown");
  await check(page); await harness.shot(page, "form");

  await page.locator("select").first().selectOption(project);
  await page.getByLabel("Place found (a screen, a file or a command)").fill(place);
  await page.getByLabel("What went wrong").fill(`The button has no label.\n${recorded}`);
  await page.getByLabel("The proposed change").fill("Give the button a label.");
  await page.getByLabel("The evidence (no project content and no secret)").fill(`key ${SECRET}`);
  await page.getByRole("button", { name: "Write the note" }).click();
  await said("The note is written. It stays in this installation until a person sends it.");
  const row = page.locator("[data-notes] > li", { hasText: place });
  await row.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Make the preview" }).click();
  await expect(page.locator('[data-note-flag="project-content"]')).toHaveCount(1);
  await expect(page.locator('[data-note-flag^="secret:"]').first()).toBeVisible();
  await expect(page.getByLabel("The exact text")).not.toContainText(SECRET);
  await expect(page.getByRole("button", { name: "Send this text" })).toBeDisabled();
  await check(page); await harness.shot(page, "flagged");

  await row.getByRole("button", { name: "Edit the note" }).click();
  await row.getByLabel("What went wrong").fill("The button has no label.");
  await row.getByLabel("The evidence (no project content and no secret)").fill("Seen on a phone.");
  await check(page); await harness.shot(page, "edit");
  await row.getByRole("button", { name: "Save the note" }).click();
  await expect(row.getByRole("button", { name: "Edit the note" })).toBeVisible();
  await page.getByRole("button", { name: "Make the preview" }).click();
  await expect(page.locator("[data-note-preview]")).toContainText("Nothing is flagged");
  const text = await page.getByLabel("The exact text").textContent();
  expect(text).toContain("Seen on a phone."); expect(text).not.toContain(recorded);
  await check(page); await harness.shot(page, "preview");

  await page.getByRole("button", { name: "Send this text" }).click();
  await said("Marked as sent. Now save the export file and send it by email. The words below say where to send it.");
  await expect(page.locator("[data-note-sent]")).toContainText("This installation names no email address for notes, so ask the person who operates it where to send the file.");
  expect(await page.getByLabel("The sent text").textContent()).toBe(text);
  await expect(row).toHaveAttribute("data-note-state", "sent");
  await expect(row.getByRole("button", { name: "Edit the note" })).toHaveCount(0);
  const saved = page.waitForEvent("download");
  await page.getByRole("button", { name: "Save the export file" }).click();
  const file = await saved; expect(file.suggestedFilename()).toBe("improvement-note-core-unknown.txt");
  expect(await readFile(await file.path(), "utf8")).toBe(text);
  await check(page); await harness.shot(page, "sent");
});
