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
});
