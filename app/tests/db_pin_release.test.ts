// aiport01-pin-reconnect: in remote mode the harness pins one connection per asRole or withRollback. A refusal after which the
// role and the claim were reset (or the transaction rolled back) leaves the connection clean, so the pin returns it to the pool
// instead of opening a new one for the next call; a failure that could not be reset still destroys it.
import { describe, it, expect, beforeAll } from "vitest";
import { asRole, leftClean, open, withRollback, type Db } from "./db";

let db: Db;
beforeAll(async () => { db = await open(); });

describe("the pin's release after a refusal", () => {
  it("a refused statement under asRole, reset after it: the error is marked clean", async () => {
    const e = await asRole(db, "authenticated", async () => { await db.query("select 1/0"); }).catch((x: unknown) => x);
    expect(e).toBeInstanceOf(Error); expect(leftClean(e)).toBe(true);
  });
  it("a failure inside withRollback, rolled back: clean; the same failure under asRole inside it is clean once rolled back", async () => {
    const a = await withRollback(db, async () => { await db.query("select 1/0"); }).catch((x: unknown) => x);
    expect(leftClean(a)).toBe(true);
    const b = await withRollback(db, async () => { await asRole(db, "authenticated", async () => { await db.query("select 1/0"); }); }).catch((x: unknown) => x);
    expect(leftClean(b)).toBe(true);
  });
  it("an error never thrown through the reset is not marked", () => {
    expect(leftClean(new Error("x"))).toBe(false); expect(leftClean("x")).toBe(false);
  });
  // N2 review L-3: an inner asRole resets and marks its error clean, then the outer rollback fails: the connection is dirty
  it("an inner clean failure whose outer rollback then fails is not marked clean", async () => {
    let calls = 0;
    const fake: Db = { query: async () => ({ rows: [] }), exec: async (sql: string) => { calls++; if (sql === "rollback") throw new Error("connection lost"); } };
    const e = await withRollback(fake, async () => { await asRole(fake, "authenticated", async () => { throw new Error("refused"); }); }).catch((x: unknown) => x);
    expect((e as Error).message).toBe("refused"); expect(leftClean(e)).toBe(false); expect(calls).toBeGreaterThan(2);
    const r = await asRole({ query: async () => ({ rows: [] }), exec: async (sql: string) => { if (sql.startsWith("reset")) throw new Error("aborted"); } } as Db,
      "authenticated", async () => { throw new Error("refused"); }).catch((x: unknown) => x);
    expect(leftClean(r)).toBe(false);
  });
});
