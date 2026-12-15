// T-RUN01-03 (tasks v0.45, revision v0.31 R7; spec REQ-RUN-07, AC-RUN-01): GET /api/v1/packages/:packageId answers {id, project_id,
// title} from package_view to a current member of the package's project, also to an agent account signed in by its credential. A
// caller who is not a current member gets the 404 of package_view, with the same body as for no such package (DEC-160). The SDD
// module's operations cover the path (modules.ts "/api/v1/packages/*").
import { describe, it, expect, beforeAll, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { boot, as, ctx, res, state, serverMock } from "./_harness";
import { U } from "../db";
import { credentialDigest, newCredential } from "@/domain/identities";
import { entriesOf } from "@/domain/modules";
vi.mock("@/db/server", () => serverMock());
import { GET as packageGet } from "@/app/api/v1/packages/[packageId]/route";

const rid = () => randomUUID();
const later = (days = 30) => new Date(Date.now() + days * 864e5).toISOString();
let pkg: string;
const read = (id: string, headers: Record<string, string> = {}) =>
  res(packageGet(new Request(`http://test.local/api/v1/packages/${id}`, { headers }), ctx({ packageId: id })));

beforeAll(async () => {
  await boot();
  const r = await state.db!.query<{ r: { package_id: string } }>(`select create_package($1, 'Runner package', $2, $3) as r`, [state.project, U.stephen, rid()]);
  pkg = r.rows[0].r.package_id;
});

describe("GET /api/v1/packages/:packageId (R7)", () => {
  it("a current member reads the package's id, project and title, and nothing more", async () => {
    as(U.demo);
    const ok = await read(pkg);
    expect(ok.status).toBe(200);
    expect(ok.body).toEqual({ id: pkg, project_id: state.project, title: "Runner package" });
  });

  it("an agent account that is a current member reads it by its credential; one that is not gets 404", async () => {
    const credential = newCredential();
    const reg = await state.db!.query<{ r: { identity_id: string } }>(`select register_service_identity($1, $2, false, 'agent', $3, $4, $2, $5, 'session') as r`,
      [`Package agent ${rid().slice(0, 8)}`, U.stephen, later(), credentialDigest(credential), rid()]);
    const agent = reg.rows[0].r.identity_id;
    as(null);
    try {
      const outside = await read(pkg, { authorization: `Bearer ${credential}` });
      expect(outside.status).toBe(404);
      await state.db!.query(`insert into memberships (project_id, user_id, created_by) values ($1, $2, $3)`, [state.project, agent, U.stephen]);
      const inside = await read(pkg, { authorization: `Bearer ${credential}` });
      expect([inside.status, inside.body.project_id]).toEqual([200, state.project]);
    } finally { as(U.stephen); }
  });

  it("the route's 404 for a caller who is not a current member is the same as for no such package; 422 for an id that is not a UUID; 401 with no sign-in", async () => {
    as(U.outsider);
    const foreign = await read(pkg);
    const missing = await read(rid());
    expect(foreign.status).toBe(404);
    expect(missing).toEqual(foreign);
    as(U.demo);
    expect((await read("not-a-uuid")).status).toBe(422);
    as(null);
    expect((await read(pkg)).status).toBe(401);
    as(U.stephen);
  });

  it("the SDD module's operations cover the route", () => {
    expect(entriesOf(`/api/v1/packages/${pkg}`, ["operations"]).map((m) => m.id)).toEqual(["sdd"]);
  });
});
