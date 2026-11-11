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
  failWrites = false;
  beforeList?: () => Promise<void>;
  beforeWrite?: (path: string) => Promise<void>;
  readonly stalled = new Set<string>();
  readonly failReads = new Set<string>();
  stallList = false;
  async *list(prefix: string): AsyncIterable<Listed> {
    const hook = this.beforeList; this.beforeList = undefined; if (hook) await hook();
    if (this.stallList) await new Promise(() => undefined);
    for (const [path, f] of [...this.files].sort(([a], [b]) => (a < b ? -1 : 1))) if (path.startsWith(prefix)) yield { path, size: f.bytes.byteLength };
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
export function rpcClient(db: Db): SupabaseClient {
  return { rpc: async (fn: string, args: Record<string, unknown>) => {
    const keys = Object.keys(args);
    const vals = keys.map((k) => { const v = args[k]; return v !== null && typeof v === "object" ? JSON.stringify(v) : v; });
    try { return { data: (await db.query<{ r: unknown }>(`select ${fn}(${keys.map((k, i) => `${k} => $${i + 1}`).join(", ")}) as r`, vals)).rows[0]?.r ?? null, error: null }; }
    catch (e) { return { data: null, error: { message: (e as Error).message } }; }
  } } as unknown as SupabaseClient;
}
