// Every screen and tab (T-UX01-09; plan §6 rows 68 and 70, plan §16 "Evidence"; AC-68, AC-70): each signed-in screen and each of its
// tabs, reached with seeded synthetic records, has the frame, a trail by record names under a project, one title and one sentence
// of purpose, at most one primary action with the primary look, at most five top-level sections, and no wording finding; each is
// stored as a screenshot with its accessibility scan. The one declared wording exception: the Organization screen's seed-load
// sentence, which tests/api/admin.test.ts reads word for word ("by the organization owner", T-DAY01-09), on the Maintenance tab. Each screen's `act` is whether its
// viewer has a declared act in PRIMARY_ACTIONS (src/ui/steps.ts) in that state, so a screen with one shows exactly one primary
// action (F-UX-02); the capabilities (no overlap: the organization owner's release) and coverage screens name theirs. The approver
// on capabilities with an open overlap: ui_states.smoke.spec.ts, state 9.
import { randomUUID } from "node:crypto";
import type { Page } from "@playwright/test";
import { test, expect, content } from "./fixtures";
import { myWorkAct, pageStructure, structureProblems } from "./support/structure";
import { pageWording, wordingProblems } from "./support/wording";
import type { QueueView } from "../src/ui/steps";

test("screens every screen and tab: frame, trail, title, purpose, primary, sections, wording", async ({ page, harness }) => {
  test.setTimeout(300_000);
  const project = await harness.project("Screens project", ["reviewer", "developer"]);
  const s = harness.id("approver"); const dev = harness.id("developer");
  await harness.rpc("designate_evidence_reviewer", { p_project: project, p_user: harness.id("reviewer"), p_actor: s, p_request_id: randomUUID() });
  const { packageId, revisionId, sha } = await harness.approvedRevision(project, "developer", content("Screens"));
  const sub = await harness.rpc<{ delivery_id: string }>("submit_delivery", { p_package: packageId, p_delivery: null, p_title: "Screens delivery", p_revision: revisionId, p_revision_sha256: sha,
    p_output_ref: "impl/ux-round@screens1", p_output_sha256: null, p_tool_label: "synthetic tool", p_declarations: [{ human_id: dev, role: "contributor" }],
    p_evidence: [{ criterion_id: "AC-1", result: "pass", summary: "ok" }, { criterion_id: "AC-2", result: "pass", summary: "ok" }], p_note: null, p_actor: dev, p_request_id: randomUUID() });
  const draft = await harness.rpc<{ draft_id: string }>("create_draft", { p_project: project, p_title: "Screens draft", p_actor: s, p_request_id: randomUUID() });
  const conv = await harness.rpc<{ conversation_id: string }>("start_conversation", { p_project: project, p_draft: draft.draft_id, p_intent: "screens", p_actor: s, p_request_id: randomUUID() });
  const P = `/projects/${project}`; const K = `${P}/packages/${packageId}`;
  const found: Array<{ screen: string; structure: string[]; wording: string[] }> = [];
  const visit = async (p: Page, name: string, address: string, act: boolean, allow: string[] = []) => {
    await p.goto(address);
    await expect(p.locator("h1")).toHaveCount(1);
    if (act) await expect(p.locator("[data-primary-action]:visible")).toHaveCount(1);   // a client-rendered primary has rendered
    const path = new URL(p.url()).pathname;
    const structure = structureProblems(await pageStructure(p), act, { trail: path.startsWith("/projects/") });
    const wording = wordingProblems(await pageWording(p)).filter((w) => !allow.includes(w));
    if (structure.length || wording.length) found.push({ screen: name, structure, wording });
    await harness.shot(p, name);
  };
  await harness.signInAs("approver");
  const home = await harness.rpc<QueueView>("resume_view", { p_actor: s });
  await visit(page, "my-work", "/", myWorkAct(home));
  // the project: Start a draft, on the Work tab (the other tabs hide it)
  for (const [tab, q] of [["work", ""], ["people", "?tab=people"], ["records", "?tab=records"]]) await visit(page, `project-${tab}`, `${P}${q}`, tab === "work");
  await visit(page, "project-capabilities", `${P}/capabilities`, true);   // no overlap open: the release, the approver being the organization owner
  await expect(page.locator("[data-primary-action]:visible")).toHaveText("Record release");
  await visit(page, "project-coverage", `${P}/coverage`, true);
  await expect(page.locator("[data-primary-action]:visible")).toHaveText("Record the unit");
  await visit(page, "draft-write", `${P}/drafts/${draft.draft_id}`, true);   // writing: Save the draft
  await visit(page, "draft-discover-start", `${P}/drafts/${draft.draft_id}?tab=discover`, true);   // Start a discovery
  await visit(page, "draft-discover", `${P}/discovery/${conv.conversation_id}`, false);   // no question open, no proposal waiting
  // the stage is the evidence reviewer's (the delivery is in review): the approver has no act on the package, revision is approved
  for (const [tab, q] of [["plan", ""], ["work", "?tab=work"], ["deliveries", "?tab=deliveries"], ["history", "?tab=history"]]) await visit(page, `package-${tab}`, `${K}${q}`, false);
  await visit(page, "revision", `${K}/revisions/${revisionId}`, true);   // approved: Export the handoff
  await visit(page, "delivery", `${K}/deliveries/${sub.delivery_id}`, false);   // blocked by the open assessments: nothing to accept yet
  for (const [tab, q] of [["people", ""], ["projects", "?tab=projects"], ["ai", "?tab=ai"], ["maintenance", "?tab=maintenance"]])
    await visit(page, `organization-${tab}`, `/admin${q}`, tab === "people" && home.admission.length > 0, tab === "maintenance" ? ['replaced term: "S"'] : []);
  await harness.signInAs("developer");
  await visit(page, "submit", `${K}/deliveries/new`, true);
  await visit(page, "my-workstation", "/devices", true);   // the developer has no attested device: the next step not done
  expect(found).toEqual([]);
});

// The core's screens and one screen of a module that is off (state audit L-15): the approval inbox, the runners, the override record,
// one statement of the risks and My account. The two settings that the walk changes go back at its end.
test("screens of the core, and a screen of a module that is off", async ({ page, harness }) => {
  test.setTimeout(180_000);
  const project = await harness.project("Core screens project", ["developer"]);
  const s = harness.id("approver"), rid = randomUUID;
  const found: Array<{ screen: string; structure: string[]; wording: string[] }> = [];
  const check = async (name: string, act: boolean, expected: string[] = []) => {
    const structure = structureProblems(await pageStructure(page), act, { trail: false }).filter((x) => !expected.includes(x));
    const wording = wordingProblems(await pageWording(page)).filter((x) => !expected.includes(x));
    if (structure.length || wording.length) found.push({ screen: name, structure, wording });
    await harness.shot(page, name);
  };
  const visit = async (name: string, address: string, title: string, act = false, expected: string[] = []) => {
    await page.goto(address);
    await expect(page.locator("h1")).toHaveText(title);
    if (act) await expect(page.locator("[data-primary-action]:visible")).toHaveCount(1);
    await check(name, act, expected);
  };
  const setSdd = (state: "on" | "off") => harness.rpc("set_module_state", { p_module: "sdd", p_state: state, p_actor: s, p_request_id: rid(), p_channel: "session" });
  const granted = (await harness.rpc<{ status: string }>("grant_god", { p_user: s, p_actor: s, p_request_id: rid() })).status === "granted";
  let act: { act_id: string } | null = null;
  try {
    const digest = await harness.rpc<{ subject_sha256: string }>("god_subject_digest", { p_kind: "projects", p_id: project, p_actor: s });
    act = await harness.rpc<{ act_id: string }>("propose_god_act", { p_operation: "record_override", p_rule_codes: ["C-11"], p_subject_kind: "projects", p_subject_id: project,
      p_subject_sha256: digest.subject_sha256, p_args: { p_rule: "C-11", p_subject_kind: "project", p_subject_id: project, p_subject_sha256: digest.subject_sha256,
        p_rationale: "Synthetic state evidence." }, p_direction_token_sha256: null, p_session_id: null, p_actor: s, p_request_id: rid() });
    await harness.signInAs("approver");
    await visit("inbox", "/inbox", "Approval inbox");
    await visit("runners", "/runners", "Runners");
    await visit("god-record", "/god", "Override record");
    await visit("god-act", `/god/acts/${act.act_id}`, "Statement of the risks", true);
    await visit("my-account", "/account", "My account");
    await setSdd("off");
    await page.goto(`/projects/${project}`);
    await expect(page.locator('[data-module-off="sdd"]')).toBeVisible();
    // SDD is off: the frame has no link to My workstation, which is a part of SDD, and the statement is alone in place of the screen
    // (REQ-MOD-04). The title is the name of the module, not a section heading (REQ-MOD-10, REQ-UI-05)
    const noStation = "no frame with My work, My workstation and sign-out";
    await expect(page.locator("[data-app-frame] a[href='/']")).toBeVisible();
    await check("module-off", false, [noStation, "no sentence of purpose", 'heading with a parenthesis: "SDD (Spec-Driven Delivery)"']);
    await visit("my-account-sdd-off", "/account", "My account", false, [noStation]);   // the person's own keys and notices stay removable here
  } finally {
    await setSdd("on");
    if (act) await harness.rpc("cancel_god_act", { p_act: act.act_id, p_actor: s, p_request_id: rid() }).catch(() => undefined);
    if (granted) await harness.rpc("revoke_god", { p_user: s, p_actor: s, p_request_id: rid() }).catch(() => undefined);
  }
  expect(found).toEqual([]);
});
