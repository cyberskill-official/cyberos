// REC-AUDIT-005 ui-server-1: how a page answers a signed-out visitor and a read that failed. The real pages render as server markup
// against the PGlite-backed harness; a read is made to fail by naming its table or function in `broken` (the harness itself throws
// on a query error, so the failure is stubbed here with the { data: null, error } a database outage gives supabase-js).
import { describe, it, expect, beforeAll, afterEach, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import type { ReactElement } from "react";
import { boot, as, state, serverMock, ctx, req, res } from "../api/_harness";
import { U } from "../db";
const broken = vi.hoisted(() => ({ table: "", rpc: "" }));
vi.mock("@/db/server", () => {
  const m = serverMock(); const error = { message: "connection terminated unexpectedly" };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- a stand-in for the supabase-js query builder the pages chain
  const failing: any = { select: () => failing, eq: () => failing, in: () => failing, is: () => failing, order: () => failing,
    maybeSingle: async () => ({ data: null, error }), then: (ok: (v: unknown) => unknown) => Promise.resolve({ data: null, error }).then(ok) };
  const wrap = <C extends { from: (t: string) => unknown; rpc: (fn: string, a: Record<string, unknown>) => Promise<unknown> }>(c: C) => ({ ...c,
    from: (t: string) => (t === broken.table ? failing : c.from(t)),
    rpc: async (fn: string, a: Record<string, unknown>) => (fn === broken.rpc ? { data: null, error } : c.rpc(fn, a)) });
  return { ...m, transitionClient: () => wrap(m.transitionClient()), sessionClient: async () => wrap(await m.sessionClient()) };
});
vi.mock("next/navigation", async (orig) => ({ ...(await orig<object>()), useRouter: () => ({ refresh: () => undefined, push: () => undefined }) }));
import DraftPage from "@/app/projects/[projectId]/drafts/[draftId]/page";
import DiscoveryPage from "@/app/projects/[projectId]/discovery/[conversationId]/page";
import ProjectPage from "@/app/projects/[projectId]/page";
import PackagePage from "@/app/projects/[projectId]/packages/[packageId]/page";
import RevisionPage from "@/app/projects/[projectId]/packages/[packageId]/revisions/[revisionId]/page";
import DeliveryPage from "@/app/projects/[projectId]/packages/[packageId]/deliveries/[deliveryId]/page";
import { GET as getDraft } from "@/app/api/v1/projects/[projectId]/drafts/[draftId]/route";

const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the jsonb result of a transition function; the tests read its documented fields
const q = async (fn: string, args: unknown[]) => (await state.db!.query<{ r: any }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args)).rows[0].r;
const NOT_FOUND = "NEXT_HTTP_ERROR_FALLBACK;404";
/** The page's markup, or the digest of the interrupt it threw (notFound); any other error is thrown, as the error boundary gets it. */
async function render(page: Promise<ReactElement> | ReactElement): Promise<{ html?: string; digest?: string }> {
  try { return { html: renderToStaticMarkup(await page) }; }
  catch (e) { const digest = (e as { digest?: string }).digest; if (!digest) throw e; return { digest }; }
}
const p = <T,>(x: T) => ({ params: Promise.resolve(x) });
let draft: string; let conversation: string;

beforeAll(async () => {
  await boot();
  draft = (await q("create_draft", [state.project, "Read failures", U.demo, randomUUID()])).draft_id;
  conversation = (await q("start_conversation", [state.project, draft, "read failures", U.demo, randomUUID()])).conversation_id;
});
afterEach(() => { broken.table = ""; broken.rpc = ""; as(U.demo); });

describe("draft and discovery pages: the shared gate, and a failed read is an error, not 'not found' (ui-server-1 #0, #1)", () => {
  it("signed out: the sign-in prompt with its link, as on every other page", async () => {
    as(null);
    for (const page of [DraftPage(p({ projectId: state.project, draftId: draft })), DiscoveryPage(p({ projectId: state.project, conversationId: conversation }))]) {
      const { html } = await render(page);
      expect(html).toContain("Sign in to continue.");
      expect(html).toMatch(/<a href="\/auth\/signin"[^>]*data-primary-action/);   // the one action, marked primary (T-UX01-03)
    }
  });
  it("a failed read of an existing draft or conversation reaches the error boundary", async () => {
    as(U.demo);
    broken.rpc = "draft_view";
    await expect(render(DraftPage(p({ projectId: state.project, draftId: draft })))).rejects.toThrow(/database error: connection terminated/);
    broken.rpc = "";
    broken.table = "conversations";
    await expect(render(DiscoveryPage(p({ projectId: state.project, conversationId: conversation })))).rejects.toThrow(/could not be read: connection terminated/);
  });
  // sm-batch-a review: the page side of a failed selection read had no test, only the component side
  it("a failed read of the selected context: the discovery page renders, and the section neither selects nor composes", async () => {
    as(U.demo);
    broken.table = "context_selections";
    const { html } = await render(DiscoveryPage(p({ projectId: state.project, conversationId: conversation })));
    expect(html).toMatch(/<button disabled="">Add to the context<\/button>/);
    expect(html).toMatch(/<button disabled="">Send AI request/);
    broken.table = "";
    const ok = (await render(DiscoveryPage(p({ projectId: state.project, conversationId: conversation })))).html;
    expect(ok).not.toMatch(/<button disabled="">Add to the context<\/button>/);
  });
  it("a missing or malformed id still answers 404, and the draft API answers a malformed id 404 and a failed read 500", async () => {
    as(U.demo);
    for (const id of [randomUUID(), "not-a-uuid"]) {
      expect((await render(DraftPage(p({ projectId: state.project, draftId: id })))).digest).toBe(NOT_FOUND);
      expect((await render(DiscoveryPage(p({ projectId: state.project, conversationId: id })))).digest).toBe(NOT_FOUND);
    }
    expect((await res(getDraft(req("GET"), ctx({ projectId: state.project, draftId: "not-a-uuid" })))).status).toBe(404);
    broken.rpc = "draft_view";
    expect((await res(getDraft(req("GET"), ctx({ projectId: state.project, draftId: draft })))).status).toBe(500);
  });
});

describe("project page: the times of its discoveries could not be read (L-A review L-3)", () => {
  it("the page renders, and a discovery with no intent says that it has no name", async () => {
    as(U.demo);
    const blank = (await q("start_conversation", [state.project, draft, "", U.demo, randomUUID()])).conversation_id;
    const at = `href="/projects/${state.project}/discovery/${blank}">`;
    const page = async () => (await render(ProjectPage(p({ projectId: state.project })))).html;
    expect(await page()).toContain(`${at}Discovery of `);
    // more discoveries than one request of the Data API reads (max_rows 1000) hide no time (L-A delta review L-2): the page asks for
    // the discoveries with no intent only, 100 at a time
    await state.db!.exec("begin");
    try {
      await state.db!.query(`insert into conversations (project_id, draft_id, intent, created_by) select project_id, draft_id, case when n > 150 then 'named' else '' end, created_by
        from conversations, generate_series(1, 1200) n where id = $1`, [blank]);
      const long = await page();
      expect(long).toContain(`${at}Discovery of `); expect(long).not.toContain("Discovery without a name");
    } finally { await state.db!.exec("rollback"); }
    broken.table = "conversations";
    const html = await page();
    expect(html).toContain(`${at}Discovery without a name</a>`); expect(html).toContain(">Discovery: read failures</a>");
  });
});

describe("a failed view read reaches the error boundary; a malformed id is 404 (ui-server-1 #2)", () => {
  it("the page throws to app/error.tsx (retry and a way home) instead of a bare 'Something went wrong.' with 200", async () => {
    as(U.demo);
    broken.rpc = "project_view";
    await expect(render(ProjectPage(p({ projectId: state.project })))).rejects.toThrow("page view read failed");
  });
  it("a project id that is no UUID answers 404, like a missing one", async () => {
    as(U.demo);
    expect((await render(ProjectPage(p({ projectId: "not-a-uuid" })))).digest).toBe(NOT_FOUND);
  });
});

describe("package page: a failed optional read is said, not shown as empty (ui-server-1 #4)", () => {
  it("deliveries, handoffs and the project's drafts each say they are unavailable; the handoff panel and its export stay", async () => {
    as(U.demo);
    const pkg = (await q("create_package", [state.project, "Optional reads", U.stephen, randomUUID()])).package_id;
    const page = () => render(PackagePage(p({ projectId: state.project, packageId: pkg })));
    const ok = (await page()).html!;
    for (const t of ["deliveries are unavailable", "handoffs are unavailable", "drafts are unavailable"]) expect(ok).not.toContain(t);
    broken.rpc = "package_deliveries";
    expect((await page()).html).toContain("The deliveries are unavailable right now.");
    broken.rpc = "package_handoffs";
    const ho = (await page()).html!;
    // the list is unread, never empty; with no approved revision nothing can be exported, so the screen does not offer it (L-A review L-2)
    expect(ho).toContain("<p>The handoffs are unavailable right now.</p>"); expect(ho).not.toContain("No handoffs yet"); expect(ok).toContain("No handoffs yet.");
    expect(ho).toContain("Handoff for a coding agent");   // T-UX01-06: the glossary's name
    broken.rpc = "project_view";
    expect((await page()).html).toContain("The project&#x27;s drafts are unavailable right now.");
  });
});

describe("the package's stage could not be read (ux01-evidence-nb NB-2; REQ-UI-03 (5))", () => {
  it("the revision and the delivery screens say so, as the package screen does", async () => {
    as(U.demo);
    const pkg = (await q("create_package", [state.project, "Stage unread", U.demo, randomUUID()])).package_id;
    const content = { spec_set: { title: "S", text: "t" }, policy_version: "CONST-SDD-001 v0.4", adr_refs: ["ADR-007"], criteria: [{ id: "AC-1", text: "renders", check: "smoke" }],
      plan: { text: "p" }, tasks: [{ id: "T-1", title: "t", criteria: ["AC-1"] }] };
    const rev = await q("create_revision", [pkg, null, JSON.stringify(content), U.demo, randomUUID()]);
    await q("declare_contribution", [rev.revision_id, U.demo, "authored", null, U.demo, randomUUID()]);
    await q("mark_ready", [rev.revision_id, rev.content_sha256, U.demo, randomUUID()]);
    await q("gate1_approve", [rev.revision_id, rev.content_sha256, U.stephen, randomUUID(), null]);
    const d = await q("submit_delivery", [pkg, null, "Stage unread delivery", rev.revision_id, rev.content_sha256, "commit 1", null, "tool",
      JSON.stringify([{ human_id: U.demo, role: "contributor" }]), JSON.stringify([{ criterion_id: "AC-1", result: "pass", summary: "ok" }]), null, U.demo, randomUUID()]);
    const ids = { projectId: state.project, packageId: pkg };
    for (const page of [() => PackagePage({ ...p(ids), searchParams: Promise.resolve({}) }), () => RevisionPage(p({ ...ids, revisionId: rev.revision_id })), () => DeliveryPage(p({ ...ids, deliveryId: d.delivery_id }))]) {
      broken.rpc = "";
      const ok = (await render(page())).html;
      expect(ok).toContain("data-stage="); expect(ok).not.toContain("The stage is unavailable right now.");
      broken.rpc = "package_deliveries";
      const html = (await render(page())).html;
      expect(html).not.toContain("data-stage="); expect(html).toContain("<p>The stage is unavailable right now.</p>");
    }
    // a holder of the override right who is not a member may read both screens, for the owner (D-083), but not the package: that is no
    // failed read, so the screen says who sees the stage (L-A review L-1)
    broken.rpc = "";
    await state.db!.query(`insert into god_holders (user_id, granted_by) values ($1, $2)`, [U.outsider, U.stephen]);
    as(U.outsider);
    for (const page of [() => RevisionPage(p({ ...ids, revisionId: rev.revision_id })), () => DeliveryPage(p({ ...ids, deliveryId: d.delivery_id }))]) {
      const html = (await render(page())).html;
      expect(html).toContain("<p>The members of the project see the stage of the package.</p>"); expect(html).not.toContain("The stage is unavailable right now."); expect(html).not.toContain("data-stage=");
    }
  });
});
