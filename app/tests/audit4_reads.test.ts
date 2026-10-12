// REC-AUDIT-004 read-path findings (C-33 bug path):
//   F-035  org_policy and profiles are readable only by admitted users (AC-02, REQ-ACC-01: admission is separate from sign-in;
//          DEC-121 fixes it now, the spec sentence goes into revision v0.8).
// Probed with the user's session (role authenticated, auth.uid() = the user), as the Data API would.
import { describe, it, expect, beforeAll } from "vitest";
import { asUser, open, seed, U, type Db } from "./db";

let db: Db;
const count = async (table: string) => Number((await db.query<{ n: string }>(`select count(*) as n from ${table}`)).rows[0].n);

beforeAll(async () => {
  db = await open(); await seed(db);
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
