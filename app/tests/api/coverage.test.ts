// T-SOURCE01-01 route conformance (AC-31): /projects/:id/coverage — the route existed only as an untracked file until
// 2026-10-04 because an unanchored `coverage/` ignore rule hid it (REC-AUDIT-002 F-04, PRG-046 correction).
import { describe, it, expect, beforeAll, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { boot, as, req, ctx, res, state, serverMock } from "./_harness";
import { U } from "../db";
vi.mock("@/db/server", () => serverMock());
import { GET, POST } from "@/app/api/v1/projects/[projectId]/coverage/route";

beforeAll(async () => { await boot(); });

describe("AC-31 coverage routes", () => {
  it("201 records a unit and GET lists it · 422 bad classification or missing rationale · 403 non-member · 401 signed out", async () => {
    const post = (b: Record<string, unknown> = {}) => res(POST(req("POST", { unit: "app/src/domain/source.ts", classification: "transitional", rationale: "hand-written until the slice proof", requestId: randomUUID(), ...b }), ctx({ projectId: state.project })));
    as(U.stephen);
    const ok = await post(); expect(ok.status).toBe(201); expect(ok.body.status).toBe("recorded");
    const list = await res(GET(req("GET"), ctx({ projectId: state.project })));
    expect(list.status).toBe(200); expect(list.body.map((u: any) => u.unit)).toContain("app/src/domain/source.ts");
    expect((await post({ classification: "whatever" })).status).toBe(422);
    expect((await post({ rationale: "" })).status).toBe(422);
    as(U.outsider); expect((await post()).status).toBe(403); expect((await res(GET(req("GET"), ctx({ projectId: state.project })))).status).toBe(403);
    as(null); expect((await post()).status).toBe(401);
  });
});
