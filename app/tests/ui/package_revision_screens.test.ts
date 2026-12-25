// T-UX01-06 (plan §6 rows 68 and 69; REQ-UI-03 (3) to (5), REQ-UI-04, AC-68 and AC-69 on these screens): the package screen shows the
// stage line and next step above four tabs (Plan, Work, Deliveries, History); the revision screen shows the same stage statement and
// at most five sections (content, before approval, plan approval, exports, more), with the one primary action by viewer and state.
import { describe, it, expect, beforeAll, vi } from "vitest";
import { createRequire } from "node:module";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { ReactElement } from "react";
import { boot, as, state, serverMock } from "../api/_harness";
import { U } from "../db";
vi.mock("@/db/server", () => serverMock());
vi.mock("next/navigation", async (orig) => ({ ...(await orig<object>()), useRouter: () => ({ refresh: () => undefined, push: () => undefined }) }));
import PackagePage from "@/app/projects/[projectId]/packages/[packageId]/page";
import RevisionPage from "@/app/projects/[projectId]/packages/[packageId]/revisions/[revisionId]/page";
import { QUEUE_KINDS, STAGES, groupQueue, primaryAction, type QueueView } from "@/ui/steps";
import { REVISION_STATUSES, revisionStatusText, type RevisionStatus } from "@/ui/revisionStatus";
import { overrideByAct } from "../god-override-step";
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

// review M-2 of 5e54b4d33 (REQ-J03-06): the Gate 1 approval is the primary act only while the guard has no open blocking finding. The
// screen reads the count of revision_view; the view, the guard and the queue read open_blocking_findings. Each case holds them together.
describe("open blocking findings on the revision screen agree with Gate 1", () => {
  const FORMER = "00000000-0000-4000-8000-0000000000e8";   // raised a finding, then left the project
  const OTHER = "00000000-0000-4000-8000-0000000000e9";    // a member who raised nothing and does not approve
  const APPROVE = /^Approve this plan .* \(Gate 1\)$/;
  const db = () => state.db!;
  beforeAll(async () => {
    await boot();
    await db().exec(`insert into users (id, email, admitted_at) values ('${FORMER}', 'former.reviewer@example.test', now()), ('${OTHER}', 'other.member@example.test', now())`);
    await q("add_member", [state.project, OTHER, U.stephen, rid()]);
    // GOD holders who are not the approver: each records the verdict for the organization owner, who is the approver (D-083)
    for (const h of [U.outsider, FORMER]) await db().query(`insert into god_holders (user_id, granted_by) values ($1, $2)`, [h, U.stephen]);
  });
  const two = [{ severity: "blocking", text: "no tests" }, { severity: "blocking", text: "no plan" }];
  const ready = async (title: string) => {
    const pkg = (await q("create_package", [state.project, title, U.demo, rid()])).package_id as string;
    const r = await q("create_revision", [pkg, null, content, U.demo, rid()]);
    await q("declare_contribution", [r.revision_id, U.demo, "authored", null, U.demo, rid()]);
    await q("mark_ready", [r.revision_id, r.content_sha256, U.demo, rid()]);
    return { pkg, title, id: r.revision_id as string, sha: r.content_sha256 as string };
  };
  type Ready = Awaited<ReturnType<typeof ready>>;
  const review = async (r: Ready, findings: unknown[], by: string = U.demo) => (await q("record_review", [r.id, r.sha, "read it", JSON.stringify(findings), 0, by, rid()])).review_id as string;
  /** What the guard answers this person now; the verdict is rolled back. */
  const verdict = async (r: Ready, person: string, override: string | null = null): Promise<string> => {
    await db().exec("begin");
    try { return await q("gate1_approve", [r.id, r.sha, person, rid(), override]).then(() => "approved", (e: Error) => e.message); } finally { await db().exec("rollback"); }
  };
  /** The screen of one person, held against the guard (the count and the verdict) and the approver's queue. */
  const screen = async (r: Ready, person: string, open: number) => {
    const html = await (async () => { as(person); return renderToStaticMarkup(await RevisionPage({ params: Promise.resolve({ projectId: state.project, packageId: r.pkg, revisionId: r.id }) })); })();
    const view = await q("revision_view", [r.id, person]) as { unresolved_blocking_findings: number; reviews: Array<{ items: Array<{ blocks_gate1: boolean }> }> };
    const listed = view.reviews.flatMap((x) => x.items).filter((f) => f.blocks_gate1).length;
    expect((await db().query<{ n: number }>("select unresolved_blocking_findings($1, $2) as n", [r.id, r.sha])).rows[0].n).toBe(open);
    expect([view.unresolved_blocking_findings, listed]).toEqual([open, open]);
    const answer = await verdict(r, person);
    expect(primaries(html).some((p) => APPROVE.test(p)), answer).toBe(answer === "approved");
    if (open > 0 && person !== U.demo && person !== OTHER) expect(answer).toContain(`[C-10]`);
    const queue = groupQueue(await q("resume_view", [U.stephen]) as QueueView, () => "")["your turn"].filter((x) => x.href?.endsWith(`/revisions/${r.id}`) && (x.kind === "blocked" || x.kind === "decide"));
    expect(queue.map((x) => x.kind)).toEqual([open > 0 ? "blocked" : "decide"]);
    expect(primaries(html).length, "at most one primary mark").toBeLessThanOrEqual(1);
    return { primary: primaries(html), ask: /<p>(\d+ unresolved blocking[^<]*)<\/p>/.exec(html)?.[1] ?? null, resolves: html.split(">Resolve the finding</button>").length - 1 };
  };
  const ask = (n: number, raiserHere = true) => (n === 1 ? "1 unresolved blocking finding stops this plan approval: ask the project approver" + (raiserHere ? " or the member who raised it" : "") + " to resolve it."
    : `${n} unresolved blocking findings stop this plan approval: ask the project approver to resolve each finding` + (raiserHere ? ", or a member who raised one to resolve that one." : "."));

  it("two open findings: a GOD holder who is not the approver sees no primary act, and one sentence says who resolves them", async () => {
    const r = await ready("Two open"); const rv = await review(r, two);
    expect(await screen(r, U.outsider, 2)).toEqual({ primary: [], ask: ask(2), resolves: 0 });
    await expect(q("resolve_review_finding", [rv, 1, "tests added", U.outsider, rid()])).rejects.toThrow(/C-06-membership/);
    // another member reads the same sentence, and the server refuses that person for the reason that it gives
    expect(await screen(r, OTHER, 2)).toEqual({ primary: [], ask: ask(2), resolves: 0 });
    await expect(q("resolve_review_finding", [rv, 1, "tests added", OTHER, rid()])).rejects.toThrow(/only the approver or the member who raised a finding resolves it/);
    // the first one is the primary act of the approver, and of the person who raised them, who gives no verdict (REQ-UI-03 (3))
    expect(await screen(r, U.stephen, 2)).toEqual({ primary: ["Resolve the finding"], ask: null, resolves: 2 });
    expect(await screen(r, U.demo, 2)).toEqual({ primary: ["Resolve the finding"], ask: null, resolves: 2 });
    expect(primaryAction("revision", "member", "ready, or a draft whose readiness checks are overridden, and a blocking finding that you raised is open")).toBe("Resolve the finding");
    await q("resolve_review_finding", [rv, 1, "tests added", U.demo, rid()]);
    expect(await screen(r, U.outsider, 1)).toEqual({ primary: [], ask: ask(1), resolves: 0 });
    await q("resolve_review_finding", [rv, 2, "plan added", U.stephen, rid()]);
    for (const person of [U.outsider, U.stephen]) expect(await screen(r, person, 0)).toEqual({ primary: [expect.stringMatching(APPROVE)], ask: null, resolves: 0 });
    expect(await screen(r, U.demo, 0)).toEqual({ primary: [], ask: null, resolves: 0 });
  });

  it("a finding on an older text stops nothing", async () => {
    const r = await ready("Older text");
    await db().query(`insert into reviews (revision_id, project_id, reviewer_id, subject_sha256, findings, blocking_count, examined) values ($1, $2, $3, $4, $5, 1, 'the older text')`,
      [r.id, state.project, U.demo, "0".repeat(64), JSON.stringify([two[0]])]);
    for (const person of [U.outsider, U.stephen]) expect((await screen(r, person, 0))).toMatchObject({ primary: [expect.stringMatching(APPROVE)], ask: null });
  });

  it("the person who raised a finding and is no longer a member cannot resolve it, and the screen says so", async () => {
    const r = await ready("Former member");
    await q("add_member", [state.project, FORMER, U.stephen, rid()]);
    const rv = await review(r, [two[0]], FORMER);
    await q("remove_member", [state.project, FORMER, U.stephen, rid()]);
    await expect(q("resolve_review_finding", [rv, 1, "tests added", FORMER, rid()])).rejects.toThrow(/C-06-membership/);
    // the sentence names no person who left: only the approver can resolve this one
    for (const person of [FORMER, U.outsider, OTHER]) expect(await screen(r, person, 1)).toEqual({ primary: [], ask: ask(1, false), resolves: 0 });
    // a second finding, by a current member: each part of the sentence is true, and the member resolves their own finding only
    const own = await review(r, [two[1]]);
    expect(await screen(r, U.outsider, 2)).toEqual({ primary: [], ask: ask(2), resolves: 0 });
    expect(await screen(r, U.demo, 2)).toEqual({ primary: ["Resolve the finding"], ask: null, resolves: 1 });
    await q("resolve_review_finding", [own, 1, "plan added", U.demo, rid()]);
    expect(await screen(r, U.demo, 1)).toEqual({ primary: [], ask: ask(1, false), resolves: 0 });
  });

  it("two findings of a person who left: the sentence names the approver only", async () => {
    const r = await ready("Two of a former member");
    await q("add_member", [state.project, FORMER, U.stephen, rid()]);
    await review(r, two, FORMER);
    await q("remove_member", [state.project, FORMER, U.stephen, rid()]);
    expect(await screen(r, U.outsider, 2)).toEqual({ primary: [], ask: ask(2, false), resolves: 0 });
  });

  it("a GOD holder who is a member and can record the verdict has one primary mark, Approve, also with no review recorded", async () => {
    const r = await ready("Holder and member");
    await db().query(`insert into god_holders (user_id, granted_by) values ($1, $2)`, [OTHER, U.stephen]);
    expect(await screen(r, OTHER, 0)).toEqual({ primary: [expect.stringMatching(APPROVE)], ask: null, resolves: 0 });
    await review(r, [two[0]], OTHER);
    expect(await screen(r, OTHER, 1)).toEqual({ primary: ["Resolve the finding"], ask: null, resolves: 1 });
  });

  // review M-1 of 4ce620677 (DEC-248 clause 2): open_blocking_findings is the one rule; the screen has no copy of its conditions
  it("the screen selects the findings that stop Gate 1 by blocks_gate1 only", () => {
    const src = readFileSync(join(__dirname, "../../src/app/projects/[projectId]/packages/[packageId]/revisions/[revisionId]/RevisionActions.tsx"), "utf8");
    expect(src).toContain("const openItems = v.reviews.flatMap((r) => r.items.filter((f) => f.blocks_gate1).map(");
    // "severity" is in the file four times: the type of an item, the two values that the review form sends (blocking and
    // non_blocking), and the display of a finding. The display is the one use that reads it, so a fifth use is a copy of the rule.
    expect(src).toContain('[{f.severity.replace("_", "-")}]');
    expect(src.match(/severity/g)).toHaveLength(4);
  });
  // review L-1 of 4ce620677: resolve_review_finding has no condition on the status, so the screen offers it wherever Gate 1 can be decided
  it.each([["complete", content, "Mark ready for plan approval (Gate 1)"], ["with readiness blockers", JSON.stringify({ policy_version: "p1" }), "Write a new revision"]])(
    "a draft %s that can be decided by a readiness override: who can resolve a finding has that one primary act and never reads whom to ask", async (_name, body, memberAct) => {
    const pkg = (await q("create_package", [state.project, `Draft ${_name}`, U.demo, rid()])).package_id as string;
    const d = await q("create_revision", [pkg, null, body, U.demo, rid()]);
    const r: Ready = { pkg, title: `Draft ${_name}`, id: d.revision_id, sha: d.content_sha256 };
    await q("declare_contribution", [r.id, U.demo, "authored", null, U.demo, rid()]);
    if (!(await db().query(`select 1 from god_holders where user_id = $1 and effective_to is null`, [U.stephen])).rows.length) await q("grant_god", [U.stephen, U.stephen, rid()]);
    const override = (await overrideByAct(q, [state.project, "C-10", "revision", r.id, r.sha, "readiness waived for the test", U.stephen, rid()])).override_id as string;
    // a review of a draft exists only through an override act on the status; the row is what such an act leaves
    const rv = (await db().query<{ id: string }>(`insert into reviews (revision_id, project_id, reviewer_id, subject_sha256, findings, blocking_count, examined) values ($1, $2, $3, $4, $5, 1, 'the draft') returning id`,
      [r.id, state.project, U.demo, r.sha, JSON.stringify([two[0]])])).rows[0].id;
    const seen = async (person: string) => { as(person);
      const html = renderToStaticMarkup(await RevisionPage({ params: Promise.resolve({ projectId: state.project, packageId: r.pkg, revisionId: r.id }) }));
      expect(primaries(html).some((x) => APPROVE.test(x)) || primaries(html).some((x) => /^Approve this plan .* citing the override/.test(x))).toBe((await verdict(r, person, override)) === "approved");
      return { primary: primaries(html), ask: /<p>(\d+ unresolved blocking[^<]*)<\/p>/.exec(html)?.[1] ?? null, resolves: html.split(">Resolve the finding</button>").length - 1 }; };
    expect(await verdict(r, U.stephen, override)).toContain("[C-10]");
    // help's table names the draft with the ready revision for these acts (review L-2 of b5fdd5bfc; REQ-DAY-07)
    const when = "ready, or a draft whose readiness checks are overridden";
    expect(primaryAction("revision", "project approver", `${when}, and a blocking finding is open`)).toBe("Resolve the finding");
    expect(primaryAction("revision", "member", `${when}, and a blocking finding that you raised is open`)).toBe("Resolve the finding");
    expect(primaryAction("revision", "project approver", when)).toBe("Approve this plan");
    for (const person of [U.stephen, U.demo]) expect(await seen(person)).toEqual({ primary: ["Resolve the finding"], ask: null, resolves: 1 });
    expect(await seen(OTHER)).toEqual({ primary: [memberAct], ask: ask(1), resolves: 0 });
    await q("resolve_review_finding", [rv, 1, "tests added", U.stephen, rid()]);
    expect(await seen(U.stephen)).toEqual({ primary: [expect.stringMatching(/^Approve this plan .* citing the override/)], ask: null, resolves: 0 });
    expect(await seen(U.demo)).toEqual({ primary: [memberAct], ask: null, resolves: 0 });
  });

  it("an out-of-date revision: the person who raised a finding has no primary mark on it", async () => {
    const r = await ready("Out of date"); await review(r, [two[0]]);
    const newer = await q("create_revision", [r.pkg, null, content, U.demo, rid()]);
    await q("declare_contribution", [newer.revision_id, U.demo, "authored", null, U.demo, rid()]);
    await q("mark_ready", [newer.revision_id, newer.content_sha256, U.demo, rid()]);
    await q("gate1_approve", [newer.revision_id, newer.content_sha256, U.stephen, rid(), null]);
    expect((await q("revision_view", [r.id, U.demo])).revision).toMatchObject({ out_of_date: true, status: "ready" });
    for (const person of [U.demo, U.stephen, U.outsider]) {
      as(person);
      const html = renderToStaticMarkup(await RevisionPage({ params: Promise.resolve({ projectId: state.project, packageId: r.pkg, revisionId: r.id }) }));
      expect(primaries(html)).toEqual([]);
      expect(html).not.toContain("unresolved blocking");
      expect(html).toContain("This revision cannot be approved");
    }
  });

  it("an out-of-date draft: Mark ready is refused with Gate 1's own code and stores nothing, and the screen marks no primary act (T-PILOT01-13)", async () => {
    const pkg = (await q("create_package", [state.project, "Out-of-date drafts", U.demo, rid()])).package_id as string;
    const make = async (declared: boolean) => {
      const r = await q("create_revision", [pkg, null, content, U.demo, rid()]);
      if (declared) await q("declare_contribution", [r.revision_id, U.demo, "authored", null, U.demo, rid()]);
      return { id: r.revision_id as string, sha: r.content_sha256 as string };
    };
    const clear = await make(true), blockedDraft = await make(false), unreviewed = await make(true), current = await make(true);
    await q("mark_ready", [unreviewed.id, unreviewed.sha, U.demo, rid()]);
    await q("mark_ready", [current.id, current.sha, U.demo, rid()]);
    const show = async (r: { id: string }, person: string) => { as(person);
      return renderToStaticMarkup(await RevisionPage({ params: Promise.resolve({ projectId: state.project, packageId: pkg, revisionId: r.id }) })); };
    // before a newer one is approved, each has its primary act for the member
    expect(primaries(await show(clear, U.demo))).toEqual(["Mark ready for plan approval (Gate 1)"]);
    expect(primaries(await show(blockedDraft, U.demo))).toEqual(["Declare the contribution"]);
    expect(primaries(await show(unreviewed, U.demo))).toEqual(["Record review"]);
    await q("gate1_approve", [current.id, current.sha, U.stephen, rid(), null]);
    const stored = async () => (await db().query(`select to_jsonb(r) as r, (select count(*)::int from request_log) as n from package_revisions r where id = $1`, [clear.id])).rows;
    const before = await stored();
    const gate1 = await q("gate1_approve", [unreviewed.id, unreviewed.sha, U.stephen, rid(), null]).then(() => "approved", (e: Error) => e.message);
    expect(gate1).toMatch(/^ERR_STALE: \[sdd:/);
    expect(await q("mark_ready", [clear.id, clear.sha, U.demo, rid()]).then(() => "ready", (e: Error) => e.message)).toBe(gate1);
    expect(await stored()).toEqual(before);
    for (const r of [clear, blockedDraft, unreviewed]) for (const person of [U.demo, OTHER, U.stephen]) {
      const html = await show(r, person);
      expect(primaries(html)).toEqual([]);
      expect(html).toContain(`<a href="/projects/${state.project}/packages/${pkg}">package page</a>`);
    }
  });
});

// ux01-evidence-nb NB-3 (REQ-UI-05 (5)): an empty list says what to do next or that nothing is needed
describe("the empty parts of the package screen", () => {
  it("each list with no entry has a sentence, and the sentences go when the list has an entry", async () => {
    as(U.demo);
    const pkg = (await q("create_package", [state.project, "Empty parts", U.demo, rid()])).package_id;
    const page = async () => renderToStaticMarkup(await PackagePage({ params: Promise.resolve({ projectId: state.project, packageId: pkg }), searchParams: Promise.resolve({}) }));
    const html = await page();
    expect(html).not.toContain("<ul></ul>"); expect(html).not.toContain("<th>rule overrides</th>");   // no table of revisions
    const said = ["No revision yet. Write the first one below.", "No progress report yet. Add one above.", "No pause or resume is recorded.",
      "Nothing is exported yet. A handoff or a task bundle shows here after its export.", "No lesson yet. Add one below."];
    for (const s of said) expect(html).toContain(`<p>${s}</p>`);
    await q("create_revision", [pkg, null, content, U.demo, rid()]);
    expect(await page()).not.toContain(said[0]);
  });
});
