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
import type { MirrorStatus } from "./valueSets";

export const MIRROR_STORE = "cyberos-blob";
export const MIRROR_PREFIX = "objects/";
export const SOURCE_PREFIX = "evidence/";
/** Bytes the sweeper reads to re-hash objects already mirrored, per run; the rest rotate into later runs (hash_cursor). */
export const DEFAULT_HASH_BUDGET_BYTES = 2 * 1024 * 1024 * 1024;
export const mirrorPath = (sha256: string) => `${MIRROR_PREFIX}${sha256}`;
/** The sweep's own deadline, below the route's 800 s function limit, so a slow run still records its report and alerts. */
export const MIRROR_SWEEP_DEADLINE_MS = 700_000;
/** The longest one store call (a list page, a read, a write) may take; the real adapters also abort it (src/db/mirrorStores.ts). */
export const MIRROR_CALL_TIMEOUT_MS = 120_000;

/** A listed object; `uploaded_at` its upload time when the store gives one (the GOD record's receipts, revision v0.26.4 readings 7 and 8). */
export type Listed = { path: string; size: number; uploaded_at?: string };
/** The Supabase bucket side: read-only to the mirror job. */
export interface SourceStore { list(prefix: string): AsyncIterable<Listed>; read(path: string): Promise<Uint8Array | null> }
/** The Blob side: written only at objects/<sha256>, replaced only when its bytes are wrong. */
export interface MirrorStore extends SourceStore { write(path: string, bytes: Uint8Array, contentType: string, overwrite: boolean): Promise<void> }
export type MirrorStores = { source: SourceStore; mirror: MirrorStore };

export type { MirrorStatus };
export type ObjectRow = { sha256: string; size_bytes: number; mime: string; storage_path: string; mirror_status: MirrorStatus };
/** "unreadable": a read of that side failed or did not answer in time; the object is neither judged nor repaired that run. */
export type Mismatch = { sha256: string; side: "source" | "mirror"; kind: "missing" | "size" | "hash" | "unreadable"; detail: string; repaired: boolean };
export type ParityReport = {
  schema: "mirror-parity/1"; started_at: string; finished_at: string; store: string;
  source: { prefix: string; listed: number }; mirror: { prefix: string; listed: number };
  objects: number; parity: boolean; unresolved: number; hash_cursor: string | null;
  /** Set when the sweep stopped at its deadline, or because a store's listing failed: `unchecked` objects were not reached
   *  (counted in `unverified`), with the mirror copies not yet re-checked as orphans (not counted in `unverified`). A listing stop also has `error`, and the sweep then throws after it records the report. */
  stopped?: "deadline" | "listing"; unchecked?: number; error?: string;
  counts: { ok: number; hash_verified: number; unverified: number; repaired: number; repair_failed: number;
            missing_in_mirror: number; mirror_mismatch: number; mirror_unreadable: number;
            missing_in_source: number; source_mismatch: number; source_unreadable: number; orphans_in_mirror: number };
  mismatches: Mismatch[]; orphans: string[];
  /** The identity whose run_job act started the sweep, recorded in mirror_parity_runs.started_by; absent for the scheduler (ADR-016
   *  point 1a; T-GOD02-04a). Its alert names it. */
  started_by?: string;
};

/** The longest one database call of the mirror (an RPC) may take (pr351-review-lows L-3): supabase-js sets no timeout, so a call
 *  that does not answer would hold the sweep past its deadline and the route's limit, with no report and no alert. */
export const MIRROR_DB_CALL_TIMEOUT_MS = 30_000;
async function call<T>(db: SupabaseClient, fn: string, args: Record<string, unknown>, timeoutMs = MIRROR_DB_CALL_TIMEOUT_MS): Promise<T> {
  const q = db.rpc(fn, args) as unknown as PromiseLike<{ data: unknown; error: Parameters<typeof fromPostgres>[0] | null }> & { abortSignal?: (s: AbortSignal) => unknown };
  // the real client aborts the request; the timer also ends the wait when a client has no abortSignal
  const pending = (typeof q.abortSignal === "function" ? q.abortSignal(AbortSignal.timeout(timeoutMs)) : q) as typeof q;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const limit = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error(`mirror: the database call ${fn} did not answer within ${timeoutMs} ms`)), timeoutMs); });
  try {
    const { data, error } = await Promise.race([pending, limit]);
    if (error) throw fromPostgres(error);
    return data as T;
  } finally { clearTimeout(timer); }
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

async function setStatus(db: SupabaseClient, row: ObjectRow, status: Exclude<MirrorStatus, "pending">, detail: string) {
  if (row.mirror_status === status) return;
  await call(db, "record_object_mirror", { p_sha: row.sha256, p_status: status, p_detail: detail });
  row.mirror_status = status;
}

/** The sweep reached its deadline (thrown by a bounded store call or the loop's own check). */
class DeadlineReached extends Error { constructor() { super("mirror sweep: deadline reached"); } }

/** Copy one object's verified source bytes to the mirror. `source` may carry bytes already read (and the mirror's state, when known).
 *  A failed write is not taken as a failure before the mirror is read again: another writer (copy-on-bind racing the sweeper, the
 *  "already exists" of a put without overwrite) may have stored the object meanwhile, and a copy whose SHA-256 verifies is good. */
async function copy(stores: MirrorStores, row: ObjectRow, o: { source?: Uint8Array | null; mirrorPresent: boolean }): Promise<{ ok: boolean; detail: string }> {
  const src = o.source !== undefined ? o.source : await stores.source.read(row.storage_path);
  if (!src) return { ok: false, detail: `source object missing at ${row.storage_path}` };
  if (src.byteLength !== row.size_bytes || sha256Of(src) !== row.sha256) return { ok: false, detail: `source bytes at ${row.storage_path} do not match the recorded length and SHA-256` };
  try { await stores.mirror.write(mirrorPath(row.sha256), src, row.mime, o.mirrorPresent); }
  catch (e) {
    if (e instanceof DeadlineReached) throw e;
    const now = await stores.mirror.read(mirrorPath(row.sha256)).catch((x: unknown) => { if (x instanceof DeadlineReached) throw x; return null; });
    if (now && now.byteLength === row.size_bytes && sha256Of(now) === row.sha256) return { ok: true, detail: "mirror copy written meanwhile by another writer; its SHA-256 verified" };
    return { ok: false, detail: `mirror write failed: ${(e as Error).message}`.slice(0, 1000) };
  }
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

/** The stores with every call bounded: by the per-call timeout, and by the time left before the deadline (DeadlineReached). bounded()
 *  gives no abort signal. At the deadline the sweep stops waiting before the per-call timeout, and the call can go on until the
 *  adapter aborts it after MIRROR_CALL_TIMEOUT_MS (src/db/mirrorStores.ts; pr351-review-lows N-2). */
function bounded(stores: MirrorStores, callTimeoutMs: number, deadlineAt: number, clockMs: () => number): MirrorStores {
  const timed = <T>(p: Promise<T>, what: string): Promise<T> => {
    const left = deadlineAt - clockMs();
    if (left <= 0) { p.catch(() => undefined); return Promise.reject(new DeadlineReached()); }
    const atDeadline = left < callTimeoutMs; const ms = Math.min(left, callTimeoutMs);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const limit = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(atDeadline ? new DeadlineReached() : new Error(`mirror sweep: ${what} timed out after ${ms} ms`)), ms); });
    p.catch(() => undefined);
    return Promise.race([p, limit]).finally(() => clearTimeout(timer));
  };
  const list = (store: SourceStore) => (prefix: string): AsyncIterable<Listed> => ({
    [Symbol.asyncIterator]: () => { const it = store.list(prefix)[Symbol.asyncIterator](); return { next: () => timed(it.next(), `listing ${prefix}`) }; },
  });
  return {
    source: { list: list(stores.source), read: (path) => timed(stores.source.read(path), `reading ${path}`) },
    mirror: { list: list(stores.mirror), read: (path) => timed(stores.mirror.read(path), `reading ${path}`),
              write: (path, bytes, type, overwrite) => timed(stores.mirror.write(path, bytes, type, overwrite), `writing ${path}`) },
  };
}

const LISTED = 20;   // findings named in an alert; the full list is in the report and mirror_parity_runs
/** The operators' alert for a sweep that left findings unresolved (a lost or altered source object, a mirror copy not repaired,
 *  an orphan), or null when everything is resolved. runbook sections 1 and 4. */
export function parityAlert(r: ParityReport): Alert | null {
  if (r.unresolved === 0 && r.counts.repair_failed === 0 && !r.stopped) return null;
  const open = r.mismatches.filter((m) => !m.repaired);
  const findings = `${r.unresolved} unresolved finding${r.unresolved === 1 ? "" : "s"}`;
  return { source: "mirror-sweeper", severity: "critical", at: r.finished_at,
    summary: r.stopped === "listing" ? `the mirror parity sweep stopped because a store listing failed, with ${r.unchecked} object${r.unchecked === 1 ? "" : "s"} unchecked (runbook section 4)`
      : r.stopped ? `the mirror parity sweep stopped at its deadline with ${r.unchecked} object${r.unchecked === 1 ? "" : "s"} unchecked; ${findings} (runbook section 4)`
      : `${findings} in the mirror parity sweep (runbook section 4)`,
    details: { started_at: r.started_at, ...(r.started_by ? { started_by: r.started_by } : {}), unresolved: r.unresolved, counts: r.counts, mismatches: open.slice(0, LISTED), orphans: r.orphans.slice(0, LISTED),
      ...(r.stopped ? { stopped: r.stopped, unchecked: r.unchecked, ...(r.error ? { error: r.error } : {}) } : {}),
      ...(open.length > LISTED || r.orphans.length > LISTED ? { more: "see mirror_parity_runs" } : {}) } };
}
/** The operators' alert for a sweep that could not run (a store or the database failing). */
export function sweepFailedAlert(e: unknown, at: string, startedBy: string | null = null): Alert {
  return { source: "mirror-sweeper", severity: "critical", at, summary: "the mirror parity sweep could not run",
    details: { error: (e instanceof Error ? e.message : String(e)).slice(0, 1000), ...(startedBy ? { started_by: startedBy } : {}) } };
}

/** The hourly parity sweep. Lists both sides; compares each object's presence and size on both; re-hashes the bytes of every
 *  object not yet mirrored and, within `hashBudgetBytes`, of mirrored ones in a rotation that resumes after the previous run's
 *  cursor; repairs a missing or wrong mirror copy from a verified source; records status moves and the report (0089). */
export async function sweepMirror(db: SupabaseClient, raw: MirrorStores, opts: { hashBudgetBytes?: number; now?: () => Date; deadlineMs?: number;
  callTimeoutMs?: number; clockMs?: () => number; startedBy?: string | null } = {}): Promise<ParityReport> {
  const now = opts.now ?? (() => new Date()); const budget = opts.hashBudgetBytes ?? DEFAULT_HASH_BUDGET_BYTES;
  const clockMs = opts.clockMs ?? (() => performance.now());
  const deadlineAt = clockMs() + (opts.deadlineMs ?? MIRROR_SWEEP_DEADLINE_MS);
  const stores = bounded(raw, opts.callTimeoutMs ?? MIRROR_CALL_TIMEOUT_MS, deadlineAt, clockMs);
  await call(db, "maintenance_guard", {});   // recovery in progress: the sweeper is refused too (runbook section 1 step 3)
  const started = now().toISOString();
  const rows = await objectsToMirror(db);
  const last = await call<{ hash_cursor: string | null } | null>(db, "mirror_parity_last", {});
  let sourceList: Map<string, number>; let mirrorList: Map<string, number>;
  try { [sourceList, mirrorList] = await Promise.all([listAll(stores.source, SOURCE_PREFIX), listAll(stores.mirror, MIRROR_PREFIX)]); }
  catch (e) {
    const err = e instanceof DeadlineReached ? new Error("mirror sweep: the listing did not finish within the deadline") : e;
    // the run is recorded all the same (pr348-review-lows L-3): no object was checked, and the next run resumes the hash rotation
    // where the last one left it. The error still goes to the caller, which alerts and answers 500
    const message = (err instanceof Error ? err.message : String(err)).slice(0, 1000);
    const report: ParityReport = {
      schema: "mirror-parity/1", started_at: started, finished_at: now().toISOString(), store: MIRROR_STORE,
      source: { prefix: SOURCE_PREFIX, listed: 0 }, mirror: { prefix: MIRROR_PREFIX, listed: 0 },
      objects: rows.length, parity: false, unresolved: 0, hash_cursor: last?.hash_cursor ?? null,
      stopped: "listing", unchecked: rows.length, error: message,
      counts: { ok: 0, hash_verified: 0, unverified: rows.length, repaired: 0, repair_failed: 0, missing_in_mirror: 0, mirror_mismatch: 0,
                mirror_unreadable: 0, missing_in_source: 0, source_mismatch: 0, source_unreadable: 0, orphans_in_mirror: 0 },
      mismatches: [], orphans: [], ...(opts.startedBy ? { started_by: opts.startedBy } : {}),
    };
    try { await call(db, "record_mirror_parity", { p_report: report }); } catch (r) { console.error(r); }   // the listing error is the one to report
    throw err;
  }

  const mismatches: Mismatch[] = [];
  const add = (row: ObjectRow, side: Mismatch["side"], kind: Mismatch["kind"], detail: string) => {
    const m = { sha256: row.sha256, side, kind, detail, repaired: false }; mismatches.push(m); return m;
  };
  /** A read that failed or did not answer within its timeout is a finding of its own: the object's status stays, it is not
   *  repaired this run, and the sweep goes on to the next one; only the deadline stops the sweep (REC-AUDIT-005 db-storage-ops-1#7). */
  const unreadable = (row: ObjectRow, side: Mismatch["side"], path: string, e: unknown) => {
    if (e instanceof DeadlineReached) throw e;
    add(row, side, "unreadable", `could not read ${path}: ${e instanceof Error ? e.message : String(e)}`.slice(0, 1000));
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
  const orphans: string[] = [];
  const candidates = [...mirrorList.keys()].filter((x) => !known.has(x)).sort();
  let orphansUnchecked = 0;
  for (const [i, p] of candidates.entries()) {
    // the re-check is one database call each: at the deadline the rest are counted unchecked, never reported as orphans (L-3)
    if (clockMs() >= deadlineAt) { orphansUnchecked = candidates.length - i; break; }
    // an object bound (and copied) after the rows were read is not an orphan: ask the database again for that one hash
    const sha = p.slice(MIRROR_PREFIX.length);
    if (/^[0-9a-f]{64}$/.test(sha) && (await call<ObjectRow[]>(db, "mirror_objects", { p_after: null, p_limit: 1, p_only: sha })).length > 0) continue;
    orphans.push(p);
  }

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

  let hashVerified = 0; let unverified = 0; let ok = 0; let repaired = 0; let repairFailed = 0; let unchecked = 0;
  for (const [i, row] of rows.entries()) {
    try { if (clockMs() >= deadlineAt) throw new DeadlineReached(); await checkOne(row); }
    catch (e) {
      if (!(e instanceof DeadlineReached)) throw e;
      unchecked = rows.length - i; unverified += unchecked; nextCursor = cursor;   // the next run resumes the rotation where this one began
      break;
    }
  }
  unchecked += orphansUnchecked;
  async function checkOne(row: ObjectRow) {
    const l = listed.get(row.sha256)!;
    let source: Uint8Array | null | undefined; let mirrorGood = false; let mirrorBad = !l.mirror;
    if (toHash.has(row.sha256)) {
      let failed = false;
      if (l.source) {
        try { source = await stores.source.read(row.storage_path); } catch (e) { unreadable(row, "source", row.storage_path, e); failed = true; }
        if (!failed && (!source || source.byteLength !== row.size_bytes || sha256Of(source) !== row.sha256)) add(row, "source", "hash", `bytes at ${row.storage_path} do not hash to the object's SHA-256`);
      }
      if (l.mirror) {
        try {
          const m = await stores.mirror.read(mirrorPath(row.sha256));
          mirrorGood = !!m && m.byteLength === row.size_bytes && sha256Of(m) === row.sha256;
          if (!mirrorGood) { mirrorBad = true; add(row, "mirror", "hash", `bytes at ${mirrorPath(row.sha256)} do not hash to the object's SHA-256`); }
        } catch (e) { unreadable(row, "mirror", mirrorPath(row.sha256), e); failed = true; }
      }
      if (failed) { unverified++; return; }   // not verified, not repaired, its status unchanged
      if (l.source && l.mirror) hashVerified++;
    } else unverified++;

    if (mirrorBad) {   // 3. repair the mirror from a verified source; a failure leaves the status failed with its reason
      let r: { ok: boolean; detail: string };
      try { r = await copy(stores, row, { source, mirrorPresent: mirrorList.has(mirrorPath(row.sha256)) }); }   // copy re-verifies the source
      catch (e) { unreadable(row, "source", row.storage_path, e); return; }   // copy throws only when its source read does
      for (const m of mismatches) if (m.sha256 === row.sha256 && m.side === "mirror") m.repaired = r.ok;
      if (r.ok) repaired++; else repairFailed++;
      await setStatus(db, row, r.ok ? "mirrored" : "failed", `sweeper: ${r.detail}`);
    } else if (mirrorGood) await setStatus(db, row, "mirrored", "sweeper: mirror copy listed and its SHA-256 verified");
    if (!mismatches.some((m) => m.sha256 === row.sha256)) ok++;
  }

  // an unreadable read is counted on its own, never as a mismatch: nothing was judged about its bytes (review round 1)
  const count = (side: Mismatch["side"], kind: "missing" | "mismatch" | "unreadable") => mismatches.filter((m) => m.side === side
    && (kind === "mismatch" ? m.kind === "size" || m.kind === "hash" : m.kind === kind)).length;
  const unresolvedCount = mismatches.filter((m) => !m.repaired).length + orphans.length;
  const report: ParityReport = {
    schema: "mirror-parity/1", started_at: started, finished_at: now().toISOString(), store: MIRROR_STORE,
    source: { prefix: SOURCE_PREFIX, listed: sourceList.size }, mirror: { prefix: MIRROR_PREFIX, listed: mirrorList.size },
    objects: rows.length, parity: mismatches.length === 0 && orphans.length === 0 && unchecked === 0, unresolved: unresolvedCount, hash_cursor: nextCursor,
    ...(unchecked > 0 ? { stopped: "deadline" as const, unchecked } : {}),
    counts: { ok, hash_verified: hashVerified, unverified, repaired, repair_failed: repairFailed,
              missing_in_mirror: count("mirror", "missing"), mirror_mismatch: count("mirror", "mismatch"), mirror_unreadable: count("mirror", "unreadable"),
              missing_in_source: count("source", "missing"), source_mismatch: count("source", "mismatch"), source_unreadable: count("source", "unreadable"),
              orphans_in_mirror: orphans.length },
    mismatches, orphans, ...(opts.startedBy ? { started_by: opts.startedBy } : {}),
  };
  await call(db, "record_mirror_parity", { p_report: report });
  return report;
}
