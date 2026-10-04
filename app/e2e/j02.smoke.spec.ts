// J-02 Discover and write (spec §3 REQ-J02-01…; §13 "AI unavailable"): create a draft, start guided discovery, see the
// explicit AI-unavailable state, queue and answer one question, state and confirm an assumption, apply an edited
// proposal to the draft, then save the draft in the editor.
import { test, expect } from "./fixtures";

test("J-02 discover and write", async ({ page, harness }) => {
  const project = await harness.project("J-02 smoke project");
  await harness.signInAs("approver");
  await page.goto(`/projects/${project}`);
  await harness.shot(page, "project-home-empty");

  await page.getByPlaceholder("New draft title").fill("Smoke draft");
  await page.getByRole("button", { name: "Create draft" }).click();
  await expect(page.getByRole("link", { name: "Smoke draft" })).toBeVisible();
  // Finding (reported with T-QUAL01-04): after "Create draft" the draft selector shows the new draft but its state is
  // still empty, so "Start discovery" stays disabled until the page is reloaded. The smoke reloads, as a user must.
  await page.reload();
  await page.getByPlaceholder("Intent").fill("smoke intent");
  await page.getByRole("button", { name: "Start discovery" }).click();
  const discovery = page.getByRole("link", { name: "discovery: smoke intent" });
  await expect(discovery).toBeVisible();
  await harness.shot(page, "draft-and-discovery-created");

  await discovery.click();
  await expect(page.getByRole("heading", { level: 1, name: "Discovery — smoke intent" })).toBeVisible();
  await expect(page.getByText("AI assistance unavailable")).toBeVisible();
  await expect(page.getByText("No open question. Queue one below.")).toBeVisible();
  await harness.shot(page, "discovery-ai-unavailable");

  await page.getByPlaceholder("Queue a clarification question").fill("Who uses the smoke feature?");
  await page.getByRole("button", { name: "Queue" }).click();
  await expect(page.getByText("Who uses the smoke feature?")).toBeVisible();
  await harness.shot(page, "one-question-on-screen");

  await page.getByPlaceholder("Your answer").fill("Synthetic members only.");
  await page.getByRole("button", { name: "Record answer" }).click();
  await expect(page.getByRole("heading", { name: "Current question (0 open)" })).toBeVisible();   // answered: none open
  await page.getByPlaceholder("State an assumption").fill("The smoke runs on synthetic data.");
  await page.getByRole("button", { name: "Add" }).click();
  await expect(page.getByText("The smoke runs on synthetic data.")).toBeVisible();
  await page.getByRole("button", { name: "Confirm" }).click();
  await expect(page.getByText(/\[confirmed, manual\]/)).toBeVisible();
  await harness.shot(page, "answer-and-assumption");

  const proposalHeading = page.getByRole("heading", { name: /^Proposal → draft \(version \d+\)$/ });
  const before = Number((await proposalHeading.textContent())?.match(/version (\d+)/)?.[1]);
  await page.getByPlaceholder('{"intent": "..."}').fill(JSON.stringify({ intent: "smoke", notes: "applied from the proposal" }));
  await page.getByRole("button", { name: "Apply to draft" }).click();
  await expect(proposalHeading).toHaveText(`Proposal → draft (version ${before + 1})`);   // applied as a new draft version
  await harness.shot(page, "proposal-applied");

  await page.goto(`/projects/${project}`);
  await page.getByRole("link", { name: "Smoke draft" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Smoke draft" })).toBeVisible();
  await expect(page.locator("textarea")).toHaveValue(/applied from the proposal/);
  await page.locator("textarea").fill(JSON.stringify({ intent: "smoke", notes: "edited in the draft editor" }, null, 2));
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText(/Saved as version \d+/)).toBeVisible();
  await harness.shot(page, "draft-saved");
});
