// First-day walks (T-DAY01-10; plan §6 row DAY-08 with rows DAY-01 to DAY-07, 77 and 83; REQ-DAY-11, AC-DAY-08): synthetic people,
// each starting on My work with no guide and moving by the screens' own links and buttons, counted by the step counter of
// e2e/support/steps.ts: a member reaches a new draft's editor in at most two screen changes; an evidence reviewer reaches the first
// open assessment in one; an approver reaches a waiting decision in one; the organization owner admits the first waiting person in
// one and has a project with an approver and an evidence reviewer within four more. The structure and wording checks (rows 68 and 70)
// run on every new screen and state — the first-run panel, "More" opened by an address, the count, help and the example — and each
// state is a screenshot stored with its SHA-256 by the evidence reporter. The counts are stored as walk-first-day.steps.json.
// The e2e database is shared by the smokes, so "a fresh installation" is the owner's walk from the setup steps the panel lists then.
import { randomUUID } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Page } from "@playwright/test";
import { test, expect, PEOPLE } from "./fixtures";
import { E2E } from "./support/env";
import { StepCounter } from "./support/steps";
import { myWorkAct, pageStructure, structureProblems } from "./support/structure";
import { pageWording, wordingProblems } from "./support/wording";
import type { QueueView } from "../src/ui/steps";

const CONTENT = { spec_set: { title: "First day", text: "Synthetic first-day walk (SYNTHETIC)." }, policy_version: "CONST-SDD-001 v0.4", adr_refs: [],
  plan: { text: "p" }, tasks: [{ id: "T-1", title: "t", criteria: ["AC-1"] }], criteria: [{ id: "AC-1", text: "renders", check: "Playwright smoke" }] };

// a failed walk leaves its person waiting: admit them after the test, so the next run's admission queue does not hold them (open low 7)
test.afterEach(async ({ harness }) => { await harness.admitIfWaiting("firstday"); });

test("walk-first-day each role's first act from My work, no guide", async ({ page, harness }, info) => {
  test.setTimeout(300_000);
  const problems: Array<{ who: string; state: string; structure: string[]; wording: string[] }> = [];
  const observe = async (p: Page, who: string, state: string, act: boolean) => {
    await p.waitForLoadState("networkidle");
    problems.push({ who, state, structure: structureProblems(await pageStructure(p), act, { trail: new URL(p.url()).pathname.startsWith("/projects/") }), wording: wordingProblems(await pageWording(p)) });
    await harness.shot(p, `${who}-${state}`);
  };
  const walk = new StepCounter().attach(page);
  const startOnMyWork = async (who: "developer" | "reviewer" | "approver") => {
    await harness.signInAs(who); walk.start(who); await page.goto("/");
    await expect(page.getByRole("heading", { level: 1, name: "My work" })).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: "Your roles" })).toBeVisible();   // the first-run panel (REQ-DAY-01)
    // the frame's count equals My work's your-turn group (REQ-DAY-04)
    const view = await harness.rpc<QueueView>("resume_view", { p_actor: harness.id(who) });
    const yourTurn = await page.locator(".app-queue").first().locator("li").count().catch(() => 0);
    const shown = await page.locator("[data-turn-count]").getAttribute("data-turn-count");
    expect(shown, `${who}: the frame's count`).toBe(String(myWorkAct(view) ? yourTurn : 0));
    await expect(page).toHaveTitle(new RegExp(`^\\(${shown}\\) CyberOS — SDD$`));
    await observe(page, who, "my-work", myWorkAct(view));
  };
  const steps = (who: string) => walk.changes.filter((c) => c.who === who).length;

  // the records the walks act on: a project of the member, the evidence reviewer and the approver; a ready revision; a delivery to assess
  const project = await harness.project("First day", ["reviewer", "developer"]);
  await harness.rpc("designate_evidence_reviewer", { p_project: project, p_user: harness.id("reviewer"), p_actor: harness.id("approver"), p_request_id: randomUUID() });
  const approved = await harness.approvedRevision(project, "developer", CONTENT);
  await harness.rpc("submit_delivery", { p_package: approved.packageId, p_delivery: null, p_title: "First day delivery", p_revision: approved.revisionId,
    p_revision_sha256: approved.sha, p_output_ref: "commit 1", p_output_sha256: null, p_tool_label: "Claude Code",
    p_declarations: [{ human_id: harness.id("developer"), role: "contributor" }], p_evidence: [{ criterion_id: "AC-1", result: "pass", summary: "passes" }],
    p_note: null, p_actor: harness.id("developer"), p_request_id: randomUUID() });
  const pkg2 = await harness.rpc<{ package_id: string }>("create_package", { p_project: project, p_title: "First day decision", p_actor: harness.id("approver"), p_request_id: randomUUID() });
  const ready = await harness.rpc<{ revision_id: string; content_sha256: string }>("create_revision", { p_package: pkg2.package_id, p_predecessor: null, p_content: CONTENT, p_actor: harness.id("developer"), p_request_id: randomUUID() });
  await harness.rpc("declare_contribution", { p_revision: ready.revision_id, p_human: harness.id("developer"), p_kind: "authored", p_agent_label: null, p_actor: harness.id("developer"), p_request_id: randomUUID() });
  await harness.rpc("mark_ready", { p_revision: ready.revision_id, p_subject_sha256: ready.content_sha256, p_actor: harness.id("developer"), p_request_id: randomUUID() });

  // the member: a new draft's editor in at most two screen changes
  await startOnMyWork("developer");
  await page.locator(`main a[href="/projects/${project}"]`).first().click();
  await page.getByPlaceholder("New draft title").fill("First day draft");
  await page.getByRole("button", { name: "Start a draft" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "First day draft" })).toBeVisible();
  await expect(page.locator("textarea")).toBeVisible();
  const member = steps("developer");
  await observe(page, "developer", "new-draft", true);
  // a tab behind "More" for a member, by its address: More opens on it (AC-77)
  await page.goto(`/projects/${project}?tab=records`);
  await expect(page.locator("details[data-more][open]").getByRole("link", { name: "Records" })).toHaveAttribute("aria-current", "page");
  await observe(page, "developer", "more-open-by-address", false);

  // the evidence reviewer: the first open assessment in one
  await startOnMyWork("reviewer");
  await page.locator("ul.app-queue li").filter({ hasText: /^Assess the delivery: First day delivery/ }).first().getByRole("link").first().click();
  await page.waitForURL(/\/deliveries\//);
  await expect(page.locator("[data-primary-action]").first()).toBeVisible();
  const reviewer = steps("reviewer");
  await observe(page, "reviewer", "delivery-to-assess", true);

  // the approver: a waiting decision in one
  await startOnMyWork("approver");
  await page.locator("ul.app-queue li").filter({ hasText: /^Decide on the plan: First day decision/ }).first().getByRole("link").first().click();
  await page.waitForURL(/\/revisions\//);
  await expect(page.getByRole("button", { name: /Approve this plan .* \(Gate 1\)/ })).toBeVisible();
  const approver = steps("approver");
  await observe(page, "approver", "decision-waiting", true);

  // the organization owner: admit the first waiting person in one; a project with an approver and an evidence reviewer within four more
  await harness.people("firstday");
  walk.start("owner"); await page.goto("/");
  await page.locator('[data-first-run="organization"]').getByRole("link", { name: /wait(s)? for admission/ }).click();
  await page.getByRole("button", { name: `Admit ${PEOPLE.firstday.email}` }).click();
  await expect(page.getByText(`${PEOPLE.firstday.email} admitted.`)).toBeVisible();
  const admitted = steps("owner");
  await observe(page, "owner", "admitted", false);
  const name = `First day owner ${randomUUID().slice(0, 8)}`;
  await page.getByRole("navigation", { name: "Organization" }).getByRole("link", { name: "Projects" }).click();
  const form = page.getByRole("form", { name: "Create project" });
  await form.getByLabel("Name").fill(name);
  await form.getByLabel("Approver").selectOption({ label: PEOPLE.approver.email });
  await form.getByRole("button", { name: "Create project" }).click();
  await expect(page.getByText(`Project "${name}" created.`)).toBeVisible();
  // the new project's People and settings: the owner, its approver, adds the person just admitted
  const created = (await harness.rpc<{ projects: Array<{ project_id: string; name: string }> }>("org_admin_view", { p_actor: harness.id("approver") })).projects.find((p) => p.name === name)!;
  await page.goto(`/projects/${created.project_id}?tab=people`);
  await page.getByLabel("Add member").selectOption({ label: PEOPLE.firstday.email });
  await page.getByRole("button", { name: "Add member" }).click();
  await expect(page.getByText(`${PEOPLE.firstday.email} added to the project.`)).toBeVisible();
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Organization" }).click();
  await page.getByRole("navigation", { name: "Organization" }).getByRole("link", { name: "Projects" }).click();
  // W1-F1 (DEC-346, DEC-347): the role's own action opens its form; the change is stated, then sent
  const card = page.locator("section:has(> h3)").filter({ has: page.getByRole("heading", { level: 3, name, exact: true }) });
  // the approver's own form states a replacement and is cancelled: no request, no screen change (W1-F1)
  const approverTrigger = card.getByRole("button", { name: `Change approver for ${name}` });
  await approverTrigger.click();
  const approverForm = card.getByRole("group", { name: `New approver for ${name}` });
  await approverForm.getByRole("combobox").selectOption({ label: PEOPLE.firstday.email });
  await expect(approverForm.getByText(/ replaces .+ as approver of .+ stays a member\./)).toBeVisible();
  await approverForm.getByRole("button", { name: "Cancel" }).click();
  await expect(approverTrigger).toHaveAttribute("aria-expanded", "false");
  await expect(approverTrigger).toBeFocused();
  const reviewerForm = card.getByRole("group", { name: `New evidence reviewer for ${name}` });
  await card.getByRole("button", { name: "Choose an evidence reviewer" }).click();
  await reviewerForm.getByRole("combobox").selectOption({ label: PEOPLE.firstday.email });
  await expect(reviewerForm.getByText(`${PEOPLE.firstday.email} becomes evidence reviewer of ${name}.`)).toBeVisible();
  await reviewerForm.getByRole("button", { name: "Designate evidence reviewer" }).click();
  await expect.poll(async () => (await harness.rpc<{ projects: Array<{ name: string; evidence_reviewer: unknown }> }>("org_admin_view", { p_actor: harness.id("approver") }))
    .projects.find((p) => p.name === name)?.evidence_reviewer ?? null).not.toBeNull();
  const setup = steps("owner") - admitted;
  await observe(page, "owner", "project-set-up", false);

  // help and the example, for a signed-in person (the structure and wording checks on each)
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Help" }).click();
  await page.waitForURL(/\/help$/);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await observe(page, "owner", "help", false);
  await page.goto("/help/example?stage=work&role=member");
  await expect(page.getByText("Example, not a record").first()).toBeVisible();
  await observe(page, "owner", "example", false);

  const counts = { member, reviewer, approver, ownerAdmit: admitted, ownerSetup: setup };
  const dir = E2E.evidence ? E2E.evidenceDir : info.outputPath();
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "walk-first-day.steps.json"), JSON.stringify({ task: "T-DAY01-10", counts, changes: walk.changes, problems }, null, 2) + "\n");
  expect(problems.filter((x) => x.structure.length || x.wording.length)).toEqual([]);
  expect(counts.member).toBeLessThanOrEqual(2);
  expect(counts.reviewer).toBeLessThanOrEqual(1);
  expect(counts.approver).toBeLessThanOrEqual(1);
  expect(counts.ownerAdmit).toBeLessThanOrEqual(1);
  expect(counts.ownerSetup).toBeLessThanOrEqual(4);
});
