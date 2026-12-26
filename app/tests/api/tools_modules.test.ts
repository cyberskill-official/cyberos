// T-CH01-03 deciding evidence, the module part (plan §6 row CH-03; spec §27 REQ-CH-05, AC-CH-03; ADR-014 point 3): a module that is
// off shows no tools; switching it on adds them at the next listing; the core's tools stay whatever a module's state. The
// entitlement's part of AC-CH-03 (T-ENT01-01): a module that is not entitled lists no tool, whatever its switch.
import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { boot, as, res, state, serverMock } from "./_harness";
import { entitleModules, U, withRollback } from "../db";
import { MODULES } from "@/domain/modules";
vi.mock("@/db/server", () => serverMock());
import { GET as listTools } from "@/app/api/v1/tools/route";
import { GET as listProjects } from "@/app/api/v1/projects/route";
import { GET as inferenceJob } from "@/app/api/v1/cron/inference/route";
import { POST as exportRoute } from "@/app/api/v1/exports/route";
import { entitlementMessage } from "@/domain/entitlement";

const setSdd = (s: "on" | "off") => state.db!.query(`select set_module_state('sdd', $1, $2, $3)`, [s, U.stephen, randomUUID()]);
const modulesListed = async () => {
  const r = await res(listTools(new Request("http://test.local/api/v1/tools")));
  expect(r.status).toBe(200);
  return new Set((r.body.tools as { module: string }[]).map((t) => t.module));
};
const toolsOf = (id: string) => MODULES.find((m) => m.id === id)!.tools ?? [];

beforeAll(async () => { await boot(); as(U.stephen); });
afterAll(async () => { await setSdd("on"); });

describe("tools follow the module switch (REQ-CH-05; AC-CH-03)", () => {
  it("SDD on: its tools are listed with the core's", async () => {
    expect(toolsOf("sdd").length).toBeGreaterThan(0);
    await setSdd("on");
    expect(await modulesListed()).toEqual(new Set(["core", "sdd"]));
  });
  it("SDD off: none of its tools is listed, the core's still are; on again: they are back at the next listing", async () => {
    await setSdd("off");
    expect(await modulesListed()).toEqual(new Set(["core"]));
    await setSdd("on");
    expect(await modulesListed()).toEqual(new Set(["core", "sdd"]));
  });
  it("a module that declares no tool lists none, whatever its state (EVOLVE)", async () => {
    expect(toolsOf("evolve")).toEqual([]);
    await state.db!.query(`select set_module_state('evolve', 'on', $1, $2)`, [U.stephen, randomUUID()]);
    try { expect((await modulesListed()).has("evolve")).toBe(false); }
    finally { await state.db!.query(`select set_module_state('evolve', 'off', $1, $2)`, [U.stephen, randomUUID()]); }
  });
});

describe("tools follow the entitlement (REQ-ENT-04; AC-CH-03; T-ENT01-01)", () => {
  it("SDD switched on but not named by the held file: none of its tools is listed, the core's still are; all rolled back after", async () => {
    await setSdd("on");
    await withRollback(state.db!, async () => {
      await entitleModules(state.db!, ["evolve"]);   // a newer file that does not name SDD
      expect(await modulesListed()).toEqual(new Set(["core"]));
    });
    expect(await modulesListed()).toEqual(new Set(["core", "sdd"]));
  });
});

describe("the route guard for a module that is not entitled (REQ-ENT-04, REQ-ENT-05; ADR-018 points 5 and 5a; T-ENT01-01)", () => {
  const SDD = MODULES.find((m) => m.id === "sdd")!;
  const SECRET = ["entitlement", "job", "bearer", "value"].join("-");   // built at runtime: no key-like literal in the source
  const refusal = { error: "UNPROCESSABLE", message: entitlementMessage(SDD, "not_named"), reason: "entitlement:entitlement_missing", module: "sdd", state: "off", entitlement: "not_named" };
  const exportBody = (project: string) => new Request("http://test.local/api/v1/exports", { method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ kind: "project-archive", scope: { projectId: project }, requestId: randomUUID() }) });
  it("each declared export is a route file of the module with that method (REQ-MOD-04's list)", () => {
    expect(SDD.exports?.length).toBe(5);   // two more for the pages and the attached files of the archive (T-ENT01-07)
    for (const e of SDD.exports ?? []) {
      const [method, pattern] = e.split(" ");
      const src = readFileSync(join(__dirname, "../../src/app", pattern, "route.ts"), "utf8");
      expect(src, e).toMatch(new RegExp(`export const ${method}\\b`));
      expect(MODULES.filter((m) => m.exports?.includes(e)).map((m) => m.id), e).toEqual(["sdd"]);
    }
  });
  it("an SDD route answers 422 with the entitlement's code, the module and the reason, never module_off", async () => {
    await setSdd("on");
    await withRollback(state.db!, async () => {
      await entitleModules(state.db!, ["evolve"]);
      as(U.stephen);
      expect(await res(listProjects(new Request("http://test.local/api/v1/projects")))).toMatchObject({ status: 422, body: refusal });
    });
  });
  it("a job of the module answers 200 skipped, naming the entitlement, and runs nothing", async () => {
    process.env.CRON_SECRET = SECRET;
    try {
      await withRollback(state.db!, async () => {
        await entitleModules(state.db!, ["evolve"]);
        const r = await res(inferenceJob(new Request("http://test.local/api/v1/cron/inference", { headers: { authorization: `Bearer ${SECRET}` } })));
        expect(r).toMatchObject({ status: 200, body: { skipped: "module sdd not entitled", module: "sdd", state: "off", entitlement: "not_named" } });
      });
    } finally { delete process.env.CRON_SECRET; }
  });
  it("S's export passes the guard and is stored; a member who is not S is refused with the entitlement's code", async () => {
    const project = (await state.db!.query<{ id: string }>(`select id from projects order by created_at limit 1`)).rows[0].id;
    await withRollback(state.db!, async () => {
      await entitleModules(state.db!, ["evolve"]);
      as(U.stephen);
      const ok = await res(exportRoute(exportBody(project)));
      expect(ok.status).toBe(201);
      as(U.demo);
      expect(await res(exportRoute(exportBody(project)))).toMatchObject({ status: 422, body: { reason: "entitlement:entitlement_missing", entitlement: "not_named" } });
      as(U.stephen);
    });
  });
});
