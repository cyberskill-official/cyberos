// T-MOD01-03, the repair of the state audit of SDD-MOD-01 (finding L-2): the two views of the core's screens that also read SDD's
// projects, org_admin_view and resume_view, read them only while SDD is on (spec REQ-MOD-04; migration 0144). With SDD off, each
// one returns an empty list of projects and keeps the core's part.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { open, seed, U, type Db } from "../db";
import { rid, teamFixtures } from "../team-fixtures";

let db: Db; let project: string;
const f = teamFixtures(() => db);
const setSdd = (s: "on" | "off") => f.rpc("set_module_state", ["sdd", s, U.stephen, rid()]);
const ids = (v: { projects: Array<{ project_id: string }> }) => v.projects.map((p) => p.project_id);
beforeAll(async () => { db = await open(); await seed(db); ({ project } = await f.project(U.stephen)); }, 120_000);
afterAll(async () => { await setSdd("on"); });

describe.each(["org_admin_view", "resume_view"])("%s", (view) => {
  it("returns the stored project while SDD is on, and no project while SDD is off", async () => {
    await setSdd("on");
    expect(ids(await f.rpc(view, [U.stephen]))).toContain(project);
    await setSdd("off");
    const off = await f.rpc(view, [U.stephen]);
    expect(off.projects).toEqual([]);
    if (view === "org_admin_view") expect(off.users.length).toBeGreaterThan(0);   // the core's part stays
    await setSdd("on");
    expect(ids(await f.rpc(view, [U.stephen]))).toContain(project);
  });
});
