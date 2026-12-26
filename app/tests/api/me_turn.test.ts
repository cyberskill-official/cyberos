// T-DAY01-04 (plan §6 row DAY-03, the route's part; ADR-012 point 1): GET /api/v1/me/turn answers {count}, the length of the person's
// *your turn* group from resume_view through turnCount, never cached; 401 signed out; 0 for a person not yet admitted; the count of an agent account that is current; it takes no
// request input, so it cannot name another person (its request is read only for its address, by the module guard, T-MOD01-03).
import { describe, it, expect, beforeAll, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { boot, as, req, state, serverMock } from "./_harness";
import { U } from "../db";
import { turnCount, type QueueView } from "@/ui/steps";
import { credentialDigest, newCredential } from "@/domain/identities";
vi.mock("@/db/server", () => serverMock());
import { GET } from "@/app/api/v1/me/turn/route";

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the jsonb result of a transition function
const q = async (fn: string, args: unknown[]) => (await state.db!.query<{ r: any }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args)).rows[0].r;
const turn = () => req("GET", undefined, "http://test.local/api/v1/me/turn");
beforeAll(async () => { await boot(); });

describe("GET /api/v1/me/turn", () => {
  it("401 signed out", async () => {
    as(null); expect((await GET(turn())).status).toBe(401);
  });
  it("the count equals the your-turn group of the person's resume view and grows when an item enters it; no-store", async () => {
    as(U.stephen);
    const r1 = await GET(turn()); expect(r1.status).toBe(200); expect(r1.headers.get("cache-control")).toBe("no-store");
    const before = (await r1.json()).count as number;
    expect(before).toBe(turnCount(await q("resume_view", [U.stephen]) as QueueView));
    // a ready revision waits for the approver's decision
    const pkg = (await q("create_package", [state.project, "Turn", U.stephen, randomUUID()])).package_id;
    const content = JSON.stringify({ spec_set: { title: "t", text: "t" }, policy_version: "CONST-SDD-001 v0.3", adr_refs: [], plan: { text: "p" },
      tasks: [{ id: "T-1" }], criteria: [{ id: "AC-1", text: "c", check: "x" }] });
    const r = await q("create_revision", [pkg, null, content, U.demo, randomUUID()]);
    await q("declare_contribution", [r.revision_id, U.demo, "authored", null, U.demo, randomUUID()]);
    await q("mark_ready", [r.revision_id, r.content_sha256, U.demo, randomUUID()]);
    expect((await (await GET(turn())).json()).count).toBe(before + 1);
  });
  it("0 for a person not yet admitted", async () => {
    as(U.pending); const r = await GET(turn()); expect(r.status).toBe(200); expect((await r.json()).count).toBe(0);
  });
  it("an agent account that is current gets the count of its own items, as a person does (REQ-CH-03; audit CH-4)", async () => {
    const credential = newCredential();
    const agent = (await q("register_service_identity", ["Turn agent", U.stephen, false, "agent", new Date(Date.now() + 864e5).toISOString(), credentialDigest(credential), U.stephen, randomUUID(), "session"])).identity_id as string;
    const mine = async () => {
      as(null);
      const r = await GET(new Request("http://test.local/api/v1/me/turn", { headers: { authorization: `Bearer ${credential}` } }));
      return [r.status, (await r.json()).count];
    };
    expect(await mine()).toEqual([200, 0]);   // a member of no project
    await state.db!.query(`insert into memberships (project_id, user_id, created_by) values ($1, $2, $3)`, [state.project, agent, U.stephen]);
    const draft = (await q("create_draft", [state.project, "Of the agent", agent, randomUUID()])).draft_id;
    const conv = (await state.db!.query<{ id: string }>(`insert into conversations (project_id, draft_id, created_by) values ($1, $2, $3) returning id`, [state.project, draft, agent])).rows[0].id;
    await state.db!.query(`insert into questions (conversation_id, project_id, seq, text, created_by) values ($1, $2, 1, 'Which users?', $3)`, [conv, state.project, agent]);
    const count = turnCount(await q("resume_view", [agent]) as QueueView);
    expect(count).toBeGreaterThan(0);
    expect(await mine()).toEqual([200, count]);
  });
  it("a right of the caller that is not read is a 500, never 0", async () => {
    as(U.pending);
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    for (const fn of ["is_admitted", "agent_account_current"]) {
      await state.db!.exec(`alter function ${fn}(uuid) rename to ${fn}_away`);
      try { expect((await GET(turn())).status, fn).toBe(500); } finally { await state.db!.exec(`alter function ${fn}_away(uuid) rename to ${fn}`); }
    }
    spy.mockRestore();
  });
  it("the route reads nothing of the request but hands it to handle() (the module guard reads its address), so no parameter can name another person", () => {
    const src = readFileSync("src/app/api/v1/me/turn/route.ts", "utf8").replace(/^\/\/.*$/gm, "");
    expect(src.match(/\breq\b/g)).toEqual(["req", "req"]);   // the parameter and handle(req, …): no req.json(), req.url, searchParams or headers
  });
});
