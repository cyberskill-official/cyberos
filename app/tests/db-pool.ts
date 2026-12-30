// The remote mode's connections (tests/db.ts openRemote; staging-econnreset). The staging pooler drops a connection now and then, and
// one dropped connection failed a full run. What this file does about it, and what it does not:
//   - No statement of a test is ever sent again. When a connection breaks after a statement was sent, nobody knows if the server ran it.
//     A second run of a write can make a wrong result look right. That test fails, as before.
//   - Opening a connection is tried again when the connection breaks before the server is ready: no statement was sent.
//   - A connection that was idle for a second or more first answers `select 1`. When it is broken, the pool drops it and gives another
//     one, before the test's statement is sent.
//   - A connection that breaks while no statement runs does not stop the run: without a listener, Node ends the process with
//     "Uncaught Exception". The listener writes one warning. The pool drops an idle connection. A connection in use refuses its next
//     statement: a test that expects a refusal and does not name it can pass then, so read the warnings.
// The pool stays at eight connections: a race test of the owner lock (tests/api/owner_handover.test.ts) needs more than four at the
// same time, and it timed out with four.
import type { Pool, PoolClient, QueryResult } from "pg";

/** The most connections of one test file. */
export const REMOTE_POOL_MAX = 8;
export const CONNECT_ATTEMPTS = 3;
const IDLE_CHECK_MS = 1000;
const WAIT_MS = 250;

/** True when the connection broke. An error that the server sent, a refused or timed-out connection and a TLS refusal are not that. */
export function connectionBroke(e: unknown): boolean {
  if (!(e instanceof Error) || "severity" in e) return false;
  const code = (e as { code?: unknown }).code;
  return code === "ECONNRESET" || code === "EPIPE" || e.message === "Connection terminated unexpectedly";
}

export type RemoteConnections = {
  /** A ready connection. The caller releases it: with an error, the pool destroys it. */
  connect(): Promise<PoolClient>;
  /** One statement on a connection of its own. It is sent one time. */
  query(sql: string, params?: unknown[]): Promise<QueryResult>;
};

/** `ready` runs when a connection is open, before the caller gets it. When it throws, the caller gets the error and no connection: a test
 *  can reach its time limit while its connection opens (tests/running_test.ts). */
export function remoteConnections(pool: Pool, opts: { idleCheckMs?: number; waitMs?: number; ready?: () => unknown } = {}): RemoteConnections {
  const { idleCheckMs = IDLE_CHECK_MS, waitMs = WAIT_MS, ready } = opts;
  const releasedAt = new WeakMap<object, number>();
  const note = (what: string, e: unknown) => console.warn(`[remote database] ${what}: ${(e as { code?: string }).code ?? (e as Error).message}`);
  pool.on("error", () => { /* the listener of the connection wrote the warning; without this one, Node ends the process */ });
  pool.on("connect", (c) => {
    c.once("error", (e) => note("a connection broke", e));
    c.on("error", () => { /* pg can report one break two times: one warning is enough */ });
  });
  pool.on("release", (_e, c) => { releasedAt.set(c, Date.now()); });

  const connect = async (): Promise<PoolClient> => {
    for (let attempt = 1; ; attempt++) {
      let client: PoolClient | undefined;
      try {
        client = await pool.connect();
        const since = releasedAt.get(client);
        if (since !== undefined && Date.now() - since >= idleCheckMs) await client.query("select 1");
        ready?.();
        return client;
      } catch (e) {
        client?.release(e as Error);
        if (!connectionBroke(e) || attempt === CONNECT_ATTEMPTS) throw e;
        note(`a connection broke before a statement was sent; attempt ${attempt + 1} of ${CONNECT_ATTEMPTS}`, e);
        await new Promise((r) => setTimeout(r, waitMs * attempt));
      }
    }
  };
  return {
    connect,
    query: async (sql, params) => {
      const client = await connect();
      let failure: Error | undefined;
      try { return await client.query(sql, params as unknown[]); }
      catch (e) { failure = e as Error; throw e; }
      finally { client.release(failure); }   // a connection whose statement failed is destroyed, as pool.query does
    },
  };
}
