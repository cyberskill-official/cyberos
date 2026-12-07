// Agent review 6130228167 medium 7: 0048 locked pairing for the whole organization at 10 failures in 10 minutes, did not
// record refusals during the lock, and at the limit expired every outstanding code, so one wrong code a minute kept every
// member from pairing. Two security reviews of the fix then asked for both: no wrong guess may stop a valid code from
// redeeming, and enumeration must stay bounded. The database cannot tell an attacker's correct guess from the member's, so a
// ceiling that never refuses a correct code cannot bound lookups; the code length does. Since 0065:
//   - a code is 20 hex characters (80 bits), valid 10 minutes, and a valid outstanding code always redeems: no failure, lock
//     or ceiling refuses or expires it;
//   - wrong guesses are counted in one row per minute (pruned past the window, so the table stays at most 11 rows); past an
//     organization-wide ceiling of 1000 in 10 minutes a wrong guess is answered 'locked' with a retry time, a valid code still
//     redeems. Bound: see the migration header.
import { describe, it, expect, beforeAll, beforeEach } from "vitest";
import { randomUUID, randomBytes, createHash } from "node:crypto";
import { open, seed, U, REMOTE_SLOW, type Db } from "./db";

let db: Db;
const rpc = async <T = Record<string, string>>(fn: string, args: unknown[]): Promise<T> => {
  const ph = args.map((_, i) => `$${i + 1}`).join(",");
  return (await db.query<{ r: T }>(`select ${fn}(${ph}) as r`, args)).rows[0].r;
};
const tok = () => createHash("sha256").update(randomUUID()).digest("hex");
const hex = (n: number) => randomBytes(n).toString("hex").toUpperCase().slice(0, n);
const issue = async () => (await rpc("create_pairing_code", [U.demo, randomUUID()])).code;
const pair = (code: string) => rpc("pair_device", [code, "mac", tok()]);
const shift = (m: number) => db.exec(`update pairing_failures set at = at - interval '${m} minutes'`);
const failures = async () => Number((await db.query<{ n: string }>(`select coalesce(sum(n), 0) as n from pairing_failures where at > now() - interval '10 minutes'`)).rows[0].n);

beforeAll(async () => { db = await open(); await seed(db); });
beforeEach(async () => { await shift(60); });   // each test starts with an empty window

describe("review4 M7: the code is long enough that its space bounds enumeration", () => {
  it("a pairing code is 20 hex characters (80 bits); grouped or lower-case input of it redeems", async () => {
    const code = await issue();
    expect(code).toMatch(/^[0-9A-F]{20}$/);
    const grouped = code.toLowerCase().match(/.{4}/g)!.join("-");
    expect((await pair(grouped)).status).toBe("paired");
  });
});

describe("review4 M7: wrong codes never stop a valid code", () => {
  it("30 simulated minutes, one attacker guess and one legitimate issue-and-redeem a minute: 30 legitimate successes", async () => {
    let ok = 0;
    for (let minute = 0; minute < 30; minute++) {
      if (minute > 0) await shift(1);
      expect((await pair(hex(20))).status).toBe("refused");
      if ((await pair(await issue())).status === "paired") ok++;
    }
    expect(ok).toBe(30);
  });

  it("guesses aimed at a code's own prefix do not lock it; it redeems and is never expired by them", async () => {
    const code = await issue();
    for (let i = 0; i < 20; i++) expect((await pair(code.slice(0, 3) + hex(code.length - 3))).status).toBe("refused");
    expect((await pair(code)).status).toBe("paired");
  });

  it("past the ceiling (1000 wrong guesses in 10 minutes) a wrong guess is answered 'locked', a valid code still redeems, and nothing is expired", async () => {
    const early = await issue();
    for (let i = 0; i < 1000; i++) await pair(hex(20));
    expect(await failures()).toBe(1000);
    const r = await pair(hex(20));
    expect(r).toMatchObject({ status: "refused", reason: "sdd:pairing_locked" });
    expect(Number(r.retry_after_seconds)).toBeGreaterThan(0);
    expect(await failures()).toBe(1001);                                // a guess past the ceiling is still counted
    expect((await pair(early)).status).toBe("paired");                  // issued before the burst, not expired
    expect((await pair(await issue())).status).toBe("paired");
    expect(Number((await db.query<{ n: string }>(`select count(*) as n from pairing_failures`)).rows[0].n)).toBeLessThanOrEqual(11);
  }, REMOTE_SLOW);

  it("a malformed value is refused without a lookup and not counted; old rows are pruned", async () => {
    await pair(hex(20));
    expect((await pair("not-a-code-\u{1F600}")).status).toBe("refused");
    expect(await failures()).toBe(1);
    await shift(11); await pair(hex(20));
    expect(Number((await db.query<{ n: string }>(`select count(*) as n from pairing_failures`)).rows[0].n)).toBe(1);
  });
});
