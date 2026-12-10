// The real stores of the attachment mirror (T-PLAN02-05; architecture section 4 step 2): the private Supabase bucket read
// with the service role, and the private Vercel Blob store `cyberos-blob` (region sin1, DEC-014/DEC-024) through @vercel/blob
// with the server-only read-write token (architecture section 1 "Blob token server-only"). Server code only; never imported
// by a page. The job logic and its tests use the interfaces in src/domain/mirror.ts, not this file.
import { del, get, list, put } from "@vercel/blob";
import type { SupabaseClient } from "@supabase/supabase-js";
import { EVIDENCE_BUCKET, storageUnavailable } from "@/domain/readpaths";
import { EXPORTS_PREFIX, exportWriteTimeoutMs, type ExportStore } from "@/domain/export";
import { MIRROR_CALL_TIMEOUT_MS, type Listed, type MirrorStore, type MirrorStores, type SourceStore } from "@/domain/mirror";

/** Every request to either store is aborted after MIRROR_CALL_TIMEOUT_MS, so a stalled connection is released (the sweep's own
 *  bound, in src/domain/mirror.ts, stops waiting at the same time, except at the deadline, when it stops first). */
const abort = () => AbortSignal.timeout(MIRROR_CALL_TIMEOUT_MS);

/** The Blob token is set (Vercel injects BLOB_READ_WRITE_TOKEN when the store is connected to the project). */
export const mirrorConfigured = (env: Record<string, string | undefined> = process.env) => Boolean(env.BLOB_READ_WRITE_TOKEN);

async function bytesOf(stream: ReadableStream<Uint8Array>): Promise<Uint8Array> {
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** The evidence bucket, listed recursively (Storage lists one folder level at a time; a folder entry has no id). */
export function supabaseSource(db: SupabaseClient, bucket = EVIDENCE_BUCKET): SourceStore {
  const store = db.storage.from(bucket);
  async function* walk(dir: string): AsyncIterable<Listed> {
    for (let offset = 0; ;) {
      const { data, error } = await store.list(dir, { limit: 1000, offset, sortBy: { column: "name", order: "asc" } }, { signal: abort() });
      if (error) throw new Error(`storage list ${dir}: ${error.message}`);
      for (const e of data ?? []) {
        const path = `${dir}/${e.name}`;
        if (e.id === null) yield* walk(path);
        else yield { path, size: Number((e.metadata as { size?: number } | null)?.size ?? -1) };
      }
      if (!data || data.length < 1000) return;
      offset += data.length;
    }
  }
  return {
    list: (prefix) => walk(prefix.replace(/\/+$/, "")),
    read: async (path) => {
      const { data, error } = await store.download(path, {}, { signal: abort() });
      // null only when the object is not there; a store that did not answer throws, so a copy stays pending and the sweep
      // records the read as unreadable, never as a lost source (REC-AUDIT-005 db-storage-ops-1#6)
      if (storageUnavailable(error)) throw new Error(`storage read ${path}: ${error!.message}`);
      return error || !data ? null : new Uint8Array(await data.arrayBuffer());
    },
  };
}

/** The private Blob store; pathnames are objects/<sha256>, written without a random suffix. */
export function vercelBlobMirror(token = process.env.BLOB_READ_WRITE_TOKEN): MirrorStore {
  if (!token) throw new Error("BLOB_READ_WRITE_TOKEN is not set (the cyberos-blob read-write token, server-only)");
  return {
    list: async function* (prefix) {
      for (let cursor: string | undefined; ;) {
        const page = await list({ prefix, cursor, limit: 1000, token, abortSignal: abort() });
        for (const b of page.blobs) yield { path: b.pathname, size: b.size, uploaded_at: new Date(b.uploadedAt).toISOString() };
        if (!page.hasMore || !page.cursor) return;
        cursor = page.cursor;
      }
    },
    read: async (path) => {
      const r = await get(path, { access: "private", useCache: false, token, abortSignal: abort() });
      return r && r.statusCode === 200 && r.stream ? bytesOf(r.stream) : null;
    },
    write: async (path, bytes, contentType, overwrite) => {
      await put(path, Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength), {
        access: "private", addRandomSuffix: false, allowOverwrite: overwrite, contentType, token, abortSignal: abort(),
        multipart: bytes.byteLength > 16 * 1024 * 1024,
      });
    },
  };
}

/** The same store for the 30-minute logical export (T-PLAN02-06, src/domain/export.ts), with delete for its retention. Delete
 *  refuses any path outside exports/ before calling the store: the mirror's objects and the journal heads are never deleted. */
export function vercelBlobExportStore(token = process.env.BLOB_READ_WRITE_TOKEN): ExportStore {
  const blob = vercelBlobMirror(token);
  return {
    list: (prefix) => blob.list(prefix),
    // a read-back of a large table file is aborted no sooner than its write would be (exportWriteTimeoutMs of the expected size)
    read: async (path, expectedBytes) => {
      const r = await get(path, { access: "private", useCache: false, token, abortSignal: AbortSignal.timeout(exportWriteTimeoutMs(expectedBytes ?? 0)) });
      return r && r.statusCode === 200 && r.stream ? bytesOf(r.stream) : null;
    },
    // a table file may be large: its request is aborted after exportWriteTimeoutMs(size), not the mirror's fixed per-call bound
    write: async (path, bytes, contentType, overwrite) => {
      await put(path, Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength), {
        access: "private", addRandomSuffix: false, allowOverwrite: overwrite, contentType, token,
        abortSignal: AbortSignal.timeout(exportWriteTimeoutMs(bytes.byteLength)), multipart: bytes.byteLength > 16 * 1024 * 1024,
      });
    },
    delete: async (paths) => {
      const outside = paths.find((p) => !p.startsWith(EXPORTS_PREFIX) || p.split("/").includes(".."));
      if (outside !== undefined) throw new Error(`refusing to delete ${outside}: the export deletes only under ${EXPORTS_PREFIX}`);
      for (let i = 0; i < paths.length; i += 100) await del(paths.slice(i, i + 100), { token, abortSignal: abort() });
    },
  };
}

export const mirrorStores = (db: SupabaseClient): MirrorStores => ({ source: supabaseSource(db), mirror: vercelBlobMirror() });
