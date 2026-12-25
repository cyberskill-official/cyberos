// My work (T-UX01-04; plan §6 row 66; REQ-J01-06, AC-66): the work queue in three groups, one sentence per item, the first item of
// "your turn" as the one primary action, one click from an item to its record's screen; a current member sees approved work with
// no delivery under "in progress", and no longer once a delivery on that revision exists. The structure check of
// e2e/support/structure.ts reads each state of My work. Every "your turn" kind of src/ui/steps.ts QUEUE_KINDS is seeded, opened
// from My work by the person it waits on, in one click, and lands on a screen with exactly one primary action: the act
// PRIMARY_ACTIONS declares for that screen, viewer and state (F-UX-01). Every kind is reachable here; tests/home_queue_values.test.ts
// checks the values of every kind.
import { randomUUID } from "node:crypto";
import type { Page } from "@playwright/test";
import { test, expect, content, PEOPLE, type Harness, type Person } from "./fixtures";
import { pageStructure, structureProblems } from "./support/structure";
import { PRIMARY_ACTIONS, QUEUE_KINDS, type QueueKind, type Screen, type Viewer } from "../src/ui/steps";

type YourTurn = { [K in QueueKind]: (typeof QUEUE_KINDS)[K]["group"] extends "your turn" ? K : never }[QueueKind];
/** Where each item lands: the PRIMARY_ACTIONS row of that screen, viewer and state, and the control the screen marks for it. */
const LANDS: Record<YourTurn, { row: [Screen, Viewer, string]; control: RegExp }> = {
  decide: { row: ["revision", "project approver", "ready, or a draft whose readiness checks are overridden"], control: /^Approve this plan .+ \(Gate 1\)$/ },
  accept: { row: ["delivery", "project approver", "nothing blocks"], control: /^Accept this delivery$/ },
  assess: { row: ["delivery", "evidence reviewer", "an assessment or proof is open"], control: /^Record the assessment of AC-1$/ },
  proof: { row: ["delivery", "evidence reviewer", "an assessment or proof is open"], control: /^Record proof$/ },
  review_needed: { row: ["revision", "member", "ready, no review recorded on this content"], control: /^Record review$/ },
  delivery_review_needed: { row: ["delivery", "member", "the approver contributed and no other member reviewed it"], control: /^Record review$/ },
  question: { row: ["discovery", "member", "a question is open"], control: /^Record answer$/ },
  conflict: { row: ["draft", "member", "your save conflict is open"], control: /^Continue from current$/ },
  // a manual proposal and an empty box: the row's last case, discard the first
  proposal: { row: ["discovery", "member", "no question is open, a proposal waits"], control: /^Discard this proposal$/ },
  blockers: { row: ["revision", "member", "draft, no contribution declared"], control: /^Declare the contribution$/ },
  admission: { row: ["organization", "organization owner", "a person waits for admission"], control: /^Admit this person$/ },   // T-DAY01-09 (DEC-314, Q5)
  // revision v0.35 (DEC-541): the project approver resumes the paused work, and resolves the finding that stops the gate
  paused: { row: ["package", "project approver", "external work is paused, on the Work tab"], control: /^Resume external work$/ },
  blocked: { row: ["revision", "project approver", "ready, or a draft whose readiness checks are overridden, and a blocking finding is open"], control: /^Resolve the finding$/ },
  // an override act that waits for its approver's approval lands on its statement (revision v0.26.8, T-GOD02-09)
  god_act: { row: ["statement", "approver of the act", "the act waits for your approval"], control: /^Approve this statement and run the act$/ },
};
const rid = () => randomUUID();
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** `who` opens the `kind` item linking to `href` from My work, in one click, and the screen it lands on marks its declared act. */
async function lands(page: Page, harness: Harness, who: Person, kind: YourTurn, href: string) {
  const { row: [screen, viewer, when], control } = LANDS[kind];
  expect(PRIMARY_ACTIONS.find((r) => r.screen === screen && r.viewer === viewer && r.when === when)?.action, `${kind}: a declared act`).toEqual(expect.any(String));
  await harness.signInAs(who);
  await page.goto("/");
  // the item's link: its sentence, or for the first item of your turn its primary button (ux01-04 review: one link per item)
  const item = page.locator("ul.app-queue li").filter({ hasText: new RegExp(`^${esc(QUEUE_KINDS[kind].act)}: `) }).locator(`a[href="${href}"]`).first();
  await item.click();
  await expect(page).toHaveURL(new RegExp(`${esc(href)}$`));
  const primary = page.locator("[data-primary-action]:visible");
  await expect(primary).toHaveCount(1);
  await expect(primary).toHaveText(control);
  // the Organization screen and an override act's statement are no project's screens: they have no trail
  expect(structureProblems(await pageStructure(page), true, { trail: !href.startsWith("/admin") && !href.startsWith("/god/") }), kind).toEqual([]);
  await harness.shot(page, `lands-${kind.replace(/_/g, "-")}`);
}

test("walk-queue: My work groups, sentences, primary item, in progress", async ({ page, harness }) => {
  test.setTimeout(300_000);
  const project = await harness.project("Queue walk", ["developer", "reviewer"]);
  // a ready revision authored by the developer waits for the approver's plan approval
  const s = harness.id("approver"); const dev = harness.id("developer"); const r = harness.id("reviewer");
  await harness.rpc("designate_evidence_reviewer", { p_project: project, p_user: r, p_actor: s, p_request_id: rid() });
  const pkg = await harness.rpc<{ package_id: string }>("create_package", { p_project: project, p_title: "Queue package", p_actor: s, p_request_id: randomUUID() });
  const rev = await harness.rpc<{ revision_id: string; content_sha256: string }>("create_revision", { p_package: pkg.package_id, p_predecessor: null, p_content: content("Queue walk"), p_actor: dev, p_request_id: randomUUID() });
  await harness.rpc("declare_contribution", { p_revision: rev.revision_id, p_human: dev, p_kind: "authored", p_agent_label: null, p_actor: dev, p_request_id: randomUUID() });
  await harness.rpc("mark_ready", { p_revision: rev.revision_id, p_subject_sha256: rev.content_sha256, p_actor: dev, p_request_id: randomUUID() });
  const P = `/projects/${project}`; const K = `${P}/packages/${pkg.package_id}`;

  await harness.signInAs("approver");
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 2, name: "Your turn" })).toBeVisible();
  const item = page.locator("ul.app-queue li").filter({ hasText: /^Decide on the plan: Queue package — revision #1 in Queue walk .*, since / });
  await expect(item).toBeVisible();
  await expect(page.locator("[data-primary-action]")).toHaveCount(1);
  expect(structureProblems(await pageStructure(page), true, { trail: false })).toEqual([]);
  await harness.shot(page, "my-work-your-turn");
  await lands(page, harness, "approver", "decide", `${K}/revisions/${rev.revision_id}`);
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

  // a delivery on that revision ends the item; it names a run (recorded by the developer) awaiting the evidence reviewer's proof
  // the approver froze the contract for this revision: only then can the proof count (T-STATE02-04)
  const contract = await harness.rpc<{ contract_id: string; contract_sha256: string }>("create_generation_contract", { p_project: project, p_revision: rev.revision_id, p_name: "queue-gen",
    p_recipe_sha256: "e".repeat(64), p_allowed_inputs: [{ ref: "spec.md", sha256: "a".repeat(64) }], p_dependency_pins: {}, p_profile_bounds: {}, p_declared_network: [],
    p_deciding_checks: [{ check: "c", criterion: "AC-1" }], p_actor: s, p_request_id: rid() });
  const run = await harness.rpc<{ run_manifest_id: string }>("record_run_manifest", { p_contract: contract.contract_id, p_contract_sha256: contract.contract_sha256, p_kind: "clean-regeneration",
    p_source_hashes: {}, p_task_scope: {}, p_actual_inputs: [{ ref: "spec.md", sha256: "a".repeat(64) }], p_toolchain: {}, p_recipe_command: "agent", p_environment_ref: "env",
    p_agent_observed: {}, p_output_commit: "queue01", p_output_hashes: { "x.ts": "d".repeat(64) }, p_results: [{ check: "c", criterion: "AC-1", outcome: "pass", evidence: "r" }],
    p_unknown_metadata: [], p_isolation: [], p_actor: dev, p_request_id: rid() });
  const delivery = await harness.rpc<{ delivery_id: string; submission_id: string; content_sha256: string }>("submit_delivery", { p_package: pkg.package_id, p_delivery: null, p_title: "Queue delivery",
    p_revision: rev.revision_id, p_revision_sha256: rev.content_sha256, p_output_ref: "queue01", p_output_sha256: null, p_tool_label: "synthetic tool", p_declarations: [{ human_id: dev, role: "contributor" }],
    p_evidence: [{ criterion_id: "AC-1", result: "pass", summary: "ok" }, { criterion_id: "AC-2", result: "pass", summary: "ok" }], p_note: null, p_actor: dev, p_request_id: randomUUID(), p_runs: [run.run_manifest_id] });
  await page.goto("/");
  await expect(progress).toHaveCount(0);
  await harness.shot(page, "my-work-after-delivery");

  // the evidence reviewer: the delivery to assess, then, once assessed, the run to prove; the approver: the delivery to decide
  const D = `${K}/deliveries/${delivery.delivery_id}`;
  await lands(page, harness, "reviewer", "assess", D);
  for (const c of ["AC-1", "AC-2"]) await harness.rpc("record_assessment", { p_submission: delivery.submission_id, p_submission_sha256: delivery.content_sha256, p_criterion: c,
    p_verdict: "satisfied", p_rationale: `${c} checked`, p_actor: r, p_request_id: rid() });
  await lands(page, harness, "reviewer", "proof", D);
  await harness.rpc("record_proof", { p_run: run.run_manifest_id, p_verdict: "pass", p_notes: null, p_units: [], p_actor: r, p_request_id: rid() });
  await lands(page, harness, "approver", "accept", D);

  // the approver contributed: a ready revision and a delivery wait for another member's review (a project without an evidence
  // reviewer, so the reviewer's one act there is the review)
  const other = await harness.project("Queue review", ["developer", "reviewer"]);
  const rpkg = await harness.rpc<{ package_id: string }>("create_package", { p_project: other, p_title: "Review package", p_actor: s, p_request_id: rid() });
  const rrev = await harness.rpc<{ revision_id: string; content_sha256: string }>("create_revision", { p_package: rpkg.package_id, p_predecessor: null, p_content: content("Queue review"), p_actor: s, p_request_id: rid() });
  await harness.rpc("declare_contribution", { p_revision: rrev.revision_id, p_human: s, p_kind: "authored", p_agent_label: null, p_actor: s, p_request_id: rid() });
  await harness.rpc("mark_ready", { p_revision: rrev.revision_id, p_subject_sha256: rrev.content_sha256, p_actor: s, p_request_id: rid() });
  await lands(page, harness, "reviewer", "review_needed", `/projects/${other}/packages/${rpkg.package_id}/revisions/${rrev.revision_id}`);
  const ok = await harness.approvedRevision(other, "developer", content("Queue delivery review"));
  const dr = await harness.rpc<{ delivery_id: string }>("submit_delivery", { p_package: ok.packageId, p_delivery: null, p_title: "Reviewed delivery", p_revision: ok.revisionId,
    p_revision_sha256: ok.sha, p_output_ref: "impl/ux-round@queue02", p_output_sha256: null, p_tool_label: "synthetic tool",
    p_declarations: [{ human_id: dev, role: "contributor" }, { human_id: s, role: "contributor" }],
    p_evidence: [{ criterion_id: "AC-1", result: "pass", summary: "ok" }, { criterion_id: "AC-2", result: "pass", summary: "ok" }], p_note: null, p_actor: dev, p_request_id: rid() });
  await lands(page, harness, "reviewer", "delivery_review_needed", `/projects/${other}/packages/${ok.packageId}/deliveries/${dr.delivery_id}`);

  // the approver: a package whose external work is paused, and a ready revision that an open blocking finding stops (revision v0.35)
  const held = await harness.approvedRevision(other, "developer", content("Queue paused"));
  await harness.rpc("set_authorization", { p_package: held.packageId, p_state: "paused", p_reason: "queue walk", p_actor: s, p_request_id: rid() });
  await lands(page, harness, "approver", "paused", `/projects/${other}/packages/${held.packageId}?tab=work`);
  const fpkg = await harness.rpc<{ package_id: string }>("create_package", { p_project: other, p_title: "Finding package", p_actor: s, p_request_id: rid() });
  const frev = await harness.rpc<{ revision_id: string; content_sha256: string }>("create_revision", { p_package: fpkg.package_id, p_predecessor: null, p_content: content("Queue finding"), p_actor: dev, p_request_id: rid() });
  await harness.rpc("declare_contribution", { p_revision: frev.revision_id, p_human: dev, p_kind: "authored", p_agent_label: null, p_actor: dev, p_request_id: rid() });
  await harness.rpc("mark_ready", { p_revision: frev.revision_id, p_subject_sha256: frev.content_sha256, p_actor: dev, p_request_id: rid() });
  await harness.rpc("record_review", { p_revision: frev.revision_id, p_subject_sha256: frev.content_sha256, p_examined: "all of it",
    p_findings: [{ severity: "blocking", text: "no test for AC-2" }], p_blocking: 1, p_actor: r, p_request_id: rid() });
  await lands(page, harness, "approver", "blocked", `/projects/${other}/packages/${fpkg.package_id}/revisions/${frev.revision_id}`);

  // the developer's own work: an open question, an unapplied proposal, a save conflict, a draft revision with readiness blockers
  const draft = await harness.rpc<{ draft_id: string }>("create_draft", { p_project: project, p_title: "Queue draft", p_actor: dev, p_request_id: rid() });
  const asked = await harness.rpc<{ conversation_id: string }>("start_conversation", { p_project: project, p_draft: draft.draft_id, p_intent: "queue question", p_actor: dev, p_request_id: rid() });
  await harness.rpc("ask_question", { p_conversation: asked.conversation_id, p_text: "Who reads the queue?", p_source: "manual", p_actor: dev, p_request_id: rid() });
  await lands(page, harness, "developer", "question", `${P}/discovery/${asked.conversation_id}`);
  const proposed = await harness.rpc<{ conversation_id: string }>("start_conversation", { p_project: project, p_draft: draft.draft_id, p_intent: "queue proposal", p_actor: dev, p_request_id: rid() });
  await harness.rpc("propose", { p_conversation: proposed.conversation_id, p_base_version: 0, p_content: { intent: "a manual proposal" }, p_source: "manual", p_actor: dev, p_request_id: rid() });
  await lands(page, harness, "developer", "proposal", `${P}/discovery/${proposed.conversation_id}`);
  const clash = await harness.rpc<{ draft_id: string }>("create_draft", { p_project: project, p_title: "Queue conflict", p_actor: dev, p_request_id: rid() });
  await harness.rpc("save_draft", { p_project: project, p_draft: clash.draft_id, p_expected_version: 0, p_content: { intent: "theirs" }, p_actor: s, p_request_id: rid() });
  await harness.rpc("save_draft", { p_project: project, p_draft: clash.draft_id, p_expected_version: 0, p_content: { intent: "mine" }, p_actor: dev, p_request_id: rid() });
  await lands(page, harness, "developer", "conflict", `${P}/drafts/${clash.draft_id}`);
  const bpkg = await harness.rpc<{ package_id: string }>("create_package", { p_project: project, p_title: "Blocked package", p_actor: s, p_request_id: rid() });
  const brev = await harness.rpc<{ revision_id: string }>("create_revision", { p_package: bpkg.package_id, p_predecessor: null,
    p_content: { spec_set: { title: "Blocked", text: "x" }, criteria: [{ id: "AC-1", text: "x" }] }, p_actor: dev, p_request_id: rid() });
  await lands(page, harness, "developer", "blockers", `${P}/packages/${bpkg.package_id}/revisions/${brev.revision_id}`);

  // the organization owner: a person waiting for admission, admitted again at the end (not left waiting for later runs)
  await harness.people("waiting");
  try { await lands(page, harness, "approver", "admission", "/admin#admission"); }
  finally { await harness.rpc("admit_user", { p_user: harness.id("waiting"), p_email: PEOPLE.waiting.email, p_actor: s, p_request_id: rid() }).catch(() => undefined); }
  // the organization owner's own proposed override act waits for the owner's approval; cancelled at the end, so it does not wait later
  const digest = await harness.rpc<{ subject_sha256: string }>("god_subject_digest", { p_kind: "projects", p_id: project, p_actor: s });
  const act = await harness.rpc<{ act_id: string }>("propose_god_act", { p_operation: "add_member", p_rule_codes: ["core:not_owner"],
    p_subject_kind: "projects", p_subject_id: project, p_subject_sha256: digest.subject_sha256, p_args: { p_user: harness.id("waiting") },
    p_direction_token_sha256: null, p_session_id: null, p_actor: s, p_request_id: rid() });
  try { await lands(page, harness, "approver", "god_act", `/god/acts/${act.act_id}`); }
  finally { await harness.rpc("cancel_god_act", { p_act: act.act_id, p_actor: s, p_request_id: rid() }).catch(() => undefined); }
  expect(Object.keys(LANDS).sort()).toEqual(Object.entries(QUEUE_KINDS).filter(([, k]) => k.group === "your turn").map(([kind]) => kind).sort());
});
