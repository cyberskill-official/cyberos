// REC-AUDIT-004 F-034 (code fix under DEC-121; the spec sentence on pairing-code limits goes into revision v0.8): the pairing-code
// exchange counts failed attempts. A failed exchange is recorded (returned as a refusal, so the record commits). 0048 locked
// pairing at 10 failures and invalidated every outstanding code; since 0065 (agent review 6130228167 medium 7) a code is 80 bits,
// a valid code always redeems, failures never invalidate a code, and past a ceiling of 1000 wrong guesses in 10 minutes a wrong
// guess is answered 'locked' (tests/review4_pairing.test.ts). The route answers a refusal with 403 as before
// (tests/api/audit4_pairing.test.ts).
import { describe, it, expect, beforeAll } from "vitest";
import { randomUUID, createHash } from "node:crypto";
import { open, seed, U, type Db } from "./db";

let db: Db;
const rpc = async <T = Record<string, string>>(fn: string, args: unknown[]): Promise<T> => {
  const ph = args.map((_, i) => `$${i + 1}`).join(",");
  return (await db.query<{ r: T }>(`select ${fn}(${ph}) as r`, args)).rows[0].r;
};
const h = (s: string) => createHash("sha256").update(s).digest("hex");
const TRIES = 10;

beforeAll(async () => {
  db = await open(); await seed(db);
});

describe("F-034 failed pairing attempts are counted", () => {
  it("wrong codes are refused and recorded; they neither invalidate nor block the right code", async () => {
    const code = (await rpc("create_pairing_code", [U.demo, randomUUID()])).code;
    for (let i = 0; i < TRIES; i++) {
      const r = await rpc("pair_device", [(0xA0000 + i).toString(16).toUpperCase().padStart(20, "F"), "mac", h(`t${i}`)]);
      expect(r).toMatchObject({ status: "refused", reason: "sdd:pairing_invalid" });
    }
    const n = await db.query<{ n: string }>(`select coalesce(sum(n), 0) as n from pairing_failures`);
    expect(Number(n.rows[0].n)).toBe(TRIES);
    expect((await rpc("pair_device", [code, "mac", h("right")])).status).toBe("paired");
  });

  it("a used code is refused and counted", async () => {
    const code = (await rpc("create_pairing_code", [U.demo, randomUUID()])).code;
    expect((await rpc("pair_device", [code, "mac", h("once")])).status).toBe("paired");
    expect((await rpc("pair_device", [code, "mac", h("twice")])).status).toBe("refused");
  });
});

describe("AC-46 a code past its 10 minutes is refused", () => {
  it("an expired code is refused like any invalid code; a code within its 10 minutes still pairs", async () => {
    const stale = (await rpc("create_pairing_code", [U.demo, randomUUID()])).code;
    const live = (await rpc("create_pairing_code", [U.demo, randomUUID()])).code;
    const age = await db.query<{ ok: boolean }>(`select expires_at = created_at + interval '10 minutes' as ok from pairing_codes where code_sha256 = encode(sha256(convert_to($1, 'UTF8')), 'hex')`, [live]);   // exact, no clock window (pr307-lows nit 2)
    expect(age.rows[0].ok).toBe(true);                                                  // issued for 10 minutes
    await db.query(`update pairing_codes set expires_at = now() - interval '1 second' where code_sha256 = encode(sha256(convert_to($1, 'UTF8')), 'hex')`, [stale]);
    expect(await rpc("pair_device", [stale, "mac", h("stale")])).toEqual({ status: "refused", reason: "sdd:pairing_invalid" });
    expect((await rpc("pair_device", [live, "mac", h("live")])).status).toBe("paired");   // the refusal does not touch a valid code
  });
});
