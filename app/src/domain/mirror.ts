// Attachment mirror (T-PLAN02-05; architecture section 4 step 2; plan section 3 attachments; ADR-004; runbook sections 0 and 4):
// every bound object is copied from the private Supabase bucket to the private Blob store `cyberos-blob` at objects/<sha256>
// (copy-on-bind), and an hourly sweeper lists both sides, compares the listings and the SHA-256 of the bytes, repairs the mirror
// from a verified source and records a parity report (migration 0089). The stores sit behind two small interfaces, so the
// tests run the same code against in-memory stores with synthetic objects; the real adapters are src/db/mirrorStores.ts.
// The mirror is append-only: nothing here deletes, and a bad source is reported for the runbook's section 4 by-hash
// rehydration, never written back automatically (the bucket is write-once, upsert false).
import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Alert } from "@/ops/alerts";
import { DomainError, fromPostgres } from "./errors";

export const MIRROR_STORE = "cyberos-blob";
export const MIRROR_PREFIX = "objects/";
export const SOURCE_PREFIX = "evidence/";
/** Bytes the sweeper reads to re-hash objects already mirrored, per run; the rest rotate into later runs (hash_cursor). */
export const DEFAULT_HASH_BUDGET_BYTES = 2 * 1024 * 1024 * 1024;
export const mirrorPath = (sha256: string) => `${MIRROR_PREFIX}${sha256}`;

export type Listed = { path: string; size: number };
/** The Supabase bucket side: read-only to the mirror job. */
export interface SourceStore { list(prefix: string): AsyncIterable<Listed>; read(path: string): Promise<Uint8Array | null> }
/** The Blob side: written only at objects/<sha256>, replaced only when its bytes are wrong. */
export interface MirrorStore extends SourceStore { write(path: string, bytes: Uint8Array, contentType: string, overwrite: boolean): Promise<void> }
export type MirrorStores = { source: SourceStore; mirror: MirrorStore };

export type MirrorStatus = "pending" | "mirrored" | "failed";
export type ObjectRow = { sha256: string; size_bytes: number; mime: string; storage_path: string; mirror_status: MirrorStatus };
export type Mismatch = { sha256: string; side: "source" | "mirror"; kind: "missing" | "size" | "hash"; detail: string; repaired: boolean };
export type ParityReport = {
  schema: "mirror-parity/1"; started_at: string; finished_at: string; store: string;
  source: { prefix: string; listed: number }; mirror: { prefix: string; listed: number };
  objects: number; parity: boolean; unresolved: number; hash_cursor: string | null;
  counts: { ok: number; hash_verified: number; unverified: number; repaired: number; repair_failed: number;
            missing_in_mirror: number; mirror_mismatch: number; missing_in_source: number; source_mismatch: number; orphans_in_mirror: number };
  mismatches: Mismatch[]; orphans: string[];
};

async function call<T>(db: SupabaseClient, fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await db.rpc(fn, args);
  if (error) throw fromPostgres(error);
  return data as T;
}
const sha256Of = (b: Uint8Array) => createHash("sha256").update(b).digest("hex");
const PAGE = 500;

/** Every object the database says must be mirrored, in sha256 order (tombstoned bindings included: the mirror is append-only). */
export async function objectsToMirror(db: SupabaseClient): Promise<ObjectRow[]> {
  const all: ObjectRow[] = [];
  for (let after: string | null = null; ;) {
    const page: ObjectRow[] = await call<ObjectRow[]>(db, "mirror_objects", { p_after: after, p_limit: PAGE, p_only: null });
    all.push(...page.map((r) => ({ ...r, size_bytes: Number(r.size_bytes) })));
    if (page.length < PAGE) return all;
    after = page[page.length - 1].sha256;
  }
}

async function setStatus(db: SupabaseClient, row: ObjectRow, status: "mirrored" | "failed", detail: string) {
  if (row.mirror_status === status) return;
  await call(db, "record_object_mirror", { p_sha: row.sha256, p_status: status, p_detail: detail });
  row.mirror_status = status;
}

/** Copy one object's verified source bytes to the mirror. `source` may carry bytes already read (and the mirror's state, when known). */
async function copy(stores: MirrorStores, row: ObjectRow, o: { source?: Uint8Array | null; mirrorPresent: boolean }): Promise<{ ok: boolean; detail: string }> {
  const src = o.source !== undefined ? o.source : await stores.source.read(row.storage_path);
  if (!src) return { ok: false, detail: `source object missing at ${row.storage_path}` };
  if (src.byteLength !== row.size_bytes || sha256Of(src) !== row.sha256) return { ok: false, detail: `source bytes at ${row.storage_path} do not match the recorded length and SHA-256` };
  try { await stores.mirror.write(mirrorPath(row.sha256), src, row.mime, o.mirrorPresent); }
  catch (e) { return { ok: false, detail: `mirror write failed: ${(e as Error).message}`.slice(0, 1000) }; }
  return { ok: true, detail: o.mirrorPresent ? "mirror copy replaced from the verified source" : "copied from the verified source" };
}

/** Copy-on-bind: mirror one bound object now. A copy already present with the right bytes is kept. Idempotent. */
export async function mirrorObject(db: SupabaseClient, stores: MirrorStores, sha256: string): Promise<{ sha256: string; mirror_status: MirrorStatus; action: "present" | "copied" | "replaced" | "failed"; detail?: string }> {
  await call(db, "maintenance_guard", {});
  const [row] = await call<ObjectRow[]>(db, "mirror_objects", { p_after: null, p_limit: 1, p_only: sha256 });
  if (!row) throw new DomainError("NOT_FOUND", `no object ${sha256}`);
  row.size_bytes = Number(row.size_bytes);
  const existing = await stores.mirror.read(mirrorPath(sha256));
  if (existing && existing.byteLength === row.size_bytes && sha256Of(existing) === sha256) {
    await setStatus(db, row, "mirrored", "mirror copy present and its SHA-256 verified");
    return { sha256, mirror_status: row.mirror_status, action: "present" };
  }
  const r = await copy(stores, row, { mirrorPresent: existing !== null });
  await setStatus(db, row, r.ok ? "mirrored" : "failed", r.detail);
  return { sha256, mirror_status: row.mirror_status, action: r.ok ? (existing ? "replaced" : "copied") : "failed", ...(r.ok ? {} : { detail: r.detail }) };
}

async function listAll(store: SourceStore, prefix: string): Promise<Map<string, number>> {
  const m = new Map<string, number>();
  for await (const e of store.list(prefix)) m.set(e.path, e.size);
  return m;
}

const LISTED = 20;   // findings named in an alert; the full list is in the report and mirror_parity_runs
/** The operators' alert for a sweep that left findings unresolved (a lost or altered source object, a mirror copy not repaired,
 *  an orphan), or null when everything is resolved. runbook sections 1 and 4. */
export function parityAlert(r: ParityReport): Alert | null {
  if (r.unresolved === 0 && r.counts.repair_failed === 0) return null;
  const open = r.mismatches.filter((m) => !m.repaired);
  return { source: "mirror-sweeper", severity: "critical", at: r.finished_at,
    summary: `${r.unresolved} unresolved finding${r.unresolved === 1 ? "" : "s"} in the mirror parity sweep (runbook section 4)`,
    details: { started_at: r.started_at, unresolved: r.unresolved, counts: r.counts, mismatches: open.slice(0, LISTED), orphans: r.orphans.slice(0, LISTED),
      ...(open.length > LISTED || r.orphans.length > LISTED ? { more: "see mirror_parity_runs" } : {}) } };
}
/** The operators' alert for a sweep that could not run (a store or the database failing). */
export function sweepFailedAlert(e: unknown, at: string): Alert {
  return { source: "mirror-sweeper", severity: "critical", at, summary: "the mirror parity sweep could not run",
    details: { error: (e instanceof Error ? e.message : String(e)).slice(0, 1000) } };
}

/** The hourly parity sweep. Lists both sides; compares each object's presence and size on both; re-hashes the bytes of every
 *  object not yet mirrored and, within `hashBudgetBytes`, of mirrored ones in a rotation that resumes after the previous run's
 *  cursor; repairs a missing or wrong mirror copy from a verified source; records status moves and the report (0089). */
export async function sweepMirror(db: SupabaseClient, stores: MirrorStores, opts: { hashBudgetBytes?: number; now?: () => Date } = {}): Promise<ParityReport> {
  const now = opts.now ?? (() => new Date()); const budget = opts.hashBudgetBytes ?? DEFAULT_HASH_BUDGET_BYTES;
  await call(db, "maintenance_guard", {});   // recovery in progress: the sweeper is refused too (runbook section 1 step 3)
  const started = now().toISOString();
  const rows = await objectsToMirror(db);
  const last = await call<{ hash_cursor: string | null } | null>(db, "mirror_parity_last", {});
  const [sourceList, mirrorList] = await Promise.all([listAll(stores.source, SOURCE_PREFIX), listAll(stores.mirror, MIRROR_PREFIX)]);

  const mismatches: Mismatch[] = [];
  const add = (row: ObjectRow, side: Mismatch["side"], kind: Mismatch["kind"], detail: string) => {
    const m = { sha256: row.sha256, side, kind, detail, repaired: false }; mismatches.push(m); return m;
  };
  // 1. listings: presence and size on each side, for every object
  const listed = new Map<string, { source: boolean; mirror: boolean }>();
  for (const row of rows) {
    const s = sourceList.get(row.storage_path); const m = mirrorList.get(mirrorPath(row.sha256));
    if (s === undefined) add(row, "source", "missing", `not listed at ${row.storage_path}`);
    else if (s !== row.size_bytes) add(row, "source", "size", `listed with ${s} bytes, recorded ${row.size_bytes}`);
    if (m === undefined) add(row, "mirror", "missing", `not listed at ${mirrorPath(row.sha256)}`);
    else if (m !== row.size_bytes) add(row, "mirror", "size", `listed with ${m} bytes, recorded ${row.size_bytes}`);
    listed.set(row.sha256, { source: s === row.size_bytes, mirror: m === row.size_bytes });
  }
  const known = new Set(rows.map((r) => mirrorPath(r.sha256)));
  const orphans = [...mirrorList.keys()].filter((p) => !known.has(p)).sort();

  // 2. hashes: objects not yet mirrored always; mirrored ones in rotation from the cursor while the budget lasts
  const cursor = last?.hash_cursor ?? null;
  const mirrored = rows.filter((r) => r.mirror_status === "mirrored");
  const start = cursor ? Math.max(0, mirrored.findIndex((r) => r.sha256 > cursor)) : 0;
  const rotation = [...mirrored.slice(start), ...mirrored.slice(0, start)];
  const toHash = new Set(rows.filter((r) => r.mirror_status !== "mirrored").map((r) => r.sha256));
  let spent = 0; let nextCursor: string | null = null; let rotated = 0;
  for (const r of rotation) {
    if (spent + 2 * r.size_bytes > budget) break;
    toHash.add(r.sha256); spent += 2 * r.size_bytes; nextCursor = r.sha256; rotated++;
  }
  if (rotated === 0) nextCursor = cursor;   // nothing fitted: the next run resumes at the same place
  else if (rotated === rotation.length) nextCursor = null;   // the whole rotation fitted: the next run starts over

  let hashVerified = 0; let unverified = 0; let ok = 0; let repaired = 0; let repairFailed = 0;
  for (const row of rows) {
    const l = listed.get(row.sha256)!;
    let source: Uint8Array | null | undefined; let mirrorGood = false; let mirrorBad = !l.mirror;
    if (toHash.has(row.sha256)) {
      if (l.source) {
        source = await stores.source.read(row.storage_path);
        if (!source || source.byteLength !== row.size_bytes || sha256Of(source) !== row.sha256) add(row, "source", "hash", `bytes at ${row.storage_path} do not hash to the object's SHA-256`);
      }
      if (l.mirror) {
        const m = await stores.mirror.read(mirrorPath(row.sha256));
        mirrorGood = !!m && m.byteLength === row.size_bytes && sha256Of(m) === row.sha256;
        if (!mirrorGood) { mirrorBad = true; add(row, "mirror", "hash", `bytes at ${mirrorPath(row.sha256)} do not hash to the object's SHA-256`); }
      }
      if (l.source && l.mirror) hashVerified++;
    } else unverified++;

    if (mirrorBad) {   // 3. repair the mirror from a verified source; a failure leaves the status failed with its reason
      const r = await copy(stores, row, { source, mirrorPresent: mirrorList.has(mirrorPath(row.sha256)) });   // copy re-verifies the source
      for (const m of mismatches) if (m.sha256 === row.sha256 && m.side === "mirror") m.repaired = r.ok;
      if (r.ok) repaired++; else repairFailed++;
      await setStatus(db, row, r.ok ? "mirrored" : "failed", `sweeper: ${r.detail}`);
    } else if (mirrorGood) await setStatus(db, row, "mirrored", "sweeper: mirror copy listed and its SHA-256 verified");
    if (!mismatches.some((m) => m.sha256 === row.sha256)) ok++;
  }

  const count = (side: Mismatch["side"], missing: boolean) => mismatches.filter((m) => m.side === side && (m.kind === "missing") === missing).length;
  const unresolvedCount = mismatches.filter((m) => !m.repaired).length + orphans.length;
  const report: ParityReport = {
    schema: "mirror-parity/1", started_at: started, finished_at: now().toISOString(), store: MIRROR_STORE,
    source: { prefix: SOURCE_PREFIX, listed: sourceList.size }, mirror: { prefix: MIRROR_PREFIX, listed: mirrorList.size },
    objects: rows.length, parity: mismatches.length === 0 && orphans.length === 0, unresolved: unresolvedCount, hash_cursor: nextCursor,
    counts: { ok, hash_verified: hashVerified, unverified, repaired, repair_failed: repairFailed,
              missing_in_mirror: count("mirror", true), mirror_mismatch: count("mirror", false),
              missing_in_source: count("source", true), source_mismatch: count("source", false), orphans_in_mirror: orphans.length },
    mismatches, orphans,
  };
  await call(db, "record_mirror_parity", { p_report: report });
  return report;
}
