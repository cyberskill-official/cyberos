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
    expect(storageUnavailable({ name: "StorageApiError", status: 400 })).toBe(false);   // Storage answers "Object not found" with 400
    expect(storageUnavailable({ name: "StorageApiError", status: 404 })).toBe(false);
    expect(storageUnavailable({ message: "Object not found" } as { name?: string })).toBe(false);
    expect(storageUnavailable(null)).toBe(false);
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
