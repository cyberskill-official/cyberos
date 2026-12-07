// T-STATE01-04 deciding evidence: AC-58 through the route (REQ-J02-07; migration 0106). POST /api/v1/proposals/:id/discard lets a
// current member discard a proposed or conflicted proposal (200, who and when stored, no draft changed); an applied or already
// discarded one is refused 422 with its state named, a non-member 404, a request without requestId 422.
import { describe, it, expect, beforeAll, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { boot, as, req, ctx, res, state, serverMock } from "./_harness";
import { U } from "../db";
vi.mock("@/db/server", () => serverMock());
import { POST as discardRoute } from "@/app/api/v1/proposals/[proposalId]/discard/route";
import { POST as applyRoute } from "@/app/api/v1/proposals/[proposalId]/apply/route";
import { POST as proposeRoute } from "@/app/api/v1/conversations/[conversationId]/proposals/route";

const rid = () => randomUUID();
const q = async (fn: string, args: unknown[]) =>
  (await state.db!.query<{ r: Record<string, string> }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args)).rows[0].r;
let draft: string; let conv: string;
const propose = async (base: number) =>
  (await res(proposeRoute(req("POST", { baseVersion: base, content: { intent: `on v${base}` }, source: "manual", requestId: rid() }), ctx({ conversationId: conv })))).body.proposal_id as string;
const discard = (id: string, body: Record<string, unknown> = { requestId: rid() }) => res(discardRoute(req("POST", body), ctx({ proposalId: id })));
const apply = (id: string) => res(applyRoute(req("POST", { requestId: rid() }), ctx({ proposalId: id })));
const row = async (id: string) => (await state.db!.query<{ status: string; content: unknown; discarded_by: string | null; discarded_at: Date | null }>(
  `select status, content, discarded_by, discarded_at from proposals where id = $1`, [id])).rows[0];
const versions = async () => (await state.db!.query<{ n: number }>(`select count(*)::int as n from draft_versions where draft_id = $1`, [draft])).rows[0].n;

beforeAll(async () => {
  await boot();
  draft = (await q("create_draft", [state.project, "Discard", U.demo, rid()])).draft_id;
  await q("save_draft", [state.project, draft, 0, JSON.stringify({ intent: "v1" }), U.demo, rid()]);
  conv = (await q("start_conversation", [state.project, draft, "discard", U.demo, rid()])).conversation_id;
});

describe("POST /api/v1/proposals/:id/discard (AC-58)", () => {
  it("a member discards a proposed and a conflicted proposal: 200, actor and time stored, content kept, no draft version added", async () => {
    as(U.demo);
    const proposed = await propose(1); const conflicted = await propose(0);
    expect((await apply(conflicted)).status).toBe(409);
    const n = await versions();
    as(U.stephen);
    for (const id of [proposed, conflicted]) {
      const r = await discard(id);
      expect(r).toEqual({ status: 200, body: { status: "discarded", proposal_id: id } });
      const x = await row(id);
      expect(x).toMatchObject({ status: "discarded", discarded_by: U.stephen, content: { intent: id === proposed ? "on v1" : "on v0" } });
      expect(x.discarded_at).not.toBeNull();
    }
    expect(await versions()).toBe(n);
  });
  it("an applied or already discarded proposal is refused 422 naming its state; a non-member gets 404; a missing requestId 422", async () => {
    as(U.demo);
    const applied = await propose(1); expect((await apply(applied)).status).toBe(200);
    const a = await discard(applied); expect(a.status).toBe(422); expect(JSON.stringify(a.body)).toMatch(/proposal already applied/);
    expect(a.body).toMatchObject({ error: "UNPROCESSABLE", reason: "sdd:proposal_decided" });   // the state as a code (audit DB1-8)
    const once = await propose(2); expect((await discard(once)).status).toBe(200);
    const b = await discard(once); expect(b.status).toBe(422); expect(JSON.stringify(b.body)).toMatch(/proposal already discarded/);
    const open = await propose(2);
    as(U.outsider); expect((await discard(open)).status).toBe(404);
    as(U.demo); expect((await discard(open, {})).status).toBe(422);
    expect(await row(open)).toMatchObject({ status: "proposed", discarded_by: null, discarded_at: null });
  });
});
