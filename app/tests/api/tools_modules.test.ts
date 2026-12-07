// T-CH01-03 deciding evidence, the module part (plan §6 row CH-03; spec §27 REQ-CH-05, AC-CH-03; ADR-014 point 3): a module that is
// off shows no tools; switching it on adds them at the next listing; the core's tools stay whatever a module's state. The
// entitlement's part of AC-CH-03 is T-ENT01-01's.
import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { boot, as, res, state, serverMock } from "./_harness";
import { U } from "../db";
import { MODULES } from "@/domain/modules";
vi.mock("@/db/server", () => serverMock());
import { GET as listTools } from "@/app/api/v1/tools/route";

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
