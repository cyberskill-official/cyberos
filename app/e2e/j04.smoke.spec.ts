// J-04 Hand off and track (spec §3 REQ-J04-01/02; §8; §13 "Export"): on a package with an approved revision — export an
// agent handoff and see it verified, download the task bundle, report progress, pause and resume authorization (paused
// work cannot be handed off), and export the complete project archive (external copies cannot be recalled). After each
// refreshing action focus is back on the control that triggered it, or on the announced result when it is gone (AC-45, DEC-146).
import { test, expect, content } from "./fixtures";
import { hasSettled } from "./a11y";

test("J-04 hand off and track", async ({ page, harness }) => {
  const project = await harness.project("J-04 smoke project", ["reviewer"]);
  const { packageId, revisionId } = await harness.approvedRevision(project, "reviewer", content("J-04 smoke specification"));
  const pkgUrl = `/projects/${project}/packages/${packageId}`;
  await harness.signInAs("approver");
  await page.goto(`${pkgUrl}?tab=work`);   // handoff, progress and pause are on the package's Work tab (T-UX01-06)
  await expect(page.getByText("External work: allowed")).toBeVisible();
  await expect(page.getByText("No handoffs yet.")).toBeVisible();
  await harness.shot(page, "package-approved-active");

  await page.getByLabel(/T-1/).check();
  await page.getByPlaceholder("base (e.g. main@abc1234) — required").fill("impl/first-wave@e2e0001");
  await page.getByPlaceholder("to agent (label)").fill("synthetic agent");
  let a = await harness.act(page, page.getByRole("button", { name: "Export handoff" }));
  await expect(page.getByText(/Handoff exported \(\d+ files\)/)).toBeVisible();
  await expect(page.getByText("may continue")).toBeVisible();
  await harness.focusReturned(page, a, "export handoff", /Handoff exported \(\d+ files\)/);
  const handoff = page.waitForEvent("download");
  a = await harness.act(page, page.getByRole("button", { name: "Download" }));
  expect((await handoff).suggestedFilename()).toMatch(/^handoff-.*\.zip$/);
  await harness.focusReturned(page, a, "download handoff", /Downloaded handoff-.*\.zip/);
  await harness.shot(page, "handoff-exported-may-continue");

  await page.getByPlaceholder("Task id (T-…)").fill("T-1");
  await page.getByPlaceholder("Evidence / note").fill("synthetic progress note");
  a = await harness.act(page, page.getByRole("button", { name: "Report the progress" }));
  await expect(page.getByText("Progress reported.")).toBeVisible();
  await expect(page.getByText("synthetic progress note")).toBeVisible();
  await harness.focusReturned(page, a, "report progress", "Progress reported.");
  // a slow report (the response held back): the person moves to the lesson field meanwhile, and the result must not pull focus
  // back to the Report button (DEC-146 restores lost focus only; re-review L-8)
  const slow = "**/api/v1/packages/*/progress";
  await page.route(slow, async (r) => { await new Promise((done) => setTimeout(done, 1500)); await r.continue(); });
  await page.getByPlaceholder("Evidence / note").fill("second note, reported while moving on");
  a = await harness.act(page, page.getByRole("button", { name: "Report the progress" }));
  const lesson = page.getByLabel("Reason", { exact: true });   // another field of the Work tab (the lesson moved to History, T-UX01-06)
  await lesson.focus();
  // the move happened while the report was still in flight; otherwise the check below would pass without testing anything (N-10)
  expect(await hasSettled(page, a), "the report settled before the person moved: the step tests nothing").toBe(false);
  await expect(page.getByText("second note, reported while moving on")).toBeVisible();
  await harness.focusKept(page, a, "report progress while the person moved to the lesson field", lesson, "Progress reported.");
  await page.unroute(slow);
  await harness.shot(page, "progress-reported");

  await page.getByPlaceholder("Reason", { exact: true }).fill("smoke: pause");
  a = await harness.act(page, page.getByRole("button", { name: "Pause external work" }));
  await expect(page.getByText("handoffs are stopped; drafting continues")).toBeVisible();
  await expect(page.getByText("Implementation is paused: no handoff of paused work.")).toBeVisible();
  await harness.focusReturned(page, a, "pause authorization", "Paused.");
  await harness.shot(page, "authorization-paused");
  await page.getByPlaceholder("Reason", { exact: true }).fill("smoke: resume");
  a = await harness.act(page, page.getByRole("button", { name: "Resume external work" }));
  await expect(page.getByText("External work: allowed")).toBeVisible();
  await harness.focusReturned(page, a, "resume authorization", "Resumed.");

  // the complete archive is exported from the project's Records tab (T-UX01-05) and listed on the package's History tab (T-UX01-06)
  await page.goto(`/projects/${project}?tab=records`);
  const archive = page.waitForEvent("download");
  a = await harness.act(page, page.getByRole("button", { name: "Export complete project archive" }));
  expect((await archive).suggestedFilename()).toMatch(/^project-archive-.*\.zip$/);
  await harness.focusReturned(page, a, "export project archive", "Project archive exported");
  await page.goto(`${pkgUrl}?tab=history`);
  await expect(page.getByText(/project-archive/).first()).toBeVisible();
  await harness.shot(page, "resumed-and-archive-exported");

  await page.goto(`${pkgUrl}/revisions/${revisionId}`);
  const bundle = page.waitForEvent("download");
  a = await harness.act(page, page.getByRole("button", { name: /Download task bundle/ }));
  expect((await bundle).suggestedFilename()).toMatch(/^task-bundle-.*\.zip$/);
  await harness.focusReturned(page, a, "export task bundle", "Task bundle exported");
  await harness.shot(page, "approved-revision-task-bundle");
});
