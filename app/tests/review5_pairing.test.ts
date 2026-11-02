// Agent review 6131483403 low 5: every well-formed, unauthenticated pairing guess took one global advisory lock (0065,
// inherited from 0048), so a flood of wrong guesses queued valid redemptions behind it. With 80-bit codes the failure count
// only feeds the 'locked' hint, so it need not be exact. Since 0072 pair_device takes no advisory lock, a valid redemption
// does not touch pairing_failures (pruning runs on the failure path), and a wrong guess counts itself with one upsert on a
// unique minute, so concurrent first guesses of a minute cannot double the row. The behaviour tests of review4_pairing hold.
import { describe, it, expect, beforeAll } from "vitest";
import { randomUUID, randomBytes, createHash } from "node:crypto";
import { open, seed, U, type Db } from "./db";

let db: Db;
const rpc = async <T = Record<string, string>>(fn: string, args: unknown[]): Promise<T> => {
  const ph = args.map((_, i) => `$${i + 1}`).join(",");
  return (await db.query<{ r: T }>(`select ${fn}(${ph}) as r`, args)).rows[0].r;
};
const tok = () => createHash("sha256").update(randomUUID()).digest("hex");
const hex = (n: number) => randomBytes(n).toString("hex").toUpperCase().slice(0, n);
const src = async () => (await db.query<{ s: string }>(`select prosrc as s from pg_proc where oid = 'pair_device(text, text, text)'::regprocedure`)).rows[0].s;

beforeAll(async () => { db = await open(); await seed(db); });

describe("review5 low 5: pairing takes no global lock", () => {
  it("pair_device takes no advisory lock and counts a wrong guess with one upsert", async () => {
    const s = await src();
    expect(s).not.toMatch(/pg_advisory/i);
    expect(s).toMatch(/on conflict \(at\) do update set n = pairing_failures\.n \+ 1/);
    const idx = await db.query(`select 1 from pg_indexes where tablename = 'pairing_failures' and indexdef ilike 'create unique index%(at)%'`);
    expect(idx.rows.length).toBe(1);
  });

  it("a valid redemption leaves pairing_failures alone; a wrong guess prunes and counts", async () => {
    await db.exec(`delete from pairing_failures; insert into pairing_failures (at, n) values (date_trunc('minute', now()) - interval '30 minutes', 5)`);
    const code = (await rpc("create_pairing_code", [U.demo, randomUUID()])).code;
    expect((await rpc("pair_device", [code, "mac", tok()])).status).toBe("paired");
    expect((await db.query(`select 1 from pairing_failures`)).rows.length).toBe(1);   // the old row is still there
    expect((await rpc("pair_device", [hex(20), "mac", tok()])).status).toBe("refused");
    expect((await db.query<{ n: number }>(`select n from pairing_failures`)).rows).toEqual([{ n: 1 }]);   // pruned, then counted
  });
});
