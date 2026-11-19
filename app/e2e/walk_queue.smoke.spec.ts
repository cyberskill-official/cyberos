// My work (T-UX01-04; plan §6 row 66; REQ-J01-06, AC-66): the work queue in three groups, one sentence per item, the first item of
// "your turn" as the one primary action, one click from an item to its record's screen; a current member sees approved work with
// no delivery under "in progress", and no longer once a delivery on that revision exists. The structure check of
// e2e/support/structure.ts reads each state of My work. (Each screen's own primary act for the item is checked by T-UX01-09 once
// T-UX01-05 to -08 have marked them.)
import { randomUUID } from "node:crypto";
import { test, expect, content } from "./fixtures";
import { pageStructure, structureProblems } from "./support/structure";

test("walk-queue: My work groups, sentences, primary item, in progress", async ({ page, harness }) => {
  test.setTimeout(180_000);
  const project = await harness.project("Queue walk", ["developer"]);
  // a ready revision authored by the developer waits for the approver's plan approval
  const s = harness.id("approver"); const dev = harness.id("developer");
  const pkg = await harness.rpc<{ package_id: string }>("create_package", { p_project: project, p_title: "Queue package", p_actor: s, p_request_id: randomUUID() });
  const rev = await harness.rpc<{ revision_id: string; content_sha256: string }>("create_revision", { p_package: pkg.package_id, p_predecessor: null, p_content: content("Queue walk"), p_actor: dev, p_request_id: randomUUID() });
  await harness.rpc("declare_contribution", { p_revision: rev.revision_id, p_human: dev, p_kind: "authored", p_agent_label: null, p_actor: dev, p_request_id: randomUUID() });
  await harness.rpc("mark_ready", { p_revision: rev.revision_id, p_subject_sha256: rev.content_sha256, p_actor: dev, p_request_id: randomUUID() });

  await harness.signInAs("approver");
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 2, name: "Your turn" })).toBeVisible();
  const item = page.getByRole("link", { name: /^Decide on the plan: Queue package — revision #1 in Queue walk .*, since / });
  await expect(item).toBeVisible();
  await expect(page.locator("[data-primary-action]")).toHaveCount(1);
  expect(structureProblems(await pageStructure(page), true, { trail: false })).toEqual([]);
  await harness.shot(page, "my-work-your-turn");
  await item.click();
  await expect(page).toHaveURL(new RegExp(`/revisions/${rev.revision_id}$`));
  await expect(page.getByRole("heading", { level: 1, name: /Revision #1/ })).toBeVisible();
  await page.getByLabel("Gate 1 rationale (one line)").fill("queue walk: criteria testable");
  await page.getByRole("button", { name: /Approve this plan .* \(Gate 1\)/ }).click();
  await expect(page.getByText(/Plan approval \(Gate 1\): approved/)).toBeVisible();

  // the developer: the approved package waits for a delivery, under "in progress", one click to the package
  await harness.signInAs("developer");
  await page.goto("/");
  const progress = page.getByRole("link", { name: /^Hand off or deliver the approved work: Queue package — revision #1 in Queue walk / });
  await expect(page.getByRole("heading", { level: 2, name: "In progress" })).toBeVisible();
  await expect(progress).toBeVisible();
  expect(structureProblems(await pageStructure(page), false, { trail: false })).toEqual([]);
  await harness.shot(page, "my-work-in-progress");
  await progress.click();
  await expect(page.getByRole("heading", { level: 1, name: "Queue package" })).toBeVisible();

  // a delivery on that revision ends the item
  await harness.rpc("submit_delivery", { p_package: pkg.package_id, p_delivery: null, p_title: "Queue delivery", p_revision: rev.revision_id, p_revision_sha256: rev.content_sha256,
    p_output_ref: "impl/ux-round@queue01", p_output_sha256: null, p_tool_label: "synthetic tool", p_declarations: [{ human_id: dev, role: "contributor" }],
    p_evidence: [{ criterion_id: "AC-1", result: "pass", summary: "ok" }, { criterion_id: "AC-2", result: "pass", summary: "ok" }], p_note: null, p_actor: dev, p_request_id: randomUUID() });
  await page.goto("/");
  await expect(progress).toHaveCount(0);
  await harness.shot(page, "my-work-after-delivery");
});
