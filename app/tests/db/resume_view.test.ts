// T-TEAM01-04 deciding evidence, the queues of AC-47 and AC-61 by case (REQ-J01-05, REQ-J05-08, REQ-TEAM-04; migration 0125): the
// deliveries awaiting assessment and the runs awaiting a proof are listed to whoever records them in the package's case — the approver
// of a one-person package (a run they created included), the evidence reviewer of a two-person package (also for what they submitted
// and ran) and never the approver there — until the assessment is recorded or the proof that counts exists. The full-separation
// queues are tests/complete_queues.test.ts's, unchanged.
import { describe, it, expect, beforeAll } from "vitest";
import { open, seed, type Db } from "../db";
import { teamFixtures } from "../team-fixtures";

let db: Db;
const t = teamFixtures(() => db);
beforeAll(async () => { db = await open(); await seed(db); });
type W = { kind: string; href: string };
const items = async (actor: string, project: string, kind: string) =>
  ((await t.rpc("resume_view", [actor])).projects.find((p: { project_id: string }) => p.project_id === project)?.waiting as W[] ?? []).filter((w) => w.kind === kind);

describe("My work's assessment and proof items by case (AC-47, AC-61, REQ-TEAM-04)", () => {
  it("one person: the approver sees the delivery to assess and the run they created to prove, until each is recorded", async () => {
    const A = await t.person();
    const { project, pkg } = await t.project(A);
    const rev = await t.revision(pkg, A);
    await t.independentReview(project, rev, A);
    await t.approve(rev, A);
    const k = await t.generated(project, rev, A);
    const run = await t.run(k, rev, A);
    const sub = await t.submit(pkg, rev, A, { runs: [run] });
    const href = `/projects/${project}/packages/${pkg}/deliveries/${sub.delivery}`;
    expect(await items(A, project, "assess")).toEqual([expect.objectContaining({ href })]);
    expect(await items(A, project, "proof")).toEqual([expect.objectContaining({ href })]);
    await t.assess(sub, A);
    await t.prove(run, A);
    expect(await items(A, project, "assess")).toEqual([]);
    expect(await items(A, project, "proof")).toEqual([]);
  });
  it("two people: the evidence reviewer who submitted and created the run sees both items; the approver sees neither", async () => {
    const [A, B] = [await t.person(), await t.person()];
    const { project, pkg } = await t.project(A, [B]);
    await t.designate(project, B);
    const rev = await t.revision(pkg, B);
    await t.approve(rev, A);
    const k = await t.generated(project, rev, A);
    const run = await t.run(k, rev, B);
    const sub = await t.submit(pkg, rev, B, { runs: [run] });
    expect(await items(B, project, "assess")).toHaveLength(1);
    expect(await items(B, project, "proof")).toHaveLength(1);
    expect([...await items(A, project, "assess"), ...await items(A, project, "proof")]).toEqual([]);
    await t.assess(sub, B);
    await t.prove(run, B);
    expect([...await items(B, project, "assess"), ...await items(B, project, "proof")]).toEqual([]);
  });
  it("two people with no evidence reviewer: nobody is listed", async () => {
    const [A, B] = [await t.person(), await t.person()];
    const { project, pkg } = await t.project(A, [B]);
    const rev = await t.revision(pkg, B);
    await t.approve(rev, A);
    const k = await t.generated(project, rev, A);
    await t.submit(pkg, rev, B, { runs: [await t.run(k, rev, B)] });
    for (const u of [A, B]) expect([...await items(u, project, "assess"), ...await items(u, project, "proof")]).toEqual([]);
  });
});
