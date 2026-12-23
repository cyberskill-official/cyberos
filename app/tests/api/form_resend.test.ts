// T-STATE02-08 through the routes (spec REQ-UI-03 (7), AC-93; migration 0230): after a lost answer, a form sends its changed
// request again with the same id. The server refuses it when it recorded the first one, also when the changed request names
// another target, and the screen gives the reload words (idUsedAgain). When the server recorded nothing, the changed request is
// recorded once.
import { describe, it, expect, beforeAll, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { boot, as, ctx, res, state, serverMock } from "./_harness";
import { U } from "../db";
import { ID_USED_AGAIN, idUsedAgain, refusalSentence } from "@/ui/refusal";
vi.mock("@/db/server", () => serverMock());
import { POST as packagesRoute } from "@/app/api/v1/projects/[projectId]/packages/route";
import { POST as membersRoute } from "@/app/api/v1/projects/[projectId]/members/route";

const req = (path: string, body: Record<string, unknown>) =>
  new Request(`http://test.local${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
const createPackage = (body: Record<string, unknown>) =>
  res(packagesRoute(req(`/api/v1/projects/${state.project}/packages`, body), ctx({ projectId: state.project })));
const addMember = (body: Record<string, unknown>) =>
  res(membersRoute(req(`/api/v1/projects/${state.project}/members`, body), ctx({ projectId: state.project })));
/** The answer as the screen reads it (api(): status and data). */
const asScreen = (x: { status: number; body: unknown }) => ({ ok: x.status < 300, status: x.status, data: x.body });
const titles = async (like: string) =>
  (await state.db!.query<{ title: string }>(`select title from packages where project_id = $1 and title like $2 order by 1`, [state.project, like])).rows.map((r) => r.title);
const member = async (u: string) =>
  (await state.db!.query<{ n: number }>(`select count(*)::int as n from memberships where project_id = $1 and user_id = $2 and effective_to is null`, [state.project, u])).rows[0].n;

beforeAll(async () => { await boot(); as(U.stephen); });

describe("a changed resend with the same id (T-STATE02-08)", () => {
  it("is refused when the server recorded the first request, and the screen gives the reload words; nothing is recorded twice", async () => {
    const r = randomUUID();
    expect((await createPackage({ title: "Form A", requestId: r })).status).toBe(201);
    const changed = await createPackage({ title: "Form A edited", requestId: r });
    expect(changed.status).toBe(409);
    expect(changed.body).toMatchObject({ error: "CONFLICT", reason: "core:invariant", conflict: "request_id_reused" });
    expect(idUsedAgain(asScreen(changed))).toBe(true);
    expect(refusalSentence(asScreen(changed))).toBe(ID_USED_AGAIN);
    expect(await titles("Form A%")).toEqual(["Form A"]);
  });

  it("is refused in the same way when it names another target", async () => {
    const r = randomUUID();
    const before = [await member(U.outsider), await member(U.pending)];
    const first = await addMember({ userId: U.outsider, requestId: r });
    expect(first.status).toBeLessThan(300);
    const other = await addMember({ userId: U.pending, requestId: r });
    expect(other.status).toBe(409);
    expect(other.body).toMatchObject({ conflict: "request_id_reused" });
    expect(idUsedAgain(asScreen(other))).toBe(true);
    expect([await member(U.outsider), await member(U.pending)]).toEqual([1, before[1]]);   // only the first target changed
  });

  it("is recorded once when the server recorded nothing under the id", async () => {
    const r = randomUUID();   // the first request never reached the server: only the changed one arrives
    expect((await createPackage({ title: "Form B edited", requestId: r })).status).toBe(201);
    expect(await createPackage({ title: "Form B edited", requestId: r })).toMatchObject({ status: 201 });   // its retry: the first answer
    expect(await titles("Form B%")).toEqual(["Form B edited"]);
  });

  it("another refusal has no conflict field and is not read as the id conflict", async () => {
    const other = await addMember({ userId: randomUUID(), requestId: randomUUID() });   // no such user
    expect(other.status).toBeGreaterThanOrEqual(400);
    expect(other.body?.conflict).toBeUndefined();
    expect(idUsedAgain(asScreen(other))).toBe(false);
  });
});
