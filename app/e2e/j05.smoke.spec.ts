// J-05 Submit and accept (spec §3 REQ-J05-01…03; §6 Gate 2; §13): a member submits a delivery against the approved
// revision with accountable declarations and per-criterion evidence; the evidence reviewer — designated by S, neither
// contributor nor submitter nor approver (AC-41, DEC-073) — assesses every criterion and raises and resolves a finding;
// the approver states generated scope (AC-42) and accepts the exact version. After each refreshing action focus is back on the
// control that triggered it, or on the announced result when that control is gone or disabled (AC-45, DEC-146). Two more
// approved packages naming one capability open an overlap; the approver's reconciliation closes it, so the reconcile form leaves
// the refreshed page and the result is still announced and focused (M-1).
import { randomUUID } from "node:crypto";
import { test, expect, content } from "./fixtures";

test("J-05 submit and accept", async ({ page, harness }) => {
  const project = await harness.project("J-05 smoke project", ["reviewer", "developer"]);
  const { packageId } = await harness.approvedRevision(project, "developer", content("J-05 smoke specification"));
  const pkgUrl = `/projects/${project}/packages/${packageId}`;
  // S (the approver persona is also the org admin) designates the evidence reviewer before any assessment (T-EVID01-05)
  await harness.rpc("designate_evidence_reviewer", { p_project: project, p_user: harness.id("reviewer"), p_actor: harness.id("approver"), p_request_id: randomUUID() });

  await harness.signInAs("developer");
  await page.goto(pkgUrl);
  await page.getByRole("link", { name: "Submit a delivery" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Submit a delivery" })).toBeVisible();
  await page.getByLabel("Title").fill("Smoke delivery");
  await page.getByLabel("Delivered version (commit id or other exact reference)").fill("impl/first-wave@e2e0005");
  await page.getByLabel("Tool used (recorded, never attribution)").fill("synthetic tool");
  for (const [i, c] of ["AC-1", "AC-2"].entries()) await page.getByPlaceholder("what was observed").nth(i).fill(`${c} observed in the smoke`);
  // no result is chosen for the person (DEC-546): a summary with no result is refused, and the person chooses each one
  await page.getByRole("button", { name: "Submit the delivery" }).click();
  await expect(page.getByText("Not submitted: choose a result for AC-1, AC-2.")).toBeVisible();
  for (const c of ["AC-1", "AC-2"]) await page.getByLabel(`result for ${c}`, { exact: true }).selectOption("pass");
  await harness.shot(page, "result-form-filled");
  await page.getByRole("button", { name: "Submit the delivery" }).click();   // T-UX01-07
  await expect(page.getByRole("heading", { level: 1, name: "Smoke delivery" })).toBeVisible();
  await expect(page.getByText("Would block delivery acceptance (Gate 2):")).toBeVisible();
  await harness.shot(page, "submitted-with-acceptance-blockers");
  const deliveryUrl = page.url();

  await harness.signInAs("reviewer");
  await page.goto(deliveryUrl);
  for (const c of ["AC-1", "AC-2"]) {
    await page.getByLabel(`Rationale for ${c}`).fill(`${c}: the evidence shows it`);   // the assess control in its row (T-UX01-07)
    const a = await harness.act(page, page.getByRole("button", { name: `Record the assessment of ${c}` }));
    await expect(page.getByText("Assessment recorded.")).toBeVisible();
    await harness.focusReturned(page, a, `assess ${c}`, "Assessment recorded.");
    await page.reload();
  }
  await page.locator("select", { has: page.locator('option[value="non_blocking"]') }).selectOption("non_blocking");
  await page.getByPlaceholder("what is wrong and what would resolve it").fill("Synthetic note: name the smoke run in the evidence.");
  let a = await harness.act(page, page.getByRole("button", { name: "Raise" }));
  await expect(page.getByText("Finding raised.")).toBeVisible();
  await harness.focusReturned(page, a, "raise finding", "Finding raised.");
  await page.reload();
  await page.getByPlaceholder("rationale", { exact: true }).fill("Run named in the evidence summary.");
  a = await harness.act(page, page.getByRole("button", { name: "Resolve" }));
  await expect(page.getByText("Recorded.")).toBeVisible();
  await harness.focusReturned(page, a, "resolve finding", "Recorded.");
  await page.reload();
  await expect(page.getByText("No acceptance blockers.")).toBeVisible();
  await harness.shot(page, "assessed-finding-resolved");

  await harness.signInAs("approver");
  await page.goto(deliveryUrl);
  await page.getByLabel(/Units this version changes/).fill("app/src/smoke-delivery.ts");
  await expect(page.getByText(/no changed unit is generated scope in this inventory version/)).toBeVisible();
  await page.getByLabel("Gate 2 rationale (one line)").fill("evidence matches each criterion");   // REQ-J03-07
  a = await harness.act(page, page.getByRole("button", { name: "Accept this delivery" }));
  await expect(page.getByText("Accepted at delivery acceptance (Gate 2).")).toBeVisible();
  await harness.focusReturned(page, a, "accept at Gate 2", "Accepted at delivery acceptance (Gate 2).");
  await page.reload();
  await expect(page.getByText(/Delivery acceptance \(Gate 2\): ACCEPTED/)).toBeVisible();
  await harness.shot(page, "accepted-gate2");

  for (const t of ["A", "B"]) await harness.approvedRevision(project, "developer", { ...content(`J-05 capability ${t}`), capabilities: ["smoke-capability"] });
  await page.goto(`/projects/${project}/capabilities`);
  await expect(page.getByRole("heading", { name: "smoke-capability — overlap: reconciliation needed" })).toBeVisible();
  await page.getByLabel("How these changes relate").fill("both packages extend the smoke capability; neither replaces the other");
  const reconcile = page.getByRole("button", { name: "Record reconciliation" });
  a = await harness.act(page, reconcile);
  await expect(page.getByText(/Reconciled \(v1\)\./)).toBeVisible();
  await expect(reconcile).toHaveCount(0);   // the overlap is closed: the form left the page
  await harness.focusReturned(page, a, "reconcile capability overlap", /Reconciled \(v1\)\./);
  await harness.shot(page, "capability-overlap-reconciled");
});
