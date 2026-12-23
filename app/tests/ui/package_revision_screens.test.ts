// T-UX01-06 (plan §6 rows 68 and 69; REQ-UI-03 (3) to (5), REQ-UI-04, AC-68 and AC-69 on these screens): the package screen shows the
// stage line and next step above four tabs (Plan, Work, Deliveries, History); the revision screen shows the same stage statement and
// at most five sections (content, before approval, plan approval, exports, more), with the one primary action by viewer and state.
import { describe, it, expect, beforeAll, vi } from "vitest";
import { createRequire } from "node:module";
import { randomUUID } from "node:crypto";
import type { ReactElement } from "react";
import { boot, as, state, serverMock } from "../api/_harness";
import { U } from "../db";
vi.mock("@/db/server", () => serverMock());
vi.mock("next/navigation", async (orig) => ({ ...(await orig<object>()), useRouter: () => ({ refresh: () => undefined, push: () => undefined }) }));
import PackagePage from "@/app/projects/[projectId]/packages/[packageId]/page";
import RevisionPage from "@/app/projects/[projectId]/packages/[packageId]/revisions/[revisionId]/page";
import { QUEUE_KINDS, STAGES, groupQueue, type QueueView } from "@/ui/steps";
import { REVISION_STATUSES, revisionStatusText, type RevisionStatus } from "@/ui/revisionStatus";
import { wordingProblems } from "../../e2e/support/wording";

const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the jsonb result of a transition function
const q = async (fn: string, args: unknown[]): Promise<any> => (await state.db!.query<{ r: unknown }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args)).rows[0].r;
const rid = () => randomUUID();
const content = JSON.stringify({ spec_set: { title: "S", text: "..." }, policy_version: "CONST-SDD-001 v0.4", adr_refs: ["ADR-007"],
  criteria: [{ id: "AC-1", text: "renders", check: "smoke" }], plan: { text: "p" }, tasks: [{ id: "T-1", title: "t", criteria: ["AC-1"] }] });
const primaries = (html: string) => [...html.matchAll(/<(?:button|a)[^>]*data-primary-action="true"[^>]*>([^<]*)</g)].map((m) => m[1]);
// the stage's title links to its stage in help's journey (T-DAY01-07): read without the link
const stageOf = (html: string) => /data-stage="([^"]+)"><strong>([^<]+)<\/strong> ([^<]+)/.exec(html.replace(/<a href="\/help\?stage=[^"]*">([^<]*)<\/a>/g, "$1"))?.slice(1, 4).map((x) => x.trim());
// the top-level sections, as the structure check counts them: headings folded in a <details> do not count
// the heading names the revision only; its status is the line under it, in the words of revisionStatusText (merge of N2b into N2)
const heading = (status: RevisionStatus, n = 1) => `<h1>Revision #${n}</h1><p class="app-stage">Status: <strong class="app-upper">${revisionStatusText(status)}</strong></p>`;
const h1Words = (html: string) => wordingProblems({ headings: [...html.matchAll(/<h1>([^<]*)<\/h1>/g)].map((m) => m[1]), buttons: [], text: "" });
const h2 = (html: string) => [...html.replace(/<details[\s\S]*?<\/details>/g, "").matchAll(/<h2>([^<]+)<\/h2>/g)].map((m) => m[1]);

describe("package and revision screens (PGlite)", () => {
  let pkg: string; let rev: { revision_id: string; content_sha256: string };
  const packagePage = async (tab?: string) => renderToStaticMarkup(await PackagePage({ params: Promise.resolve({ projectId: state.project, packageId: pkg }), searchParams: Promise.resolve({ tab }) }));
  const revisionPage = async () => renderToStaticMarkup(await RevisionPage({ params: Promise.resolve({ projectId: state.project, packageId: pkg, revisionId: rev.revision_id }) }));
  beforeAll(async () => {
    await boot(); as(U.demo);
    pkg = (await q("create_package", [state.project, "Screens package", U.demo, rid()])).package_id;
    rev = await q("create_revision", [pkg, null, content, U.demo, rid()]);
  });

  it("the package: stage line above four tabs, Plan shown, the others in the markup hidden", async () => {
    const html = await packagePage();
    for (const t of ["Plan", "Work", "Deliveries", "History"]) expect(html).toContain(`>${t}</a>`);
    expect(html).toMatch(/<div data-tab-panel="true" role="region" aria-label="Plan tab">/);
    for (const t of ["Work", "Deliveries", "History"]) expect(html).toContain(`<div data-tab-panel="true" role="region" aria-label="${t} tab" hidden="">`);
    expect(stageOf(html)).toEqual(["drafting", "Plan being written.", "A member completes the revision and marks it ready for plan approval."]);
    expect(primaries(html)).toEqual(["Open the revision"]);
    expect(html).toContain("Handoff for a coding agent");   // the Work tab's content, still on the screen
    const work = await packagePage("work");
    expect(work).toMatch(/<div data-tab-panel="true" role="region" aria-label="Work tab">/);
  });

  it("a draft revision: the same stage statement, five sections at most, Mark ready primary once it can be marked", async () => {
    let html = await revisionPage();
    expect(html).toContain(heading("draft"));
    expect(stageOf(html)).toEqual(stageOf(await packagePage()));
    expect(h2(html)).toEqual(["Content", "Before approval", "Plan approval", "Exports", "More"]);   // the toolkit export is offered on a draft too
    expect(primaries(html)).toEqual(["Declare the contribution"]);   // the readiness blocker left is the missing contribution: declaring it is the act (F-UX-01)
    // day walk P-1: the line above the blockers says that they block Mark ready, not that the checks add nothing
    expect(html).toContain("<h3>Readiness</h3><p>Mark ready needs every readiness check to pass. The checks are not a gate of their own.</p><ul>");
    expect(html).not.toContain("The checks add no gate.");
    await q("declare_contribution", [rev.revision_id, U.demo, "authored", null, U.demo, rid()]);
    html = await revisionPage();
    expect(primaries(html)).toEqual(["Mark ready for plan approval (Gate 1)"]);
  });

  it("a ready revision: the approver's Approve, or another member's Record review, is the primary action", async () => {
    await q("mark_ready", [rev.revision_id, rev.content_sha256, U.demo, rid()]);
    as(U.stephen);
    let html = await revisionPage();
    expect(html).toContain(heading("ready"));
    expect(stageOf(html)?.[0]).toBe("plan-approval");
    expect(primaries(html)).toEqual([expect.stringMatching(/^Approve this plan .* \(Gate 1\)$/)]);
    as(U.demo);
    html = await revisionPage();
    expect(primaries(html)).toEqual(["Record review"]);
  });

  it("a ready revision with open blocking findings: the approver's primary action resolves the first one, then Approve (revision v0.35, AC-66)", async () => {
    const findings = JSON.stringify([{ severity: "non_blocking", text: "a typo" }, { severity: "blocking", text: "no tests" }, { severity: "blocking", text: "no plan" }]);
    const rv = await q("record_review", [rev.revision_id, rev.content_sha256, "read it", findings, 2, U.demo, rid()]);
    // the control marked primary is the one beside this finding
    const marked = (html: string) => /<li>(\d+)\. \[blocking\] (?:(?!<li>).)*data-primary-action="true"/.exec(html)?.[1];
    as(U.stephen);
    let html = await revisionPage();
    expect(primaries(html)).toEqual(["Resolve the finding"]);
    expect(marked(html)).toBe("2");
    expect(html).toMatch(/Approve this plan .* \(Gate 1\)<\/button>/);   // still on the screen, not primary: the gate refuses it now
    await q("resolve_review_finding", [rv.review_id, 2, "tests added", U.stephen, rid()]);
    html = await revisionPage();
    expect(primaries(html)).toEqual(["Resolve the finding"]);
    expect(marked(html)).toBe("3");
    await q("resolve_review_finding", [rv.review_id, 3, "plan added", U.stephen, rid()]);
    expect(primaries(await revisionPage())).toEqual([expect.stringMatching(/^Approve this plan .* \(Gate 1\)$/)]);   // the open non-blocking one stops nothing
  });

  it("a paused package with no delivery: the approver's primary action resumes external work on both tabs (revision v0.35, AC-66)", async () => {
    const other = (await q("create_package", [state.project, "Paused package", U.demo, rid()])).package_id as string;
    const r = await q("create_revision", [other, null, content, U.demo, rid()]);
    await q("declare_contribution", [r.revision_id, U.demo, "authored", null, U.demo, rid()]);
    await q("mark_ready", [r.revision_id, r.content_sha256, U.demo, rid()]);
    await q("gate1_approve", [r.revision_id, r.content_sha256, U.stephen, rid(), null]);
    await q("set_authorization", [other, "paused", "quiet", U.stephen, rid()]);
    as(U.stephen);
    for (const tab of [undefined, "work"]) {
      const html = renderToStaticMarkup(await PackagePage({ params: Promise.resolve({ projectId: state.project, packageId: other }), searchParams: Promise.resolve({ tab }) }));
      expect(primaries(html)).toEqual([STAGES.paused.action]);
    }
  });

  // review H-1 of 5e54b4d33: a pause is possible in every stage, so the item opens the Work tab, and Resume is its one primary act
  it("a paused package in another stage: the paused item opens the Work tab, and Resume is its one primary action", async () => {
    const R = "00000000-0000-4000-8000-0000000000e7";
    await state.db!.exec(`insert into users (id, email, admitted_at) values ('${R}', 'paused.reviewer@example.test', now())`);
    await q("add_member", [state.project, R, U.stephen, rid()]);
    await q("designate_evidence_reviewer", [state.project, R, U.stephen, rid()]);
    const paused = async (title: string, stage: "drafting" | "plan-approval" | "delivery-review") => {
      const id = (await q("create_package", [state.project, title, U.demo, rid()])).package_id as string;
      const r = await q("create_revision", [id, null, content, U.demo, rid()]);
      if (stage !== "drafting") {
        await q("declare_contribution", [r.revision_id, U.demo, "authored", null, U.demo, rid()]);
        await q("mark_ready", [r.revision_id, r.content_sha256, U.demo, rid()]);
      }
      if (stage === "delivery-review") {
        await q("gate1_approve", [r.revision_id, r.content_sha256, U.stephen, rid(), null]);
        await q("submit_delivery", [id, null, "Paused delivery", r.revision_id, r.content_sha256, "commit h1", null, "tool", JSON.stringify([{ human_id: U.demo, role: "contributor" }]),
          JSON.stringify([{ criterion_id: "AC-1", result: "pass", summary: "ok" }]), null, U.demo, rid()]);
      }
      await q("set_authorization", [id, "paused", "quiet", U.stephen, rid()]);
      return id;
    };
    for (const stage of ["drafting", "plan-approval", "delivery-review"] as const) {
      const id = await paused(`Paused in ${stage}`, stage);
      const items = groupQueue(await q("resume_view", [U.stephen]) as QueueView, () => "")["your turn"];
      const url = new URL(items.find((x) => x.kind === "paused" && x.subject === `Paused in ${stage}`)!.href!, "http://app");
      expect(url.pathname).toBe(`/projects/${state.project}/packages/${id}`);
      const screen = async (tab?: string) => renderToStaticMarkup(await PackagePage({ params: Promise.resolve({ projectId: state.project, packageId: id }), searchParams: Promise.resolve({ tab }) }));
      as(U.stephen);
      const html = await screen(url.searchParams.get("tab") ?? undefined);
      expect(stageOf(html)?.[0], stage).toBe(stage);
      expect(primaries(html), stage).toEqual([QUEUE_KINDS.paused.act]);
      expect(html).toMatch(/aria-label="Work tab">/);   // the tab with the control is the one shown
      // another person keeps the act of the stage, also on the Work tab
      as(stage === "delivery-review" ? R : U.demo);
      expect(primaries(await screen("work")), stage).toEqual({ drafting: ["Open the revision"], "plan-approval": [], "delivery-review": ["Open the delivery"] }[stage]);
    }
  });

  it("an approved revision: the stage moves on everywhere, and exporting the handoff is the member's primary action", async () => {
    await q("gate1_approve", [rev.revision_id, rev.content_sha256, U.stephen, rid(), null]);
    as(U.demo);
    const html = await revisionPage();
    expect(stageOf(html)).toEqual(["work", "Approved, being built.", "A member hands the work off and submits a delivery. No handoff was exported yet. No progress report yet."]);   // T-DAY01-09 (REQ-DAY-03)
    expect(h2(html)).toEqual(["Content", "Before approval", "Plan approval", "Exports", "More"]);
    expect(primaries(html)).toEqual(["Export the handoff"]);
    expect(html).toContain(heading("approved"));
    const pkgHtml = await packagePage();
    expect(stageOf(pkgHtml)).toEqual(stageOf(html));
    expect(primaries(pkgHtml)).toEqual(["Submit a delivery"]);
  });

  it("a draft revision missing content: Write a new revision is the act, and it opens the form with Create revision primary (review M1)", async () => {
    as(U.demo);
    const thin = await q("create_revision", [pkg, rev.revision_id, { policy_version: "p1" }, U.demo, rid()]);
    await q("declare_contribution", [thin.revision_id, U.demo, "authored", null, U.demo, rid()]);
    const html = renderToStaticMarkup(await RevisionPage({ params: Promise.resolve({ projectId: state.project, packageId: pkg, revisionId: thin.revision_id }) }));
    expect(primaries(html)).toEqual(["Write a new revision"]);
    expect(html).toContain(`/packages/${pkg}?revise=1#new-revision`);
    const form = renderToStaticMarkup(await PackagePage({ params: Promise.resolve({ projectId: state.project, packageId: pkg }), searchParams: Promise.resolve({ revise: "1" }) }));
    expect(primaries(form)).toEqual(["Create revision"]);
    expect(form).toMatch(/<details class="app-reveal" open="">\s*<summary>Write a new revision<\/summary>/);
  });

  it("each of the four statuses is the line under a heading of five words or fewer; superseded too (merge of N2b into N2)", async () => {
    as(U.demo);
    const pageOf = async (revisionId: string) => renderToStaticMarkup(await RevisionPage({ params: Promise.resolve({ projectId: state.project, packageId: pkg, revisionId }) }));
    const next = await q("create_revision", [pkg, rev.revision_id, content, U.demo, rid()]);
    await q("declare_contribution", [next.revision_id, U.demo, "authored", null, U.demo, rid()]);
    const seen: Record<string, string> = { draft: await pageOf(next.revision_id) };
    await q("mark_ready", [next.revision_id, next.content_sha256, U.demo, rid()]);
    seen.ready = await pageOf(next.revision_id);
    await q("gate1_approve", [next.revision_id, next.content_sha256, U.stephen, rid(), null]);
    seen.approved = await pageOf(next.revision_id);
    seen.superseded = await pageOf(rev.revision_id);   // the first revision, replaced by the newer approved one
    const n = (await state.db!.query<{ rev: number }>("select rev from package_revisions where id = $1", [next.revision_id])).rows[0].rev;
    for (const status of REVISION_STATUSES) {
      expect(seen[status], status).toContain(heading(status, status === "superseded" ? 1 : n));
      expect(h1Words(seen[status]), status).toEqual([]);
    }
  });
});
