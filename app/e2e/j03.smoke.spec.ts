// J-03 Plan and review (spec §3 REQ-J03-01…03; §6 Gate 1; §13): create a package and its first revision, declare the
// accountable contributor, pass readiness, record an exact-subject review by another member (C-11: the approver
// contributed), and approve the exact subject at Gate 1. After each refreshing action focus is back on the control that
// triggered it, or on the announced result when that control is gone or disabled (AC-45, DEC-146).
import { test, expect, content, PEOPLE } from "./fixtures";

test("J-03 plan and review", async ({ page, harness }) => {
  const project = await harness.project("J-03 smoke project", ["reviewer"]);
  await harness.signInAs("approver");
  await page.goto(`/projects/${project}`);
  // T-UX01-05: a package without a draft starts from the Work tab's secondary control and opens the new package
  await page.locator("summary", { hasText: "Start a package without a draft" }).click();
  await page.getByPlaceholder("New package title").fill("Smoke package");
  await page.getByRole("button", { name: "Start a package without a draft" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Smoke package" })).toBeVisible();
  // T-UX01-06: the statement is on the package's Deliveries tab; the revision form on its Plan tab
  await page.getByRole("navigation", { name: "Package" }).getByRole("link", { name: "Deliveries" }).click();
  await expect(page.getByText("Deliveries become possible once a revision passes plan approval (Gate 1).")).toBeVisible();
  await page.getByRole("navigation", { name: "Package" }).getByRole("link", { name: "Plan" }).click();
  await harness.shot(page, "package-without-revisions");

  // Form fields, no raw JSON (T-PILOT01-01, AC-49).
  const c = content("J-03 smoke specification");
  await page.getByLabel("Title", { exact: true }).fill(c.spec_set.title);
  await page.getByLabel("Text", { exact: true }).fill(c.spec_set.text);
  for (const [i, x] of c.criteria.entries()) {
    await page.getByRole("button", { name: "Add criterion" }).click();
    await page.getByLabel(`Criterion ${i + 1} id`).fill(x.id);
    await page.getByLabel(`Criterion ${i + 1} text`).fill(x.text);
    await page.getByLabel(`Criterion ${i + 1} deciding check`).fill(x.check);
  }
  await page.getByLabel("Plan", { exact: true }).fill(c.plan.text);
  for (const [i, t] of c.tasks.entries()) {
    await page.getByRole("button", { name: "Add task" }).click();
    await page.getByLabel(`Task ${i + 1} id`).fill(t.id);
    await page.getByLabel(`Task ${i + 1} title`).fill(t.title);
    await page.getByLabel(`Task ${i + 1} criteria covered`).fill(t.criteria.join(", "));
  }
  await page.getByLabel("Policy version").fill(c.policy_version);
  await page.getByRole("button", { name: "Create revision", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Revision #1", exact: true })).toBeVisible();   // which revision
  await expect(page.locator("h1 + p.app-stage")).toHaveText("Status: draft");   // its status, the line under the heading
  await expect(page.getByText("no contribution declared")).toBeVisible();
  await harness.shot(page, "revision-draft-with-readiness-blocker");

  let a = await harness.act(page, page.getByRole("button", { name: "Declare" }));
  await expect(page.getByText(`${PEOPLE.approver.email} — authored`)).toBeVisible();
  await expect(page.getByText("All readiness checks pass.")).toBeVisible();
  await harness.focusReturned(page, a, "declare contribution", "Contribution declared.");
  a = await harness.act(page, page.getByRole("button", { name: "Mark ready for plan approval (Gate 1)" }));
  await expect(page.getByRole("heading", { level: 1, name: "Revision #1", exact: true })).toBeVisible();   // which revision
  await expect(page.locator("h1 + p.app-stage")).toHaveText("Status: ready for plan approval");   // its status, the line under the heading
  await harness.focusReturned(page, a, "mark ready", "Marked ready.");
  await expect(page.getByText("a review by another member is required first.")).toBeVisible();
  await harness.shot(page, "ready-review-required");
  const revisionUrl = page.url();

  await harness.signInAs("reviewer");
  await page.goto(revisionUrl);
  await expect(page.getByText("Awaiting the designated approver.")).toBeVisible();
  await page.getByPlaceholder("What you examined (files, sections, hashes)").fill("spec_set, criteria AC-1 and AC-2, tasks, plan");
  a = await harness.act(page, page.getByRole("button", { name: "Record review" }));
  await expect(page.getByText("Review recorded.")).toBeVisible();
  await harness.focusReturned(page, a, "record review", "Review recorded.");
  await harness.shot(page, "review-recorded-by-another-member");

  await harness.signInAs("approver");
  await page.goto(revisionUrl);
  await page.getByLabel("Gate 1 rationale (one line)").fill("criteria testable; review found no blocking issue");   // REQ-J03-07
  a = await harness.act(page, page.getByRole("button", { name: /Approve this plan .* \(Gate 1\)/ }));
  await expect(page.getByText(/Plan approval \(Gate 1\): approved, on this exact content\./)).toBeVisible();
  await harness.focusReturned(page, a, "approve at Gate 1", /Plan approval \(Gate 1\): approved, on this exact content\./);
  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: "Revision #1", exact: true })).toBeVisible();   // which revision
  await expect(page.locator("h1 + p.app-stage")).toHaveText("Status: approved");   // its status, the line under the heading
  await harness.shot(page, "gate1-approved");
});
