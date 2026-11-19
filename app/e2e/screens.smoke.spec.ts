// Every screen and tab (T-UX01-09; plan §6 rows 68 and 70, plan §16 "Evidence"; AC-68, AC-70): each signed-in screen and each of its
// tabs, reached with seeded synthetic records, has the frame, a trail by record names under a project, one title and one sentence
// of purpose, at most one primary action with the primary look, at most five top-level sections, and no wording finding; each is
// stored as a screenshot with its accessibility scan. The one declared wording exception: the Organization screen's seed-load
// sentence, which tests/api/admin.test.ts reads word for word ("by S"), on the Maintenance tab.
import { randomUUID } from "node:crypto";
import type { Page } from "@playwright/test";
import { test, expect, content } from "./fixtures";
import { pageStructure, structureProblems } from "./support/structure";
import { pageWording, wordingProblems } from "./support/wording";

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
  const visit = async (p: Page, name: string, address: string, allow: string[] = []) => {
    await p.goto(address);
    await expect(p.locator("h1")).toHaveCount(1);
    const path = new URL(p.url()).pathname;
    const structure = structureProblems(await pageStructure(p), false, { trail: path.startsWith("/projects/") });
    const wording = wordingProblems(await pageWording(p)).filter((w) => !allow.includes(w));
    if (structure.length || wording.length) found.push({ screen: name, structure, wording });
    await harness.shot(p, name);
  };
  await harness.signInAs("approver");
  await visit(page, "my-work", "/");
  for (const [tab, q] of [["work", ""], ["people", "?tab=people"], ["records", "?tab=records"]]) await visit(page, `project-${tab}`, `${P}${q}`);
  await visit(page, "project-capabilities", `${P}/capabilities`);
  await visit(page, "project-coverage", `${P}/coverage`);
  await visit(page, "draft-write", `${P}/drafts/${draft.draft_id}`);
  await visit(page, "draft-discover-start", `${P}/drafts/${draft.draft_id}?tab=discover`);
  await visit(page, "draft-discover", `${P}/discovery/${conv.conversation_id}`);
  for (const [tab, q] of [["plan", ""], ["work", "?tab=work"], ["deliveries", "?tab=deliveries"], ["history", "?tab=history"]]) await visit(page, `package-${tab}`, `${K}${q}`);
  await visit(page, "revision", `${K}/revisions/${revisionId}`);
  await visit(page, "delivery", `${K}/deliveries/${sub.delivery_id}`);
  for (const [tab, q] of [["people", ""], ["projects", "?tab=projects"], ["ai", "?tab=ai"], ["maintenance", "?tab=maintenance"]])
    await visit(page, `organization-${tab}`, `/admin${q}`, tab === "maintenance" ? ['replaced term: "S"'] : []);
  await harness.signInAs("developer");
  await visit(page, "submit", `${K}/deliveries/new`);
  await visit(page, "my-workstation", "/devices");
  expect(found).toEqual([]);
});
