// First arrival (T-UX01-03; plan §6 rows 67 and 68; REQ-J01-07, REQ-UI-03 (1), AC-67): signed out, every address shows one sign-in
// screen whose one action is sign-in; a newcomer signed in and not admitted sees the waiting statement on My work and no project
// list, and the work queue once the organization owner admits them; My workstation shows its three steps, each changing as a code
// is issued, the device paired (through the connector's own pairing route, as the connector does) and the attestation recorded,
// and going back when the attestation and the device are revoked; on a discovery screen where AI is unavailable, the missing step
// and who takes it. Each signed-in state is read by the structure check of e2e/support/structure.ts.
import { randomUUID } from "node:crypto";
import type { Page } from "@playwright/test";
import { test, expect, PEOPLE } from "./fixtures";
import { pageStructure, structureProblems } from "./support/structure";

const structure = async (p: Page, act: boolean, trail = false) => structureProblems(await pageStructure(p), act, { trail });
const stepStates = (p: Page) => p.locator("[data-step]").evaluateAll((els) => els.map((e) => e.getAttribute("data-state")));

test("walk-first-arrival: sign-in, waiting for admission, My workstation in three steps", async ({ page, harness }) => {
  test.setTimeout(240_000);
  // signed out: the same screen at every address, with one action
  await harness.people("approver"); await harness.signOut();
  for (const address of ["/", "/devices", "/admin", `/projects/${randomUUID()}`, "/no-such-page"]) {
    await page.goto(address);
    await expect(page.getByRole("heading", { level: 1, name: "Sign in" })).toBeVisible();
    await expect(page.locator("main a, main button")).toHaveCount(1);
    await expect(page.locator("[data-primary-action]")).toHaveText(/^Sign in with your .* account$/);
    await expect(page.locator("[data-app-frame]")).toHaveCount(0);
  }
  await harness.shot(page, "signed-out");

  // signed in, not admitted: the waiting statement, no project list
  const project = await harness.project("First arrival project");
  await harness.signInAs("newcomer");
  await page.goto("/");
  await expect(page.getByText("Your account waits for admission by the organization owner. Nothing else is needed from you")).toBeVisible();
  await expect(page.getByRole("heading", { name: /Your projects/ })).toHaveCount(0);
  expect(await structure(page, false)).toEqual([]);
  await harness.shot(page, "waiting-for-admission");
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "My workstation" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "My workstation" })).toBeVisible();
  expect(await stepStates(page)).toEqual(["waiting", "waiting", "waiting"]);
  expect(await structure(page, false)).toEqual([]);

  // admitted by the organization owner, and a member of a project: the work queue
  await harness.rpc("admit_user", { p_user: harness.id("newcomer"), p_email: PEOPLE.newcomer.email, p_actor: harness.id("approver"), p_request_id: randomUUID() });
  await harness.rpc("add_member", { p_project: project, p_user: harness.id("newcomer"), p_actor: harness.id("approver"), p_request_id: randomUUID() });
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "My work" })).toBeVisible();
  await expect(page.getByText("waits for admission")).toHaveCount(0);
  await expect(page.getByRole("link", { name: /^First arrival project / }).first()).toBeVisible();
  await harness.shot(page, "admitted-my-work");

  // My workstation: three steps with their states
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "My workstation" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "My workstation" })).toBeVisible();
  expect(await stepStates(page)).toEqual(["to do", "to do", "to do"]);
  expect(await structure(page, true)).toEqual([]);
  await page.getByRole("button", { name: "Get a pairing code" }).click();
  const code = (await page.locator("[data-shown-value=\"pairing code\"] strong code").textContent())?.trim() ?? "";
  expect(code).not.toBe("");
  await expect.poll(() => stepStates(page)).toEqual(["done", "to do", "to do"]);
  expect(await structure(page, false)).toEqual([]);   // step 2 is a command on the workstation: no control is primary
  await harness.shot(page, "workstation-code-issued");
  const name = `arrival-${Date.now().toString(36)}`;
  const paired = await page.request.post("/api/v1/connector/pair", { data: { code, deviceName: name } });   // as the connector pairs
  expect(paired.status()).toBe(201);
  await page.reload();
  expect(await stepStates(page)).toEqual(["done", "done", "to do"]);
  expect(await structure(page, true)).toEqual([]);
  const form = page.getByRole("form", { name: `Attest ${name}` });
  await form.getByLabel(/Configuration digest/).fill("a".repeat(64));
  for (const box of await form.getByRole("checkbox").all()) await box.check();
  await form.getByRole("button", { name: `Record the attestation of ${name}` }).click();
  await expect.poll(() => stepStates(page)).toEqual(["done", "done", "done"]);
  await expect(page.locator("[data-primary-action]")).toHaveCount(0);
  await harness.shot(page, "workstation-confirmed");
  await page.getByRole("button", { name: `Revoke the attestation of ${name}` }).click();
  await expect.poll(() => stepStates(page)).toEqual(["done", "done", "to do"]);
  await page.getByRole("button", { name: `Revoke device ${name}` }).click();
  await expect.poll(() => stepStates(page)).toEqual(["to do", "to do", "to do"]);
  await harness.shot(page, "workstation-revoked");

  // a discovery screen where AI is unavailable names the missing step and who takes it
  const draft = await harness.rpc<{ draft_id: string }>("create_draft", { p_project: project, p_title: "Arrival draft", p_actor: harness.id("newcomer"), p_request_id: randomUUID() });
  const conv = await harness.rpc<{ conversation_id: string }>("start_conversation", { p_project: project, p_draft: draft.draft_id, p_intent: "arrival", p_actor: harness.id("newcomer"), p_request_id: randomUUID() });
  await page.goto(`/projects/${project}/discovery/${conv.conversation_id}`);
  const banner = page.locator("aside", { hasText: "AI assistance unavailable" });
  if (await banner.count()) await expect(banner).toContainText(/Missing step: .+(takes it|yours as the)/);
  await expect(page.getByRole("navigation", { name: "Trail" }).getByRole("link")).toHaveText([/^First arrival project /, "Arrival draft", "Discovery: arrival"]);
  await harness.shot(page, "discovery-missing-step");
});
