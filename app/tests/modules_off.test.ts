// T-MOD01-03 deciding evidence, the jobs and the shared readers (spec §24 REQ-MOD-04, REQ-MOD-09, AC-MOD-03, AC-85; ADR-014 point 3;
// DEC-248 clauses 2 and 4): while SDD is off each of its jobs, called by the scheduler, logs `skipped: module sdd off`, answers 200
// (so the scheduler does not retry) and runs nothing of its own; a caller without the scheduler's secret is still 401 first; the
// core's jobs run whatever SDD's state. One reader decides what is offered (offeredIn) and one reads a module-off code
// (moduleOffIn); an encoded spelling of a declared path is that path (servedPath); the database's refusal reaches the route as the
// reason module_off with the module named (DomainError).
import { describe, it, expect, beforeAll, afterAll, afterEach, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { NextResponse } from "next/server";
import { boot, state, serverMock, res } from "./api/_harness";
import { U } from "./db";
import { MODULES, PART_OPERATIONS, moduleOf, moduleOffIn, moduleOffMessage, moduleOffStatement, offeredIn, servedPath } from "@/domain/modules";
import { DomainError, fromPostgres } from "@/domain/errors";
vi.mock("@/db/server", () => serverMock());
import { handle } from "@/app/api/_lib";
import { GET as inferenceJob } from "@/app/api/v1/cron/inference/route";
import { GET as noticesJob } from "@/app/api/v1/cron/notices/route";
import { GET as journalCheckJob } from "@/app/api/v1/ops/journal-check/route";

/** SDD's job routes, by the path the declaration names (the first test checks the two lists are the same). */
const JOB_ROUTES: Record<string, (r: Request) => Promise<Response>> = {
  "/api/v1/cron/inference": inferenceJob, "/api/v1/cron/notices": noticesJob, "/api/v1/ops/journal-check": journalCheckJob };

const APP = join(__dirname, "..");
const SDD = MODULES.find((m) => m.id === "sdd")!;
const CORE = MODULES.find((m) => m.id === "core")!;
const SECRET = "cron-secret-for-module-tests-0123456789";
const cron = (path: string, auth: string | null = `Bearer ${SECRET}`) => new Request(`https://cyberos.test${path}`, { method: "GET", headers: auth ? { authorization: auth } : {} });
const setSdd = async (s: "on" | "off") => state.db!.query(`select set_module_state('sdd', $1, $2, $3)`, [s, U.stephen, randomUUID()]);
const counts = async () => (await state.db!.query(`select (select count(*)::int from request_log) as l, (select count(*)::int from journal) as j, (select count(*)::int from sent_notices) as n`)).rows[0];
let saved: string | undefined;

beforeAll(async () => { await boot(); saved = process.env.CRON_SECRET; process.env.CRON_SECRET = SECRET; });
afterAll(() => { if (saved === undefined) delete process.env.CRON_SECRET; else process.env.CRON_SECRET = saved; });
afterEach(async () => { vi.restoreAllMocks(); await setSdd("on"); });

describe("SDD's jobs while SDD is off (REQ-MOD-04: a job logs `skipped: module <id> off` and returns success)", () => {
  it("SDD declares the inference sender, the notice job and the journal check", () => {
    expect([...SDD.jobs].sort()).toEqual(Object.keys(JOB_ROUTES).sort());
  });
  it.each(SDD.jobs)("%s: 200, the skip logged, nothing of the job run or stored", async (path) => {
    const GET = JOB_ROUTES[path];
    await setSdd("off");
    const before = await counts();
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
    const r = await res(GET(cron(path)));
    expect(r).toEqual({ status: 200, body: { skipped: "module sdd off", module: "sdd", state: "off" } });
    expect(log.mock.calls).toEqual([["skipped: module sdd off"]]);
    expect(await counts()).toEqual(before);
  });
  it.each(SDD.jobs)("%s: without the scheduler's secret still 401 first, the module's state not told", async (path) => {
    const GET = JOB_ROUTES[path];
    await setSdd("off");
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
    for (const auth of [null, "Bearer wrong-secret-0123456789"]) {
      const r = await res(GET(cron(path, auth)));
      expect(r.status).toBe(401); expect(JSON.stringify(r.body)).not.toMatch(/module|skipped/);
    }
    expect(log).not.toHaveBeenCalled();
  });
  it("every job's route runs inside handle(req, …), the guard first: no job reads its own state of the module", () => {
    for (const path of MODULES.flatMap((m) => m.jobs)) {
      const src = readFileSync(join(APP, `src/app${path}/route.ts`), "utf8");
      expect(src, path).toMatch(/export const GET = \(req: Request\) => handle\(req, async \(\) => \{/);
      expect(src, path).not.toMatch(/module_state|moduleStates/);
    }
  });
});

describe("the guard at the jobs, on its own (ADR-014 point 3, point 6)", () => {
  const ran = () => { const f = vi.fn(async () => NextResponse.json({ ran: true })); return f; };
  it("SDD on: SDD's jobs run their own code", async () => {
    for (const path of SDD.jobs) { const f = ran(); expect(await res(handle(cron(path), f))).toEqual({ status: 200, body: { ran: true } }); expect(f).toHaveBeenCalledOnce(); }
  });
  it("SDD off: the core's jobs run all the same, SDD's never", async () => {
    await setSdd("off");
    vi.spyOn(console, "log").mockImplementation(() => undefined);
    for (const path of CORE.jobs) { const f = ran(); expect((await res(handle(cron(path), f))).body, path).toEqual({ ran: true }); expect(f).toHaveBeenCalledOnce(); }
    for (const path of SDD.jobs) { const f = ran(); expect((await res(handle(cron(path), f))).body.skipped, path).toBe("module sdd off"); expect(f).not.toHaveBeenCalled(); }
  });
  it("a state that cannot be read: 500 and the job does not run (never a guess)", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const db = state.db!; const f = ran();
    await db.query(`alter function module_state(text) rename to module_state_hidden`);
    try { expect(await res(handle(cron(SDD.jobs[0]), f))).toEqual({ status: 500, body: { error: "INTERNAL" } }); }
    finally { await db.query(`alter function module_state_hidden(text) rename to module_state`); }
    expect(f).not.toHaveBeenCalled();
  });
});

describe("the shared readers (DEC-248 clauses 2 and 4)", () => {
  it("servedPath decodes each segment, so an encoded spelling of a declared path is that path; an encoded slash stays in its segment", () => {
    expect(servedPath("https://x.test/api/v1/%70rojects/a")).toBe("/api/v1/projects/a");
    expect(moduleOf(servedPath("https://x.test/api/v1/%70rojects"), ["operations"])?.id).toBe("sdd");
    expect(servedPath("https://x.test/api/v1/projects/a%2Fb")).toBe("/api/v1/projects/a%2Fb");
    expect(servedPath("https://x.test/api//v1/./projects/../projects")).toBe("/api/v1/projects");
    expect(servedPath("https://x.test/api/v1/%E0%A4%A")).toBe("/api/v1/%E0%A4%A");   // undecodable: kept as written
  });
  it("each screen part that sends a module's requests names a declared operation of that module, SDD's today", () => {
    for (const [part, op] of Object.entries(PART_OPERATIONS)) {
      expect(moduleOf(op, ["operations"])?.id, part).toBe("sdd");
      expect(offeredIn({ sdd: "off", evolve: "off" }, op), part).toBe(false);
    }
  });
  it("offeredIn: with no states read everything is offered; an off module's screens, tabs and operations are not; the core's always are", () => {
    for (const href of ["/projects/x", "/admin?tab=projects", "/devices", "/api/v1/me/notices", "/help/example?stage=spec"]) {
      expect(offeredIn(null, href), href).toBe(true);
      expect(offeredIn({ sdd: "on", evolve: "off" }, href), href).toBe(true);
      expect(offeredIn({ sdd: "off", evolve: "off" }, href), href).toBe(false);
    }
    for (const href of ["/", "/admin", "/admin?tab=people", "/admin?tab=modules", "/admin#admission", "/help", "/api/v1/health", "/nowhere"])
      expect(offeredIn({ sdd: "off", evolve: "off" }, href), href).toBe(true);
  });
  it("moduleOffIn reads `[module:<id>:off]` first in a message, for a switchable module only", () => {
    expect(moduleOffIn(moduleOffMessage(SDD))).toBe(SDD);
    expect(moduleOffIn("[module:core:off] x")).toBeNull();
    expect(moduleOffIn("[module:rehearsal:off] x")).toBeNull();
    expect(moduleOffIn("refused: [module:sdd:off]")).toBeNull();
    expect(moduleOffIn("[module:not_owner] Only the organization owner switches a module on or off.")).toBeNull();
    expect(moduleOffIn(undefined)).toBeNull();
  });
  it("the statement names the module, that it is off, and that the organization owner switches it on; the message leads with the code", () => {
    expect(moduleOffStatement(SDD)).toBe("SDD (Spec-Driven Delivery) is off on this installation. The organization owner switches it on, on the Organization screen's Modules tab.");
    expect(moduleOffMessage(SDD)).toBe(`[module:sdd:off] ${moduleOffStatement(SDD)}`);
  });
  it("the route's and the database's refusals both carry the reason module_off and the module", () => {
    for (const e of [new DomainError("UNPROCESSABLE", moduleOffMessage(SDD)),
      fromPostgres({ message: "ERR_UNPROCESSABLE: [module:sdd:off] this module is off on this installation; the organization owner switches it on" })])
      expect(e).toMatchObject({ code: "UNPROCESSABLE", status: 422, reason: "module_off", module: "sdd" });
    expect(new DomainError("FORBIDDEN", "[module:not_owner] Only the organization owner switches a module on or off.")).toMatchObject({ reason: "not_owner" });
    expect(new DomainError("FORBIDDEN", "[module:not_owner] x").module).toBeUndefined();
  });
  it("one module-off sentence: the database's refusal reaches the person worded as the route's guard words it (review round 1, L3)", () => {
    // the trigger's text as migration 0144 raises it, read from the migration itself
    const raised = /raise exception '(ERR_UNPROCESSABLE: \[module:%:off\][^']*(?:''[^']*)*)'/.exec(readFileSync(join(__dirname, "../supabase/migrations/0144_module_record_guards.sql"), "utf8"))![1]
      .replace("%", "sdd").replace(/''/g, "'");
    const e = fromPostgres({ message: `${raised}\nCONTEXT: PL/pgSQL function module_record_guard() line 12 at RAISE` });
    expect(e).toMatchObject({ code: "UNPROCESSABLE", reason: "module_off", module: "sdd", message: moduleOffMessage(SDD) });
    // any other refusal keeps its own text
    expect(fromPostgres({ message: "ERR_UNPROCESSABLE: body must be a JSON object" })).toMatchObject({ message: "body must be a JSON object" });
    expect(fromPostgres({ message: "ERR_UNPROCESSABLE: [module:core:off] x" })).toMatchObject({ message: "[module:core:off] x" });   // not a switchable module
  });
});
