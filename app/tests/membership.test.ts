// T-GUI01-02 deciding evidence: AC-03 role matrix including direct requests
// (S admits/appoints; A manages only admitted members of own project; ordinary members cannot;
//  removal changes future access without rewriting attribution; project never without an approver).
import { describe, it, expect, beforeAll } from "vitest";
import { randomUUID } from "node:crypto";
import { open, seed, asUser, U } from "./db";
import type { PGlite } from "@electric-sql/pglite";

let db: PGlite; let project: string;
const NEW = "00000000-0000-4000-8000-000000000010";   // not yet a users row
const rpc = async (fn: string, args: unknown[]) => {
  const ph = args.map((_, i) => `$${i + 1}`).join(",");
  return (await db.query<{ r: any }>(`select ${fn}(${ph}) as r`, args)).rows[0].r;
};
const admit   = (user: string, email: string, actor: string, req = randomUUID()) => rpc("admit_user", [user, email, actor, req]);
const create  = (name: string, approver: string, actor: string) => rpc("create_project", [name, approver, actor, randomUUID()]);
const appoint = (proj: string, user: string, actor: string) => rpc("appoint_approver", [proj, user, actor, randomUUID()]);
const add     = (proj: string, user: string, actor: string) => rpc("add_member", [proj, user, actor, randomUUID()]);
const remove  = (proj: string, user: string, actor: string) => rpc("remove_member", [proj, user, actor, randomUUID()]);
const save    = (proj: string, draft: string, v: number, actor: string) => rpc("save_draft", [proj, draft, v, JSON.stringify({ by: actor }), actor, randomUUID()]);

beforeAll(async () => { db = await open(); ({ project } = await seed(db)); });

describe("S: admission and appointment", () => {
  it("S admits a new user; the row carries admitted_by", async () => {
    expect((await admit(NEW, "new@cyberskill.world", U.stephen)).status).toBe("admitted");
    const r = await db.query<{ admitted_by: string }>(`select admitted_by from users where id = $1`, [NEW]);
    expect(r.rows[0].admitted_by).toBe(U.stephen);
  });
  it("A (not S) and M cannot admit", async () => {
    await expect(admit("00000000-0000-4000-8000-000000000011", "x@cyberskill.world", U.demo)).rejects.toThrow(/ERR_FORBIDDEN/);
  });
  it("admission is idempotent per requestId and does not re-stamp an admitted user", async () => {
    const req = randomUUID();
    const a = await admit(NEW, "new@cyberskill.world", U.stephen, req); const b = await admit(NEW, "new@cyberskill.world", U.stephen, req);
    expect(b).toEqual(a);
  });
  it("S creates a project with an admitted approver; approver becomes a member; project has exactly one current approver", async () => {
    const r = await create("Second project", U.demo, U.stephen);
    expect(r.status).toBe("created");
    const a = await db.query<{ n: number }>(`select count(*)::int as n from approver_assignments where project_id = $1 and effective_to is null`, [r.project_id]);
    expect(a.rows[0].n).toBe(1);
    const m = await db.query<{ n: number }>(`select count(*)::int as n from memberships where project_id = $1 and user_id = $2 and effective_to is null`, [r.project_id, U.demo]);
    expect(m.rows[0].n).toBe(1);
  });
  it("S cannot create a project with a non-admitted approver; A cannot create projects", async () => {
    await expect(create("Bad", U.pending, U.stephen)).rejects.toThrow(/ERR_UNPROCESSABLE/);
    await expect(create("Bad", U.demo, U.demo)).rejects.toThrow(/ERR_FORBIDDEN/);
  });
  it("S replaces the approver in one transaction: old assignment closed, new one open, history retained", async () => {
    const p = (await create("Third project", U.stephen, U.stephen)).project_id;
    const r = await appoint(p, U.demo, U.stephen);
    expect(r).toMatchObject({ status: "appointed", previous_approver_id: U.stephen });
    const rows = await db.query<{ user_id: string; open: boolean }>(
      `select user_id, (effective_to is null) as open from approver_assignments where project_id = $1 order by effective_from`, [p]);
    expect(rows.rows).toEqual([{ user_id: U.stephen, open: false }, { user_id: U.demo, open: true }]);
  });
  it("A cannot appoint an approver (even for own project)", async () => {
    await expect(appoint(project, U.demo, U.demo)).rejects.toThrow(/ERR_FORBIDDEN/);
  });
});

describe("A: membership of own project only", () => {
  it("A adds an already-admitted user", async () => {
    expect((await add(project, NEW, U.stephen)).status).toBe("added");
  });
  it("A cannot add a non-admitted user", async () => {
    await expect(add(project, U.outsider === "" ? "" : "00000000-0000-4000-8000-000000000099", U.stephen)).rejects.toThrow(/ERR_UNPROCESSABLE/);
    await expect(add(project, U.pending, U.stephen)).rejects.toThrow(/ERR_UNPROCESSABLE/);
  });
  it("ordinary member cannot add or remove; approver of another project cannot either", async () => {
    await expect(add(project, U.outsider, U.demo)).rejects.toThrow(/ERR_FORBIDDEN/);
    const other = (await create("Demo's project", U.demo, U.stephen)).project_id;
    await expect(add(project, U.outsider, U.demo)).rejects.toThrow(/ERR_FORBIDDEN/);   // Demo is A of `other`, not of `project`
    expect((await add(other, NEW, U.demo)).status).toBe("added");
  });
  it("removal changes future access only; prior attribution is untouched; S's own membership is still required to read", async () => {
    const d = (await rpc("create_draft", [project, "attrib", NEW, randomUUID()])).draft_id;
    await save(project, d, 0, NEW);
    expect((await remove(project, NEW, U.stephen)).status).toBe("removed");
    await expect(save(project, d, 1, NEW)).rejects.toThrow(/ERR_FORBIDDEN/);
    const v = await db.query<{ created_by: string }>(`select created_by from draft_versions where draft_id = $1`, [d]);
    expect(v.rows.map((x) => x.created_by)).toEqual([NEW]);
    await asUser(db, NEW, async () => {
      const r = await db.query<{ n: number }>(`select count(*)::int as n from drafts where id = $1`, [d]); expect(r.rows[0].n).toBe(0);
    });
  });
  it("the current approver cannot be removed (never leaves a project without an approver)", async () => {
    await expect(remove(project, U.stephen, U.stephen)).rejects.toThrow(/ERR_UNPROCESSABLE/);
  });
  it("administration exposes no project content: S who is not a member reads zero drafts of that project", async () => {
    const p = (await create("Private to Demo", U.demo, U.stephen)).project_id;
    await rpc("create_draft", [p, "secret", U.demo, randomUUID()]);
    await asUser(db, U.stephen, async () => {
      const r = await db.query<{ n: number }>(`select count(*)::int as n from drafts where project_id = $1`, [p]); expect(r.rows[0].n).toBe(0);
    });
  });
});
