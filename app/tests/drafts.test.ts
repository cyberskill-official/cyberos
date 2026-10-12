// T-GUI01-03 deciding evidence: AC-08 (race: two saves + stale proposal, both contributions kept)
// and the AC-02 denial subset (non-member / non-admitted save and read via direct call).
import { describe, it, expect, beforeAll } from "vitest";
import { randomUUID } from "node:crypto";
import { open, seed, asUser, U, type Db } from "./db";

let db: Db; let project: string;
const rpc = async (fn: string, args: unknown[]) => {
  const ph = args.map((_, i) => `$${i + 1}`).join(",");
  const r = await db.query<{ r: any }>(`select ${fn}(${ph}) as r`, args); return r.rows[0].r;
};
const createDraft = (actor: string) => rpc("create_draft", [project, "Discovery draft", actor, randomUUID()]);
const save = (draft: string, expected: number, content: object, actor: string, req = randomUUID()) =>
  rpc("save_draft", [project, draft, expected, JSON.stringify(content), actor, req]);

beforeAll(async () => { db = await open(); ({ project } = await seed(db)); });

describe("AC-08 draft persistence with version/base-version conflict", () => {
  it("saves in sequence and advances the version", async () => {
    const d = (await createDraft(U.stephen)).draft_id;
    expect((await save(d, 0, { goal: "v1" }, U.stephen)).status).toBe("saved");
    const r2 = await save(d, 1, { goal: "v2" }, U.demo);
    expect(r2).toMatchObject({ status: "saved", version: 2 });
  });

  it("two saves on the same base: first wins, second returns conflict with BOTH contents, nothing lost", async () => {
    const d = (await createDraft(U.stephen)).draft_id;
    await save(d, 0, { goal: "base" }, U.stephen);
    const [a, b] = await Promise.all([
      save(d, 1, { goal: "stephen's edit" }, U.stephen),
      save(d, 1, { goal: "demo's edit" }, U.demo),
    ]);
    const saved = [a, b].find((x) => x.status === "saved")!; const conflict = [a, b].find((x) => x.status === "conflict")!;
    expect(saved.version).toBe(2);
    expect(conflict.current.version).toBe(2);
    expect(conflict.yours.base_version).toBe(1);
    expect([conflict.current.content.goal, conflict.yours.content.goal].sort()).toEqual(["demo's edit", "stephen's edit"]);
    const rows = await db.query<{ kind: string; n: number }>(
      `select kind, count(*)::int as n from draft_versions where draft_id = $1 group by kind order by kind`, [d]);
    expect(rows.rows).toEqual([{ kind: "accepted", n: 2 }, { kind: "conflict", n: 1 }]);
  });

  it("a stale AI proposal (base_version behind current) is kept as a conflict row, drafts only", async () => {
    const d = (await createDraft(U.stephen)).draft_id;
    await save(d, 0, { goal: "human v1" }, U.stephen);
    await save(d, 1, { goal: "human v2" }, U.stephen);
    const r = await save(d, 1, { goal: "proposal built on v1" }, U.demo);
    expect(r.status).toBe("conflict");
    expect(r.current.content.goal).toBe("human v2");
    const cur = await db.query<{ current_version: number }>(`select current_version from drafts where id = $1`, [d]);
    expect(cur.rows[0].current_version).toBe(2);
  });

  it("replaying the same requestId returns the recorded response and writes nothing new", async () => {
    const d = (await createDraft(U.stephen)).draft_id; const req = randomUUID();
    const r1 = await save(d, 0, { goal: "once" }, U.stephen, req);
    const r2 = await save(d, 0, { goal: "once" }, U.stephen, req);
    expect(r2).toEqual(r1);
    const n = await db.query<{ n: number }>(`select count(*)::int as n from draft_versions where draft_id = $1`, [d]);
    expect(n.rows[0].n).toBe(1);
  });
});

describe("AC-02 denial subset (direct calls)", () => {
  it("non-member save is refused with ERR_FORBIDDEN", async () => {
    const d = (await createDraft(U.stephen)).draft_id;
    await expect(save(d, 0, { goal: "x" }, U.outsider)).rejects.toThrow(/ERR_FORBIDDEN/);
  });
  it("authenticated but not admitted member is refused", async () => {
    const d = (await createDraft(U.stephen)).draft_id;
    await expect(save(d, 0, { goal: "x" }, U.pending)).rejects.toThrow(/ERR_FORBIDDEN/);
  });
  it("removed member (effective_to set) can no longer save", async () => {
    const d = (await createDraft(U.stephen)).draft_id;
    await db.query(`update memberships set effective_to = now() where user_id = $1`, [U.demo]);
    await expect(save(d, 0, { goal: "x" }, U.demo)).rejects.toThrow(/ERR_FORBIDDEN/);
    await db.query(`insert into memberships (project_id, user_id, created_by) select distinct project_id, user_id, $2::uuid from memberships where user_id = $1`, [U.demo, U.stephen]);   // re-added: an ended range is never reopened (0056)
  });
  it("RLS: a non-member reads zero drafts; a member reads them", async () => {
    await createDraft(U.stephen);
    await asUser(db, U.outsider, async () => {
      const r = await db.query<{ n: number }>(`select count(*)::int as n from drafts`); expect(r.rows[0].n).toBe(0);
    });
    await asUser(db, U.stephen, async () => {
      const r = await db.query<{ n: number }>(`select count(*)::int as n from drafts`); expect(r.rows[0].n).toBeGreaterThan(0);
    });
  });
});
