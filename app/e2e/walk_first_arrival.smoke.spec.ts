// First arrival (T-UX01-03; plan §6 rows 67 and 68; REQ-J01-07, REQ-UI-03 (1), AC-67): signed out, every address shows one sign-in
// screen whose one action is sign-in; a newcomer signed in and not admitted sees the waiting statement on My work and no project
// list, and the work queue once the organization owner admits them; My workstation shows its three steps, each changing as a code
// is issued, the device paired (through the connector's own pairing route, as the connector does) and the attestation recorded,
// and going back when the attestation and the device are revoked; on a discovery screen where AI is unavailable, the missing step
// and who takes it. Each signed-in state is read by the structure check of e2e/support/structure.ts.
// Then the connector's inference job, through the routes the connector itself calls (F-UX-05): the organization owner adds and
// enables a local profile and the project approver selects it as the project's default (as their own screens do, here through the
// same transitions); the member's workstation pairs again; the member sends the AI request from the discovery screen
// (POST /api/v1/inference/requests); the connector claims it with its device token (POST /api/v1/connector/claim) and posts its
// result (POST /api/v1/connector/jobs/:id/result); the screen then offers the AI proposal, which is loaded into the box and applied
// to the draft, each step's act the one primary. Last, an attestation recorded with an expiry seconds away lapses, and step 3 is to
// do again. Steps this walk does not reach, beside the test that covers each:
//   the connector's own runtime call on the loopback (LM Studio, Ollama), its refusal of tool-call output, a lease renewed or lost,
//   a job failed by the connector, a result retried after a dropped connection: tests/api/connector_worker.test.ts;
//   a result posted under an earlier claim (412): tests/api/connector.test.ts;
//   a T2 job (claim carrying the attestation, result assurance re-checked, drift, revocation and expiry mid-job):
//   tests/route_assurance.test.ts (the local stand-in runs no connector, so the walk's job is a T1 one);
//   cancelling a request in flight, and its expiry: tests/api/connector_worker.test.ts, tests/connector_availability.test.ts.
import { randomUUID } from "node:crypto";
import type { Page } from "@playwright/test";
import { test, expect, PEOPLE } from "./fixtures";
import { attestationStatements } from "../src/ui/attestation";
import { pageStructure, structureProblems } from "./support/structure";
import { pageWording, wordingProblems } from "./support/wording";

// the structure and wording checks on each state (F-UX-02, F-UX-04: the wording scan runs here too)
const structure = async (p: Page, act: boolean, trail = false) => [...structureProblems(await pageStructure(p), act, { trail }), ...wordingProblems(await pageWording(p))];
// My workstation is behind "More" in the frame until a workstation profile is selected in one of the person's projects (REQ-DAY-02;
// T-DAY01-03): one click further
const openWorkstation = async (p: Page) => {
  const nav = p.getByRole("navigation", { name: "Main" }); const link = nav.getByRole("link", { name: "My workstation" });
  if (!(await link.isVisible())) await nav.locator("details[data-more] > summary").click();
  await link.click();
};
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
  await openWorkstation(page);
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
  expect(await structure(page, false)).toEqual([]);   // NB-6: each state shot is checked (nothing is your turn yet: no primary)
  await harness.shot(page, "admitted-my-work");

  // My workstation: three steps with their states
  await openWorkstation(page);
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
  await form.getByLabel(/Configuration fingerprint/).fill("a".repeat(64));
  for (const box of await form.getByRole("checkbox").all()) await box.check();
  await form.getByRole("button", { name: `Record the attestation of ${name}` }).click();
  await expect.poll(() => stepStates(page)).toEqual(["done", "done", "done"]);
  await expect(page.locator("[data-primary-action]")).toHaveCount(0);
  expect(await structure(page, false)).toEqual([]);   // NB-6: each state shot is checked
  await harness.shot(page, "workstation-confirmed");
  await page.getByRole("button", { name: `Revoke the attestation of ${name}` }).click();
  await expect.poll(() => stepStates(page)).toEqual(["done", "done", "to do"]);
  await page.getByRole("button", { name: `Revoke device ${name}` }).click();
  await expect.poll(() => stepStates(page)).toEqual(["to do", "to do", "to do"]);
  expect(await structure(page, true)).toEqual([]);   // NB-6: each state shot is checked (step 1 is to do again)
  await harness.shot(page, "workstation-revoked");

  // a discovery screen where AI is unavailable names the missing step and who takes it
  const draft = await harness.rpc<{ draft_id: string }>("create_draft", { p_project: project, p_title: "Arrival draft", p_actor: harness.id("newcomer"), p_request_id: randomUUID() });
  const conv = await harness.rpc<{ conversation_id: string }>("start_conversation", { p_project: project, p_draft: draft.draft_id, p_intent: "arrival", p_actor: harness.id("newcomer"), p_request_id: randomUUID() });
  await page.goto(`/projects/${project}/discovery/${conv.conversation_id}`);
  const banner = page.locator("aside", { hasText: "AI assistance unavailable" });
  await expect(banner).toContainText(/Missing step: .+(takes it|yours as the)/);
  await expect(page.getByRole("navigation", { name: "Trail" }).getByRole("link")).toHaveText([/^First arrival project /, "Arrival draft", "Discovery: arrival"]);
  expect(await structure(page, false, true)).toEqual([]);   // NB-6: each state shot is checked (the missing step is no button here)
  await harness.shot(page, "discovery-missing-step");

  // AI made available: a local profile in the catalog, enabled by the organization owner, the project's default by its approver
  const s = harness.id("approver");
  const profile = await harness.rpc<{ profile_id: string }>("add_catalog_profile", { p_name: `e2e-arrival-${Date.now().toString(36)}`, p_runtime: "lmstudio", p_route_class: "local",
    p_model_id: "synthetic-model:1b", p_model_digest: "sha256:" + "b".repeat(64), p_tier: "T1", p_evaluation_ref: "synthetic evaluation (SYNTHETIC)", p_evaluation_sha256: "a".repeat(64),
    p_evaluated_at: new Date().toISOString(), p_actor: s, p_request_id: randomUUID() });
  const enable = async (on: boolean) => harness.rpc("set_profile_enabled", { p_profile: profile.profile_id, p_enabled: on,
    p_conditions_sha256: on ? (await harness.rpc<{ conditions_sha256: string }>("profile_catalog_view", { p_actor: s })).conditions_sha256 : null, p_actor: s, p_request_id: randomUUID() });
  await enable(true);
  try {
    await harness.rpc("select_project_profile", { p_project: project, p_profile: profile.profile_id, p_selected: true, p_default: true, p_actor: s, p_request_id: randomUUID() });
    // the workstation pairs again, as the connector does
    const issued = await page.request.post("/api/v1/devices/pairing-codes", { data: { requestId: randomUUID() } });
    expect(issued.status()).toBe(201);
    const again = `arrival-ai-${Date.now().toString(36)}`;
    const pairedAgain = await page.request.post("/api/v1/connector/pair", { data: { code: (await issued.json()).code, deviceName: again } });
    expect(pairedAgain.status()).toBe(201);
    const { device_token: token, device_id: deviceId } = await pairedAgain.json() as { device_token: string; device_id: string };
    const connector = { authorization: `Bearer ${token}` };
    await page.reload();
    await expect(banner).toHaveCount(0);
    // the member sends the request; the connector claims it and posts its result
    await page.getByRole("button", { name: /^Send AI request to your workstation/ }).click();
    await expect(page.getByText("AI request sent: queued; the exact request is shown below.")).toBeVisible();
    const claim = await page.request.post("/api/v1/connector/claim", { headers: connector });
    expect(claim.status()).toBe(200);
    const job = await claim.json() as { status: string; job_id: string; claim_id: string };
    expect(job.status).toBe("claimed");
    const result = await page.request.post(`/api/v1/connector/jobs/${job.job_id}/result`, { headers: connector,
      data: { requestId: randomUUID(), claimId: job.claim_id, observed: { assurance: { tier: "T1" } }, proposal: { intent: "Arrival proposal from the workstation (SYNTHETIC)." } } });
    expect(result.status()).toBe(200);
    expect(await result.json()).toMatchObject({ status: "stored", applied: false });
    // the screen offers the AI proposal: loading it is the one act, then applying it
    const primary = page.locator("[data-primary-action]:visible");
    await expect(page.getByText(/^Proposal ready/)).toBeVisible();
    await expect(primary).toHaveText("Load it into the box");
    expect(await structure(page, true, true)).toEqual([]);
    await harness.shot(page, "discovery-ai-proposal-ready");
    await primary.click();
    await expect(primary).toHaveText("Apply to draft");
    await primary.click();
    await expect(page.getByText(/^Applied to the draft as version \d+\. Approval is unaffected\.$/)).toBeVisible();
    expect(await structure(page, true, true)).toEqual([]);   // NB-6: each state shot is checked
    await harness.shot(page, "discovery-ai-proposal-applied");

    // an attestation with an expiry seconds away: confirmed, then lapsed, and step 3 is to do again
    const attested = await page.request.post(`/api/v1/devices/${deviceId}/attestations`, { data: { runtime: "lmstudio", configSha256: "c".repeat(64),
      statements: Object.fromEntries(attestationStatements("lmstudio").map(([k]) => [k, true])), expiresAt: new Date(Date.now() + 8_000).toISOString(), requestId: randomUUID() } });
    expect(attested.status()).toBe(200);
    await page.goto("/devices");
    expect(await stepStates(page)).toEqual(["done", "done", "done"]);
    await expect.poll(async () => { await page.reload(); return stepStates(page); }, { timeout: 30_000, intervals: [2_000] }).toEqual(["done", "done", "to do"]);
    await expect(page.getByText(/attestation expired/).first()).toBeVisible();
    expect(await structure(page, true)).toEqual([]);
    await harness.shot(page, "workstation-attestation-expired");
  } finally {
    await enable(false);   // the catalog is the organization's: the synthetic profile is not left enabled
  }
});
