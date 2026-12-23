// REC-AUDIT-004 read-path findings (C-33 bug path):
//   F-035  org_policy and profiles are readable only by admitted users (AC-02, REQ-ACC-01: admission is separate from sign-in;
//          DEC-121 fixes it now, the spec sentence goes into revision v0.8).
//   F-037  the membership helper a session may call answers only for the caller: is_member_here(project); the two-argument
//          is_current_member(project, user) is no longer executable by authenticated (C-07, AC-02 direct requests).
// Probed with the user's session (role authenticated, auth.uid() = the user), as the Data API would.
import { describe, it, expect, beforeAll } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { asUser, open, seed, U, type Db } from "./db";

let db: Db; let project: string;
const count = async (table: string) => Number((await db.query<{ n: string }>(`select count(*) as n from ${table}`)).rows[0].n);

beforeAll(async () => {
  db = await open(); ({ project } = await seed(db));
  await db.query(`insert into profiles (name, runtime, route_class, model_id, created_by) values ('local-test', 'lmstudio', 'local', 'm', $1)`, [U.stephen]);
});

describe("F-035 organization policy and the profile catalog need admission", () => {
  it("an unadmitted signed-in user reads no org_policy and no profiles row", async () => {
    await asUser(db, U.pending, async () => {
      expect(await count("org_policy")).toBe(0);
      expect(await count("profiles")).toBe(0);
    });
  });
  it("an admitted user still reads both", async () => {
    await asUser(db, U.demo, async () => {
      expect(await count("org_policy")).toBe(1);
      expect(await count("profiles")).toBe(1);
    });
  });
});

describe("REC-AUDIT-005 H11 the spend cap reaches no account that is not admitted (AC-02)", () => {
  it("allowance_status() takes no actor, so nothing under src/ calls it: a route doing so with the service role answered any signed-in account", () => {
    const src = join(__dirname, "..", "src");
    const users = (readdirSync(src, { recursive: true }) as string[])
      .filter((f) => /\.tsx?$/.test(f) && /allowance_status|allowanceStatus/.test(readFileSync(join(src, f), "utf8")));
    expect(users).toEqual([]);
  });
  // sm-batch-a review: the two cases above already passed before the fix; this one did not. The route that served the cap to any
  // signed-in account (api/v1/allowance) is gone, and no route path names the allowance
  it("no API route serves the allowance: the route that the fix removed is not there", () => {
    const api = join(__dirname, "..", "src", "app", "api");
    const routes = (readdirSync(api, { recursive: true }) as string[]).filter((f) => /(^|[/\\])route\.ts$/.test(f));
    expect(routes.length).toBeGreaterThan(20);
    expect(routes.filter((f) => /allowance/i.test(f))).toEqual([]);
  });
  it("and a session cannot call the function itself", async () => {
    await asUser(db, U.pending, async () => {
      await expect(db.query(`select allowance_status()`)).rejects.toThrow(/permission denied/);
    });
  });
});

describe("F-037 no membership oracle for arbitrary users", () => {
  it("authenticated cannot call is_current_member with a chosen user; is_member_here answers for the caller only", async () => {
    await asUser(db, U.outsider, async () => {
      await expect(db.query(`select is_current_member($1, $2)`, [project, U.stephen])).rejects.toThrow(/permission denied/);
      expect((await db.query<{ m: boolean }>(`select is_member_here($1) as m`, [project])).rows[0].m).toBe(false);
    });
    await asUser(db, U.demo, async () => {
      expect((await db.query<{ m: boolean }>(`select is_member_here($1) as m`, [project])).rows[0].m).toBe(true);
    });
  });
  it("the member-read policies still filter: a member reads the project, an outsider does not; no policy calls the two-argument form", async () => {
    await asUser(db, U.demo, async () => { expect(await count("projects")).toBe(1); expect(await count("memberships")).toBe(3); });
    await asUser(db, U.outsider, async () => { expect(await count("projects")).toBe(0); expect(await count("memberships")).toBe(0); });
    const p = await db.query(`select policyname from pg_policies where schemaname = 'public' and (qual ~ 'is_current_member' or with_check ~ 'is_current_member')`);
    expect(p.rows).toEqual([]);
  });
});
