// T-TEAM01-04 deciding evidence, the queues of AC-47 and AC-61 by case (REQ-J01-05, REQ-J05-08, REQ-TEAM-04; migration 0126): the
// deliveries awaiting assessment and the runs awaiting a proof are listed to whoever records them in the package's case — the approver
// of a one-person package (a run they created included), the evidence reviewer of a two-person package (also for what they submitted
// and ran) and never the approver there — until the assessment is recorded or the proof that counts exists. The full-separation
// queues are tests/complete_queues.test.ts's, unchanged.
import { describe, it, expect, beforeAll } from "vitest";
import { open, seed, type Db } from "../db";
import { rid, teamFixtures } from "../team-fixtures";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createHandoff } from "@/domain/handoffs";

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

// T-DAY01-01 (plan §6 row DAY-07, data part; migration 0136)
const client = () => ({ rpc: async (fn: string, args: Record<string, unknown>) => {
  const keys = Object.keys(args); const vals = keys.map((k) => { const v = args[k]; return v !== null && typeof v === "object" ? JSON.stringify(v) : v; });
  try { const r = await db.query<{ r: unknown }>(`select ${fn}(${keys.map((k, i) => `${k} => $${i + 1}`).join(", ")}) as r`, vals); return { data: r.rows[0]?.r ?? null, error: null }; }
  catch (e) { return { data: null, error: { message: (e as Error).message } }; }
} }) as unknown as SupabaseClient;
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the view's documented jsonb fields
const proj = async (actor: string, project: string): Promise<any> => (await t.rpc("resume_view", [actor])).projects.find((p: { project_id: string }) => p.project_id === project);
describe("the deliver item's latest handoff and progress report (REQ-DAY-03, AC-DAY-07 data part)", () => {
  it("null before any; then the latest of each with who and when; package_view names the reporter by email", async () => {
    const A = await t.person();
    const { project, pkg } = await t.project(A);
    const rev = await t.revision(pkg, A);
    await t.independentReview(project, rev, A);
    await t.approve(rev, A);
    const deliver = async () => (await proj(A, project)).in_progress.find((w: { kind: string }) => w.kind === "deliver");
    expect(await deliver()).toMatchObject({ handoff: null, progress: null });
    await createHandoff(client(), rev.id, { taskIds: ["T-1"], baseRef: "main@aaaaaaa", requestId: rid() }, A, "https://cyberos.test");
    await t.rpc("report_progress", [pkg, rev.id, "T-1", "in progress", "half", A, rid()]);
    await t.rpc("report_progress", [pkg, rev.id, "T-1", "blocked", "waiting", A, rid()]);
    const email = (await t.one<{ e: string }>(`select email as e from users where id = $1`, [A])).e;
    const d = await deliver();
    expect(d.handoff).toMatchObject({ by: email }); expect(typeof d.handoff.at).toBe("string");
    expect(d.progress).toMatchObject({ status: "blocked", by: email });
    const pv = await t.rpc("package_view", [pkg, A]);
    expect(pv.progress.map((x: { by_email: string; by: string }) => [x.by_email, x.by])).toEqual([[email, A], [email, A]]);
  });
});
