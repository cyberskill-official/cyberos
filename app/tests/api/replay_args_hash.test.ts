// replay-args-hash through the routes (migration 0230, app/src/db/requestHash.ts): the route wrapper hashes what the client sent and
// each database call of the request carries it. A changed resend with the same request id is refused (409, core:invariant) and
// changes nothing; the same resend gets the first answer; a header that the client sends to our route never reaches the database.
import { describe, it, expect, beforeAll, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { boot, as, ctx, res, state, serverMock } from "./_harness";
import { U } from "../db";
import { REQUEST_SHA256_HEADER } from "@/db/requestHash";
import { requestSha256 } from "@/db/requestHashInputs";
vi.mock("@/db/server", () => serverMock());
import { POST as packagesRoute } from "@/app/api/v1/projects/[projectId]/packages/route";

const url = () => `http://test.local/api/v1/projects/${state.project}/packages`;
const post = (body: Record<string, unknown>, headers: Record<string, string> = {}) =>
  new Request(url(), { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });
const create = (body: Record<string, unknown>, headers: Record<string, string> = {}) =>
  res(packagesRoute(post(body, headers), ctx({ projectId: state.project })));
const logged = async (id: string) =>
  (await state.db!.query<{ args_sha256: string | null }>(`select args_sha256 from request_log where request_id = $1`, [id])).rows[0]?.args_sha256;
const titles = async (like: string) =>
  (await state.db!.query<{ title: string }>(`select title from packages where project_id = $1 and title like $2 order by 1`, [state.project, like])).rows.map((r) => r.title);

beforeAll(async () => { await boot(); as(U.stephen); });

describe("a request id used again through a route", () => {
  it("the same body gets the first answer; a changed body 409 and nothing changes; the row holds the request's hash", async () => {
    const r = randomUUID();
    const first = await create({ title: "Route A", requestId: r });
    expect(first.status).toBe(201);
    expect(await create({ requestId: r, title: "Route A" })).toEqual(first);   // another key order: the same inputs
    const changed = await create({ title: "Route B", requestId: r });
    expect(changed.status).toBe(409);
    expect(changed.body.message).toMatch(/request id already used for another request/);
    expect(await titles("Route %")).toEqual(["Route A"]);
    const enc = new TextEncoder().encode(JSON.stringify({ title: "Route A", requestId: r }));
    expect(await logged(r)).toBe(requestSha256("POST", url(), enc));
  });

  it("a hash header that the client sends to the route is replaced by the route's own", async () => {
    const r = randomUUID();
    const forged = "f".repeat(64);
    expect((await create({ title: "Route forged", requestId: r }, { [REQUEST_SHA256_HEADER]: forged })).status).toBe(201);
    const enc = new TextEncoder().encode(JSON.stringify({ title: "Route forged", requestId: r }));
    expect(await logged(r)).toBe(requestSha256("POST", url(), enc));
  });
});
