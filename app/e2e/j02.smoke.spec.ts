// J-02 Discover and write (spec §3 REQ-J02-01…; §13 "AI unavailable"): create a draft, start guided discovery, see the
// explicit AI-unavailable state, queue and answer one question, state and confirm an assumption, apply an edited
// proposal to the draft, then save the draft in the editor. After each refreshing action focus is back on the control that
// triggered it, or on the announced result when that control is gone or disabled (AC-45, DEC-146).
import { test, expect } from "./fixtures";

test("J-02 discover and write", async ({ page, harness }) => {
  const project = await harness.project("J-02 smoke project");
  await harness.signInAs("approver");
  await page.goto(`/projects/${project}`);
  await harness.shot(page, "project-home-empty");

  await page.getByPlaceholder("New draft title").fill("Smoke draft");
  let a = await harness.act(page, page.getByRole("button", { name: "Create draft" }));
  await expect(page.getByRole("link", { name: "Smoke draft" })).toBeVisible();
  await harness.focusReturned(page, a, "create draft", 'Draft "Smoke draft" created.');
  await page.getByPlaceholder("Intent").fill("smoke intent");
  a = await harness.act(page, page.getByRole("button", { name: "Start discovery" }));
  const discovery = page.getByRole("link", { name: "discovery: smoke intent" });
  await expect(discovery).toBeVisible();
  await harness.focusReturned(page, a, "start discovery", "Discovery started.");
  await harness.shot(page, "draft-and-discovery-created");

  await discovery.click();
  await expect(page.getByRole("heading", { level: 1, name: "Discovery — smoke intent" })).toBeVisible();
  await expect(page.getByText("AI assistance unavailable")).toBeVisible();
  await expect(page.getByText("No open question. Queue one below.")).toBeVisible();
  await harness.shot(page, "discovery-ai-unavailable");

  await page.getByPlaceholder("Queue a clarification question").fill("Who uses the smoke feature?");
  a = await harness.act(page, page.getByRole("button", { name: "Queue" }));
  await expect(page.getByText("Who uses the smoke feature?")).toBeVisible();
  await harness.focusReturned(page, a, "queue question", "Question queued.");
  await harness.shot(page, "one-question-on-screen");

  await page.getByPlaceholder("Your answer").fill("Synthetic members only.");
  a = await harness.act(page, page.getByRole("button", { name: "Record answer" }));
  await expect(page.getByRole("heading", { name: "Current question (0 open)" })).toBeVisible();   // answered: none open
  await harness.focusReturned(page, a, "record answer", "Answer recorded.");
  await page.getByPlaceholder("State an assumption").fill("The smoke runs on synthetic data.");
  a = await harness.act(page, page.getByRole("button", { name: "Add", exact: true }));
  await expect(page.getByText("The smoke runs on synthetic data.")).toBeVisible();
  await harness.focusReturned(page, a, "add assumption", "Assumption added.");
  a = await harness.act(page, page.getByRole("button", { name: "Confirm" }));
  await expect(page.getByText(/\[confirmed, manual\]/)).toBeVisible();
  await harness.focusReturned(page, a, "confirm assumption", "Assumption confirmed.");
  await harness.shot(page, "answer-and-assumption");

  const proposalHeading = page.getByRole("heading", { name: /^Proposal → draft \(version \d+\)$/ });
  const before = Number((await proposalHeading.textContent())?.match(/version (\d+)/)?.[1]);
  await page.getByPlaceholder('{"intent": "..."}').fill(JSON.stringify({ intent: "smoke", notes: "applied from the proposal" }));
  a = await harness.act(page, page.getByRole("button", { name: "Apply to draft" }));
  await expect(proposalHeading).toHaveText(`Proposal → draft (version ${before + 1})`);   // applied as a new draft version
  await harness.focusReturned(page, a, "apply to draft", /Applied to the draft as version \d+/);
  await harness.shot(page, "proposal-applied");

  await page.goto(`/projects/${project}`);
  await page.getByRole("link", { name: "Smoke draft" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Smoke draft" })).toBeVisible();
  await expect(page.locator("textarea")).toHaveValue(/applied from the proposal/);
  await page.locator("textarea").fill(JSON.stringify({ intent: "smoke", notes: "edited in the draft editor" }, null, 2));
  a = await harness.act(page, page.getByRole("button", { name: "Save" }));
  await expect(page.getByText(/Saved as version \d+/)).toBeVisible();
  await harness.focusReturned(page, a, "save draft", /Saved as version \d+/);
  await harness.shot(page, "draft-saved");
});
