// The remote mode's connections against a local server that breaks them (tests/db-pool.ts, staging-econnreset). The server speaks the
// few messages of the PostgreSQL protocol that a simple query needs, and it counts each statement it receives. No database is used.
import { createServer, type Server, type Socket } from "node:net";
import { afterEach, describe, expect, it, vi } from "vitest";
import { connectPool } from "../scripts/pg-connect.mjs";
import { CONNECT_ATTEMPTS, connectionBroke, REMOTE_POOL_MAX, remoteConnections } from "./db-pool";

const msg = (type: string, body: Buffer) => { const h = Buffer.alloc(5); h.write(type); h.writeInt32BE(body.length + 4, 1); return Buffer.concat([h, body]); };
const text = (s: string) => Buffer.from(`${s}\0`);
const READY = msg("Z", Buffer.from("I"));
const AUTH_OK = msg("R", Buffer.alloc(4));
const answer = Buffer.concat([msg("C", text("SELECT 0")), READY]);
const failure = (code: string) => msg("E", Buffer.concat([text("SFATAL"), text("VFATAL"), text(`C${code}`), text("Mrefused by the server"), Buffer.from([0])]));

/** `onOpen(n)` says what connection n gets, and `onStatement` what a statement gets: "ok", "break", or an SQLSTATE of the server. */
type Plan = { onOpen?: (n: number) => string; onStatement?: (sql: string, connection: number) => string };
let server: Server | undefined; let end: (() => Promise<void>) | undefined;
afterEach(async () => { await end?.(); end = undefined; await new Promise((r) => (server ? server.close(r) : r(null))); server = undefined; vi.restoreAllMocks(); });

async function setup(plan: Plan, opts: { idleCheckMs?: number; ready?: () => unknown } = {}) {
  const statements: string[] = [], sockets: Socket[] = [];
  server = createServer((s) => {
    const n = sockets.push(s); let buf = Buffer.alloc(0), started = false;
    s.on("error", () => {});
    s.on("data", (d) => {
      buf = Buffer.concat([buf, d]);
      for (;;) {
        const at = started ? 1 : 0;
        if (buf.length < at + 4 || buf.length < at + buf.readInt32BE(at)) return;
        const size = at + buf.readInt32BE(at), m = buf.subarray(0, size); buf = buf.subarray(size);
        if (!started) {
          started = true; const p = plan.onOpen?.(n) ?? "ok";
          if (p === "break") { s.resetAndDestroy(); return; }
          s.write(p === "ok" ? Buffer.concat([AUTH_OK, READY]) : failure(p));
        } else if (m.toString("latin1", 0, 1) === "Q") {
          const sql = m.toString("utf8", 5, size - 1); statements.push(sql);
          const p = plan.onStatement?.(sql, n) ?? "ok";
          if (p === "break") { s.resetAndDestroy(); return; }
          s.write(p === "ok" ? answer : Buffer.concat([failure(p), READY]));
        }
      }
    });
  });
  await new Promise<void>((r) => server!.listen(0, "127.0.0.1", r));
  const { port } = server.address() as { port: number };
  const pool = connectPool(`postgres://tester@127.0.0.1:${port}/none`, { max: REMOTE_POOL_MAX });
  end = async () => { await pool.end(); for (const s of sockets) s.destroy(); };
  const warned = vi.spyOn(console, "warn").mockImplementation(() => {});
  return { db: remoteConnections(pool, { waitMs: 1, ...opts }), pool, statements, sockets, warned };
}
const caught = (p: Promise<unknown>) => p.then(() => null, (e: unknown) => e as Error & { code?: string });
const until = async (ok: () => boolean) => { for (let i = 0; !ok(); i++) { if (i > 200) throw new Error("not reached"); await new Promise((r) => setTimeout(r, 5)); } };

describe("the remote connections when the server breaks them", () => {
  it("a connection that breaks before the server is ready is opened again, and the statement is sent one time", async () => {
    const t = await setup({ onOpen: (n) => (n < CONNECT_ATTEMPTS ? "break" : "ok") });
    await t.db.query("insert into t values (1)");
    expect(t.statements).toEqual(["insert into t values (1)"]); expect(t.sockets).toHaveLength(CONNECT_ATTEMPTS);
    expect(t.warned).toHaveBeenCalledTimes(CONNECT_ATTEMPTS - 1);
  });
  it("it stops after the last attempt and gives the error", async () => {
    const t = await setup({ onOpen: () => "break" });
    const e = await caught(t.db.query("select 2"));
    expect(connectionBroke(e)).toBe(true); expect(t.sockets).toHaveLength(CONNECT_ATTEMPTS); expect(t.statements).toEqual([]);
  });
  it("a caller that is refused when its connection is open gets no connection, and its statement is not sent", async () => {
    let refuse = true;
    const t = await setup({}, { ready: () => { if (refuse) throw new Error("too late"); } });
    expect((await caught(t.db.query("select 2")))?.message).toBe("too late"); expect((await caught(t.db.connect()))?.message).toBe("too late");
    expect(t.statements).toEqual([]); refuse = false;
    await t.db.query("select 3"); expect(t.statements).toEqual(["select 3"]); expect(t.pool.totalCount).toBe(1);
  });
  it("a refusal that the server sends is an answer: no second attempt", async () => {
    const t = await setup({ onOpen: () => "53300" });   // too many connections
    expect((await caught(t.db.query("select 2")))?.code).toBe("53300"); expect(t.sockets).toHaveLength(1);
  });
  it("a statement that was sent is never sent again, a read or a write, and the next statement gets another connection", async () => {
    const t = await setup({ onStatement: (sql) => (sql.includes("broken") ? "break" : "ok") });
    for (const sql of ["insert into broken values (1)", "select broken"]) {
      expect(connectionBroke(await caught(t.db.query(sql))), sql).toBe(true);
      expect(t.statements.filter((s) => s === sql), sql).toHaveLength(1);
    }
    await t.db.query("select 3"); expect(t.statements.at(-1)).toBe("select 3"); expect(t.sockets).toHaveLength(3);
  });
  it("an error of a statement reaches the test as it is", async () => {
    const t = await setup({ onStatement: () => "22012" });
    expect((await caught(t.db.query("select 1/0")))?.code).toBe("22012"); expect(t.statements).toHaveLength(1);
    // the connection of the failed statement is destroyed: it could hold an open transaction or a role
    await caught(t.db.query("select 3")); expect(t.sockets).toHaveLength(2);
  });
  it("an idle connection answers a check first; a broken one is replaced before the test's statement is sent", async () => {
    const t = await setup({ onStatement: (sql, n) => (sql === "select 1" && n === 1 ? "break" : "ok") }, { idleCheckMs: 0 });
    await t.db.query("select 2"); await t.db.query("insert into t values (1)");
    expect(t.statements).toEqual(["select 2", "select 1", "insert into t values (1)"]); expect(t.sockets).toHaveLength(2);
  });
  it("a connection in steady use has no check", async () => {
    const t = await setup({}, { idleCheckMs: 60_000 });
    await t.db.query("select 2"); await t.db.query("select 3");
    expect(t.statements).toEqual(["select 2", "select 3"]); expect(t.sockets).toHaveLength(1);
  });
  it("an idle connection that the server breaks does not stop the run", async () => {
    const t = await setup({}, { idleCheckMs: 60_000 });
    await t.db.query("select 2"); t.sockets[0].resetAndDestroy();
    await until(() => t.pool.totalCount === 0);
    expect(t.warned).toHaveBeenCalledTimes(1);
    await t.db.query("select 3"); expect(t.statements).toEqual(["select 2", "select 3"]);
  });
  it("a pinned connection that breaks between two statements does not stop the run, and its next statement fails", async () => {
    const t = await setup({});
    const c = await t.db.connect(); await c.query("begin");
    const broke = new Promise((r) => c.once("end", r)); t.sockets[0].resetAndDestroy(); await broke;
    expect(await caught(c.query("insert into t values (1)"))).toBeInstanceOf(Error);
    expect(t.warned).toHaveBeenCalledTimes(1);   // the one sign of the break when a test expects a refusal and does not name it
    c.release(true); expect(t.statements).toEqual(["begin"]);
  });
});
