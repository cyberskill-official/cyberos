// T-DAY01-04 (plan §6 row DAY-03, the route's part; ADR-012 point 1): GET /api/v1/me/turn answers {count}, the length of the person's
// *your turn* group from resume_view through turnCount, never cached; 401 signed out; 0 for a person not yet admitted; it takes no
// request input, so it cannot name another person (its request is read only for its address, by the module guard, T-MOD01-03).
import { describe, it, expect, beforeAll, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { boot, as, req, state, serverMock } from "./_harness";
import { U } from "../db";
import { turnCount, type QueueView } from "@/ui/steps";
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
  it("the route reads nothing of the request but hands it to handle() (the module guard reads its address), so no parameter can name another person", () => {
    const src = readFileSync("src/app/api/v1/me/turn/route.ts", "utf8").replace(/^\/\/.*$/gm, "");
    expect(src.match(/\breq\b/g)).toEqual(["req", "req"]);   // the parameter and handle(req, …): no req.json(), req.url, searchParams or headers
  });
});
