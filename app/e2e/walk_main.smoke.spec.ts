// The main walk-through (T-UX01-02 measured it before the UX round, stored with 133e3772; it now measures the screens of each run, and
// T-UX01-09 decides; plan §6 row 72, plan §16 "Measures";
// REQ-UI-07, AC-72): from a first draft to an accepted delivery, three synthetic people — a member, the evidence reviewer and
// the project approver — each starting on My work and moving only by the screens' own links and buttons. The step counter of
// e2e/support/steps.ts counts the screen changes and the openings of the package screen; a second page, so the walk is not
// counted twice, measures how the approver reaches a waiting Gate 1 and Gate 2 control: one click from the queue, and by
// browsing. Every state reached is read by the structure and wording checks; their findings are recorded
// and asserted empty (on the screens before the round they were the starting point). Stored beside the screenshots as walk-main.steps.json, with
// the action inventory (scripts/action-inventory.mjs) as before.inventory.txt, both in SHA256SUMS. Each state's `act` is whether
// its viewer has a declared act there (PRIMARY_ACTIONS, src/ui/steps.ts), so it shows exactly one primary action then (F-UX-02); at
// each stage the walk passes, the stage statement ([data-stage]) is the same on the package, revision and delivery screens that
// exist by then, read on a third page as the person walking (F-UX-03).
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Page } from "@playwright/test";
import { test, expect } from "./fixtures";
import { E2E } from "./support/env";
import { StepCounter, journeyProblems } from "./support/steps";
import { myWorkAct, pageStructure, structureProblems } from "./support/structure";
import { pageWording, wordingProblems } from "./support/wording";
import type { QueueView, Stage } from "../src/ui/steps";
import { ADDED_SINCE, REMOVED_SINCE } from "../tests/ui/action_inventory_added";

const PACKAGE = /^\/projects\/[^/]+\/packages\/[^/]+$/;

test("walk-main first draft to accepted delivery", async ({ page, harness }, info) => {
  test.setTimeout(300_000);   // one journey across three people
  const project = await harness.project("Walk main", ["reviewer", "developer"]);
  await harness.rpc("designate_evidence_reviewer", { p_project: project, p_user: harness.id("reviewer"), p_actor: harness.id("approver"), p_request_id: randomUUID() });
  const walk = new StepCounter().attach(page);
  const states: Array<{ who: string; state: string; screen: string; structure: string[]; wording: string[] }> = [];
  const observe = async (p: Page, who: string, state: string, act: boolean) => {
    await p.waitForLoadState("networkidle");
    states.push({ who, state, screen: new URL(p.url()).pathname, structure: structureProblems(await pageStructure(p), act, { trail: new URL(p.url()).pathname.startsWith("/projects/") }), wording: wordingProblems(await pageWording(p)) });
  };
  const startOnMyWork = async (who: "developer" | "reviewer" | "approver") => {
    await harness.signInAs(who); walk.start(who); await page.goto("/");
    await observe(page, who, "my-work", myWorkAct(await harness.rpc<QueueView>("resume_view", { p_actor: harness.id(who) })));
  };
  // the stage statement on each of the package's screens that exists, read on a page of its own (not counted as walking), closed
  // once its requests settle: a late response would set the last-use marker of this person's session after the next person's
  const at: { pkg?: string; rev?: string; del?: string } = {};
  const idOf = (kind: string) => new URL(page.url()).pathname.match(new RegExp(`/${kind}/([0-9a-f-]{36})`))![1];
  const stageAcross = async (expected: Stage) => {
    const probe = await page.context().newPage();
    const K = `/projects/${project}/packages/${at.pkg}`;
    const seen: Array<{ screen: string; stage: string | null; text: string }> = [];
    for (const [screen, path] of [["package", K], ["revision", at.rev && `${K}/revisions/${at.rev}`], ["delivery", at.del && `${K}/deliveries/${at.del}`]] as const) {
      if (!path) continue;
      await probe.goto(path);
      const line = probe.locator("[data-stage]");
      await expect(line, `${expected} on the ${screen} screen`).toHaveCount(1);
      seen.push({ screen, stage: await line.getAttribute("data-stage"), text: ((await line.textContent()) ?? "").replace(/\s+/g, " ").trim() });
    }
    await probe.waitForLoadState("networkidle"); await probe.close();
    expect(seen).toEqual(seen.map((x) => ({ ...x, stage: expected, text: seen[0].text })));
  };
  const projectLink = (p: Page) => p.locator(`a[href="/projects/${project}"]`).first();   // by address: earlier runs left projects of the same name

  // the member: a first draft, a package made from it, its first revision ready for plan approval
  await startOnMyWork("developer");
  await projectLink(page).click();
  await page.getByPlaceholder("New draft title").fill("Walk draft");
  await page.getByRole("button", { name: "Start a draft" }).click();   // opens the new draft (T-UX01-05)
  await expect(page.getByRole("heading", { level: 1, name: "Walk draft" })).toBeVisible();
  await page.locator("textarea").fill(JSON.stringify({ intent: "Synthetic walk-through specification (SYNTHETIC).", acceptance_criteria: ["The screen renders.", "The record persists."], plan_tasks: ["Synthetic task"] }, null, 2));
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText(/Saved as version \d+/)).toBeVisible();
  await observe(page, "developer", "draft-saved", true);   // the draft has content: Make a package
  // T-UX01-05: the package is made from the draft's screen and its new-revision form opens filled from the draft
  await page.getByPlaceholder("New package title").fill("Walk package");
  await page.getByRole("button", { name: "Make a package from this draft" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Walk package" })).toBeVisible();
  await observe(page, "developer", "package-without-revisions", true);   // stage no-revision, a member's: Write the first revision
  at.pkg = idOf("packages"); await stageAcross("no-revision");
  await expect(page.getByLabel("Criterion 2 text")).toHaveValue("The record persists.");
  const ids = [await page.getByLabel("Criterion 1 id").inputValue(), await page.getByLabel("Criterion 2 id").inputValue()];
  await page.getByLabel("Criterion 1 deciding check").fill("Playwright smoke");
  await page.getByLabel("Criterion 2 deciding check").fill("Vitest");
  await page.getByLabel("Task 1 criteria covered").fill(ids.join(", "));
  await page.getByLabel("Policy version").fill("CONST-SDD-001 v0.4");
  await page.getByRole("button", { name: "Create revision", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Revision #1", exact: true })).toBeVisible();   // which revision
  await expect(page.locator("h1 + p.app-stage")).toHaveText("Status: draft");   // its status, the line under the heading
  at.rev = idOf("revisions"); await stageAcross("drafting");
  await page.getByRole("button", { name: "Declare" }).click();
  await expect(page.getByText("All readiness checks pass.")).toBeVisible();
  await page.getByRole("button", { name: "Mark ready for plan approval (Gate 1)" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Revision #1", exact: true })).toBeVisible();   // which revision
  await expect(page.locator("h1 + p.app-stage")).toHaveText("Status: ready for plan approval");   // its status, the line under the heading
  await observe(page, "developer", "revision-ready", true);   // ready, no review on this content: Record review
  await stageAcross("plan-approval");
  await harness.shot(page, "revision-ready");

  // the approver reaches the waiting Gate 1 control: by browsing, on a second page, then from the queue in the walk
  await startOnMyWork("approver");
  const side = await page.context().newPage(); const browse = new StepCounter().attach(side);
  browse.start("approver"); await side.goto("/");
  await projectLink(side).click();
  await side.getByRole("link", { name: "Walk package", exact: true }).click();
  await side.getByRole("link", { name: "#1", exact: true }).click();
  await expect(side.getByRole("button", { name: /Approve this plan .* \(Gate 1\)/ })).toBeVisible();
  const gate1Browsing = browse.count;
  await page.locator("ul.app-queue li").filter({ hasText: /^Decide on the plan: Walk package — revision #1 / }).first().getByRole("link").first().click();
  await expect(page.getByRole("button", { name: /Approve this plan .* \(Gate 1\)/ })).toBeVisible();
  const gate1FromQueue = walk.changes.filter((c) => c.who === "approver").length;
  await page.getByLabel("Gate 1 rationale (one line)").fill("criteria testable; synthetic walk-through");
  await page.getByRole("button", { name: /Approve this plan .* \(Gate 1\)/ }).click();
  await expect(page.getByText(/Plan approval \(Gate 1\): approved, on this exact content\./)).toBeVisible();
  await observe(page, "approver", "gate1-approved", true);   // approved: Export the handoff
  await stageAcross("work");

  // the member submits a delivery against the approved revision
  await startOnMyWork("developer");
  await projectLink(page).click();
  await page.getByRole("link", { name: "Walk package", exact: true }).click();
  await page.waitForURL((u) => PACKAGE.test(u.pathname));
  await observe(page, "developer", "package-approved", true);   // stage work, a member's: Submit a delivery
  await page.getByRole("link", { name: "Submit a delivery" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Submit a delivery" })).toBeVisible();
  await page.getByLabel("Title").fill("Walk delivery");
  await page.getByLabel("Delivered version (commit id or other exact reference)").fill("impl/ux-round@walk0001");
  await page.getByLabel("Tool used (recorded, never attribution)").fill("synthetic tool");
  for (const [i, c] of ids.entries()) await page.getByPlaceholder("what was observed").nth(i).fill(`${c} observed in the walk-through`);
  for (const c of ids) await page.getByLabel(`result for ${c}`, { exact: true }).selectOption("pass");   // the form chooses none (DEC-546)
  await observe(page, "developer", "submit-form-filled", true);
  await page.getByRole("button", { name: "Submit the delivery" }).click();   // T-UX01-07
  await expect(page.getByRole("heading", { level: 1, name: "Walk delivery" })).toBeVisible();
  await observe(page, "developer", "delivery-submitted", false);   // in review: the evidence reviewer's act, not the submitter's
  at.del = idOf("deliveries"); await stageAcross("delivery-review");
  await harness.shot(page, "delivery-submitted");

  // the evidence reviewer assesses each criterion from the queue
  await startOnMyWork("reviewer");
  await page.locator("ul.app-queue li").filter({ hasText: /^Assess the delivery: Walk delivery / }).first().getByRole("link").first().click();
  for (const c of ids) {
    await page.getByLabel(`Rationale for ${c}`).fill(`${c}: the evidence shows it`);   // the assess control in its row (T-UX01-07)
    await page.getByRole("button", { name: `Record the assessment of ${c}` }).click();
    await expect(page.getByText("Assessment recorded.")).toBeVisible();
    await page.reload();
  }
  await expect(page.getByText("No acceptance blockers.")).toBeVisible();
  await observe(page, "reviewer", "assessed", false);   // nothing left to assess or prove
  await stageAcross("delivery-acceptance");

  // the approver reaches the waiting Gate 2 control by browsing, then accepts from the queue
  await startOnMyWork("approver");
  browse.start("approver"); await side.goto("/");
  await projectLink(side).click();
  await side.getByRole("link", { name: "Walk package", exact: true }).click();
  await side.getByRole("link", { name: "Open the delivery to decide" }).click();   // the stage line's link (T-UX01-06)
  await expect(side.getByRole("button", { name: "Accept this delivery" })).toBeVisible();
  const gate2Browsing = browse.count - gate1Browsing;
  await side.close();
  const before = walk.count;
  await page.locator("ul.app-queue li").filter({ hasText: /^Decide on the delivery: Walk delivery / }).first().getByRole("link").first().click();
  await expect(page.getByRole("button", { name: "Accept this delivery" })).toBeVisible();
  const gate2FromQueue = walk.count - before;
  await page.getByLabel(/Units this version changes/).fill("app/src/walk-delivery.ts");
  await page.getByLabel("Gate 2 rationale (one line)").fill("evidence matches each criterion");
  await page.getByRole("button", { name: "Accept this delivery" }).click();
  await expect(page.getByText("Accepted at delivery acceptance (Gate 2).")).toBeVisible();
  await page.reload();
  await expect(page.getByText(/Delivery acceptance \(Gate 2\): ACCEPTED/)).toBeVisible();
  await observe(page, "approver", "accepted", false);   // accepted: nothing waits
  await stageAcross("accepted");
  await harness.shot(page, "accepted");

  // the action inventory of this commit's source, which must be the stored one
  // (run as a script: Playwright's loader does not take the .mjs module)
  // with the requests work packages added since, each named with its task (e2e-base-failures)
  const stored = [...new Set([...readFileSync(join(__dirname, "..", "tests", "ui", "action_inventory.before.txt"), "utf8").split("\n").filter((l) => l && !REMOVED_SINCE.includes(l)), ...ADDED_SINCE])].sort();
  const now = execFileSync(process.execPath, [join(__dirname, "..", "scripts", "action-inventory.mjs")], { encoding: "utf8" }).split("\n").filter(Boolean);
  expect(now).toEqual(stored);

  const result = {
    task: "T-UX01-02 counter; T-UX01-09 decides", commit: E2E.commit, measured: "the screens at this commit (the before counts: evidence of 133e3772)",
    limits: { screenChanges: 12, packageOpenings: 2, gateFromQueue: 1, gateBrowsing: 3 },
    screenChanges: walk.count, packageOpenings: walk.openings(PACKAGE),
    gate1: { fromQueue: gate1FromQueue, browsing: gate1Browsing }, gate2: { fromQueue: gate2FromQueue, browsing: gate2Browsing },
    changes: walk.changes, states,
    findings: { structure: states.reduce((n, s) => n + s.structure.length, 0), wording: states.reduce((n, s) => n + s.wording.length, 0) },
    inventory: { requests: now.length, file: "before.inventory.txt" },
  };
  const dir = E2E.evidence ? join(E2E.evidenceDir, "walk-main") : info.outputPath();
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "walk-main.steps.json"), JSON.stringify(result, null, 2) + "\n");
  writeFileSync(join(dir, "before.inventory.txt"), now.join("\n") + "\n");
  // T-UX01-09 decides (AC-72, AC-68, AC-70): the journey within REQ-UI-07's limits, and every state it reached with the frame, a named
  // trail, one title and purpose, at most one primary action, at most five sections, and no wording finding
  expect(journeyProblems(walk, { maxChanges: 12, of: PACKAGE, maxOpenings: 2 })).toEqual([]);
  expect({ gate1: result.gate1, gate2: result.gate2 }).toEqual({ gate1: { fromQueue: 1, browsing: expect.any(Number) }, gate2: { fromQueue: 1, browsing: expect.any(Number) } });
  expect(Math.max(result.gate1.browsing, result.gate2.browsing)).toBeLessThanOrEqual(3);
  expect(states.filter((x) => x.structure.length || x.wording.length).map((x) => ({ state: x.state, structure: x.structure, wording: x.wording }))).toEqual([]);
  info.annotations.push({ type: "steps", description: `${walk.count} screen changes, ${walk.openings(PACKAGE)} package openings; Gate 1 ${gate1FromQueue}/${gate1Browsing}, Gate 2 ${gate2FromQueue}/${gate2Browsing} (queue/browsing)` });
});
