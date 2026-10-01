// Route-level harness: the real route handlers run with `@/db/server` replaced by a PGlite-backed client, so the
// handlers' validation, transition calls and HTTP status mapping are checked against the real migrations.
// Replaces: Supabase session cookie (actor is set per test), supabase-js rpc (named-notation call into PGlite),
// Storage signed URLs (a fake URL carrying the path and TTL), and the small `from(...)` reads used by pages.
import type { PGlite } from "@electric-sql/pglite";
import { open, seed, U } from "../db";

export const state: { db: PGlite | null; actor: string | null; project: string } = { db: null, actor: null, project: "" };

function fakeClient() {
  return {
    rpc: async (fn: string, args: Record<string, unknown>) => {
      const keys = Object.keys(args);
      const sql = `select ${fn}(${keys.map((k, i) => `${k} => $${i + 1}`).join(", ")}) as r`;
      const vals = keys.map((k) => { const v = args[k]; return v !== null && typeof v === "object" ? JSON.stringify(v) : v; });
      try { const r = await state.db!.query<{ r: unknown }>(sql, vals); return { data: r.rows[0]?.r ?? null, error: null }; }
      catch (e) { return { data: null, error: { message: (e as Error).message } }; }
    },
    storage: { from: (bucket: string) => ({ createSignedUrl: async (path: string, ttl: number) => ({ data: { signedUrl: `https://storage.test/${bucket}/${path}?ttl=${ttl}` }, error: null }) }) },
    from: (table: string) => ({ upsert: async () => ({ error: null }), select: () => ({ eq: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null }) }), maybeSingle: async () => ({ data: null }) }) }), _table: table }),
  };
}
/** Pass to vi.mock("@/db/server", serverMock) in each test file (vi.mock is hoisted per test file). */
export const serverMock = () => ({
  currentUserId: async () => state.actor,
  transitionClient: () => fakeClient(),
  sessionClient: async () => fakeClient(),
  authClient: async () => fakeClient(),
});

export async function boot() { state.db = await open(); ({ project: state.project } = await seed(state.db)); state.actor = U.stephen; }
export const as = (id: string | null) => { state.actor = id; };
export const req = (method: string, body?: unknown, url = "http://test.local/x") =>
  new Request(url, { method, headers: { "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
export const ctx = <T extends Record<string, string>>(params: T) => ({ params: Promise.resolve(params) });
export async function res(r: Response | Promise<Response>) { const x = await r; let body: any = null; try { body = await x.json(); } catch { /* none */ } return { status: x.status, body }; }
