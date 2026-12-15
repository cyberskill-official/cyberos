// REC-AUDIT-005 db-storage-ops-1#6 (architecture section 4 step 2; spec section 7): a read of the evidence bucket has three outcomes
// (bytes, absent, the store failing) but the Supabase adapter returned null for any error, so a storage outage read as "source
// object missing": copy-on-bind marked the object failed with that reason in the permanent log, and the sweep raised the alert for
// a lost source. supabaseSource.read now returns null only for an answer that the object is not there, and throws when the store
// did not answer (a network failure, an abort or timeout: storage-js's StorageUnknownError) or answered a server error (5xx).
// copy-on-bind then throws and leaves the status pending (the bind route logs it; the sweeper retries), and the sweep records the
// read as unreadable (tests/mirror.test.ts).
import { describe, it, expect } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { open, seed, U } from "./db";
import { MemoryStore, rpcClient } from "./mirror-fakes";
import { supabaseSource } from "@/db/mirrorStores";
import { mirrorObject } from "@/domain/mirror";
import { storageUnavailable } from "@/domain/readpaths";

const answering = (error: Record<string, unknown> | null, bytes = new Uint8Array([1, 2, 3])) => ({
  storage: { from: () => ({ download: async () => (error ? { data: null, error } : { data: new Blob([bytes]), error: null }) }) },
}) as unknown as SupabaseClient;

describe("the evidence bucket read tells absent from unavailable (db-storage-ops-1#6)", () => {
  it("storageUnavailable: no answer or a 5xx is unavailable; a 4xx or a plain message is the object not being there", () => {
    expect(storageUnavailable({ name: "StorageUnknownError" })).toBe(true);
    expect(storageUnavailable({ name: "StorageApiError", status: 503 })).toBe(true);
    expect(storageUnavailable({ name: "StorageApiError", status: 400, message: "Object not found" })).toBe(false);   // Storage answers a missing object with 400
    expect(storageUnavailable({ name: "StorageApiError", status: 404 })).toBe(false);
    // a missing object named only by its statusCode, with another message (sm-mediums-a-review-lows N4); a missing bucket stays unavailable
    expect(storageUnavailable({ name: "StorageApiError", status: 400, statusCode: "404", message: "not there" })).toBe(false);
    expect(storageUnavailable({ name: "StorageApiError", status: 400, statusCode: "404", message: "Bucket not found" })).toBe(true);
    expect(storageUnavailable({ message: "Object not found" })).toBe(true);   // no status: storage-js gave no answer of the store's
    expect(storageUnavailable(null)).toBe(false);
  });
  // review round 1: every 4xx read as the object not being there, so a wrong service key (401, 403) or a wrong bucket (400 "Bucket
  // not found") logged "source object missing". Absent is now a 404, or the 400 Storage answers a missing object with; storage-js
  // 2.117.2 builds it as StorageApiError(message, status, statusCode = body.statusCode || body.code || status, code = body.code).
  const missingObject = { name: "StorageApiError", status: 400, statusCode: "404", code: "NoSuchKey", message: "Object not found" };
  it("only a missing object reads as absent: a wrong key or a wrong bucket throws as unavailable", async () => {
    const read = (error: Record<string, unknown>) => supabaseSource(answering(error)).read("evidence/p/a");
    expect(await read(missingObject)).toBeNull();
    expect(await read({ name: "StorageApiError", status: 400, statusCode: "404", message: "Object not found" })).toBeNull();
    expect(await read({ name: "StorageApiError", status: 404, statusCode: "404", message: "Object not found" })).toBeNull();
    await expect(read({ name: "StorageApiError", status: 401, statusCode: "401", message: "Invalid Compact JWS" })).rejects.toThrow(/storage read evidence\/p\/a: Invalid Compact JWS/);
    await expect(read({ name: "StorageApiError", status: 403, statusCode: "403", message: "new row violates row-level security policy" })).rejects.toThrow(/row-level security/);
    await expect(read({ name: "StorageApiError", status: 400, statusCode: "404", code: "NoSuchBucket", message: "Bucket not found" })).rejects.toThrow(/Bucket not found/);
    await expect(read({ name: "StorageApiError", status: 404, statusCode: "404", message: "Bucket not found" })).rejects.toThrow(/Bucket not found/);
    await expect(read({ name: "StorageApiError", status: 400, statusCode: "400", message: "Invalid key" })).rejects.toThrow(/Invalid key/);
  });
  it("supabaseSource.read: bytes, null for an absent object, and a throw when the store did not answer", async () => {
    expect(await supabaseSource(answering(null)).read("evidence/p/a")).toEqual(new Uint8Array([1, 2, 3]));
    expect(await supabaseSource(answering({ name: "StorageApiError", status: 400, message: "Object not found" })).read("evidence/p/a")).toBeNull();
    await expect(supabaseSource(answering({ name: "StorageUnknownError", message: "fetch failed" })).read("evidence/p/a")).rejects.toThrow(/storage read evidence\/p\/a: fetch failed/);
    await expect(supabaseSource(answering({ name: "StorageApiError", status: 503, message: "Service Unavailable" })).read("evidence/p/a")).rejects.toThrow(/Service Unavailable/);
  });
  it("copy-on-bind with a source the store cannot read throws and leaves the object pending, never failed as missing", async () => {
    const db = await open(); const { project } = await seed(db);
    const s = "a".repeat(64), path = `evidence/${project}/${s}/x`;
    await db.query(`insert into objects (sha256, size_bytes, mime, storage_path, created_by) values ($1, 3, 'text/plain', $2, $3)`, [s, path, U.stephen]);
    const source = new MemoryStore(); source.failReads.add(path);
    await expect(mirrorObject(rpcClient(db), { source, mirror: new MemoryStore() }, s)).rejects.toThrow(/store unavailable/);
    expect((await db.query<{ mirror_status: string }>(`select mirror_status from objects where sha256 = $1`, [s])).rows[0].mirror_status).toBe("pending");
    expect((await db.query(`select 1 from object_mirror_log where sha256 = $1`, [s])).rows).toEqual([]);
  });
});
