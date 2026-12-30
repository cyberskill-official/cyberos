// staging-suite-0239-tests: a test that reached its time limit goes on in the background. It must not change what the next test uses:
// the signed-in person of the route harness and, on staging, the pinned connection with its role. PGlite has one connection, so there
// the next test is refused while the late one holds it. In each pair the first test reaches its limit (it.fails), and the second one
// runs while the body of the first one is still open.
import { AsyncResource } from "node:async_hooks";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PoolClient } from "pg";
import { asRole, open, openLocal, seed, U, withRollback, type Db } from "./db";
import { REMOTE_POOL_MAX } from "./db-pool";
import { as, state } from "./api/_harness";

const gate = () => { let go!: () => void; const wait = new Promise<void>((r) => { go = r; }); return { wait, go }; };
const LIMIT = /this test reached its time limit/;

describe("the signed-in person of the route harness", () => {
  const g = gate(); let after: Promise<unknown>;
  it.fails("the first test reaches its limit", { timeout: 50 }, async () => {
    after = g.wait.then(() => as(U.outsider)).catch((e: Error) => e.message);
    await after;
  });
  it("the late test cannot change the person of this test", async () => {
    as(U.stephen); g.go();
    expect(await after).toMatch(LIMIT);
    expect(state.actor).toBe(U.stephen);
  });
});

describe.skipIf(!process.env.STAGING_DATABASE_URL)("the pinned connection of the remote mode", () => {
  let db: Db; const g = gate(); const got: string[] = []; let after: Promise<unknown>;
  const user = async () => (await db.query<{ u: string }>("select current_user::text as u")).rows[0].u;
  let fromHook: () => Promise<unknown>;
  beforeAll(async () => { db = await open(); await seed(db); fromHook = AsyncResource.bind(() => db.query("select 1")); });
  afterAll(async () => { await db.close?.(); });
  it("a call that is not from the test that holds the connection is refused, and it works when no test holds it", async () => {
    await asRole(db, "authenticated", async () => { await expect(fromHook()).rejects.toThrow(/this call is not from that test/); });
    await fromHook();
  });
  it.fails("the first test reaches its limit under a role", { timeout: 2000 }, async () => {
    after = asRole(db, "service_role", async () => { got.push(await user()); await g.wait; got.push(await user()); }).catch((e: Error) => e.message);
    await after;
  });
  it("this test has its own role and its own transaction, also after the late test ends", async () => {
    expect(got).toEqual(["service_role"]);
    expect(await user()).toBe("postgres");
    await withRollback(db, async () => {
      await asRole(db, "authenticated", async () => {
        expect(await user()).toBe("authenticated");
        g.go(); expect(await after).toMatch(LIMIT);
        expect(await user()).toBe("authenticated");
        await expect(asRole(db, "anon", async () => {})).rejects.toThrow(/already inside asRole/);
      });
      expect(await user()).toBe("postgres");
    });
    expect(got).toEqual(["service_role"]);
  });
});

describe.skipIf(!process.env.STAGING_DATABASE_URL)("a connection that opens after the time limit", () => {
  type Remote = Db & { session(): Promise<PoolClient> };
  let db: Remote; const g = gate(); const got: string[] = []; const taken: PoolClient[] = []; let after: Promise<unknown>; let ended = false;
  const user = async () => (await db.query<{ u: string }>("select current_user::text as u")).rows[0].u;
  // all connections but one are taken, so the first test opens a new one, which takes longer than its limit on staging
  beforeAll(async () => { db = await open() as Remote; await seed(db); while (taken.length < REMOTE_POOL_MAX - 1) taken.push(await db.session()); });
  afterAll(async () => { await db.close?.(); });
  it.fails("the first test reaches its limit while its connection opens", { timeout: 60 }, async () => {
    after = asRole(db, "service_role", async () => { got.push(await user()); }).catch((e: Error) => e.message).finally(() => { ended = true; });
    await g.wait;
  });
  it("this test keeps its connection and its role while the late one ends", async () => {
    for (const c of taken) c.release();
    const users = new Set<string>();
    await asRole(db, "authenticated", async () => { do users.add(await user()); while (!ended); users.add(await user()); });
    g.go(); expect([...users]).toEqual(["authenticated"]);
    // on a database with no distance the first test can have its role before its limit
    if (!got.length) expect(await after).toMatch(LIMIT);
  });
});

describe("the one connection of PGlite", () => {
  let db: Db; const role = gate(), tx = gate(); let lateRole: Promise<unknown>, lateTx: Promise<unknown>;
  const user = async () => (await db.query<{ u: string }>("select current_user::text as u")).rows[0].u;
  beforeAll(async () => { db = await openLocal(); });
  afterAll(async () => { await db.close?.(); });
  it.fails("the first test reaches its limit under a role", { timeout: 500 }, async () => { lateRole = asRole(db, "anon", () => role.wait); await lateRole; });
  it("this test is refused while the late one holds the role, and it has the role after that", async () => {
    await expect(asRole(db, "authenticated", async () => {})).rejects.toThrow(/already inside asRole/);
    role.go(); await lateRole;
    await asRole(db, "authenticated", async () => { expect(await user()).toBe("authenticated"); });
  });
  it.fails("the third test reaches its limit in a transaction", { timeout: 500 }, async () => { lateTx = withRollback(db, () => tx.wait); await lateTx; });
  it("this test is refused while the late one holds the transaction, and it has its own after that", async () => {
    await expect(withRollback(db, async () => {})).rejects.toThrow(/already inside withRollback/);
    tx.go(); await lateTx;
    await withRollback(db, async () => { await db.exec("create table late_test (id int)"); });
    expect((await db.query<{ t: string | null }>("select to_regclass('late_test')::text as t")).rows[0].t).toBeNull();
  });
});
