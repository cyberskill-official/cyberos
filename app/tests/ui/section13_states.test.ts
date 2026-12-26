// REC-AUDIT-004 F-024: spec section 13 lists ten binding UI states; before this file only two were reached by any test (the e2e
// smoke's "AI assistance unavailable" and "no contribution declared (U-06)"). Each state below is rendered as server markup
// (renderToStaticMarkup of the real page against the PGlite-backed harness where the state comes from records, or of the
// component the page renders where the state comes from a response), the way the project tests screens; no browser library.
// "Recovery in progress" is the tenth (DEC-126): S's organization-level maintenance flag (migration 0060), disclosed by the root
// layout on every page, enforced by every write function (tests/audit4_maintenance.test.ts) and answered 503 by the routes.
import { describe, it, expect, beforeAll, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import { createElement, type ReactElement } from "react";
import { boot, as, state, serverMock, req, res, ctx } from "../api/_harness";
import { U } from "../db";
vi.mock("@/db/server", () => serverMock());
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => undefined, push: () => undefined }) }));
import { discoveryAiState } from "@/ui/outcomes";
import { StaleDecision } from "@/ui/StaleDecision";
import { ExportSummary, EXPORT_WARNING } from "@/ui/ExportSummary";
import { Discovery } from "@/app/projects/[projectId]/discovery/[conversationId]/Discovery";
import { ConflictState } from "@/app/projects/[projectId]/drafts/[draftId]/ConflictState";
import ProjectPage from "@/app/projects/[projectId]/page";
import PackagePage from "@/app/projects/[projectId]/packages/[packageId]/page";
import RevisionPage from "@/app/projects/[projectId]/packages/[packageId]/revisions/[revisionId]/page";
import DeliveryPage from "@/app/projects/[projectId]/packages/[packageId]/deliveries/[deliveryId]/page";
import CapabilitiesPage from "@/app/projects/[projectId]/capabilities/page";
import RootLayout from "@/app/layout";
import AdminPage from "@/app/admin/page";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { RecoveryConfirm, recoveryFocus, recoveryStep } from "@/app/admin/AdminActions";
import { POST as maintenancePost } from "@/app/api/v1/admin/maintenance/route";
import { POST as packagesPost } from "@/app/api/v1/projects/[projectId]/packages/route";
import { overrideByAct } from "../god-override-step";

const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the jsonb result of a transition function; the tests read its documented fields
const q = async (fn: string, args: unknown[]) => (await state.db!.query<{ r: any }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args)).rows[0].r;
const rid = () => randomUUID();
const R = "00000000-0000-4000-8000-000000000005";   // the evidence reviewer (AC-41)
const STEPHEN = "approver.synthetic@example.test";
type Rev = { revision_id: string; content_sha256: string };
const content = (plan: string, extra: Record<string, unknown> = {}) => JSON.stringify({ spec_set: { title: "S", text: "..." }, policy_version: "CONST-SDD-001 v0.6",
  adr_refs: [], plan: { text: plan }, tasks: [{ id: "T-1" }], criteria: [{ id: "AC-01", text: "t", check: "c" }], ...extra });
async function approved(pkg: string, pred: string | null, plan: string, extra: Record<string, unknown> = {}): Promise<Rev> {
  const r = await q("create_revision", [pkg, pred, content(plan, extra), U.demo, rid()]);
  await q("declare_contribution", [r.revision_id, U.demo, "authored", null, U.demo, rid()]);
  await q("mark_ready", [r.revision_id, r.content_sha256, U.demo, rid()]);
  await q("gate1_approve", [r.revision_id, r.content_sha256, U.stephen, rid(), null]);
  return r;
}
const submit = (pkg: string, r: Rev, output: string, declarations: unknown[] = [{ human_id: U.demo, role: "contributor" }]) =>
  q("submit_delivery", [pkg, null, `Delivery ${output}`, r.revision_id, r.content_sha256, output, null, null, JSON.stringify(declarations),
    JSON.stringify([{ criterion_id: "AC-01", result: "pass", summary: "ok" }]), null, U.demo, rid()]);
async function accept(s: { submission_id: string; content_sha256: string }) {
  await q("record_assessment", [s.submission_id, s.content_sha256, "AC-01", "satisfied", "checked", R, rid()]);
  return q("gate2_accept", [s.submission_id, s.content_sha256, U.stephen, rid(), null,
    JSON.stringify({ applies: false, changed_units: ["app/src/x.ts"], coverage_version: await q("coverage_inventory_version", [state.project]) })]);
}
const page = async (el: Promise<ReactElement>) => renderToStaticMarkup(await el);
const projectPage = () => page(ProjectPage({ params: Promise.resolve({ projectId: state.project }) }));
const packagePage = (packageId: string) => page(PackagePage({ params: Promise.resolve({ projectId: state.project, packageId }) }));
const revisionPage = (packageId: string, revisionId: string) => page(RevisionPage({ params: Promise.resolve({ projectId: state.project, packageId, revisionId }) }));
const deliveryPage = (packageId: string, deliveryId: string) => page(DeliveryPage({ params: Promise.resolve({ projectId: state.project, packageId, deliveryId }) }));

beforeAll(async () => {
  await boot();
  await state.db!.exec(`insert into users (id, email, admitted_at) values ('${R}', 'reviewer@example.test', now())`);
  await q("add_member", [state.project, R, U.stephen, rid()]);
  await q("designate_evidence_reviewer", [state.project, R, U.stephen, rid()]);
  as(U.stephen);
});

describe("spec section 13 UI states, rendered (audit4-F024)", () => {
  it("§13 AI unavailable, paused, capped or device asleep: explicit unavailable state with its reason; every manual action stays on screen", () => {
    for (const settings of [null, { ai_paused: true, paused_reason: "budget review" }]) {
      const aiState = discoveryAiState(settings, []);
      if (aiState.available) throw new Error("expected the unavailable state");
      const html = renderToStaticMarkup(createElement(Discovery, { conversationId: "c1", draftId: "d1", draftVersion: 3, aiState }));
      expect(html).toContain(`<strong>AI assistance unavailable</strong> — ${aiState.reason.replace(/'/g, "&#x27;")}. Everything below works manually; drafts are preserved.`);
      expect(html).toMatch(/<button[^>]*>Queue the question<\/button>/);                 // manual question still available
    }
    const paused = discoveryAiState({ ai_paused: true, paused_reason: "budget review" }, [{ is_default: true, enabled: true }]);
    expect(!paused.available && paused.reason).toContain("paused by the project's approver: budget review");
  });

  it("§13 save conflict: both versions shown, nothing discarded, reconciliation required", async () => {
    const draft = (await q("create_draft", [state.project, "Conflicted", U.demo, rid()])).draft_id;
    await q("save_draft", [state.project, draft, 0, JSON.stringify({ intent: "theirs-v1" }), U.stephen, rid()]);
    const conflict = await q("save_draft", [state.project, draft, 0, JSON.stringify({ intent: "mine-on-v0" }), U.demo, rid()]);
    expect(conflict.status).toBe("conflict");
    const html = renderToStaticMarkup(createElement(ConflictState, { conflict, onRetryOnCurrent: () => undefined, onKeepMine: () => undefined }));
    expect(html).toContain("theirs-v1"); expect(html).toContain("mine-on-v0");
    expect(html).toMatch(/<h3>Current version<\/h3><p><a [^>]*href="\/help#term-version">Version<\/a> 1\.<\/p>/); expect(html).toContain("<h3>Your text</h3><p>Written on version 0.</p>");
    expect(html).toContain("Nothing was lost.");
    expect(html).toMatch(/<button>Continue from current<\/button>.*<button>Re-apply mine on top of current<\/button>/);
  });

  it("§13 stale client on a decision: refused, the cited and the current subject shown, nothing substituted", () => {
    const cited = "a".repeat(64); const current = "b".repeat(64);
    const html = renderToStaticMarkup(createElement(StaleDecision, { message: "ERR_STALE: subject changed", cited, current, onReload: () => undefined }));
    expect(html).toContain("Decision refused — your view is out of date.");
    expect(html).toContain(`You cited <code data-shown-value="stale subject">${"a".repeat(12)}…</code>; the current subject is <code data-shown-value="stale subject">${"b".repeat(12)}…</code>. Nothing was substituted.`);
    expect(html).toMatch(/<button>Reload the current subject<\/button>/);
    expect(renderToStaticMarkup(createElement(StaleDecision, { message: "m", cited, current: null, onReload: () => undefined }))).toContain("<em>unknown (reload to see it)</em>");
    // the database's code of the refusal goes to the detail, never into the sentence (N2 e2e run, UI-STATES 3)
    const coded = renderToStaticMarkup(createElement(StaleDecision, { message: "[sdd:revision_superseded] This is refused because a newer approved revision exists.", cited, current, onReload: () => undefined }));
    expect(coded).toContain("your view is out of date.</strong> This is refused because a newer approved revision exists. <details");
    expect(coded).toContain("<summary>Rules</summary>sdd:revision_superseded</details>");
  });

  it("§13 missing attribution: the gate action is blocked with the unresolved declaration identified, at Gate 1 and at Gate 2", async () => {
    const pkg = (await q("create_package", [state.project, "Unattributed", U.stephen, rid()])).package_id;
    const draft = await q("create_revision", [pkg, null, content("no declaration yet"), U.demo, rid()]);
    const g1 = await revisionPage(pkg, draft.revision_id);
    expect(g1).toMatch(/<li>no contribution declared <details[^>]*><summary>Rules<\/summary>U-06<\/details><\/li>/);   // its rule in a detail (AC-55)
    expect(g1).toMatch(/<button disabled="">Mark ready for plan approval \(Gate 1\)<\/button>/);
    const r = await approved(pkg, null, "attributed");
    const s = await submit(pkg, r, "commit unattributed", []);
    const g2 = await deliveryPage(pkg, s.delivery_id);
    expect(g2).toContain("<strong>Accountable:</strong> <em>none declared</em>");
    expect(g2).toMatch(/Would block delivery acceptance \(Gate 2\):[\s\S]*no accountable contributor/);
  });

  it("§13 GOD override recorded: badge on the decision with rule, holder and time, rationale one click away, count on the project home", async () => {
    await q("grant_god", [U.stephen, U.stephen, rid()]);
    const pkg = (await q("create_package", [state.project, "Overridden", U.stephen, rid()])).package_id;
    const r = await q("create_revision", [pkg, null, content("the approver wrote it"), U.stephen, rid()]);
    await q("declare_contribution", [r.revision_id, U.stephen, "authored", null, U.stephen, rid()]);
    await q("mark_ready", [r.revision_id, r.content_sha256, U.stephen, rid()]);
    const o = await overrideByAct(q, [state.project, "C-11", "revision", r.revision_id, r.content_sha256, "no second member available this week", U.stephen, rid()]);
    expect((await q("gate1_approve", [r.revision_id, r.content_sha256, U.stephen, rid(), o.override_id])).status).toBe("approved");
    // plain language (T-PILOT01-09, AC-55): the rule in plain words on the badge, its identifier one click away
    const badge = new RegExp(`approved — the review by another member overridden by ${STEPHEN} \\(`);
    const home = await projectPage();
    expect(home).toMatch(badge);
    expect(home).toContain("Rule overrides recorded: <strong>1</strong>");
    const rev = await revisionPage(pkg, r.revision_id);
    expect(rev).toMatch(badge);
    expect(rev).toMatch(/<details[^>]*><summary[^>]*>approved — the review by another member overridden by[\s\S]*?<\/summary><div[^>]*>Rationale: no second member available this week<\/div><div[^>]*><small>Rule C-11, recorded under the GOD role<\/small><\/div><\/details>/);
    expect(await packagePage(pkg)).toContain("<h2>Rule overrides in this package</h2>\n    <p>1 recorded; never changed; gate rules only; override acts are in the override record.</p>".replace("\n    ", ""));
  });

  it("§13 superseded scope: 'Out of date' label, history intact, the reconciled resubmission path shown", async () => {
    const pkg = (await q("create_package", [state.project, "Superseded", U.stephen, rid()])).package_id;
    const r1 = await approved(pkg, null, "v1");
    const s = await submit(pkg, r1, "commit on v1");
    const before = await deliveryPage(pkg, s.delivery_id);
    expect(before).not.toContain("Out of date");
    await approved(pkg, r1.revision_id, "v2");
    const after = await deliveryPage(pkg, s.delivery_id);
    expect(after.replace(/<a [^>]*href="\/help#term-[^"]*">([^<]*)<\/a>/g, "$1")).toContain("Version 1 — commit on v1 — Out of date");   // a term's help link read as its words
    expect(after).toContain("superseded; reconcile and resubmit against the current approved revision");
    // the approver is not one of the delivery's owners, so the resubmission path is the owners' (DEC-137)
    expect(after).not.toMatch(/Submit a new version<\/a>/);
    expect(after).toContain("add a version to it; start a new delivery instead.");
    as(U.demo);   // the submitter and declared contributor
    try { expect(await deliveryPage(pkg, s.delivery_id)).toMatch(/Submit a new version<\/a>/); } finally { as(U.stephen); }
  });

  it("§13 adapter unavailable or incompatible: reason and supported range shown; only projections are disabled", async () => {
    await q("set_adapter_config", [state.project, "speckit", true, JSON.stringify({ version: "0.0.30" }), U.stephen, rid(),
      JSON.stringify({ compatible: false, declaredVersion: "0.0.30", reasons: ["declared 0.0.30 is outside the supported range =1.0.14.dev0"], supportedRange: "=1.0.14.dev0", adapterVersion: "0.1.0" })]);
    const home = await projectPage();
    expect(home).toContain("Incompatible — declared 0.0.30 is outside the supported range =1.0.14.dev0. Supported: =1.0.14.dev0. Only projections are disabled.");
    expect(home).toContain(">Drafts</h2>");   // T-UX01-05: the Work tab's "Drafts" section
    expect(home).toContain(">Packages</h2>");        // native work still on screen
  });

  it("§13 export: scope, completeness and missing objects listed, with the warning that external copies cannot be recalled", async () => {
    const pkg = (await q("create_package", [state.project, "Exported", U.stephen, rid()])).package_id;
    const r = await approved(pkg, null, "exported", { attachments: ["9".repeat(64)] });
    const e = await q("export_task_bundle", [r.revision_id, null, U.demo, rid()]);
    const summary = renderToStaticMarkup(ExportSummary({ manifest: e.manifest, exportId: e.export_id }));
    expect(summary).toContain("9".repeat(64)); expect(summary).toMatch(/Complete: <strong>no<\/strong>/); expect(summary).toContain(EXPORT_WARNING);
    const p = await packagePage(pkg);
    expect(p).toContain("Each export is identified; external copies cannot be recalled.");   // T-UX01-06: the heading's rule as a sentence
    expect(p).toContain(`task bundle <details class="app-inline-block"><summary>fingerprint</summary><code title="${e.manifest_sha256}">`);
  });

  it("§13 target vs accepted vs deployed: three views shown separately, with a reconciliation prompt for an overlap", async () => {
    const CAP = "CAP-section13";
    const p1 = (await q("create_package", [state.project, "Cap one", U.stephen, rid()])).package_id;
    const p2 = (await q("create_package", [state.project, "Cap two", U.stephen, rid()])).package_id;
    const r1 = await approved(p1, null, "cap one", { capabilities: [CAP] });
    await accept(await submit(p1, r1, "commit cap one"));
    let html = await page(CapabilitiesPage({ params: Promise.resolve({ projectId: state.project }) }));
    expect(html).toContain("<th>Target (current approved intent)</th><th>Accepted at delivery acceptance (Gate 2)</th><th>Deployed (release)</th>");
    expect(html).toContain("<em>not deployed</em>"); expect(html).toContain("Accepted, not deployed");
    const r2 = await approved(p2, null, "cap two", { capabilities: [CAP] });
    await accept(await submit(p2, r2, "commit cap two"));
    html = await page(CapabilitiesPage({ params: Promise.resolve({ projectId: state.project }) }));
    expect(html).toContain(`${CAP} — overlap: reconciliation needed`);
    expect(html).toContain("undetermined until the overlap is reconciled");
  });

  it("§13 recovery in progress: read-only state disclosed on every page with reason and time; writes refused with the message; S sets and ends it on /admin", async () => {
    const layout = async () => renderToStaticMarkup(await RootLayout({ children: createElement("p", null, "page body") }));
    as(U.stephen);
    expect(await layout()).not.toContain("Recovery in progress");
    const admin0 = await page(AdminPage());
    expect(admin0).toContain("Recovery in progress (maintenance)");
    expect(admin0).toMatch(/<button[^>]*>Start recovery \(read-only\)<\/button>/);
    // dist01-ev7-02: Start recovery opens a confirmation step; only its Confirm sends the request
    expect(admin0).toMatch(/<button aria-expanded="false" aria-controls="recovery-confirm" disabled=""[^>]*>Start recovery \(read-only\)<\/button>/);
    expect(admin0).not.toContain("Confirm: start recovery");
    const confirm = renderToStaticMarkup(createElement(RecoveryConfirm, { reason: "restoring", busy: false, onConfirm: () => {}, onCancel: () => {} }));
    expect(confirm).toContain('<p id="recovery-confirm-text" tabindex="-1">Recovery makes the system read-only for every person. The system refuses each write until you end recovery. You can still turn remote MCP off, turn the update check off, turn the entitlement fetch off, and revoke a paired credential. Every page shows your reason: restoring</p>');
    expect(confirm).toMatch(/<button aria-describedby="recovery-confirm-text">Confirm: start recovery<\/button> <button>Cancel<\/button>/);
    // only Confirm sends (N2 review L-2): Start opens or closes the step; Cancel, a changed reason, or Confirm with no step open send nothing
    expect(recoveryStep(false, "start")).toEqual({ asking: true, send: false });
    expect(recoveryStep(true, "start")).toEqual({ asking: false, send: false });
    expect(recoveryStep(true, "confirm")).toEqual({ asking: false, send: true });
    expect(recoveryStep(false, "confirm")).toEqual({ asking: false, send: false });
    for (const e of ["cancel", "edit"] as const) expect(recoveryStep(true, e)).toEqual({ asking: false, send: false });
    // focus (review L-1 of N2): to the statement when the step opens, back to Start on Cancel, nowhere else
    expect(recoveryFocus(false, "start")).toBe("statement");
    expect(recoveryFocus(true, "cancel")).toBe("start");
    expect([recoveryFocus(true, "start"), recoveryFocus(true, "confirm"), recoveryFocus(true, "edit"), recoveryFocus(false, "cancel")]).toEqual([null, null, null, null]);
    expect(confirm).toContain('<p id="recovery-confirm-text" tabindex="-1">');
    // and the control goes through the rule: the one send(true) is the rule's send, and Start calls the rule
    const all = readFileSync(join(__dirname, "..", "..", "src", "app", "admin", "AdminActions.tsx"), "utf8");
    const at = all.indexOf("export function MaintenanceControl"); const src = all.slice(at, all.indexOf("\nexport function", at + 1));
    expect(src.match(/send\(true\)/g)).toHaveLength(1);
    expect(src).toContain("if (n.send) send(true);");
    expect(src).toContain('onClick={() => step("start")}>Start recovery');
    const on = await res(maintenancePost(req("POST", { active: true, reason: "restoring after a bad migration", requestId: rid() })));
    expect(on.status).toBe(200); expect(on.body.status).toBe("set");
    as(U.demo);
    const html = await layout();
    expect(html).toMatch(/<div role="status"[^>]*><strong>Recovery in progress<\/strong> — the system is read-only since [^<]+: restoring after a bad migration\./);
    expect(html).toContain("Records stay readable; nothing can be changed until it ends. No approval is reconstructed.");
    expect(html).toContain("<p>page body</p>");
    expect(await projectPage()).toContain(">Packages</h2>");                                    // reads keep working
    const w = await res(packagesPost(req("POST", { title: "during recovery", requestId: rid() }), ctx({ projectId: state.project })));
    expect(w.status).toBe(503);
    expect(w.body).toMatchObject({ error: "UNAVAILABLE" });
    expect(w.body.message).toMatch(/^\[core:maintenance\] A write is refused while a maintenance window is open: .+ Recovery in progress since \d{4}-\d{2}-\d{2} \d{2}:\d{2} UTC\. The system is read-only until the organization owner ends it\.$/);   // the rule's code and sentence first (0150, DEC-387)   // the reason is in the banner, for admitted users (0061)
    expect((await res(maintenancePost(req("POST", { active: false, requestId: rid() })))).status).toBe(403);   // only S ends it
    as(U.stephen);
    const admin1 = await page(AdminPage());
    expect(admin1).toContain("restoring after a bad migration");
    expect(admin1).toMatch(/<button[^>]*>End recovery<\/button>/);
    const off = await res(maintenancePost(req("POST", { active: false, reason: "restore verified", requestId: rid() })));
    expect(off.status).toBe(200); expect(off.body.status).toBe("cleared");
    expect(await layout()).not.toContain("Recovery in progress");
    expect((await res(packagesPost(req("POST", { title: "after recovery", requestId: rid() }), ctx({ projectId: state.project })))).status).toBe(201);
  });
});
