// REC-AUDIT-005 H4 (AC-05, REQ-J02-03, REQ-AI-06: the selected context shown is what is sent). The discovery page loads the
// conversation's live selections from the server, with the filter create_inference_request composes with. Before, the list
// started empty on every visit while the selections stayed active: they were sent with the next request and could not be removed.
// The real page is rendered as server markup against the PGlite-backed harness, as tests/ui/denial_status.test.ts does.
import { describe, it, expect, beforeAll, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import { createElement, type ReactElement } from "react";
import { boot, as, ctx, req, res, state, serverMock } from "../api/_harness";
import { U } from "../db";
vi.mock("@/db/server", () => serverMock());
vi.mock("next/navigation", async (orig) => ({ ...(await orig<object>()), useRouter: () => ({ refresh: () => undefined, push: () => undefined }) }));
import DiscoveryPage from "@/app/projects/[projectId]/discovery/[conversationId]/page";
import { applyCall, applyInDoubt, Discovery, keepsLoaded } from "@/app/projects/[projectId]/discovery/[conversationId]/Discovery";
import { POST as applyRoute } from "@/app/api/v1/proposals/[proposalId]/apply/route";
import { POST as discardRoute } from "@/app/api/v1/proposals/[proposalId]/discard/route";
import { POST as proposeRoute } from "@/app/api/v1/conversations/[conversationId]/proposals/route";

const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
const q = async (fn: string, args: unknown[]) =>
  (await state.db!.query<{ r: Record<string, string> }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args)).rows[0].r;
const rid = () => randomUUID();
let kept: string; let byAnother: string; let removed: string; let conversation: string;

beforeAll(async () => {
  await boot();
  // a draft is selectable once it has content (select_context reads its accepted version)
  const draft = async (title: string) => {
    const id = (await q("create_draft", [state.project, title, U.demo, rid()])).draft_id;
    await q("save_draft", [state.project, id, 0, JSON.stringify({ intent: title }), U.demo, rid()]);
    return id;
  };
  kept = await draft("Kept"); byAnother = await draft("Selected by another member"); removed = await draft("Removed");
  conversation = (await q("start_conversation", [state.project, kept, "context", U.demo, rid()])).conversation_id;
  await q("select_context", [conversation, "draft", kept, U.demo, rid()]);
  await q("select_context", [conversation, "draft", byAnother, U.stephen, rid()]);
  const gone = await q("select_context", [conversation, "draft", removed, U.demo, rid()]);
  await q("deselect_context", [gone.selection_id, U.demo, rid()]);
});

describe("the discovery page shows the context a request will send (REC-AUDIT-005 H4)", () => {
  it("lists every live selection of the conversation on load, whoever made it, each with its Remove button; a removed one is not listed", async () => {
    as(U.demo);
    const html = renderToStaticMarkup(await DiscoveryPage({ params: Promise.resolve({ projectId: state.project, conversationId: conversation }) }));
    for (const id of [kept, byAnother]) {
      expect(html).toContain(`<code>draft:${id}</code>`);
      expect(html).toContain(`aria-label="Remove draft:${id}"`);
    }
    expect(html).not.toContain(`<code>draft:${removed}</code>`);
    expect(html.indexOf(`draft:${kept}`)).toBeLessThan(html.indexOf(`draft:${byAnother}`));   // oldest first, as the request composes them
  });
  it("the list is exactly what create_inference_request composes", async () => {
    as(U.demo);
    const html = renderToStaticMarkup(await DiscoveryPage({ params: Promise.resolve({ projectId: state.project, conversationId: conversation }) }));
    const sent = await q("create_inference_request", [conversation, null, "discovery.propose", "gen-draft-v1", U.demo, rid()]);
    const ctx = (sent.request as unknown as { selected_context: Array<{ ref_type: string; ref_id: string }> }).selected_context;
    expect(ctx.map((c) => `${c.ref_type}:${c.ref_id}`)).toEqual([`draft:${kept}`, `draft:${byAnother}`]);
    expect([...html.matchAll(/<code>(draft:[0-9a-f-]+)<\/code>/g)].map((m) => m[1])).toEqual(ctx.map((c) => `${c.ref_type}:${c.ref_id}`));
  });
});

// REC-AUDIT-005 H3 (REQ-J02-02 "offers editable AI proposals"; REQ-AI-02): a stored AI proposal is shown on the discovery screen,
// where the member loads it into the box, edits it and applies that same proposal. Before, the screen said "Proposal ready" and
// nothing read the proposal, so it stayed "proposed" for good and the home queue linked to a page that did not show it.
describe("the discovery page offers every stored AI proposal, and applying one ends it (REC-AUDIT-005 H3)", () => {
  const page = async () => renderToStaticMarkup(await DiscoveryPage({ params: Promise.resolve({ projectId: state.project, conversationId: conversation }) }));
  const add = async (intent: string, base: number, status = "proposed", ageSeconds = 0) => (await state.db!.query<{ id: string; created_at: Date }>(
    `insert into proposals (conversation_id, project_id, source, base_version, content, status, created_by, created_at)
     values ($1, $2, 'ai', $3, $4, $5, $6, now() - ($7 || ' seconds')::interval) returning id, created_at`,
    [conversation, state.project, base, JSON.stringify({ intent }), status, U.demo, ageSeconds])).rows[0];
  const status = async (id: string) => (await state.db!.query<{ status: string }>(`select status from proposals where id = $1`, [id])).rows[0].status;
  const draftNow = async () => (await state.db!.query<{ v: number; content: { intent: string } }>(
    `select d.current_version as v, dv.content from drafts d join draft_versions dv on dv.draft_id = d.id and dv.version = d.current_version and dv.kind = 'accepted' where d.id = $1`, [kept])).rows[0];
  const apply = (id: string, body: Record<string, unknown>) => res(applyRoute(req("POST", { ...body, requestId: rid() }), ctx({ proposalId: id })));
  let older: { id: string; created_at: Date }; let newer: { id: string; created_at: Date };

  it("lists each AI proposal still proposed, newest first, with its own control; an applied one is not listed; none when there is none", async () => {
    as(U.demo);
    expect(await page()).not.toContain("AI proposal");
    older = await add("older", 1, "proposed", 120); newer = await add("the newer one", 1, "proposed", 60); await add("applied already", 1, "applied", 0);
    const html = await page();
    expect(html).toContain("2 AI proposals are ready, newest first.");
    const times = [...html.matchAll(/AI proposal of <time dateTime="([^"]+)"/g)].map((m) => m[1]);
    expect(times).toEqual([newer.created_at.toISOString(), older.created_at.toISOString()]);
    expect(html.match(/>Load it into the box<\/button>/g)).toHaveLength(2);
  });
  it("a loaded AI proposal is applied by its own id with the edited text and ends applied; a manual one is proposed first", async () => {
    expect(applyCall("p-ai", { intent: "edited" })).toEqual({ propose: false, proposalId: "p-ai", body: { content: { intent: "edited" } } });
    expect(applyCall(null, { intent: "typed" })).toEqual({ propose: true, proposalId: null, body: {} });
    // sm-h3 review: which id the apply sends, and when the loaded id is dropped, as the component decides them
    // the apply intent of a proposal: in doubt after no answer, ended by a success, a stored refusal or the id conflict (M-1)
    expect(applyInDoubt(false, { ok: false, status: 0, data: null })).toBe(true);
    expect(applyInDoubt(true, { ok: false, status: 401, data: { error: "UNAUTHENTICATED" } })).toBe(true);
    expect(applyInDoubt(true, { ok: true, status: 200, data: { status: "applied" } })).toBe(false);
    expect(applyInDoubt(true, { ok: false, status: 409, data: { status: "conflict" } })).toBe(false);
    expect(applyInDoubt(true, { ok: false, status: 409, data: { error: "CONFLICT", conflict: "request_id_reused" } })).toBe(false);
    // only an answer that decides the proposal drops it (review of 3892c33f5, M-1): a success, the stored draft conflict, and a
    // refusal that the proposal is no longer open
    expect(keepsLoaded({ ok: true, status: 200, data: { status: "applied" } })).toBe(false);
    expect(keepsLoaded({ ok: false, status: 409, data: { status: "conflict" } })).toBe(false);
    expect(keepsLoaded({ ok: false, status: 422, data: { error: "UNPROCESSABLE", reason: "sdd:proposal_decided" } })).toBe(false);
    // each other answer keeps it, so the next press applies the same proposal by its id, never a manual copy
    for (const status of [401, 403, 423, 429]) expect(keepsLoaded({ ok: false, status, data: { error: "REFUSED" } })).toBe(true);
    expect(keepsLoaded({ ok: false, status: 404, data: { error: "NOT_FOUND", reason: "C-06-membership" } })).toBe(true);
    expect(keepsLoaded({ ok: false, status: 404, data: { error: "NOT_FOUND", message: "NOT_FOUND" } })).toBe(true);   // no such proposal: the real 404 body (DEC-160)
    expect(keepsLoaded({ ok: false, status: 422, data: { error: "UNPROCESSABLE", message: "content must be an object" } })).toBe(true);
    expect(keepsLoaded({ ok: false, status: 409, data: { conflict: "request_id_reused" } })).toBe(true);
    expect(keepsLoaded({ status: 0 })).toBe(true); expect(keepsLoaded(null)).toBe(true);     // no answer: the retry sends the same id
    expect(keepsLoaded({ status: 201, data: null })).toBe(true);   // a success with no readable body is no answer (review of 828bbf16a, H-2)
    expect(keepsLoaded({ status: 504, data: { error: "GATEWAY_TIMEOUT" } })).toBe(true);   // a 5xx: the server may have applied it (review of a64cd8a33, M-1)
    as(U.demo);
    const r = await apply(newer.id, applyCall(newer.id, { intent: "the newer one, edited by the member" }).body);
    expect(r.status).toBe(200); expect(r.body.proposal_status).toBe("applied");
    expect(await status(newer.id)).toBe("applied");
    expect(await draftNow()).toMatchObject({ v: 2, content: { intent: "the newer one, edited by the member" } });
    expect(await page()).toContain("An AI proposal is ready.");   // only the older one is left to offer
  });
  it("a stale AI proposal ends conflicted, is no longer offered, and a retry goes through a manual proposal on the current version", async () => {
    as(U.demo);
    const stale = await apply(older.id, applyCall(older.id, { intent: "older, edited" }).body);   // its base version 1 is behind the draft's 2
    expect(stale.status).toBe(409); expect(await status(older.id)).toBe("conflicted");
    // REQ-J02-07 (AC-58): a conflicted proposal stays listed, to be discarded, but is no longer offered for loading or applying
    const html = await page();
    expect(html).toContain(`AI proposal of <time dateTime="${older.created_at.toISOString()}"`);
    expect(html).not.toContain(">Load it into the box</button>"); expect(html).not.toMatch(/AI proposals? (is|are) ready/);
    const again = await apply(older.id, { content: { intent: "older, edited" } });                 // the id is cleared on the screen: this is what a retry by id would get
    expect(again.status).toBe(422);
    const manual = await res(proposeRoute(req("POST", { baseVersion: 2, content: { intent: "older, edited" }, source: "manual", requestId: rid() }), ctx({ conversationId: conversation })));
    expect(manual.status).toBeLessThan(300);
    const done = await apply(manual.body.proposal_id, applyCall(null, { intent: "older, edited" }).body);
    expect(done.status).toBe(200); expect(await draftNow()).toMatchObject({ v: 3, content: { intent: "older, edited" } });
  });
  it("a failed read of the proposals is stated, not shown as none", () => {
    const html = renderToStaticMarkup(createElement(Discovery, { conversationId: "c1", draftId: "d1", draftVersion: 1, aiState: { available: true }, proposals: null }));
    expect(html).toContain("The proposals could not be loaded");
  });

  // T-STATE01-04, AC-58 (REQ-J02-07; DEC-252; REC-AUDIT-005 db-discovery-ai-1#6): the screen lists the conversation's proposed and
  // conflicted proposals, whatever their source, each with a Discard control; a conflicted one has no load or apply; a discarded
  // one is no longer listed. Before, a conflicted proposal had no exit and the screen did not show it.
  it("lists each proposed and conflicted proposal with a named Discard control; a conflicted one offers no load; discarding removes it", async () => {
    as(U.demo);
    const manual = await res(proposeRoute(req("POST", { baseVersion: 3, content: { intent: "typed" }, source: "manual", requestId: rid() }), ctx({ conversationId: conversation })));
    // distinct times, set explicitly: the two inserts below can share a clock reading, and "newest first" is then not fixed
    await state.db!.query(`update proposals set created_at = now() - interval '30 seconds' where id = $1`, [manual.body.proposal_id]);
    const fresh = await add("fresh", 3, "proposed", 0);
    let html = await page();
    const listed = [...html.matchAll(/(AI|Manual) proposal of <time dateTime="[^"]+">/g)].map((m) => m[1]);
    expect(listed).toEqual(["AI", "Manual", "AI"]);   // newest first: fresh, the manual one, the conflicted older one
    expect(html.match(/>Discard this proposal<\/button>/g)).toHaveLength(3);
    expect(html.match(/<button aria-label="Discard this proposal: the (AI|manual) proposal of [^"]+"[^>]*>Discard this proposal<\/button>/g)).toHaveLength(3);   // T-UX01-09 wording
    expect(html.match(/>Load it into the box<\/button>/g)).toHaveLength(1);   // only the proposed AI one
    expect(html).toContain("conflicted");
    expect(html).not.toMatch(/\b(C|DEC|AC|REQ)-\d/);
    as(U.stephen);
    const r = await res(discardRoute(req("POST", { requestId: rid() }), ctx({ proposalId: older.id })));
    expect(r.status).toBe(200); expect(await status(older.id)).toBe("discarded");
    as(U.demo);
    html = await page();
    expect(html).not.toContain(`dateTime="${older.created_at.toISOString()}"`);
    expect(html.match(/>Discard this proposal<\/button>/g)).toHaveLength(2);
    expect(await status(manual.body.proposal_id)).toBe("proposed"); expect(await status(fresh.id)).toBe("proposed");
  });
});
