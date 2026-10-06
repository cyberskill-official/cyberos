// DEC-094 (proposals) and the choice of PRG-486 (questions, assumptions): the members' discovery routes refuse source "ai" with
// 422 and store nothing; an absent or "manual" source is stored as manual. Source "ai" is written only by connector_result (0033).
import { describe, it, expect, beforeAll, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { boot, as, req, ctx, res, state, serverMock } from "./_harness";
import { U } from "../db";
vi.mock("@/db/server", () => serverMock());
import { POST as draftsPost } from "@/app/api/v1/projects/[projectId]/drafts/route";
import { POST as conversationsPost } from "@/app/api/v1/projects/[projectId]/conversations/route";
import { POST as proposalsPost } from "@/app/api/v1/conversations/[conversationId]/proposals/route";
import { POST as questionsPost } from "@/app/api/v1/conversations/[conversationId]/questions/route";
import { POST as assumptionsPost } from "@/app/api/v1/conversations/[conversationId]/assumptions/route";

const rid = () => randomUUID();
let conv: string;
beforeAll(async () => {
  await boot(); as(U.stephen);
  const d = (await res(draftsPost(req("POST", { title: "Source", requestId: rid() }), ctx({ projectId: state.project })))).body.draft_id;
  conv = (await res(conversationsPost(req("POST", { draftId: d, intent: "i", requestId: rid() }), ctx({ projectId: state.project })))).body.conversation_id;
});
const sources = async (table: string) =>
  (await state.db!.query<{ source: string }>(`select source from ${table} where conversation_id = $1 order by created_at, id`, [conv])).rows.map((r) => r.source);

describe("members post discovery records as manual only", () => {
  it.each([
    ["proposals", proposalsPost, (source?: string) => ({ baseVersion: 0, content: { intent: "x" }, source, requestId: rid() })],
    ["questions", questionsPost, (source?: string) => ({ text: "Who uses it?", source, requestId: rid() })],
    ["assumptions", assumptionsPost, (source?: string) => ({ text: "English only", source, requestId: rid() })],
  ] as const)("POST %s: 422 for source ai, nothing stored; 201 manual for manual or absent", async (table, post, body) => {
    const call = (source?: string) => res(post(req("POST", body(source)), ctx({ conversationId: conv })));
    const ai = await call("ai");
    expect(ai.status).toBe(422); expect(JSON.stringify(ai.body)).toMatch(/source must be manual/);
    expect(await sources(table)).toEqual([]);
    expect((await call("manual")).status).toBe(201); expect((await call(undefined)).status).toBe(201);
    expect(await sources(table)).toEqual(["manual", "manual"]);
  });
  it("the refusal comes after replay (0035): a retry of a request already stored with source ai returns its stored response", async () => {
    // agent review on PR #262, finding 2: a request logged before 0035 (here inserted directly) is replayed, not refused
    const R = rid(); const stored = { status: "proposed", proposal_id: randomUUID() };
    await state.db!.query(`insert into request_log (request_id, operation, actor_id, response) values ($1, 'propose', $2, $3)`, [R, U.stephen, JSON.stringify(stored)]);
    const r = await res(proposalsPost(req("POST", { baseVersion: 0, content: { intent: "x" }, source: "ai", requestId: R }), ctx({ conversationId: conv })));
    expect(r.status).toBe(201); expect(r.body).toEqual(stored);
  });
});
