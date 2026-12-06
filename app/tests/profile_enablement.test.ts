// T-DIST01-07 deciding evidence, database part (REQ-DIST-08, REQ-AI-01; baseline v0.3 D-022, D-033): a fresh installation lists no
// enabled inference profile; S enables one only by confirming the D-022 conditions (no provider training, retention of 30 days or
// less), and the confirmation is recorded with the profile (the exact text and its SHA-256, actor, time); anyone else, an
// unconfirmed enable and a write during recovery are refused and record nothing; the history cannot be changed.
import { describe, it, expect, beforeAll } from "vitest";
import { createHash, randomUUID } from "node:crypto";
import { asRole, open, seed, U, withRollback, type Db } from "./db";

let db: Db;
type Json = Record<string, unknown>;
const rpc = async (fn: string, args: unknown[]) => (await db.query<{ r: Json }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args)).rows[0].r;
const set = (profile: string, enabled: boolean, conditionsSha: string | null, actor: string = U.stephen, req: string = randomUUID()) =>
  rpc("set_profile_enabled", [profile, enabled, conditionsSha, actor, req]);
/** The SHA-256 of the conditions text the screen shows (profile_catalog_view), which an enable carries. */
const shown = async () => (await rpc("profile_catalog_view", [U.stephen])).conditions_sha256 as string;
const count = async (sql: string, params: unknown[] = []) => (await db.query<{ n: number }>(`select count(*)::int as n from ${sql}`, params)).rows[0].n;
const profile = async () => (await db.query<{ id: string }>(`insert into profiles (name, runtime, route_class, model_id, evaluation_sha256) values ($1, 'cloud:x', 'cloud', 'x-1', repeat('a', 64)) returning id`, [`p-${randomUUID()}`])).rows[0].id;
/** Run `fn` as a savepoint that is rolled back when it throws, so a refusal does not abort the surrounding test transaction. */
async function refused(fn: () => Promise<unknown>, re: RegExp) {
  await db.exec("savepoint r");
  await expect(fn()).rejects.toThrow(re);
  await db.exec("rollback to savepoint r");
}

beforeAll(async () => { db = await open(); });

describe("AI is off in a fresh installation (REQ-DIST-08)", () => {
  it("a fresh installation has no profile, so none enabled; a new catalog entry starts disabled", async () => {
    expect(await count(`profiles where enabled`)).toBe(0);
    await withRollback(db, async () => {
      await seed(db);
      const p = await profile();
      expect((await db.query<{ enabled: boolean }>(`select enabled from profiles where id = $1`, [p])).rows[0].enabled).toBe(false);
      expect((await rpc("profile_catalog_view", [U.stephen])).profiles).toEqual([expect.objectContaining({ profile_id: p, enabled: false, last_enabled: null })]);
    });
  });
});

describe("S enables a profile only after confirming the D-022 conditions", () => {
  it("the catalog view gives S the conditions text: no provider training, retention of 30 days or less", async () => {
    await withRollback(db, async () => {
      await seed(db);
      const v = await rpc("profile_catalog_view", [U.stephen]);
      expect(v.conditions).toMatch(/does not train on your organization's inputs or outputs/);
      expect(v.conditions).toMatch(/30 days or less/);
      await refused(() => rpc("profile_catalog_view", [U.demo]), /ERR_FORBIDDEN/);
    });
  });
  it("an enable without the confirmation, or confirming another text than the current one, is refused and records nothing", async () => {
    await withRollback(db, async () => {
      await seed(db); const p = await profile();
      for (const c of [null, "0".repeat(64)]) await refused(() => set(p, true, c), /ERR_UNPROCESSABLE: \[core:conditions_not_confirmed\] This is refused because .* Detail: confirm the D-022 conditions as currently shown/);
      expect([await count(`profiles where enabled`), await count(`profile_enablements`), await count(`request_log where operation = 'set_profile_enabled'`)]).toEqual([0, 0, 0]);
    });
  });
  it("a confirmed enable is recorded with the profile: the text S confirmed, its SHA-256, the actor and the time; disable is recorded too", async () => {
    await withRollback(db, async () => {
      await seed(db); const p = await profile();
      const text = (await db.query<{ t: string }>(`select profile_conditions() as t`)).rows[0].t;
      const sha = createHash("sha256").update(text, "utf8").digest("hex");
      const req = randomUUID();
      expect(sha).toBe(await shown());
      expect(await set(p, true, sha, U.stephen, req)).toEqual({ status: "enabled", profile_id: p, enabled: true, conditions_sha256: sha });
      expect(await set(p, true, sha, U.stephen, req)).toEqual({ status: "enabled", profile_id: p, enabled: true, conditions_sha256: sha });   // replay
      expect(await set(p, true, sha)).toMatchObject({ status: "unchanged" });
      const row = (await db.query<Json>(`select enabled, conditions, conditions_sha256, actor_id, request_id from profile_enablements where profile_id = $1`, [p])).rows;
      expect(row).toEqual([{ enabled: true, conditions: text, conditions_sha256: sha, actor_id: U.stephen, request_id: req }]);
      const v = await rpc("profile_catalog_view", [U.stephen]);
      expect((v.profiles as Json[])[0]).toMatchObject({ enabled: true, last_enabled: { by: "approver.synthetic@example.test", conditions_sha256: sha } });
      expect(await set(p, false, null)).toMatchObject({ status: "disabled", enabled: false });
      expect(await count(`profile_enablements where profile_id = $1 and not enabled and conditions is null`, [p])).toBe(1);
      expect(await count(`profiles where enabled`)).toBe(0);
    });
  });
  it("anyone but S is refused, an unknown profile is not found, and a write during recovery is refused; nothing recorded", async () => {
    await withRollback(db, async () => {
      await seed(db); const p = await profile();
      const sha = await shown();
      await refused(() => set(p, true, sha, U.demo), /ERR_FORBIDDEN/);
      await refused(() => set(randomUUID(), true, sha), /ERR_NOT_FOUND/);
      await db.query(`insert into maintenance_windows (reason, started_by) values ('drill', $1)`, [U.stephen]);
      await refused(() => set(p, true, sha), /ERR_MAINTENANCE/);
      expect([await count(`profiles where enabled`), await count(`profile_enablements`)]).toEqual([0, 0]);
    });
  });
  it("a plain SQL update cannot turn a profile on (set_profile_enabled can); a SQL disable is allowed (0096)", async () => {
    await withRollback(db, async () => {
      await seed(db); const p = await profile();
      await refused(() => db.query(`update profiles set enabled = true where id = $1`, [p]), /ERR_FORBIDDEN: \[core:invariant\] This would break an internal invariant of the records, which no act changes: a profile is enabled only through set_profile_enabled/);
      expect(await set(p, true, await shown())).toMatchObject({ status: "enabled" });
      expect(await count(`profile_enablements where profile_id = $1`, [p])).toBe(1);
      await db.query(`update profiles set enabled = false where id = $1`, [p]);
      await refused(() => db.query(`update profiles set enabled = true where id = $1`, [p]), /ERR_FORBIDDEN/);
      expect(await count(`profiles where enabled`)).toBe(0);
    });
  });
  it("the history cannot be changed, and no client role reaches the table or the functions", async () => {
    await withRollback(db, async () => {
      await seed(db); const p = await profile();
      await set(p, true, await shown());
      await refused(() => db.query(`update profile_enablements set conditions = 'other'`), /./);
      await refused(() => db.query(`delete from profile_enablements`), /./);
      for (const role of ["anon", "authenticated"] as const) {
        await refused(() => asRole(db, role, () => db.query(`select * from profile_enablements`)), /permission denied/);
        await refused(() => asRole(db, role, () => db.query(`select set_profile_enabled($1, true, null::text, $2, $3)`, [p, U.stephen, randomUUID()])), /permission denied/);
        await refused(() => asRole(db, role, () => db.query(`select profile_catalog_view($1)`, [U.stephen])), /permission denied/);
      }
    });
  });
});
