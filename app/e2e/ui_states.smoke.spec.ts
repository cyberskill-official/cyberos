// UI round state evidence (T-UI01-03; spec §13; plan §13; AC-45): each spec §13 state the GUI renders, reached with synthetic
// data through the same harness as J-01 to J-05, screenshotted, and scanned on each state (the AC-45 scan with the
// colour-contrast rule, e2e/a11y.ts). Variants the harness does not reach: a delivery's override badge (Gate 2 override,
// C-12) and a delivery's "Out of date" panel (tests/ui/section13_states.test.ts), an export with missing objects
// (tests/ui/export_summary.test.ts), and the AI-paused reason (tests/ui/section13_states.test.ts, tests/ui/ai_paused.test.ts);
// the local stand-in has no connector, so only "no connector" is shown here, and no test renders a capped or device-asleep
// reason on its own. Global state (the GOD grant, maintenance) is undone in `finally` and again after every test. Every state is
// read by the structure check of e2e/support/structure.ts, `act` from the viewer's row of PRIMARY_ACTIONS (src/ui/steps.ts) in that
// state (F-UX-02).
import { randomUUID } from "node:crypto";
import type { Page } from "@playwright/test";
import { test, expect, content, PEOPLE } from "./fixtures";
import { myWorkAct, pageStructure, structureProblems } from "./support/structure";
import { pageWording, wordingProblems } from "./support/wording";
import type { QueueView } from "../src/ui/steps";

const rid = () => randomUUID();
/** The structure of this state, under a project unless `trail` is false; `act`: the viewer has a declared act here. */
const structure = async (p: Page, act: boolean, trail = true) => expect([...structureProblems(await pageStructure(p), act, { trail }), ...wordingProblems(await pageWording(p))], new URL(p.url()).pathname).toEqual([]);

// a timed-out test body is not cancelled, so its `finally` may not have run: undo again what this test started, and only that
// (on staging, a maintenance window an operator opened is never ended here)
const started = { maintenance: false, god: false };
test.afterEach(async ({ harness }) => {
  if (!started.maintenance && !started.god) return;
  const s = harness.id("approver");
  if (started.maintenance) await harness.rpc("set_maintenance", { p_active: false, p_reason: null, p_actor: s, p_request_id: rid() }).catch(() => undefined);
  if (started.god) await harness.rpc("revoke_god", { p_user: s, p_actor: s, p_request_id: rid() }).catch(() => undefined);
  started.maintenance = started.god = false;
});

test("UI-STATES 1 AI unavailable", async ({ page, harness }) => {
  const project = await harness.project("UI-STATES ai project");
  const s = harness.id("approver");
  const d = await harness.rpc<{ draft_id: string }>("create_draft", { p_project: project, p_title: "State draft", p_actor: s, p_request_id: rid() });
  const c = await harness.rpc<{ conversation_id: string }>("start_conversation", { p_project: project, p_draft: d.draft_id, p_intent: "state intent", p_actor: s, p_request_id: rid() });
  await harness.signInAs("approver");
  await page.goto(`/projects/${project}/discovery/${c.conversation_id}`);
  await expect(page.getByText("AI assistance unavailable")).toBeVisible();
  await expect(page.getByText("Everything below works manually; drafts are preserved.")).toBeVisible();
  await structure(page, false);   // no question open, no proposal waiting
  await harness.shot(page, "ai-unavailable");
});

test("UI-STATES 2 save conflict", async ({ page, harness }) => {
  const project = await harness.project("UI-STATES conflict project");
  const s = harness.id("approver");
  const d = await harness.rpc<{ draft_id: string }>("create_draft", { p_project: project, p_title: "Conflict draft", p_actor: s, p_request_id: rid() });
  await harness.signInAs("approver");
  await page.goto(`/projects/${project}/drafts/${d.draft_id}`);
  await expect(page.getByRole("heading", { level: 1, name: "Conflict draft" })).toBeVisible();
  // someone else saves version 1 while this page still holds version 0
  await harness.rpc("save_draft", { p_project: project, p_draft: d.draft_id, p_expected_version: 0, p_content: { intent: "theirs" }, p_actor: s, p_request_id: rid() });
  await page.locator("textarea").fill(JSON.stringify({ intent: "mine" }));
  const a = await harness.act(page, page.getByRole("button", { name: "Save" }));
  await expect(page.getByRole("heading", { name: "A newer version exists" })).toBeVisible();
  await expect(page.getByText("Version 1.", { exact: true })).toBeVisible();   // the current version (T-UX01-09 wording)
  await expect(page.getByText("Written on version 0.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Continue from current" })).toBeVisible();
  await harness.focusReturned(page, a, "save on a stale version", "Not saved: someone saved a newer version (both are shown below).");
  await structure(page, true);   // draft, your save conflict is open: Continue from current
  await expect(page.locator("[data-primary-action]:visible")).toHaveText("Continue from current");
  await harness.shot(page, "save-conflict");
});

/** A ready revision on `pred`, authored by the reviewer (so the approver needs no review to approve it). */
async function readyOn(harness: Parameters<Parameters<typeof test>[2]>[0]["harness"], packageId: string, pred: string, label: string) {
  const r = harness.id("reviewer");
  const rev = await harness.rpc<{ revision_id: string; content_sha256: string }>("create_revision", { p_package: packageId, p_predecessor: pred, p_content: content(label), p_actor: r, p_request_id: rid() });
  await harness.rpc("declare_contribution", { p_revision: rev.revision_id, p_human: r, p_kind: "authored", p_agent_label: null, p_actor: r, p_request_id: rid() });
  await harness.rpc("mark_ready", { p_revision: rev.revision_id, p_subject_sha256: rev.content_sha256, p_actor: r, p_request_id: rid() });
  return rev;
}

// Two ready revisions build on the approved one. The page of one is loaded while it is still decidable; its sibling is then
// approved, so the click is refused as stale (412). After Reload the revision is out of date and offers no Approve: the page says
// why and the way on (REC-AUDIT-005 db-gates-1#5; an out-of-date revision has had no Approve button since 0109).
test("UI-STATES 3 superseded scope and stale decision", async ({ page, harness }) => {
  const project = await harness.project("UI-STATES stale project", ["reviewer"]);
  const first = await harness.approvedRevision(project, "reviewer", content("UI-STATES approved"));
  const packageId = first.packageId;
  const pending = await readyOn(harness, packageId, first.revisionId, "UI-STATES superseded");
  const sibling = await readyOn(harness, packageId, first.revisionId, "UI-STATES sibling");
  await harness.signInAs("approver");
  await page.goto(`/projects/${project}/packages/${packageId}/revisions/${pending.revision_id}`);
  await page.getByLabel("Gate 1 rationale (one line)").fill("state evidence");
  await harness.rpc("gate1_approve", { p_revision: sibling.revision_id, p_subject_sha256: sibling.content_sha256, p_actor: harness.id("approver"), p_request_id: rid(), p_override: null, p_rationale: "sibling first" });
  const a = await harness.act(page, page.getByRole("button", { name: /Approve this plan .* \(Gate 1\)/ }));
  await expect(page.getByText("Decision refused — your view is out of date.")).toBeVisible();
  await expect(page.getByText("Nothing was substituted.", { exact: false })).toBeVisible();
  await expect(page.getByRole("button", { name: "Reload the current subject" })).toBeVisible();
  await harness.focusReturned(page, a, "approve a stale subject", "Not approved: your view is out of date (see below).");
  await structure(page, true);   // the page still holds the ready revision: Approve stays the approver's act until Reload
  await harness.shot(page, "stale-decision-refused");
  await page.getByRole("button", { name: "Reload the current subject" }).click();
  await expect(page.getByText("Out of date (superseded scope: its predecessor is no longer the current approved revision).")).toBeVisible();
  await expect(page.getByText("This revision cannot be approved: it builds on a revision that is no longer the current approved one.", { exact: false })).toBeVisible();
  await expect(page.getByRole("button", { name: /Approve this (content|plan)/ })).toHaveCount(0);
  await structure(page, false);   // out of date: no act for anyone
  await harness.shot(page, "revision-out-of-date");
  await page.goto(`/projects/${project}/packages/${packageId}`);
  await expect(page.getByText("(out of date: superseded scope)")).toBeVisible();
  await structure(page, true);   // stage "work", whose actor is a member: Submit a delivery
  await harness.shot(page, "package-out-of-date");
});

test("UI-STATES 4 missing attribution", async ({ page, harness }) => {
  const project = await harness.project("UI-STATES attribution project");
  const s = harness.id("approver");
  const pkg = await harness.rpc<{ package_id: string }>("create_package", { p_project: project, p_title: "Attribution package", p_actor: s, p_request_id: rid() });
  const rev = await harness.rpc<{ revision_id: string }>("create_revision", { p_package: pkg.package_id, p_predecessor: null, p_content: content("UI-STATES unattributed"), p_actor: s, p_request_id: rid() });
  await harness.signInAs("approver");
  await page.goto(`/projects/${project}/packages/${pkg.package_id}/revisions/${rev.revision_id}`);
  await expect(page.getByText("no contribution declared")).toBeVisible();
  await expect(page.getByRole("button", { name: "Mark ready for plan approval (Gate 1)" })).toBeDisabled();
  await structure(page, true);   // draft, no contribution declared
  await expect(page.locator("[data-primary-action]:visible")).toHaveText("Declare the contribution");
  await harness.shot(page, "missing-attribution");
});

test("UI-STATES 5 GOD override recorded", async ({ page, harness }) => {
  const project = await harness.project("UI-STATES override project");
  const s = harness.id("approver");
  // "unchanged" means the approver already held GOD: that grant is not this test's to revoke
  started.god = (await harness.rpc<{ status: string }>("grant_god", { p_user: s, p_actor: s, p_request_id: rid() })).status === "granted";
  try {
    const pkg = await harness.rpc<{ package_id: string }>("create_package", { p_project: project, p_title: "Override package", p_actor: s, p_request_id: rid() });
    const rev = await harness.rpc<{ revision_id: string; content_sha256: string }>("create_revision", { p_package: pkg.package_id, p_predecessor: null, p_content: content("UI-STATES override"), p_actor: s, p_request_id: rid() });
    await harness.rpc("declare_contribution", { p_revision: rev.revision_id, p_human: s, p_kind: "authored", p_agent_label: null, p_actor: s, p_request_id: rid() });
    await harness.rpc("mark_ready", { p_revision: rev.revision_id, p_subject_sha256: rev.content_sha256, p_actor: s, p_request_id: rid() });
    // the override is a GOD act with the statement (T-GOD02-04a, H1): proposed on the project, then approved naming the statement's digest
    const act = await harness.rpc<{ act_id: string; statement_sha256: string }>("propose_god_act", { p_operation: "record_override", p_rule_codes: ["C-11"],
      p_subject_kind: "projects", p_subject_id: project, p_subject_sha256: (await harness.rpc<{ subject_sha256: string }>("god_subject_digest", { p_kind: "projects", p_id: project, p_actor: s })).subject_sha256,
      p_args: { p_rule: "C-11", p_subject_kind: "revision", p_subject_id: rev.revision_id, p_subject_sha256: rev.content_sha256,
        p_rationale: "Synthetic state evidence: no second member in this project." }, p_direction_token_sha256: null, p_session_id: null, p_actor: s, p_request_id: rid() });
    const o = (await harness.rpc<{ result: { override_id: string } }>("approve_god_act", { p_act: act.act_id, p_statement_sha256: act.statement_sha256, p_actor: s,
      p_request_id: rid() })).result;
    await harness.rpc("gate1_approve", { p_revision: rev.revision_id, p_subject_sha256: rev.content_sha256, p_actor: s, p_request_id: rid(), p_override: o.override_id, p_rationale: "state evidence" });
    await harness.signInAs("approver");
    const badge = new RegExp(`approved — .+ overridden by ${PEOPLE.approver.email.replace(/\./g, "\\.")} \\(`);
    await page.goto(`/projects/${project}/packages/${pkg.package_id}/revisions/${rev.revision_id}`);
    await expect(page.getByText("Rule overrides on this revision (1)", { exact: false }).first()).toBeVisible();   // its fold under "More" (T-UX01-06)
    await page.locator("summary").filter({ hasText: badge }).first().click();
    await expect(page.getByText("Rule C-11, recorded under the GOD role").first()).toBeVisible();
    await structure(page, true);   // approved: Export the handoff
    await harness.shot(page, "override-badge-revision");
    await page.goto(`/projects/${project}/packages/${pkg.package_id}?tab=history`);   // the package's overrides are on its History tab (T-UX01-06)
    await expect(page.getByText("1 recorded; never changed; gate rules only; override acts are in the override record.")).toBeVisible();
    await page.goto(`/projects/${project}/packages/${pkg.package_id}`);   // the badge on the revision, in the Plan tab
    await expect(page.locator("summary").filter({ hasText: badge }).first()).toBeVisible();
    await structure(page, true);   // stage "work", whose actor is a member: Submit a delivery
    await harness.shot(page, "override-package");
    await page.goto(`/projects/${project}`);   // the badge on the package in the Work tab; the project's overrides under Records (T-UX01-05)
    await expect(page.locator("summary").filter({ hasText: badge }).first()).toBeVisible();
    await page.goto(`/projects/${project}?tab=records`);
    await expect(page.getByText("1 recorded; never changed; gate rules only; override acts are in the override record.")).toBeVisible();
    await structure(page, false);   // the Records tab: Start a draft is the Work tab's
    await harness.shot(page, "override-project-home");
  } finally {
    if (started.god) await harness.rpc("revoke_god", { p_user: s, p_actor: s, p_request_id: rid() });
    started.god = false;
  }
});

test("UI-STATES 6 adapter incompatible", async ({ page, harness }) => {
  const project = await harness.project("UI-STATES adapter project");
  await harness.signInAs("approver");
  await page.goto(`/projects/${project}?tab=people`);   // toolkit settings under People and settings (T-UX01-05)
  await page.getByLabel("Declared Spec Kit version").fill("0.0.1");
  const a = await harness.act(page, page.locator("li").filter({ hasText: "Spec Kit" }).getByRole("button", { name: "Enable" }));
  await expect(page.getByText(/Incompatible — declared 0\.0\.1 is outside the supported range/)).toBeVisible();
  await expect(page.getByText("Only projections are disabled.", { exact: false })).toBeVisible();
  // only the dependent action is affected: the other adapter's control and native work stay available
  await expect(page.locator("li").filter({ hasText: "OpenSpec" }).getByRole("button", { name: "Enable" })).toBeEnabled();
  await expect(page.getByPlaceholder("New draft title")).toBeEditable();
  await harness.focusReturned(page, a, "enable an incompatible adapter", /incompatible: projections stay disabled/);
  await structure(page, false);   // the People and settings tab
  await harness.shot(page, "adapter-incompatible");
});

test("UI-STATES 7 export", async ({ page, harness }) => {
  const project = await harness.project("UI-STATES export project", ["reviewer"]);
  await harness.approvedRevision(project, "reviewer", content("UI-STATES export"));
  await harness.signInAs("approver");
  await page.goto(`/projects/${project}?tab=records`);   // the archive is on the project's Records tab (T-UX01-05, -06)
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export complete project archive" }).click();
  await download;
  await expect(page.getByText("Exported project-archive", { exact: false })).toBeVisible();
  await expect(page.getByText(/Complete: (yes|no)/).first()).toBeVisible();   // completeness is stated, whichever it is
  await expect(page.getByText("Missing objects: none.").first()).toBeVisible();
  await expect(page.getByText("An exported copy leaves this system: it cannot be recalled or revoked once downloaded or shared.").first()).toBeVisible();
  await structure(page, false);   // the Records tab
  await harness.shot(page, "export-summary");
});

test("UI-STATES 8 recovery in progress", async ({ page, harness }) => {
  await harness.people("approver");
  const s = harness.id("approver");
  await harness.signInAs("approver");
  // "unchanged" means a window was already open (an operator's): it is not this test's to end
  started.maintenance = (await harness.rpc<{ status: string }>("set_maintenance", { p_active: true, p_reason: "Synthetic recovery for state evidence", p_actor: s, p_request_id: rid() })).status === "set";
  try {
    await page.goto("/");
    const banner = page.getByRole("status").filter({ hasText: "Recovery in progress" });
    await expect(banner).toBeVisible();
    await expect(banner).toContainText("Synthetic recovery for state evidence");
    await expect(banner).toContainText("No approval is reconstructed.");
    await structure(page, myWorkAct(await harness.rpc<QueueView>("resume_view", { p_actor: s })), false);
    await harness.shot(page, "recovery-in-progress");
  } finally {
    if (started.maintenance) await harness.rpc("set_maintenance", { p_active: false, p_reason: null, p_actor: s, p_request_id: rid() });
    started.maintenance = false;
  }
});

test("UI-STATES 9 target accepted deployed", async ({ page, harness }) => {
  const project = await harness.project("UI-STATES capability project", ["reviewer"]);
  await harness.approvedRevision(project, "reviewer", { ...content("UI-STATES capability A"), capabilities: ["state-capability"] });
  await harness.approvedRevision(project, "reviewer", { ...content("UI-STATES capability B"), capabilities: ["state-capability"] });
  await harness.signInAs("approver");
  await page.goto(`/projects/${project}/capabilities`);
  await expect(page.getByRole("heading", { level: 1, name: "Target, accepted and deployed" })).toBeVisible();
  for (const h of ["Target (current approved intent)", "Accepted at delivery acceptance (Gate 2)", "Deployed (release)"]) await expect(page.locator("th", { hasText: h }).first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "state-capability — overlap: reconciliation needed" })).toBeVisible();
  await structure(page, true);   // the approver, an overlap open: its reconciliation is the one primary (the release waits)
  await expect(page.locator("[data-primary-action]:visible")).toHaveText("Record reconciliation");
  await harness.shot(page, "target-accepted-deployed");
});
