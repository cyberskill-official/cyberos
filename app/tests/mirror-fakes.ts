// In-memory stand-ins for the two stores of the attachment mirror (T-PLAN02-05; src/domain/mirror.ts): the Supabase bucket
// and the Blob store `cyberos-blob`, keyed by path, with the faults the parity sweeper must find (a missing, truncated or
// altered copy on either side, an orphan in the mirror), another writer landing between the sweeper's steps (beforeList,
// beforeWrite: run once), a store that stops answering (stalled paths, stallList) and a read that fails (failReads). No network: the real adapters (src/db/mirrorStores.ts) are verified
// against the real stores by the operator (runbook section 0).
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ExportStore } from "@/domain/export";
import type { Listed, MirrorStore } from "@/domain/mirror";
import type { Db } from "./db";

export class MemoryStore implements MirrorStore {
  readonly files = new Map<string, { bytes: Uint8Array; contentType: string }>();
  readonly writes: Array<{ path: string; overwrite: boolean }> = [];
  /** Each file's upload time (ms), as the Blob store lists it: the fake clock `clock` at the write, advanced by one second per write. */
  readonly uploaded = new Map<string, number>();
  clock = Date.UTC(2026, 0, 1);
  failWrites = false;
  beforeList?: () => Promise<void>;
  beforeWrite?: (path: string) => Promise<void>;
  readonly stalled = new Set<string>();
  readonly failReads = new Set<string>();
  stallList = false;
  async *list(prefix: string): AsyncIterable<Listed> {
    const hook = this.beforeList; this.beforeList = undefined; if (hook) await hook();
    if (this.stallList) await new Promise(() => undefined);
    for (const [path, f] of [...this.files].sort(([a], [b]) => (a < b ? -1 : 1))) if (path.startsWith(prefix)) yield { path, size: f.bytes.byteLength, uploaded_at: new Date(this.uploaded.get(path) ?? 0).toISOString() };
  }
  async read(path: string) {
    if (this.stalled.has(path)) await new Promise(() => undefined);
    if (this.failReads.has(path)) throw new Error("store unavailable (503)");
    const f = this.files.get(path); return f ? new Uint8Array(f.bytes) : null;
  }
  async write(path: string, bytes: Uint8Array, contentType: string, overwrite: boolean) {
    const hook = this.beforeWrite; this.beforeWrite = undefined; if (hook) await hook(path);
    if (this.failWrites) throw new Error("store unavailable");
    if (this.files.has(path) && !overwrite) throw new Error("This blob already exists");   // as @vercel/blob without allowOverwrite
    this.writes.push({ path, overwrite }); this.files.set(path, { bytes: new Uint8Array(bytes), contentType });
    this.uploaded.set(path, (this.clock += 1000));
  }
}

/** The same store for the logical export (T-PLAN02-06, src/domain/export.ts): delete as the real adapter, which refuses any path
 *  outside exports/ (src/db/mirrorStores.ts); every deleted path is recorded. */
export class MemoryExportStore extends MemoryStore implements ExportStore {
  readonly deleted: string[] = [];
  failDeletes = false;
  async delete(paths: string[]) {
    if (this.failDeletes) throw new Error("store unavailable");
    const outside = paths.find((p) => !p.startsWith("exports/")); if (outside) throw new Error(`refusing to delete ${outside}`);
    for (const p of paths) { this.deleted.push(p); this.files.delete(p); }
  }
}

/** supabase-js rpc over a PGlite database (named-notation call, as tests/api/_harness.ts), for the domain functions. */
/** A plain table read as supabase-js makes it (select of columns, `col::text` casts, order, gt, limit, range), enough for the GOD
 *  record's read (src/ops/godRecord.ts readGodRecordRows). `cap`: the most rows one request answers, as a PostgREST server's max-rows. */
export function plainRead(db: Db, opt: { cap?: number } = {}) {
  return (table: string) => {
    let cols = "*"; const order: string[] = []; let window = ""; const where: Array<[string, unknown, ">" | "="]> = [];
    const capped = (n: number) => (opt.cap !== undefined ? Math.min(n, opt.cap) : n);
    const b = {
      select: (c: string) => ((cols = c), b),
      // the table's column, as PostgREST orders it, never a `col::text` alias of the same name (which would order as text)
      order: (c: string, o?: { ascending?: boolean }) => (order.push(`"${table}"."${c}"${o?.ascending === false ? " desc" : ""}`), b),
      gt: (c: string, v: unknown) => (where.push([c, v, ">"]), b),
      eq: (c: string, v: unknown) => (where.push([c, v, "="]), b),
      maybeSingle: async () => { const r = await b; return { data: r.data?.[0] ?? null, error: r.error }; },
      limit: (n: number) => ((window = ` limit ${capped(n)}`), b),
      range: (from: number, to: number) => ((window = ` limit ${capped(to - from + 1)} offset ${from}`), b),
      then: <T,>(ok: (v: { data: unknown[] | null; error: { message: string } | null }) => T, bad?: (e: unknown) => T) => {
        const list = cols.split(",").map((c) => c.trim()).filter(Boolean).map((c) => {
          const m = /^(\w+)::(\w+)$/.exec(c);
          return c === "*" ? c : m ? `"${m[1]}"::${m[2]} as "${m[1]}"` : `"${c}"`;
        });
        const cond = where.length ? ` where ${where.map(([c, , op], i) => `"${c}" ${op} $${i + 1}`).join(" and ")}` : "";
        const lim = window || (opt.cap !== undefined ? ` limit ${opt.cap}` : "");
        const sql = `select ${list.join(", ")} from public."${table}"${cond}${order.length ? ` order by ${order.join(", ")}` : ""}${lim}`;
        return db.query<Record<string, unknown>>(sql, where.map(([, v]) => v)).then((r) => ok({ data: r.rows, error: null }), (e) => ok({ data: null, error: { message: (e as Error).message } })).catch(bad);
      },
    };
    return b;
  };
}

export function rpcClient(db: Db, opt: { cap?: number } = {}): SupabaseClient {
  return { from: plainRead(db, opt), rpc: async (fn: string, args: Record<string, unknown>) => {
    const keys = Object.keys(args);
    // a parameter of an array type gets the array, as PostgREST does; any other object is JSON (tests/api/_harness.ts does the same)
    const arrays = keys.some((k) => Array.isArray(args[k])) ? new Set((await db.query<{ n: string }>(
      `select a.n from pg_proc p, unnest(p.proargnames[1:p.pronargs], p.proargtypes::oid[]) a(n, t) join pg_type ty on ty.oid = a.t
        where p.proname = $1 and p.pronamespace = 'public'::regnamespace and ty.typcategory = 'A'`, [fn])).rows.map((x) => x.n)) : new Set<string>();
    const vals = keys.map((k) => { const v = args[k]; return arrays.has(k) ? v : v !== null && typeof v === "object" ? JSON.stringify(v) : v; });
    try { return { data: (await db.query<{ r: unknown }>(`select ${fn}(${keys.map((k, i) => `${k} => $${i + 1}`).join(", ")}) as r`, vals)).rows[0]?.r ?? null, error: null }; }
    catch (e) { return { data: null, error: { message: (e as Error).message } }; }
  } } as unknown as SupabaseClient;
}
