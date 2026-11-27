// My AI keys (T-KEYS01-03; spec REQ-KEY-03, REQ-KEY-07, REQ-UI-03 to REQ-UI-05; AC-KEY-01, AC-73, AC-68, AC-70): with a synthetic
// cloud profile enabled and member keys allowed for it by the organization owner, a member reaches My AI keys from the frame; the
// screen has the frame, one title, its purpose, one primary action (Save key on the first allowed profile without a key), at most
// five sections and no wording finding; the key field is a password field with autocomplete off and is empty after sending. With
// the key-encryption key configured where the app runs (PROVIDER_KEY_ENCRYPTION_KEY_CURRENT in this process's environment, which
// the local server inherits) the key is saved, shown as saved after a reload without the key, and removed; without one, the
// refusal is named in plain words and nothing is saved. A synthetic key only; no provider is called. The profile is disabled and
// member keys withdrawn at the end, so the other specs see no My AI keys link.
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { test, expect } from "./fixtures";
import { E2E } from "./support/env";
import { pageStructure, structureProblems } from "./support/structure";
import { pageWording, wordingProblems } from "./support/wording";

const service = createClient(E2E.supabaseURL, E2E.serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
const KEY = "sk-test-" + "x".repeat(40);

test("keys my AI keys: frame link, screen structure and wording, save and remove one's own key", async ({ page, harness }) => {
  await harness.people("approver", "developer");
  const s = harness.id("approver");
  const name = `e2e-keys-${Date.now().toString(36)}`;
  // a cloud profile has no add form yet (T-KEYS01-04): inserted through the service role, then enabled by S like any profile
  const added = await service.from("profiles").insert({ name, runtime: "cloud:anthropic", route_class: "cloud", model_id: "synthetic-model",
    evaluation_sha256: "a".repeat(64), created_by: s });
  if (added.error) throw new Error(`cloud profile: ${added.error.message}`);
  const { data, error } = await service.from("profiles").select("id").eq("name", name).maybeSingle();
  if (error || !data) throw new Error(`cloud profile read: ${error?.message ?? "not found"}`);
  const profile = (data as { id: string }).id;
  const enable = async (on: boolean) => harness.rpc("set_profile_enabled", { p_profile: profile, p_enabled: on,
    p_conditions_sha256: on ? (await harness.rpc<{ conditions_sha256: string }>("profile_catalog_view", { p_actor: s })).conditions_sha256 : null, p_actor: s, p_request_id: randomUUID() });
  const allow = async (on: boolean) => harness.rpc("set_member_keys", { p_profile: profile, p_allowed: on,
    p_statement_sha256: on ? (await harness.rpc<{ statement_sha256: string }>("provider_keys_admin_view", { p_actor: s })).statement_sha256 : null, p_actor: s, p_request_id: randomUUID() });
  await enable(true); await allow(true);
  /** The action's result is on the screen, then inside a live region (REQ-UI-01). */
  const said = async (text: string | RegExp) => { await expect(page.getByText(text)).toBeVisible(); await harness.announced(page, text); };
  try {
    await harness.signInAs("developer");
    await page.goto("/");
    await page.locator("[data-app-frame]").getByRole("link", { name: "My AI keys" }).click();
    await expect(page).toHaveURL(/\/keys$/);
    await expect(page.locator("h1")).toHaveText("My AI keys");
    const row = page.locator(`[data-profile="${name}"]`);
    await expect(row.locator("[data-key-state]")).toHaveAttribute("data-key-state", "none");
    const field = row.locator('input[type="password"]');
    await expect(field).toHaveAttribute("autocomplete", "off");
    // the declared act: Save key on the first allowed profile without one (this one, or one listed before it)
    await expect(page.locator("[data-primary-action]:visible")).toHaveCount(1);
    expect(structureProblems(await pageStructure(page), true, { trail: false })).toEqual([]);
    expect(wordingProblems(await pageWording(page))).toEqual([]);
    await harness.shot(page, "keys-none");

    await field.fill(KEY);
    await row.getByRole("button", { name: "Save key" }).click();
    await expect(field).toHaveValue("");
    if (process.env.PROVIDER_KEY_ENCRYPTION_KEY_CURRENT) {
      await said(`Your key for ${name} saved; it is never shown again.`);
      await page.reload();
      await expect(row.locator("[data-key-state]")).toHaveAttribute("data-key-state", "saved");
      expect(await page.content()).not.toContain(KEY);
      await harness.shot(page, "keys-saved");
      await row.getByRole("button", { name: "Remove key" }).click();
      await said(`Your key for ${name} removed.`);
      await page.reload();
      await expect(row.locator("[data-key-state]")).toHaveAttribute("data-key-state", "removed");
      await expect(page.getByRole("heading", { name: "Key history" }).locator("..")).toContainText(`${name}, key removed, removed by its owner`);
      await harness.shot(page, "keys-removed");
    } else {
      await said(/AI keys are unavailable in this installation/);
      await page.reload();
      await expect(row.locator("[data-key-state]")).toHaveAttribute("data-key-state", "none");
      await harness.shot(page, "keys-unavailable");
    }
  } finally {
    await allow(false); await enable(false);
  }
  await page.goto("/");
  await expect(page.locator("[data-app-frame]").getByRole("link", { name: "My AI keys" })).toHaveCount(0);
});
