// REC-AUDIT-004 F-034 (code fix under DEC-121; the spec sentence on pairing-code limits goes into revision v0.8): the pairing-code
// exchange counts failed attempts. A failed exchange is recorded (returned as a refusal, so the record commits) and, at the limit
// within the window, pairing locks: every outstanding code is invalidated and every exchange is refused until the window clears.
// The route answers a refusal with 403 as before (tests/api/audit4_pairing.test.ts).
import { describe, it, expect, beforeAll } from "vitest";
import { randomUUID, createHash } from "node:crypto";
import { open, seed, U, type Db } from "./db";

let db: Db;
const rpc = async <T = Record<string, string>>(fn: string, args: unknown[]): Promise<T> => {
  const ph = args.map((_, i) => `$${i + 1}`).join(",");
  return (await db.query<{ r: T }>(`select ${fn}(${ph}) as r`, args)).rows[0].r;
};
const h = (s: string) => createHash("sha256").update(s).digest("hex");
const LIMIT = 10;

beforeAll(async () => {
  db = await open(); await seed(db);
});

describe("F-034 failed pairing attempts are counted and lock pairing at the limit", () => {
  it("a wrong code is refused and recorded; at the limit an outstanding code is invalidated and even the right code is refused", async () => {
    const code = (await rpc("create_pairing_code", [U.demo, randomUUID()])).code;
    for (let i = 0; i < LIMIT; i++) {
      const r = await rpc("pair_device", [`WRONG${i}`, "mac", h(`t${i}`)]);
      expect(r.status).toBe("refused");
    }
    const n = await db.query<{ n: string }>(`select count(*) as n from pairing_failures`);
    expect(Number(n.rows[0].n)).toBe(LIMIT);
    const right = await rpc("pair_device", [code, "mac", h("right")]);
    expect(right).toMatchObject({ status: "refused", reason: "locked" });
    const d = await db.query(`select 1 from devices where token_hash = $1`, [h("right")]);
    expect(d.rows).toEqual([]);
    const left = await db.query(`select 1 from pairing_codes where code = $1 and expires_at > now()`, [code]);
    expect(left.rows).toEqual([]);                                                // invalidated at the limit
  });

  it("once the window clears, a new code pairs", async () => {
    await db.exec(`update pairing_failures set at = now() - interval '11 minutes'`);
    const code = (await rpc("create_pairing_code", [U.demo, randomUUID()])).code;
    expect((await rpc("pair_device", [code, "mac", h("after")])).status).toBe("paired");
  });
});

