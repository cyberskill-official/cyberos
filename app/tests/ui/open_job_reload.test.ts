// REC-AUDIT-005 db-discovery-ai-2#1 and db-discovery-ai-3#0 (spec section 13 "device asleep: explicit state with its reason";
// REQ-AI-09 cancellation): the job a discovery screen followed lived only in that screen's state. After a reload nothing about it
// was shown, polled or cancellable, and composing again answered "already waiting or running". The page now reads the
// conversation's request in flight and the screen shows its state, with Cancel for its requester only.
import { describe, it, expect, beforeAll, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import { createElement, type ReactElement } from "react";
import { boot, as, state, serverMock } from "../api/_harness";
import { U } from "../db";
vi.mock("@/db/server", () => serverMock());
vi.mock("next/navigation", async (orig) => ({ ...(await orig<object>()), useRouter: () => ({ refresh: () => undefined, push: () => undefined }) }));
import DiscoveryPage from "@/app/projects/[projectId]/discovery/[conversationId]/page";
import { ContextAndRequest } from "@/app/projects/[projectId]/discovery/[conversationId]/ContextAndRequest";

const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the jsonb result of a transition function
const q = async (fn: string, args: unknown[]) => (await state.db!.query<{ r: any }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args)).rows[0].r;
const rid = () => randomUUID();
let conversation: string; let job: string;
const page = async () => renderToStaticMarkup(await DiscoveryPage({ params: Promise.resolve({ projectId: state.project, conversationId: conversation }) }));
const CANCEL = /<button>Cancel request<\/button>/;

beforeAll(async () => {
  await boot();
  const draft = (await q("create_draft", [state.project, "Followed", U.demo, rid()])).draft_id;
  await q("save_draft", [state.project, draft, 0, JSON.stringify({ intent: "v1" }), U.demo, rid()]);
  const profile = (await state.db!.query<{ id: string }>(`insert into profiles (name, runtime, route_class, model_id, enabled, tier) values ('lm', 'lmstudio', 'local', 'm', true, 'T1') returning id`)).rows[0].id;
  await state.db!.query(`insert into project_profiles (project_id, profile_id, selected_by) values ($1, $2, $3)`, [state.project, profile, U.stephen]);
  conversation = (await q("start_conversation", [state.project, draft, "followed", U.demo, rid()])).conversation_id;
  const r = await q("create_inference_request", [conversation, profile, "discovery.propose", "gen-draft-v1", U.demo, rid()]);
  expect(r.status).toBe("queued"); job = r.job_id;
});

describe("a request in flight is followed again after a reload", () => {
  it("its requester sees its state with the reason, and Cancel", async () => {
    as(U.demo);
    const html = await page();
    expect(html).toContain("<strong>AI assistance unavailable</strong> — no workstation is paired for the requester.");
    expect(html).toMatch(CANCEL);
  });
  it("another member sees its state, without Cancel (only the requester cancels)", async () => {
    as(U.stephen);
    const html = await page();
    expect(html).toContain("no workstation is paired for the requester");
    expect(html).not.toMatch(CANCEL);
  });
  it("a request no longer in flight is not followed", async () => {
    await q("cancel_inference_job", [job, U.demo, rid()]);
    as(U.demo);
    const html = await page();
    expect(html).not.toContain("no workstation is paired for the requester");
    expect(html).not.toMatch(CANCEL);
  });
  it("a failed read of the request in flight is stated, not shown as none; waiting wording names whose workstation", () => {
    expect(renderToStaticMarkup(createElement(ContextAndRequest, { conversationId: "c1", draftId: "d1", openJob: "unread" })))
      .toContain("Whether an AI request of this conversation is waiting or running could not be read.");
    const waiting = { job_id: "j1", status: "queued", state: "waiting", reason: null, failure: null, attempts: 1, availability: [] } as never;
    const theirs = renderToStaticMarkup(createElement(ContextAndRequest, { conversationId: "c1", draftId: "d1", openJob: { id: "j1", mine: false, view: waiting } }));
    expect(theirs).toContain("Waiting for the workstation of the member who sent it."); expect(theirs).not.toMatch(CANCEL);
    const mine = renderToStaticMarkup(createElement(ContextAndRequest, { conversationId: "c1", draftId: "d1", openJob: { id: "j1", mine: true, view: waiting } }));
    expect(mine).toContain("Waiting for your workstation."); expect(mine).toMatch(CANCEL);
  });
});
