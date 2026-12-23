// REC-AUDIT-005 db-discovery-ai-4#0 (DEC-248 clause 5; architecture section 3 requestId): Create project made its request id when
// it sent, so a resubmit after a lost answer created a second project of the same name (create_project replays only a known id).
// The form now goes through the action hook with one id for its act (key "project-create"; intentIds.settle in outcomes.ts says
// when the id ends: not after a lost answer, and not after a later refusal of an intent in doubt; T-STATE02-08). The component runs no browser here: the source is checked, and the calls the form makes are replayed on the real route.
// (The project area's draft, discovery and package forms already send through the hook: ProjectActions.tsx, db-delivery-2#5.)
import { describe, it, expect, beforeAll, vi } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { boot, as, req, res, state, serverMock } from "../api/_harness";
import { U } from "../db";
vi.mock("@/db/server", () => serverMock());
import { POST as createRoute } from "@/app/api/v1/projects/route";
import { intentRequest } from "@/ui/outcomes";

const admin = readFileSync(join(__dirname, "..", "..", "src", "app", "admin", "AdminActions.tsx"), "utf8");
const form = admin.slice(admin.indexOf("export function CreateProjectForm"), admin.indexOf("export function ProjectRoles"));
const projects = ["projects", "[projectId]", "ProjectActions.tsx"];
beforeAll(boot);

describe("a resubmitted Create project replays, it does not create a second project (db-discovery-ai-4#0)", () => {
  it("the form sends through the hook's intent id, never a new id per submit", () => {
    expect(form).toMatch(/run\(\{ url: "\/api\/v1\/projects", key: "project-create", body: \{ name, approverId: approver \} \}/);
    expect(form).not.toMatch(/\brid\(\)/);
    const p = readFileSync(join(__dirname, "..", "..", "src", "app", ...projects), "utf8");
    expect(p).not.toMatch(/\brid\(\)|requestId/);   // its three forms send { url, body } through the same hook
  });
  it("the same intent keeps its id, so the retry replays the first project; a fresh id would have made a second", async () => {
    as(U.stephen);
    const name = `Lost answer ${randomUUID().slice(0, 8)}`; const body = { name, approverId: U.stephen };
    const key = JSON.stringify(["POST", "/api/v1/projects", body]);
    const i = intentRequest(null, key, randomUUID);
    const first = await res(createRoute(req("POST", { ...body, requestId: i.id })));          // created; the answer is lost
    expect(first.status).toBe(201);
    const retry = intentRequest(i, key, randomUUID); expect(retry.id).toBe(i.id);
    const again = await res(createRoute(req("POST", { ...body, requestId: retry.id })));
    expect(again.body).toEqual(first.body);
    const count = async () => Number((await state.db!.query<{ n: string }>(`select count(*) as n from projects where name = $1`, [name])).rows[0].n);
    expect(await count()).toBe(1);
    await res(createRoute(req("POST", { ...body, requestId: randomUUID() })));               // what a new id per submit did
    expect(await count()).toBe(2);
  });
});
